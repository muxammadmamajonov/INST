"""Image hosting via archive.org (IAS3).

Uploads an image and returns its permanent public URL. The S3 secret lives only
in settings (a Fly secret) — never reaches any client. Used by the platform
catalog (brand logos / category & model images) and tenant product photos.
"""
from __future__ import annotations

import json
import secrets as pysecrets
from io import BytesIO

import httpx
from fastapi import HTTPException, status

from app.config import settings
from app.core.crypto import decrypt_secret, encrypt_secret

_IMG_EXT = {
    "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg",
    "image/webp": "webp", "image/svg+xml": "svg", "image/gif": "gif",
    "application/pdf": "pdf",
}
MAX_IMAGE_BYTES = 8 * 1024 * 1024     # accept up to 8MB; we compress it down
# Longest-side cap. Raster images are downscaled to fit this box (aspect ratio
# preserved — never upscaled, never cropped) so logos/photos stay sharp.
MAX_DIM = 512
WEBP_QUALITY = 82
# Vector / animated formats are stored as-is (Pillow can't usefully re-encode them).
_PASSTHROUGH = {"image/svg+xml", "image/gif", "application/pdf"}


def _optimize(data: bytes, ct: str) -> tuple[bytes, str, str]:
    """Downscale + convert a raster image to WebP. Returns (bytes, content_type, ext).
    Vector/animated images and any failure fall back to the original bytes."""
    if ct in _PASSTHROUGH:
        return data, ct, _IMG_EXT[ct]
    try:
        from PIL import Image, ImageOps
    except ImportError:
        return data, ct, _IMG_EXT[ct]
    try:
        img: Image.Image = Image.open(BytesIO(data))
        img = ImageOps.exif_transpose(img)            # honor camera rotation
        has_alpha = img.mode in ("RGBA", "LA", "PA") or (img.mode == "P" and "transparency" in img.info)
        img = img.convert("RGBA" if has_alpha else "RGB")
        img.thumbnail((MAX_DIM, MAX_DIM))              # shrink-only, keep aspect ratio
        out = BytesIO()
        img.save(out, format="WEBP", quality=WEBP_QUALITY, method=6)
        optimized = out.getvalue()
        # Only keep the WebP if it actually saved space.
        if optimized and len(optimized) < len(data):
            return optimized, "image/webp", "webp"
    except Exception:
        pass
    return data, ct, _IMG_EXT[ct]


async def upload_image(data: bytes, content_type: str | None) -> str:
    """Optimize, store on archive.org, and return the public URL.

    Raises HTTPException with a stable ``detail`` on any validation/transport
    error so the API layer can surface it unchanged.
    """
    access, secret = settings.archive_s3_access, settings.archive_s3_secret
    if not access or not secret:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "media_upload_not_configured")

    ct = (content_type or "").lower()
    if ct not in _IMG_EXT:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "unsupported_image_type")
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "empty_file")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "file_too_large")

    data, ct, ext = _optimize(data, ct)

    ident = f"muddato-img-{pysecrets.token_hex(6)}"
    fname = f"image.{ext}"
    put_url = f"https://s3.us.archive.org/{ident}/{fname}"
    headers = {
        "authorization": f"LOW {access}:{secret}",
        "x-amz-auto-make-bucket": "1",
        "x-archive-meta-mediatype": "image",
        "x-archive-meta-collection": "opensource_media",
        "x-archive-meta-title": ident,
        "content-type": ct,
    }
    try:
        async with httpx.AsyncClient(timeout=90) as client:
            r = await client.put(put_url, content=data, headers=headers)
    except httpx.HTTPError:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "upload_transport_error") from None
    if r.status_code not in (200, 201):
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"upload_failed_{r.status_code}")
    return f"https://archive.org/download/{ident}/{fname}"


def make_kyc_ref(*, url: str, tenant_id: str) -> str:
    """Opaque, tamper-proof, tenant-bound reference to a stored KYC media URL.

    Fernet-encrypts ``{t, u}`` (#107) so the raw — still public — storage URL is
    never handed to the client, and the ref is usable only by the owning tenant
    (the proxy checks ``t`` against the caller's tenant before it streams).
    """
    return encrypt_secret(json.dumps({"t": str(tenant_id), "u": url}, separators=(",", ":")))


def read_kyc_ref(ref: str) -> tuple[str, str] | None:
    """Return ``(tenant_id, url)`` from a ref, or None if it's invalid/tampered."""
    raw = decrypt_secret(ref)
    if not raw or not raw.startswith("{"):
        return None
    try:
        data = json.loads(raw)
        return str(data["t"]), str(data["u"])
    except (ValueError, KeyError, TypeError):
        return None

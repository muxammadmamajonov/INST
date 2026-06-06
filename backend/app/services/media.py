"""Image hosting via archive.org (IAS3).

Uploads an image and returns its permanent public URL. The S3 secret lives only
in settings (a Fly secret) — never reaches any client. Used by the platform
catalog (brand logos / category & model images) and tenant product photos.
"""
from __future__ import annotations

import json
import secrets as pysecrets
from io import BytesIO
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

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


def sanitize_image(data: bytes, content_type: str | None = None) -> tuple[bytes, str]:
    """Validate + sanitize an uploaded identity image (#114).

    Sniffs that the bytes are a real raster image (Pillow ``verify`` rejects a
    spoofed content-type / non-image), then RE-ENCODES to WebP — which drops all
    EXIF/GPS and other metadata (we never pass ``exif=``). KYC media must be a
    raster photo, so SVG/PDF and anything Pillow can't decode are rejected.
    Returns ``(clean_bytes, "image/webp")``; raises HTTPException on bad input.
    """
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "empty_file")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "file_too_large")
    try:
        from PIL import Image, ImageOps
    except ImportError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "image_processing_unavailable") from None
    try:
        Image.open(BytesIO(data)).verify()   # magic-byte sniff; raises on non-image/corrupt
    except Exception:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "unsupported_image_type") from None
    # verify() consumes the image — reopen, bake in orientation, then re-encode.
    img = ImageOps.exif_transpose(Image.open(BytesIO(data)))
    has_alpha = img.mode in ("RGBA", "LA", "PA") or (img.mode == "P" and "transparency" in img.info)
    img = img.convert("RGBA" if has_alpha else "RGB")
    img.thumbnail((MAX_DIM, MAX_DIM))
    out = BytesIO()
    img.save(out, format="WEBP", quality=WEBP_QUALITY, method=6)  # no exif= → metadata dropped
    return out.getvalue(), "image/webp"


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


def make_kyc_ref(*, value: str, tenant_id: str) -> str:
    """Opaque, tamper-proof, tenant-bound reference to a private KYC media value.

    ``value`` is a ``KycBlob`` id (new, private) or a legacy public URL (during
    the archive.org→private transition). Fernet-encrypts ``{t, v}`` (#107/#113) so
    the underlying value is never handed to the client, and the ref is usable only
    by the owning tenant (the proxy checks ``t`` before it streams the bytes).
    """
    return encrypt_secret(json.dumps({"t": str(tenant_id), "v": value}, separators=(",", ":")))


def read_kyc_ref(ref: str) -> tuple[str, str] | None:
    """Return ``(tenant_id, value)`` from a ref, or None if invalid/tampered.

    ``value`` is a ``KycBlob`` id (new) or a legacy public URL (transition). Reads
    both the new ``v`` key and the legacy ``u`` key for refs minted pre-#113."""
    raw = decrypt_secret(ref)
    if not raw or not raw.startswith("{"):
        return None
    try:
        data = json.loads(raw)
        value = data.get("v") or data.get("u")
        if value is None:
            return None
        return str(data["t"]), str(value)
    except (ValueError, KeyError, TypeError):
        return None


async def store_kyc_image(
    db: AsyncSession, data: bytes, content_type: str | None, *, tenant_id: UUID,
) -> str:
    """Sanitize a KYC image (#114) and store it PRIVATELY (#113); return the
    ``KycBlob`` id to persist in the customer/guarantor photo list.

    Bytes go to the configured private object store (``kyc/<id>.webp``), else to
    Postgres (``KycBlob.data``) — never to public archive.org. The id is only ever
    exposed to clients wrapped in a tenant-bound kyc-media ref. Caller commits."""
    from uuid import uuid4

    from app.models import KycBlob
    from app.services.receipt_storage import get_receipt_store

    clean, ct = sanitize_image(data, content_type)
    store = get_receipt_store()
    blob_id = uuid4()
    blob = KycBlob(id=blob_id, tenant_id=tenant_id, content_type=ct)
    if store is not None:
        key = f"kyc/{blob_id}.webp"
        await store.put(key, clean, ct)
        blob.object_key = key
    else:
        blob.data = clean
    db.add(blob)
    await db.flush()
    return str(blob_id)


def sanitize_receipt(data: bytes, content_type: str | None = None) -> tuple[bytes, str]:
    """Sanitize a receipt upload (#114): an image is re-encoded to WebP (EXIF/GPS
    stripped + magic-byte sniffed); a PDF bank-slip is validated by its magic
    bytes and passed through. Anything else is rejected."""
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "empty_file")
    if data[:5] == b"%PDF-":
        if len(data) > MAX_IMAGE_BYTES:
            raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "file_too_large")
        return data, "application/pdf"
    return sanitize_image(data, content_type)


async def store_receipt(
    db: AsyncSession, content: bytes, content_type: str | None, *, tenant_id: UUID,
) -> str:
    """Sanitize (#114) + persist a receipt PRIVATELY; return its signed capability
    URL (``/api/receipts/<id>?s=<hmac>``). Shared by the customer cash-receipt and
    tenant top-up (#115) flows. Bytes go to a private object store, else Postgres —
    never public archive.org. Caller commits."""
    from uuid import uuid4

    from app.api.receipts import receipt_url
    from app.models import ReceiptBlob
    from app.services.receipt_storage import get_receipt_store, receipt_object_key

    clean, ct = sanitize_receipt(content, content_type)
    store = get_receipt_store()
    blob_id = uuid4()
    blob = ReceiptBlob(id=blob_id, tenant_id=tenant_id, content_type=ct)
    if store is not None:
        key = receipt_object_key(blob_id, ct)
        await store.put(key, clean, ct)
        blob.object_key = key
    else:
        blob.data = clean
    db.add(blob)
    await db.flush()
    return receipt_url(str(blob_id))

"""Image hosting via archive.org (IAS3).

Uploads an image and returns its permanent public URL. The S3 secret lives only
in settings (a Fly secret) — never reaches any client. Used by the platform
catalog (brand logos / category & model images) and tenant product photos.
"""
from __future__ import annotations

import secrets as pysecrets

import httpx
from fastapi import HTTPException, status

from app.config import settings

_IMG_EXT = {
    "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg",
    "image/webp": "webp", "image/svg+xml": "svg", "image/gif": "gif",
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


async def upload_image(data: bytes, content_type: str | None) -> str:
    """Store an image on archive.org and return its public URL.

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

    ident = f"muddato-img-{pysecrets.token_hex(6)}"
    fname = f"image.{_IMG_EXT[ct]}"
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

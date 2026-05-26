"""Receipt/file validation + metadata persistence.

Allowed MIME types / extensions / max size are configurable in platform_settings
(not hardcoded). For Telegram we persist file_id (enough to re-send/preview);
the architecture also supports downloading to local/S3 for durability."""
from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import FileKind
from app.models.files import File
from app.services import settings_service
from app.services.errors import ValidationError


def file_extension(filename: str | None) -> str:
    if not filename or "." not in filename:
        return ""
    return filename.rsplit(".", 1)[-1].lower()


async def validate_receipt(
    session: AsyncSession,
    *,
    mime_type: str | None,
    filename: str | None,
    file_size: int | None,
    is_photo: bool = False,
) -> None:
    """Raises ValidationError if the upload is not an allowed receipt.

    Telegram `photo` messages have no filename/mime — accepted as image/jpeg.
    """
    allowed_mime = await settings_service.get_setting(session, "allowed_receipt_mime")
    allowed_ext = await settings_service.get_setting(session, "allowed_receipt_ext")
    max_mb = int(await settings_service.get_setting(session, "max_file_size_mb"))

    if file_size and file_size > max_mb * 1024 * 1024:
        raise ValidationError("file_too_large", code="file_too_large")

    if is_photo:
        return  # Telegram-compressed photo is always an image.

    ext = file_extension(filename)
    mime_ok = (mime_type in allowed_mime) if mime_type else False
    ext_ok = (ext in allowed_ext) if ext else False
    if not (mime_ok or ext_ok):
        raise ValidationError("invalid_file", code="invalid_file")


async def create_file_record(
    session: AsyncSession,
    *,
    kind: FileKind = FileKind.RECEIPT,
    tenant_id: uuid.UUID | None = None,
    telegram_file_id: str | None = None,
    telegram_file_unique_id: str | None = None,
    mime_type: str | None = None,
    original_filename: str | None = None,
    file_size: int | None = None,
    storage_path: str | None = None,
    storage_driver: str | None = None,
    uploaded_by_type: str | None = None,
    uploaded_by_id: str | None = None,
) -> File:
    record = File(
        tenant_id=str(tenant_id) if tenant_id else None,
        kind=kind,
        telegram_file_id=telegram_file_id,
        telegram_file_unique_id=telegram_file_unique_id,
        mime_type=mime_type or ("image/jpeg" if telegram_file_id else None),
        original_filename=original_filename,
        file_size=file_size,
        storage_path=storage_path,
        storage_driver=storage_driver,
        uploaded_by_type=uploaded_by_type,
        uploaded_by_id=uploaded_by_id,
    )
    session.add(record)
    await session.flush()
    return record

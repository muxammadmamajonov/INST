"""Extract receipt file metadata from a Telegram message (photo or document)."""
from __future__ import annotations

from dataclasses import dataclass

from aiogram.types import Message


@dataclass
class ReceiptFile:
    telegram_file_id: str
    telegram_file_unique_id: str | None
    mime_type: str | None
    filename: str | None
    size: int | None
    is_photo: bool


def extract_receipt(message: Message) -> ReceiptFile | None:
    if message.photo:
        photo = message.photo[-1]  # highest resolution
        return ReceiptFile(
            telegram_file_id=photo.file_id,
            telegram_file_unique_id=photo.file_unique_id,
            mime_type="image/jpeg",
            filename=None,
            size=photo.file_size,
            is_photo=True,
        )
    if message.document:
        doc = message.document
        return ReceiptFile(
            telegram_file_id=doc.file_id,
            telegram_file_unique_id=doc.file_unique_id,
            mime_type=doc.mime_type,
            filename=doc.file_name,
            size=doc.file_size,
            is_photo=False,
        )
    return None

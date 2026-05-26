"""Shared schema bases + pagination."""
from __future__ import annotations

from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict

T = TypeVar("T")


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    size: int

    @property
    def pages(self) -> int:  # pragma: no cover
        return (self.total + self.size - 1) // self.size if self.size else 0


class Message(BaseModel):
    message: str
    ok: bool = True

"""Telegram Installment Bot Constructor SaaS — backend package.

A single importable `app` package shared by three runtime entrypoints:
  - app.api.main      (FastAPI)
  - app.bot.runner    (aiogram constructor + tenant bots)
  - app.worker.main   (ARQ background jobs)

Logical module boundaries mirror the architecture doc (api / bot / worker /
services / models) while keeping shared code (db, models, services, core) in one
place so the three processes import identical domain logic.
"""

__version__ = "0.1.0"

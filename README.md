# MuddatoBot — Telegram Installment CRM (multi-tenant SaaS)

A production-oriented, multi-tenant SaaS platform that lets business owners
create and operate their own Telegram-based installment (rassrochka) bots.

Five actors: **platform owner** (you) → **constructor bot** → **tenant/bot owner**
→ **tenant bot** → **end client**. See [docs/Project-Architect.md](docs/Project-Architect.md)
for the full spec.

> **👉 [ROADMAP.md](ROADMAP.md) — single source of truth for what's done,
> in progress, and queued.** Every quest, every feature, every tier. Update
> that file before/after each meaningful change.

| Status | Surface | URL |
|---|---|---|
| live | Mini App | **https://muddato.pages.dev** *(Cloudflare Pages — canonical)* |
| live | Mini App (legacy) | https://installment-chi.vercel.app *(will retire after settling period)* |
| live | API + worker | https://installment-saas.fly.dev |
| live | Bot | `@MuddatoBot` |

## Stack

| Layer | Tech |
|------|------|
| Backend API | FastAPI (async) |
| Telegram bots | aiogram 3 (webhook multi-bot + dev polling) |
| Background jobs | ARQ + Redis |
| DB | PostgreSQL (Docker **or** Supabase/external) |
| ORM / migrations | SQLAlchemy 2.x + Alembic |
| Cache / FSM / queue | Redis |
| Frontend | React + Vite + TS + Tailwind + TanStack Query — **Telegram Mini App** |
| Auth | Hybrid: Telegram `initData` (HMAC) + JWT email/password fallback |

All three Python runtimes (`api`, `bot`, `worker`) share one importable `app`
package so they run identical domain logic.

### Decisions baked in (chosen at kickoff)
- **All surfaces are Telegram Mini Apps** (super-admin, tenant admin, end-client) — one React app, role-based routing.
- **Hybrid auth** — Mini Apps validate Telegram `initData`; super-admin web also supports email+password → JWT.
- **Bots**: webhook in production, long-polling in local dev (`BOT_RUN_MODE`).
- **Billing**: rolling cycles (`next_billing_at = activation + plan.billing_period_days`), all-or-nothing per cycle, warn → suspend.
- **Money**: `Numeric(18,2)` Decimal + explicit currency; UZS/USD tracked separately (no FX).
- **Catalog**: platform-owned global categories/brands/models; tenants request additions.
- **Secrets** (bot tokens, card numbers) encrypted at rest with Fernet.

## Repository layout

```
backend/
  app/
    core/        config, security (JWT + initData HMAC), Fernet encryption, i18n, enums
    db/          async engine/session, base, portable types
    models/      all 31 tables (platform + tenant scoped)
    schemas/     Pydantic request/response models
    services/    ALL business logic (billing, installments, payments, ads, catalog, ...)
    api/         FastAPI app + v1 routers (platform/*, tenant/*, client, auth, files) + /tg webhooks
    bot/         aiogram constructor + tenant routers, middlewares, FSM, dispatch, runner
    worker/      ARQ jobs (billing, demo expiry, reminders, overdue, deliveries) + sender
    cli.py       `python -m app.cli seed`
  alembic/       migrations (0001 baseline from metadata)
  tests/         pytest (calc, billing, installments, identity, ads/isolation, platform payments)
frontend/        React Telegram Mini App (Apple-minimal UI)
infra/           nginx + postgres init
docker-compose.yml                 # local Postgres
docker-compose.supabase-example.yml # external/Supabase Postgres
.env.example
```

## Quick start (Docker, local Postgres)

```bash
cp .env.example .env
# Edit .env: set CONSTRUCTOR_BOT_TOKEN, PLATFORM_OWNER_TELEGRAM_IDS,
# and generate JWT_SECRET + ENCRYPTION_KEY (commands below).

python -c "import secrets;print('JWT_SECRET=',secrets.token_urlsafe(48))"
python -c "from cryptography.fernet import Fernet;print('ENCRYPTION_KEY=',Fernet.generate_key().decode())"

docker compose up --build
# api migrates on boot. Then seed starter data:
docker compose exec api python -m app.cli seed
```

Services: `api` (:8000), `web` (:5173), `bot`, `worker`, `postgres` (:5432), `redis` (:6379).

- API docs: http://localhost:8000/docs
- Mini App (dev sign-in works in a normal browser): http://localhost:5173

### Local bot mode
`BOT_RUN_MODE=polling` (default) long-polls the constructor bot + active tenant
bots — no public HTTPS needed. Set `BOT_RUN_MODE=webhook` + `WEBHOOK_BASE_URL`
(public HTTPS, e.g. ngrok/cloudflared or a VPS) for production multi-bot webhooks.

## Supabase / external Postgres

Point `DATABASE_URL` at your Supabase pooler (asyncpg) and `DATABASE_URL_SYNC`
at the direct connection (psycopg, for Alembic), then:

```bash
docker compose -f docker-compose.supabase-example.yml up --build
```

No code changes — Supabase is treated as standard Postgres.

## Running tests

```bash
cd backend
pip install -r requirements.txt
pytest -q
```

Covered: installment math, billing top-up/charge/suspend/reactivate, demo
conversion, product identity uniqueness + dynamic schema, platform payment
approval, **ads target ad-supported tenants only**, tenant isolation.

## Configuration philosophy

`.env` holds **only** infrastructure/secrets (DB, Redis, JWT, encryption, bot
token, webhook base, storage). Every business setting — plans, prices, demo
duration, warning days, platform cards, reminder templates, allowed receipt MIME
types, catalog, ad notice text — lives in the database and is edited from the web
panels. See [docs/API.md](docs/API.md) and [docs/DATABASE.md](docs/DATABASE.md).

## End-to-end flow

1. Business owner opens the **constructor bot** → *Create Demo Bot* → sends business name + BotFather token.
2. Backend validates the token (`getMe`), stores it encrypted, creates the tenant + owner admin + default settings, registers the webhook (or polls in dev). Demo runs for the configured days.
3. Owner pays via the constructor bot (uploads a receipt) → platform owner approves an amount → tenant balance is credited; suspended tenants reactivate.
4. The worker charges the plan price each cycle; insufficient balance → warnings → suspension.
5. Owner manages clients/products/installments/payments in the tenant Mini App. Products use platform-owned global catalog + dynamic schema attributes (IMEI/VIN/serial...).
6. Owner generates a tokenized invite link; the client opens it in the tenant bot to link their Telegram account, then views installments and submits cash/card payments (with receipts) for admin approval.
7. The platform owner can run **ad campaigns to clients of ad-supported tenants only** (service notices bypass that gate).
```

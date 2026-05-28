# Muddato — Telegram installment CRM

Production-ready multi-tenant SaaS for installment-payment shops in Uzbekistan, with end-customer Telegram bot, owner/staff web dashboard, and platform admin console.

## Stack

| Layer | Tech |
| --- | --- |
| Frontend | React 18 + Vite + TypeScript + Tailwind CSS, react-router-dom, i18next (uz/ru), TanStack Query |
| Backend | Python 3.12 + FastAPI + SQLAlchemy 2 (async) + Alembic + aiogram 3 |
| Database | Supabase Postgres (Tashkent / Tokyo region) |
| Cache / queue | Upstash Redis |
| Bot | Telegram MuddatoBot (WebApp launcher + broadcast delivery) |
| Auth | Telegram Login Widget (OAuth) + JWT session cookies |
| Deploy | Cloudflare Pages (frontend `muddato.pages.dev`) + Fly.io (backend `muddato-api`) |
| Payments | Click + Payme webhooks (per-tenant credentials), card & cash (manual confirm) |

## Personas

- **Platforma admin** — Muddato HQ super-admin, sees all tenants, approves new sign-ups, manages plans/ads/promos.
- **Biznes egasi** — shop/tenant owner, full access inside their tenant.
- **Xodim** — sales staff, day-to-day operations (limited admin).
- **Mijoz** — end customer, mobile-first WebApp inside Telegram.

## URL grammar

```
/{locale}/{role}/{page}              e.g. /uz/platform/overview
/{locale}/me                          end-customer (Mijoz) WebApp
/auth/login                           Telegram OAuth entry
```

Locales: `uz` (default), `ru`.

## Local dev

```bash
# 1) clone & env
cp .env.example .env  # fill in secrets

# 2) backend
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000

# 3) frontend (in another terminal)
cd frontend
pnpm install
pnpm dev
```

Open <http://localhost:5173>.

## Deploy

| Target | Command |
| --- | --- |
| Frontend (Cloudflare Pages) | `cd frontend && pnpm build && wrangler pages deploy dist --project-name=muddato` |
| Backend (Fly.io)            | `cd backend && fly deploy` |
| Schema (Supabase)           | `cd backend && uv run alembic upgrade head` |

## Repo layout

```
backend/   FastAPI + aiogram + SQLAlchemy + Alembic
frontend/  Vite + React + Tailwind
docs/      ARCHITECTURE, RUNBOOK, etc.
.claude/   editor/launch config
```

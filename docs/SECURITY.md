# Security posture

This system handles money records, receipts, client PII, bot tokens and card
data, so security is treated as a first-class requirement.

## Application security
- **SQL injection:** all DB access goes through SQLAlchemy 2.x with bound
  parameters (ORM expressions / `select(...).where(col == value)`); there is **no
  string-built SQL**. User input is never concatenated into queries.
- **AuthN:** hybrid — Telegram `initData` is HMAC-validated against the bot token
  (cannot be forged) for Mini App surfaces; email+password (PBKDF2-SHA256) issues
  JWTs for the super-admin web fallback. `/auth/dev` exists only when
  `APP_ENV != production`.
- **AuthZ / RBAC:** platform vs tenant_admin vs client principals; tenant-scoped
  endpoints resolve `tenant_id` from the principal (a tenant admin can never read
  another tenant). Platform impersonation requires an explicit platform principal.
- **Tenant isolation:** every tenant table carries `tenant_id`; all tenant queries
  filter on it (service + API tenant-context dependency). Covered by tests.
- **Secrets at rest:** bot tokens and card numbers are Fernet-encrypted
  (`ENCRYPTION_KEY`); only `card_last4` is stored in clear for display. Tokens are
  never logged.
- **Webhooks:** tenant webhook URLs embed a per-tenant secret AND Telegram's
  `X-Telegram-Bot-Api-Secret-Token` header is verified.
- **File uploads:** receipts are validated by MIME + extension + size (configurable
  in `platform_settings`); only image/jpeg, image/png, application/pdf allowed.
- **Audit log:** approvals, balance/plan/status changes, ad sends, payment
  decisions are recorded in `audit_logs` with actor + before/after values.

## Network / edge hardening
- **Rate limiting (DDoS / brute-force):**
  - nginx edge `limit_req` per IP — general API `30 r/s` (burst 60), auth
    `20 r/min` (burst 10), plus `limit_conn` per IP.
  - FastAPI `RateLimitMiddleware` per IP as defense-in-depth (stricter on `/auth`).
- **Security headers** (nginx + FastAPI): `X-Content-Type-Options: nosniff`,
  `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and
  `Content-Security-Policy: frame-ancestors` limited to Telegram (anti-clickjacking;
  the app may only be embedded by `web.telegram.org`).
- **Info disclosure:** `/docs` and `/openapi.json` are disabled in production;
  `server_tokens off`; CORS never uses `*` with credentials (the Mini App is served
  same-origin, so cross-origin is only the dev case).
- **Cloudflare edge:** traffic enters via Cloudflare's network (cloudflared),
  which absorbs volumetric L3/L4 floods before they reach the origin.

## Keeping the URL private
- The app URL is **not** committed anywhere (only the gitignored `.env`).
- `X-Robots-Tag: noindex, nofollow` + `robots.txt: Disallow: /` → never indexed by
  search engines, so the address can't be discovered via search.
- A normal browser hitting the URL gets the **"Open inside Telegram"** gate; all
  data endpoints require a valid JWT (obtained only via Telegram `initData` or
  super-admin credentials). So even a leaked URL exposes no data.

## Production checklist (before real launch)
- Use a **named domain + TLS** (or Cloudflare Tunnel with **Cloudflare Access**)
  instead of an ephemeral quick tunnel; put a **WAF** in front.
- Set strong unique `JWT_SECRET` + `ENCRYPTION_KEY`; rotate periodically; store in
  a secrets manager (not committed).
- Switch bots to **webhook mode** (`BOT_RUN_MODE=webhook`, HTTPS `WEBHOOK_BASE_URL`).
- Move the rate limiter to Redis for multi-worker correctness; tune limits.
- Restrict Postgres network exposure (the `5433` host port is for local dev only).
- Enable DB backups + run `get_advisors`-style security/lint checks on schema.
- Regular dependency updates / vulnerability scanning.

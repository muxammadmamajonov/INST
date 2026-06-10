# RFC: Authentication strategy — Supabase Auth + email, beyond Telegram-only (#260)

> **Status: RFC with a recommendation.** Engineering proposes **Option D (Hybrid)** below.
> A few product/security questions (§8) need a maintainer decision before implementation.
> This document is the concrete artifact for issue #260.

## 1. Context — what we have today

Identity is **Telegram-only**:

- `POST /auth/telegram`, `/auth/telegram/oauth`, `/auth/telegram/webapp` — Telegram Login Widget + WebApp `initData`, HMAC-verified server-side (`backend/app/core/telegram_auth.py`).
- An OIDC-style variant: `/auth/telegram/start` + `/callback` (`backend/app/api/auth_oidc.py`).
- Sessions: **HS256 JWT, 14-day TTL** (`backend/app/core/security.py`), symmetric `secret_key`, with a per-user **revocation epoch** (`tokens_valid_from`, `/auth/logout-all`, #123).
- **No email/password, no social login, no phone-OTP, no account recovery.** The session token currently lives in `localStorage` (see #257).

This is a good fit for the Telegram Mini App, but it limits: shop owners/staff who want to log in on a plain web browser, platform admins, future non-Telegram channels, and — critically — **account recovery** (lose Telegram access → locked out, no path back).

## 2. Goals / non-goals

**Goals**
- Add a non-Telegram login path (email at minimum) + account recovery.
- Reduce the amount of security-critical auth plumbing we hand-roll.
- Keep the Telegram Mini-App experience first-class (it's how most *customers* arrive).
- Don't regress multi-tenant isolation, the revocation epoch, or audit logging.

**Non-goals**
- Replacing Telegram login (it stays).
- A big-bang session-model rewrite (we can keep our own token authority — see §5).
- SSO/SAML/enterprise IdP federation (future, gated by the first enterprise tenant).

## 3. Options

### Option A — Keep Telegram-only, just harden
Invest only in the #257 JWT-storage fix + the existing revocation epoch. Lowest effort, no new dependency — but solves neither recovery nor non-Telegram login. **Rejected** (doesn't meet the goals).

### Option B — Adopt Supabase Auth (GoTrue) as the identity provider
We already run Supabase (Postgres). Supabase Auth gives, out of the box: email magic-link **and** email+password (with confirm/reset flows), phone OTP, OAuth social (Google/Apple/etc.), managed JWT issuance/refresh, MFA (TOTP), and built-in rate limiting. Trade-off: tighter coupling to Supabase and a session-model decision (do we trust Supabase's JWT or keep ours?).

### Option C — Build email/password + OTP ourselves
Add argon2/bcrypt hashing, email verification, reset tokens, optional TOTP, reusing our JWT + Eskiz SMS. Max control, no new vendor — but we re-implement exactly the security-sensitive plumbing Option B buys us out of. The production-readiness audit explicitly cautioned against hand-rolling auth. **Rejected** (cost + risk).

### Option D — Hybrid (RECOMMENDED)
Keep **Telegram** as a first-class login, and add **Supabase Auth** for email/OAuth/recovery. One canonical `User` row with **multiple linked identities** (telegram_id, email, oauth subs). Supabase becomes the identity *broker* for the non-Telegram paths; Telegram `initData` continues to be verified our side. **Our backend remains the single session authority** (see §5), so adoption is incremental and low-blast-radius.

## 4. Recommendation in detail (Option D)

- **Customers** keep arriving via the Telegram Mini App — unchanged.
- **Shop owners / staff / platform admins** gain: email **magic-link** (primary, lowest-friction) + optional **email+password**, and **Google OAuth**. Phone-OTP (via our existing Eskiz integration) is a fast follow if desired.
- **Account recovery**: any user can add a verified email; losing Telegram no longer means lockout.
- **Platform admins**: require **MFA (TOTP)** — Supabase Auth supports it natively (closes the Auth/Authz residual toward 10).
- **Identity model**: a canonical `users` row; an `identities` table linking `(provider, provider_subject) → user_id` (telegram / email / google). Linking a new identity to an existing account requires proving control of the existing account (see §6) to prevent takeover.

## 5. Session-model decision (important)

**Keep our own backend as the session authority.** On any successful auth (Telegram `initData`, or a Supabase-verified email/OAuth session), the backend mints **our** HS256 JWT exactly as today. Supabase Auth is used only to *verify identity / own credentials & recovery flows*, not to issue the app session.

Why: it preserves the **revocation epoch** (#123), audit attribution, and tenant-scoping we already trust; it keeps #257 (cookie vs localStorage) an **independent** decision; and it avoids a risky session rewrite. We can revisit migrating to Supabase-issued RS256 sessions later if it earns its keep.

## 6. Identity-linking & anti-takeover

- New account: first identity creates the `users` row.
- Linking an additional identity (e.g. a Telegram user adds an email) must be initiated **from an authenticated session** and confirmed via the new channel (email verification link / OTP). Never auto-merge two existing accounts by matching email/phone — require explicit, proven control of both.
- Email is stored normalized + verified-flag; an unverified email grants no privileges.

## 7. Email provider (sub-decision)

Transactional email is required for verification, magic-link, and password reset.

- **Recommended: Resend** — a Resend integration/skill is already available in this workspace, clean API, good deliverability. Alternatives: Postmark (excellent deliverability), Amazon SES (cheapest at scale), SendGrid.
- Requirements regardless of choice: send from our domain with **SPF + DKIM + DMARC**, handle bounces/complaints, and consider UZ deliverability + the data-residency posture (see `docs/DATA-RESIDENCY.md` — email metadata leaves the country; keep PII out of email bodies).

## 8. Open questions for the maintainer

1. **Scope now?** Ship email magic-link + Google OAuth first, and defer phone-OTP/password? (Recommended: magic-link + Google first.)
2. **MFA for platform admins** — make TOTP mandatory? (Recommended: yes.)
3. **Email provider** — confirm **Resend**, or prefer Postmark/SES?
4. **Supabase coupling** — OK to lean on Supabase Auth (we already depend on Supabase Postgres)? (Recommended: yes.)
5. Any requirement to keep auth fully in-country (ties to residency #259)? Supabase Auth runs in the Supabase project region (Tokyo today).

## 9. Phased implementation plan (once §8 is decided)

1. **Schema**: `identities` table + backfill existing Telegram users; canonical `users` unchanged.
2. **Supabase Auth wiring**: enable email (magic-link) + Google in the Supabase project; configure Resend SMTP; lock down redirect URLs to our origins + Telegram WebApp.
3. **Backend**: a `/auth/email/*` + `/auth/oauth/*` exchange — verify the Supabase session/JWT, find-or-link the `User`, mint **our** app token (reuse `issue_token`); add audit events.
4. **Frontend**: a non-Telegram login screen (email + “Continue with Google”) for the web app; keep the Telegram path for the Mini App; account-settings “add email / recovery”.
5. **MFA**: enforce TOTP enrollment for `platform_role` admins.
6. **Tests**: link/unlink, anti-takeover (can’t claim a verified email you don’t control), email-unverified grants nothing, admin-without-MFA is blocked.

## 10. Impact on the audit

- **Security 8→9** and **Auth/Authz 9→10**: recovery path, MFA for admins, less hand-rolled plumbing.
- Decouples and informs **#257** (JWT storage) — decide cookie vs localStorage independently once the session authority is confirmed unchanged.

---

_Decision needed on §8 before implementation. After sign-off, this RFC splits into the implementation issues in §9._

# Muddato — Internal Roadmap

> **Source of truth.** Yangi chat boshlanganda shu faylni o'qib, keyingi `Round`'dan davom etiladi. Round'lar **ketma-ket** bajariladi (parallel emas), chunki har biri keyingisi uchun poydevor.

**Last updated:** 2026-06-08
**Current state:** Round 18–28 + 2026-06 stabilization audit prod'da (Cloudflare Pages + Fly). 68-issue audit'ning katta qismi yopildi — R1–R7 hardening + #196 referral deploy qilindi (2026-06-08). 372 backend + 40 frontend test yashil; qolgan 7 issue user-action (legal/infra/provisioning/Actions).
**Next up:** qolgan audit items (user-action) → keyin **Muddato OS** platforma kengayishi (#181–#189, M3–M8, pastdagi bo'lim).

---

## 🧭 Muddato OS — Platform Vision (2026-06-06)

**Repositioning:** Muddato → **Muddato OS** — O'zbekiston bizneslari uchun *Subscription · Debt-Collection · Recurring-Payments* operatsion tizimi. Yagona maqsad: **"Kelishi kerak bo'lgan pullarni vaqtida yig'ish."** (CRM **emas**, Accounting **emas**.)

**Core Engine** (bitta dvijok, ko'p yo'nalish): `Organizations → Customers → Agreements → Payment Plans → Reminders → Payments → Analytics`. Hozir bu engine **installment'ga bog'langan**; OS uchun **vertical-agnostic** qilinadi (epic #181) — shundan keyin yangi yo'nalishlar (a'zolik/ijara/obuna) bitta to'lov+eslatma dvijogini qayta ishlatadi.

### Modul holati (founder roadmap → reallik)

| # | Modul | Maqsad | Holat | Qolgan ish | Epic |
|---|-------|--------|:-----:|-----------|:----:|
| 1 | HisobchiQarz | Qarz / bo'lib to'lash | ✅ Tayyor | = joriy mahsulot (Round 18–28) | — |
| 2 | EslatBot | Avto-eslatma (TG + SMS) | ✅ Tayyor | reminder cron + Eskiz (R18, R25) | — |
| — | **Core Engine** | Vertical-agnostic engine | ⚠️ Refactor | `Agreement.kind` + Payment-Plan cadence | **#181** |
| 3 | ClubPay | A'zolik (fitnes / kurs / coworking) | ❌ Yangi | QR access, attendance, freeze/extend | **#182** |
| 4 | IjaraBoshqar | Ijara | ❌ Yangi | properties, leases, utility, maintenance | **#183** |
| 5 | ObunaKanal | Telegram premium obuna | ❌ Yangi | auto invite/remove, MRR/churn | **#184** |
| 6 | Invoice & Billing | Mijozga hisob-faktura | ⚠️ Qisman | tenant-billing bor; customer-facing kerak | **#185** |
| 7 | CRM Lite | Lid / eslatma / vazifa | ⚠️ Qisman | leads / notes / tasks / follow-ups | **#186** |
| 8 | Financial Analytics | MRR / ARR / churn / LTV / cohort | ⚠️ Qisman | R24 reports bor; SaaS metrics kerak | **#187** |
| — | Mobile App | Phase 4 native | ❌ Keyin | ClubPay → Ijara → HisobchiQarz birinchi | **#188** |
| — | Monetization | Tiers + white-label | ⚠️ Qisman | premium-analytics gate, white-label | **#189** |

**Legend:** ✅ live · ⚠️ partial (reuse + extend) · ❌ net-new vertical. **GH:** milestone "Muddato OS — Platform Expansion" (#181–#189).

### Bosqichlar (remaining)
- **Poydevor:** #181 Core Engine generalization — M3–M5 uchun shart.
- **Wave A (recurring, engine'ga eng yaqin):** #182 ClubPay + #184 ObunaKanal.
- **Wave B:** #183 IjaraBoshqar + #185 customer Invoicing.
- **Wave C:** #186 CRM Lite + #187 advanced analytics.
- **Keyin:** #188 Mobile (Phase 4) · #189 white-label / premium.

> ✅ **Sequencing:** stabilization audit P0/P1 asosan yopildi + deploy qilindi — private KYC media (#172), subscription-top-up / invite money-race (#180, #135). (RLS prod holatini bir tekshiring.) Muddato OS vertical ishiga o'tish mumkin — `docs/AUDIT-2026-06.md`.

---

### ✅ Rounds done since last update
- **Round 17.5** — same-origin /api proxy (Cloudflare Pages Function), one-shot guards for login/callback → fixed Network Error + double-OAuth
- **Round 18** — APScheduler + 4 cron jobs (mark_overdue/late_fees/reminders/daily_briefing), UZ holidays 2026-2027 seed, Reminders tab test-send + holidays list
- **Round 19** — WeasyPrint PDF (contract + receipt), Pro+ custom HTML template editor with sandbox validation, /tenant/installments/{id}/contract.pdf + /tenant/payments/{id}/receipt.pdf
- **Round 20** — Click HMAC verify + 2-stage prepare/complete, Payme JSON-RPC 6 methods (Check/Create/Perform/Cancel/CheckTx/GetStatement), full idempotency, sandbox-ready
- **Round 21.1** — /me/summary + /me/installments + detail, ClientHomePage + ClientInstallmentDetailPage with smart headline (overdue/due_today/upcoming), schedule timeline
- **Round 21.2** — /me/payments/initiate + /me/payments/{id}/status polling, ClientPayPage method selector (Click/Payme/Cash deep-links)
- **Round 21.3** — /me/payments/upload-receipt multipart (6 MB cap), ClientReceiptUploadPage with mobile camera capture, owner Telegram notification
- **Round 21.4** — /me/installments/{id}/payoff-quote + /payoff, ClientPayoffPage with savings hero, early_payoff_discount_pct setting

Tests: 26 backend smoke tests (scheduler + pdf + payment webhooks) all passing.

### Round 17.4 — Closing the gaps ✅
Round 1-17.3 audit'idan kelib chiqqan "done deb belgilangan, ammo chala" ishlar yakunlandi:

**Backend**
- ✅ Tenant bot webhook dispatcher — `/api/bot/t/{tenant_id}/webhook` route qo'shildi. `tenant_settings.activate_tenant_bot` endi `secret_token` ham yuboradi (deterministik `HMAC(SECRET_KEY, tenant_id)`), per-tenant dispatcher + cached `Bot` instance.
- ✅ `CustomerStatus.pending` enum value qo'shildi (migration `d4e5pending`). Invitation claim flow `tenant_settings.auto_approve_customers` ni hurmat qiladi.
- ✅ `POST /tenant/customers/{id}/approve` + `/reject` endpoint'lari — moderation queue.
- ✅ Installment yaratish `pending` / `blocked` mijozlarda 409 qaytaradi (avval jim ravishda ruxsat berardi).
- ✅ `Plan.max_staff` cap `invite_staff` da enforce — limit oshsa 402.
- ✅ `Plan.max_custom_fields` cap `patch_settings` da enforce.
- ✅ `tenant_users.invitation_status` real ustun + API'da qaytadi (avval hardcoded `"active"`).
- ✅ `audit.record()` helper + 9 ta muhim mutation joylashtirildi (tenant.create, tenant.status_change, plan.update, customer.approve/reject, payment.approve/reject, staff.invite/revoke, invitation.create/claim, tenant.bot_activate). Round 18 cron shu helper'ga ulanadi.

**Frontend**
- ✅ Telegram in-app browser'ni Mini-App deb noto'g'ri aniqlash xatosi tuzatildi (`isInsideTelegramClient` faqat initData-bor signal'larga ishonadi).
- ✅ OIDC callback URL fragment'ni darhol tozalaydi (back-nav state_expired loop'ni o'chiradi).
- ✅ Axios `withCredentials: false` — iOS Safari ITP ostidagi cross-origin XHR blok yo'qoldi.
- ✅ `JoinPage` slug undefined ko'rinishi tuzatildi.
- ✅ `MeResponse.plan_code → planCode` to'g'ri alias bilan (`response_model_by_alias=True`).
- ✅ Eski `VITE_TELEGRAM_CLIENT_ID` env vars olib tashlandi.
- ✅ Marketing `RoadmapPage` strategiya bo'yicha yangilandi (Q1-Q4 2026 + 2027 H1/H2).
- ✅ `CustomersPage` — pending filter chip + count badge + Approve/Reject tugmalari `pending` status uchun.
- ✅ `useApproveCustomer` / `useRejectCustomer` mutation'lar.

---

## Strategic decisions (2026-05-28 brainstorm)

| # | Decision | Rationale |
|---|----------|-----------|
| 1 | **Primary persona focus**: Mijoz (end-customer) Mini-App + self-payment | Sotuvchining qo'l yukini 80% kamaytiradi; product-led growth driver |
| 2 | **Initial market segment**: Kichik telefon do'konlari (1-2 xodim, Toshkent + viloyat) | 5K+ TAM, mobil-first UX moslashadi |
| 3 | **Pricing model**: 14-kunlik trial → Lite (limited) / Pro (most-popular) / Premium (full) / Custom (pay-per-installment) | Admin plan editor moslashuvchan bo'lishi shart |
| 4 | **Per-installment Custom plan**: avto-taklif (200+ aktiv kredit) + self-service switch (enterprise-only **emas**) | Tenant'ning o'sishiga moslashtiriladigan revenue |
| 5 | **Customer Mini-App MVP scope**: (a) Mening to'lovlarim + countdown, (b) Hozir to'lash (Click/Payme/Humo/Uzcard), (c) Chek foto, (d) Early payoff + PDF | Hammasi MVP'ga kiradi |
| 6 | **Telefon-shop kit**: IMEI tracking + Kafil (guarantor) + Ish joyi/oylik + Cross-tenant blacklist | Bu segment'ga to'liq mos paket |
| 7 | **Cross-tenant blacklist**: **opt-in** (tenant qo'shadi, opt-in qilganlar ko'radi) | Maxfiylik + adolatli network effect |
| 8 | **SMS fallback** (Eskiz.uz): Round 25 (Telegram cron tayyor bo'lganidan keyin) | 30-40% mijoz Telegram'siz |
| 9 | **PDF shartnoma**: default UZ huquqiy template + Pro tenant custom upload | Tezkor onboarding + premium moslashuv |
| 10 | **Critical fix list**: (a) Daily cron, (b) PDF generation, (c) Click/Payme real, (d) Customer Mini-App | Bularsiz retention zaif |

---

## Round-by-round plan

> Har round bitta yangi chat'da bajariladi. Round oxirida commit + bu fayldagi "Status" `done` ga o'tkaziladi.

---

### Round 18 — Avtomatlashtirish poydevori ✅
**Status:** done — prod ✅
**Why first:** Click/Payme webhook'i ham, Mini-App'dagi countdown ham, reminder ham — bularning hammasi background job infra'ga muhtoj.

**Backend:**
- [x] APScheduler yoki Celery beat (Redis backend bilan) ulanish
- [x] `app/services/scheduler.py` — central job registry
- [x] Job: `mark_overdue_installments` (har 03:00 Asia/Tashkent)
  - aktiv installment, `next_due_date < today`, `paid_amount < principal` → `status = overdue`
  - audit log entry
- [x] Job: `apply_late_fees` (har 03:15)
  - overdue installment'larga `late_fee_pct_per_day * days_overdue * remaining_principal` qo'shish
  - `payments` jadvalida `method=late_fee`, `status=approved` row
- [x] Job: `send_reminders` (har 09:00)
  - `reminder_offsets_days = [3, 1, 0]` asosida har installment uchun keyingi due'ni tekshirish
  - Holiday calendar check (skip qilish)
  - Template render → Telegram notification (`services/notifications.py` mavjud)
  - `notification_prefs` per-customer hurmat qilish
- [x] `holidays` jadval (UZ rasmiy bayramlar: Mustaqillik, Konstitutsiya, Ramazon, Qurbon Hayit, Nowruz)
  - seed migration
- [x] `reminder_templates` JSON default seed (UZ + RU)
  - `before_due_3d`, `before_due_1d`, `due_today`, `overdue`, `owner_overdue_alert`

**Frontend:**
- [x] Tenant Settings → Reminders tab'da:
  - Template editor (variables hint chip'lari: `{customer_name}`, `{amount}`, `{due_date}`, `{contract_number}`)
  - "Test send to my Telegram" tugmasi
  - Holiday list (read-only)
- [x] Audit page'da cron execution log

**Tests:** unit (overdue logic), integration (full cron run on fixture data)

**Acceptance:** Manual: 1 ta installment'ning `next_due_date`'ini kechagi qil → cron run → status=overdue, late_fee qo'shilgan, notification yuborilgan.

---

### Round 19 — Shartnoma PDF + Receipt ✅
**Why next:** Real do'konda shartnoma'siz sotuv yo'q. Round 21 (Mini-App)'da ham PDF download tugmasi kerak.

**Backend:**
- [x] WeasyPrint ulanish (`uv add weasyprint` + system deps)
- [x] `app/services/pdf.py` — render service
- [x] `templates/contracts/default_uz.html` — UZ huquqiy formatda
  - Header: tenant logo + rekvizit (Settings'dan)
  - Mijoz ma'lumotlari + JSHSHIR + passport
  - Bo'lib to'lash sharti (jami summa, boshlang'ich, oylik, muddat)
  - Schedule jadvali (har oy due_date + amount)
  - Imzo blogi (mijoz + sotuvchi + kafil[lar])
  - Yuridik matn (yurist tasdiqlashi kerak)
- [x] `templates/receipts/default.html` — chek (80mm thermal + A4 ikkala variant)
- [x] `GET /tenant/installments/{id}/contract.pdf` (auth: tenant member yoki customer)
- [x] `GET /tenant/payments/{id}/receipt.pdf`
- [x] Custom template upload (Pro+):
  - `tenant_settings.contract_template_html` field qo'shish (migration)
  - Placeholder whitelist + validator (`{{customer_name}}`, etc.)
  - Preview endpoint
- [x] Signed URL TTL (1 soat) — Supabase Storage'ga upload qilib link berish (optional, hozircha streaming response)

**Frontend:**
- [x] Installment detail page'da "📄 Shartnoma PDF" + "🖨 Print" tugmalar
- [x] Payment row'da "🧾 Chek" tugma
- [x] Tenant Settings → "Shartnoma" yangi tab (Pro+ uchun: HTML editor + preview)

**Acceptance:** Lite plan tenant default template'da PDF chiqaradi; Pro plan tenant o'z HTML'ini yuklab, PDF'da unisi ko'rinadi.

---

### Round 20 — Click + Payme real implementation ✅
**Status:** stub bor (`app/api/webhooks/click.py`, `payme.py`)

**Backend:**
- [x] **Click**:
  - Sign verification (`md5(click_trans_id + service_id + secret_key + ...)`)
  - Stage 1 (`prepare`): tenant lookup by `service_id`, candidate Payment yaratish (status=`pending`, external_ref=`click_trans_id`)
  - Stage 2 (`complete`): existing Payment'ni approve, installment update, idempotent
  - Error codes (-1 sign, -2 amount, -5 trans not found)
- [x] **Payme** (JSON-RPC):
  - `CheckPerformTransaction` — installment + amount validate
  - `CreateTransaction` — pending Payment yaratish
  - `PerformTransaction` — approve
  - `CancelTransaction` — refund flow
  - `CheckTransaction`, `GetStatement` — read-only
  - Auth: Basic (Paycom:secret_key)
- [x] Idempotency: `external_ref` unique per provider
- [x] Retry queue (Redis) — agar approval'da installment update fail bo'lsa
- [x] Sandbox mode flag per tenant (test_mode)

**Frontend:**
- [x] Tenant Settings → Payments tab'ga:
  - "Sandbox / Production" toggle
  - "Webhook URL'larini ko'rsatish" (copy tugma) — Click/Payme dashboard'ga yopishtirish uchun
  - "Test webhook" tugma (mock POST)
  - Provider connection status indicator

**Acceptance:** Click sandbox transaction → muddato'da Payment.approved, Installment.paid_amount++.

---

### Round 21 — Mijoz Mini-App (asosiy fokus) ✅✅
**Bu roadmap'ning markaziy round'i.** 4 sub-round'ga bo'lib bajariladi, har biri alohida deploy.

#### 21.1 — Customer Home + My Installments
**Backend:**
- [x] `GET /me/installments` — Telegram initData auth, customer'ning aktiv installment'lari
- [x] `GET /me/installments/{id}` — detail + schedule + payment history
- [x] `GET /me/summary` — total qarz, bu oy due, overdue count

**Frontend:**
- [x] `/me` route — Customer Mini-App home
- [x] Installment kartochka: customer-friendly (no jargon): "Sizning telefoningiz", "Keyingi to'lov: 3 kundan keyin · 850,000 so'm"
- [x] Total qarz summary widget
- [x] Empty state (yangi mijoz)
- [x] i18n UZ + RU + (preview UZ kiril?)

#### 21.2 — Hozir to'lash flow
**Backend:**
- [x] `POST /me/payments/initiate` — body: `{installment_id, amount, method}`
  - `click`/`payme`: deep-link URL qaytaradi + pending payment yaratadi
  - `humo`/`uzcard`: tenant'ning provider'iga qarab (Atmos/Apelsin/Click-pass QR)
  - `cash`: chek foto yuborish flow (21.3)
- [x] `GET /me/payments/{id}/status` — polling endpoint (transaction holatini bilish)

**Frontend:**
- [x] Installment detail → "💳 To'lash" CTA
- [x] Method selector sahifa (Click logo / Payme logo / Humo / Uzcard / Naqd)
- [x] Deep-link redirect (Telegram'ga qaytib kelganda status check)
- [x] Success/failure screen + "Chek olish" tugma

#### 21.3 — Chek foto yuborish (offline naqd uchun)
**Backend:**
- [x] `POST /me/payments/upload-receipt` — Supabase Storage signed upload
- [x] Payment row `pending`, `receipt_image_url` set
- [x] Tenant owner'ga real-time Telegram: "Yangi chek tasdiqlash: <amount> dan <customer_name>" + WebApp tugma (approve sahifaga)
- [x] Tenant approve → mavjud `/tenant/payments/{id}/approve` ishlatiladi → mijozga "Chek tasdiqlandi" notification

**Frontend:**
- [x] Method selector'da "💵 Naqd" → photo upload sahifa (Telegram Camera API: `tg.showPopup` / file input)
- [x] Upload progress + retry
- [x] "Tasdiqlanmoqda…" status (polling)

#### 21.4 — Early payoff + PDF download
**Backend:**
- [x] `GET /me/installments/{id}/payoff-quote` — qoldiq principal (tenant agar early_payoff_discount sozlagan bo'lsa, applied)
- [x] `POST /me/installments/{id}/payoff` — early payoff payment initiate
- [x] `GET /me/installments/{id}/contract.pdf` — Round 19'dan customer access

**Frontend:**
- [x] Installment detail'da "🎯 Hozir hammasini yopish" sahifa
- [x] Qancha tejaysiz hisob (agar discount bor bo'lsa)
- [x] "Shartnoma PDF" yuklab olish
- [x] Notification preferences (per installment: Telegram/SMS toggle)

**Acceptance:** Telefon do'koni mijozi Mini-App'da o'z qarzini ko'radi, Click orqali to'laydi, chek download qiladi — sotuvchini bezovta qilmasdan.

---

### Round 22 — Telefon-shop UX kit ✅
**Why:** Target segment qulayligi.

**Backend:**
- [x] `customers` table'ga kengaytirish (migration `r22telefon`):
  - `employment_place: str | None`
  - `monthly_income: Decimal | None`
  - `mehnat_daftarchasi_photo_urls: list[str]`
- [x] `guarantors` jadval:
  - `id, tenant_id, full_name, phone, passport_series, passport_number, jshshir, relationship, telegram_id, address, photo_urls`
- [x] `installment_guarantors` join (installment_id, guarantor_id, sequence)
- [x] Guarantor uchun invitation flow (`kind=guarantor`; preset.installment_id bo'lsa avtomatik bog'lanadi)
- [x] `installment_items.serial_number` — UI exposure
- [x] IMEI uniqueness per tenant (soft warning + cross-tenant count, `GET /tenant/imei-check`)
- [x] Guarantor CRUD: `GET/POST/PATCH/DELETE /tenant/guarantors`

**Frontend:**
- [x] Customer form'ga 3 ta yangi field (employment, income, mehnat daftarchasi URL)
- [x] Installment create wizard'ga "Kafil qo'shish" qadam (0..N kafil + inline yangi kafil)
- [x] Item row'da QR/barcode scanner tugma (Telegram `showScanQrPopup`)
- [x] IMEI duplicate warning modal + inline badge

**Acceptance:** Sotuvchi telefon sotganda IMEI'ni scan qiladi, kafil ma'lumotini kiritadi (yoki invite link yuboradi), kafil o'z Mini-App'ida invitation'ni to'ldiradi.

---

### Round 23 — Cross-tenant Risk Layer (opt-in network) ✅
**Why:** Muddato'ning eng kuchli moat'i. Network effect — qancha tenant ko'p, shuncha qiymatli.

**Backend:**
- [x] `customer_risk_signals` jadval:
  - `id, jshshir_hash (sha256 + per-deployment salt), severity, source_tenant_id, created_at, expires_at, evidence_json`
  - severity enum: `late_30, late_60, late_90, charged_off, fraud_reported`
- [x] `tenant_settings.risk_network_opt_in: bool` (default `false`)
- [x] `app/services/risk.py`:
  - `score(customer) -> {tier: low|medium|high, signals: [...]}`
  - Internal (oldingi to'lovlar): on-time rate, late count, days_late_avg
  - External (cross-tenant): faqat opt-in tenant'lar uchun
- [x] Auto-publish: 60+ days overdue → 14 kun apellatsiya muddati → otherwise auto-signal yoziladi (`publish_risk_signals` cron, 03:30; debt cured → auto-withdraw)
- [x] Manual report endpoint: tenant "Bu mijoz firibgar" deb belgilashi mumkin (peer review yo'q hozircha, ammo audit log'da)

**Frontend:**
- [x] Tenant Settings → "Risk Network" yangi tab (toggle + tushuntirish + statistika)
- [x] Customer create/edit'da JSHSHIR validation'dan keyin risk badge:
  - Yashil: "Tarix toza"
  - Sariq: "1-2 belgi: o'rta xavf"
  - Qizil: "Yuqori xavf — N ta boshqa do'konda muammo"
- [x] Installment create modal'da risk-high mijoz uchun warning step (block emas — owner qaroriga)
- [x] Platform admin'da network statistics (total signals, opt-in tenant count, etc.)

**Notes:** Privacy guarantees honored — JSHSHIR never crosses tenant boundary (salted sha256 only), consuming tenants see only count+severity, external signals readable only by reciprocal opt-in tenants. 14-day appeal window before auto-publish. Tests: `tests/test_round23.py` (6 DB-free) + full suite 37 passed.

**Privacy guarantees:**
- JSHSHIR plaintext hech qachon cross-tenant'da chiqmaydi (faqat hash)
- Tenant faqat `signal_count + severity` ko'radi, source tenant'ni emas
- Mijoz "Mening yozuvlarim" (GDPR-style) — o'z signal'larini ko'rishi mumkin (Round 29+)

---

### Round 24 — Hisobotlar (Owner retention) ✅
**Why:** Biznes egasi har kuni ko'radigan ekran. Retention'ning eng katta omili.

**Backend:**
- [x] `app/api/reports.py` yangi modul:
  - [x] `GET /tenant/reports/aging` — buckets (0-30/31-60/61-90/90+)
  - [x] `GET /tenant/reports/cashflow?from=&to=&granularity=day|week|month`
  - [x] `GET /tenant/reports/staff-performance` — per-sotuvchi sotuv soni/summasi/komissiya
  - [x] `GET /tenant/reports/products` — brand/category breakdown
  - [x] `GET /tenant/reports/ltv` — customer LTV (top N)
  - [x] `GET /tenant/reports/margin` — cost_price'dan profit
- [x] Komissiya hisobi: `tenant_settings.commission_rate_pct` yoki per-staff `tenant_users.commission_rate_pct` (migration `r24_commission`)
- [x] Export: `?format=pdf|csv|xlsx` (CSV utf-8-sig, XLSX openpyxl, PDF WeasyPrint)
- [x] Cache (Redis) — 5 daqiqa TTL (best-effort)

**Frontend:**
- [x] `/tenant/reports` yangi sahifa
- [x] Filter bar: date range + granularity
- [x] 6 ta report card (Spark line, Donut, KPI + jadvallar)
- [x] "PDF / CSV / XLSX eksport" tugma har kartada (`downloadReport`)
- [x] Mobile-responsive

**Acceptance:** Owner Telegram'da har kuni 09:00 da "Bugungi briefing" notification oladi (cron'dan: due today, overdue, yesterday sales). ✅ `daily_owner_briefing_job` kecha yig'ilgan summani ham qo'shadi.

**Notes:** Backend smoke tests `tests/test_round24.py` (export bytes, endpoint registratsiyasi, komissiya ustunlari, migration chain). Suite: 42 passed / 1 skipped (PDF — WeasyPrint native libs faqat Docker'da).

---

### Round 25 — SMS Fallback (Eskiz.uz) ✅
**Why:** 30-40% telefon do'koni mijozi Telegram'siz.

**Backend:**
- [x] `notification_channels` jadval (per-customer):
  - `customer_id, channel (telegram|sms|email), is_primary, opted_in_at`
- [x] Eskiz.uz API client (`app/services/sms_eskiz.py`):
  - Auth (email+password → token, Redis cache + 401 re-login)
  - `send_sms(phone, text)` — UZ format validation, GSM-7/UCS-2 part estimate
  - Cost tracking (per-message, `sms_messages` audit log)
- [x] Reminder cron: Telegram fail OR no telegram_id → SMS fallback (budget + opt-out + same-day dedup gates)
- [x] `tenant_settings.sms_budget_uzs_per_month` (0 = off; per-tenant editable)
- [x] Pro+ feature: `sms_sender_alpha` (e.g. "MUDDATO" yoki tenant brand)
- [x] API: `GET /tenant/sms/usage`, `GET /tenant/sms/history`, `GET|PUT /tenant/customers/{id}/channels`

**Frontend:**
- [x] Customer form'da channel preferences UI (edit mode, telegram/sms/email opt-in + primary)
- [x] Tenant Settings → SMS tab (budget, usage gauge, sender, history)

**Acceptance:** Telegram-less mijozga 3 kun oldin SMS keladi: "Salom! 850,000 so'm to'lov 3 kundan keyin. MUDDATO".

**Notes:** Env-driven Eskiz client — `is_configured()` False until `ESKIZ_EMAIL`/`ESKIZ_PASSWORD` in `.env`, so reminders stay Telegram-only until sandbox creds wired. `[LEGAL_REVIEW]` marker in `sms_eskiz.py` re: PDPL + "Reklama to'g'risida" consent for non-reminder SMS. Tests: 49 passed / 1 skipped (PDF lib skip). Migration `r25sms` ← `r24commission`.

---

### Round 26 — Plan Editor + Self-service Signup ✅
**Backend:**
- [x] `Plan` model'iga qo'shimcha capability flags (mavjudlar tashqari):
  - `allow_pdf_template_upload`, `allow_api_keys`, `allow_outbound_webhooks`
  - `sms_included_per_month`, `commission_management`, `multi_branch`
  - `risk_network_access`, `reports_advanced`
- [x] `Plan.badge: str | None` (`limited` | `most_popular` | `full` | `custom` | NULL)
- [x] `Plan.price_per_installment: Decimal | None` (Custom plan uchun)
- [x] Platform admin CRUD UI bilan barcha capability'larni toggle qilish
- [x] Self-service signup endpoint:
  - `POST /auth/signup` — Telegram OAuth → user yaratish → trial tenant provision
  - `POST /auth/provision-trial` — authenticated OIDC signup completion (idempotent)
  - 14 kun trial countdown (`Tenant.trial_ends_at`)
  - Trial 3/1/0 kun qoldiqda owner'ga warning (cron `enforce_trials`)
  - Trial tugashi: status=`suspended` (read-only) → 14 kun → `blocked` (no access)

**Frontend:**
- [x] Platform admin Plans page'da kuchli editor (`EditPlanModal.tsx` capability toggle'lar bilan)
- [x] Marketing landing page'da plan'lar DB'dan dinamik (`GET /plans/public`)
- [x] `/:locale/signup` sahifa (Telegram OIDC → provision-trial → tenant)
- [x] Trial countdown banner (har sahifaning yuqorisida, X kun qoldi)
- [x] Trial expired / blocked empty state (`TrialBanner` + `BlockedGate`)

**Acceptance:** Yangi tenant Telegram orqali signup qiladi, 14 kun trial boshlanadi, admin esa plan'larni dashboard'dan tahrirlaydi. ✅

**Notes:** Trial lifecycle cron `enforce_trials` (kunlik 03:45 Tashkent): `demo`→`suspended` (trial tugaganda, `suspended_at` stamp), `suspended`→`blocked` (+14 kun), va 3/1/0 kun qoldiqda owner'larga Telegram ogohlantirish (Notification orqali dedup). Migration `r26plans` ← `r25sms`.

---

### Round 27 — Per-installment Custom plan + Billing ✅
**Backend:**
- [x] Subscription billing engine (`app/services/billing.py`):
  - Lite/Pro: monthly fixed (`Plan.price_monthly`)
  - Custom: `count(active+overdue installments) * price_per_installment`
  - Invoice generation (`generate_invoice`, idempotent per tenant/period)
- [x] Avto-taklif logikasi: `suggest_custom_switch` — Pro plan 150+ aktiv kredit va Custom arzonroq bo'lsa, savings banner
- [x] Self-service switch: `POST /tenant/plan-change` (owner-only) — trial/suspended → active, audit logged
- [x] Dunning: `run_dunning` — invoice unpaid past due → overdue, +3 kun → suspend, +14 kun → block
- [x] Invoice history endpoint: `GET /tenant/invoices`, `GET /tenant/billing`
- [x] Cron: `billing_cycle` (oyning 1-kuni 04:00) + `billing_dunning` (har kuni 04:15)
- [x] Invoice PDF: `GET /tenant/invoices/{id}/invoice.pdf` (WeasyPrint)
- Note: `Invoice.payment_method`/`provider_ref` ustunlari mavjud; Muddato'ning **platform-level Click/Payme to'lov integratsiyasi** keyingi bosqichga qoldirildi (env-driven, hozircha `manual`). [LEGAL_REVIEW] invoice matni + QQS.

**Frontend:**
- [x] Tenant Billing sahifasi (`/tenant/billing`, nav + route)
- [x] Current plan kartochka + plan picker + "Tanlash" confirm modal
- [x] Invoice list + PDF download (`downloadInvoicePdf`)
- [ ] Pay invoice flow (Click/Payme) — deferred, provider integratsiyasi bilan birga
- [x] "Custom plan'ga o'tish" savings banner Pro tenant'lar uchun (conditional)

**Acceptance:** Pro plan tenant 200 aktiv kreditga yetib bordi, banner ko'rdi, switch qildi; `compute_amount` 200 × 2,500 = 500K so'm hisoblaydi (test_round27).

**Done notes:** billing math + period bounds unit-tested DB-free; dunning idempotent (status guard). Migration `r27billing` (← `r26plans`), `invoices` jadval + `invoice_status` enum, `plan_code` enum qayta ishlatilgan (`create_type=False`).

---

### Round 28 — Inventar + Stock Movements ✅
**Backend:**
- [x] `stock_movements` jadval:
  - `id, tenant_id, product_id, qty (signed), kind (in|out|sale|return|writeoff|inventory), reason, by_user_id, related_installment_id, created_at`
- [x] Sotuv qilinganda avto-movement (kind=`sale`, qty=-N) — `create_installment` ichida `record_movement` chaqiriladi.
- [x] Excel/CSV import:
  - Customers: `POST /tenant/customers/import` (multipart: `file` + `mapping` JSON)
  - Products: `POST /tenant/products/import` (multipart: `file` + `mapping` JSON)
  - Preview step: `POST /tenant/import/preview` → columns + sample
- [x] Min stock alert: `products.min_stock_level` ustuni + `GET /tenant/inventory/low-stock` endpoint.

**Frontend:**
- [x] Product card'da Stock modal → movements timeline + qo'lda adjust (in/out/return/writeoff/inventory).
- [x] Bulk import wizard sahifa (`/:locale/tenant/import`) — upload → map columns → commit.
- [x] Low stock dashboard widget — overview sahifada.
- [x] ProductModal'da `min_stock_level` maydoni; product card'da low-stock pill.

**Done:**
- Backend ledger (`StockMovement`) + cache (`Product.stock`) bitta yozish yo'li (`inventory.record_movement`) orqali sinxron tutiladi.
- Alembic `r28_inventory` migration → `r27billing` ustiga.
- Test: `test_round28.py` (8/8 passed; jami 70/1s).

---

### Round 29+ — Keyingi bog' (planning'da, detal keyin)
- **Multi-filial (branches)** — bir tenant'da bir necha do'kon, kassa, sotuvchi
- **1C / SmartUp / OmonERP** export integratsiyasi
- **REST API + API keys + outbound webhooks** (Pro+)
- **Soliq Komiteti fiskalizatsiyasi** (online chek, Z-hisobot)
- **Refund / restructuring / partial payment** UI
- **Murabaha (Islamic finance)** calc + UI
- **Mobile native** (React Native) — yoki Telegram Mini-App'da to'xtab qolamiz?
- **Risk Network 2.0** — avto-flag, ML-based scoring
- **AI features**: passport OCR auto-fill, demand forecasting, LLM customer support chat
- **Loyalty / referral** — tenant'ning o'z mijozlari uchun
- **Telegram Stars** — micro-payments (current roadmap'da bor)
- **POS terminal** integratsiya (HumoPay, Apelsin, Uzcard)

---

## Open questions (kelajakda hal qilinadigan)

- [ ] Data residency: hozir Supabase Tokyo region. UZ enterprise tenant uchun UZ data residency talab qilinadi (Sh.M. qonuni 547-son). Q4 2026 yoki keyin hal.
- [ ] Yurist tomonidan tasdiqlangan shartnoma matni (Round 19 oldidan).
- [ ] Eskiz.uz vs Playmobile.uz pricing benchmark.
- [ ] Cross-tenant blacklist: GDPR-style "huquqlarni o'rganish" sahifasi mijoz uchun (qanday signal'lar bor, o'chirish so'rovi).
- [ ] Murabaha calc'ning huquqiy aniqligi (Markaziy bank Islom moliyasi tartiblari).

---

## Naming convention

- **Commits**: `Round NN: <short summary>` (subrounds: `NN.M`)
- **Branch**: hozircha `main`'ga to'g'ridan-to'g'ri commit (solo dev). Komanda kelganda `round/NN-summary` branch'lar.
- **Migration files**: `<round_id>_<short_slug>.py` — masalan `r18_scheduler_holidays.py`

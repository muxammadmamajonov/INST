# Consent & Lawful Basis (DRAFT) — #168

> **Status: mechanism implemented; consent TEXT is DRAFT for legal review.** The recording
> machinery (`app/services/consent.py` + `consent_records` table) is live. The exact wording
> below + the lawful-basis classification must be confirmed by a UZ-qualified lawyer
> **[LEGAL_REVIEW]** before public launch.

## What is captured
| Trigger | Subject | `kind` | Lawful basis (proposed) | Where recorded |
|---|---|---|---|---|
| Owner signs up / provisions a tenant | user | `terms` | `contract` (necessary to provide the service) | `onboarding.provision_tenant_from_intent` |
| Operator saves a customer with national-ID (passport / JSHSHIR) | customer | `kyc_processing` | `consent` (the data subject's explicit consent) | `tenant.create_customer` |

Each acceptance is an **immutable** row (`terms_version`, `accepted_at`, `lawful_basis`, `source`).
`TERMS_VERSION` is bumped when the text materially changes → triggers re-consent.

## Draft consent text **[LEGAL_REVIEW]**

**Terms (clickwrap at signup):**
> "Ro'yxatdan o'tish orqali siz Muddato Foydalanish shartlari va Maxfiylik siyosatini qabul qilasiz."
> *("By signing up you accept the Muddato Terms of Service and Privacy Policy.")*

**National-ID processing (collected by the operator from the customer):**
> "Men [Do'kon] tomonidan shaxsimni tasdiqlovchi hujjatlarim (pasport, JSHSHIR) bo'lib to'lash
> shartnomasi maqsadida yig'ilishi va qayta ishlanishiga, hamda Muddato platformasiga qayta
> ishlovchi sifatida berilishiga rozilik bildiraman."
> *("I consent to [Shop] collecting and processing my identity documents (passport, JSHSHIR) for
> the purpose of an installment agreement, and sharing them with Muddato as processor.")*

## To finalize (lawyer)
- Confirm lawful basis per data category under 547-son (consent vs contract vs legal obligation).
- Confirm whether **explicit, separately-evidenced** consent (not clickwrap) is required for
  national-ID — if so, add a per-customer signed-consent capture (the table already supports it;
  wire a UI checkbox + signature). 
- Localize RU + finalize wording. Link the Terms/Privacy URLs.

## Next (optional hardening)
A consent checkbox in the signup + customer-create UI (frontend) that posts an explicit
acceptance flag, rather than the current implied/clickwrap record. The backend already records
the event; this would make the acceptance an explicit user action.

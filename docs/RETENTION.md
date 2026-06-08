# Data Retention & Deletion Policy (DRAFT) — #172

> **Status: DRAFT.** The deletion *mechanisms* below are implemented and tested. The
> retention **durations** are placeholders that need a business/legal decision (Uzbek
> data-protection law + any financial-record-keeping obligations). Do not treat the
> durations as final until reviewed.

## Scope — the sensitive personal data we hold

| Data | Where it lives | Sensitivity |
|---|---|---|
| KYC media (passport / mehnat-daftarchasi photos, guarantor ID photos) | `kyc_blobs` — Postgres `data`, or a private object-store key (`object_key`) | **High** (government ID images) |
| Payment receipts (cash slips, bank transfers) | `receipt_blobs` — Postgres `data`, or a private object-store key | Medium-High |
| Customer / guarantor PII (name, phone, passport id, JSHSHIR, address) | `customers`, `guarantors` | High |
| Financial records (installments, payments, ledger) | `installments`, `payments`, `tenant_ledger` | Retained for accounting integrity (`ON DELETE RESTRICT`, never soft-deleted — #100) |

## Principle

Data-minimisation: personal data is deleted when it is no longer needed for the
purpose it was collected (servicing the installment) or required by law, whichever
is later. **KYC media in particular must not outlive the relationship with no
lifecycle** (the gap #172 closed).

## Deletion mechanisms (implemented)

| Trigger | What happens | Code |
|---|---|---|
| **Customer erasure** (DSAR / right-to-erasure, #167) | Anonymise the customer in place; delete their KYC + receipt blobs (object-store bytes **and** rows) | `privacy.erase_customer` |
| **Customer hard-delete** | Purge the customer's KYC photos + receipt images (bytes + rows) before the row is dropped | `privacy.purge_customer_media` → `delete_customer` |
| **Guarantor hard-delete** | Purge the guarantor's KYC photos (bytes + rows) | `privacy.purge_guarantor_media` → `delete_guarantor` |
| **Tenant deletion** | Bulk-delete **all** the tenant's KYC + receipt object-store objects before the FK cascade drops the rows | `privacy.purge_tenant_media` → `delete_tenant` |

All paths delete the **object-store object** (not just the DB row), so nothing is
orphaned in the bucket. In Postgres-only mode (no object store) the bytes live in the
DB row and are removed by the same delete/cascade.

## Retention durations — **TO DECIDE (business/legal)**

These are *proposals* pending review — fill in the real obligations:

- **KYC media:** retain while any installment for that customer is active **+ `<N>` years**
  after the last installment closes (regulatory ID-retention window — confirm with
  Uzbek law). After that, eligible for automated purge.
- **Receipts:** retain for the financial record-keeping period (**`<M>` years**,
  align with accounting/tax obligations), then purge the image (the ledger entry
  stays).
- **Closed/inactive customers with no live installments:** KYC media eligible for
  purge after **`<P>` months** of inactivity.

## Open follow-up — automated retention sweep (not yet built)

The mechanisms above are *event-driven* (on erase/delete). A **scheduled retention
sweep** (a worker cron, like the reminder/late-fee jobs) would enforce the durations
above by purging KYC media for closed/long-inactive records automatically. Recommended
once the durations are finalised:

1. Add the durations to `TenantSettings` or platform config.
2. A daily worker task that finds KYC/receipt blobs past their retention window
   (no active installment, beyond the cutoff) and calls the existing purge helpers.
3. Audit each purge (`customer.kyc_retention_purge`).

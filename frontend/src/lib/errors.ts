import i18n from '@/i18n';

/**
 * Turn an axios/API error into a clean, localized message for a toast.
 *
 * The backend returns short machine codes in `detail` (e.g. "customer_not_found").
 * We map the common ones to localized strings; anything unmapped falls back to a
 * humanized "Sentence case" of the code rather than the raw snake_case token, so
 * users never see `customer_not_found` verbatim.
 */
const CODE_KEYS: Record<string, string> = {
  customer_not_found: 'errors.customer_not_found',
  customer_has_open_installments: 'errors.customer_has_open_installments',
  customer_pending_approval: 'errors.customer_pending_approval',
  customer_blocked: 'errors.customer_blocked',
  installment_not_found: 'errors.installment_not_found',
  product_not_found: 'errors.product_not_found',
  amount_exceeds_remaining: 'errors.amount_exceeds_remaining',
  active_installment_cannot_be_deleted: 'errors.active_installment_cannot_be_deleted',
  only_draft_installment_can_be_deleted: 'errors.only_draft_installment_can_be_deleted',
  contract_number_conflict: 'errors.contract_number_conflict',
  plan_limit_reached: 'errors.plan_limit_reached',
  rate_limited: 'errors.rate_limited',
  no_tenant_membership: 'errors.no_tenant_membership',
  bad_mapping: 'errors.bad_mapping',
};

function humanize(code: string): string {
  const s = code.replace(/_/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function apiErrorMessage(err: unknown): string {
  const e = err as {
    code?: string;
    response?: { status?: number; data?: { detail?: unknown } };
    message?: string;
  };

  // Network / timeout failures never reach a response. axios surfaces the 20s
  // timeout (api.ts) as `ECONNABORTED` and a dropped/blocked request as
  // `ERR_NETWORK`; on flaky Uzbek mobile both fire often. Map them to a friendly
  // "check your connection" message instead of falling through to a generic one.
  if (!e?.response && (e?.code === 'ECONNABORTED' || e?.code === 'ERR_NETWORK')) {
    return i18n.t('errors.connection', 'Internet aloqasi yo‘q yoki sekin — qayta urinib ko‘ring');
  }

  const detail = e?.response?.data?.detail;
  // detail can be a string code or a structured {message} object.
  const code = typeof detail === 'string'
    ? detail
    : (detail && typeof detail === 'object' ? (detail as { message?: string }).message : undefined);

  if (code && CODE_KEYS[code]) return i18n.t(CODE_KEYS[code]);
  if (code && /^[a-z][a-z0-9_]*$/.test(code)) return humanize(code);   // unmapped snake_case → Sentence
  if (code) return code;                                                // already human text
  if (e?.response?.status === 429) return i18n.t('errors.rate_limited', 'Juda tez-tez — biroz keyin urinib ko‘ring');
  return i18n.t('common.errorLoading');
}

/** True when the error is a 404 (resource already gone / not found). */
export function isNotFound(err: unknown): boolean {
  return (err as { response?: { status?: number } })?.response?.status === 404;
}

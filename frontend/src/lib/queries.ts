/** Centralised TanStack Query hooks for the Muddato API. */
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export interface BizType { slug: string; name_uz: string; name_ru: string; emoji?: string }
export interface HowFoundOption { value: string; label_uz: string; label_ru: string }
export interface OnboardingOptions { business_types: BizType[]; how_found_options: HowFoundOption[] }
export function usePlatformReferralLink() {
  return useQuery({
    queryKey: ['platform', 'referral-link'],
    queryFn: async () => (await api.get<{ share_url: string }>('/platform/referrals/my-link')).data,
    staleTime: 5 * 60_000,
  });
}

export interface NotificationRow {
  id: string; kind: string; title: string; body: string | null;
  link: string | null; read: boolean; created_at: string;
}
export function useMyNotifications() {
  return useQuery({
    queryKey: ['me', 'notifications'],
    queryFn: async () => (await api.get<{ unread: number; items: NotificationRow[] }>('/me/notifications')).data,
    staleTime: 30_000,
  });
}

export function useOnboardingOptions() {
  return useQuery({
    queryKey: ['onboarding', 'options'],
    queryFn: async () => (await api.get<OnboardingOptions>('/onboarding/options')).data,
    staleTime: 5 * 60_000,
  });
}

export interface PlatformOverview {
  tenants_total: number;
  tenants_by_status: { active: number; demo: number; suspended: number; blocked: number };
  active_installments: number;
  pending_receipts: number;
  pending_tenant_count: number;
  mrr_estimate_uzs: number;
  approved_this_month_uzs: number;
  customers_total: number;
  revenue_series: { year: number; month: number; amount: number }[];
}

export function usePlatformOverview() {
  return useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: async () => (await api.get<PlatformOverview>('/platform/overview')).data,
    staleTime: 30_000,
  });
}

export interface PlatformPaymentRow {
  id: string;
  tenant_id: string;
  tenant_name: string;
  amount: number;
  method: string;
  status: 'pending' | 'approved' | 'rejected' | 'refunded';
  receipt_image_url: string | null;
  created_at: string;
  paid_at: string | null;
}
export interface PlatformPayments {
  collected_this_month_uzs: number;
  pending_amount_uzs: number;
  pending_count: number;
  items: PlatformPaymentRow[];
}
export function usePlatformPayments(statusFilter?: string) {
  return useQuery({
    queryKey: ['platform', 'payments', statusFilter ?? 'all'],
    queryFn: async () => (await api.get<PlatformPayments>('/platform/payments', {
      params: statusFilter ? { status_filter: statusFilter } : undefined,
    })).data,
    staleTime: 20_000,
  });
}

export interface TenantRow {
  id: string;
  slug: string;
  name: string;
  status: 'active' | 'demo' | 'suspended' | 'blocked';
  plan_code: string;
  locale: string;
  contact_phone: string | null;
  share_url?: string;
  created_at: string;
}

export interface TenantDetail {
  id: string; name: string; slug: string;
  status: 'active' | 'demo' | 'suspended' | 'blocked';
  plan_code: string;
  locale: string; contact_phone: string | null; billing_email: string | null;
  balance: number; created_at: string; trial_ends_at: string | null;
  plan_overrides?: { price_monthly?: number; limits?: Record<string, number | null>; overage?: Record<string, OverageRule> };
  stats: { customers: number; active_contracts: number; financed: number; received: number; staff: number };
}

export function useTenantDetail(id: string | null) {
  return useQuery({
    queryKey: ['platform', 'tenant-detail', id],
    queryFn: async () => (await api.get<TenantDetail>(`/platform/tenants/${id}/detail`)).data,
    enabled: !!id,
    staleTime: 10_000,
  });
}

export function usePlatformTenants(params?: { status?: string; limit?: number }) {
  return useQuery({
    queryKey: ['platform', 'tenants', params],
    queryFn: async () => {
      // The backend expects `status_filter`; map it so the status tabs actually
      // filter (otherwise every tab showed all tenants).
      const { data } = await api.get<{ items: TenantRow[]; total: number }>('/platform/tenants', {
        params: { status_filter: params?.status, limit: params?.limit },
      });
      return data;
    },
    staleTime: 15_000,
  });
}

export interface OverageRule { price: number; enabled: boolean; mode: 'soft' | 'hard' }
export type LimitKey = 'contract' | 'staff' | 'branch' | 'custom_field' | 'broadcast';

export interface PlanRow {
  id: string;
  code: string;   // free-form (R36): owner-chosen slug, no longer a fixed enum
  name_uz: string;
  name_ru: string;
  description_uz: string | null;
  description_ru: string | null;
  price_monthly: number;
  max_active_installments: number | null;
  features: Record<string, boolean>;
  is_active: boolean;
  // Capability flags — admin can rebalance per plan
  bot_mode: 'shared' | 'tenant';
  allow_custom_domain: boolean;
  max_custom_fields: number | null;
  max_staff: number | null;
  broadcasts_per_month: number | null;
  // Round 39 — subscription + overage model
  max_branches: number | null;
  overage: Record<string, OverageRule>;
  is_popular: boolean;
  is_public: boolean;
  is_contact_sales: boolean;
  // Round 26 capability flags + marketing badge + custom-plan unit price
  allow_pdf_template_upload: boolean;
  allow_api_keys: boolean;
  allow_outbound_webhooks: boolean;
  sms_included_per_month: number;
  commission_management: boolean;
  multi_branch: boolean;
  risk_network_access: boolean;
  reports_advanced: boolean;
  badge: 'limited' | 'most_popular' | 'full' | 'custom' | null;
  price_per_installment: number | null;
  sort_order: number;
}

// Public marketing-landing plan (GET /plans/public, no auth)
export interface PublicPlan {
  code: string;
  name_uz: string;
  name_ru: string;
  description_uz: string | null;
  description_ru: string | null;
  price_monthly: number;
  price_per_installment: number | null;
  max_active_installments: number | null;
  max_staff: number | null;
  max_branches: number | null;
  badge: 'limited' | 'most_popular' | 'full' | 'custom' | null;
  is_popular: boolean;
  is_contact_sales: boolean;
  overage: Record<string, OverageRule>;
  features: Record<string, boolean>;
  caps: {
    allow_custom_domain: boolean;
    allow_pdf_template_upload: boolean;
    allow_api_keys: boolean;
    allow_outbound_webhooks: boolean;
    sms_included_per_month: number;
    commission_management: boolean;
    multi_branch: boolean;
    risk_network_access: boolean;
    reports_advanced: boolean;
    max_custom_fields: number | null;
    broadcasts_per_month: number | null;
  };
}

export function usePublicPlans() {
  return useQuery({
    queryKey: ['public', 'plans'],
    queryFn: async () => (await api.get<{ items: PublicPlan[] }>('/plans/public')).data.items,
    staleTime: 5 * 60_000,
    // The global default is retry:false, but this is the public landing's
    // pricing — a single slow/cold-start hiccup must not strand the page on
    // "Tariflarni yuklab bo'lmadi". Retry a few times with backoff.
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
  });
}

export function usePlatformPlans() {
  return useQuery({
    queryKey: ['platform', 'plans'],
    queryFn: async () => (await api.get<{ items: PlanRow[] }>('/platform/plans')).data.items,
    staleTime: 60_000,
  });
}

// ── tenant ──────────────────────────────────────────────────────────────────

export interface TenantOverview {
  tenant: { id: string; name: string; status: string };
  debt_total_uzs: number;
  overdue_uzs: number;
  due_today_uzs: number;
  pending_receipts: number;
  installments_by_status: Record<string, number>;
}

export function useTenantOverview() {
  return useQuery({
    queryKey: ['tenant', 'overview'],
    queryFn: async () => (await api.get<TenantOverview>('/tenant/overview')).data,
    staleTime: 30_000,
  });
}

export interface CustomerRow {
  id: string;
  full_name: string;
  phone: string;
  secondary_phone: string | null;
  passport_series: string | null;
  passport_number: string | null;
  passport_id: string | null;
  jshshir: string | null;
  birthdate: string | null;
  address: string | null;
  // 'pending' = self-onboarded via invitation and waiting for owner
  // moderation (only when tenant has auto_approve_customers=false).
  status: 'pending' | 'active' | 'blocked';
  telegram_id: number | null;
  notes: string | null;
  employment_place: string | null;
  monthly_income: number | null;
  mehnat_daftarchasi_photo_urls: string[];
  created_at: string;
}

export function useTenantCustomers(params?: { q?: string; status_filter?: string; limit?: number }) {
  return useQuery({
    queryKey: ['tenant', 'customers', params],
    queryFn: async () => (await api.get<{ items: CustomerRow[]; total: number }>('/tenant/customers', { params })).data,
    staleTime: 15_000,
  });
}

// ── guarantors (kafil) ───────────────────────────────────────────────────────

export interface GuarantorRow {
  id: string;
  full_name: string;
  phone: string;
  passport_series: string | null;
  passport_number: string | null;
  jshshir: string | null;
  relationship: string | null;
  telegram_id: number | null;
  address: string | null;
  photo_urls: string[];
  created_at: string;
}

export function useTenantGuarantors(params?: { q?: string }) {
  return useQuery({
    queryKey: ['tenant', 'guarantors', params],
    queryFn: async () => (await api.get<{ items: GuarantorRow[]; total: number }>('/tenant/guarantors', { params })).data,
    staleTime: 15_000,
  });
}

export interface ImeiCheckResult {
  serial: string;
  in_tenant: boolean;
  in_tenant_count: number;
  cross_tenant_count: number;
}

/** Imperative IMEI/serial duplicate lookup (used by the installment wizard). */
export async function checkImei(serial: string): Promise<ImeiCheckResult> {
  return (await api.get<ImeiCheckResult>('/tenant/imei-check', { params: { serial } })).data;
}

// ── cross-tenant risk (Round 23) ──────────────────────────────────────────

export type RiskTier = 'low' | 'medium' | 'high';

export interface RiskScore {
  tier: RiskTier;
  has_jshshir: boolean;
  network_opted_in: boolean;
  internal: {
    installments_total: number;
    completed: number;
    active_overdue: number;
    approved_payments: number;
    late_fee_count: number;
    on_time_rate: number | null;
  };
  external: {
    signal_count: number;
    by_severity: Record<string, number>;
    worst_severity: string | null;
    distinct_shops: number;
  };
}

/** Risk profile for one of this tenant's customers. */
export async function fetchRiskScore(customerId: string): Promise<RiskScore> {
  return (await api.get<RiskScore>('/tenant/risk/score', { params: { customer_id: customerId } })).data;
}

export function useRiskScore(customerId: string | null | undefined) {
  return useQuery({
    queryKey: ['tenant', 'risk', 'score', customerId],
    queryFn: () => fetchRiskScore(customerId as string),
    enabled: !!customerId,
    staleTime: 30_000,
  });
}

export interface PlatformRiskStats {
  total_signals: number;
  by_status: Record<string, number>;
  published_by_severity: Record<string, number>;
  opt_in_tenant_count: number;
  flagged_customers: number;
}

export function usePlatformRiskStats() {
  return useQuery({
    queryKey: ['platform', 'risk', 'stats'],
    queryFn: async () => (await api.get<PlatformRiskStats>('/platform/risk/stats')).data,
    staleTime: 60_000,
  });
}

export interface ProductRow {
  id: string;
  sku: string | null;
  name_uz: string;
  name_ru: string | null;
  category: string | null;
  brand: string | null;
  catalog_model_id: string | null;
  base_price: number;
  cost_price: number | null;
  stock: number | null;
  min_stock_level: number | null;
  attributes: Record<string, unknown>;
  photo_urls: string[];
  is_active: boolean;
  created_at: string;
}

export function useTenantProducts(params?: { q?: string }) {
  return useQuery({
    queryKey: ['tenant', 'products', params],
    queryFn: async () => (await api.get<{ items: ProductRow[]; total: number }>('/tenant/products', { params })).data,
    staleTime: 15_000,
  });
}

// ── catalog (public reads) ──────────────────────────────────────────────────

export interface CatalogCategoryRow {
  id: string; slug: string; name_uz: string; name_ru: string;
  icon_key: string | null; icon_emoji: string | null; icon_url: string | null;
  attribute_schema: import('./catalogSchema').AttrField[];
  identifier_schema: import('./catalogSchema').IdField[];
  business_types: string[];
  sort_order: number; is_active: boolean;
  brand_count: number;
}
export interface CatalogBrandRow {
  id: string; category_id: string | null; category_ids: string[]; slug: string; name: string;
  logo_url: string | null; sort_order: number; is_active: boolean;
  model_count: number;
}
export interface CatalogModelRow {
  id: string; brand_id: string; category_id: string | null; slug: string; name: string;
  release_year: number | null; image_url: string | null;
  attributes_template: Record<string, string[]>;
  sort_order: number; is_active: boolean;
}
export interface CatalogColorRow {
  id: string; slug: string; name_uz: string; name_ru: string;
  hex: string | null; sort_order: number; is_active: boolean;
}

export function useCatalogCategories(businessType?: string | null) {
  return useQuery({
    queryKey: ['catalog', 'categories', businessType ?? 'all'],
    queryFn: async () => (await api.get<CatalogCategoryRow[]>('/catalog/categories', {
      params: businessType ? { business_type: businessType } : undefined,
    })).data,
    staleTime: 5 * 60_000,
  });
}

export function useCatalogBrands(categorySlug: string | null | undefined) {
  return useQuery({
    queryKey: ['catalog', 'brands', categorySlug],
    enabled: !!categorySlug,
    queryFn: async () => (await api.get<CatalogBrandRow[]>(`/catalog/categories/${categorySlug}/brands`)).data,
    staleTime: 5 * 60_000,
  });
}

export function useCatalogModels(brandId: string | null | undefined, categoryId?: string | null) {
  return useQuery({
    queryKey: ['catalog', 'models', brandId, categoryId ?? 'all'],
    enabled: !!brandId,
    queryFn: async () => (await api.get<CatalogModelRow[]>(`/catalog/brands/${brandId}/models`, {
      params: categoryId ? { category_id: categoryId } : undefined,
    })).data,
    staleTime: 5 * 60_000,
  });
}

/** Flat model list for the platform Products subpage (filter by category/brand + search). */
export function useCatalogModelsFlat(params: { category_id?: string; brand_id?: string; q?: string }) {
  return useQuery({
    queryKey: ['catalog', 'models-flat', params],
    queryFn: async () => (await api.get<CatalogModelRow[]>('/catalog/models', {
      params: {
        category_id: params.category_id || undefined,
        brand_id: params.brand_id || undefined,
        q: params.q || undefined,
      },
    })).data,
    staleTime: 60_000,
  });
}

export function useCatalogColors() {
  return useQuery({
    queryKey: ['catalog', 'colors'],
    queryFn: async () => (await api.get<CatalogColorRow[]>('/catalog/colors')).data,
    staleTime: 5 * 60_000,
  });
}

/** All brands across categories (for the Brands subpage + product create picker). */
export function useAllCatalogBrands() {
  return useQuery({
    queryKey: ['catalog', 'all-brands'],
    // (#199) One request to the batched /catalog/brands endpoint — replaces the old
    // 1 + N per-category fan-out (13+ round-trips) that made the brands page slow.
    queryFn: async () => (await api.get<CatalogBrandRow[]>('/catalog/brands')).data,
    staleTime: 2 * 60_000,
  });
}

export interface InstallmentRow {
  id: string;
  reference: string | null;
  contract_number: string | null;
  customer_id: string;
  customer_name: string | null;
  customer_phone: string | null;
  status: 'draft' | 'active' | 'overdue' | 'completed' | 'cancelled';
  total_amount: number;
  down_payment: number;
  principal: number;
  months: number;
  monthly_amount: number;
  paid_count: number;
  paid_amount: number;
  start_date: string | null;
  next_due_date: string | null;
  // Financing model the contract was written with. The backend already emits
  // these (see _installment_dict); surfacing them lets the edit modal rehydrate
  // the real terms instead of silently reverting to the tenant defaults.
  calc_formula: 'none' | 'markup' | 'annuity' | 'differentiated' | null;
  markup_pct: number | null;
  interest_rate: number | null;       // stored as a fraction (0.03 = 3%/mo)
}

export interface InstallmentDetail extends InstallmentRow {
  guarantors: { id: string; sequence: number; full_name: string; phone: string; relationship: string | null }[];
  items: { id: string; product_id: string | null; catalog_model_id: string | null; product_name_snapshot: string; variant_label: string | null; serial_number: string | null; qty: number; unit_price: number; line_total: number }[];
  payments: { id: string; amount: number; method: string; status: string; paid_at: string | null }[];
}
export function useTenantInstallmentDetail(id: string | null) {
  return useQuery({
    queryKey: ['tenant', 'installment', id],
    enabled: !!id,
    queryFn: async () => (await api.get<InstallmentDetail>(`/tenant/installments/${id}`)).data,
    staleTime: 10_000,
  });
}

export function useTenantInstallments(params?: { q?: string; status_filter?: string }) {
  return useQuery({
    queryKey: ['tenant', 'installments', params ?? null],
    queryFn: async () => (await api.get<{ items: InstallmentRow[]; total: number }>('/tenant/installments', { params })).data,
    staleTime: 15_000,
  });
}

export interface PaymentRow {
  id: string;
  installment_id: string;
  customer_id: string;
  customer_name: string | null;
  amount: number;
  method: 'cash' | 'card' | 'click' | 'payme' | 'transfer';
  status: 'pending' | 'approved' | 'rejected' | 'refunded';
  receipt_image_url: string | null;
  paid_at: string | null;
  created_at: string;
}

export function useTenantPayments() {
  return useQuery({
    queryKey: ['tenant', 'payments'],
    queryFn: async () => (await api.get<{ items: PaymentRow[]; total: number }>('/tenant/payments')).data,
    staleTime: 15_000,
  });
}

export interface BroadcastRow {
  id: string;
  title: string;
  body_uz: string;
  body_ru: string | null;
  media_url: string | null;
  button_label: string | null;
  button_url: string | null;
  target: 'all' | 'active' | 'overdue' | 'custom';
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';
  sent_count: number;
  failed_count: number;
  created_at: string | null;
  finished_at: string | null;
}

export function useTenantBroadcasts() {
  return useQuery({
    queryKey: ['tenant', 'broadcasts'],
    queryFn: async () => (await api.get<{ items: BroadcastRow[]; total: number }>('/tenant/broadcasts')).data,
    staleTime: 15_000,
  });
}

export interface StaffTodaySummary {
  received_today: number;
  pending_count: number;
  new_customers_today: number;
}
export function useStaffToday() {
  return useQuery({
    queryKey: ['tenant', 'staff-today'],
    queryFn: async () => (await api.get<StaffTodaySummary>('/tenant/staff-today')).data,
    staleTime: 30_000,
  });
}

// ── tenant settings + staff ───────────────────────────────────────────

export interface CustomFieldDef {
  key:      string;
  label:    string;
  type:     'text' | 'phone' | 'date' | 'file' | 'select' | 'number' | 'imei';
  required: boolean;
  options?:    string[];     // for `select`
  max_length?: number;       // cap input length (e.g. IMEI = 14)
  integer?:    boolean;      // digits only
  order?:      number;
}

export interface TenantSettingsBundle {
  profile: {
    business_name: string | null;
    logo_url: string | null;
    address: string | null;
    contact_phone: string | null;
    contact_email: string | null;
    contact_telegram: string | null;
    business_hours: { start?: string; end?: string };
    currency: string;
    default_locale: string;
    receipt_footer: string | null;
    business_type: string | null;
    business_type_other: string | null;
  };
  reminders: {
    reminder_target: 'owner' | 'channel' | 'both';
    reminder_channel_id: string | null;
    reminder_overdue_every_days: number;
    reminder_offsets_days: number[];
    reminder_templates: Record<string, string>;
    notification_prefs: Record<string, unknown>;
  };
  calc: {
    default_calc_formula: 'none' | 'annuity' | 'differentiated' | 'markup';
    default_markup_pct: number;
    default_max_months: number;
    default_late_fee_pct_per_day: number;
    default_min_down_pct: number;
    early_payoff_discount_pct: number;
  };
  payments: {
    payment_methods: {
      cash?: boolean; card?: boolean; click?: boolean; payme?: boolean; transfer?: boolean;
      // Receiving cards customers transfer to (R36). Stored in the same JSON blob.
      cards?: import('@/components/ui/CardManager').PayoutCard[];
    };
    click_merchant_id: string | null;
    click_service_id: string | null;
    click_secret_key: string | null;
    payme_merchant_id: string | null;
    payme_secret_key: string | null;
    card_payment_instructions: string | null;
  };
  bot?: {
    bot_mode: 'shared' | 'tenant';
    bot_username: string | null;
    bot_activated_at: string | null;
    plan_allows_bot: boolean;
  };
  customer_form?: {
    fields: CustomFieldDef[];
    auto_approve: boolean;
  };
  product_form?: {
    fields: CustomFieldDef[];
  };
  risk?: {
    risk_network_opt_in: boolean;
  };
  sms?: {
    sms_budget_uzs_per_month: number;
    sms_sender_alpha: string | null;
  };
}

export interface InvitationRow {
  id: string;
  token: string;
  kind: 'customer' | 'staff' | 'guarantor';
  role: string | null;
  web_url: string;
  telegram_url: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

export function useTenantInvitations(params?: { kind?: 'customer' | 'staff' | 'guarantor'; only_open?: boolean }) {
  return useQuery({
    queryKey: ['tenant', 'invitations', params],
    queryFn: async () => (await api.get<InvitationRow[]>('/tenant/invitations', { params })).data,
    staleTime: 30_000,
  });
}

export function useTenantSettings() {
  return useQuery({
    queryKey: ['tenant', 'settings'],
    queryFn: async () => (await api.get<TenantSettingsBundle>('/tenant/settings')).data,
    staleTime: 30_000,
  });
}

// ── SMS fallback (Round 25) ───────────────────────────────────────────────
export interface SmsUsage {
  configured: boolean;
  budget_uzs_per_month: number;
  spent_this_month: number;
  remaining: number;
  sender: string | null;
  sent_count: number;
  failed_count: number;
}

export interface SmsHistoryRow {
  id: string;
  customer_id: string | null;
  phone: string;
  text: string;
  parts: number;
  cost_uzs: number;
  status: 'pending' | 'sent' | 'failed';
  kind: string;
  error: string | null;
  created_at: string | null;
}

export type ChannelType = 'telegram' | 'sms' | 'email';

export interface CustomerChannel {
  channel: ChannelType;
  is_primary: boolean;
  opted_in: boolean;
  opted_in_at: string | null;
}

export function useSmsUsage() {
  return useQuery({
    queryKey: ['tenant', 'sms', 'usage'],
    queryFn: async () => (await api.get<SmsUsage>('/tenant/sms/usage')).data,
    staleTime: 30_000,
  });
}

export function useSmsHistory(limit = 50) {
  return useQuery({
    queryKey: ['tenant', 'sms', 'history', limit],
    queryFn: async () => (await api.get<SmsHistoryRow[]>('/tenant/sms/history', { params: { limit } })).data,
    staleTime: 30_000,
  });
}

export function useCustomerChannels(customerId: string | undefined) {
  return useQuery({
    queryKey: ['tenant', 'customer', customerId, 'channels'],
    queryFn: async () =>
      (await api.get<CustomerChannel[]>(`/tenant/customers/${customerId}/channels`)).data,
    enabled: !!customerId,
    staleTime: 30_000,
  });
}

export interface StaffRow {
  id: string;
  telegram_id: number;
  telegram_username: string | null;
  first_name: string | null;
  last_name: string | null;
  role: 'owner' | 'manager' | 'sales';
  is_active: boolean;
  last_seen_at: string | null;
  invitation_status: string;
}

export function useTenantStaff() {
  return useQuery({
    queryKey: ['tenant', 'staff'],
    queryFn: async () => (await api.get<StaffRow[]>('/tenant/staff')).data,
    staleTime: 30_000,
  });
}

// ── platform: admins / audit / promos / ads / referrals / settings ─────────

export interface AdminRow {
  id: string; telegram_id: number; telegram_username: string | null;
  first_name: string | null; last_name: string | null;
  photo_url: string | null;
  platform_role: string; is_active: boolean;
  last_seen_at: string | null; created_at: string;
}
export function usePlatformAdmins() {
  return useQuery({
    queryKey: ['platform', 'admins'],
    queryFn: async () => (await api.get<{ items: AdminRow[] }>('/platform/admins')).data.items,
    staleTime: 60_000,
  });
}

export interface AuditRow {
  id: string; tenant_id: string | null; actor_user_id: string | null;
  action: string; entity_type: string | null; entity_id: string | null;
  ip: string | null; created_at: string;
}
export interface AuditFilters {
  action?: string; tenant_id?: string; date_from?: string; date_to?: string;
  limit?: number; offset?: number;
}
export function usePlatformAudit(filters?: AuditFilters) {
  return useQuery({
    queryKey: ['platform', 'audit', filters ?? {}],
    queryFn: async () => (await api.get<{ items: AuditRow[]; total: number; actions: string[] }>(
      '/platform/audit',
      { params: {
        action: filters?.action || undefined,
        tenant_id: filters?.tenant_id || undefined,
        date_from: filters?.date_from || undefined,
        date_to: filters?.date_to || undefined,
        limit: filters?.limit ?? undefined,
        offset: filters?.offset ?? undefined,
      } },
    )).data,
    staleTime: 30_000,
  });
}

export interface PromoRow {
  id: string; code: string; description: string | null;
  kind: 'percent' | 'fixed'; value: number;
  max_uses: number | null; used_count: number;
  valid_from: string | null; valid_until: string | null; is_active: boolean;
}
export function usePlatformPromos() {
  return useQuery({
    queryKey: ['platform', 'promos'],
    queryFn: async () => (await api.get<{ items: PromoRow[] }>('/platform/promos')).data.items,
    staleTime: 30_000,
  });
}

export interface AdRow {
  id: string; name: string; channel: string; status: string;
  budget: number; spent: number; leads_count: number; converted_tenants: number;
  started_at: string | null; ended_at: string | null; notes?: string | null;
}
export function usePlatformAds() {
  return useQuery({
    queryKey: ['platform', 'ads'],
    queryFn: async () => (await api.get<{ items: AdRow[] }>('/platform/ads')).data.items,
    staleTime: 30_000,
  });
}

export interface ReferralRow {
  id: string; referrer_user_id: string; referrer_name: string | null;
  referee_tenant_id: string | null; referee_name: string | null;
  status: string; credit_amount: number; notes: string | null; created_at: string;
}
export function usePlatformReferrals() {
  return useQuery({
    queryKey: ['platform', 'referrals'],
    queryFn: async () => (await api.get<{ items: ReferralRow[] }>('/platform/referrals')).data.items,
    staleTime: 60_000,
  });
}

export interface TopupReviewRow {
  id: string; tenant_id: string; tenant_name: string;
  amount: number; method: 'card' | 'payme' | 'click';
  status: 'pending' | 'paid' | 'rejected';
  receipt_url: string | null; created_at: string;
}
export function usePlatformTopups(status = 'pending') {
  return useQuery({
    queryKey: ['platform', 'topups', status],
    queryFn: async () => (await api.get<{ items: TopupReviewRow[] }>(
      '/platform/topups', { params: { status_filter: status } },
    )).data.items,
    staleTime: 15_000,
  });
}

export interface SettingRow { key: string; value: unknown; description: string | null }
export function usePlatformSettings() {
  return useQuery({
    queryKey: ['platform', 'settings'],
    queryFn: async () => (await api.get<{ items: SettingRow[] }>('/platform/settings')).data.items,
    staleTime: 60_000,
  });
}


// ── Customer (Mini-App) /me/* queries — Round 21.1 ────────────────────────

export interface MyInstallmentHeadline {
  kind: 'upcoming' | 'due_today' | 'overdue';
  days?: number;
  due_date?: string;
  amount?: string;
}

export interface MyInstallmentRow {
  id: string;
  tenant_id: string;
  tenant_name: string;
  tenant_logo: string | null;
  contract_number: string | null;
  reference: string | null;
  item_summary: string;
  principal: string;
  paid_amount: string;
  remaining: string;
  monthly_amount: string;
  months: number;
  paid_count: number;
  status: 'draft' | 'active' | 'overdue' | 'completed' | 'cancelled';
  next_due_date: string | null;
  headline: MyInstallmentHeadline | null;
  start_date: string | null;
}

export interface MySummary {
  total_outstanding: string;
  due_this_month: string;
  due_today: string;
  overdue_count: number;
  installments_count: number;
  next_due_date: string | null;
  next_due_amount: string;
}

export function useMySummary() {
  return useQuery({
    queryKey: ['me', 'summary'],
    queryFn: async () => (await api.get<MySummary>('/me/summary')).data,
    staleTime: 30_000,
  });
}

export function useMyInstallments(filter: 'open' | 'completed' | 'all' = 'open') {
  return useQuery({
    queryKey: ['me', 'installments', filter],
    queryFn: async () =>
      (await api.get<MyInstallmentRow[]>('/me/installments', { params: { status_filter: filter } })).data,
    staleTime: 30_000,
  });
}

export interface MyInstallmentDetail {
  id: string;
  tenant: {
    id: string; name: string; logo: string | null; slug: string;
    address?: string | null; phone?: string | null; telegram?: string | null;
    hours?: { start?: string; end?: string } | null;
  };
  contract_number: string | null;
  reference: string | null;
  status: 'draft' | 'active' | 'overdue' | 'completed' | 'cancelled';
  principal: string;
  paid_amount: string;
  remaining: string;
  monthly_amount: string;
  total_amount: string;
  down_payment: string;
  months: number;
  paid_count: number;
  start_date: string | null;
  next_due_date: string | null;
  headline: MyInstallmentHeadline | null;
  items: Array<{
    name: string; variant: string | null; serial: string | null;
    qty: number; unit_price: string; line_total: string;
  }>;
  schedule: Array<{
    n: number; due_date: string | null; amount: string;
    status: 'paid' | 'next' | 'future';
  }>;
  payments: Array<{
    id: string; amount: string; method: string; status: string;
    paid_at: string | null; external_ref: string | null;
    receipt_image_url: string | null;
  }>;
}

export function useMyInstallment(id: string | undefined) {
  return useQuery({
    queryKey: ['me', 'installment', id],
    queryFn: async () => (await api.get<MyInstallmentDetail>(`/me/installments/${id}`)).data,
    enabled: !!id,
    staleTime: 15_000,
  });
}

// ── Reports (Round 24) ───────────────────────────────────────────────────────

export interface AgingBucket { count: number; outstanding: number }
export interface AgingReport {
  as_of: string;
  buckets: { b0_30: AgingBucket; b31_60: AgingBucket; b61_90: AgingBucket; b90_plus: AgingBucket };
  total_outstanding: number;
  total_count: number;
}
export interface CashflowReport {
  from: string; to: string; granularity: string;
  series: { period: string; count: number; amount: number }[];
  total: number;
}
export interface StaffPerfRow {
  user_id: string | null; name: string; sales_count: number;
  volume: number; commission_rate_pct: number; commission: number;
}
export interface StaffReport {
  default_rate_pct: number; staff: StaffPerfRow[];
  total_volume: number; total_commission: number;
}
export interface ProductsReport {
  rows: { brand: string; category: string; qty: number; revenue: number }[];
  total_revenue: number; total_qty: number;
}
export interface LtvReport {
  limit: number;
  customers: { customer_id: string; name: string; phone: string | null;
    contracts: number; lifetime_value: number; paid: number }[];
}
export interface MarginReport {
  revenue: number; cost_known: number; gross_profit: number;
  margin_pct: number; qty_with_cost: number; qty_total: number;
}

export type Granularity = 'day' | 'week' | 'month';

export function useReportAging() {
  return useQuery({
    queryKey: ['tenant', 'reports', 'aging'],
    queryFn: async () => (await api.get<AgingReport>('/tenant/reports/aging')).data,
    staleTime: 60_000,
  });
}
export function useReportCashflow(p: { from?: string; to?: string; granularity?: Granularity }) {
  return useQuery({
    queryKey: ['tenant', 'reports', 'cashflow', p],
    queryFn: async () => (await api.get<CashflowReport>('/tenant/reports/cashflow', {
      params: { from: p.from, to: p.to, granularity: p.granularity },
    })).data,
    staleTime: 60_000,
  });
}
export function useReportStaff() {
  return useQuery({
    queryKey: ['tenant', 'reports', 'staff'],
    queryFn: async () => (await api.get<StaffReport>('/tenant/reports/staff-performance')).data,
    staleTime: 60_000,
  });
}
export function useReportProducts() {
  return useQuery({
    queryKey: ['tenant', 'reports', 'products'],
    queryFn: async () => (await api.get<ProductsReport>('/tenant/reports/products')).data,
    staleTime: 60_000,
  });
}
export function useReportLtv(limit = 20) {
  return useQuery({
    queryKey: ['tenant', 'reports', 'ltv', limit],
    queryFn: async () => (await api.get<LtvReport>('/tenant/reports/ltv', { params: { limit } })).data,
    staleTime: 60_000,
  });
}
export function useReportMargin() {
  return useQuery({
    queryKey: ['tenant', 'reports', 'margin'],
    queryFn: async () => (await api.get<MarginReport>('/tenant/reports/margin')).data,
    staleTime: 60_000,
  });
}

/** Download a report export (csv|xlsx|pdf) via the authed axios client and
 *  trigger a browser save. Keeps the Bearer + same-origin proxy semantics. */
export async function downloadReport(
  path: string, format: 'csv' | 'xlsx' | 'pdf', params?: Record<string, unknown>,
): Promise<void> {
  const res = await api.get(path, { params: { ...params, format }, responseType: 'blob' });
  const cd = String(res.headers['content-disposition'] ?? '');
  const m = cd.match(/filename="([^"]+)"/);
  const name = m?.[1] ?? `report.${format}`;
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click();
  a.remove(); URL.revokeObjectURL(url);
}

/** (#206) Deliver a report export to the tenant owner's Telegram via the bot
 *  instead of a browser download. Returns how many owner chats it reached. */
export async function sendReportToTelegram(
  path: string, format: 'csv' | 'xlsx' | 'pdf', params?: Record<string, unknown>,
): Promise<number> {
  const res = await api.get<{ sent: number; filename: string }>(
    path, { params: { ...params, format, deliver: 'telegram' } },
  );
  return res.data.sent;
}

export interface PlatformBroadcastRow {
  id: string;
  title: string;
  body_uz: string;
  body_ru?: string | null;
  media_url?: string | null;
  button_label?: string | null;
  button_url?: string | null;
  segment?: string;
  status: string;
  sent_count: number;
  failed_count: number;
  created_at: string | null;
}

/** (#203) Recent platform-wide (HQ) broadcasts. */
export function usePlatformBroadcasts() {
  return useQuery({
    queryKey: ['platform', 'broadcasts'],
    queryFn: async () => (await api.get<{ items: PlatformBroadcastRow[]; total: number }>('/platform/broadcasts')).data,
  });
}

export interface SegmentRow { key: string; label_uz: string; label_ru: string; count: number }

/** Recipient counts per user segment — powers the broadcast reach preview. */
export function usePlatformSegments() {
  return useQuery({
    queryKey: ['platform', 'segments'],
    queryFn: async () => (await api.get<{ segments: SegmentRow[] }>('/platform/users/segments')).data.segments,
  });
}

export interface PlatformUserRow {
  id: string;
  telegram_id: number | null;
  telegram_username: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  locale: string | null;
  platform_role: string | null;
  is_client: boolean;
  memberships: { tenant: string; role: string; status: string }[];
  created_at: string | null;
  last_seen_at: string | null;
}

/** All Muddato users (Telegram recipients), filterable by segment + search. */
export function usePlatformUsers(params: { segment: string; q: string; limit: number; offset: number }) {
  return useQuery({
    queryKey: ['platform', 'users', params],
    queryFn: async () => (await api.get<{ items: PlatformUserRow[]; total: number; limit: number; offset: number }>(
      '/platform/users',
      { params: { segment: params.segment, q: params.q || undefined, limit: params.limit, offset: params.offset } },
    )).data,
    placeholderData: (prev) => prev,
  });
}

// ── billing (Round 27) ───────────────────────────────────────────────────────

export interface InvoiceRow {
  id: string;
  plan_code: string;
  period_start: string;
  period_end: string;
  active_installments_count: number | null;
  unit_price: string | null;
  amount: string;
  status: 'open' | 'paid' | 'overdue' | 'void';
  line_items: { lines?: Array<{ label: string; qty: number; unit_price: string; total: string }> } | null;
  issued_at: string | null;
  due_at: string | null;
  paid_at: string | null;
  payment_method: string | null;
}

export interface UpgradeSuggestion {
  to_plan: string;
  to_plan_name: string;
  current_projected: string;
  plan_price: string;
  message: string;
}

export interface TenantBilling {
  plan_code: string;
  status: string;
  trial_ends_at: string | null;
  active_installments: number;
  limits: Record<string, number | null>;
  overage: Record<string, OverageRule>;
  base_price: number;
  projected: {
    amount: string;
    active_count: number;
    included_contracts: number | null;
    contract_overage_price: number | null;
    line_items: InvoiceRow['line_items'];
  } | null;
  suggestion: UpgradeSuggestion | null;
  last_invoice: InvoiceRow | null;
}

export function useTenantBilling() {
  return useQuery({
    queryKey: ['tenant', 'billing'],
    queryFn: async () => (await api.get<TenantBilling>('/tenant/billing')).data,
  });
}

export function useTenantInvoices() {
  return useQuery({
    queryKey: ['tenant', 'invoices'],
    queryFn: async () => (await api.get<InvoiceRow[]>('/tenant/invoices')).data,
  });
}

export async function changeTenantPlan(planCode: string) {
  return (await api.post<{ plan_code: string; status: string }>(
    '/tenant/plan-change', { plan_code: planCode },
  )).data;
}

// ── balance top-up / online checkout (R37) ───────────────────────────────────

export interface TopupInfo {
  balance: number;
  terms: { uz: string; ru: string };
  cards: import('@/components/ui/CardManager').PayoutCard[];
  providers: { payme: boolean; click: boolean };
}
export function useTenantTopupInfo() {
  return useQuery({
    queryKey: ['tenant', 'topup-info'],
    queryFn: async () => (await api.get<TopupInfo>('/tenant/billing/topup-info')).data,
    staleTime: 30_000,
  });
}

export interface TopupRow {
  id: string; amount: number; method: 'card' | 'payme' | 'click';
  status: 'pending' | 'paid' | 'rejected'; created_at: string;
  dest_card_label?: string | null;
}
export function useTenantTopups() {
  return useQuery({
    queryKey: ['tenant', 'topups'],
    queryFn: async () => (await api.get<TopupRow[]>('/tenant/billing/topups')).data,
    staleTime: 15_000,
  });
}

export async function createTopup(
  args: { amount: number; method: 'card' | 'payme' | 'click'; receipt?: File; card_id?: string },
): Promise<{ id: string; status: string; checkout_url: string | null }> {
  const fd = new FormData();
  fd.append('amount', String(args.amount));
  fd.append('method', args.method);
  if (args.receipt) fd.append('receipt', args.receipt);
  if (args.card_id) fd.append('card_id', args.card_id);
  return (await api.post('/tenant/billing/topup', fd)).data;
}

export async function downloadInvoicePdf(invoiceId: string): Promise<void> {
  const res = await api.get(`/tenant/invoices/${invoiceId}/invoice.pdf`, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = url; a.download = `invoice-${invoiceId}.pdf`;
  document.body.appendChild(a); a.click();
  a.remove(); URL.revokeObjectURL(url);
}

// ── inventory / stock movements (Round 28) ──────────────────────────────────

export interface MovementRow {
  id: string;
  product_id: string;
  qty: number;
  kind: 'in' | 'out' | 'sale' | 'return' | 'writeoff' | 'inventory';
  reason: string | null;
  by_user_id: string | null;
  related_installment_id: string | null;
  created_at: string | null;
}

export function useProductMovements(productId: string | null | undefined) {
  return useQuery({
    queryKey: ['tenant', 'product-movements', productId],
    queryFn: async () =>
      (await api.get<MovementRow[]>(`/tenant/products/${productId}/movements`)).data,
    enabled: !!productId,
  });
}

export interface LowStockRow {
  id: string;
  name_uz: string;
  sku: string | null;
  stock: number | null;
  min_stock_level: number | null;
}

export function useLowStock() {
  return useQuery({
    queryKey: ['tenant', 'low-stock'],
    queryFn: async () => (await api.get<LowStockRow[]>('/tenant/inventory/low-stock')).data,
    staleTime: 30_000,
  });
}

export interface StockAdjustBody {
  qty: number;
  kind: 'in' | 'out' | 'return' | 'writeoff' | 'inventory';
  reason?: string | null;
}

export async function adjustStock(productId: string, body: StockAdjustBody) {
  return (await api.post<{ movement: MovementRow; stock: number | null }>(
    `/tenant/products/${productId}/stock-adjust`, body,
  )).data;
}

// ── Excel / CSV import wizard (Round 28) ────────────────────────────────────

export interface ImportPreview {
  columns: string[];
  sample: Record<string, string>[];
  total_rows: number;
}

export interface ImportResult {
  /** false → nothing was imported (the file had errors); fix and retry. */
  ok?: boolean;
  total?: number;
  created: number;
  skipped: number;
  errors: { row: number; error: string; fields?: string[] }[];
}

export async function importPreview(file: File): Promise<ImportPreview> {
  const fd = new FormData();
  fd.append('file', file);
  return (await api.post<ImportPreview>('/tenant/import/preview', fd)).data;
}

export async function importCommit(
  target: 'products' | 'customers',
  file: File,
  mapping: Record<string, string>,
): Promise<ImportResult> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('mapping', JSON.stringify(mapping));
  return (await api.post<ImportResult>(`/tenant/${target}/import`, fd)).data;
}


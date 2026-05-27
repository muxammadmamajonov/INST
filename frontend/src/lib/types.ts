export type PrincipalType = "platform" | "tenant_admin" | "client";

export interface Principal {
  type: PrincipalType;
  role?: string | null;
  telegram_id?: number | null;
  user_id?: string | null;
  tenant_id?: string | null;
  name?: string | null;
}

export interface Membership {
  tenant_id: string;
  business_name: string;
  role: string;
  status: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  principal: Principal;
  memberships: Membership[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
}

export interface Plan {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  price: number;
  currency: string;
  billing_period_days: number;
  demo_available: boolean;
  demo_days: number;
  client_limit?: number | null;
  product_limit?: number | null;
  active_installment_limit?: number | null;
  broadcast_enabled: boolean;
  platform_ads_enabled: boolean;
  is_active: boolean;
}

export interface Tenant {
  id: string;
  business_name: string;
  bot_username?: string | null;
  bot_status: string;
  status: string;
  plan_id?: string | null;
  balance: number;
  billing_currency: string;
  ads_enabled: boolean;
  next_billing_at?: string | null;
  demo_expires_at?: string | null;
  created_at: string;
}

export interface PlatformPayment {
  id: string;
  tenant_id?: string | null;
  submitted_by_telegram_id?: number | null;
  declared_amount?: number | null;
  approved_amount?: number | null;
  currency: string;
  status: string;
  receipt_file_id?: string | null;
  review_reason?: string | null;
  created_at: string;
}

export interface ClientRow {
  id: string;
  full_name: string;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  telegram_id?: number | null;
  status: string;
  notes?: string | null;
  created_at: string;
}

export interface Product {
  id: string;
  name: string;
  category_id?: string | null;
  sku?: string | null;
  base_price: number;
  currency: string;
  status: string;
  dynamic_attrs: Record<string, any>;
}

export interface Installment {
  id: string;
  client_id: string;
  product_label?: string | null;
  currency: string;
  total_payable: number;
  paid_amount: number;
  remaining_amount: number;
  status: string;
  contract_number?: string | null;
  agreement_accepted_at?: string | null;
  created_at: string;
}

export interface ClientPayment {
  id: string;
  client_id: string;
  amount: number;
  currency: string;
  method: string;
  status: string;
  receipt_file_id?: string | null;
  created_at: string;
}

export interface SchemaField {
  field_key: string;
  field_label: string;
  field_type: "text" | "number" | "date" | "select" | "boolean" | "file";
  required: boolean;
  options: any[];
  is_identity: boolean;
}

export interface ProductTypeSchema {
  id: string;
  name: string;
  code: string;
  fields: SchemaField[];
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  schema_id?: string | null;
  is_active: boolean;
}

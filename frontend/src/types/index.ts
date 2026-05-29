/** Shared TypeScript types — mirrored from the backend Pydantic schemas. */

export type Locale = 'uz' | 'ru';

export type Persona = 'platform' | 'tenant' | 'staff' | 'client';

export type TenantRole = 'owner' | 'manager' | 'sales';
export type PlatformRole = 'super_admin' | 'support';

export type TenantStatus = 'active' | 'demo' | 'suspended' | 'blocked';
export type PlanCode = 'trial' | 'lite' | 'pro' | 'custom';

export interface MeResponse {
  id: string;
  telegramId: number;
  telegramUsername: string | null;
  firstName: string | null;
  lastName: string | null;
  photoUrl: string | null;
  phone: string | null;
  email: string | null;
  birthdate: string | null;
  gender: 'male' | 'female' | null;
  locale: Locale;
  platformRole: PlatformRole | null;
  tenants: Array<{
    id: string;
    slug: string;
    name: string;
    role: TenantRole;
    status: TenantStatus;
    planCode: PlanCode;
    trialEndsAt: string | null;
  }>;
}

export interface KpiCardData {
  label: string;
  value: string;
  unit?: string;
  delta?: { value: string; positive?: boolean };
  hint?: string;
  tone?: 'default' | 'accent' | 'success' | 'warn' | 'danger';
}

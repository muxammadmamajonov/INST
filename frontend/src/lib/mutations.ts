/** Mutations + query invalidation helpers. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

export function useCreateTenant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; plan_code: string; locale?: string; contact_phone?: string; billing_email?: string }) =>
      api.post('/platform/tenants', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'tenants'] }),
  });
}

export function useSetTenantStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/platform/tenants/${id}/status`, { status }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'tenants'] }),
  });
}

export function useInviteAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { telegram_id: number; role: string; first_name?: string }) =>
      api.post('/platform/admins', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'admins'] }),
  });
}

export function useUpdatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ code, body }: { code: string; body: Record<string, unknown> }) =>
      api.patch(`/platform/plans/${code}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'plans'] }),
  });
}

export function useCreatePromo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { code: string; kind: 'percent' | 'fixed'; value: number; description?: string; max_uses?: number | null }) =>
      api.post('/platform/promos', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'promos'] }),
  });
}

export function usePutSetting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value, description }: { key: string; value: unknown; description?: string }) =>
      api.put(`/platform/settings/${key}`, { value, description }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'settings'] }),
  });
}

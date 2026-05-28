/** Centralised TanStack Query hooks for the Muddato API. */
import { useQuery } from '@tanstack/react-query';
import { api } from './api';
export function usePlatformOverview() {
    return useQuery({
        queryKey: ['platform', 'overview'],
        queryFn: async () => (await api.get('/platform/overview')).data,
        staleTime: 30_000,
    });
}
export function usePlatformTenants(params) {
    return useQuery({
        queryKey: ['platform', 'tenants', params],
        queryFn: async () => {
            const { data } = await api.get('/platform/tenants', {
                params,
            });
            return data;
        },
        staleTime: 15_000,
    });
}
export function usePlatformPlans() {
    return useQuery({
        queryKey: ['platform', 'plans'],
        queryFn: async () => (await api.get('/platform/plans')).data.items,
        staleTime: 60_000,
    });
}

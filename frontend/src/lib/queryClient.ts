import { QueryClient } from '@tanstack/react-query';

/** Shared QueryClient instance. Exported (rather than created inline in
 *  main.tsx) so logout() can clear the cache on sign-out. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // No automatic retries — every failure should surface to the user once,
      // not cascade through 2-3 attempts that each fire the interceptor.
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      staleTime: 60_000,
    },
    mutations: { retry: false },
  },
});

import { setSessionToken } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import { useSession } from '@/store/session';

/**
 * Full sign-out. Clears every trace of the session so nothing leaks into the
 * next user on a shared device:
 *   - the JWT in localStorage (`muddato.session`)
 *   - the persisted session store (`muddato.persist`: active tenant, impersonation)
 *   - the React Query cache (cached `me`, installments, payments, …)
 *
 * Does a hard navigation to `/auth/login` so all in-memory React state is
 * dropped too — the safest reset for a financial app.
 */
export function logout(): void {
  setSessionToken(null);
  try {
    useSession.getState().reset();
  } catch {
    /* store may not be initialised */
  }
  try {
    queryClient.clear();
  } catch {
    /* query client may not be ready */
  }
  if (typeof window !== 'undefined') {
    window.location.assign('/auth/login');
  }
}

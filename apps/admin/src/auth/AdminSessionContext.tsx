/**
 * Admin session context (WP-13).
 *
 * Simpler than the dashboard `SessionContext` — the admin app does not need
 * role/tier/widget-scoped state. It bootstraps a Supabase session and exposes:
 *  - `status` ('loading' | 'authenticated' | 'unauthenticated')
 *  - `accessToken` (for authenticated API calls)
 *  - `signOut` (clears the session)
 *
 * The admin app intentionally does NOT check `is_admin` client-side. The API
 * worker's `requireAdmin()` is the authoritative gate. If a non-admin signs in,
 * their lookup requests simply return 403.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getAdminSupabase } from './supabaseClient.js';

export type AdminSessionStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AdminSessionValue {
  readonly status: AdminSessionStatus;
  readonly accessToken: string | null;
  readonly userEmail: string | null;
  readonly signOut: () => Promise<void>;
}

const AdminSessionContext = createContext<AdminSessionValue | null>(null);

export function AdminSessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AdminSessionStatus>('loading');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    const client = getAdminSupabase();
    if (!client) {
      setStatus('unauthenticated');
      return;
    }

    let active = true;
    void client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        if (data.session) {
          setAccessToken(data.session.access_token);
          setUserEmail(data.session.user.email ?? null);
          setStatus('authenticated');
        } else {
          setStatus('unauthenticated');
        }
      })
      .catch(() => {
        // A failed bootstrap (e.g. offline) must not wedge the app on the
        // loading spinner — fall back to the sign-in form.
        if (active) setStatus('unauthenticated');
      });

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setAccessToken(session.access_token);
        setUserEmail(session.user.email ?? null);
        setStatus('authenticated');
      } else {
        setAccessToken(null);
        setUserEmail(null);
        setStatus('unauthenticated');
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    const client = getAdminSupabase();
    if (client) await client.auth.signOut();
    setAccessToken(null);
    setUserEmail(null);
    setStatus('unauthenticated');
  }, []);

  const value = useMemo<AdminSessionValue>(
    () => ({ status, accessToken, userEmail, signOut }),
    [status, accessToken, userEmail, signOut],
  );

  return <AdminSessionContext.Provider value={value}>{children}</AdminSessionContext.Provider>;
}

/** Access the admin session. Throws if used outside the provider. */
export function useAdminSession(): AdminSessionValue {
  const ctx = useContext(AdminSessionContext);
  if (!ctx) throw new Error('useAdminSession must be used within <AdminSessionProvider>');
  return ctx;
}

/**
 * Route guards for the dashboard.
 *
 * `RequireAuth` gates the authenticated app shell: unauthenticated users are sent
 * to sign-in, signed-in-but-unverified users to the verify-email screen. Email
 * verification is REQUIRED for Phase 1 (plans/features/auth.md), so only a
 * verified session reaches the shell.
 *
 * `RedirectAuthed` wraps the public auth screens so an already-signed-in user is
 * bounced into the app instead of seeing the sign-in/up forms again.
 */
import { Fragment, useEffect, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Spinner } from '@announceit/ui';
import { useSession } from './SessionContext.js';
import { signInDestination, takeAgentConsent } from './signInReturn.js';

/** Centered full-viewport loader shown while the session bootstraps. */
function BootstrapLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Spinner label="Loading your session" />
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, user } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (status !== 'authenticated' || location.pathname !== '/overview') return;
    const destination = takeAgentConsent();
    if (destination) void navigate(destination, { replace: true });
  }, [location.pathname, navigate, status]);

  if (status === 'loading') return <BootstrapLoader />;
  if (status === 'unauthenticated') {
    // Preserve the query string so deep links (e.g. `/widgets/:id?share=1`)
    // survive the sign-in round trip instead of losing their intent.
    return (
      <Navigate to="/signin" replace state={{ from: `${location.pathname}${location.search}` }} />
    );
  }
  if (status === 'unverified') return <Navigate to="/verify-email" replace />;
  return <Fragment key={user?.id}>{children}</Fragment>;
}

export function RedirectAuthed({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const { state } = useLocation();

  if (status === 'loading') return <BootstrapLoader />;
  if (status === 'authenticated') return <Navigate to={signInDestination(state)} replace />;
  if (status === 'unverified') return <Navigate to="/verify-email" replace />;
  return <>{children}</>;
}

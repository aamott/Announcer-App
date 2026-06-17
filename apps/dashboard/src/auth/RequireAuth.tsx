/**
 * Route guards for the dashboard.
 *
 * `RequireAuth` gates the authenticated app shell: unauthenticated users are sent
 * to sign-in, signed-in-but-unverified users to the verify-email screen. Email
 * verification is REQUIRED for Phase 1 (02_AUTH_AND_PERMISSIONS.MD), so only a
 * verified session reaches the shell.
 *
 * `RedirectAuthed` wraps the public auth screens so an already-signed-in user is
 * bounced into the app instead of seeing the sign-in/up forms again.
 */
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '@announceit/ui';
import { useSession } from './SessionContext.js';
import styles from './RequireAuth.module.css';

/** Centered full-viewport loader shown while the session bootstraps. */
function BootstrapLoader() {
  return (
    <div className={styles.center}>
      <Spinner label="Loading your session" />
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const location = useLocation();

  if (status === 'loading') return <BootstrapLoader />;
  if (status === 'unauthenticated') {
    return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  }
  if (status === 'unverified') return <Navigate to="/verify-email" replace />;
  return <>{children}</>;
}

export function RedirectAuthed({ children }: { children: ReactNode }) {
  const { status } = useSession();

  if (status === 'loading') return <BootstrapLoader />;
  if (status === 'authenticated') return <Navigate to="/overview" replace />;
  if (status === 'unverified') return <Navigate to="/verify-email" replace />;
  return <>{children}</>;
}

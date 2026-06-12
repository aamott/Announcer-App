/**
 * Admin panel shell (admin.announceit.com) — WP-13.
 *
 * Renders either the login form (unauthenticated) or the admin lookup panel
 * (authenticated). Access is restricted by the server-side `requireAdmin()`
 * check — non-admin users will get 403 on lookup requests.
 */
import { StatusMessage, Spinner } from '@announceit/ui';
import {
  AdminSessionProvider,
  useAdminSession,
} from './auth/AdminSessionContext.js';
import { LoginForm } from './auth/LoginForm.js';
import { LookupPanel } from './lookup/LookupPanel.js';
import styles from './App.module.css';

function AdminShell() {
  const { status, userEmail, signOut } = useAdminSession();

  if (status === 'loading') {
    return (
      <main className={styles.main}>
        <Spinner label="Loading admin session" />
      </main>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <main className={styles.main}>
        <h1>AnnounceIt Admin</h1>
        <LoginForm />
      </main>
    );
  }

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1>AnnounceIt Admin</h1>
        <div className={styles.headerRight}>
          {userEmail ? (
            <span className={styles.userEmail}>{userEmail}</span>
          ) : null}
          <button
            type="button"
            className={styles.signOutButton}
            onClick={() => void signOut()}
          >
            Sign Out
          </button>
        </div>
      </header>
      <StatusMessage tone="warning">
        Admin-only. Access is restricted to administrators (server-enforced).
      </StatusMessage>
      <LookupPanel />
    </main>
  );
}

export function App() {
  return (
    <AdminSessionProvider>
      <AdminShell />
    </AdminSessionProvider>
  );
}

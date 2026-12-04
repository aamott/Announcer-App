/**
 * Admin panel shell (admin.announceit.com) — WP-13.
 *
 * Renders either the login form (unauthenticated) or the admin lookup panel
 * (authenticated). Access is restricted by the server-side `requireAdmin()`
 * check — non-admin users will get 403 on lookup requests.
 */
import { Button, StatusMessage, Spinner } from '@announceit/ui';
import { AdminSessionProvider, useAdminSession } from './auth/AdminSessionContext.js';
import { LoginForm } from './auth/LoginForm.js';
import { LookupPanel } from './lookup/LookupPanel.js';

/** Shared shell layout for all session states. */
const shellClasses = 'mx-auto flex max-w-app flex-col gap-4 p-3 sm:p-6';

function AdminShell() {
  const { status, userEmail, signOut } = useAdminSession();

  if (status === 'loading') {
    return (
      <main className={shellClasses}>
        <Spinner label="Loading admin session" />
      </main>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <main className={shellClasses}>
        <h1 className="text-heading font-bold">AnnounceIt Admin</h1>
        <LoginForm />
      </main>
    );
  }

  return (
    <main className={shellClasses}>
      <header
        className={`
          flex flex-col flex-wrap items-start gap-2
          sm:flex-row sm:items-center sm:justify-between
        `}
      >
        <h1 className="text-heading font-bold">AnnounceIt Admin</h1>
        <div className="flex items-center gap-3">
          {userEmail ? <span className="text-caption text-muted">{userEmail}</span> : null}
          <Button type="button" variant="secondary" onClick={() => void signOut()}>
            Sign Out
          </Button>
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

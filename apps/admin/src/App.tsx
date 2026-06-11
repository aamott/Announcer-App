/**
 * Admin panel shell (admin.announceit.com).
 *
 * SPINE STUB. WP-13 implements user/widget/subscription lookup behind admin-only
 * auth, reusing @announceit/ui patterns. Access must be restricted to users with
 * the `is_admin` flag (enforced server-side, never client-trusted).
 */
import { EmptyState, StatusMessage } from '@announceit/ui';
import styles from './App.module.css';

export function App() {
  return (
    <main className={styles.main}>
      <h1>AnnounceIt Admin</h1>
      <StatusMessage tone="warning">
        Admin-only. Access is restricted to administrators (server-enforced).
      </StatusMessage>
      {/* TODO(WP-13): user lookup, widget lookup, subscription lookup. */}
      <EmptyState
        title="Admin tools coming soon"
        description="User, widget, and subscription lookup will be available here."
      />
    </main>
  );
}

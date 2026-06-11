/**
 * Account: profile details + auth settings. On mobile, this is where Analytics
 * and Billing are reachable (they are hidden from the mobile bottom nav).
 */
import { Link } from 'react-router-dom';
import { Button, StatusMessage } from '@announceit/ui';
import { useSession } from '../auth/SessionContext.js';
import { Page } from '../components/Page.js';

export function AccountPage() {
  const { user, tier, emailVerified, signOut } = useSession();
  return (
    <Page
      title="Account"
      subtitle="Profile and authentication settings."
      actions={
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      }
    >
      <StatusMessage tone="info">
        Signed in as {user?.displayName ?? user?.email ?? 'unknown'} ({tier} tier).
      </StatusMessage>
      <StatusMessage tone={emailVerified ? 'success' : 'warning'}>
        Email {user?.email ?? ''} is {emailVerified ? 'verified' : 'not verified yet'}.
      </StatusMessage>
      {/* TODO(future WP): profile editing, linked auth providers, change email/password. */}

      {/* Mobile access to nested destinations. */}
      <nav aria-label="Account sections">
        <ul>
          <li>
            <Link to="/analytics">Analytics</Link>
          </li>
          <li>
            <Link to="/billing">Billing</Link>
          </li>
        </ul>
      </nav>
    </Page>
  );
}

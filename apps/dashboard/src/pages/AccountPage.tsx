/**
 * Account: profile details + auth settings. On mobile, this is where Analytics
 * and Billing are reachable (they are hidden from the mobile bottom nav).
 */
import { Link } from 'react-router-dom';
import { StatusMessage } from '@announceit/ui';
import { useSession } from '../auth/SessionContext.js';
import { Page } from '../components/Page.js';

export function AccountPage() {
  const { user, tier } = useSession();
  return (
    <Page title="Account" subtitle="Profile and authentication settings.">
      {/* TODO(WP-06): profile editing, linked auth providers, password/email. */}
      <StatusMessage tone="info">
        Signed in as {user?.email ?? 'unknown'} ({tier} tier).
      </StatusMessage>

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

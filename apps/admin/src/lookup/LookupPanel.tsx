/**
 * Admin lookup search + results panel (WP-13).
 *
 * Provides a search bar that queries the admin lookup API and renders results
 * grouped by kind (user, widget, subscription). Uses shared UI primitives.
 */
import { useCallback, useState, type FormEvent } from 'react';
import type {
  AdminLookupResponse,
  AdminUserLookupResult,
  AdminWidgetLookupResult,
  AdminSubscriptionLookupResult,
} from '@announceit/types';
import { Button, EmptyState, Spinner, StatusMessage } from '@announceit/ui';
import { adminLookup, AdminLookupError } from '../api/adminLookup.js';
import { useAdminSession } from '../auth/AdminSessionContext.js';
import styles from './LookupPanel.module.css';

export function LookupPanel() {
  const { accessToken } = useAdminSession();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdminLookupResponse | null>(null);

  const handleSearch = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      const trimmed = query.trim();
      if (trimmed.length < 2 || !accessToken) return;

      setError(null);
      setLoading(true);
      try {
        const data = await adminLookup(trimmed, accessToken);
        setResult(data);
      } catch (err) {
        if (err instanceof AdminLookupError) {
          setError(err.message);
        } else {
          setError('An unexpected error occurred.');
        }
        setResult(null);
      } finally {
        setLoading(false);
      }
    },
    [query, accessToken],
  );

  const users = result?.results.filter((r): r is AdminUserLookupResult => r.kind === 'user') ?? [];
  const widgets =
    result?.results.filter((r): r is AdminWidgetLookupResult => r.kind === 'widget') ?? [];
  const subscriptions =
    result?.results.filter((r): r is AdminSubscriptionLookupResult => r.kind === 'subscription') ??
    [];

  return (
    <section className={styles.panel} aria-label="Admin lookup">
      <form className={styles.searchRow} onSubmit={handleSearch}>
        <input
          id="admin-lookup-query"
          className={styles.input}
          type="text"
          placeholder="Search by email, name, UUID, or Stripe ID…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={loading}
          aria-label="Search query"
        />
        <Button type="submit" disabled={loading || query.trim().length < 2}>
          {loading ? <Spinner label="Searching" /> : 'Search'}
        </Button>
      </form>

      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      {result && result.results.length === 0 ? (
        <EmptyState
          title="No results"
          description={`No users, widgets, or subscriptions matched "${result.query}".`}
        />
      ) : null}

      {users.length > 0 ? (
        <ResultSection title="Users">
          {users.map((u) => (
            <UserCard key={u.id} user={u} />
          ))}
        </ResultSection>
      ) : null}

      {widgets.length > 0 ? (
        <ResultSection title="Widgets">
          {widgets.map((w) => (
            <WidgetCard key={w.id} widget={w} />
          ))}
        </ResultSection>
      ) : null}

      {subscriptions.length > 0 ? (
        <ResultSection title="Subscriptions">
          {subscriptions.map((s) => (
            <SubscriptionCard key={s.id} subscription={s} />
          ))}
        </ResultSection>
      ) : null}
    </section>
  );
}

function ResultSection({
  title,
  children,
}: {
  readonly title: string;
  readonly children: React.ReactNode;
}) {
  return (
    <div className={styles.section}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <div className={styles.cards}>{children}</div>
    </div>
  );
}

function UserCard({ user }: { readonly user: AdminUserLookupResult }) {
  return (
    <div className={styles.card} data-kind="user">
      <div className={styles.cardHeader}>
        <span className={styles.badge}>User</span>
        {user.isAdmin ? <span className={styles.adminBadge}>Admin</span> : null}
      </div>
      <div className={styles.cardBody}>
        <Detail label="Email" value={user.email} />
        <Detail label="Display name" value={user.displayName ?? '—'} />
        <Detail label="ID" value={user.id} mono />
        <Detail label="Email verified" value={user.emailVerified ? 'Yes' : 'No'} />
        <Detail label="Created" value={formatDate(user.createdAt)} />
      </div>
    </div>
  );
}

function WidgetCard({ widget }: { readonly widget: AdminWidgetLookupResult }) {
  return (
    <div className={styles.card} data-kind="widget">
      <div className={styles.cardHeader}>
        <span className={styles.badge}>Widget</span>
        <span className={styles.typeBadge}>{widget.type}</span>
      </div>
      <div className={styles.cardBody}>
        <Detail label="Name" value={widget.name} />
        <Detail label="ID" value={widget.id} mono />
        <Detail
          label="Owner"
          value={widget.ownerEmail ?? widget.ownerId}
          mono={!widget.ownerEmail}
        />
        <Detail label="Created" value={formatDate(widget.createdAt)} />
        <Detail label="Updated" value={formatDate(widget.updatedAt)} />
      </div>
    </div>
  );
}

function SubscriptionCard({
  subscription,
}: {
  readonly subscription: AdminSubscriptionLookupResult;
}) {
  return (
    <div className={styles.card} data-kind="subscription">
      <div className={styles.cardHeader}>
        <span className={styles.badge}>Subscription</span>
        <span className={styles.tierBadge}>{subscription.tier}</span>
        <span className={styles.statusBadge} data-status={subscription.status}>
          {subscription.status}
        </span>
      </div>
      <div className={styles.cardBody}>
        <Detail label="ID" value={subscription.id} mono />
        <Detail
          label="User"
          value={subscription.userEmail ?? subscription.userId}
          mono={!subscription.userEmail}
        />
        <Detail label="Stripe Sub" value={subscription.stripeSubscriptionId ?? '—'} mono />
        <Detail label="Stripe Cust" value={subscription.stripeCustomerId ?? '—'} mono />
        <Detail label="PAYG" value={subscription.paygEnabled ? 'Enabled' : 'Disabled'} />
        {subscription.paygEnabled && subscription.spendingCapCents != null ? (
          <Detail label="Cap" value={`$${(subscription.spendingCapCents / 100).toFixed(2)}`} />
        ) : null}
        <Detail label="Period ends" value={formatDate(subscription.currentPeriodEnd)} />
      </div>
    </div>
  );
}

function Detail({
  label,
  value,
  mono,
}: {
  readonly label: string;
  readonly value: string;
  readonly mono?: boolean;
}) {
  return (
    <div className={styles.detail}>
      <span className={styles.detailLabel}>{label}</span>
      <span className={mono ? styles.mono : undefined}>{value}</span>
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

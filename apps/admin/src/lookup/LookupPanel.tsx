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
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Spinner,
  StatusMessage,
  cardVariants,
  cn,
  type BadgeTone,
} from '@announceit/ui';
import { adminLookup, AdminLookupError } from '../api/adminLookup.js';
import { useAdminSession } from '../auth/AdminSessionContext.js';

/**
 * Explicit subscription-status → badge-tone mapping. Mirrors the former
 * `data-status` CSS rules: healthy statuses read as success, attention-needed
 * statuses as warning, and terminal cancellation as danger.
 */
function subscriptionStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'active':
    case 'trialing':
      return 'success';
    case 'past_due':
    case 'incomplete':
    case 'unpaid':
    case 'paused':
      return 'warning';
    case 'canceled':
    case 'incomplete_expired':
      return 'danger';
    default:
      // Unknown/future Stripe statuses must not read as healthy.
      return 'neutral';
  }
}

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
    <section className="flex flex-col gap-4" aria-label="Admin lookup">
      <form
        className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center"
        onSubmit={handleSearch}
      >
        <Input
          id="admin-lookup-query"
          className="flex-1"
          type="text"
          placeholder="Search by email, name, UUID, or Stripe ID…"
          maxLength={200}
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
    <div className="flex flex-col gap-2">
      <h3 className="border-b border-border pb-1 text-title font-semibold">{title}</h3>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{children}</div>
    </div>
  );
}

function Card({
  badges,
  children,
}: {
  readonly badges: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  return (
    <div className={cn(cardVariants(), 'flex flex-col gap-2')}>
      <div className="flex flex-wrap items-center gap-2">{badges}</div>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  );
}

function UserCard({ user }: { readonly user: AdminUserLookupResult }) {
  return (
    <Card
      badges={
        <>
          <Badge tone="primary" className="tracking-wider uppercase">
            User
          </Badge>
          {user.isAdmin ? <Badge tone="warning">Admin</Badge> : null}
        </>
      }
    >
      <Detail label="Email" value={user.email} />
      <Detail label="Display name" value={user.displayName ?? '—'} />
      <Detail label="ID" value={user.id} mono />
      <Detail label="Email verified" value={user.emailVerified ? 'Yes' : 'No'} />
      <Detail label="Created" value={formatDate(user.createdAt)} />
    </Card>
  );
}

function WidgetCard({ widget }: { readonly widget: AdminWidgetLookupResult }) {
  return (
    <Card
      badges={
        <>
          <Badge tone="primary" className="tracking-wider uppercase">
            Widget
          </Badge>
          <Badge tone="info">{widget.type}</Badge>
        </>
      }
    >
      <Detail label="Name" value={widget.name} />
      <Detail label="ID" value={widget.id} mono />
      <Detail label="Owner" value={widget.ownerEmail ?? widget.ownerId} mono={!widget.ownerEmail} />
      <Detail label="Created" value={formatDate(widget.createdAt)} />
      <Detail label="Updated" value={formatDate(widget.updatedAt)} />
    </Card>
  );
}

function SubscriptionCard({
  subscription,
}: {
  readonly subscription: AdminSubscriptionLookupResult;
}) {
  return (
    <Card
      badges={
        <>
          <Badge tone="primary" className="tracking-wider uppercase">
            Subscription
          </Badge>
          <Badge tone="info">{subscription.tier}</Badge>
          <Badge tone={subscriptionStatusTone(subscription.status)}>{subscription.status}</Badge>
        </>
      }
    >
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
    </Card>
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
    <div className="flex gap-2 text-caption">
      <span className="min-w-20 shrink-0 font-semibold text-muted sm:min-w-24">{label}</span>
      <span className={mono ? 'font-mono text-micro break-all' : undefined}>{value}</span>
    </div>
  );
}

function formatDate(iso: string): string {
  // `new Date()` never throws — invalid input yields NaN time, which formats as
  // "Invalid Date", so guard explicitly and fall back to the raw value.
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

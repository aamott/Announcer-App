import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Spinner, StatusMessage } from '@announceit/ui';
import {
  isFeedWidgetType,
  WIDGET_TYPES,
  type AgentConsentDecision,
  type AgentConsentReview,
} from '@announceit/types';
import { api } from '../../api/client.js';
import { AuthLayout } from '../auth/AuthLayout.js';
import { useSession } from '../../auth/SessionContext.js';
import { useWidgets } from '../../widgets/useWidgets.js';

type ReviewState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly review: AgentConsentReview };

type ConsentRedirect = { readonly redirectTo: string };

function returnToClient(redirectTo: string) {
  const url = new URL(redirectTo);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error('Start a new connection from your local MCP client.');
  }
  window.location.assign(url);
}

function AgentReview({ intent }: { readonly intent: string }) {
  const { user, signOut } = useSession();
  const widgets = useWidgets();
  const [state, setState] = useState<ReviewState>({ status: 'loading' });
  const [selection, setSelection] = useState<string[]>([]);
  const [canDraft, setCanDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const path = `/agent/consents/${encodeURIComponent(intent)}`;
  const eligible = widgets.widgets.filter(
    (widget) => widget.ownerId === user?.id && !widget.deletedAt && widget.status !== 'archived',
  );
  const hasFeed = eligible.some(
    (widget) => selection.includes(widget.id) && isFeedWidgetType(widget.type),
  );

  useEffect(() => {
    let current = true;
    api.get<AgentConsentReview>(path).then(
      (review) => {
        if (current) setState({ status: 'ready', review });
      },
      (failure: unknown) => {
        if (current)
          setState({
            status: 'error',
            message: failure instanceof Error ? failure.message : 'Start again in your MCP client.',
          });
      },
    );
    return () => {
      current = false;
    };
  }, [path]);

  async function choose(decision: AgentConsentDecision['decision']) {
    if (busy || state.status !== 'ready') return;
    const { accountId } = state.review;
    const data: AgentConsentDecision =
      decision === 'deny'
        ? { accountId, decision }
        : { accountId, decision, widgetIds: selection, canDraft: hasFeed && canDraft };
    setBusy(true);
    setError(undefined);
    try {
      const { redirectTo } = await api.post<ConsentRedirect>(path, data);
      returnToClient(redirectTo);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Could not save your decision. Try again.',
      );
      setBusy(false);
    }
  }

  function toggle(widgetId: string) {
    setSelection((current) =>
      current.includes(widgetId) ? current.filter((id) => id !== widgetId) : [...current, widgetId],
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (selection.length > 0) void choose('approve');
  }

  if (state.status === 'loading') return <Spinner label="Loading connection request" />;
  if (state.status === 'error') return <StatusMessage tone="error">{state.message}</StatusMessage>;
  const { clientName, callbackHost, accountEmail } = state.review;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" aria-busy={busy}>
      <div className="flex flex-col gap-1 text-caption">
        <p className="wrap-anywhere">
          <strong>{clientName}</strong> is connecting from your device ({callbackHost}).
        </p>
        <p className="wrap-anywhere text-muted">Signed in as {accountEmail}.</p>
        <button
          type="button"
          className="self-start text-primary underline"
          disabled={busy}
          onClick={() => {
            void signOut().catch(() => setError('Could not switch accounts. Try again.'));
          }}
        >
          Use another account
        </button>
      </div>
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}
      {widgets.error ? <StatusMessage tone="error">{widgets.error}</StatusMessage> : null}
      {widgets.loading ? <Spinner label="Loading your widgets" /> : null}
      {!widgets.loading && !widgets.error ? (
        <fieldset className="flex flex-col gap-2" disabled={busy}>
          <legend className="mb-2 text-body font-semibold text-foreground">Choose widgets</legend>
          {!eligible.length ? (
            <p className="text-caption text-muted">
              Create an active or draft widget you own, then start again.
            </p>
          ) : null}
          {eligible.map((widget) => (
            <label
              key={widget.id}
              className="
                flex items-center gap-3 rounded-control border border-border p-3 text-caption
              "
            >
              <input
                type="checkbox"
                checked={selection.includes(widget.id)}
                onChange={() => toggle(widget.id)}
              />
              <span className="min-w-0 wrap-anywhere">
                <strong>{widget.name}</strong>{' '}
                <span className="text-muted">· {WIDGET_TYPES[widget.type].label}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}
      <fieldset className="flex flex-col gap-2 text-caption" disabled={busy}>
        <legend className="mb-2 text-body font-semibold text-foreground">
          Allow this connection to
        </legend>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="permission"
            checked={!hasFeed || !canDraft}
            onChange={() => setCanDraft(false)}
          />
          Read content and get embed code
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="permission"
            checked={hasFeed && canDraft}
            disabled={!hasFeed}
            onChange={() => setCanDraft(true)}
          />
          Read content and save drafts
        </label>
      </fieldset>
      <p className="text-caption text-muted">
        The connection can read the selected widgets’ styles for local previews. You review and save
        style changes or publish drafts from AnnounceIt. This connection expires in 30 days.
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => void choose('deny')}
        >
          Deny
        </Button>
        <Button type="submit" disabled={busy || !selection.length || Boolean(widgets.error)}>
          Approve connection
        </Button>
      </div>
    </form>
  );
}

export function AgentConsentPage() {
  const [params] = useSearchParams();
  const intent = params.get('intent');
  return (
    <AuthLayout
      title="Connect an agent"
      subtitle="Choose which of your widgets the client can access."
    >
      {intent ? (
        <AgentReview key={intent} intent={intent} />
      ) : (
        <StatusMessage tone="error">Start the connection from your MCP client.</StatusMessage>
      )}
    </AuthLayout>
  );
}

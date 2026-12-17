import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button, ConfirmDialog, Spinner, StatusMessage } from '@announceit/ui';
import type { AgentConnection, AgentConnectionsResponse } from '@announceit/types';
import { api } from '../../api/client.js';
import { Page } from '../../components/Page.js';
import { writeTextToClipboard } from '../../widgets/clipboard.js';

const section =
  'flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-card md:p-5';

export function AgentConnectionsPage() {
  const [data, setData] = useState<AgentConnectionsResponse>();
  const [error, setError] = useState<string>();
  const [feedback, setFeedback] = useState<string>();
  const [pending, setPending] = useState<AgentConnection>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    api.get<AgentConnectionsResponse>('/agent/connections').then(
      (result) => {
        if (current) setData(result);
      },
      () => {
        if (current) setError('Agent connections are unavailable. Try opening this page again.');
      },
    );
    return () => {
      current = false;
    };
  }, []);

  async function copy(value: string) {
    setError(undefined);
    try {
      await writeTextToClipboard(value);
      setFeedback('Copied to clipboard.');
    } catch {
      setFeedback(undefined);
      setError('Could not copy. Select the text and copy it manually.');
    }
  }

  async function disconnect(connection: AgentConnection) {
    setBusy(true);
    setError(undefined);
    try {
      await api.del(`/agent/connections/${connection.id}`);
      setData(
        (current) =>
          current && {
            ...current,
            connections: current.connections.filter(({ id }) => id !== connection.id),
          },
      );
      setPending(undefined);
      setFeedback('Connection revoked.');
    } catch {
      setPending(undefined);
      setError('Could not revoke this connection. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Agent connections" subtitle="Connect Claude Code or Codex to widgets you own.">
      <div className="mx-auto flex w-full max-w-narrow flex-col gap-5">
        <Link
          className="self-start text-caption font-semibold text-primary underline"
          to="/account"
        >
          Back to Account
        </Link>
        {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}
        {feedback ? (
          <p role="status" className="text-caption text-muted">
            {feedback}
          </p>
        ) : null}
        {!data && !error ? <Spinner label="Loading agent connections" /> : null}
        {data ? (
          <>
            <section className={section} aria-labelledby="add-agent">
              <h2 id="add-agent" className="text-title font-semibold text-foreground">
                Add AnnounceIt in your client
              </h2>
              <p className="text-caption text-muted">
                Run the setup in your terminal, then approve the widgets in your browser.
              </p>
              <ClientSetup
                name="Claude Code"
                command={`claude mcp add --transport http announceit ${data.endpoint}`}
                nextStep={
                  <>
                    In Claude Code, open <code>/mcp</code> and select AnnounceIt to sign in.
                  </>
                }
                onCopy={copy}
              />
              <ClientSetup
                name="Codex"
                command={`codex mcp add announceit --url ${data.endpoint}`}
                nextStep={
                  <>
                    If the browser does not open, run <code>codex mcp login announceit</code>.
                  </>
                }
                onCopy={copy}
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="secondary"
                  onClick={() =>
                    void copy(
                      'Find my [widget name] widget in AnnounceIt. Add its embed once to this site and draft an update from the release notes. Give me the review link.',
                    )
                  }
                >
                  Copy starter prompt
                </Button>
                <a
                  className="text-caption font-semibold text-primary underline"
                  href="/docs/agents/"
                >
                  Connection help
                </a>
              </div>
            </section>
            <section className={section} aria-labelledby="existing-agents">
              <h2 id="existing-agents" className="text-title font-semibold text-foreground">
                Active connections
              </h2>
              {!data.connections.length ? (
                <p className="text-caption text-muted">No agents are connected.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {data.connections.map((connection) => (
                    <li
                      key={connection.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 wrap-anywhere">
                        <p className="text-body font-semibold text-foreground">{connection.name}</p>
                        <p className="text-caption text-muted">
                          {connection.canDraft ? 'Read and draft' : 'Read only'} · Expires{' '}
                          {new Date(connection.expiresAt).toLocaleDateString()}
                        </p>
                        <p className="text-caption text-muted">
                          {connection.widgets.map((widget) => widget.name).join(', ') ||
                            'No available widgets'}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        onClick={() => setPending(connection)}
                        aria-label={`Revoke ${connection.name}`}
                      >
                        Revoke
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </div>
      <ConfirmDialog
        open={Boolean(pending)}
        title="Revoke agent access?"
        description={`${pending?.name ?? 'This client'} will need your approval to connect again.`}
        confirmLabel="Revoke access"
        destructive
        loading={busy}
        onConfirm={() => {
          if (pending) void disconnect(pending);
        }}
        onCancel={() => setPending(undefined)}
      />
    </Page>
  );
}

function ClientSetup({
  name,
  command,
  nextStep,
  onCopy,
}: {
  readonly name: string;
  readonly command: string;
  readonly nextStep: ReactNode;
  readonly onCopy: (text: string) => Promise<void>;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-caption font-semibold text-foreground">{name}</p>
      <pre className="overflow-x-auto rounded-control bg-canvas p-3 text-caption text-foreground">
        <code>{command}</code>
      </pre>
      <p className="text-caption text-muted">{nextStep}</p>
      <Button className="self-start" variant="secondary" onClick={() => void onCopy(command)}>
        Copy {name} setup
      </Button>
    </div>
  );
}

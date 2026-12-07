/**
 * Widget settings page (plan:widget-settings-page) — `/widgets/:id/settings`,
 * the single home for widget configuration, install facts, and owner-only
 * lifecycle actions. People management is deliberately absent beyond a
 * signpost to Share; there are no tabs.
 *
 * Composition (visual spec: mockup/widget-settings.html): one narrow,
 * low-chrome column of sections — General (name, items shown at once,
 * restricted message), Install (verification facts, embed code, developer
 * handoff, guided setup), a People signpost, and Lifecycle & danger.
 *
 * Role degradation (advisory UX; RLS + the API worker are the real guard):
 * - owners + editors edit General and see Install;
 * - Lifecycle & danger is owner-only and ABSENT FROM THE DOM otherwise;
 * - viewers/announcement managers deep-linking here get read-only fields
 *   with an explanation, never a 404.
 *
 * The page body owns every mutation exactly once — rename and the single
 * whole-document config write through the typed widget data-access paths,
 * owner-only lifecycle/delete through the API worker — and passes plain
 * props + callbacks down to the presentational sections. Feedback is
 * section-local so dirty/error state stays visible on small screens.
 */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { WidgetLifecycleAction } from '@announceit/types';
import { Button, EmptyState, Spinner, StatusMessage } from '@announceit/ui';
import { useCan } from '../../auth/PermissionGate.js';
import { WidgetRoleProvider } from '../../auth/WidgetRoleContext.js';
import { useWidget } from '../../widgets/useWidgets.js';
import {
  changeWidgetLifecycle,
  deleteWidget,
  renameWidget,
  updateWidgetConfig,
} from '../../widgets/widgetsApi.js';
import { BackArrowIcon } from './widgetIcons.js';
import { GeneralSection } from './settings/GeneralSection.js';
import { InstallSection } from './settings/InstallSection.js';
import { LifecycleSection } from './settings/LifecycleSection.js';

export function WidgetSettingsPage() {
  const { widgetId = '' } = useParams();
  return (
    <WidgetRoleProvider widgetId={widgetId}>
      <WidgetSettingsBody widgetId={widgetId} />
    </WidgetRoleProvider>
  );
}

interface SectionFeedback {
  readonly error: string | null;
  readonly notice: string | null;
}

const CLEAR_FEEDBACK: SectionFeedback = { error: null, notice: null };

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

function WidgetSettingsBody({ widgetId }: { readonly widgetId: string }) {
  const navigate = useNavigate();
  const { widget, loading, error, reload, refresh, setWidget } = useWidget(widgetId);
  const canEdit = useCan('widget.config.edit');
  // `widget.delete` is owner-only in the permissions matrix, so this one gate
  // keeps the whole Lifecycle & danger section absent for every other role.
  const isOwner = useCan('widget.delete');

  const [generalBusy, setGeneralBusy] = useState(false);
  const [generalFeedback, setGeneralFeedback] = useState<SectionFeedback>(CLEAR_FEEDBACK);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [lifecycleFeedback, setLifecycleFeedback] = useState<SectionFeedback>(CLEAR_FEEDBACK);
  // Page-level notice for events that outlive their section — an ownership
  // transfer unmounts Lifecycle & danger itself once the role re-resolves
  // to editor, so its confirmation cannot live inside that section.
  const [pageNotice, setPageNotice] = useState<string | null>(null);

  // --- Definitive miss: deleted or no access (never alarm copy for a 404). ---
  if (!loading && !error && !widget) {
    return (
      <EmptyState
        title="Widget unavailable"
        description="This widget does not exist, has been deleted, or you no longer have access to it. Deleted widgets can only be restored by support."
        action={
          <Link to="/widgets">
            <Button variant="secondary">Back to widgets</Button>
          </Link>
        }
      />
    );
  }

  // --- Transient failure: offer inline retry. -------------------------------
  if (!loading && error && !widget) {
    return (
      <section>
        <Link
          to="/widgets"
          className="
            inline-flex items-center gap-1.5 text-caption font-semibold text-muted
            hover:text-foreground
          "
        >
          <BackArrowIcon className="size-4" />
          Widgets
        </Link>
        <div className="mt-6 flex flex-col items-start gap-3">
          <StatusMessage tone="error">{error}</StatusMessage>
          <Button variant="secondary" onClick={reload}>
            Try again
          </Button>
        </div>
      </section>
    );
  }

  if (loading || !widget) return <Spinner label="Loading widget settings" />;

  // Narrow once into a stable const so the mutation closures below capture a
  // non-null widget regardless of TypeScript closure narrowing limits.
  const currentWidget = widget;

  async function handleRename(name: string): Promise<void> {
    setGeneralBusy(true);
    setGeneralFeedback(CLEAR_FEEDBACK);
    try {
      setWidget(await renameWidget(widgetId, name));
      setGeneralFeedback({ error: null, notice: 'Widget name saved.' });
    } catch (e) {
      setGeneralFeedback({ error: messageOf(e, 'Failed to rename widget.'), notice: null });
    } finally {
      setGeneralBusy(false);
    }
  }

  /**
   * Persists the Settings-owned config fields as ONE whole-document write —
   * the config column is a single JSONB document, so the merge preserves the
   * designer-owned fields (theme, tokens, custom CSS) verbatim.
   */
  async function handleSaveConfig(config: {
    readonly maxItems: number | null;
    readonly restrictedMessage: string | null;
  }): Promise<void> {
    setGeneralBusy(true);
    setGeneralFeedback(CLEAR_FEEDBACK);
    try {
      setWidget(await updateWidgetConfig(widgetId, { ...currentWidget.config, ...config }));
      setGeneralFeedback({ error: null, notice: 'Configuration saved.' });
    } catch (e) {
      setGeneralFeedback({ error: messageOf(e, 'Failed to save configuration.'), notice: null });
    } finally {
      setGeneralBusy(false);
    }
  }

  async function handleDelete(): Promise<void> {
    setLifecycleBusy(true);
    setLifecycleFeedback(CLEAR_FEEDBACK);
    try {
      await deleteWidget(widgetId);
      navigate('/widgets');
    } catch (e) {
      setLifecycleFeedback({ error: messageOf(e, 'Failed to delete widget.'), notice: null });
      setLifecycleBusy(false);
    }
  }

  async function handleLifecycle(action: WidgetLifecycleAction): Promise<void> {
    setLifecycleBusy(true);
    setLifecycleFeedback(CLEAR_FEEDBACK);
    try {
      await changeWidgetLifecycle(widgetId, action);
      // Silent refresh: the page chrome (and the section feedback below) stays
      // mounted instead of flashing back to a full-page spinner.
      refresh();
      setLifecycleFeedback({
        error: null,
        notice:
          action === 'activate'
            ? 'Widget is now active and rendering on embedded sites.'
            : action === 'draft'
              ? 'Widget unpublished to draft. Embedded sites render nothing yet.'
              : 'Widget archived. Embedded sites no longer render it.',
      });
    } catch (e) {
      setLifecycleFeedback({
        error: messageOf(e, 'Failed to update the widget lifecycle.'),
        notice: null,
      });
    } finally {
      setLifecycleBusy(false);
    }
  }

  function handleTransferred(): void {
    // The role re-resolution (owner → editor) is already in flight through the
    // shared invalidation channel; once it lands the Lifecycle & danger
    // section unmounts itself. The notice is page-level so it survives that.
    setPageNotice('Ownership transferred. You are now an editor of this widget.');
  }

  return (
    <section>
      <Link
        to={`/widgets/${widgetId}`}
        className="
          inline-flex items-center gap-1.5 text-caption font-semibold text-muted
          hover:text-foreground
        "
      >
        <BackArrowIcon className="size-4" />
        {widget.name}
      </Link>

      <div className="mt-3">
        <h1 className="m-0 text-heading font-semibold text-foreground">Settings</h1>
        <p className="m-0 mt-1 text-caption text-muted">
          Rarely changed configuration for {widget.name}.
        </p>
      </div>

      {pageNotice ? (
        <div className="mt-4 max-w-narrow">
          <StatusMessage tone="success">{pageNotice}</StatusMessage>
        </div>
      ) : null}

      <div className="mt-6 max-w-narrow space-y-5">
        <GeneralSection
          widget={widget}
          canEdit={canEdit}
          busy={generalBusy}
          error={generalFeedback.error}
          notice={generalFeedback.notice}
          onRename={(name) => void handleRename(name)}
          onSaveConfig={(config) => void handleSaveConfig(config)}
        />

        <InstallSection widget={widget} />

        <section
          className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
          aria-label="People"
        >
          <h2 className="m-0 text-title font-semibold text-foreground">People</h2>
          <p className="m-0 mt-2 text-caption text-muted">
            People and invitations live in{' '}
            <Link
              className="
                font-semibold text-primary underline decoration-primary/40 underline-offset-2
                hover:decoration-primary
              "
              to={`/widgets/${widgetId}?share=1`}
            >
              Share
            </Link>
            .
          </p>
          <div className="mt-3">
            <div
              className="
                rounded-card border border-dashed border-primary px-3 py-2 text-micro text-muted
              "
            >
              <span className="font-semibold text-primary">Why not here:</span> Sharing is frequent
              and social, not rare configuration — Settings only keeps the signpost.
            </div>
          </div>
        </section>

        {isOwner ? (
          <LifecycleSection
            widget={widget}
            busy={lifecycleBusy}
            error={lifecycleFeedback.error}
            notice={lifecycleFeedback.notice}
            onLifecycle={(action) => void handleLifecycle(action)}
            onDelete={() => void handleDelete()}
            onTransferred={handleTransferred}
          />
        ) : null}
      </div>
    </section>
  );
}

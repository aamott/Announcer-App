/**
 * The widget page (plan:widget-page) — `/widgets/:id`, the single tab-less
 * management surface replacing the retired WidgetDetailLayout tab shell.
 *
 * Composition (visual spec: mockup/widget.html, plans/ui-overhaul/04-widget-detail.md):
 * - Header: back link, widget name, one plain-language status line (with the
 *   restricted-at-cap variant), Share/Customize/⚙ toolbar in frequency order.
 * - Body: the grouped announcement list (Live now / Scheduled / Drafts /
 *   Ended) — the page's main job.
 * - Side rail at ≥1024px: the read-only "On your site now" preview card.
 *
 * Data flow: the page owns every fetch exactly once — the widget record, the
 * announcements list, the monthly-views rollup, owner-only billing status
 * (restricted state fails OPEN: no billing data, no warning), and owner-only
 * collaborator faces — and passes derived, plain-props down to presentational
 * sections. Mutations flow through the shared `useAnnouncementActions` hook,
 * the same path the Content hub uses; RLS remains the authorization boundary
 * and role gating here is advisory UX (hide-never-disable).
 *
 * Routing seam closed by plan:widget-guided-setup: once the widget record has
 * loaded, unverified widgets (`firstServedAt == null`) redirect into guided
 * setup focus mode instead of rendering this management surface.
 */
import { useCallback, useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import type { Announcement } from '@announceit/types';
import { Button, EmptyState, Skeleton, StatusMessage } from '@announceit/ui';
import { WidgetRoleProvider, useWidgetRole } from '../../auth/WidgetRoleContext.js';
import { useWidget, type WidgetState } from '../../widgets/useWidgets.js';
import { useBillingStatus } from '../../api/billing.js';
import { useAnnouncements, useAnnouncementActions } from '../../content/useAnnouncements.js';
import { useWidgetMonthlyViews } from '../../analytics/useWidgetMonthlyViews.js';
import { can } from '@announceit/permissions';
import { groupAnnouncements } from '../../content/announcementGroups.js';
import { AnnouncementEditorSheet } from '../../content/AnnouncementEditorSheet.js';
import type { AnnouncementFormValues } from '../../content/AnnouncementEditor.js';
import { WidgetPageHeader } from './WidgetPageHeader.js';
import { AnnouncementsSection } from './AnnouncementsSection.js';
import { SitePreviewCard } from './SitePreviewCard.js';
import { ShareSheet } from './ShareSheet.js';
import { rowVerbPatch, type RowVerb } from './widgetPageCopy.js';
import { BackArrowIcon } from './widgetIcons.js';

type EditorState =
  | { readonly mode: 'create' }
  | { readonly mode: 'edit'; readonly announcement: Announcement }
  | null;

export function WidgetPage() {
  const { widgetId = '' } = useParams();
  const widgetState = useWidget(widgetId);
  return (
    <WidgetRoleProvider widgetId={widgetId}>
      <WidgetPageShareBoundary widgetId={widgetId} widgetState={widgetState} />
    </WidgetRoleProvider>
  );
}

/**
 * Owns the share-sheet query-param state above the page's loading/missing/
 * error branches. Keeping the sheet mounted outside those branches is the
 * reachability boundary for emailed invitation links: a pending invitee cannot
 * read the widget row yet, but must still be able to review and accept their
 * own invitation through the worker-backed membership endpoint.
 */
function WidgetPageShareBoundary({
  widgetId,
  widgetState,
}: {
  readonly widgetId: string;
  readonly widgetState: WidgetState;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const shareOpen = searchParams.get('share') === '1';

  const openShare = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('share', '1');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const closeShare = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('share');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  return (
    <>
      <WidgetPageInner widgetId={widgetId} widgetState={widgetState} onShareOpen={openShare} />
      <ShareSheet
        widgetId={widgetId}
        widgetName={widgetState.widget?.name ?? 'this widget'}
        open={shareOpen}
        onClose={closeShare}
        onAccepted={widgetState.reload}
      />
    </>
  );
}

function WidgetPageInner({
  widgetId,
  widgetState,
  onShareOpen,
}: {
  readonly widgetId: string;
  readonly widgetState: WidgetState;
  readonly onShareOpen: () => void;
}) {
  const { widget, loading, error, reload } = widgetState;
  const roleState = useWidgetRole();
  const role = roleState?.status === 'ready' ? roleState.role : null;

  const {
    announcements,
    loading: announcementsLoading,
    error: announcementsError,
    reload: reloadAnnouncements,
  } = useAnnouncements(widgetId);
  const actions = useAnnouncementActions(reloadAnnouncements);

  // Monthly views are best-effort: they fill in when the rollup lands and the
  // segment is simply absent otherwise.
  const monthlyViews = useWidgetMonthlyViews(widgetId, Boolean(widget));

  // The serving boundaries that restrict a widget are the OWNER's — billing is
  // only fetched for owners. Fail-open per architecture: missing/errored
  // billing data means no warning, never a false "paused".
  const billing = useBillingStatus(role === 'owner');
  const servingRestriction = billing.status?.servingRestriction;
  const restricted = Boolean(servingRestriction?.billableUsageBlocked);
  const allowanceRestricted = Boolean(servingRestriction?.allowanceRestricted);

  const [editor, setEditor] = useState<EditorState>(null);

  const counts = useMemo(() => {
    // Group counts for the status line, derived through the SAME shared helper
    // the list body uses — one grouping rule, no duplicated comparisons.
    const grouped = groupAnnouncements(announcements, Date.now());
    return { live: grouped.live.length, scheduled: grouped.scheduled.length };
  }, [announcements]);

  function openCreate() {
    actions.clear();
    setEditor({ mode: 'create' });
  }

  function openEdit(announcement: Announcement) {
    actions.clear();
    setEditor({ mode: 'edit', announcement });
  }

  async function handleSubmit(values: AnnouncementFormValues): Promise<void> {
    const ok =
      editor?.mode === 'edit'
        ? await actions.update(editor.announcement.id, {
            title: values.title,
            content: values.content,
            published: values.published,
            startsAt: values.startsAt,
            endsAt: values.endsAt,
            sortOrder: values.sortOrder,
          })
        : await actions.create({
            widgetId,
            title: values.title,
            content: values.content,
            published: values.published,
            startsAt: values.startsAt,
            endsAt: values.endsAt,
            sortOrder: values.sortOrder,
          });
    if (ok) setEditor(null);
  }

  function handleVerb(announcement: Announcement, verb: RowVerb): void {
    void actions.update(announcement.id, rowVerbPatch(verb, Date.now()));
  }

  function handleDelete(announcement: Announcement): void {
    void actions.remove(announcement).then((ok) => {
      if (ok) setEditor(null);
    });
  }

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

  // --- Transient failure: keep the shell, offer inline retry. ---------------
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

  // --- Loading: fixed-geometry skeleton of header + list (no layout shift). --
  if (loading || !widget) {
    return <WidgetPageSkeleton />;
  }

  // --- Setup gate: unverified OWNER widgets start in guided setup. ----------
  // The redirect is deliberately after the definitive miss/transient failure/
  // loading branches so those states retain their established behavior. It is
  // owner-only: invited collaborators did not create the embed and must land on
  // the shared widget after accepting rather than being routed into owner
  // onboarding. While role resolution is still in flight, keep the loading
  // skeleton so an owner does not flash the wrong surface.
  if (widget.firstServedAt === null) {
    if (roleState?.status === 'loading') return <WidgetPageSkeleton />;
    if (role === 'owner') return <Navigate to={`/widgets/${widgetId}/setup`} replace />;
  }

  // Advisory client gating through the shared permissions matrix (the same
  // source RLS mirrors); unresolved roles fail closed and controls hide.
  const canCreate = role !== null && can(role, 'announcement.create');
  const canEdit = role !== null && can(role, 'announcement.edit');
  const canDesign = role !== null && can(role, 'widget.design.edit');

  const editing = editor?.mode === 'edit' ? editor.announcement : null;

  return (
    <section>
      <WidgetPageHeader
        widget={widget}
        role={role}
        liveCount={counts.live}
        scheduledCount={counts.scheduled}
        views={monthlyViews.views}
        restricted={restricted}
        allowanceRestricted={allowanceRestricted}
        onShareOpen={onShareOpen}
      />

      {actions.notice ? (
        <div className="mt-4">
          <StatusMessage tone="success">{actions.notice}</StatusMessage>
        </div>
      ) : null}
      {!editor && actions.error ? (
        <div className="mt-4">
          <StatusMessage tone="error">{actions.error}</StatusMessage>
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-widget-body">
        {announcementsLoading ? (
          <AnnouncementsSkeleton />
        ) : announcementsError ? (
          <section className="min-w-0" aria-label="Announcements">
            <h2 className="m-0 mb-4 text-title font-semibold text-foreground">Announcements</h2>
            <div
              className="
                flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-4
              "
            >
              <StatusMessage tone="error">{announcementsError}</StatusMessage>
              <Button variant="secondary" onClick={reloadAnnouncements}>
                Try again
              </Button>
            </div>
          </section>
        ) : (
          <AnnouncementsSection
            announcements={announcements}
            canCreate={canCreate}
            canEdit={canEdit}
            busy={actions.busy}
            onCreate={openCreate}
            onEdit={openEdit}
            onVerb={handleVerb}
            onDelete={handleDelete}
          />
        )}

        {/* The preview rail exists only at ≥1024px — dropped cleanly below. */}
        <div className="hidden lg:mt-21 lg:block">
          <div className="space-y-3 lg:sticky lg:top-7 lg:self-start">
            <SitePreviewCard
              widget={widget}
              announcements={announcements}
              canDesign={canDesign}
              restricted={restricted}
            />
          </div>
        </div>
      </div>

      <AnnouncementEditorSheet
        isOpen={editor !== null}
        onClose={() => setEditor(null)}
        onSubmit={handleSubmit}
        busy={actions.busy}
        error={actions.error}
        submitLabel={editing ? 'Save changes' : 'Publish announcement'}
        widgetLabel={widget.name}
        announcementId={editing?.id}
        initial={
          editing
            ? {
                title: editing.title,
                content: editing.content,
                published: editing.published,
                startsAt: editing.startsAt,
                endsAt: editing.endsAt,
                sortOrder: editing.sortOrder,
                widgetId: editing.widgetId,
              }
            : null
        }
        onDelete={editing ? () => handleDelete(editing) : undefined}
      />
    </section>
  );
}

/** Fixed-geometry loading skeleton mirroring the header + list layout. */
function WidgetPageSkeleton() {
  return (
    <section aria-busy="true" aria-label="Loading widget">
      <Skeleton className="h-4 w-20" />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        {/* Toolbar ghosts: fixed geometry matching the real buttons. */}
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-20 rounded-card" />
          <Skeleton className="h-9 w-24 rounded-card" />
          <Skeleton className="size-9 rounded-card" />
        </div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-widget-body">
        <AnnouncementsSkeleton />
        <div className="hidden lg:block">
          <Skeleton className="h-64 w-full rounded-card" />
        </div>
      </div>
    </section>
  );
}

/** Skeleton for the announcements list body. */
function AnnouncementsSkeleton() {
  return (
    <section className="min-w-0" aria-label="Announcements" aria-busy="true">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-9 w-32 rounded-card" />
      </div>
      <Skeleton className="mb-2 h-3 w-20" />
      <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-2">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center gap-3 px-2 py-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-7 w-14" />
            <Skeleton className="h-7 w-14" />
          </div>
        ))}
      </div>
    </section>
  );
}

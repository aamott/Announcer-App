/**
 * Widget-detail shell: a long-name-safe header (identity + primary actions) plus
 * the generic tab model (Overview, Content, Design, Analytics, Sharing,
 * Settings) shared by ALL widget types. SHARED shell file.
 *
 * The layout loads the widget ONCE and shares it with child tabs via the Outlet
 * context (see `widgetDetailContext.ts`) so lightweight tabs reuse it instead of
 * re-fetching — aligning with the low-API guidance in
 * plans/phase-1-ui-widgets.md. The header degrades gracefully while the
 * widget loads or if the load fails; the tabs always render.
 *
 * Feature WPs fill the individual tab bodies; they must not change the tab set.
 */
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { cva } from 'class-variance-authority';
import { Badge, Button, EmptyState } from '@announceit/ui';
import { WIDGET_TABS } from '../../routing/navigation.js';
import { PermissionGate } from '../../auth/PermissionGate.js';
import { WidgetRoleProvider } from '../../auth/WidgetRoleContext.js';
import { useWidget } from '../../widgets/useWidgets.js';
import { useCopyEmbed } from '../../widgets/useCopyEmbed.js';
import { lifecycleStatusBadgeTone } from '../../widgets/lifecycleCopy.js';

/** Tab link treatment; the active tab is primary-colored with a visible underline border. */
const tabVariants = cva('border-b-2 px-3 py-2 font-semibold whitespace-nowrap', {
  variants: {
    active: {
      true: 'border-primary-solid text-primary',
      false: `border-transparent text-muted hover:text-foreground`,
    },
  },
  defaultVariants: {
    active: false,
  },
});

export function WidgetDetailLayout() {
  const { widgetId = '' } = useParams();
  const state = useWidget(widgetId);
  const { widget, loading } = state;
  const { copied, copy } = useCopyEmbed(widgetId);

  const base = `/widgets/${widgetId}`;
  const heading = widget?.name ?? (loading ? 'Loading widget…' : 'Widget');

  // Deleted/missing widgets (deep links) get a clear unavailable state rather
  // than a broken shell of dead tabs. Soft-deleted tombstones are hidden by
  // RLS + the data layer, so they land here exactly like unknown ids.
  if (!loading && !widget) {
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

  return (
    <WidgetRoleProvider widgetId={widgetId}>
      <section>
        <header className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-baseline gap-x-3 gap-y-2">
            <h1 className="text-heading wrap-anywhere">{heading}</h1>
            {widget ? (
              <>
                {widget.status !== 'active' ? (
                  <Badge
                    tone={lifecycleStatusBadgeTone(widget.status)}
                    className="shrink-0 capitalize"
                  >
                    {widget.status}
                  </Badge>
                ) : null}
                <Badge className="shrink-0 capitalize">{widget.type}</Badge>
              </>
            ) : null}
          </div>
          <div className="flex flex-none flex-wrap items-center gap-2">
            <PermissionGate capability="announcement.create">
              <Link to={`${base}/content`}>
                <Button>Publish</Button>
              </Link>
            </PermissionGate>
            <PermissionGate capability="widget.design.edit">
              <Link to={`${base}/design`}>
                <Button variant="secondary">Design</Button>
              </Link>
            </PermissionGate>
            <Button variant="secondary" onClick={() => void copy()}>
              {copied ? 'Copied!' : 'Copy embed'}
            </Button>
          </div>
        </header>

        <nav
          className="mb-6 flex gap-1 overflow-x-auto border-b border-border"
          aria-label="Widget sections"
        >
          {WIDGET_TABS.map((tab) => (
            <NavLink
              key={tab.segment}
              to={`${base}/${tab.segment}`}
              className={({ isActive }) => tabVariants({ active: isActive })}
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>

        <Outlet context={state} />
      </section>
    </WidgetRoleProvider>
  );
}

/**
 * Route model. Generic route groups — NOT announcement-specific — so later
 * widget types reuse the same structure.
 *
 * SHARED shell file. Feature WPs add page bodies, not new top-level route shapes.
 *
 * Widget detail (plan:widget-page): `/widgets/:id` is the single tab-less
 * management page; `/widgets/:id/setup` and `/widgets/:id/design` are focus
 * modes outside the shell, while `/widgets/:id/settings` is a standalone
 * in-shell route. The retired tab URLs redirect PERMANENTLY — old links
 * live in emails and docs:
 *   overview|content|analytics → /widgets/:id
 *   sharing                  → /widgets/:id?share=1 (opens the Share sheet)
 *   (design/settings keep their URLs — they ARE the canonical routes)
 */
import { lazy, Suspense } from 'react';
import { Navigate, useParams, type RouteObject } from 'react-router-dom';
import { Spinner } from '@announceit/ui';
import { AppShell } from '../components/AppShell.js';
import { RequireAuth, RedirectAuthed } from '../auth/RequireAuth.js';
import { SignInPage } from '../pages/auth/SignInPage.js';
import { SignUpPage } from '../pages/auth/SignUpPage.js';
import { ResetPasswordRequestPage } from '../pages/auth/ResetPasswordRequestPage.js';
import { UpdatePasswordPage } from '../pages/auth/UpdatePasswordPage.js';
import { VerifyEmailPage } from '../pages/auth/VerifyEmailPage.js';
import { OverviewPage } from '../pages/OverviewPage.js';
import { WidgetsPage } from '../pages/WidgetsPage.js';
import { AccountPage } from '../pages/AccountPage.js';
import { NotFoundPage } from '../pages/NotFoundPage.js';
import { WidgetPage } from '../pages/widget/WidgetPage.js';
import { WidgetSetupPage } from '../pages/widget/WidgetSetupPage.js';
import { EmbedTestPage } from '../pages/widget/EmbedTestPage.js';

const AgentConsentPage = lazy(() =>
  import('../pages/agents/AgentConsentPage.js').then((module) => ({
    default: module.AgentConsentPage,
  })),
);
const AgentConnectionsPage = lazy(() =>
  import('../pages/agents/AgentConnectionsPage.js').then((module) => ({
    default: module.AgentConnectionsPage,
  })),
);

const InviteReviewPage = lazy(() =>
  import('../pages/InviteReviewPage.js').then((module) => ({ default: module.InviteReviewPage })),
);
const OwnershipReviewPage = lazy(() =>
  import('../pages/OwnershipReviewPage.js').then((module) => ({
    default: module.OwnershipReviewPage,
  })),
);
const ContentPage = lazy(() =>
  import('../pages/ContentPage.js').then((module) => ({ default: module.ContentPage })),
);
const AnalyticsPage = lazy(() =>
  import('../pages/AnalyticsPage.js').then((module) => ({ default: module.AnalyticsPage })),
);
const BillingPage = lazy(() =>
  import('../pages/BillingPage.js').then((module) => ({ default: module.BillingPage })),
);
const WidgetSettingsPage = lazy(() =>
  import('../pages/widget/WidgetSettingsPage.js').then((module) => ({
    default: module.WidgetSettingsPage,
  })),
);

// Monaco and the designer internals are substantial; keep them out of both the
// ordinary dashboard entry bundle and this shared route module's initial graph.
const LazyWidgetDesignPage = lazy(() =>
  import('../pages/widget/WidgetDesignPage.js').then((module) => ({
    default: module.WidgetDesignPage,
  })),
);

function WidgetDesignRoute() {
  return (
    <Suspense fallback={<Spinner label="Loading widget designer" />}>
      <LazyWidgetDesignPage />
    </Suspense>
  );
}

const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: '/dev/embed-test/:widgetId',
        element: (
          <RequireAuth>
            <EmbedTestPage />
          </RequireAuth>
        ),
      },
    ]
  : [];

export const routes: RouteObject[] = [
  ...devRoutes,
  // Public auth routes (no shell). Already-authenticated users are redirected away
  // from the sign in/up forms; verify-email and update-password stay reachable.
  {
    path: '/signin',
    element: (
      <RedirectAuthed>
        <SignInPage />
      </RedirectAuthed>
    ),
  },
  {
    path: '/signup',
    element: (
      <RedirectAuthed>
        <SignUpPage />
      </RedirectAuthed>
    ),
  },
  {
    path: '/reset-password',
    element: (
      <RedirectAuthed>
        <ResetPasswordRequestPage />
      </RedirectAuthed>
    ),
  },
  { path: '/update-password', element: <UpdatePasswordPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  {
    path: '/invite/:token',
    element: (
      <Suspense fallback={<Spinner label="Loading invitation" />}>
        <InviteReviewPage />
      </Suspense>
    ),
  },
  {
    path: '/agent/authorize',
    element: (
      <RequireAuth>
        <Suspense fallback={<Spinner label="Loading connection request" />}>
          <AgentConsentPage />
        </Suspense>
      </RequireAuth>
    ),
  },
  // Guided setup is a focus mode outside the normal shell: no sidebar, mobile
  // bottom nav, or utility wayfinding bar — just the setup top bar.
  {
    path: '/widgets/:widgetId/setup',
    element: (
      <RequireAuth>
        <WidgetSetupPage />
      </RequireAuth>
    ),
  },
  // The designer is also a focus mode outside the app shell: the mockup header
  // and side-by-side canvas own the full viewport without sidebar/padding.
  {
    path: '/widgets/:widgetId/design',
    element: (
      <RequireAuth>
        <WidgetDesignRoute />
      </RequireAuth>
    ),
  },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      // `/overview` is the canonical signed-in landing route. `/` and the legacy
      // `/home` both redirect to it for compatibility (plans/phase-1-ui-nav.md).
      { index: true, element: <Navigate to="/overview" replace /> },
      { path: 'overview', element: <OverviewPage /> },
      { path: 'home', element: <Navigate to="/overview" replace /> },
      { path: 'content', element: <ContentPage /> },
      { path: 'widgets', element: <WidgetsPage /> },
      // Widget detail: canonical routes first, then the permanent redirects
      // from the retired tab URLs (kept forever — old links live in emails).
      { path: 'widgets/:widgetId', element: <WidgetPage /> },
      { path: 'widgets/:widgetId/settings', element: <WidgetSettingsPage /> },
      { path: 'widgets/:widgetId/ownership', element: <OwnershipReviewPage /> },
      {
        path: 'widgets/:widgetId/overview',
        element: <NavigateToWidgetBase segment="overview" />,
      },
      {
        path: 'widgets/:widgetId/content',
        element: <NavigateToWidgetBase segment="content" />,
      },
      {
        path: 'widgets/:widgetId/analytics',
        element: <NavigateToWidgetBase segment="analytics" />,
      },
      {
        path: 'widgets/:widgetId/sharing',
        element: <NavigateToWidgetBase segment="sharing" />,
      },
      { path: 'analytics', element: <AnalyticsPage /> },
      { path: 'billing', element: <BillingPage /> },
      { path: 'account', element: <AccountPage /> },
      {
        path: 'account/agents',
        element: (
          <Suspense fallback={<Spinner label="Loading agent connections" />}>
            <AgentConnectionsPage />
          </Suspense>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

/**
 * Permanent redirect component for the retired widget-detail tab URLs.
 * `sharing` lands on `?share=1` so the Share sheet opens; the rest land on the
 * widget page itself. `replace` keeps the dead URL out of history.
 */
function NavigateToWidgetBase({ segment }: { readonly segment: string }) {
  const { widgetId = '' } = useParams();
  const base = `/widgets/${widgetId}`;
  return <Navigate to={segment === 'sharing' ? `${base}?share=1` : base} replace />;
}

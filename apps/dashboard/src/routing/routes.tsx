/**
 * Route model. Generic route groups — NOT announcement-specific — so later
 * widget types reuse the same structure.
 *
 * SHARED shell file. Feature WPs add page bodies, not new top-level route shapes.
 *
 * Widget detail (plan:widget-page): `/widgets/:id` is the single tab-less
 * management page; `/widgets/:id/setup` is focus mode outside the shell, while
 * `/widgets/:id/design` and `/widgets/:id/settings` are standalone in-shell
 * routes. The retired tab URLs redirect PERMANENTLY — old links
 * live in emails and docs:
 *   overview|content|analytics → /widgets/:id
 *   sharing                  → /widgets/:id?share=1 (opens the Share sheet)
 *   (design/settings keep their URLs — they ARE the canonical routes)
 */
import { Navigate, useParams, type RouteObject } from 'react-router-dom';
import { AppShell } from '../components/AppShell.js';
import { RequireAuth, RedirectAuthed } from '../auth/RequireAuth.js';
import { SignInPage } from '../pages/auth/SignInPage.js';
import { SignUpPage } from '../pages/auth/SignUpPage.js';
import { ResetPasswordRequestPage } from '../pages/auth/ResetPasswordRequestPage.js';
import { UpdatePasswordPage } from '../pages/auth/UpdatePasswordPage.js';
import { VerifyEmailPage } from '../pages/auth/VerifyEmailPage.js';
import { OverviewPage } from '../pages/OverviewPage.js';
import { ContentPage } from '../pages/ContentPage.js';
import { WidgetsPage } from '../pages/WidgetsPage.js';
import { AnalyticsPage } from '../pages/AnalyticsPage.js';
import { BillingPage } from '../pages/BillingPage.js';
import { AccountPage } from '../pages/AccountPage.js';
import { NotFoundPage } from '../pages/NotFoundPage.js';
import { WidgetPage } from '../pages/widget/WidgetPage.js';
import { WidgetDesignPage } from '../pages/widget/WidgetDesignPage.js';
import { WidgetSettingsPage } from '../pages/widget/WidgetSettingsPage.js';
import { WidgetSetupPage } from '../pages/widget/WidgetSetupPage.js';

export const routes: RouteObject[] = [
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
      { path: 'widgets/:widgetId/design', element: <WidgetDesignPage /> },
      { path: 'widgets/:widgetId/settings', element: <WidgetSettingsPage /> },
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

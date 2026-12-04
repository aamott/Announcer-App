/**
 * Phase 1 route model (plans/phase-1-ui-nav.md). Generic route groups — NOT
 * announcement-specific — so later widget types reuse the same structure.
 *
 * SHARED shell file. Feature WPs add page bodies, not new top-level route shapes.
 *
 * WP-06 additions: public auth routes (sign in/up, password reset, verify email)
 * and an authenticated boundary (`RequireAuth`) gating the app shell.
 */
import { Navigate, type RouteObject } from 'react-router-dom';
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
import { WidgetDetailLayout } from '../pages/widget/WidgetDetailLayout.js';
import { OverviewTab } from '../pages/widget/OverviewTab.js';
import { ContentTab } from '../pages/widget/ContentTab.js';
import { DesignTab } from '../pages/widget/DesignTab.js';
import { AnalyticsTab } from '../pages/widget/AnalyticsTab.js';
import { SharingTab } from '../pages/widget/SharingTab.js';
import { SettingsTab } from '../pages/widget/SettingsTab.js';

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
      {
        path: 'widgets/:widgetId',
        element: <WidgetDetailLayout />,
        children: [
          { index: true, element: <Navigate to="overview" replace /> },
          { path: 'overview', element: <OverviewTab /> },
          { path: 'content', element: <ContentTab /> },
          { path: 'design', element: <DesignTab /> },
          { path: 'analytics', element: <AnalyticsTab /> },
          { path: 'sharing', element: <SharingTab /> },
          { path: 'settings', element: <SettingsTab /> },
        ],
      },
      { path: 'analytics', element: <AnalyticsPage /> },
      { path: 'billing', element: <BillingPage /> },
      { path: 'account', element: <AccountPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

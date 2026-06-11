/**
 * Phase 1 route model (PHASE_1_UI_PLAN.md). Generic route groups — NOT
 * announcement-specific — so later widget types reuse the same structure.
 *
 * SHARED shell file. Feature WPs add page bodies, not new top-level route shapes.
 */
import { Navigate, type RouteObject } from 'react-router-dom';
import { AppShell } from '../components/AppShell.js';
import { HomePage } from '../pages/HomePage.js';
import { ContentPage } from '../pages/ContentPage.js';
import { WidgetsPage } from '../pages/WidgetsPage.js';
import { AnalyticsPage } from '../pages/AnalyticsPage.js';
import { BillingPage } from '../pages/BillingPage.js';
import { AccountPage } from '../pages/AccountPage.js';
import { NotFoundPage } from '../pages/NotFoundPage.js';
import { WidgetDetailLayout } from '../pages/widget/WidgetDetailLayout.js';
import { ContentTab } from '../pages/widget/ContentTab.js';
import { DesignTab } from '../pages/widget/DesignTab.js';
import { AnalyticsTab } from '../pages/widget/AnalyticsTab.js';
import { SharingTab } from '../pages/widget/SharingTab.js';
import { SettingsTab } from '../pages/widget/SettingsTab.js';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/home" replace /> },
      { path: 'home', element: <HomePage /> },
      { path: 'content', element: <ContentPage /> },
      { path: 'widgets', element: <WidgetsPage /> },
      {
        path: 'widgets/:widgetId',
        element: <WidgetDetailLayout />,
        children: [
          { index: true, element: <Navigate to="content" replace /> },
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

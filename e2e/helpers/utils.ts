/**
 * Shared E2E helper utilities (WP-17).
 */
import type { Page } from '@playwright/test';

/**
 * Generates a unique email for test isolation.
 * Uses a timestamp + random suffix to avoid collisions.
 */
export function uniqueEmail(prefix = 'e2e'): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${ts}-${rand}@test.announceit.com`;
}

/**
 * Generates a unique widget name for test isolation.
 */
export function uniqueWidgetName(prefix = 'E2E Widget'): string {
  return `${prefix} ${Date.now().toString(36)}`;
}

/**
 * Navigates to a widget detail surface and waits for it to load.
 *
 * The tabbed widget-detail layout was retired in plan:widget-page: content and
 * analytics now live on the canonical widget page itself, and sharing is the
 * Share sheet armed through the `share=1` deep link. Design and settings keep
 * their own canonical routes.
 */
export async function navigateToWidgetTab(
  page: Page,
  widgetId: string,
  tab: 'content' | 'design' | 'analytics' | 'sharing' | 'settings',
): Promise<void> {
  const url =
    tab === 'sharing'
      ? `/widgets/${widgetId}?share=1`
      : tab === 'design' || tab === 'settings'
        ? `/widgets/${widgetId}/${tab}`
        : `/widgets/${widgetId}`;
  await page.goto(url);
  await page.waitForLoadState('networkidle');
}

/**
 * Auto-accepts `window.confirm()` dialogs on the page.
 * Call before triggering an action that uses `confirm()`.
 */
export function autoAcceptDialogs(page: Page): void {
  page.on('dialog', (dialog) => void dialog.accept());
}

/**
 * Auto-dismisses `window.confirm()` dialogs on the page.
 */
export function autoDismissDialogs(page: Page): void {
  page.on('dialog', (dialog) => void dialog.dismiss());
}

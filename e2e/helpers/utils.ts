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
 * Navigates to a widget detail tab and waits for the tab to load.
 */
export async function navigateToWidgetTab(
  page: Page,
  widgetId: string,
  tab: 'content' | 'design' | 'analytics' | 'sharing' | 'settings',
): Promise<void> {
  await page.goto(`/widgets/${widgetId}/${tab}`);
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

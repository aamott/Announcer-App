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
  let url = `/widgets/${widgetId}`;
  if (tab === 'sharing') {
    url = `/widgets/${widgetId}?share=1`;
  } else if (tab === 'design' || tab === 'settings') {
    url = `/widgets/${widgetId}/${tab}`;
  }
  await page.goto(url);
  await page.waitForLoadState('networkidle');
}

/**
 * Clicks the visible label for a visually hidden native radio input.
 *
 * Segmented controls intentionally keep the input `sr-only` and expose the
 * styled label as the pointer target. Clicking the input itself is not a real
 * user action there: the label intercepts the pointer, exactly as it does for
 * a mouse user. This helper preserves the semantic radio assertion while
 * exercising the actual clickable surface.
 */
export async function clickRadioLabel(page: Page, name: string): Promise<void> {
  const radio = page.getByRole('radio', { name, exact: true });
  await page.locator('label').filter({ has: radio }).click();
}

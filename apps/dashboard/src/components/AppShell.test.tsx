/**
 * App shell behavior tests (plans/ui-overhaul/pending-app-shell-rail-medium.md).
 *
 * jsdom cannot evaluate media queries, so responsive posture itself is verified
 * visually with Playwright; these tests cover the shell's behavioral contract:
 * collapse keyboard operation + persistence, `aria-current` on the active
 * route, user-menu keyboard behavior, mobile bottom-nav inventory, skip links,
 * and sign-out wiring.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { StaticSessionProvider, type SessionContextValue } from '../auth/SessionContext.js';
import { makeSession } from '../test/session.js';
import { AppShell } from './AppShell.js';

const STORAGE_KEY = 'announceit.shell.sidebar-collapsed';

function renderShell(path = '/overview', sessionOverrides: Partial<SessionContextValue> = {}) {
  return render(
    <StaticSessionProvider value={makeSession(sessionOverrides)}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={<div>page body</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </StaticSessionProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('AppShell navigation', () => {
  it('marks the active route with aria-current in both sidebar and bottom nav', () => {
    renderShell('/widgets');

    const sidebar = screen.getByRole('navigation', { name: 'Primary' });
    const sidebarWidgets = within(sidebar).getByRole('link', { name: 'Widgets' });
    expect(sidebarWidgets).toHaveAttribute('aria-current', 'page');
    expect(within(sidebar).getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
    );

    const bottomNav = screen.getByRole('navigation', { name: 'Mobile primary' });
    expect(within(bottomNav).getByRole('link', { name: 'Widgets' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('keeps Widgets active as the parent on widget-detail routes', () => {
    renderShell('/widgets/demo/content');
    const sidebar = screen.getByRole('navigation', { name: 'Primary' });
    expect(within(sidebar).getByRole('link', { name: 'Widgets' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('limits the mobile bottom nav to the four core destinations', () => {
    renderShell('/overview');
    const bottomNav = screen.getByRole('navigation', { name: 'Mobile primary' });
    const labels = within(bottomNav)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(labels).toEqual(['Overview', 'Widgets', 'Content', 'Account']);
    expect(within(bottomNav).queryByRole('link', { name: 'Analytics' })).toBeNull();
    expect(within(bottomNav).queryByRole('link', { name: 'Billing' })).toBeNull();
  });

  it('keeps rail labels in the accessibility tree (never tooltip-only)', () => {
    renderShell('/overview');
    const sidebar = screen.getByRole('navigation', { name: 'Primary' });
    // Every destination is exposed by its text label even though the rail
    // renders icons visually; the label spans carry the sr-only technique.
    for (const label of ['Overview', 'Widgets', 'Content', 'Analytics', 'Billing', 'Account']) {
      const link = within(sidebar).getByRole('link', { name: label });
      expect(within(link).getByText(label)).toHaveClass('sr-only');
    }
  });

  it('renders visible-on-focus skip links to content and navigation', () => {
    renderShell('/overview');
    const toMain = screen.getByRole('link', { name: 'Skip to main content' });
    expect(toMain).toHaveAttribute('href', '#main');
    expect(toMain).toHaveClass('sr-only');
    const toNav = screen.getByRole('link', { name: 'Skip to navigation' });
    expect(toNav).toHaveAttribute('href', '#mobile-navigation');
    // Both targets exist and are programmatically focusable.
    expect(document.getElementById('main')).toHaveAttribute('tabindex', '-1');
    expect(document.getElementById('mobile-navigation')).toHaveAttribute('tabindex', '-1');
  });
});

describe('AppShell sidebar collapse', () => {
  it('is a keyboard-operable button exposing expanded state', () => {
    renderShell('/overview');
    const toggle = screen.getByRole('button', { name: 'Collapse sidebar' });
    // Native button with implicit keyboard activation (Enter/Space).
    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle).toHaveAttribute('type', 'button');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  it('toggles on activation, persists the preference, and announces the change', () => {
    renderShell('/overview');
    const toggle = screen.getByRole('button', { name: 'Collapse sidebar' });

    fireEvent.click(toggle);

    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));

    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('false');
  });

  it('restores the collapsed preference from localStorage', () => {
    window.localStorage.setItem(STORAGE_KEY, 'true');
    renderShell('/overview');
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });
});

describe('AppShell user menu', () => {
  function openMenu() {
    const trigger = screen.getByRole('button', { name: 'User menu for owner@example.com' });
    fireEvent.click(trigger);
    return { trigger, menu: screen.getByRole('menu') };
  }

  it('exposes Account, Analytics, and Billing as menu links plus a non-danger Sign out', () => {
    renderShell('/overview');
    const { menu } = openMenu();

    for (const [name, path] of [
      ['Account', '/account'],
      ['Analytics', '/analytics'],
      ['Billing', '/billing'],
    ] as const) {
      expect(within(menu).getByRole('menuitem', { name })).toHaveAttribute('href', path);
    }

    const signOut = within(menu).getByRole('menuitem', { name: 'Sign out' });
    expect(signOut.className).not.toContain('text-danger');
  });

  it('closes on Escape and returns focus to the trigger', () => {
    renderShell('/overview');
    const { trigger } = openMenu();
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('moves focus with arrow keys inside the menu', () => {
    renderShell('/overview');
    const { menu } = openMenu();

    // Opening by click focuses the first item.
    expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Account' }));

    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Analytics' }));

    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Sign out' }));

    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    // Wraps around to the first item.
    expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Account' }));
  });

  it('keeps sign-out callable from the menu', () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    renderShell('/overview', { signOut });
    const { menu } = openMenu();

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Sign out' }));

    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

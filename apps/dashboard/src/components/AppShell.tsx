/**
 * Application shell: collapsible rail sidebar + mobile bottom navigation, per
 * the decided direction in plans/ui-overhaul/01-app-shell.md (Approach B) and
 * the shell mockups (plans/ui-overhaul/mockup/shell-*.html). SHARED shell file —
 * feature WPs render inside <Outlet/>.
 *
 * Postures:
 * - Phone (<768px): no sidebar; fixed bottom nav with the four core publishing
 *   destinations (Overview/Widgets/Content/Account). Analytics and Billing stay
 *   reachable through the user menu.
 * - Tablet (768-1023px): persistent 76px icon rail. The collapse control is
 *   desktop-only, so the rail is the sole tablet posture (the temporary overlay
 *   expansion from the design exploration is deliberately not built).
 * - Desktop (>=1024px): 264px expanded sidebar by default; the user can collapse
 *   to the 76px rail. The preference persists in localStorage.
 *
 * Accessibility contract:
 * - Visible-on-focus skip links to main content and (on phone) navigation.
 * - Active route: surface tint + 3px primary indicator + strong weight — never
 *   color alone — plus `aria-current="page"` (NavLink supplies it).
 * - Rail labels are visually hidden but present (`sr-only`), never tooltip-only.
 * - Collapse/expand is a keyboard-operable button whose state is exposed with
 *   `aria-expanded` and announced through a polite live region.
 */
import { Suspense, useCallback, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  DropdownMenu,
  DropdownMenuDivider,
  DropdownMenuItem,
  Spinner,
  avatarInitials,
  cn,
  dropdownMenuItemVariants,
} from '@announceit/ui';
import { NAV_GROUPS, NAV_ITEMS, type NavItem } from '../routing/navigation.js';
import { useSession } from '../auth/SessionContext.js';
import { ChevronDownIcon, CollapseSidebarIcon, ExpandSidebarIcon } from './navIcons.js';

/** Namespaced localStorage key for the desktop collapse preference. */
const COLLAPSE_STORAGE_KEY = 'announceit.shell.sidebar-collapsed';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary';

const skipLinkClasses = cn(
  'sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-control',
  'focus:bg-primary focus:px-3 focus:py-2 focus:font-semibold focus:text-primary-contrast',
);

/** Reads the persisted collapse preference; storage failures fail open to expanded. */
function readCollapsedPreference(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Desktop collapse preference. `expanded` is the USER PREFERENCE at desktop
 * width — tablet always renders the rail regardless (the lg: variants in the
 * class composition below simply never apply there).
 */
function useSidebarCollapse(): {
  expanded: boolean;
  toggle: () => void;
  announcement: string;
} {
  const [collapsed, setCollapsed] = useState(readCollapsedPreference);
  const [announcement, setAnnouncement] = useState('');

  const toggle = useCallback(() => {
    const next = !collapsed;
    try {
      window.localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
    } catch {
      // Private-mode/storage-denied environments keep the in-memory state.
    }
    // State updaters must stay pure (StrictMode can invoke them more than
    // once), so persistence and the announcement happen outside the updater.
    setCollapsed(next);
    setAnnouncement(next ? 'Sidebar collapsed' : 'Sidebar expanded');
  }, [collapsed]);

  return { expanded: !collapsed, toggle, announcement };
}

/** Shared rail/expanded composition for sidebar links and footer controls.
 * Rail posture is the base; expansion layers `lg:` row layout on top, so at
 * tablet width (md-lg) the rail presentation always wins. */
function sidebarItemClasses(expanded: boolean, extra?: string): string {
  return cn(
    `relative flex size-11 items-center justify-center rounded-control transition-feedback`,
    focusRing,
    expanded && 'lg:h-auto lg:min-h-11 lg:w-full lg:justify-start lg:gap-3 lg:px-3 lg:py-2.5',
    extra,
  );
}

/** Active sidebar link: tint + weight + primary leading bar — never color alone. */
function sidebarLinkClasses(isActive: boolean, expanded: boolean): string {
  return sidebarItemClasses(
    expanded,
    isActive
      ? 'bg-canvas font-semibold text-foreground shadow-card'
      : 'text-muted hover:text-foreground',
  );
}

/** Labels ride along visually hidden in the rail and appear when expanded. */
function sidebarLabelClasses(expanded: boolean): string {
  return cn('sr-only', expanded && 'lg:not-sr-only');
}

/** The 3px primary leading indicator shared by both sidebar postures. */
function ActiveLeadingBar() {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-y-1.5 left-0 w-nav-indicator rounded-full bg-primary"
    />
  );
}

function SidebarLink({ item, expanded }: { item: NavItem; expanded: boolean }) {
  const Icon = item.icon;
  return (
    <NavLink to={item.path} className={({ isActive }) => sidebarLinkClasses(isActive, expanded)}>
      {({ isActive }) => (
        <>
          {isActive ? <ActiveLeadingBar /> : null}
          <Icon className={cn('size-5 shrink-0', isActive && 'text-primary')} />
          <span className={sidebarLabelClasses(expanded)}>{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

/** Avatar + identity user menu trigger and dropdown (Account/Analytics/Billing/Sign out). */
function UserMenu() {
  const { user, signOut } = useSession();
  const email = user?.email ?? '';
  const initials = avatarInitials(user?.displayName ?? email);

  return (
    <DropdownMenu
      label={email ? `User menu for ${email}` : 'User menu'}
      trigger={
        <>
          <span
            aria-hidden="true"
            className="
              flex size-7 items-center justify-center rounded-full bg-primary text-micro font-bold
              text-primary-contrast
            "
          >
            {initials}
          </span>
          <span className="hidden max-w-48 truncate text-caption text-muted lg:inline">
            {email}
          </span>
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted" />
        </>
      }
      triggerClassName="size-auto min-h-11 gap-2 px-2"
    >
      {(close) => (
        <>
          <Link
            role="menuitem"
            tabIndex={-1}
            className={dropdownMenuItemVariants()}
            to="/account"
            onClick={close}
          >
            Account
          </Link>
          <Link
            role="menuitem"
            tabIndex={-1}
            className={dropdownMenuItemVariants()}
            to="/analytics"
            onClick={close}
          >
            Analytics
          </Link>
          <Link
            role="menuitem"
            tabIndex={-1}
            className={dropdownMenuItemVariants()}
            to="/billing"
            onClick={close}
          >
            Billing
          </Link>
          <DropdownMenuDivider />
          {/* Sign out is deliberately NOT danger-styled: it is not destructive. */}
          <DropdownMenuItem
            onClick={() => {
              close();
              void signOut();
            }}
          >
            Sign out
          </DropdownMenuItem>
        </>
      )}
    </DropdownMenu>
  );
}

export function AppShell() {
  const { expanded, toggle, announcement } = useSidebarCollapse();
  const { pathname } = useLocation();
  // Wayfinding label for the utility top bar: the active top-level section,
  // which remains the parent section on widget-detail routes.
  const activeItem = NAV_ITEMS.find(
    (item) => pathname === item.path || pathname.startsWith(`${item.path}/`),
  );

  return (
    <>
      <a href="#main" className={skipLinkClasses}>
        Skip to main content
      </a>
      {/* Bottom navigation is the LAST tab stop on phone; this shortcut skips forward to it. */}
      <a href="#mobile-navigation" className={cn(skipLinkClasses, 'md:hidden')}>
        Skip to navigation
      </a>

      <div className="flex min-h-screen">
        {/* ============ Sidebar: hidden <768 · 76px rail 768-1023 · 264px expanded >=1024 ============ */}
        <aside
          className={cn(
            `
              sticky top-0 hidden h-screen w-shell-rail shrink-0 flex-col items-center border-r
              border-border bg-surface
              md:flex
            `,
            expanded && 'lg:w-shell-sidebar lg:items-stretch',
          )}
        >
          {/* Brand: monogram in the rail, monogram + wordmark when expanded. */}
          <div
            className={cn(
              'flex h-16 w-full items-center justify-center border-b border-border',
              expanded && 'lg:justify-start lg:px-5',
            )}
          >
            <Link
              to="/overview"
              aria-label="AnnounceIt — Overview"
              className={cn('flex items-center gap-2 rounded-control', focusRing)}
            >
              <span
                className="
                  flex size-8 items-center justify-center rounded-control bg-primary text-body
                  font-bold text-primary-contrast
                "
              >
                A
              </span>
              <span
                className={cn(
                  'hidden text-title font-semibold text-foreground',
                  expanded && 'lg:inline',
                )}
              >
                AnnounceIt
              </span>
            </Link>
          </div>

          <nav
            aria-label="Primary"
            className={cn(
              'flex w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto py-4',
              expanded && 'lg:items-stretch lg:gap-1 lg:px-3',
            )}
          >
            {NAV_GROUPS.map((group, groupIndex) => (
              <div key={group.key} className="contents">
                {/* Rail posture separates the two groups with a hairline divider;
                    the expanded posture uses uppercase group headings instead. */}
                {groupIndex > 0 ? (
                  <div
                    role="separator"
                    className={cn('my-1 h-px w-8 shrink-0 bg-border', expanded && 'lg:hidden')}
                  />
                ) : null}
                <p
                  className={cn(
                    'hidden px-3 pb-1 text-micro font-semibold tracking-wider text-muted uppercase',
                    groupIndex > 0 && 'pt-4',
                    expanded && 'lg:block',
                  )}
                >
                  {group.label}
                </p>
                {NAV_ITEMS.filter((item) => item.group === group.key).map((item) => (
                  <SidebarLink key={item.path} item={item} expanded={expanded} />
                ))}
              </div>
            ))}
          </nav>

          {/* Sidebar footer: collapse control. Desktop-only — tablet keeps the
              rail posture, so there is nothing to toggle below lg. */}
          <div
            className={cn(
              'hidden w-full flex-col items-center gap-1.5 border-t border-border py-3 lg:flex',
              expanded && 'lg:items-stretch lg:px-3',
            )}
          >
            <button
              type="button"
              onClick={toggle}
              aria-expanded={expanded}
              className={cn(
                sidebarItemClasses(expanded),
                'cursor-pointer text-muted hover:text-foreground',
              )}
            >
              {expanded ? (
                <CollapseSidebarIcon className="size-5 shrink-0" />
              ) : (
                <ExpandSidebarIcon className="size-5 shrink-0" />
              )}
              <span className={sidebarLabelClasses(expanded)}>
                {expanded ? 'Collapse sidebar' : 'Expand sidebar'}
              </span>
            </button>
          </div>
        </aside>

        {/* ============ Main column ============ */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Utility top bar: wayfinding + user menu only. Page owns its headings. */}
          <header
            className="
              sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-border
              bg-canvas px-4
              md:h-16 md:px-6
            "
          >
            <Link
              to="/overview"
              aria-label="AnnounceIt — Overview"
              className={cn('flex items-center gap-2 rounded-control md:hidden', focusRing)}
            >
              <span
                className="
                  flex size-7 items-center justify-center rounded-control bg-primary text-caption
                  font-bold text-primary-contrast
                "
              >
                A
              </span>
              <span className="text-title font-semibold text-foreground">AnnounceIt</span>
            </Link>
            <nav className="hidden text-caption text-muted md:block" aria-label="Breadcrumb">
              {activeItem ? (
                <span className="font-semibold text-foreground">{activeItem.label}</span>
              ) : null}
            </nav>
            <UserMenu />
          </header>

          {/* pb-24 on phone keeps page content clear of the fixed bottom nav. */}
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-app flex-1 px-4 pt-5 pb-24 md:p-6"
          >
            <Suspense fallback={<Spinner label="Loading page" />}>
              <Outlet />
            </Suspense>
          </main>
        </div>

        {/* ============ Mobile bottom nav: <768 only, 64px + safe-area inset ============ */}
        <nav
          id="mobile-navigation"
          tabIndex={-1}
          aria-label="Mobile primary"
          className="
            fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-canvas pb-safe
            md:hidden
          "
        >
          {NAV_ITEMS.filter((item) => item.mobile).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  cn(
                    'relative flex min-h-16 flex-col items-center justify-center gap-0.5',
                    focusRing,
                    isActive ? 'font-semibold text-primary' : 'text-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 h-nav-indicator w-8 rounded-b-full bg-primary"
                      />
                    ) : null}
                    <Icon className="size-5" />
                    <span className="text-micro">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Polite announcement for collapse/expand so the state change is
          surfaced to screen-reader users whose focus stays on the control. */}
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </>
  );
}

/**
 * Application shell: a dashboard-style desktop left navigation rail plus a
 * mobile bottom nav, with a top bar (brand + account controls) and the routed
 * content outlet. SHARED shell file — feature WPs render inside <Outlet/>.
 *
 * Layout (plans/phase-1-ui-nav.md):
 * - Desktop (>=768px): persistent left rail with the primary destinations.
 * - Mobile: bottom nav with the `mobile` destinations only.
 */
import { NavLink, Outlet } from 'react-router-dom';
import { cva } from 'class-variance-authority';
import { Button } from '@announceit/ui';
import { NAV_ITEMS } from '../routing/navigation.js';
import { useSession } from '../auth/SessionContext.js';
import { RoleSwitcher } from './RoleSwitcher.js';

/** Rail/bottom-nav destination link with an explicit active state. */
const navLinkVariants = cva(
  `rounded-control px-3 py-2 font-semibold text-muted transition-feedback hover:text-foreground`,
  {
    variants: {
      active: {
        true: 'text-primary',
        false: '',
      },
      placement: {
        rail: 'hover:bg-surface',
        mobile: '',
      },
    },
    compoundVariants: [
      {
        active: true,
        placement: 'rail',
        class: 'bg-surface',
      },
    ],
  },
);

function railLinkClass({ isActive }: { isActive: boolean }) {
  return navLinkVariants({ active: isActive, placement: 'rail' });
}

function mobileLinkClass({ isActive }: { isActive: boolean }) {
  return navLinkVariants({ active: isActive, placement: 'mobile' });
}

export function AppShell() {
  // WP-06: real session — surface the signed-in user and a sign-out control.
  const { user, signOut } = useSession();
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Desktop left navigation rail. */}
      <aside
        className="hidden w-60 flex-col gap-4 border-r border-border bg-canvas px-3 py-4 md:flex"
        aria-label="Primary"
      >
        <NavLink to="/overview" className="text-title font-bold text-foreground">
          AnnounceIt
        </NavLink>
        <nav className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.path} to={item.path} className={railLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="
            flex items-center justify-between gap-4 border-b border-border bg-canvas px-4 py-3
          "
        >
          <NavLink to="/overview" className="text-title font-bold text-foreground md:hidden">
            AnnounceIt
          </NavLink>
          <div className="flex items-center gap-2 text-caption text-muted">
            {import.meta.env.DEV ? <RoleSwitcher /> : null}
            {user ? <span className="hidden max-w-40 truncate sm:inline">{user.email}</span> : null}
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-app flex-1 px-4 py-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation. */}
      <nav
        className="
          sticky bottom-0 flex justify-around border-t border-border bg-canvas py-2
          md:hidden
        "
        aria-label="Primary mobile"
      >
        {NAV_ITEMS.filter((i) => i.mobile).map((item) => (
          <NavLink key={item.path} to={item.path} className={mobileLinkClass}>
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

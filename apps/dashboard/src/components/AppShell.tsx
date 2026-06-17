/**
 * Application shell: a dashboard-style desktop left navigation rail plus a
 * mobile bottom nav, with a top bar (brand + account controls) and the routed
 * content outlet. SHARED shell file — feature WPs render inside <Outlet/>.
 *
 * Layout (PHASE_1_UI_IMPLEMENTATION_BRIEF.md):
 * - Desktop (>=768px): persistent left rail with the primary destinations.
 * - Mobile: bottom nav with the `mobile` destinations only.
 */
import { NavLink, Outlet } from 'react-router-dom';
import { Button } from '@announceit/ui';
import { NAV_ITEMS } from '../routing/navigation.js';
import { useSession } from '../auth/SessionContext.js';
import { RoleSwitcher } from './RoleSwitcher.js';
import styles from './AppShell.module.css';

function railLinkClass({ isActive }: { isActive: boolean }) {
  return isActive ? `${styles.railLink} ${styles.railLinkActive}` : styles.railLink;
}

function mobileLinkClass({ isActive }: { isActive: boolean }) {
  return isActive ? `${styles.mobileLink} ${styles.mobileLinkActive}` : styles.mobileLink;
}

export function AppShell() {
  // WP-06: real session — surface the signed-in user and a sign-out control.
  const { user, signOut } = useSession();
  return (
    <div className={styles.shell}>
      {/* Desktop left navigation rail. */}
      <aside className={styles.rail} aria-label="Primary">
        <NavLink to="/overview" className={() => styles.brand}>
          AnnounceIt
        </NavLink>
        <nav className={styles.railNav}>
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.path} to={item.path} className={railLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className={styles.body}>
        <header className={styles.topBar}>
          <NavLink to="/overview" className={() => styles.brandMobile}>
            AnnounceIt
          </NavLink>
          <div className={styles.devBar}>
            {import.meta.env.DEV ? <RoleSwitcher /> : null}
            {user ? <span className={styles.userEmail}>{user.email}</span> : null}
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </header>

        <main className={styles.main}>
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation. */}
      <nav className={styles.mobileNav} aria-label="Primary mobile">
        {NAV_ITEMS.filter((i) => i.mobile).map((item) => (
          <NavLink key={item.path} to={item.path} className={mobileLinkClass}>
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/**
 * Application shell: header brand, responsive primary navigation, and the
 * routed content outlet. SHARED shell file — feature WPs render inside <Outlet/>.
 */
import { NavLink, Outlet } from 'react-router-dom';
import { Button } from '@announceit/ui';
import { NAV_ITEMS } from '../routing/navigation.js';
import { useSession } from '../auth/SessionContext.js';
import { RoleSwitcher } from './RoleSwitcher.js';
import styles from './AppShell.module.css';

function linkClass({ isActive }: { isActive: boolean }) {
  return isActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink;
}

export function AppShell() {
  // WP-06: real session — surface the signed-in user and a sign-out control.
  const { user, signOut } = useSession();
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <NavLink to="/home" className={() => styles.brand}>
          AnnounceIt
        </NavLink>

        <nav className={styles.desktopNav} aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.path} to={item.path} className={linkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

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

      <nav className={styles.mobileNav} aria-label="Primary mobile">
        {NAV_ITEMS.filter((i) => i.mobile).map((item) => (
          <NavLink key={item.path} to={item.path} className={linkClass}>
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

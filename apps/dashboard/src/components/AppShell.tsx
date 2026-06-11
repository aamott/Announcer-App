/**
 * Application shell: header brand, responsive primary navigation, and the
 * routed content outlet. SHARED shell file — feature WPs render inside <Outlet/>.
 */
import { NavLink, Outlet } from 'react-router-dom';
import { NAV_ITEMS } from '../routing/navigation.js';
import { RoleSwitcher } from './RoleSwitcher.js';
import styles from './AppShell.module.css';

function linkClass({ isActive }: { isActive: boolean }) {
  return isActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink;
}

export function AppShell() {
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

        {import.meta.env.DEV ? (
          <div className={styles.devBar}>
            <RoleSwitcher />
          </div>
        ) : null}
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

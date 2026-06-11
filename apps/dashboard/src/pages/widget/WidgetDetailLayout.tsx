/**
 * Widget-detail shell: the generic tab model (Content, Design, Analytics,
 * Sharing, Settings) shared by ALL widget types. SHARED shell file.
 *
 * Feature WPs fill the individual tab bodies; they must not change the tab set.
 */
import { NavLink, Outlet, useParams } from 'react-router-dom';
import { WIDGET_TABS } from '../../routing/navigation.js';
import { Page } from '../../components/Page.js';
import styles from './WidgetDetailLayout.module.css';

export function WidgetDetailLayout() {
  const { widgetId = '' } = useParams();

  return (
    <Page title="Widget" subtitle={`Widget ID: ${widgetId}`}>
      <nav className={styles.tabs} aria-label="Widget sections">
        {WIDGET_TABS.map((tab) => (
          <NavLink
            key={tab.segment}
            to={`/widgets/${widgetId}/${tab.segment}`}
            className={({ isActive }) =>
              isActive ? `${styles.tab} ${styles.tabActive}` : styles.tab
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </Page>
  );
}

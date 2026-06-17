/**
 * Widget-detail shell: a long-name-safe header (identity + primary actions) plus
 * the generic tab model (Overview, Content, Design, Analytics, Sharing,
 * Settings) shared by ALL widget types. SHARED shell file.
 *
 * The layout loads the widget ONCE and shares it with child tabs via the Outlet
 * context (see `widgetDetailContext.ts`) so lightweight tabs reuse it instead of
 * re-fetching — aligning with the low-API guidance in
 * PHASE_1_UI_IMPLEMENTATION_BRIEF.md. The header degrades gracefully while the
 * widget loads or if the load fails; the tabs always render.
 *
 * Feature WPs fill the individual tab bodies; they must not change the tab set.
 */
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { Button } from '@announceit/ui';
import { WIDGET_TABS } from '../../routing/navigation.js';
import { useWidget } from '../../widgets/useWidgets.js';
import { useCopyEmbed } from '../../widgets/useCopyEmbed.js';
import styles from './WidgetDetailLayout.module.css';

export function WidgetDetailLayout() {
  const { widgetId = '' } = useParams();
  const state = useWidget(widgetId);
  const { widget, loading } = state;
  const { copied, copy } = useCopyEmbed(widgetId);

  const base = `/widgets/${widgetId}`;
  const heading = widget?.name ?? (loading ? 'Loading widget…' : 'Widget');

  return (
    <section>
      <header className={styles.header}>
        <div className={styles.identity}>
          <h1 className={styles.name}>{heading}</h1>
          {widget ? <span className={styles.type}>{widget.type}</span> : null}
        </div>
        <div className={styles.actions}>
          <Link to={`${base}/content`} className={styles.actionLink}>
            <Button>Publish</Button>
          </Link>
          <Link to={`${base}/design`} className={styles.actionLink}>
            <Button variant="secondary">Design</Button>
          </Link>
          <Button variant="secondary" onClick={() => void copy()}>
            {copied ? 'Copied!' : 'Copy embed'}
          </Button>
        </div>
      </header>

      <nav className={styles.tabs} aria-label="Widget sections">
        {WIDGET_TABS.map((tab) => (
          <NavLink
            key={tab.segment}
            to={`${base}/${tab.segment}`}
            className={({ isActive }) =>
              isActive ? `${styles.tab} ${styles.tabActive}` : styles.tab
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet context={state} />
    </section>
  );
}

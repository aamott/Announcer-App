/**
 * Live, client-side widget preview (WP-16).
 *
 * Renders the in-progress {@link WidgetConfig} into a SANDBOXED iframe via
 * `srcdoc`. The sandbox (no `allow-scripts`) means user `customCss`/`customHtml`
 * is fully isolated from the dashboard DOM — it cannot run scripts or restyle
 * the app. No network requests are made; the document is computed entirely from
 * the draft config + sample content (see {@link buildPreviewDocument}).
 */
import { useMemo } from 'react';
import type { WidgetConfig } from '@announceit/types';
import {
  buildPreviewDocument,
  type PreviewAnnouncement,
  type PreviewViewport,
} from './preview.js';
import styles from './WidgetPreview.module.css';

export interface WidgetPreviewProps {
  readonly config: WidgetConfig;
  readonly announcements: readonly PreviewAnnouncement[];
  readonly viewport: PreviewViewport;
}

/** Renders the sandboxed preview at the selected viewport width. */
export function WidgetPreview({ config, announcements, viewport }: WidgetPreviewProps) {
  const srcDoc = useMemo(
    () => buildPreviewDocument(config, announcements),
    [config, announcements],
  );

  return (
    <div className={styles.stage}>
      <div className={styles.frameWrap} data-viewport={viewport}>
        <iframe className={styles.frame} title="Widget preview" sandbox="" srcDoc={srcDoc} />
      </div>
    </div>
  );
}

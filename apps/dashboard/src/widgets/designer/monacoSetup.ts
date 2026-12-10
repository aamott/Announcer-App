/**
 * Self-hosted Monaco setup for the designer.
 *
 * `@monaco-editor/react` otherwise downloads editor JavaScript/CSS from
 * jsDelivr inside the authenticated dashboard. Bundle the npm package and serve
 * Vite-built workers instead so the editor follows the same supply-chain,
 * availability, and CSP posture as the rest of the app. Only the CSS language
 * worker is needed; all other editor work uses the base editor worker.
 */
import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import cssWorker from 'monaco-editor/language/css/css.worker.js?worker';

self.MonacoEnvironment = {
  getWorker(_, label) {
    if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();
    return new editorWorker();
  },
};

loader.config({ monaco });

import { fileURLToPath } from 'node:url';
import { build, type Plugin } from 'vite';
import { DESIGN_PREVIEW_SCRIPT } from '../../packages/widget-renderer/src/preview-version.js';

/** Build a self-contained script outside the dashboard's application chunks. */
export function widgetPreviewAsset(): Plugin {
  async function standaloneScript(): Promise<string> {
    const bundle = await build({
      configFile: false,
      publicDir: false,
      logLevel: 'error',
      build: {
        write: false,
        minify: true,
        lib: {
          entry: fileURLToPath(new URL('./src/widgets/designer/localPreview.ts', import.meta.url)),
          name: 'AnnounceItLocalPreview',
          formats: ['iife'],
        },
      },
    });
    const output = Array.isArray(bundle) ? bundle[0] : bundle;
    if (!output || !('output' in output) || output.output.length !== 1) {
      throw new Error('The local preview must build to one script.');
    }
    const script = output.output[0];
    if (script?.type !== 'chunk') throw new Error('The local preview script failed to build.');
    return script.code;
  }

  return {
    name: 'announceit-widget-preview',
    async generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: DESIGN_PREVIEW_SCRIPT.slice(1),
        source: await standaloneScript(),
      });
    },
    configureServer(server) {
      server.middlewares.use(DESIGN_PREVIEW_SCRIPT, (_req, res, next) => {
        void standaloneScript()
          .then((script) => {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.end(script);
          })
          .catch(next);
      });
    },
  };
}

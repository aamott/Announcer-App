import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';
import { widgetPreviewAsset } from './vite.widget-preview.js';

// Dashboard app (dashboard.announceit.com). Hosted on Cloudflare Pages.
export default defineConfig({
  envDir: '../../',
  plugins: [tailwindcss(), react(), widgetPreviewAsset()],
  server: { port: 5173 },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Live Supabase integration tests run via vitest.integration.config.ts
    // (`npm run verify:auth`); exclude them from the default offline suite.
    exclude: [...configDefaults.exclude, '**/dist/**', '**/*.integration.test.ts'],
  },
});

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Admin app test suite (WP-13).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});

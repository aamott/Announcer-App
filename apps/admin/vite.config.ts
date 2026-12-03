import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Admin app (admin.announceit.com). Hosted on Cloudflare Pages. Admin-only auth.
export default defineConfig({
  envDir: '../../',
  plugins: [tailwindcss(), react()],
  server: { port: 5174 },
});

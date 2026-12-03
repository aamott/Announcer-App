import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// `vite.config.ts` loads the repo-root `.env` (envDir: '../../') into
// import.meta.env for the test run. Force Turnstile into its dev-bypass path so
// the offline auth suite is deterministic regardless of any local
// VITE_TURNSTILE_SITE_KEY (see auth/TurnstileSlot.tsx). Live captcha behavior is
// covered separately by the integration suite.
vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
vi.stubEnv('VITE_SUPABASE_URL', 'https://placeholder.supabase.co');
vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'ci-placeholder-anon-key');

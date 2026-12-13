/**
 * Email service wiring for the API worker (WP-09 consumer of WP-14).
 *
 * Builds the `@announceit/email` service facade from worker env: a Supabase REST
 * notification store (so every email is logged + retryable) and a transport that
 * NO-OPS when Resend credentials are absent. This lets collaboration flows run
 * end-to-end in dev/tests without sending real mail.
 */
import {
  createEmailService,
  isEmailConfigured,
  retryDueNotifications,
  SupabaseNotificationStore,
  transportFromEnv,
  type EmailService,
} from '@announceit/email';
import type { Env } from './env.js';

/**
 * Creates the {@link EmailService} bound to the worker's Supabase + Resend env.
 *
 * @param env - Worker env (Supabase service role + optional Resend creds).
 * @returns A typed email service; sends are no-ops until Resend is configured.
 */
function notificationDeps(env: Env) {
  const store = new SupabaseNotificationStore({
    supabaseUrl: env.SUPABASE_URL,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  });
  const transport = transportFromEnv({
    RESEND_API_KEY: env.RESEND_API_KEY,
    EMAIL_FROM: env.EMAIL_FROM,
  });
  return { store, transport, logger: { info: () => undefined, error: console.error } };
}

export function createApiEmailService(env: Env): EmailService {
  return createEmailService(notificationDeps(env));
}

export async function retryApiEmails(env: Env): Promise<void> {
  if (isEmailConfigured(env)) await retryDueNotifications(notificationDeps(env));
}

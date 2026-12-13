/**
 * Email service wiring for the API worker (WP-09 consumer of WP-14).
 *
 * Builds the `@announceit/email` delivery dependencies from worker env: a Supabase REST
 * notification store (so every email is logged + retryable) and a transport that
 * NO-OPS when Resend credentials are absent. This lets collaboration flows run
 * end-to-end in dev/tests without sending real mail.
 */
import {
  deliverReservedNotification,
  isEmailConfigured,
  retryDueNotifications,
  SupabaseNotificationStore,
  transportFromEnv,
  type NotificationRecord,
} from '@announceit/email';
import type { Env } from './env.js';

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

export function createApiEmailDelivery(env: Env) {
  const deps = notificationDeps(env);
  return (record: NotificationRecord) => deliverReservedNotification(deps, record);
}

export async function retryApiEmails(env: Env): Promise<void> {
  if (isEmailConfigured(env)) await retryDueNotifications(notificationDeps(env));
}

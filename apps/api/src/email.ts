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
  createEmailService,
  isEmailConfigured,
  retryDueNotifications,
  SupabaseNotificationStore,
  transportFromEnv,
  type NotificationRecord,
} from '@announceit/email';
import { dashboardUrl, type Env } from './env.js';
import { createPostgrestClient } from './postgrest.js';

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

export async function notifyPaymentFailure(
  env: Env,
  userId: string,
  invoice: { id: string; amount_due: number },
): Promise<void> {
  const [user] = await createPostgrestClient(env).getRows<{ email: string | null }>(
    `users?id=eq.${encodeURIComponent(userId)}&select=email&limit=1`,
    'getPaymentFailureRecipient',
  );
  if (!user?.email) return;
  await createEmailService(notificationDeps(env)).sendPaymentFailure({
    to: user.email,
    userId,
    idempotencyKey: `payment-failure:${invoice.id}`,
    amountCents: invoice.amount_due,
    manageBillingUrl: `${dashboardUrl(env)}/billing`,
  });
}

interface PaygBudgetNotice {
  cycleId: string;
  userId: string;
  email: string;
  capCents: number;
  accruedCents: number;
  percent: 80 | 90 | 100;
}

export async function notifyPaygBudget(env: Env, notice: PaygBudgetNotice): Promise<void> {
  const service = createEmailService(notificationDeps(env));
  const send = {
    80: service.sendBudgetWarning80,
    90: service.sendBudgetWarning90,
    100: service.sendBudgetCapped,
  }[notice.percent];
  await send({
    to: notice.email,
    userId: notice.userId,
    idempotencyKey: `payg-budget:${notice.cycleId}:${notice.percent}`,
    spendingCapCents: notice.capCents,
    accruedCents: notice.accruedCents,
    manageBillingUrl: `${dashboardUrl(env)}/billing`,
  });
}

/**
 * Billing email templates: spending-cap warnings (80%/90%) and payment failure.
 *
 * Pure functions of typed inputs. These are notifications ABOUT billing state;
 * Stripe remains the billing source of truth (AGENTS.md / plans/features/billing.md).
 * Consumed by WP-11 (Billing).
 */
import type { BudgetWarningEmailInput, EmailContent, PaymentFailureEmailInput } from '../types.js';
import { formatCents, greeting, paragraph, renderHtmlLayout } from './shared.js';

/**
 * Internal builder for the spending-cap warning emails. The 80% and 90% variants
 * share copy structure and differ only by the threshold percentage.
 *
 * @param input - Usage + cap context for the warning.
 * @returns Subject + HTML + text bodies.
 */
function buildBudgetWarning(input: BudgetWarningEmailInput): EmailContent {
  const greetingLine = greeting(input.displayName);
  const cap = formatCents(input.spendingCapCents);
  const accrued = formatCents(input.accruedCents);
  const subject = `You've reached ${input.usedPercent}% of your AnnounceIt spending cap`;
  const lead =
    `Your AnnounceIt usage has reached ${input.usedPercent}% of your ${cap} monthly spending cap ` +
    `(${accrued} accrued so far this period).`;
  const guidance =
    input.usedPercent === 100
      ? 'Billable widget views are paused until the next billing period or until you raise the cap.'
      : 'When you reach 100% of your cap, billable widget views are paused until the next period or until you raise the cap.';
  const action = 'Review your usage and spending cap on the Billing page.';

  const html = renderHtmlLayout({
    heading: `Spending cap ${input.usedPercent}% warning`,
    greetingLine,
    bodyHtml: `${paragraph(lead)}${paragraph(guidance)}${paragraph(action)}`,
    cta: { label: 'Manage billing', url: input.manageBillingUrl },
  });

  const text = [greetingLine, '', lead, '', guidance, '', action, input.manageBillingUrl].join(
    '\n',
  );

  return { subject, html, text };
}

/**
 * Builds the 80% spending-cap warning email.
 *
 * @param input - Usage + cap context. `usedPercent` is forced to 80.
 */
export function buildBudgetWarning80Email(
  input: Omit<BudgetWarningEmailInput, 'usedPercent'>,
): EmailContent {
  return buildBudgetWarning({ ...input, usedPercent: 80 });
}

/**
 * Builds the 90% spending-cap warning email.
 *
 * @param input - Usage + cap context. `usedPercent` is forced to 90.
 */
export function buildBudgetWarning90Email(
  input: Omit<BudgetWarningEmailInput, 'usedPercent'>,
): EmailContent {
  return buildBudgetWarning({ ...input, usedPercent: 90 });
}

export function buildBudgetCappedEmail(
  input: Omit<BudgetWarningEmailInput, 'usedPercent'>,
): EmailContent {
  return buildBudgetWarning({ ...input, usedPercent: 100 });
}

/**
 * Builds the payment-failure notification.
 *
 * @param input - Failed amount, billing URL, and optional provider reason.
 * @returns Subject + HTML + text bodies.
 */
export function buildPaymentFailureEmail(input: PaymentFailureEmailInput): EmailContent {
  const greetingLine = greeting(input.displayName);
  const amount = formatCents(input.amountCents);
  const subject = 'Action required: your AnnounceIt payment failed';
  const lead = `We were unable to charge ${amount} for your AnnounceIt account.`;
  const reasonLine = input.reason ? `Reason: ${input.reason}.` : null;
  const action =
    'Please update your payment method on the Billing page to keep your widgets active and avoid service interruption.';

  const bodyParts = [paragraph(lead)];
  if (reasonLine) bodyParts.push(paragraph(reasonLine));
  bodyParts.push(paragraph(action));

  const html = renderHtmlLayout({
    heading: 'Payment failed',
    greetingLine,
    bodyHtml: bodyParts.join(''),
    cta: { label: 'Update payment method', url: input.manageBillingUrl },
  });

  const text = [
    greetingLine,
    '',
    lead,
    ...(reasonLine ? ['', reasonLine] : []),
    '',
    action,
    input.manageBillingUrl,
  ].join('\n');

  return { subject, html, text };
}

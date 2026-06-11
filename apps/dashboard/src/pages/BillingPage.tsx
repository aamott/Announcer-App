/**
 * Billing: subscription visibility, PAYG controls, spending cap, threshold +
 * warning states (WP-11). Stripe is the billing source of truth; this UI must
 * not imply dashboard analytics drive billable usage.
 */
import { StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { Page } from '../components/Page.js';

export function BillingPage() {
  return (
    <Page title="Billing" subtitle="Subscription, pay-as-you-go, and spending caps.">
      <PermissionGate
        capability="billing.manage"
        fallback={
          <StatusMessage tone="info">Only the owner can manage billing.</StatusMessage>
        }
      >
        {/* TODO(WP-11): subscription card, PAYG enable flow, spending cap, warnings. */}
        <StatusMessage tone="info">
          Billing controls will appear here. Stripe remains the source of truth for charges.
        </StatusMessage>
      </PermissionGate>
    </Page>
  );
}

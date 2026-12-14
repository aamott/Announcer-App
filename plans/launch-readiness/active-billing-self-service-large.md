# Story: Production billing self-service + failed-payment recovery

- **Epic:** `plan:launch-readiness`
- **Difficulty:** large
- **Priority:** P0 — real money cannot flow without it

## Problem

No checkout/payment-method collection in production (test-mode-only card attach), no customer portal/invoices, no failed-payment recovery journey. Payment-failure email templates exist but nothing invokes them. Dashboard shows raw `past_due`/ `incomplete` status text with no explanation or recovery CTA.

PAYG is postponed to release 1.1 (`plan:release-1.1-payg`) — this story covers **subscription** billing, which launch needs regardless.

## Scope

- Stripe Checkout/Elements for initial payment-method collection, replacing the test-mode-only auto-attached-card shortcut; final key-permission removal is tracked in `plan:remove-payment-method-key-access`
- Stripe Customer Portal (or first-party UI) for payment methods + invoices
- Failed-payment recovery: dispatch payment-failure email on `invoice.payment_failed`, persistent dashboard banner, update-card link, defined grace period before widgets lose paid entitlements
- Honest subscription status display (no raw Stripe status strings)
- Hide PAYG settings UI at launch (or clearly mark "coming soon") — users must not enable metering that cannot bill
- Reconcile dormant-PAYG spending-cap behavior: no cap banner action may open nothing, and any independent launch money-cap control must be either truthfully available or hidden/explained consistently

## UI references

`plans/ui-overhaul/mockup/billing-healthy.html` and `plans/ui-overhaul/mockup/billing-warning.html` show the billing page and current spending-warning treatment. They do not define subscription checkout, payment-method management, or failed-payment recovery; this story must design those states.

## Acceptance

- Production user can subscribe end-to-end with a real card
- Failed payment → email + banner + recovery path; grace behavior spec'd
- User can view invoices and update payment method self-service
- Spending-cap banners and controls have no dead-end action in any tier/PAYG-availability combination
- Living specs updated: `plans/features/billing.md`, `plans/features/email.md`
- `verify:billing-api` / `verify:billing-e2e` cover the flow

## Implementation and rollout

Hosted Checkout and Customer Portal centralize card entry, invoices, and payment method updates on Stripe. Embedded Elements would add payment UI and browser code without a launch requirement for a custom form. Existing paid tier changes retain proration and renewal behavior in the app. The Stripe retry window grants existing entitlements while `past_due`; `unpaid` and incomplete payments have Free entitlements until Stripe confirms recovery. Each failed invoice reserves one email, and the Billing page offers a Portal recovery action.

Apply the additive migration, deploy the development API and Dashboard, pay with a sandbox card, and confirm the signed webhook arrives. Verify same-tier retries, different-tier races, invoice charge count, past-due recovery, and both paid allowances. Production Checkout stays behind `HOSTED_BILLING_ENABLED` until the separate environment has its key permissions, portal and webhook configured and validated.

The dev Test Clock suite exercises a failed renewal, the paid entitlement grace window, duplicate failure delivery, and successful invoice recovery. The sandbox confirms the notification reservation with the dev email transport.

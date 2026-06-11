-- Store the Stripe customer id alongside the subscription so the API can create
-- and reconcile subscriptions/PAYG invoices. Stripe remains the source of truth.
alter table public.subscriptions
  add column if not exists stripe_customer_id text;

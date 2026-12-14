import { Button } from '@announceit/ui';

export function BillingManagementSection({
  busy,
  onOpen,
}: {
  readonly busy: boolean;
  readonly onOpen: () => void;
}) {
  return (
    <section
      className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
      aria-label="Billing account"
    >
      <h2 className="m-0 text-title font-semibold text-foreground">Payment method and invoices</h2>
      <p className="m-0 mt-2 text-caption text-muted">
        Update payment details and view invoices securely in Stripe.
      </p>
      <div className="mt-3">
        <Button
          variant="secondary"
          className="px-3 py-1.5 text-caption"
          disabled={busy}
          onClick={onOpen}
        >
          Manage billing
        </Button>
      </div>
    </section>
  );
}

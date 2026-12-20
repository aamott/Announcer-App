const SUCCESS_SAMPLE_RATE = 0.01;

/** Keep warnings and sample healthy operations to bound log volume on embeds. */
export function logBillingOperation(
  operation: 'billing_read' | 'announcement_read' | 'usage_write',
  outcome: 'allowed' | 'restricted' | 'fail_open' | 'ok' | 'failed',
  startedAt: number,
  payloadFormat?: 'legacy' | 'rendered',
): void {
  const failed = outcome === 'fail_open' || outcome === 'failed';
  if (!failed && Math.random() >= SUCCESS_SAMPLE_RATE) return;

  // Keep the record limited to timings and fixed values. Upstream errors can
  // contain request details and must stay out of these alerts.
  const entry = {
    event: 'widget_billing',
    operation,
    outcome,
    duration_ms: performance.now() - startedAt,
    sample_rate: failed ? 1 : SUCCESS_SAMPLE_RATE,
    ...(payloadFormat && { payload_format: payloadFormat }),
  };
  if (failed) console.warn(entry);
  else console.info(entry);
}

# Observe widget billing and metering health

Measure billing reads, announcement reads, and usage writes in Workers Logs. Keep warnings for fail-open billing and failed usage writes. Use the measurements to inform `plan:usage-event-write-amplification` before PAYG reporting.

- [x] Add structured operation timings and verify the failure paths preserve serving.
- [x] Document the two threshold monitors and the PAYG readiness checks in `DEPLOYMENT.md`.
- [ ] After hosted dev rollout, confirm Workers Logs query matches and alert delivery from a disposable dev worker. Monitor setup needs account access and an approved destination.

# Read the subscription with widget serving metadata

Fetch the widget and the five subscription fields needed for serving in one PostgREST request using the existing foreign keys. A missing subscription means the free allowance applies. If the relationship fails, read widget metadata and the subscription separately to preserve the billing guard's fail-open behavior.

A read-only comparison with 16 alternating warm samples per path on a hosted dev fixture returned identical data. The median for the two sequential requests was 125.2 ms and the joined request took 60.4 ms. These are client-to-dev timings for this part of serving.

- [x] Pin database request counts for normal and restricted serving.
- [x] Preserve free allowance behavior when the mirror is absent and serving when billing reads fail.
- [x] Run the full verifier and the live dev widget-runtime integration suite.

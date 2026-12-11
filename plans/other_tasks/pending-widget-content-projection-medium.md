# Measure a schedule-aware widget content projection

After the billing read optimization, measure the widget metadata read, the announcement read, and rendering separately on the allowed serving path.

- Compare the current path with a single projection for widget content. Account for any announcement data a combined query would load before a cap or lifecycle check can stop the request.
- Verify that the projection keeps half-open schedule windows and applies the item cap after filtering.
- Consider a versioned rendered artifact only if live reads or rendering still dominate. Cover direct content and config edits, time-based start/end boundaries, regeneration failures, and concurrent refreshes.
- Keep lifecycle, owner, billing, origin, fraud, and first-serve evidence at request time. Measure any internal content cache separately from the private HTTP response.

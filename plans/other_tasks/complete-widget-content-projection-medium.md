# Measure a schedule-aware widget content projection

Compared the two serving reads with a PostgREST query embedding the published announcement feed. Used the dedicated dev database, one active fixture with two announcements, a warm connection, and 24 alternating samples per path. The prototype returned the same feed and rendered output as the current path.

| Dev measurement       |      p50 |      p95 |
| --------------------- | -------: | -------: |
| Widget metadata read  |  59.9 ms |  94.3 ms |
| Announcement read     |  59.0 ms |  88.7 ms |
| Both sequential reads | 125.5 ms | 157.2 ms |
| Joined read           |  60.4 ms |  98.5 ms |
| Render CSS and markup | 0.025 ms | 0.045 ms |

These are client-to-dev timings. The measurement omits the billing lookup and public worker response. The response bodies totalled 548 bytes sequentially and 585 bytes joined.

Keep the two content reads for now. The joined query preloads announcements before the worker knows whether the widget can serve them. Rendering was negligible on the fixture, so prebuilding would primarily save database trips while adding refresh logic for content edits and schedule boundaries. After deploying the rollup, use representative worker timings to see whether removing a billing round trip or caching content behind the existing serving checks would save more.

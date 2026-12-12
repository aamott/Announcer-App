# Defer secondary dashboard pages

Load Content, Analytics, Billing, and widget settings on navigation. Use one loading boundary inside the authenticated shell and the existing lazy-loading pattern from the designer.

In equivalent production builds, gzip-compressed initial JavaScript fell from 232,517 to 222,121 bytes (4.5%). The four page chunks load when visited.

- [x] Verify navigation stays available while secondary pages load.
- [x] Compare the production builds with the same configuration.
- [x] Run `npm run verify` and check chunk loading in Chromium.

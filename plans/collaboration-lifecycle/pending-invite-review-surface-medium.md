# Story: Public invite review surface

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** medium
- **Slice:** 3 of 5 decomposing `plan:collaboration-invitation-flow`
- **Depends on:** `plan:invitation-backend` (slice 2)

## Goal

The `/invite/:token` review page: every token state rendered truthfully, Accept/Decline wired end-to-end, using invitations created through the slice-2 API/test fixtures. No production owner UI yet — nothing user-facing is half-active.

## Scope

- New dashboard route OUTSIDE the authenticated app shell; mixed-auth rendering (signed-in and signed-out both render, adapting). Router/auth: GET attempts auth when bearer present but doesn't require it.
- States per mockups (`plans/ui-overhaul/mockup/invite-review.html`, `invite-wrong-account.html`, `invite-expired.html` in the same directory): ready (signed-out/matching/wrong-account viewers), expired, revoked, declined, already-accepted, already-member (route to widget, no duplicate seats), invalid/unavailable uniform 404, widget-tombstoned unavailable.
- Wrong-account: show invite target email vs signed-in email, sign-in-as and create-account recovery actions, NO "continue anyway" path; mismatch never consumes the token.
- Review API response carries only what the page needs (widget id/name, role, recipient email, inviter snapshot, timestamps) — no member lists, quota internals, or account-existence signals. Widget NAME only: no canonical site/domain field exists; do not invent one (decision 2026-12-09).
- Signed-out decline is TWO-STEP (confirm interstitial) — enterprise mail scanners run sandboxed browsers that auto-click rendered buttons; single-click decline would mass-close invitations before humans read them (security review finding).
- "Already a member" state renders ONLY when the authenticated viewer is that member — rendering it to any token holder discloses acceptance status to forward recipients.
- Accept/decline wiring incl. typed error mapping for the 409 states (expired/revoked/declined/limit/unavailable) and 401/403 auth states.
- Sign-in/sign-up resume: invite URL itself is the post-auth destination; basic version only here — the polished combined signup-accept lands in slice 5.
- Copy honesty per mockups: plain-language capabilities AND exclusions, editor custom-CSS warning, "never asked to pay", sent/expiry dates, expiry page never blames the invitee (30-day rationale in mockup feedback notes).

## Testing

Component tests as a state matrix covering every state above incl. accept-failure-after-concurrent-revoke and token preservation in auth links. Integration: invitations created via API fixtures drive the live states.

## Acceptance

- Every token state renders per mockups; accept with existing verified account lands on the shared widget; decline closes both sides without error.
- No account-existence disclosure in any state or copy.
- `npm run verify` green.

# Remove routine profile writes from dashboard sessions

Use the Auth subscription for session bootstrap. For a verified session, read the account profile and subscription tier together through the existing foreign key. Attempt the existing conflict-safe repair only when the read confirms the profile is missing. Keep email verification derived from Supabase Auth and leave the billing authority in the existing server paths.

Acceptance covers one read at provisioned account startup, precedence for newer auth events, no profile writes on a read error, Free fallback for a missing or invalid tier, legacy profile repair, and a signed-in integration test for a stored paid tier. See `plans/features/auth.md`.

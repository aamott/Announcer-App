-- Defense in depth: authenticated clients may update announcement content,
-- but cannot reassign row identity/ownership or rewrite database timestamps.
-- RLS continues to enforce which announcement rows each content role may edit.
revoke update on table public.announcements from authenticated;
grant update (
  title,
  content,
  published,
  starts_at,
  ends_at,
  sort_order,
  updated_at
) on table public.announcements to authenticated;

-- Ask PostgREST to reload privilege metadata when applied outside normal
-- Supabase migration tooling.
notify pgrst, 'reload schema';

-- Move each pending seat in one transaction. Existing over-quota accounts
-- retain their reservations. Verification and live quota checks still apply
-- when an invite is accepted, resent, or otherwise reopened.
begin;

lock table public.widget_collaborators in share row exclusive mode;
alter table public.widget_invitations disable trigger widget_invitations_enforce_quota;

insert into public.widget_invitations (
  id, widget_id, email, role, token, invited_by, inviter_email, inviter_display_name,
  invited_at, last_sent_at, expires_at
)
select c.id, c.widget_id, lower(u.email), c.role,
  rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '='),
  w.owner_id, owner.email, owner.display_name, c.invited_at, c.invited_at, now() + interval '30 days'
from public.widget_collaborators c
join public.widgets w on w.id = c.widget_id
join public.users u on u.id = c.user_id
join public.users owner on owner.id = w.owner_id
where not c.accepted and c.role <> 'owner' and w.deleted_at is null
on conflict (widget_id, email) do nothing;

delete from public.widget_collaborators c
using public.widget_invitations i, public.users u, public.widgets w
where not c.accepted and c.user_id = u.id and w.id = c.widget_id
  and w.deleted_at is null and i.widget_id = w.id and i.email = lower(u.email);

alter table public.widget_invitations enable trigger widget_invitations_enforce_quota;

commit;

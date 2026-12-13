-- Signed-in access continues to use each table's existing RLS policies.
revoke select on table
  public.users,
  public.subscriptions,
  public.audit_logs,
  public.notifications,
  public.usage_events,
  public.widget_collaborators
from anon;

drop policy if exists widgets_select_member on public.widgets;

create policy widgets_select_member on public.widgets
  for select using (
    owner_id = (select auth.uid())
    or public.widget_role_of(id, (select auth.uid())) is not null
    or public.is_admin((select auth.uid()))
  );

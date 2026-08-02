-- OPI-005: add `maxItems` to widget config (null = unbounded feed cap).
-- Updates the column default and backfills existing rows so every widget
-- config carries an explicit `maxItems` key. Idempotent via the
-- `where not (config ? 'maxItems')` guard on the backfill.

alter table public.widgets alter column config set default
  jsonb_build_object('themeId', 'default', 'tokens', '{}'::jsonb, 'customCss', null, 'customHtml', null, 'maxItems', null);

update public.widgets
  set config = jsonb_set(config, '{maxItems}', 'null'::jsonb, true)
  where not (config ? 'maxItems');

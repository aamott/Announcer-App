-- 0008_widget_config_drop_custom_html.sql
-- Removes the customHtml key from the widgets.config column default. The field
-- was dropped from the product (2026-12-02 decision): never rendered by the
-- runtime, and a stored-XSS footgun if it ever were. Existing rows may retain a
-- null-valued key harmlessly; the type system and designer no longer know it.

alter table public.widgets
  alter column config set default jsonb_build_object(
    'themeId', 'default',
    'tokens', '{}'::jsonb,
    'customCss', null,
    'maxItems', null
  );

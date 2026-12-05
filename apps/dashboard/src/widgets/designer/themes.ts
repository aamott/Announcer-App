/**
 * Compatibility adapter for existing Designer imports.
 *
 * Canonical themes and token resolution live in `@announceit/widget-renderer`
 * so the preview cannot drift from the public runtime.
 */
export {
  CSS_VAR_BY_TOKEN,
  TOKEN_BY_CSS_VAR,
  TOKEN_DEFS,
  THEMES,
  defaultThemeId,
  resolveTokens,
  themeById,
} from '@announceit/widget-renderer';
export type {
  ThemeDef,
  ThemeId,
  TokenDef,
  TokenGroup,
  TokenKind,
} from '@announceit/widget-renderer';

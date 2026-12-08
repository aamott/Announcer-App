/**
 * Compatibility adapter for existing Designer imports.
 *
 * Canonical themes and token resolution live in `@announceit/widget-renderer`
 * so the preview cannot drift from the public runtime.
 */
export {
  TOKEN_BY_CSS_VAR,
  TOKEN_DEFS,
  THEMES,
  resolveTokens,
  themeById,
} from '@announceit/widget-renderer';
export type { TokenDef } from '@announceit/widget-renderer';

/**
 * Two-way sync between the Designer's typed tokens and the Monaco CSS editor
 * (WP-16). PURE module — no React, no DOM — so the round-trip can be unit-tested
 * exhaustively and the same logic backs both panes.
 *
 * Model
 * -----
 * The CSS shown in the code editor is the concatenation of:
 *   1. a MANAGED `:root { … }` block (delimited by sentinel comments) that mirrors
 *      the Designer's token OVERRIDES, and
 *   2. the user's free-form custom CSS.
 *
 * `composeCss` turns `{ tokens, customCss }` into that string (Design -> Code);
 * `decomposeCss` parses an edited string back into `{ tokens, customCss }`
 * (Code -> Design). Editing a colour in the Designer regenerates the managed
 * block; editing the managed block in Monaco updates the tokens; everything
 * outside the block is preserved verbatim as custom CSS. The two operations are
 * round-trip stable for recognised tokens.
 */
import { TOKEN_BY_CSS_VAR, TOKEN_DEFS } from './themes.js';
import { CSS_VAR_BY_TOKEN } from '@announceit/widget-renderer';

/** Opening sentinel for the managed token block. Must stay in sync with END. */
export const TOKENS_START = '/* announceit:design-tokens — generated from the Design controls */';
/** Closing sentinel for the managed token block. */
export const TOKENS_END = '/* announceit:end */';

/** Result of splitting an edited stylesheet back into its two logical parts. */
export interface DecomposedCss {
  /** Token overrides recovered from the managed `:root` block. */
  readonly tokens: Record<string, string>;
  /** Free-form CSS outside the managed block, or `null` when empty. */
  readonly customCss: string | null;
}

/**
 * Builds the managed `:root` block for a set of token overrides.
 *
 * Only keys present in `tokens` AND known to {@link TOKEN_DEFS} are emitted, in
 * the canonical {@link TOKEN_DEFS} order so output is deterministic.
 */
function tokensToBlock(tokens: Record<string, string>): string {
  const lines = TOKEN_DEFS.filter((def) => typeof tokens[def.key] === 'string').map(
    (def) => `  ${def.cssVar}: ${tokens[def.key]};`,
  );
  const body = lines.length > 0 ? `:root {\n${lines.join('\n')}\n}\n` : '';
  return `${TOKENS_START}\n${body}${TOKENS_END}`;
}

export function managedTokenOffset(source: string, key: string): number {
  const start = source.indexOf(TOKENS_START);
  const end = source.indexOf(TOKENS_END);
  const variable = CSS_VAR_BY_TOKEN[key];
  if (!variable || start < 0 || end < start) return 0;
  const offset = source.indexOf(variable, start + TOKENS_START.length);
  return offset >= 0 && offset < end ? offset : 0;
}

/**
 * Serialises token overrides + custom CSS into the editor's full stylesheet.
 *
 * @param tokens - Token overrides (theme defaults are NOT inlined here).
 * @param customCss - Free-form CSS to append after the managed block.
 * @returns The complete CSS string shown in the code editor.
 */
export function composeCss(tokens: Record<string, string>, customCss: string | null): string {
  const block = tokensToBlock(tokens);
  const custom = (customCss ?? '').trim();
  return custom.length > 0 ? `${block}\n\n${custom}\n` : `${block}\n`;
}

/** Updates the generated block in place so visual edits preserve the authored buffer. */
export function replaceManagedTokens(source: string, tokens: Record<string, string>): string {
  const start = source.indexOf(TOKENS_START);
  const end = source.indexOf(TOKENS_END, start + TOKENS_START.length);
  const block = tokensToBlock(tokens);
  if (start === -1 || end === -1) {
    return source ? `${block}\n\n${source}` : `${block}\n`;
  }
  return `${source.slice(0, start)}${block}${source.slice(end + TOKENS_END.length)}`;
}

/**
 * Parses CSS variable declarations from a managed-block body into token
 * overrides, keeping only variables that map to a known token.
 */
function parseTokenBlock(block: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  // Parse declarations linearly; values may contain commas/quotes.
  for (const declaration of block.split(';')) {
    const propertyStart = declaration.indexOf('--');
    if (propertyStart === -1) continue;
    const property = declaration.slice(propertyStart);
    const separatorIndex = property.indexOf(':');
    if (separatorIndex === -1) continue;
    const cssVar = property.slice(0, separatorIndex).trim();
    const value = property.slice(separatorIndex + 1).trim();
    const tokenKey = TOKEN_BY_CSS_VAR[cssVar];
    if (tokenKey && value.length > 0) {
      tokens[tokenKey] = value;
    }
  }
  return tokens;
}

/**
 * Splits an edited stylesheet back into token overrides + custom CSS.
 *
 * When the sentinels are absent (e.g. the user deleted them), the entire input
 * is treated as custom CSS and no token overrides are recovered — a safe,
 * lossless fallback that never silently drops the user's authored styles.
 *
 * @param code - The full stylesheet from the code editor.
 * @returns The recovered `{ tokens, customCss }`.
 */
export function decomposeCss(code: string): DecomposedCss {
  const startIdx = code.indexOf(TOKENS_START);
  const endIdx = code.indexOf(TOKENS_END);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    const trimmed = code.trim();
    return { tokens: {}, customCss: trimmed.length > 0 ? trimmed : null };
  }

  const blockBody = code.slice(startIdx + TOKENS_START.length, endIdx);
  const tokens = parseTokenBlock(blockBody);

  const before = code.slice(0, startIdx);
  const after = code.slice(endIdx + TOKENS_END.length);
  const customCss = `${before}${after}`.trim();

  return { tokens, customCss: customCss.length > 0 ? customCss : null };
}

/** True when a CSS variable belongs to a known design token. */
export function isManagedCssVar(cssVar: string): boolean {
  return cssVar in TOKEN_BY_CSS_VAR;
}

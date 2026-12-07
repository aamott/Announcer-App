/**
 * Lightweight client-side CSS validation for the designer's Code mode.
 *
 * This is intentionally a non-blocking heuristic, not a CSS parser replacement:
 * browser CSS validity is a spectrum and the embed sanitizer remains the real
 * safety boundary. The goal is narrower — surface declarations that browsers
 * will ignore so a user is not left wondering why the preview did not change.
 * The functions are pure/defensive and must never throw for malformed input.
 */

export interface CssValidationResult {
  /** Declaration-like entries that are malformed or unsupported by the browser. */
  readonly invalidDeclarations: number;
  /** Unclosed `{` blocks at end of input. */
  readonly unclosedBlocks: number;
}

/** Removes CSS comments while preserving whitespace/layout approximately. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ');
}

/**
 * Splits a declaration block on top-level semicolons, ignoring semicolons in
 * quoted strings and parentheses (e.g. data URLs or var() fallbacks).
 */
function splitDeclarations(body: string): string[] {
  const declarations: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;
  let parentheses = 0;

  for (const char of body) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === '\\') {
      current += char;
      escaped = true;
      continue;
    }
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      current += char;
      quote = char;
      continue;
    }
    if (char === '(') parentheses += 1;
    if (char === ')' && parentheses > 0) parentheses -= 1;
    if (char === ';' && parentheses === 0) {
      declarations.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim().length > 0) declarations.push(current);
  return declarations;
}

/** Extracts innermost braced bodies, where declarations actually live. */
function extractInnermostBodies(source: string): string[] {
  const bodies: string[] = [];
  const pattern = /\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    bodies.push(match[1] ?? '');
  }
  return bodies;
}

function browserSupportsDeclaration(property: string, value: string): boolean | null {
  try {
    if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return null;
    return CSS.supports(property, value);
  } catch {
    return null;
  }
}

function declarationIsInvalid(declaration: string): boolean {
  const trimmed = declaration.trim();
  if (!trimmed) return false;
  const separator = trimmed.indexOf(':');
  if (separator <= 0) return true;

  const property = trimmed.slice(0, separator).trim();
  const value = trimmed.slice(separator + 1).trim();
  if (!value) return true;

  // CSS properties are identifiers or custom properties. Unknown but syntactically
  // valid properties are still passed to CSS.supports below because browsers do
  // ignore them at runtime.
  const validProperty = /^--[^\s]+$/.test(property) || /^-?[a-zA-Z][\w-]*$/.test(property);
  if (!validProperty) return true;

  const supported = browserSupportsDeclaration(property, value);
  // When CSS.supports is unavailable (jsdom/older browsers), syntactic validity
  // is the best non-blocking signal available; do not false-positive there.
  return supported === false;
}

/**
 * Analyzes stylesheet text and returns browser-ignore style problems.
 * Nested-rule bodies are handled because only innermost braced blocks are
 * inspected; selectors and at-rule preludes are never mistaken for declarations.
 */
export function analyzeCss(source: string): CssValidationResult {
  try {
    const withoutComments = stripComments(source);
    const opens = (withoutComments.match(/\{/g) ?? []).length;
    const closes = (withoutComments.match(/\}/g) ?? []).length;
    const invalidDeclarations = extractInnermostBodies(withoutComments).reduce(
      (count, body) =>
        count +
        splitDeclarations(body).filter((declaration) => declarationIsInvalid(declaration)).length,
      0,
    );
    return {
      invalidDeclarations,
      unclosedBlocks: Math.max(0, opens - closes),
    };
  } catch {
    // Validation is advisory. A malformed edge case must never break the shell.
    return { invalidDeclarations: 0, unclosedBlocks: 0 };
  }
}

/** Human-readable non-blocking CSS status, or null when no issue is detected. */
export function cssIssueSummary(source: string): string | null {
  const result = analyzeCss(source);
  const parts: string[] = [];
  if (result.invalidDeclarations > 0) {
    parts.push(
      `${result.invalidDeclarations} invalid ${result.invalidDeclarations === 1 ? 'declaration' : 'declarations'}`,
    );
  }
  if (result.unclosedBlocks > 0) {
    parts.push(
      `${result.unclosedBlocks} unclosed ${result.unclosedBlocks === 1 ? 'block' : 'blocks'}`,
    );
  }
  if (parts.length === 0) return null;
  return `${parts.join(' and ')} — browsers will ignore the broken parts. Save is not blocked.`;
}

/** Removes CSS comments while preserving whitespace/layout approximately. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ');
}

/** Returns rule preludes in source order using a bounded single-pass scan. */
function scanRulePreludes(source: string): string[] {
  const preludes: string[] = [];
  let segmentStart = 0;
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '{') {
      // Nested selectors inside media/supports blocks are just as capable of
      // escaping the widget namespace, so every rule opener contributes a
      // prelude rather than only top-level rules.
      preludes.push(source.slice(segmentStart, index));
      depth += 1;
      segmentStart = index + 1;
    } else if (char === '}') {
      depth = Math.max(0, depth - 1);
      segmentStart = index + 1;
    }
  }
  return preludes;
}

/**
 * Warn-only host-affecting CSS heuristic. Custom CSS is intentionally powerful
 * for trusted collaborators, so this never blocks or rewrites it; it only
 * identifies selectors that do not target the widget's own class namespace.
 */
export function hostCssRiskSummary(source: string | null | undefined): string | null {
  if (!source?.trim()) return null;
  try {
    const withoutComments = stripComments(source);
    const risky = new Set<string>();
    for (const rawPrelude of scanRulePreludes(withoutComments)) {
      const prelude = rawPrelude.trim();
      if (!prelude || prelude.startsWith('@')) continue;
      for (const selector of prelude.split(',')) {
        const cleaned = selector.trim();
        if (!cleaned) continue;
        const lower = cleaned.toLowerCase();
        const hostPrefix = ['html', 'body', ':root'].find((name) => {
          if (!lower.startsWith(name)) return false;
          const next = lower.charAt(name.length);
          return next === '' || !/[a-z0-9_-]/.test(next);
        });
        if (cleaned === '*' || hostPrefix !== undefined || !cleaned.includes('.announceit')) {
          risky.add(cleaned);
        }
      }
    }
    if (risky.size === 0) return null;
    const examples = [...risky].slice(0, 3).join(', ');
    return `Custom CSS can affect the host page (${examples}). Keep selectors under .announceit-widget unless this is intentional.`;
  } catch {
    return null;
  }
}

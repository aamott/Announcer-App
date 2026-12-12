/**
 * Defense-in-depth sanitizer for collaborator-supplied custom CSS (WP-15
 * hardening). Applied inside the canonical effective-CSS renderer before
 * either the public payload or a dashboard preview is produced, so every
 * consumer shares the same defensive rendering contract.
 *
 * TRUST MODEL — this is NOT a security boundary. Custom CSS is a
 * trusted-collaborator feature: anyone with editor access to a widget can
 * already control its public content, and CSS fundamentally controls the
 * visual rendering of whatever it applies to. Regex-based CSS sanitization
 * cannot be complete (obfuscation via escapes, whitespace, comments,
 * malformed-but-recoverable constructs). What this module does is remove the
 * highest-risk, lowest-legitimate-value constructs:
 *
 *   - `@import` — loads attacker-controlled external stylesheets.
 *   - external/protocol `url(...)` — loads external resources and enables
 *     data-exfiltration side channels (e.g. attribute-value probing via
 *     `input[value^=x] { background: url(//evil/x) }`). Fragment refs (`#x`)
 *     and `data:image/...` URIs are preserved for legitimate theming.
 *   - quoted-URL forms of `image-set()`/`-webkit-image-set()` (CSS Images
 *     Level 4), which accept plain `"https://…"` strings with no `url(...)`.
 *   - unclosed `url(`/`image-set(` constructs at EOF, which browsers
 *     auto-close and execute.
 *   - CSS backslash escapes (`@\69mport`, `u\rl(…)`) — decoded up front,
 *     because browsers decode them before matching any of the tokens above.
 *   - legacy script-execution vectors: `expression()`, `javascript:`,
 *     `vbscript:`, `-moz-binding`, `behavior:` (dead in modern browsers but
 *     trivial to strip).
 *   - comments (used to obfuscate the tokens above) and over-long input.
 *
 * Escape decoding is deliberately applied to the whole input rather than
 * only inside identifiers: the output then contains no backslashes at all,
 * so the browser parses exactly the character stream this scanner
 * inspected — no decode mismatch can smuggle a token past the checks. The
 * trade-off is fidelity, not safety: escape sequences inside string values
 * (e.g. `content: "\201C"`) are decoded to their literal characters, and a
 * decoded quote can alter string boundaries in malformed input. Both are
 * acceptable for a defense-in-depth pass on a trusted-collaborator feature.
 *
 * RESIDUAL RISK (documented, accepted): a malicious editor can still deface
 * or overlay the host page visually (position:fixed overlays, hiding content,
 * restyling host elements). They cannot execute script or load external
 * resources through the constructs above, but visual defacement remains
 * possible by design. Widget owners must treat editor access as delegating
 * control over their site's appearance. A full fix requires sandboxed
 * rendering (iframe) — rejected for Phase 1 as a disproportionate architecture
 * change for a trusted-collaborator feature. See architecture.md.
 */

/** Maximum custom CSS length served to browsers; longer input is truncated. */
export const CUSTOM_CSS_MAX_LENGTH = 8_000;

/**
 * Sanitizes collaborator-supplied custom CSS. Pure and deterministic.
 *
 * @param css - Raw custom CSS from widget config (`null`/empty pass through as `null`).
 * @returns Sanitized CSS, or `null` when there is nothing to serve.
 */
export function sanitizeCustomCss(css: string | null | undefined): string | null {
  if (css === null || css === undefined) return null;
  let out = css.trim();
  if (out.length === 0) return null;

  // Cap length first so the regexes below never run on unbounded input.
  if (out.length > CUSTOM_CSS_MAX_LENGTH) {
    out = out.slice(0, CUSTOM_CSS_MAX_LENGTH);
  }

  // Strip comments — they exist in CSS almost exclusively to obfuscate the
  // token matching below (e.g. `expre/*x*/ssion`) or annotate source, and are
  // never needed at runtime.
  out = out.replace(/\/\*[\s\S]*?\*\//g, '');

  // Decode CSS backslash escapes so escaped spellings of the tokens below
  // (`@\69mport`, `u\rl(…)`, `expr\65ssion`) cannot bypass the literal
  // matching. Browsers decode these escapes, so the scan must inspect the
  // decoded stream. Escapes that would produce a backslash are dropped rather
  // than emitted: otherwise the sanitized output would create a brand-new
  // escape introducer when the browser reparsed it (a second-order bypass).
  // After this pass no backslashes remain in the output.
  out = decodeCssEscapes(out);

  // Strip @import statements entirely (up to their terminating semicolon).
  out = out.replace(/@import\b[^;]*(?:;|$)/gi, '');

  // Neutralize external url(...) references. Keep fragment refs (#id) and
  // data:image/ URIs; replace anything else with `none`. Uses a hand-rolled
  // linear-time scanner rather than a regex: the original expression
  // (/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s][^)]*?))?\s*\)/gi) backtracks
  // super-linearly on hostile input (SonarQube typescript:S8786), a denial-of-
  // service vector on this security boundary. Unclosed tokens at EOF are
  // auto-closed exactly as browsers do, so a missing `"` or `)` cannot leave
  // a live payload in place.
  out = neutralizeUrls(out);

  // Neutralize external quoted-string URLs inside image-set() and
  // -webkit-image-set(), which accept `"https://…"` with no url() wrapper.
  out = neutralizeImageSets(out);

  // Neutralize legacy script-binding vectors. Replacements must not contain
  // the original tokens, or the strip would be a no-op.
  out = out.replace(/expression\s*\(/gi, 'void(');
  out = out.replace(/javascript\s*:/gi, 'x-removed:');
  out = out.replace(/vbscript\s*:/gi, 'x-removed:');
  out = out.replace(/-moz-binding/gi, 'x-removed-binding');
  out = out.replace(/behavior\s*:/gi, 'x-removed:');

  const result = out.trim();
  return result.length === 0 ? null : result;
}

/**
 * Returns true for exactly the characters matched by the JavaScript regex
 * `\s` class (whitespace plus line terminators), so the scanner below is
 * behaviorally identical to the regex it replaces.
 */
function isRegexWhitespace(ch: string): boolean {
  return /\s/.test(ch);
}

/** Skips a run of `\s` characters starting at `pos`; returns the new position. */
function skipWhitespace(css: string, pos: number): number {
  let i = pos;
  // charAt (not css[i]) so the indexing is soundly typed under
  // noUncheckedIndexedAccess; it returns '' out of bounds, which is not
  // whitespace, so the loop terminates correctly either way.
  while (i < css.length && isRegexWhitespace(css.charAt(i))) i += 1;
  return i;
}

interface UrlToken {
  /** Index one past the token's closing parenthesis. */
  end: number;
  /** The raw url content exactly as the original regex would capture it. */
  content: string;
}

/**
 * Matches one `url(...)` token starting at `start` (where `css` begins with
 * `url(` case-insensitively), extending the original regex semantics
 * (`url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s][^)]*?))?\s*\)`) with browser
 * EOF auto-close behavior:
 *
 *   - double-quoted content ends at the next `"` and may contain `)`;
 *   - single-quoted content ends at the next `'` and may contain `)`;
 *   - bare content starts at the first non-whitespace, non-quote, non-`)`
 *     character and always ends at the first `)` (the lazy quantifier in the
 *     regex only repartitioned trailing whitespace, which `trim()` erases);
 *   - `url()` with only whitespace inside matches with empty content;
 *   - END-OF-STRING closes anything left open: browsers auto-close strings
 *     and functions at EOF, so an unterminated `url("https://evil…` or
 *     `url(https://evil…` is still executed by the browser and MUST match
 *     here. An unterminated quoted string consumes everything to EOF — which
 *     is also exactly what the browser does with it, so discarding that tail
 *     loses nothing the browser would have rendered as CSS;
 *   - junk between a closing quote and the `)` (invalid CSS) still matches,
 *     consuming to the next `)` or EOF: browsers consume the function token
 *     regardless, so leaving the payload in place would be a bypass. This
 *     also means the scan NEVER fails at a `url(` position, which is what
 *     keeps the overall scan linear — no position is ever rescanned.
 *
 * @returns The token extent and content. Never fails: every `url(` matches.
 */
function scanUrlToken(css: string, start: number): UrlToken {
  const pos = skipWhitespace(css, start + 4); // 4 = length of 'url('

  if (pos >= css.length) {
    // EOF immediately after `url(` + whitespace: browser auto-closes.
    return { end: css.length, content: '' };
  }

  const ch = css.charAt(pos);

  if (ch === '"' || ch === "'") {
    const close = css.indexOf(ch, pos + 1);
    if (close === -1) {
      // Unterminated string: browsers run it to EOF and auto-close both
      // string and function. The url content is everything after the quote.
      return { end: css.length, content: css.slice(pos + 1) };
    }
    const content = css.slice(pos + 1, close);
    const end = skipWhitespace(css, close + 1);
    if (end >= css.length) {
      // EOF auto-closes the function after the string.
      return { end: css.length, content };
    }
    if (css.charAt(end) === ')') {
      return { end: end + 1, content };
    }
    // Junk after the closing quote before `)`: invalid CSS, but the browser
    // still consumes the function to its closing paren. Match conservatively
    // to the next `)` or EOF so the payload cannot survive.
    const paren = css.indexOf(')', end);
    return paren === -1 ? { end: css.length, content } : { end: paren + 1, content };
  }

  if (ch === ')') {
    // Empty-content form: url() or url(<whitespace>).
    return { end: pos + 1, content: '' };
  }

  // Bare form. `pos` is already past all leading whitespace and `ch` is
  // neither a quote nor `)`, so it always satisfies the regex's first-char
  // class `[^)"'\s]`. The match ends at the first `)`, or at EOF, which
  // browsers treat as an auto-closed function.
  const close = css.indexOf(')', pos);
  if (close === -1) return { end: css.length, content: css.slice(pos) };
  return { end: close + 1, content: css.slice(pos, close) };
}

/**
 * Replaces every `url(...)` token in `css` with `none`, except fragment refs
 * (`#id`) and `data:image/` URIs, which are preserved verbatim (including
 * their original quoting and whitespace). Linear time in the input length.
 *
 * Matching replicates a global, case-insensitive, left-to-right regex scan:
 * tokens never overlap and scanning resumes after each match. Because
 * `scanUrlToken` never fails (EOF auto-close), every `url(` position is
 * consumed exactly once — the scan is strictly linear in the input length.
 */
function neutralizeUrls(css: string): string {
  const lower = css.toLowerCase();
  let out = '';
  let cursor = 0; // end of the last copied/matched region
  let searchFrom = 0; // where the next `url(` search begins
  for (;;) {
    const start = lower.indexOf('url(', searchFrom);
    if (start === -1) break;
    // scanUrlToken never fails: every `url(` matches and consumes forward,
    // so each input position is scanned at most once (linear time overall).
    const token = scanUrlToken(css, start);
    out += css.slice(cursor, start);
    const raw = token.content.trim().toLowerCase();
    out +=
      raw.startsWith('#') || raw.startsWith('data:image/')
        ? css.slice(start, token.end) // preserved verbatim, like the regex match
        : 'none';
    cursor = token.end;
    searchFrom = token.end;
  }
  out += css.slice(cursor);
  return out;
}

/** Returns true for ASCII hex digits (the only digits CSS escapes accept). */
function isHexDigit(ch: string): boolean {
  return (ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'F');
}

/**
 * Decodes CSS backslash escape sequences per CSS Syntax Level 3, in one
 * linear pass. After this pass the output contains no backslash escapes, so
 * downstream literal/regex matching inspects exactly the character stream a
 * browser would decode:
 *
 *   - `\` followed by 1–6 hex digits is a code-point escape; one optional
 *     whitespace character after the digits is consumed (CRLF counts as
 *     one). Zero, surrogates, and out-of-range code points become U+FFFD,
 *     matching the spec.
 *   - `\` followed by a newline (LF, CRLF, CR, or FF) is a line continuation
 *     and is removed entirely.
 *   - `\` followed by anything else decodes to that literal character,
 *     except a backslash, which is dropped so decoding cannot emit a new
 *     escape introducer into the re-parsed output.
 *   - A trailing lone `\` at EOF is dropped (browsers ignore it).
 */
function decodeCssEscapes(css: string): string {
  if (!css.includes('\\')) return css; // fast path: nothing to decode
  let out = '';
  let i = 0;
  const len = css.length;
  while (i < len) {
    const ch = css.charAt(i);
    if (ch !== '\\') {
      out += ch;
      i += 1;
      continue;
    }
    if (i + 1 >= len) {
      i += 1; // trailing lone backslash at EOF: dropped
      continue;
    }
    const next = css.charAt(i + 1);
    // Line continuation: backslash-newline pairs vanish entirely.
    if (next === '\n' || next === '\f') {
      i += 2;
      continue;
    }
    if (next === '\r') {
      i += 2;
      if (css.charAt(i) === '\n') i += 1; // CRLF counts as one newline
      continue;
    }
    if (isHexDigit(next)) {
      let hex = '';
      let j = i + 1;
      while (j < len && hex.length < 6 && isHexDigit(css.charAt(j))) {
        hex += css.charAt(j);
        j += 1;
      }
      // One optional whitespace character after the digits is consumed.
      const after = css.charAt(j);
      if (after === '\r') {
        j += 1;
        if (css.charAt(j) === '\n') j += 1;
      } else if (after === '\n' || after === '\f' || after === ' ' || after === '\t') {
        j += 1;
      }
      const cp = Number.parseInt(hex, 16);
      let decoded: string;
      if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
        decoded = '�';
      } else if (cp === 0x5c) {
        decoded = '';
      } else {
        decoded = String.fromCodePoint(cp);
      }
      out += decoded;
      i = j;
      continue;
    }
    // Any other escaped character decodes to itself — except a backslash,
    // which is dropped so the output cannot acquire a new escape introducer
    // when the browser reparses it. Without this, input like `u\\rl(` would
    // sanitize to `u\rl(`, which the browser then decodes to live `url(`.
    if (next !== '\\') out += next;
    i += 2;
  }
  return out;
}

/**
 * Replaces `image-set(...)`/`-webkit-image-set(...)` with `none` whenever a
 * DIRECT-child quoted string is an external URL (i.e. not a fragment ref or
 * `data:image/` URI). CSS Images Level 4 accepts plain quoted strings as
 * image URLs with no `url(...)` wrapper, which would otherwise bypass
 * `neutralizeUrls` entirely.
 *
 * A quoted string counts as a URL unless its innermost enclosing function is
 * `type(` (whose string is a mime type, not a URL — e.g.
 * `image-set("x.avif" type("image/avif") 1x)`). Strings inside NESTED
 * image-set()s DO count, because `<image>` recursively permits image-set().
 * Nested `url(...)` forms are already handled by `neutralizeUrls` before
 * this pass. Unclosed functions at EOF are auto-closed exactly as browsers
 * do. Runs in linear time: the scan never revisits a position.
 */
function neutralizeImageSets(css: string): string {
  const lower = css.toLowerCase();
  let out = '';
  let cursor = 0;
  let searchFrom = 0;
  for (;;) {
    const matchAt = lower.indexOf('image-set(', searchFrom);
    if (matchAt === -1) break;
    // Extend backwards over a vendor prefix so `-webkit-image-set(` is
    // replaced as one unit rather than leaving a dangling `-webkit-`.
    const start =
      matchAt >= 8 &&
      matchAt - 8 >= cursor && // never reach back into consumed input
      lower.slice(matchAt - 8, matchAt) === '-webkit-'
        ? matchAt - 8
        : matchAt;
    // The '(' of `image-set(` is always 9 characters after `image-set` begins.
    const openParen = matchAt + 9;
    // Depth tracking uses a stack of booleans recording whether each enclosing
    // function is `type(` — the only image-set grammar production whose string
    // argument is a mime type rather than a URL. The outermost entry (the
    // image-set itself) is never `type`.
    const typeStack: boolean[] = [false];
    let external = false;
    let i = openParen + 1;
    let end = css.length; // EOF auto-close default, matching browsers
    const treatsStringsAsUrls = (): boolean => typeStack[typeStack.length - 1] === false;
    while (i < css.length) {
      const c = css.charAt(i);
      if (c === '(') {
        // Identify the enclosing function by scanning backwards over the
        // identifier immediately before the paren. Amortized linear: the
        // scan never revisits characters once `i` moves past the paren.
        let j = i - 1;
        while (j > openParen && isRegexWhitespace(css.charAt(j))) j -= 1;
        const nameEnd = j + 1;
        while (j > openParen && /[a-zA-Z0-9_-]/.test(css.charAt(j))) j -= 1;
        const name = css.slice(j + 1, nameEnd).toLowerCase();
        typeStack.push(name === 'type');
      } else if (c === ')') {
        typeStack.pop();
        if (typeStack.length === 0) {
          end = i + 1;
          break;
        }
      } else if (c === '"' || c === "'") {
        const isUrlPosition = treatsStringsAsUrls();
        const close = css.indexOf(c, i + 1);
        // No escapes remain at this point in the pipeline, so quote scanning
        // needs no escape logic. An unterminated string runs to EOF (browser
        // auto-close); the whole image-set is thereby unclosed too.
        const stringEnd = close === -1 ? css.length : close;
        if (isUrlPosition) {
          const content = css
            .slice(i + 1, stringEnd)
            .trim()
            .toLowerCase();
          if (!content.startsWith('#') && !content.startsWith('data:image/')) {
            external = true;
          }
        }
        if (close === -1) {
          end = css.length;
          break;
        }
        i = close + 1;
        continue;
      }
      i += 1;
    }
    out += css.slice(cursor, start);
    out += external ? 'none' : css.slice(start, end);
    cursor = end;
    searchFrom = end;
  }
  out += css.slice(cursor);
  return out;
}

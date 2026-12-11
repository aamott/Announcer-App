import { describe, expect, it } from 'vitest';
import { CUSTOM_CSS_MAX_LENGTH, sanitizeCustomCss } from './sanitize-css.js';

describe('sanitizeCustomCss', () => {
  it('passes through null/undefined/empty as null', () => {
    expect(sanitizeCustomCss(null)).toBeNull();
    expect(sanitizeCustomCss(undefined)).toBeNull();
    expect(sanitizeCustomCss('')).toBeNull();
    expect(sanitizeCustomCss('   ')).toBeNull();
  });

  it('preserves ordinary CSS unchanged', () => {
    const css = '.announceit-feed h3 { color: #333; font-size: 1.2rem }';
    expect(sanitizeCustomCss(css)).toBe(css);
  });

  it('strips @import statements', () => {
    expect(sanitizeCustomCss('@import url("https://evil.example/x.css"); .a { color: red }')).toBe(
      '.a { color: red }',
    );
    expect(sanitizeCustomCss("@import 'https://evil.example/x.css';")).toBeNull();
    expect(sanitizeCustomCss('@IMPORT url(x.css); .a{color:red}')).toBe('.a{color:red}');
  });

  it('neutralizes external http(s) url() references', () => {
    expect(sanitizeCustomCss('.a { background: url(https://evil.example/x.png) }')).toBe(
      '.a { background: none }',
    );
    expect(sanitizeCustomCss('.a { background: url("http://evil.example/x.png") }')).toBe(
      '.a { background: none }',
    );
    expect(sanitizeCustomCss('.a { background: URL(//evil.example/x.png) }')).toBe(
      '.a { background: none }',
    );
  });

  it('neutralizes protocol-relative and javascript urls', () => {
    expect(sanitizeCustomCss('.a{background:url(//evil.example/pixel)}')).toBe(
      '.a{background:none}',
    );
  });

  it('preserves fragment refs and data:image URIs', () => {
    const frag = '.a { filter: url(#blur) }';
    expect(sanitizeCustomCss(frag)).toBe(frag);
    const data = '.a { background: url(data:image/png;base64,iVBORw0KGgo=) }';
    expect(sanitizeCustomCss(data)).toBe(data);
    const quoted = ".a { background: url('data:image/svg+xml;utf8,x') }";
    expect(sanitizeCustomCss(quoted)).toBe(quoted);
  });

  it('neutralizes legacy script-binding vectors', () => {
    expect(sanitizeCustomCss('.a { width: expression(alert(1)) }')).not.toMatch(/expression\s*\(/i);
    expect(sanitizeCustomCss('.a { behavior: url(x.htc) }')).not.toMatch(/behavior\s*:/i);
    expect(sanitizeCustomCss('.a { -moz-binding: url(x.xml#xss) }')).not.toMatch(/-moz-binding/i);
    expect(sanitizeCustomCss('.a { background: url("javascript:alert(1)") }')).toBe(
      '.a { background: none }',
    );
  });

  it('strips comments used for obfuscation', () => {
    expect(sanitizeCustomCss('.a /* note */ { color: red }')).toBe('.a  { color: red }');
  });

  it('truncates over-long input to the cap', () => {
    const long = `.a{content:"${'x'.repeat(CUSTOM_CSS_MAX_LENGTH)}"]}`;
    const result = sanitizeCustomCss(long);
    expect(result).not.toBeNull();
    expect((result ?? '').length).toBeLessThanOrEqual(CUSTOM_CSS_MAX_LENGTH);
    expect((result ?? '').length).toBeGreaterThan(0);
  });

  it('returns null when everything dangerous is stripped away', () => {
    expect(sanitizeCustomCss('@import url(evil.css);')).toBeNull();
  });

  describe('CSS backslash escape bypasses', () => {
    it('strips @import spelled with hex escapes', () => {
      // \69 decodes to 'i' — browsers read this as a live @import.
      expect(sanitizeCustomCss('@\\69mport url(https://evil.example/x.css); .a{color:red}')).toBe(
        '.a{color:red}',
      );
      expect(sanitizeCustomCss('@\\000069mport url(x.css);')).toBeNull();
    });

    it('neutralizes url() spelled with escapes', () => {
      // \r decodes to literal 'r' (non-hex escape).
      expect(sanitizeCustomCss('.a{background:u\\rl(https://evil.example/x.png)}')).toBe(
        '.a{background:none}',
      );
      // \75 decodes to 'u'; the trailing space is consumed as the escape terminator.
      expect(sanitizeCustomCss('.a{background:\\75 rl(https://evil.example/x.png)}')).toBe(
        '.a{background:none}',
      );
      // \75rl: hex digits stop at 'r' (not a hex digit) with no whitespace terminator.
      expect(sanitizeCustomCss('.a{background:\\75rl(https://evil.example/x.png)}')).toBe(
        '.a{background:none}',
      );
    });

    it('neutralizes escaped legacy script vectors', () => {
      // \65 decodes to 'e', reassembling `expression(`.
      const result = sanitizeCustomCss('.a { width: expr\\65ssion(alert(1)) }');
      expect(result).not.toMatch(/expression\s*\(/i);
      expect(sanitizeCustomCss('.a { background: url("javascript:alert(1)") }')).toBe(
        '.a { background: none }',
      );
    });

    it('decodes escapes even when split by a hex-escape whitespace terminator', () => {
      // `\69 mport`: the space after the hex digits is consumed by the escape,
      // so browsers read `@import` with no gap.
      expect(sanitizeCustomCss('@\\69 mport url(x.css); .a{color:red}')).toBe('.a{color:red}');
    });

    it('drops escaped backslashes so decoding cannot create second-order escapes', () => {
      // CSS text `@\\69mport` does not decode directly to `@import`; its
      // escaped backslash would produce `@\69mport` in naive decoded output,
      // which the browser would then decode to a live import on reparse.
      const importResult = sanitizeCustomCss('@\\\\69mport url(x.css); .a{color:red}');
      expect(importResult).toBe('@69mport none; .a{color:red}');
      expect(importResult).not.toContain('\\');
      expect(sanitizeCustomCss('.a{background:u\\\\rl(https://evil.example/x.png)}')).toBe(
        '.a{background:none}',
      );
      const hexResult = sanitizeCustomCss('@\\5c\\36\\39 mport url(x.css);');
      expect(hexResult).not.toContain('\\');
      expect(hexResult?.toLowerCase()).not.toContain('@import');
    });

    it('does not weaken handling of input with no escapes', () => {
      const css = '.a { color: #333 }';
      expect(sanitizeCustomCss(css)).toBe(css);
    });
  });

  describe('image-set() quoted-URL bypasses', () => {
    it('neutralizes external quoted URLs in image-set()', () => {
      expect(sanitizeCustomCss('.a{background:image-set("https://evil.example/x.png" 1x)}')).toBe(
        '.a{background:none}',
      );
      expect(sanitizeCustomCss(".a{background:image-set('https://evil.example/x.png' 1x)}")).toBe(
        '.a{background:none}',
      );
    });

    it('neutralizes external quoted URLs in -webkit-image-set() as one unit', () => {
      const result = sanitizeCustomCss(
        '.a{background:-webkit-image-set("https://evil.example/x.png" 1x)}',
      );
      expect(result).toBe('.a{background:none}');
      expect(result).not.toContain('-webkit-');
    });

    it('neutralizes unclosed image-set() at EOF', () => {
      expect(sanitizeCustomCss('.a{background:image-set("https://evil.example/x')).toBe(
        '.a{background:none',
      );
    });

    it('neutralizes external strings inside nested image-set()', () => {
      const result = sanitizeCustomCss(
        '.a{background:image-set(image-set("https://evil.example/x.png" 1x) 2x)}',
      );
      expect(result).toBe('.a{background:none}');
    });

    it('preserves fragment and data:image strings in image-set()', () => {
      const data = '.a{background:image-set("data:image/png;base64,iVBORw0KGgo=" 1x)}';
      expect(sanitizeCustomCss(data)).toBe(data);
      const frag = '.a{background:image-set("#frag" 1x)}';
      expect(sanitizeCustomCss(frag)).toBe(frag);
    });

    it('does not mistake type() mime strings for URLs', () => {
      const css =
        '.a{background:image-set("data:image/png;base64,iVBORw0KGgo=" type("image/png") 1x)}';
      expect(sanitizeCustomCss(css)).toBe(css);
    });

    it('still neutralizes external urls even when type() is present', () => {
      expect(
        sanitizeCustomCss('.a{background:image-set("https://evil/x.avif" type("image/avif") 1x)}'),
      ).toBe('.a{background:none}');
    });
  });

  describe('unclosed url( at EOF bypasses', () => {
    it('neutralizes bare url( unclosed at EOF', () => {
      expect(sanitizeCustomCss('.a{background:url(https://evil.example/leak')).toBe(
        '.a{background:none',
      );
    });

    it('neutralizes quoted url( with unterminated string at EOF', () => {
      expect(sanitizeCustomCss('.a{background:url("https://evil.example/leak')).toBe(
        '.a{background:none',
      );
    });

    it('neutralizes quoted url( closed string but missing paren at EOF', () => {
      expect(sanitizeCustomCss('.a{background:url("https://evil.example/leak"')).toBe(
        '.a{background:none',
      );
    });

    it('treats an unterminated string as running to EOF like browsers do', () => {
      // The rest of the stylesheet is inside the string in browser parsing,
      // so it is consumed by the neutralization rather than left live.
      expect(sanitizeCustomCss('.a{background:url("https://evil.example/x .b{color:red}')).toBe(
        '.a{background:none',
      );
    });

    it('preserves unclosed fragment and data:image urls at EOF', () => {
      // Browsers auto-close these too; the preserved content is inert.
      const data = '.a{background:url(data:image/png;base64,iVBORw0KGgo=';
      expect(sanitizeCustomCss(data)).toBe(data);
    });

    it('neutralizes junk after the closing quote instead of skipping the token', () => {
      expect(sanitizeCustomCss('.a{background:url("https://evil.example/x" junk)}')).toBe(
        '.a{background:none}',
      );
    });

    it('completes quickly on adversarial unclosed-token input', () => {
      const hostile = '.a{x:url("'.repeat(500) + 'y'.repeat(2000);
      const started = Date.now();
      sanitizeCustomCss(hostile);
      expect(Date.now() - started).toBeLessThan(1000);
    });
  });
});

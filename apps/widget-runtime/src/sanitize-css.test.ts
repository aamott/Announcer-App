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
});

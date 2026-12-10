/**
 * Internal helpers shared by the email template builders.
 *
 * Everything here is a pure function so templates remain trivially unit-testable
 * and deterministic. No I/O, no environment access.
 */

/** Maps the characters that are unsafe to interpolate into HTML to their entities. */
const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapes a string for safe interpolation into HTML text/attribute contexts.
 *
 * All template inputs (names, widget titles, etc.) originate from user data, so
 * they MUST be escaped before being placed in the HTML body to avoid injection.
 *
 * @param value - Raw, untrusted string.
 * @returns The HTML-escaped string.
 */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/**
 * Formats a whole-cent amount as a USD currency string.
 *
 * @param cents - Amount in whole cents (e.g. 500).
 * @returns A formatted dollar string (e.g. "$5.00").
 */
export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** A neutral greeting used when no display name is available. */
export function greeting(displayName?: string): string {
  const name = displayName?.trim();
  return name ? `Hi ${name},` : 'Hi there,';
}

/**
 * Validates a call-to-action URL before it is rendered into an href.
 *
 * CTA inputs are documented as absolute URLs, but they derive from configurable
 * app URLs and must never smuggle `javascript:`/`data:`/`vbscript:` (XSS) or
 * relative/broken links into a rendered email. Fails loudly rather than
 * silently dropping or rendering the unsafe value.
 *
 * @param url - The documented-absolute URL to validate.
 * @returns The original URL, unchanged.
 * @throws {Error} When the URL is invalid, relative, or uses a disallowed scheme.
 */
export function assertSafeCtaUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // Do not echo the URL: CTA links can carry credential-like reset/verify tokens.
    throw new Error('CTA URL must be an absolute http(s) URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`CTA URL scheme must be http: or https:, got ${parsed.protocol}.`);
  }
  return url;
}

/** Renders a primary call-to-action button (inline-styled for email clients). */
function button(label: string, url: string): string {
  // Reject unsafe/relative URLs before they reach an href. Escaping alone does
  // not stop `javascript:` scheme execution when the link is clicked.
  const safeUrl = assertSafeCtaUrl(url);
  // Inline styles are required in HTML email; external CSS is widely stripped by
  // mail clients. This is the email-rendering exception to the no-inline-CSS rule.
  return (
    `<a href="${escapeHtml(safeUrl)}" ` +
    `style="display:inline-block;padding:12px 20px;background:#2563eb;color:#ffffff;` +
    `text-decoration:none;border-radius:6px;font-weight:600;font-family:Arial,sans-serif">` +
    `${escapeHtml(label)}</a>`
  );
}

export interface LayoutSection {
  /** Heading shown at the top of the email body. */
  readonly heading: string;
  /** Greeting line (already chosen via {@link greeting}). */
  readonly greetingLine: string;
  /** Pre-escaped/whitelisted HTML paragraphs forming the body. */
  readonly bodyHtml: string;
  /** Optional call-to-action. */
  readonly cta?: { readonly label: string; readonly url: string };
}

/**
 * Wraps body content in the shared AnnounceIt email shell (HTML version).
 *
 * @param section - Heading, greeting, body HTML, and optional CTA.
 * @returns A complete, self-contained HTML document string.
 */
export function renderHtmlLayout(section: LayoutSection): string {
  const cta = section.cta
    ? `<p style="margin:24px 0">${button(section.cta.label, section.cta.url)}</p>`
    : '';
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<body style="margin:0;padding:0;background:#f3f4f6">',
    '<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:Arial,sans-serif;color:#111827">',
    '<h1 style="font-size:20px;margin:0 0 16px">AnnounceIt</h1>',
    `<h2 style="font-size:18px;margin:0 0 16px">${escapeHtml(section.heading)}</h2>`,
    `<p style="margin:0 0 16px">${escapeHtml(section.greetingLine)}</p>`,
    section.bodyHtml,
    cta,
    '<hr style="border:none;border-top:1px solid #e5e7eb;margin:32px 0" />',
    '<p style="font-size:12px;color:#6b7280;margin:0">You are receiving this email from AnnounceIt.</p>',
    '</div>',
    '</body>',
    '</html>',
  ].join('\n');
}

/** Renders a paragraph of body text, escaping the supplied content. */
export function paragraph(text: string): string {
  return `<p style="margin:0 0 16px">${escapeHtml(text)}</p>`;
}

import type { CalloutContent } from './models.js';

export const CALLOUT_LIMITS = { heading: 120, body: 1000, linkLabel: 80, linkUrl: 2048 } as const;

export const EMPTY_CALLOUT: CalloutContent = { heading: '', body: '', linkLabel: '', linkUrl: '' };

export function safeCalloutUrl(value: string): string | null {
  if (!/^https?:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.username || url.password ? null : url.href;
  } catch {
    return null;
  }
}

export function parseCalloutContent(input: unknown): CalloutContent | null {
  if (typeof input !== 'object' || input === null) return null;
  const value = input as Partial<Record<keyof CalloutContent, unknown>>;
  const { heading, body, linkLabel, linkUrl } = value;
  if (
    typeof heading !== 'string' ||
    heading.length > CALLOUT_LIMITS.heading ||
    typeof body !== 'string' ||
    body.length > CALLOUT_LIMITS.body ||
    typeof linkLabel !== 'string' ||
    linkLabel.length > CALLOUT_LIMITS.linkLabel ||
    typeof linkUrl !== 'string' ||
    linkUrl.length > CALLOUT_LIMITS.linkUrl ||
    [heading, body, linkLabel, linkUrl].some((text) => text.includes('\0'))
  )
    return null;
  const label = linkLabel.trim();
  const url = linkUrl.trim();
  if (Boolean(label) !== Boolean(url) || (url && !safeCalloutUrl(url))) return null;
  return { heading: heading.trim(), body: body.trim(), linkLabel: label, linkUrl: url };
}

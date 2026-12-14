import { describe, expect, it } from 'vitest';
import { normalizeEmbedDomain } from './runtime.js';

describe('approved embed domains', () => {
  it.each([
    [' WWW.Example.com. ', 'www.example.com'],
    ['https://example.com:443/path?preview', 'example.com'],
    ['https://bücher.example/', 'xn--bcher-kva.example'],
    ['localhost:8787', 'localhost'],
  ])('canonicalizes %s', (input, expected) => {
    expect(normalizeEmbedDomain(input)).toBe(expected);
  });

  it.each([
    '',
    '*.example.com',
    'not a domain',
    'https://a@host.example',
    'ftp://host.example',
    'b'.repeat(254),
    'bad-.example',
  ])('rejects %s', (input) => expect(normalizeEmbedDomain(input)).toBeNull());
});

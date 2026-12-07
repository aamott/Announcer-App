import { describe, expect, it } from 'vitest';
import {
  EMBED_VERIFICATION_STALE_AFTER_MS,
  deriveEmbedVerificationState,
} from './EmbedVerificationStatus.js';

describe('deriveEmbedVerificationState', () => {
  const start = Date.parse('2026-01-01T12:00:00Z');

  it('is fresh before the stale threshold', () => {
    expect(
      deriveEmbedVerificationState({
        firstServedAt: null,
        waitingSince: start,
        now: start + EMBED_VERIFICATION_STALE_AFTER_MS - 1,
      }),
    ).toEqual({
      phase: 'fresh',
      elapsedMs: EMBED_VERIFICATION_STALE_AFTER_MS - 1,
    });
  });

  it('is stale at the threshold without marking failure', () => {
    expect(
      deriveEmbedVerificationState({
        firstServedAt: null,
        waitingSince: start,
        now: start + EMBED_VERIFICATION_STALE_AFTER_MS,
      }).phase,
    ).toBe('stale');
  });

  it('verified is terminal regardless of elapsed waiting time', () => {
    expect(
      deriveEmbedVerificationState({
        firstServedAt: '2026-01-01T12:10:00Z',
        waitingSince: start,
        now: start + 60 * 60 * 1000,
      }),
    ).toEqual({ phase: 'verified', firstServedAt: '2026-01-01T12:10:00Z' });
  });
});

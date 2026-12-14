import { describe, expect, it } from 'vitest';
import { MAX_PUBLIC_ANNOUNCEMENT_TEXT_BYTES, measureAnnouncementTextBytes } from './runtime.js';

describe('public announcement text size', () => {
  it('matches the database budget for serialized title and content text', () => {
    const title = 'é\n';
    const content = '🌱';
    expect(measureAnnouncementTextBytes(title, content)).toBe(12);
    expect(measureAnnouncementTextBytes('é', '🌱')).toBe(10);
  });

  it('exports the public text budget', () => {
    expect(MAX_PUBLIC_ANNOUNCEMENT_TEXT_BYTES).toBe(8064);
  });
});

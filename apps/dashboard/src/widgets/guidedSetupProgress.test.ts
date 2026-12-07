import { describe, expect, it } from 'vitest';
import { readGuidedSetupProgress, selectGuidedSetupPlatform } from './guidedSetupProgress.js';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

describe('guided setup progress', () => {
  it('persists the selected platform and original attempt time for resumption', () => {
    const storage = memoryStorage();
    const started = new Date('2026-01-01T12:00:00Z');
    selectGuidedSetupPlatform('w1', 'squarespace', started, storage);

    expect(readGuidedSetupProgress('w1', storage)).toEqual({
      platformId: 'squarespace',
      startedAt: started.toISOString(),
    });
  });

  it('preserves the clock when the same platform is chosen again', () => {
    const storage = memoryStorage();
    const started = new Date('2026-01-01T12:00:00Z');
    selectGuidedSetupPlatform('w1', 'squarespace', started, storage);
    const next = selectGuidedSetupPlatform(
      'w1',
      'squarespace',
      new Date('2026-01-01T12:04:00Z'),
      storage,
    );

    expect(next.startedAt).toBe(started.toISOString());
  });

  it('resets the attempt clock only when the platform changes', () => {
    const storage = memoryStorage();
    selectGuidedSetupPlatform('w1', 'squarespace', new Date('2026-01-01T12:00:00Z'), storage);
    const changedAt = new Date('2026-01-01T12:04:00Z');
    const next = selectGuidedSetupPlatform('w1', 'wordpress', changedAt, storage);

    expect(next).toEqual({ platformId: 'wordpress', startedAt: changedAt.toISOString() });
  });

  it('ignores corrupt or unknown stored progress', () => {
    const storage = memoryStorage();
    storage.setItem(
      'announceit:guided-widget-setup:v1',
      JSON.stringify({ w1: { platformId: 'not-real', startedAt: '2026-01-01T00:00:00Z' } }),
    );

    expect(readGuidedSetupProgress('w1', storage)).toBeNull();
  });
});

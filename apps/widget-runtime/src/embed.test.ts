import { describe, expect, it } from 'vitest';
import { embedScript, resolveEmbedMountState } from './embed.js';

describe('embed mount-state decisions', () => {
  it('selects the state represented by the public response', () => {
    expect(resolveEmbedMountState(null)).toBe('error');
    expect(resolveEmbedMountState({ restricted: true, message: null })).toBe('restricted');
    expect(resolveEmbedMountState({ rendered: { state: 'empty' } })).toBe('empty');
    expect(resolveEmbedMountState({ rendered: { state: 'content' } })).toBe('content');
    expect(resolveEmbedMountState({ rendered: { state: 'unexpected' } })).toBe('error');
  });

  it('ships explicit loading, error, missing-mount, and accessibility behavior', () => {
    const script = embedScript('widget-1', 'https://widgets.example.test');
    expect(script).toContain('data-announceit-state');
    expect(script).toContain('Loading announcements…');
    expect(script).toContain('Unable to load announcements.');
    expect(script).toContain('[AnnounceIt] Mount not found');
    expect(script).toContain("setAttribute('aria-busy'");
    expect(script).toContain("mount.style.minHeight='3rem'");
    expect(script).toContain('data.restricted');
  });
});

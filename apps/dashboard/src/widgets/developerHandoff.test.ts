import { describe, expect, it } from 'vitest';
import { buildDeveloperHandoffMailto } from './developerHandoff.js';
import { buildEmbedSnippet } from './embed.js';
import { getSetupPlatform } from './guidedSetupPlatforms.js';

describe('buildDeveloperHandoffMailto', () => {
  it('builds a recipient-less mailto with the widget name in the subject', () => {
    const url = buildDeveloperHandoffMailto({ widgetId: 'w1', widgetName: 'Holiday Sale' });
    expect(url.startsWith('mailto:?subject=')).toBe(true);
    expect(url).toContain(encodeURIComponent('Holiday Sale'));
  });

  it('prefills the body with the full embed snippet and install steps', () => {
    const url = buildDeveloperHandoffMailto({ widgetId: 'w1', widgetName: 'Holiday Sale' });
    const body = decodeURIComponent(url.split('body=')[1] ?? '');
    // The exact snippet the developer must paste — identical to what the
    // dashboard copy actions produce, never a divergent re-render.
    expect(body).toContain(buildEmbedSnippet('w1'));
    expect(body).toContain('data-announceit="w1"');
    expect(body).toMatch(/paste/i);
    expect(body).toMatch(/publish/i);
  });

  it('encodes special characters so the mailto stays a valid single URL', () => {
    const url = buildDeveloperHandoffMailto({ widgetId: 'w1', widgetName: 'Sale & "Specials"' });
    // No raw newline or unencoded ampersand-bearing subject survives.
    expect(url).not.toContain('\n');
    expect(url.split('body=')[0]).toContain(encodeURIComponent('Sale & "Specials"'));
  });

  it('supports guided setup’s recipient, tailored steps, setup link, note, and honest verification copy', () => {
    const url = buildDeveloperHandoffMailto({
      widgetId: 'w1',
      widgetName: 'Holiday Sale',
      recipientEmail: 'dev@example.com',
      note: 'Near the top please.',
      platform: getSetupPlatform('squarespace'),
      setupUrl: 'https://dashboard.test/widgets/w1/setup',
    });
    const body = decodeURIComponent(url.split('body=')[1] ?? '');

    expect(url.startsWith('mailto:dev%40example.com?')).toBe(true);
    expect(body).toContain('Website platform: Squarespace');
    expect(body).toContain('1. Open the page in Squarespace');
    expect(body).toContain('Paste the embed code below at this step.');
    expect(body).toContain('does not prove installation in a particular location');
    expect(body).toContain('https://dashboard.test/widgets/w1/setup');
    expect(body).toContain('Near the top please.');
  });
});

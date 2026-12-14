import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from '@announceit/types';
import worker from './index.js';
import type { Env } from './env.js';

const mode = process.env.VERIFY_CALLOUT;
const devDb = 'shxvcdyxphabegmtlsuh.supabase.co';
const apiOrigin = 'https://announceit-api-dev.adam-amott-bcb.workers.dev';
const widgetOrigin = 'https://announceit-widget-runtime-dev.adam-amott-bcb.workers.dev';
const db = process.env.SUPABASE_URL ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const anonKey = process.env.SUPABASE_ANON_KEY ?? '';
const env = {
  SUPABASE_URL: db,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  SUPABASE_ANON_KEY: anonKey,
  STRIPE_SECRET_KEY: '',
  ALLOWED_ORIGINS: '',
  ALLOW_DEV_AUTH: 'false',
} satisfies Env;

async function json<T>(response: Response): Promise<T> {
  if (!response.ok)
    throw new Error(`Fixture request failed (${response.status}): ${await response.text()}`);
  return (await response.json()) as T;
}

function dbRequest(path: string, method: string, body?: unknown, token?: string) {
  return fetch(`${db}${path}`, {
    method,
    headers: {
      apikey: token ? anonKey : serviceKey,
      Authorization: `Bearer ${token ?? serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

describe.skipIf(mode !== 'local' && mode !== 'deployed')('Callout publishing', () => {
  it('shares quota and updates only Callout content for accepted editors', async () => {
    const host = new URL(db).hostname;
    if (host !== devDb && (mode === 'deployed' || host !== '127.0.0.1')) {
      throw new Error('Callout verification requires local or hosted dev Supabase.');
    }

    const users: string[] = [];
    async function user() {
      const email = `callout-${crypto.randomUUID()}@example.test`;
      const password = `Test-${crypto.randomUUID()}!`;
      const { id } = await json<{ id: string }>(
        await dbRequest('/auth/v1/admin/users', 'POST', {
          email,
          password,
          email_confirm: true,
        }),
      );
      users.push(id);
      const { access_token: token } = await json<{ access_token: string }>(
        await dbRequest('/auth/v1/token?grant_type=password', 'POST', { email, password }, anonKey),
      );
      return { id, token };
    }

    try {
      const owner = await user();
      const collaborator = await user();
      const create = (type: string) =>
        dbRequest(
          '/rest/v1/widgets',
          'POST',
          {
            owner_id: owner.id,
            name: type,
            type,
            config: {
              themeId: 'midnight',
              tokens: {},
              maxItems: 15,
              allowedDomains: ['approved.example'],
            },
          },
          owner.token,
        );
      const [widget] = await json<Array<{ id: string }>>(await create('callout'));
      if (!widget) throw new Error('Expected a created Callout fixture.');
      const atCap = await create('announcement');
      expect(atCap.ok).toBe(false);
      expect(await atCap.text()).toContain('tier_limit_exceeded');
      await json(
        await dbRequest(`/rest/v1/subscriptions?user_id=eq.${owner.id}`, 'PATCH', {
          tier: 'standard',
          status: 'active',
        }),
      );
      const [feed] = await json<Array<{ id: string }>>(await create('announcement'));
      if (!feed) throw new Error('Expected a created Announcement fixture.');
      const path = `/widgets/${widget.id}/callout`;
      const content = {
        heading: 'First message',
        body: 'Callout body',
        linkLabel: '',
        linkUrl: '',
      };
      const save = (token: string, body = content, endpoint = path) => {
        const request = new Request(`${apiOrigin}${endpoint}`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
        });
        return mode === 'deployed' ? fetch(request) : worker.fetch(request, env);
      };

      expect((await save(owner.token, content, `/widgets/${feed.id}/callout`)).status).toBe(404);
      expect(
        (
          await save(owner.token, {
            ...content,
            linkLabel: 'Invalid',
            linkUrl: 'javascript:void(0)',
          })
        ).status,
      ).toBe(400);
      expect((await save(owner.token)).ok).toBe(true);

      const members = '/rest/v1/widget_collaborators';
      const member = `widget_id=eq.${widget.id}&user_id=eq.${collaborator.id}`;
      await json(
        await dbRequest(members, 'POST', {
          widget_id: widget.id,
          user_id: collaborator.id,
          role: 'announcement_manager',
          accepted: false,
        }),
      );
      expect((await save(collaborator.token)).status).toBe(404);
      await json(
        await dbRequest(`${members}?${member}`, 'PATCH', { role: 'viewer', accepted: true }),
      );
      expect((await save(collaborator.token)).status).toBe(404);
      await json(
        await dbRequest(`${members}?${member}`, 'PATCH', { role: 'announcement_manager' }),
      );

      const updated = { ...content, heading: 'Updated by a content editor' };
      const result = await json<{ config: WidgetConfig }>(await save(collaborator.token, updated));
      expect(result.config).toMatchObject({
        themeId: 'midnight',
        allowedDomains: ['approved.example'],
        callout: updated,
      });
      const configWrite = await dbRequest(
        `/rest/v1/widgets?id=eq.${widget.id}`,
        'PATCH',
        { config: {} },
        collaborator.token,
      );
      if (configWrite.ok) expect(await configWrite.json()).toEqual([]);
      else expect(configWrite.status).toBe(403);
      expect(
        (
          await dbRequest(
            '/rest/v1/announcements',
            'POST',
            {
              widget_id: widget.id,
              title: 'Wrong type',
              content: 'Wrong type',
            },
            owner.token,
          )
        ).ok,
      ).toBe(false);

      if (mode === 'deployed') {
        const serve = (domain: string) =>
          fetch(`${widgetOrigin}/widget/${widget.id}`, {
            headers: { Origin: `https://${domain}` },
          });
        expect(await json(await serve('wrong.example'))).toMatchObject({
          state: 'unapproved-site',
        });
        expect(await json(await serve('approved.example'))).toMatchObject({
          announcements: [],
          rendered: { markup: expect.stringContaining(updated.heading) },
        });
        const latest = 'New content revision';
        expect((await save(collaborator.token, { ...updated, heading: latest })).ok).toBe(true);
        expect(await json(await serve('approved.example'))).toMatchObject({
          rendered: { markup: expect.stringContaining(latest) },
        });
      }
    } finally {
      for (const id of users.reverse()) {
        const response = await dbRequest(`/auth/v1/admin/users/${id}`, 'DELETE');
        expect(response.ok, `Callout fixture cleanup returned HTTP ${response.status}`).toBe(true);
      }
    }
  });
});

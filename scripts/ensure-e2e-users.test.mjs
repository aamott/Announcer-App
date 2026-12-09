import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ensureE2eUsers, ensureE2eWidgetFixture } from './ensure-e2e-users.mjs';

const localEnv = {
  SUPABASE_URL: 'http://127.0.0.1:54321',
  VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'fake-service-key',
  VITE_SUPABASE_ANON_KEY: 'fake-public-key',
};
const owner = { email: 'e2e-owner@example.test', email_confirmed_at: '2026-01-01T00:00:00Z' };
const json = (body, status = 200) => ({ status, ok: status < 400, json: async () => body });

test('refuses production even with its ref explicitly approved', async () => {
  const ref = 'crwwooqrhfpolyzrblfz';
  const url = `https://${ref}.supabase.co`;
  await assert.rejects(
    ensureE2eUsers(
      { ...localEnv, SUPABASE_URL: url, VITE_SUPABASE_URL: url, E2E_DEV_SUPABASE_REF: ref },
      () => assert.fail('must reject before making any requests'),
    ),
    /production Supabase project/,
  );
});

test('rejects mismatched targets and non-test addresses before making requests', async () => {
  const noRequests = () => assert.fail('must reject before making any requests');
  await assert.rejects(
    ensureE2eUsers({ ...localEnv, VITE_SUPABASE_URL: 'http://127.0.0.1:9999' }, noRequests),
    /same dev project/,
  );
  await assert.rejects(
    ensureE2eUsers({ ...localEnv, E2E_OWNER_EMAIL: 'owner@example.com' }, noRequests),
    /dedicated e2e-/,
  );
});

test('requires an explicit matching approval for a hosted dev project', async () => {
  const url = 'https://abcdefghijklmnopqrst.supabase.co';
  await assert.rejects(
    ensureE2eUsers({ ...localEnv, SUPABASE_URL: url, VITE_SUPABASE_URL: url }, () =>
      assert.fail('must reject before making any requests'),
    ),
    /independently verified hosted dev project/,
  );
});

test('creates a missing confirmed owner once and leaves it unchanged on reruns', async () => {
  let created = false;
  const methods = [];
  const mockFetch = async (url, init) => {
    methods.push(init.method ?? 'GET');
    assert.equal(init.redirect, 'error');
    if (init.method === 'POST') {
      assert.equal(url, `${localEnv.SUPABASE_URL}/auth/v1/admin/users`);
      const body = JSON.parse(init.body);
      assert.equal(body.email, owner.email);
      assert.equal(body.password, 'dev-only-test-override');
      assert.equal(body.email_confirm, true);
      created = true;
      return json(owner);
    }
    return json({ users: created ? [owner] : [] });
  };
  const config = { ...localEnv, E2E_OWNER_PASSWORD: 'dev-only-test-override' };
  assert.equal((await ensureE2eUsers(config, mockFetch)).status, 'created');
  assert.equal((await ensureE2eUsers(config, mockFetch)).status, 'kept existing');
  assert.deepEqual(methods, ['GET', 'POST', 'GET']);
});

test('handles a concurrent create by rereading the confirmed account', async () => {
  let requests = 0;
  const result = await ensureE2eUsers(localEnv, async (url, init) => {
    requests += 1;
    if (init.method === 'POST') return json({ error_code: 'email_exists' }, 422);
    return json({ users: requests === 1 ? [] : [owner] });
  });
  assert.equal(result.status, 'kept existing');
  assert.equal(requests, 3);
});

test('finds existing accounts after the first page without attempting a write', async () => {
  const result = await ensureE2eUsers(localEnv, async (url, init) => {
    assert.equal(init.method, undefined);
    return json({
      users: new URL(url).searchParams.get('page') === '1' ? Array(100).fill({}) : [owner],
    });
  });
  assert.equal(result.status, 'kept existing');
});

test('reports an unconfirmed existing account without attempting to modify it', async () => {
  await assert.rejects(
    ensureE2eUsers(localEnv, async (url, init) => {
      assert.equal(init.method, undefined);
      return json({ users: [{ email: owner.email }] });
    }),
    /not confirmed/,
  );
});

test('creates and seeds a missing owner widget fixture', async () => {
  const fixtureId = '10000000-0000-0000-0000-000000000001';
  const writes = [];
  const result = await ensureE2eWidgetFixture(
    localEnv,
    { ...owner, id: 'owner-id' },
    async (url, init = {}) => {
      writes.push({ url, init });
      if (url.includes('/rest/v1/widgets?') && !init.method) return json([]);
      if (url.endsWith('/rest/v1/widgets') && init.method === 'POST') {
        const body = JSON.parse(init.body);
        return json([{ ...body, owner_id: body.owner_id }]);
      }
      if (url.includes('/rest/v1/announcements?') && !init.method) return json([]);
      if (url.endsWith('/rest/v1/announcements') && init.method === 'POST') return json(null);
      assert.fail(`unexpected request: ${init.method ?? 'GET'} ${url}`);
    },
  );

  assert.equal(result.status, 'created');
  const widgetWrite = writes.find(
    ({ url, init }) => url.endsWith('/rest/v1/widgets') && init.method === 'POST',
  );
  const widgetBody = JSON.parse(widgetWrite.init.body);
  assert.equal(widgetBody.id, fixtureId);
  assert.equal(widgetBody.owner_id, 'owner-id');
  assert.equal(widgetBody.type, 'announcement');
  assert.equal(widgetBody.first_served_at, '2026-01-01T00:00:00.000Z');

  const contentWrite = writes.find(
    ({ url, init }) => url.endsWith('/rest/v1/announcements') && init.method === 'POST',
  );
  assert.equal(JSON.parse(contentWrite.init.body).length, 4);
});

test('refuses to reassign a fixture widget owned by another account', async () => {
  await assert.rejects(
    ensureE2eWidgetFixture(localEnv, { ...owner, id: 'owner-id' }, async (url) => {
      if (url.includes('/rest/v1/widgets?')) {
        return json([
          {
            id: '10000000-0000-0000-0000-000000000001',
            owner_id: 'someone-else',
            type: 'announcement',
          },
        ]);
      }
      assert.fail(`unexpected request: ${url}`);
    }),
    /never reassigns widgets/,
  );
});

test('repairs the dedicated fixture back to the previously served seed state', async () => {
  const patches = [];
  const result = await ensureE2eWidgetFixture(
    localEnv,
    { ...owner, id: 'owner-id' },
    async (url, init = {}) => {
      if (url.includes('/rest/v1/widgets?') && !init.method) {
        return json([
          {
            id: '10000000-0000-0000-0000-000000000001',
            owner_id: 'owner-id',
            type: 'announcement',
            status: 'active',
            deleted_at: null,
            first_served_at: null,
          },
        ]);
      }
      if (url.includes('/rest/v1/widgets?') && init.method === 'PATCH') {
        patches.push(JSON.parse(init.body));
        return json([{ ...patches[0], id: '10000000-0000-0000-0000-000000000001' }]);
      }
      if (url.includes('/rest/v1/announcements?')) return json([{ id: 'existing-content' }]);
      assert.fail(`unexpected request: ${init.method ?? 'GET'} ${url}`);
    },
  );

  assert.equal(result.status, 'repaired');
  assert.deepEqual(patches, [{ first_served_at: '2026-01-01T00:00:00.000Z' }]);
});

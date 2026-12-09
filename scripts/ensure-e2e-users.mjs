import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';

export const E2E_ENV_PATH = fileURLToPath(new URL('../.env.e2e', import.meta.url));

// This ref is embedded in both deployed production Pages apps. An env override
// must never turn it into an approved test target.
const PRODUCTION_REF = 'crwwooqrhfpolyzrblfz';
const PAGE_SIZE = 100;
const DEFAULT_WIDGET_ID = '10000000-0000-0000-0000-000000000001';
const FIXTURE_WIDGET_NAME = 'Main Website Announcements';
// A fixed historical timestamp makes clear that this is seed state representing
// an already-installed widget, not evidence captured from the current run.
const FIXTURE_FIRST_SERVED_AT = '2026-01-01T00:00:00.000Z';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readE2eEnv() {
  try {
    return parseEnv(readFileSync(E2E_ENV_PATH, 'utf8'));
  } catch (error) {
    // Allow Playwright --list without live credentials, but surface other I/O errors.
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  }
}

/** Validates both targets before a key is sent or a browser server is started. */
export function requireDevProject(env) {
  const workerUrl = env.SUPABASE_URL?.replace(/\/$/, '');
  const dashboardUrl = env.VITE_SUPABASE_URL?.replace(/\/$/, '');
  if (!workerUrl || workerUrl !== dashboardUrl) {
    throw new Error('Set SUPABASE_URL and VITE_SUPABASE_URL to the same dev project in .env.e2e.');
  }

  const hosted = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(workerUrl);
  const ref = hosted?.[1];
  if (ref === PRODUCTION_REF) {
    throw new Error(
      `Refusing to run E2E against the production Supabase project (${PRODUCTION_REF}).`,
    );
  }
  const isLocal = /^http:\/\/(?:127\.0\.0\.1|localhost):[0-9]+$/.test(workerUrl);
  if (!isLocal && (!ref || ref !== env.E2E_DEV_SUPABASE_REF)) {
    throw new Error(
      'Use a local Supabase URL or set E2E_DEV_SUPABASE_REF to an independently verified hosted dev project ref in .env.e2e.',
    );
  }

  const { SUPABASE_SERVICE_ROLE_KEY: serviceKey, VITE_SUPABASE_ANON_KEY: publicKey } = env;
  if (!serviceKey || !publicKey) {
    throw new Error(
      'Set the dev SUPABASE_SERVICE_ROLE_KEY and VITE_SUPABASE_ANON_KEY in .env.e2e.',
    );
  }
  return { url: workerUrl, serviceKey, publicKey };
}

function readOwner(env) {
  const email = (env.E2E_OWNER_EMAIL || 'e2e-owner@example.test').trim().toLowerCase();
  const password = env.E2E_OWNER_PASSWORD || 'TestPassword123!';
  if (!/^e2e-[a-z0-9][a-z0-9._+-]*@(?:example\.test|test\.announceit\.com)$/.test(email)) {
    throw new Error(
      'E2E_OWNER_EMAIL must be a dedicated e2e-* address at example.test or test.announceit.com.',
    );
  }
  return { email, password };
}

async function findUser(request, email) {
  for (let page = 1; ; page += 1) {
    const response = await request(`?page=${page}&per_page=${PAGE_SIZE}`);
    if (!response.ok) throw new Error(`Supabase Auth admin list failed (HTTP ${response.status}).`);
    const { users } = await response.json();
    if (!Array.isArray(users)) throw new Error('Unexpected Supabase Auth admin list response.');

    const user = users.find((candidate) => candidate.email?.toLowerCase() === email);
    if (user || users.length < PAGE_SIZE) return user;
  }
}

function assertConfirmed(user, email) {
  if (!user?.email_confirmed_at) {
    throw new Error(
      `E2E account ${email} is not confirmed. Confirm it in dev Supabase Auth or choose a fresh E2E_OWNER_EMAIL. Existing accounts are never modified by this script.`,
    );
  }
}

async function restRequest(url, serviceKey, path, init, fetchImpl, label) {
  const response = await fetchImpl(`${url}/rest/v1/${path}`, {
    ...init,
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(15_000),
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(`${label} failed (Supabase PostgREST HTTP ${response.status}).`);
  }
  if (response.status === 204) return null;
  if (typeof response.text === 'function') {
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }
  // Minimal fetch doubles in the offline script tests expose only json().
  return response.json();
}

function fixtureAnnouncements(widgetId) {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const iso = (offset) => new Date(now + offset).toISOString();
  return [
    {
      widget_id: widgetId,
      title: 'Winter Sale',
      content: 'Warm up with 15% off all week.',
      published: true,
      starts_at: iso(-day),
      ends_at: iso(5 * day),
      sort_order: 2,
    },
    {
      widget_id: widgetId,
      title: 'Product Launch',
      content: 'Our biggest release yet goes live soon.',
      published: true,
      starts_at: iso(7 * day),
      ends_at: null,
      sort_order: 3,
    },
    {
      widget_id: widgetId,
      title: 'Expired Promo',
      content: 'This promotion has ended.',
      published: true,
      starts_at: iso(-30 * day),
      ends_at: iso(-day),
      sort_order: 4,
    },
    {
      widget_id: widgetId,
      title: 'Quiet Draft',
      content: 'Work in progress — not published yet.',
      published: false,
      starts_at: null,
      ends_at: null,
      sort_order: 5,
    },
  ];
}

/**
 * Ensures the owner has the dedicated announcement-widget fixture the browser
 * suite uses for widget-detail, sharing, designer, and runtime coverage.
 *
 * Safety contract: the fixture id is test-only. If it already belongs to a
 * different account this fails loudly rather than reassigning someone's widget.
 * Owner-owned fixture rows may be repaired back to the documented seed state
 * (active, not deleted, previously served) so repeated local runs start from
 * the same management surface. Existing fixture content is never rewritten.
 */
export async function ensureE2eWidgetFixture(env, ownerAccount, fetchImpl = fetch) {
  const { url, serviceKey } = requireDevProject(env);
  if (!ownerAccount?.id) {
    throw new Error('E2E owner account id is missing; cannot provision the widget fixture.');
  }
  const widgetId = (env.E2E_WIDGET_ID || DEFAULT_WIDGET_ID).trim();
  if (!UUID_PATTERN.test(widgetId)) {
    throw new Error('E2E_WIDGET_ID must be a UUID for the dev fixture widget.');
  }
  const request = (path, init = {}) =>
    restRequest(url, serviceKey, path, init, fetchImpl, `E2E fixture ${path.split('?')[0]}`);

  const widgetRows = await request(
    `widgets?id=eq.${encodeURIComponent(widgetId)}` +
      '&select=id,owner_id,type,name,status,deleted_at,first_served_at&limit=1',
  );
  let widget = widgetRows[0];
  let created = false;
  let repaired = false;

  if (!widget) {
    const inserted = await request('widgets', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        id: widgetId,
        owner_id: ownerAccount.id,
        type: 'announcement',
        name: FIXTURE_WIDGET_NAME,
        status: 'active',
        deleted_at: null,
        first_served_at: FIXTURE_FIRST_SERVED_AT,
      }),
    });
    widget = inserted[0];
    created = true;
  } else {
    if (widget.owner_id !== ownerAccount.id) {
      throw new Error(
        `E2E fixture widget ${widgetId} belongs to a different account. Choose a fresh E2E_WIDGET_ID; provisioning never reassigns widgets.`,
      );
    }
    if (widget.type !== 'announcement') {
      throw new Error(`E2E fixture widget ${widgetId} is not an announcement widget.`);
    }

    const repair = {};
    if (widget.status !== 'active') repair.status = 'active';
    if (widget.deleted_at) repair.deleted_at = null;
    if (!widget.first_served_at) repair.first_served_at = FIXTURE_FIRST_SERVED_AT;
    if (Object.keys(repair).length > 0) {
      const updated = await request(`widgets?id=eq.${encodeURIComponent(widgetId)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(repair),
      });
      widget = updated[0] ?? widget;
      repaired = true;
    }
  }

  const contentRows = await request(
    `announcements?widget_id=eq.${encodeURIComponent(widgetId)}&select=id&limit=1`,
  );
  if (contentRows.length === 0) {
    await request('announcements', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(fixtureAnnouncements(widgetId)),
    });
  }

  return {
    id: widget.id ?? widgetId,
    status: created ? 'created' : repaired ? 'repaired' : 'kept existing',
  };
}

/**
 * Ensures the only persistent Auth account the browser suite needs exists.
 * The signup and collaborator specs create their own unique accounts; the
 * unknown-collaborator case must stay unprovisioned.
 */
export async function ensureE2eUsers(env, fetchImpl = fetch) {
  const { url, serviceKey } = requireDevProject(env);
  const owner = readOwner(env);
  const request = (query = '', init = {}) =>
    fetchImpl(`${url}/auth/v1/admin/users${query}`, {
      ...init,
      redirect: 'error',
      signal: globalThis.AbortSignal.timeout(15_000),
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
    });

  const existing = await findUser(request, owner.email);
  if (existing) {
    assertConfirmed(existing, owner.email);
    return { owner: { ...owner, id: existing.id }, status: 'kept existing' };
  }

  const response = await request('', {
    method: 'POST',
    body: JSON.stringify({
      ...owner,
      email_confirm: true,
      user_metadata: { display_name: 'E2E Owner' },
    }),
  });
  const data = await response.json();
  if (response.ok) {
    assertConfirmed(data, owner.email);
    return { owner: { ...owner, id: data.id }, status: 'created' };
  }
  // Another runner may have created the same account after our read.
  if (['email_exists', 'user_already_exists'].includes(data?.error_code)) {
    const concurrent = await findUser(request, owner.email);
    assertConfirmed(concurrent, owner.email);
    return { owner: { ...owner, id: concurrent.id }, status: 'kept existing' };
  }
  throw new Error(
    `Could not create E2E account ${owner.email} (Supabase Auth HTTP ${response.status}).`,
  );
}

/** Both the standalone CLI and Playwright use this exact workflow. */
export default async function provision() {
  const env = readE2eEnv();
  if (!env) {
    throw new Error(
      'Missing .env.e2e. See plans/features/testing.md for the dev-only Playwright setup.',
    );
  }
  const effectiveEnv = {
    ...env,
    E2E_OWNER_EMAIL: process.env.E2E_OWNER_EMAIL ?? env.E2E_OWNER_EMAIL,
    E2E_OWNER_PASSWORD: process.env.E2E_OWNER_PASSWORD ?? env.E2E_OWNER_PASSWORD,
  };
  const { owner, status } = await ensureE2eUsers(effectiveEnv);
  const widget = await ensureE2eWidgetFixture(effectiveEnv, owner);
  // Pass the resolved credentials and fixture id to Playwright workers,
  // including CLI defaults.
  process.env.E2E_OWNER_EMAIL = owner.email;
  process.env.E2E_OWNER_PASSWORD = owner.password;
  process.env.E2E_WIDGET_ID = widget.id;
  // Strip control characters before logging env-derived values: even though the
  // email is regex-constrained and the hostname cannot contain newlines, log
  // output must never be injectable regardless of input provenance.
  const logSafe = (value) =>
    [...String(value)]
      .map((char) => (char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? '?' : char))
      .join('');
  console.log(
    `ensure-e2e-users: ${logSafe(status)} ${logSafe(owner.email)} in ${logSafe(new URL(env.SUPABASE_URL).hostname)}; ` +
      `${logSafe(widget.status)} widget fixture ${logSafe(widget.id)}`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await provision();
}

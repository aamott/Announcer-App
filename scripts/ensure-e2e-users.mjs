import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';

export const E2E_ENV_PATH = fileURLToPath(new URL('../.env.e2e', import.meta.url));

// This ref is embedded in both deployed production Pages apps. An env override
// must never turn it into an approved test target.
const PRODUCTION_REF = 'crwwooqrhfpolyzrblfz';
const PAGE_SIZE = 100;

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
    return { owner, status: 'kept existing' };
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
    return { owner, status: 'created' };
  }
  // Another runner may have created the same account after our read.
  if (['email_exists', 'user_already_exists'].includes(data?.error_code)) {
    const concurrent = await findUser(request, owner.email);
    assertConfirmed(concurrent, owner.email);
    return { owner, status: 'kept existing' };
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
  const { owner, status } = await ensureE2eUsers({
    ...env,
    E2E_OWNER_EMAIL: process.env.E2E_OWNER_EMAIL ?? env.E2E_OWNER_EMAIL,
    E2E_OWNER_PASSWORD: process.env.E2E_OWNER_PASSWORD ?? env.E2E_OWNER_PASSWORD,
  });
  // Pass the resolved credentials to Playwright workers, including CLI defaults.
  process.env.E2E_OWNER_EMAIL = owner.email;
  process.env.E2E_OWNER_PASSWORD = owner.password;
  console.log(
    `ensure-e2e-users: ${status} ${owner.email} in ${new URL(env.SUPABASE_URL).hostname}`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await provision();
}

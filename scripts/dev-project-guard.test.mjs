import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PRODUCTION_SUPABASE_REF,
  requireDevSupabaseUrl,
  requireMatchingDevDatabaseUrl,
} from './dev-project-guard.mjs';

test('accepts local Supabase URLs without a hosted approval ref', () => {
  assert.equal(requireDevSupabaseUrl('http://127.0.0.1:54321'), 'http://127.0.0.1:54321');
  assert.equal(requireDevSupabaseUrl('http://localhost:54321/'), 'http://localhost:54321');
});

test('rejects production even when its ref is explicitly approved', () => {
  const url = `https://${PRODUCTION_SUPABASE_REF}.supabase.co`;
  assert.throws(
    () => requireDevSupabaseUrl(url, PRODUCTION_SUPABASE_REF),
    /production Supabase project/,
  );
});

test('requires an explicit matching ref for hosted dev projects', () => {
  const url = 'https://abcdefghijklmnopqrst.supabase.co';
  assert.throws(() => requireDevSupabaseUrl(url), /independently verified hosted dev project/);
  assert.throws(
    () => requireDevSupabaseUrl(url, 'abcdefghijklmnopqrsx'),
    /independently verified hosted dev project/,
  );
  assert.equal(requireDevSupabaseUrl(url, 'abcdefghijklmnopqrst'), url);
});

test('accepts database URLs that target the same local or hosted project', () => {
  assert.equal(
    requireMatchingDevDatabaseUrl(
      'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
      'http://localhost:54321',
    ),
    undefined,
  );
  assert.equal(
    requireMatchingDevDatabaseUrl(
      'postgresql://postgres:secret@db.abcdefghijklmnopqrst.supabase.co:5432/postgres',
      'https://abcdefghijklmnopqrst.supabase.co',
    ),
    undefined,
  );
  assert.equal(
    requireMatchingDevDatabaseUrl(
      'postgresql://postgres.abcdefghijklmnopqrst:secret@aws-0-test.pooler.supabase.com:6543/postgres',
      'https://abcdefghijklmnopqrst.supabase.co',
    ),
    undefined,
  );
});

test('rejects split local/hosted or mismatched database targets', () => {
  assert.throws(
    () =>
      requireMatchingDevDatabaseUrl(
        'postgresql://postgres:secret@db.abcdefghijklmnopqrsx.supabase.co/postgres',
        'https://abcdefghijklmnopqrst.supabase.co',
      ),
    /same Supabase project/,
  );
  assert.throws(
    () =>
      requireMatchingDevDatabaseUrl(
        'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
        'https://abcdefghijklmnopqrst.supabase.co',
      ),
    /both be local or both be hosted/,
  );
  assert.throws(
    () =>
      requireMatchingDevDatabaseUrl(
        `postgresql://postgres.${PRODUCTION_SUPABASE_REF}:secret@aws-0-prod.pooler.supabase.com/postgres`,
        `https://${PRODUCTION_SUPABASE_REF}.supabase.co`,
      ),
    /production Supabase project/,
  );
});

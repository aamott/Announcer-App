import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLoopbackPostgresUrl, postgresSslOption } from './postgres-ssl.mjs';

test('detects loopback PostgreSQL hosts', () => {
  for (const url of [
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
    'postgres://postgres:postgres@localhost:54322/postgres',
    'postgresql://postgres:postgres@[::1]:54322/postgres',
  ]) {
    assert.equal(isLoopbackPostgresUrl(url), true);
    assert.equal(postgresSslOption(url), false);
  }
});

test('uses verified TLS for non-loopback PostgreSQL hosts', () => {
  const url =
    'postgresql://postgres.abcdefghijklmnopqrst:secret@aws-0-test.pooler.supabase.com:6543/postgres';
  assert.equal(isLoopbackPostgresUrl(url), false);
  const ssl = postgresSslOption(url);
  assert.equal(typeof ssl, 'object');
  assert.match(ssl.ca, /BEGIN CERTIFICATE/);
  assert.notEqual(ssl.rejectUnauthorized, false);
});

test('uses verified default TLS for non-Supabase non-loopback hosts', () => {
  const url = 'postgresql://postgres:secret@db.example.com:5432/postgres';
  assert.equal(postgresSslOption(url), true);
});

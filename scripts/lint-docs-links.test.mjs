import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';

const run = promisify(execFile);

async function fixtureRepo(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'announceit-docs-links-'));
  t.after(() => rm(cwd, { recursive: true }));
  const scriptsDir = join(cwd, 'scripts');
  await mkdir(scriptsDir);
  await copyFile(
    new URL('./lint-docs-links.mjs', import.meta.url),
    join(scriptsDir, 'lint-docs-links.mjs'),
  );
  await writeFile(join(cwd, 'README.md'), '# Fixture\n');
  return cwd;
}

test('ignores entries that disappear during traversal', async (t) => {
  const cwd = await fixtureRepo(t);
  try {
    await symlink('missing-target', join(cwd, 'vanished.md'));
  } catch (error) {
    if (['EACCES', 'ENOSYS', 'EPERM'].includes(error?.code)) {
      t.skip('symlinks are unavailable on this platform');
      return;
    }
    throw error;
  }

  const { stdout, stderr } = await run(process.execPath, ['scripts/lint-docs-links.mjs'], { cwd });
  assert.match(stdout, /docs-links: 1 markdown files checked/);
  assert.equal(stderr, '');
});

test('still reports broken markdown references', async (t) => {
  const cwd = await fixtureRepo(t);
  await writeFile(join(cwd, 'README.md'), '[missing](missing.md)\n');

  await assert.rejects(run(process.execPath, ['scripts/lint-docs-links.mjs'], { cwd }), (error) => {
    assert.equal(error.code, 1);
    assert.match(error.stderr, /broken markdown link/);
    return true;
  });
});

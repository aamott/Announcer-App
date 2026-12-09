import assert from 'node:assert/strict';
import { exec } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';

const run = promisify(exec);
const checkpoint = 'verify: format · eslint · docs · contrast · typecheck · vitest · scripts\n';

// Marker files make the parallelism checks independent of process startup order.
const fixtureTool = `
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const name = process.argv[2];
const broken = process.env.VERIFY_FIXTURE === 'broken';

async function waitFor(...markers) {
  const deadline = Date.now() + 5000;
  while (!markers.every((marker) => existsSync(marker))) {
    assert(Date.now() < deadline, 'timed out waiting for ' + markers.join(', '));
    await setTimeout(10);
  }
}

writeFileSync(name + '-started', '');
if (name === 'docs') {
  await waitFor(
    'format-started',
    'eslint-started',
    'contrast-started',
    'typecheck-started',
    'tests-started',
    'scripts-started',
  );
}
if (['format', 'eslint', 'typecheck'].includes(name)) await waitFor('tests-started');

console.log('routine progress from ' + name);
if (name === 'scripts') console.log('pass: accepts the deprecated option with a warning');
if (broken && name === 'format') {
  process.stdout.write('format ');
  console.error('format detail on stderr');
  await setTimeout(20);
  console.log('failed on stdout');
  process.exitCode = 4;
}
if (broken && name === 'eslint') {
  console.error('eslint detail');
  process.exitCode = 3;
}
if (name === 'docs') {
  if (process.env.VERIFY_FIXTURE === 'noisy') console.error('Warning: docs diagnostic');
  if (broken) {
    console.error('docs detail');
    process.exitCode = 5;
  }
}
if (broken && name === 'tests') {
  console.error('test detail');
  process.exitCode = 2;
}
`;

async function runVerify(t, mode) {
  const cwd = await mkdtemp(join(tmpdir(), 'announceit-verify-'));
  t.after(() => rm(cwd, { recursive: true }));
  const scriptsDir = join(cwd, 'scripts');
  await mkdir(scriptsDir);
  await Promise.all([
    copyFile(new URL('./verify.mjs', import.meta.url), join(scriptsDir, 'verify.mjs')),
    writeFile(join(cwd, 'tool.mjs'), fixtureTool),
    writeFile(
      join(cwd, 'package.json'),
      JSON.stringify({
        scripts: {
          verify: 'node scripts/verify.mjs',
          'format:check': 'node tool.mjs format',
          'lint:code': 'node tool.mjs eslint',
          'lint:docs': 'node tool.mjs docs',
          'check:contrast': 'node tool.mjs contrast',
          typecheck: 'node tool.mjs typecheck',
          'test:run': 'node tool.mjs tests',
          'test:scripts': 'node tool.mjs scripts',
        },
      }),
    ),
  ]);
  return run('npm run --silent verify', {
    cwd,
    env: { ...process.env, VERIFY_FIXTURE: mode },
    timeout: 15000,
  });
}

test('prints only the checkpoint and starts independent checks together', async (t) => {
  const { stdout, stderr } = await runVerify(t, 'clean');
  assert.equal(stdout, checkpoint);
  assert.equal(stderr, '');
});

test('runs independent checks to completion and reports diagnostics in checkpoint order', async (t) => {
  await assert.rejects(runVerify(t, 'broken'), (error) => {
    assert.equal(error.code, 1);
    assert.equal(error.stdout, checkpoint);
    const sections = error.stderr.trim().split('\n\nverify: ');
    assert.equal(sections.length, 4);
    assert.match(sections[0], /^verify: format failed \(exit 4\)/);
    assert.match(sections[0], /format failed on stdout\r?\nformat detail on stderr/);
    assert.match(sections[1], /^eslint failed \(exit 3\)[\s\S]*eslint detail/);
    assert.match(sections[2], /^docs failed \(exit 5\)[\s\S]*docs detail/);
    assert.match(sections[3], /^vitest failed \(exit 2\)[\s\S]*test detail/);
    assert.match(sections[3], /verify failed: 4\/7 checks failed; 0\/7 checks emitted warnings/);
    assert.doesNotMatch(error.stderr, /routine progress from (contrast|typecheck|scripts)/);
    return true;
  });
});

test('exits nonzero for a warning even when every tool succeeds', async (t) => {
  await assert.rejects(runVerify(t, 'noisy'), (error) => {
    assert.equal(error.code, 1);
    assert.equal(error.stdout, checkpoint);
    assert.match(error.stderr, /verify: docs warnings\r?\nWarning: docs diagnostic/);
    assert.match(error.stderr, /verify failed: 0\/7 checks failed; 1\/7 checks emitted warnings/);
    return true;
  });
});

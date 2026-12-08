#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const checks = [
  { name: 'format', args: ['run', 'format:check'] },
  { name: 'lint', args: ['run', 'lint'] },
  { name: 'contrast', args: ['run', 'check:contrast'] },
  { name: 'typecheck', args: ['run', 'typecheck'] },
  {
    name: 'tests',
    args: ['run', 'test:run', '--', '--reporter=dot'],
    env: {
      VITE_SUPABASE_URL: 'https://placeholder.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'ci-placeholder-anon-key',
    },
  },
];

function runCheck(check) {
  return new Promise((resolveResult) => {
    const child = spawn(npm, check.args, {
      cwd: ROOT,
      env: {
        ...process.env,
        ...check.env,
        FORCE_COLOR: '0',
        NO_COLOR: '1',
        npm_config_loglevel: 'warn',
      },
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const output = [];

    child.stdout.on('data', (chunk) => output.push(chunk.toString()));
    child.stderr.on('data', (chunk) => output.push(chunk.toString()));
    child.on('error', (error) =>
      resolveResult({ ...check, code: null, output: output.join(''), error }),
    );
    child.on('close', (code, signal) =>
      resolveResult({ ...check, code, signal, output: output.join('') }),
    );
  });
}

function warningsOnly(output) {
  const lines = output.split(/\r?\n/);
  const included = new Set();
  const warning = /\bwarn(?:ing)?\b|\bdeprecat(?:ed|ion)\b|\bexperimental\b/i;

  for (let index = 0; index < lines.length; index += 1) {
    if (!warning.test(lines[index])) continue;
    included.add(index);

    let previous = index - 1;
    while (previous >= 0 && !lines[previous].trim()) previous -= 1;
    if (previous >= 0 && !lines[previous].trimStart().startsWith('>')) {
      included.add(previous);
    }
  }

  return [...included]
    .sort((left, right) => left - right)
    .map((index) => lines[index])
    .join('\n')
    .trim();
}

console.log(`verify: ${checks.map(({ name }) => name).join(' · ')}`);

const results = (await Promise.all(checks.map(runCheck))).map((result) => ({
  ...result,
  warnings: warningsOnly(result.output),
}));
const failures = results.filter((result) => result.code !== 0);
const warningResults = results.filter((result) => result.code === 0 && result.warnings);

for (const result of results) {
  if (result.code !== 0) {
    const status = result.error
      ? `could not start: ${result.error.message}`
      : `failed${result.signal ? ` (${result.signal})` : ` (exit ${result.code})`}`;
    console.error(`\nverify: ${result.name} ${status}`);
    const output = result.output.trim();
    if (output) console.error(output);
    continue;
  }

  if (result.warnings) console.error(`\nverify: ${result.name} warnings\n${result.warnings}`);
}

if (failures.length > 0 || warningResults.length > 0) {
  console.error(
    `\nverify failed: ${failures.length}/${checks.length} checks failed; ${warningResults.length}/${checks.length} checks emitted warnings`,
  );
  process.exitCode = 1;
}

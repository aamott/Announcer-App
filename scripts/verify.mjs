#!/usr/bin/env node
/**
 * Verification runner for local development and CI.
 *
 * Start format, ESLint, docs links, contrast, typecheck, Vitest, and offline
 * Node script tests together. Prettier and ESLint exclude only Vite's generated
 * config bundles, not the source configs. The docs-link scanner tolerates
 * filesystem entries disappearing while other checks create or delete output.
 * TypeScript writes dist/ and .tsbuildinfo, and Node script test fixtures live
 * outside the repo. Audit these boundaries when tooling changes or a new check
 * writes files.
 *
 * The only healthy runner output is the checkpoint line. Buffer each check's
 * stdout and stderr separately until both streams close. Report diagnostics in
 * checkpoint order, not finish order: full output on failure, warning
 * diagnostics on success, and nothing for clean checks. Let every check finish
 * and set the final exit status once; a failure must not cancel another check.
 */

import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npmCli = process.env.npm_execpath;
const useShell = !npmCli && process.platform === 'win32';
const fallbackCommand = useShell ? 'npm.cmd' : 'npm';
const command = npmCli ? process.execPath : fallbackCommand;

async function runCheck(name, script, { args = [], env } = {}) {
  try {
    return await new Promise((resolveResult) => {
      const npmArgs = ['run', script, ...args];
      const child = spawn(command, npmCli ? [npmCli, ...npmArgs] : npmArgs, {
        cwd: ROOT,
        env: {
          ...process.env,
          ...env,
          FORCE_COLOR: '0',
          NO_COLOR: '1',
          npm_config_loglevel: 'warn',
        },
        shell: useShell,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      let error;

      child.stdout.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
      child.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
      child.on('error', (cause) => (error = cause));
      child.on('close', (code, signal) =>
        resolveResult({ name, code, signal, stdout, stderr, error }),
      );
    });
  } catch (error) {
    return { name, code: null, stdout: '', stderr: '', error };
  }
}

function failureStatus(result) {
  return result.signal ? `failed (${result.signal})` : `failed (exit ${result.code})`;
}

function warningsOnly(output) {
  const lines = output.split(/\r?\n/);
  const included = new Set();
  // Match diagnostic prefixes, not words that also appear in passing test names.
  // Split into sequential patterns so no single regex exceeds the complexity budget.
  const warningPatterns = [
    /^\[warn(?:ing)?\]/i,
    /^(?:npm )?warn(?:ing)?\b/i,
    /^(?:\(node:\d+\) )?(?:\[\w+\] )?\w*Warning:/i,
    /^deprecat(?:ed|ion)\b/i,
    /^experimental\b/i,
    /^The CJS build of Vite's Node API is deprecated\b/i,
  ];
  const isWarningLine = (line) => warningPatterns.some((pattern) => pattern.test(line));

  for (let index = 0; index < lines.length; index += 1) {
    if (!isWarningLine(lines[index].trimStart())) continue;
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

console.log('verify: format · eslint · docs · contrast · typecheck · vitest · scripts');

const results = await Promise.all([
  runCheck('format', 'format:check'),
  runCheck('eslint', 'lint:code'),
  runCheck('docs', 'lint:docs'),
  runCheck('contrast', 'check:contrast'),
  // Typecheck must rebuild fully: incremental .tsbuildinfo state can mask type
  // breakage caused by changed dependency type visibility (no file content
  // changed, so unchanged projects are skipped — CI exposes it because fresh
  // checkouts have no cache). Iterative `npm run typecheck` stays incremental.
  runCheck('typecheck', 'typecheck', { args: ['--', '--force'] }),
  runCheck('vitest', 'test:run', {
    args: ['--', '--reporter=dot'],
    env: {
      VITE_SUPABASE_URL: 'https://placeholder.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'ci-placeholder-anon-key',
    },
  }),
  runCheck('scripts', 'test:scripts'),
]);

let failures = 0;
let warningChecks = 0;
for (const result of results) {
  if (result.code !== 0) {
    failures += 1;
    const status = result.error
      ? `could not start: ${result.error.message}`
      : failureStatus(result);
    console.error(`\nverify: ${result.name} ${status}`);
    if (result.stdout.trim()) console.error(result.stdout.trim());
    if (result.stderr.trim()) console.error(result.stderr.trim());
    continue;
  }

  const warnings = [result.stdout, result.stderr].map(warningsOnly).filter(Boolean).join('\n');
  if (warnings) {
    warningChecks += 1;
    console.error(`\nverify: ${result.name} warnings\n${warnings}`);
  }
}

if (failures || warningChecks) {
  console.error(
    `\nverify failed: ${failures}/${results.length} checks failed; ${warningChecks}/${results.length} checks emitted warnings`,
  );
  process.exitCode = 1;
}

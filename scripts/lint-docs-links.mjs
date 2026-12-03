#!/usr/bin/env node
/**
 * lint-docs-links.mjs — validate cross-references in markdown documentation.
 *
 * Checks two kinds of references in every repo .md file:
 *   1. Markdown links: [text](relative/path.md) — target must exist.
 *   2. Backtick repo paths: `plans/features/auth.md` — target must exist.
 *      Only flagged when the path starts with a known root (apps/, packages/,
 *      plans/, supabase/, scripts/, e2e/, .github/) or is a root-level file
 *      (AGENTS.md, STATUS.md, ...). Trailing `/` = directory reference.
 *
 * External links (http/https), anchors (#...), and non-path inline code are
 * ignored. plans/archive/ is excluded — archived docs are historical snapshots
 * whose references are expected to be stale. Lines containing
 * "docs-links-ignore" are skipped — use sparingly for deliberate forward
 * references (files a plan says will be authored).
 *
 * Exit 0 = clean, 1 = broken references found.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const EXCLUDED_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.wrangler', 'coverage',
  'test-results', 'playwright-report',
]);
// Archived docs are snapshots in time; their stale references are intentional.
const EXCLUDED_PREFIXES = ['plans/archive/'];

const ROOT_PREFIXES = ['apps/', 'packages/', 'plans/', 'supabase/', 'scripts/', 'e2e/', '.github/'];
const ROOT_FILES = new Set([
  'AGENTS.md', 'STATUS.md', 'OPEN_ITEMS.md', 'architecture.md',
  'DEPLOYMENT.md', 'README.md', 'package.json',
]);

/** Recursively collect .md files, honoring exclusions. */
function collectMarkdownFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (EXCLUDED_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const rel = relative(ROOT, full);
    if (EXCLUDED_PREFIXES.some((p) => rel.startsWith(p))) continue;
    if (statSync(full).isDirectory()) out.push(...collectMarkdownFiles(full));
    else if (entry.endsWith('.md')) out.push(full);
  }
  return out;
}

/** True if inline-code text looks like a repo-rooted file/dir reference. */
function looksLikeRepoPath(text) {
  if (text.includes(' ') || text.includes('*') || text.includes('$')) return false;
  if (ROOT_PREFIXES.some((p) => text.startsWith(p))) return true;
  return ROOT_FILES.has(text);
}

/** Strip anchors and line refs; return null if not checkable. */
function normalizeTarget(raw) {
  let t = raw.split('#')[0].replace(/:\d+(-\d+)?$/, '');
  return t === '' ? null : t;
}

function checkFile(file) {
  const problems = [];
  const content = readFileSync(file, 'utf8');
  const relFile = relative(ROOT, file);
  const lines = content.split('\n');

  lines.forEach((line, i) => {
    if (line.includes('docs-links-ignore')) return;
    const loc = `${relFile}:${i + 1}`;

    // 1. Markdown links: [text](target) — skip external + pure anchors
    for (const m of line.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const raw = m[1];
      if (/^(https?:|mailto:|#)/.test(raw)) continue;
      const target = normalizeTarget(decodeURIComponent(raw));
      if (!target) continue;
      const abs = resolve(dirname(file), target);
      if (!existsSync(abs)) {
        problems.push(`${loc}: broken markdown link → ${raw}`);
      }
    }

    // 2. Backtick repo paths — repo-rooted references only
    for (const m of line.matchAll(/`([^`\n]+)`/g)) {
      const raw = m[1];
      if (!looksLikeRepoPath(raw)) continue;
      const target = normalizeTarget(raw);
      if (!target) continue;
      // Strip epic-folder shorthand: `plans/<epic>/` entries like `phase1-hardening/`
      const abs = resolve(ROOT, target);
      if (!existsSync(abs)) {
        problems.push(`${loc}: broken repo path → \`${raw}\``);
      }
    }
  });

  return problems;
}

const files = collectMarkdownFiles(ROOT);
const problems = files.flatMap(checkFile);

if (problems.length > 0) {
  console.error(`docs-links: ${problems.length} broken reference(s):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`docs-links: ${files.length} markdown files checked, all references valid`);

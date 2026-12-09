#!/usr/bin/env node
/**
 * lint-docs-links.mjs — validate cross-references in markdown documentation.
 *
 * Checks references in every repo .md file:
 *   1. Markdown links: [text](relative/path.md) — target must exist.
 *   2. Backtick repo paths: `plans/features/auth.md` — target must exist.
 *      Only flagged when the path starts with a known root (apps/, packages/,
 *      plans/, supabase/, scripts/, e2e/, .github/) or is a root-level file
 *      (AGENTS.md, architecture.md, ...). Trailing `/` = directory reference.
 *   3. Stable work-item references: `plan:phase1-hardening` — slug must resolve
 *      to exactly one status-named plan file, regardless of its current status.
 *
 * Statusful work-item filenames in links or inline code are rejected because
 * they rot when the item is renamed. Refer to the stable slug instead.
 *
 * External links (http/https), anchors (#...), and non-path inline code are
 * ignored. Lines containing "docs-links-ignore" are skipped — use sparingly
 * for deliberate forward references (files a plan says will be authored).
 *
 * Exit 0 = clean, 1 = broken references found.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.wrangler',
  'coverage',
  'test-results',
  'playwright-report',
]);

// Externally managed skill bundles are dependencies; their upstream docs use
// upstream-relative paths that are not valid references into this repository.
const EXCLUDED_FILE_PREFIXES = [
  '.agents/skills/supabase/',
  '.agents/skills/supabase-postgres-best-practices/',
];

const ROOT_PREFIXES = ['apps/', 'packages/', 'plans/', 'supabase/', 'scripts/', 'e2e/', '.github/'];
const ROOT_FILES = new Set([
  'AGENTS.md',
  'STATUS.md',
  'architecture.md',
  'DEPLOYMENT.md',
  'README.md',
  'package.json',
]);

// Difficulty is currently small/medium/large; non-epic tasks may append urgency.
const WORK_ITEM_FILE_RE =
  /^(pending|active|blocked|complete)-(.+)-(small|medium|large)(?:-(?:low|med|high))?\.md$/;

function isMissingEntry(error) {
  return error?.code === 'ENOENT' || error?.code === 'ENOTDIR';
}

function readdirIfPresent(dir) {
  try {
    return readdirSync(dir);
  } catch (error) {
    if (isMissingEntry(error)) return [];
    throw error;
  }
}

function statIfPresent(path) {
  try {
    return statSync(path);
  } catch (error) {
    if (isMissingEntry(error)) return null;
    throw error;
  }
}

function readFileIfPresent(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (isMissingEntry(error)) return null;
    throw error;
  }
}

/** Recursively collect .md files, honoring exclusions and entries removed mid-scan. */
function collectMarkdownFiles(dir) {
  const out = [];
  for (const entry of readdirIfPresent(dir)) {
    if (EXCLUDED_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const stat = statIfPresent(full);
    if (!stat) continue;
    if (stat.isDirectory()) out.push(...collectMarkdownFiles(full));
    else if (entry.endsWith('.md')) out.push(full);
  }
  return out;
}

function parseWorkItemFilename(filename) {
  const match = filename.match(WORK_ITEM_FILE_RE);
  return match ? { status: match[1], slug: match[2] } : null;
}

/** Map stable work-item slugs to the statusful files that currently implement them. */
function collectPlanReferences() {
  const refs = new Map();
  const plansDir = join(ROOT, 'plans');
  if (!existsSync(plansDir)) return refs;

  const addFile = (file) => {
    const parsed = parseWorkItemFilename(basename(file));
    if (!parsed) return;
    if (!refs.has(parsed.slug)) refs.set(parsed.slug, []);
    refs.get(parsed.slug).push(relative(ROOT, file));
  };

  const scanShallow = (dir) => {
    for (const entry of readdirIfPresent(dir)) {
      const full = join(dir, entry);
      const stat = statIfPresent(full);
      if (stat?.isFile() && entry.endsWith('.md')) addFile(full);
    }
  };

  scanShallow(plansDir);
  for (const entry of readdirIfPresent(plansDir)) {
    if (entry === 'features') continue;
    const full = join(plansDir, entry);
    if (statIfPresent(full)?.isDirectory()) scanShallow(full);
  }

  return refs;
}

const PLAN_REFERENCES = collectPlanReferences();

/** True if inline-code text looks like a repo-rooted file/dir reference. */
function looksLikeRepoPath(text) {
  if (text.includes(' ') || text.includes('*') || text.includes('$')) return false;
  if (ROOT_PREFIXES.some((p) => text.startsWith(p))) return true;
  return ROOT_FILES.has(text);
}

/** Strip anchors and line refs; return null if not checkable. */
function normalizeTarget(raw) {
  const t = raw.split('#')[0].replace(/:\d+(-\d+)?$/, '');
  return t === '' ? null : t;
}

function parseStatusfulWorkItemReference(raw) {
  const target = normalizeTarget(raw);
  if (!target) return null;
  return parseWorkItemFilename(target.split('/').pop() ?? '');
}

function statusfulReferenceProblem(loc, raw, parsed) {
  return `${loc}: statusful work-item reference → \`${raw}\`; use stable reference \`plan:${parsed.slug}\` instead`;
}

function checkFile(file) {
  const problems = [];
  const content = readFileIfPresent(file);
  if (content === null) return problems;
  const relFile = relative(ROOT, file);
  const lines = content.split('\n');

  lines.forEach((line, i) => {
    if (line.includes('docs-links-ignore')) return;
    const loc = `${relFile}:${i + 1}`;

    // 1. Markdown links: [text](target) — skip external + pure anchors
    // Link text excludes both brackets ([^\][]) so the negated class can
    // never overlap the opening delimiter — keeps matching linear (S8786).
    for (const m of line.matchAll(/\[[^\][]*\]\(([^)\s]+)\)/g)) {
      const raw = m[1];
      if (/^(https?:|mailto:|#)/.test(raw)) continue;
      const target = normalizeTarget(decodeURIComponent(raw));
      if (!target) continue;

      const statusful = parseStatusfulWorkItemReference(target);
      if (statusful) {
        problems.push(statusfulReferenceProblem(loc, raw, statusful));
        continue;
      }

      const abs = resolve(dirname(file), target);
      if (!existsSync(abs)) {
        problems.push(`${loc}: broken markdown link → ${raw}`);
      }
    }

    // 2. Backtick references — stable plan refs + repo-rooted paths
    for (const m of line.matchAll(/`([^`\n]+)`/g)) {
      const raw = m[1];

      if (raw.startsWith('plan:')) {
        const slug = raw.slice('plan:'.length);
        if (slug.startsWith('<') && slug.endsWith('>')) continue; // placeholder examples
        const matches = PLAN_REFERENCES.get(slug) ?? [];
        if (matches.length === 0) {
          problems.push(`${loc}: unknown stable plan reference → \`${raw}\``);
        } else if (matches.length > 1) {
          problems.push(
            `${loc}: ambiguous stable plan reference → \`${raw}\` (${matches.join(', ')})`,
          );
        }
        continue;
      }

      const statusful = parseStatusfulWorkItemReference(raw);
      if (statusful) {
        problems.push(statusfulReferenceProblem(loc, raw, statusful));
        continue;
      }

      if (!looksLikeRepoPath(raw)) continue;
      const target = normalizeTarget(raw);
      if (!target) continue;
      const abs = resolve(ROOT, target);
      if (!existsSync(abs)) {
        problems.push(`${loc}: broken repo path → \`${raw}\``);
      }
    }
  });

  return problems;
}

const files = collectMarkdownFiles(ROOT).filter(
  (file) => !EXCLUDED_FILE_PREFIXES.some((prefix) => relative(ROOT, file).startsWith(prefix)),
);
const duplicateProblems = [...PLAN_REFERENCES.entries()]
  .filter(([, filesForSlug]) => filesForSlug.length > 1)
  .map(
    ([slug, filesForSlug]) =>
      `plans: duplicate work-item slug \`${slug}\` (${filesForSlug.join(', ')})`,
  );
const problems = [...duplicateProblems, ...files.flatMap(checkFile)];

if (problems.length > 0) {
  console.error(`docs-links: ${problems.length} broken reference(s):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`docs-links: ${files.length} markdown files checked, all references valid`);

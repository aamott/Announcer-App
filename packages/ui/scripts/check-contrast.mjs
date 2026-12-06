#!/usr/bin/env node
/**
 * WCAG AA contrast validation for the AnnounceIt token system.
 *
 * Parses `packages/ui/src/styles/tokens.css` directly (light `:root` and the dark
 * values shared by the `.dark` class / dark media query) and verifies every
 * required foreground/background pair at >= 4.5:1 in both modes.
 *
 * Exits non-zero and prints every violation when any pair fails.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, '../src/styles/tokens.css'), 'utf8');

/** Extract custom property definitions from a CSS block body. */
function parseBlock(body) {
  const tokens = {};
  // Line-based: prettier keeps one custom property per line, so this is immune
  // to comments containing colons or semicolons.
  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('--ai-color-')) continue;
    const separator = trimmed.indexOf(':');
    if (separator === -1) continue;
    const name = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (value.endsWith(';')) value = value.slice(0, -1).trim();
    tokens[name] = value;
  }
  return tokens;
}

/** Pull the `:root` light block, the `.dark` class block, and the dark media-query block. */
function extractTokens(source) {
  // :root block that is NOT inside a media query (first occurrence in file).
  const rootMatch = source.match(/(?:^|\n):root\s*\{([\s\S]*?)\}/);
  if (!rootMatch) throw new Error('No :root block found in tokens.css');

  const darkBlocks = [];
  const mediaMatch = source.match(
    /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([\s\S]*?)\}/,
  );
  if (mediaMatch) darkBlocks.push(['media', mediaMatch[1]]);
  const classMatch = source.match(/(?:^|\n)\.dark\s*\{([\s\S]*?)\}/);
  if (classMatch) darkBlocks.push(['.dark', classMatch[1]]);

  const light = parseBlock(rootMatch[1]);
  // Dark mode = light tokens overlaid with every dark override block.
  const dark = { ...light };
  for (const [, body] of darkBlocks) Object.assign(dark, parseBlock(body));

  // Parity check: the media query and .dark blocks must define identical values.
  if (darkBlocks.length === 2) {
    const a = parseBlock(darkBlocks[0][1]);
    const b = parseBlock(darkBlocks[1][1]);
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if (a[key] !== b[key]) {
        throw new Error(`Dark-mode parity drift on ${key}: media=${a[key]} vs .dark=${b[key]}`);
      }
    }
  } else {
    throw new Error('Expected both a dark media query block and a .dark class block');
  }

  return { light, dark };
}

/** Parse hex (#rgb/#rrggbb) or rgb()/rgba() color strings into [r, g, b] 0-255. */
function parseColor(value) {
  const hex = value.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3)
      h = h
        .split('')
        .map((ch) => ch + ch)
        .join('');
    return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
  }
  const rgb = value.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  throw new Error(`Unparseable color value: ${value}`);
}

/** WCAG relative luminance of an sRGB color. */
function luminance([r, g, b]) {
  const linear = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/** WCAG contrast ratio between two colors, lightest over darkest. */
function contrast(fgValue, bgValue) {
  const l1 = luminance(parseColor(fgValue));
  const l2 = luminance(parseColor(bgValue));
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

const COLORS = ['primary', 'danger', 'warning', 'success', 'info'];
const MIN_RATIO = 4.5;

/** Build the required pair list for one mode's resolved token map. */
function requiredPairs(tokens) {
  const pairs = [];
  const canvas = tokens['--ai-color-bg'];
  const surface = tokens['--ai-color-surface'];
  for (const c of COLORS) {
    const text = tokens[`--ai-color-${c}-text`];
    const subtle = tokens[`--ai-color-${c}-subtle`];
    pairs.push(
      [`${c}-text on canvas`, text, canvas],
      [`${c}-text on surface`, text, surface],
      [`${c}-text on ${c}-subtle`, text, subtle],
      [
        `${c}-contrast on ${c} solid`,
        tokens[`--ai-color-${c}-contrast`],
        tokens[`--ai-color-${c}`],
      ],
    );
  }
  pairs.push(
    ['muted on canvas', tokens['--ai-color-text-muted'], canvas],
    ['muted on surface', tokens['--ai-color-text-muted'], surface],
  );
  return pairs;
}

/** Verify every slot exists for every semantic color in both modes. */
function checkSlotPresence(light, dark) {
  const missing = [];
  const slots = ['', '-contrast', '-subtle', '-text', '-border'];
  for (const [mode, tokens] of [
    ['light', light],
    ['dark', dark],
  ]) {
    for (const c of COLORS) {
      for (const slot of slots) {
        if (!tokens[`--ai-color-${c}${slot}`]) missing.push(`${mode}: --ai-color-${c}${slot}`);
      }
    }
    for (const extra of [
      '--ai-color-surface-hover',
      '--ai-color-primary-hover',
      '--ai-color-primary-active',
      '--ai-color-focus',
    ]) {
      if (!tokens[extra]) missing.push(`${mode}: ${extra}`);
    }
  }
  return missing;
}

const { light, dark } = extractTokens(css);
const missing = checkSlotPresence(light, dark);
if (missing.length > 0) {
  console.error(`Missing required tokens:\n  ${missing.join('\n  ')}`);
  process.exit(1);
}

// Full table on failure or --verbose; quiet one-liner otherwise so `npm run verify`
// stays readable (its warning heuristic would otherwise echo every "warning-*" pair).
const verbose = process.argv.includes('--verbose');
const allRows = [];
let failures = 0;
let total = 0;
let minRatio = Infinity;
let minLabel = '';
for (const [mode, tokens] of [
  ['light', light],
  ['dark', dark],
]) {
  const rows = [];
  for (const [label, fg, bg] of requiredPairs(tokens)) {
    const ratio = contrast(fg, bg);
    const pass = ratio >= MIN_RATIO;
    if (!pass) failures += 1;
    total += 1;
    if (ratio < minRatio) {
      minRatio = ratio;
      minLabel = `${mode}: ${label}`;
    }
    rows.push(`${label.padEnd(38)} ${ratio.toFixed(2).padStart(7)} ${pass ? 'pass' : 'FAIL'}`);
  }
  if (verbose) {
    console.log(`\n${mode.toUpperCase()} MODE`);
    console.log('pair                                     ratio   result');
    console.log('-------------------------------------- ------- ------');
    console.log(rows.join('\n'));
  }
  if (!verbose) allRows.push(`\n${mode.toUpperCase()} MODE\n${rows.join('\n')}`);
}

if (failures > 0) {
  if (!verbose) console.error(allRows.join('\n'));

  console.error(`\n${failures} pair(s) below ${MIN_RATIO}:1 — fix token values.`);
  process.exit(1);
}
console.log(
  `check-contrast: ${total}/${total} pairs pass WCAG AA (>= ${MIN_RATIO}:1) in both modes;` +
    ` minimum ${minRatio.toFixed(2)}:1 (${minLabel}).`,
);

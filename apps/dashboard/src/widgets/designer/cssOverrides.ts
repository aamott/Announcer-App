/** Ignore braces in string literals, comments, attribute selectors and functions. */
function* cssBoundaries(source: string) {
  let groups = 0;
  let quote = '';
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '/' && source[index + 1] === '*') {
      const end = source.indexOf('*/', index + 2);
      if (end === -1) return;
      yield { char: 'comment', index, end: end + 2 };
      index = end + 2;
      continue;
    } else if (char === '(' || char === '[') {
      groups += 1;
    } else if (char === ')' || char === ']') {
      groups = Math.max(0, groups - 1);
    } else if (groups === 0 && (char === '{' || char === '}' || char === ';')) {
      yield { char, index, end: index + 1 };
    }
    index += 1;
  }
}

/** Find top-level blocks by their prelude without interpreting their declarations. */
export function cssBlocks(source: string) {
  const blocks: { prelude: string; offset: number; end: number }[] = [];
  let start = 0;
  let depth = 0;
  for (const { char, index, end } of cssBoundaries(source)) {
    if (depth === 0 && char === 'comment' && !source.slice(start, index).trim()) start = end;
    if (char === '{') {
      depth += 1;
      if (depth === 1) {
        const header = source.slice(start, index);
        const offset = index - header.trimStart().length;
        blocks.push({ prelude: header.trim(), offset, end: source.length });
      }
    } else if (char === '}' && depth > 0) {
      depth -= 1;
      if (depth === 0) {
        const block = blocks.at(-1);
        if (block) block.end = end;
      }
    }
    if (depth === 0 && (char === '}' || char === ';')) start = end;
  }
  return blocks;
}

function selectorKey(prelude: string): string {
  // Whitespace within a string or a CSS escape can be part of the selector.
  if (prelude.includes('"') || prelude.includes("'") || prelude.includes('\\')) return prelude;
  return prelude.replace(/\s+/g, ' ').replace(/ ?([,>+~]) ?/g, '$1');
}

export function editCssOverride(source: string, prelude: string, rule: string) {
  // The last matching block wins when previously authored rules already repeat.
  const key = selectorKey(prelude);
  const existing = cssBlocks(source)
    .reverse()
    .find((block) => selectorKey(block.prelude) === key);
  if (existing) return { source, offset: existing.offset };
  const prefix = `${source.trimEnd()}\n\n`;
  return { source: `${prefix}${rule.trim()}\n`, offset: prefix.length };
}

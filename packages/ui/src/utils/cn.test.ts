import { describe, expect, it } from 'vitest';
import { cn } from './cn.js';

function composeConditional(enabled: boolean, disabled: boolean) {
  return cn('flex', enabled && 'gap-2', disabled && 'hidden');
}

function composeDynamic(first: string, second: string) {
  return cn(first, second);
}

describe('cn', () => {
  it('composes conditional classes without whitespace artifacts', () => {
    expect(composeConditional(true, false)).toBe('flex gap-2');
  });

  it('resolves conflicting Tailwind utilities in favor of the later class', () => {
    expect(cn('px-2 text-muted', 'px-4')).toBe('text-muted px-4');
  });

  it('preserves non-Tailwind class names used by legacy CSS modules', () => {
    expect(composeDynamic('legacy-card', 'legacy-active')).toBe('legacy-card legacy-active');
  });
});

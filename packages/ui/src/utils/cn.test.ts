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

  it('preserves unrecognized non-Tailwind class names', () => {
    expect(composeDynamic('embed-frame', 'embed-active')).toBe('embed-frame embed-active');
  });

  it('keeps custom font-size tokens when composed with text colors', () => {
    expect(cn('text-micro', 'text-foreground')).toBe('text-micro text-foreground');
    expect(cn('text-caption', 'text-muted')).toBe('text-caption text-muted');
    expect(cn('text-title', 'text-primary-contrast')).toBe('text-title text-primary-contrast');
  });

  it('resolves conflicting custom font-size tokens in favor of the later class', () => {
    expect(cn('text-title', 'text-micro')).toBe('text-micro');
    expect(cn('text-micro', 'text-title')).toBe('text-title');
  });
});

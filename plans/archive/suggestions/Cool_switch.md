Here's the complete code for the **Mode Switch** component:

```typescript
/**
 * @file Mode Switch Component
 * @description Compact moving-word switch for toggling between Design and Code.
 */

'use client';

import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';

interface ModeSwitchProps {
  mode: 'design' | 'code';
  onChange: (mode: 'design' | 'code') => void;
  className?: string;
}

/**
 * Compact switch: a pill body with a sliding capsule that contains a single word.
 * When toggled, the capsule slides and the word fades to the new label.
 */
export function ModeSwitch({ mode, onChange, className }: ModeSwitchProps) {
  const isCode = mode === 'code';
  const [word, setWord] = useState(isCode ? 'Code' : 'Design');
  const [fade, setFade] = useState(false);

  useEffect(() => {
    // Fade out then swap word and fade in; respect reduced motion by immediate swap
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mql.matches) {
      setWord(isCode ? 'Code' : 'Design');
      setFade(false);
      return;
    }
    setFade(true);
    const t = setTimeout(() => {
      setWord(isCode ? 'Code' : 'Design');
      setFade(false);
    }, 150);
    return () => clearTimeout(t);
  }, [isCode]);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isCode}
      aria-label={`Switch to ${isCode ? 'Design' : 'Code'} mode`}
      onClick={() => onChange(isCode ? 'design' : 'code')}
      className={cn(
        // Body (switch-body)
        'relative h-7 w-24 rounded-full bg-muted shadow-inner cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className
      )}
    >
      {/* Slider (switch-slider) */}
      <span
        className={cn(
          'absolute top-0.5 left-0.5 h-6 w-[4.25rem] rounded-full bg-background shadow flex items-center justify-center overflow-hidden',
          'transition-transform duration-300 ease-in-out motion-reduce:transition-none',
          isCode ? 'translate-x-[1.625rem]' : 'translate-x-0'
        )}
        aria-hidden="true"
      >
        {/* Word with fade animation */}
        <span
          className={cn(
            'text-xs font-semibold transition-opacity duration-150',
            fade ? 'opacity-0' : 'opacity-100'
          )}
        >
          {word}
        </span>
      </span>
    </button>
  );
}
```

**Key implementation details:**

1. **Structure**: A `<button>` wrapper that acts as the pill body, with two nested `<span>` elements:
   - Outer span: the sliding capsule container
   - Inner span: the word that fades

2. **Animations**:
   - **Slide**: CSS `translate-x` transforms the capsule 1.625rem when toggling (duration: 300ms)
   - **Fade**: The word fades out/in (150ms) during the slide
   - **Accessible**: Respects `prefers-reduced-motion` by skipping animations

3. **Sizing**:
   - Pill body: `h-7 w-24` (7 units high, 24 units wide)
   - Capsule: `h-6 w-[4.25rem]` (slightly inset from body)
   - Positioned with `top-0.5 left-0.5` for padding effect

4. **Styling**:
   - Uses Tailwind with `cn()` utility for class merging
   - `bg-muted` for the pill body, `bg-background` for the capsule
   - Focus ring for accessibility
   - Inherits theme colors from the design system

5. **Interaction**:
   - Toggles between modes via `onChange` callback
   - ARIA attributes for screen readers (`role="switch"`, `aria-checked`, `aria-label`)
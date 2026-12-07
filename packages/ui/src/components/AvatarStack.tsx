/**
 * AvatarStack (plans/ui-overhaul/pending-ui-primitives-large.md): overlapping
 * initials avatars for visible sharing faces, as in the widget Share strip
 * (mockup/widget-share.html).
 *
 * Accessibility contract: the stack is a list; every avatar exposes the
 * person's name to assistive technology via `role="img"` + `aria-label` (and a
 * hover `title` for sighted users). When people overflow `max`, a trailing
 * "+N" avatar names the hidden people, so no one is invisible to AT.
 *
 * Colors use the five-slot semantic tokens (`{tone}-subtle` wash with
 * `{tone}` text). When a person has no explicit tone, tones cycle through a
 * fixed order so the same person renders consistently within a stack.
 */
import { cva } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export type AvatarTone = 'primary' | 'success' | 'info' | 'warning' | 'danger' | 'neutral';

export interface AvatarStackPerson {
  /** Full display name; initials are derived from it. */
  readonly name: string;
  /** Semantic wash tone; cycles through primary/success/info/warning when omitted. */
  readonly tone?: AvatarTone;
}

const CYCLE_TONES: readonly AvatarTone[] = ['primary', 'success', 'info', 'warning'];

const avatarVariants = cva(
  'flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-canvas',
  {
    variants: {
      tone: {
        primary: 'bg-primary-subtle text-primary',
        success: 'bg-success-subtle text-success',
        info: 'bg-info-subtle text-info',
        warning: 'bg-warning-subtle text-warning',
        danger: 'bg-danger-subtle text-danger',
        neutral: 'bg-surface text-muted',
      },
      size: {
        sm: 'size-6 text-micro',
        md: 'size-8 text-micro',
      },
    },
  },
);

/** Initials from a display name: first letters of the first and last words ("Maya Rivera" → "MR"). */
export function avatarInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (!first) return '?';
  const firstLetter = first.charAt(0);
  if (words.length === 1) return firstLetter.toUpperCase();
  const last = words[words.length - 1];
  const lastLetter = last ? last.charAt(0) : '';
  return `${firstLetter}${lastLetter}`.toUpperCase();
}

export interface AvatarStackProps extends HTMLAttributes<HTMLUListElement> {
  readonly people: readonly AvatarStackPerson[];
  /** Maximum avatars shown before the "+N" overflow. Defaults to 3. */
  readonly max?: number;
  /** sm matches the compact share strip; md matches roster rows. */
  readonly size?: 'sm' | 'md';
}

export function AvatarStack({
  people,
  max = 3,
  size = 'sm',
  className,
  ...rest
}: AvatarStackProps) {
  if (people.length === 0) return null;

  const visible = people.slice(0, Math.max(max, 0));
  const overflow = people.slice(visible.length);

  return (
    <ul
      className={cn(
        'm-0 flex list-none items-center p-0',
        size === 'sm' ? '-space-x-1.5' : '-space-x-2',
        className,
      )}
      {...rest}
    >
      {visible.map((person, index) => {
        const tone = person.tone ?? CYCLE_TONES[index % CYCLE_TONES.length] ?? 'primary';
        return (
          <li key={`${person.name}-${index}`} className="flex">
            <span
              role="img"
              aria-label={person.name}
              title={person.name}
              className={avatarVariants({ tone, size })}
            >
              {avatarInitials(person.name)}
            </span>
          </li>
        );
      })}
      {overflow.length > 0 ? (
        <li className="flex">
          <span
            role="img"
            aria-label={`${overflow.length} more: ${overflow.map((p) => p.name).join(', ')}`}
            title={overflow.map((p) => p.name).join(', ')}
            className={avatarVariants({ tone: 'neutral', size })}
          >
            +{overflow.length}
          </span>
        </li>
      ) : null}
    </ul>
  );
}

import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// The theme registers custom font-size utilities (text-micro/caption/body/
// title/heading) that tailwind-merge would otherwise treat as text colors,
// dropping real sizes when a color class is composed alongside.
const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['micro', 'caption', 'body', 'title', 'heading'] }],
    },
  },
});

/** Compose conditional class values while resolving Tailwind conflicts. */
export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}

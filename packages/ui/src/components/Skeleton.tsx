import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export type SkeletonProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'>;

/** Decorative loading placeholder. Put loading copy or status outside this primitive when needed. */
export function Skeleton({ className, ...rest }: SkeletonProps) {
  return (
    <div
      {...rest}
      aria-hidden="true"
      className={cn(
        'h-4 w-full animate-pulse rounded-control bg-border motion-reduce:animate-none',
        className,
      )}
    />
  );
}

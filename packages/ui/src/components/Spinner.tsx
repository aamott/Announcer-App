export interface SpinnerProps {
  readonly label?: string;
}

/** Accessible loading indicator. */
export function Spinner({ label = 'Loading' }: SpinnerProps) {
  return (
    <span
      className="
        inline-block size-5 animate-spinner rounded-full border-2 border-border border-t-primary
        motion-reduce:animate-spinner-reduced
      "
      role="status"
      aria-label={label}
    />
  );
}

/**
 * Auth-specific form primitives: accessible field composition, focus-managed
 * server banners, desktop-only autofocus, and the shared busy spinner. Kept in
 * the auth lane because their copy/focus behavior is specific to these flows.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Input, type InputProps } from '@announceit/ui';
import type { AuthErrorCopy } from '../../auth/authErrors.js';
import { authClasses } from './AuthLayout.js';

export interface AuthInputFieldProps extends Omit<
  InputProps,
  'id' | 'aria-invalid' | 'aria-describedby' | 'className'
> {
  readonly id: string;
  readonly label: ReactNode;
  readonly error?: string | null | undefined;
  readonly hint?: ReactNode | undefined;
  readonly labelAction?: ReactNode | undefined;
}

/**
 * Label + input + persistent live-region error composition.
 *
 * The error paragraph always exists so politeness-level announcements are
 * reliable when validation text appears. `aria-describedby` points at the hint
 * and, when present, the error; `aria-invalid` drives the danger border via the
 * shared control variant.
 */
export function AuthInputField({
  id,
  label,
  error,
  hint,
  labelAction,
  ...inputProps
}: AuthInputFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter((part): part is string => part !== null)
    .join(' ');

  return (
    <div className={authClasses.field}>
      <div className="flex items-baseline justify-between gap-2">
        <label className={authClasses.label} htmlFor={id}>
          {label}
        </label>
        {labelAction}
      </div>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...inputProps}
      />
      {hint ? (
        <p id={hintId} className={authClasses.hint}>
          {hint}
        </p>
      ) : null}
      <p id={errorId} aria-live="polite" className={error ? 'text-caption text-danger' : 'sr-only'}>
        {error ?? ''}
      </p>
    </div>
  );
}

/** Small inherited-color spinner for busy submit buttons. */
export function AuthBusyIndicator() {
  return (
    <span
      aria-hidden="true"
      className="
        size-4 animate-spinner rounded-full border-2 border-current border-t-transparent
        motion-reduce:animate-spinner-reduced
      "
    />
  );
}

/**
 * Focuses a field on desktop widths only. Unlike the `autoFocus` attribute,
 * this cannot pop the mobile keyboard before the user has read the page.
 */
export function useDesktopAutofocus(id: string) {
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(min-width: 768px)').matches) return;
    document.getElementById(id)?.focus();
  }, [id]);
}

function errorActionLink(action: AuthErrorCopy['action']) {
  if (action === 'verify-email') {
    return (
      <Link className={authClasses.link} to="/verify-email">
        Verify your email
      </Link>
    );
  }
  if (action === 'reset-password') {
    return (
      <Link className={authClasses.link} to="/reset-password">
        Request a new reset link
      </Link>
    );
  }
  if (action === 'signin') {
    return (
      <Link className={authClasses.link} to="/signin">
        Sign in
      </Link>
    );
  }
  return null;
}

/**
 * Focus-managed server-error banner. Client validation stays inline at fields;
 * this banner is reserved for failures returned after a server round trip.
 */
export function AuthServerError({ copy }: { readonly copy: AuthErrorCopy }) {
  const alertRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    alertRef.current?.focus();
    // Focus only when a new failure kind/message is shown, not on unrelated typing renders.
  }, [copy.kind, copy.message]);

  const actionLink = errorActionLink(copy.action);

  return (
    <div
      ref={alertRef}
      tabIndex={-1}
      role="alert"
      className="
        flex items-start gap-2 rounded-card border border-danger bg-canvas px-4 py-3 text-caption
        text-foreground
        focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
      "
    >
      <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full bg-danger" />
      <div>
        {copy.message}
        {actionLink ? <> {actionLink}</> : null}
      </div>
    </div>
  );
}

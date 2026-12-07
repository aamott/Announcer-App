/**
 * Shared client-side validation for the auth forms. These checks only prevent
 * avoidable round trips; Supabase remains the authoritative validator.
 */

/** Minimum password length enforced client-side (Supabase enforces its own too). */
export const MIN_PASSWORD_LENGTH = 8;

// Intentionally pragmatic rather than a complete RFC parser: it catches the
// avoidable mistakes users make while leaving unusual-but-valid addresses to
// the authoritative server-side validation. Implemented with linear string
// operations rather than a backtracking-prone regex.
function looksLikeEmail(value: string): boolean {
  if (/\s/.test(value)) return false;
  const parts = value.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain) return false;
  const labels = domain.split('.');
  return labels.length >= 2 && labels.every((label) => label.length > 0);
}

/** Validates a required email address and returns human field copy when invalid. */
export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return 'Enter your email address.';
  if (!looksLikeEmail(trimmed)) return 'Enter a valid email address.';
  return null;
}

/** Validates the existing-password field on sign-in. */
export function validateCurrentPassword(value: string): string | null {
  return value.length === 0 ? 'Enter your password.' : null;
}

/** Validates a newly chosen password for signup or reset. */
export function validateNewPassword(value: string): string | null {
  if (value.length === 0) return 'Choose a password.';
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

/** Validates password confirmation, including the required-empty case first. */
export function validatePasswordConfirmation(password: string, confirm: string): string | null {
  if (confirm.length === 0) return 'Confirm your password.';
  if (password !== confirm) return 'Passwords do not match.';
  return null;
}

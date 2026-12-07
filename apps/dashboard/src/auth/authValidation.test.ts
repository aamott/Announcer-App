import { describe, expect, it } from 'vitest';
import {
  validateCurrentPassword,
  validateEmail,
  validateNewPassword,
  validatePasswordConfirmation,
} from './authValidation.js';

describe('auth validation', () => {
  it('requires and validates email addresses', () => {
    expect(validateEmail('')).toBe('Enter your email address.');
    expect(validateEmail('not-an-email')).toBe('Enter a valid email address.');
    expect(validateEmail('person@example.com')).toBeNull();
  });

  it('requires the current password', () => {
    expect(validateCurrentPassword('')).toBe('Enter your password.');
    expect(validateCurrentPassword('secret')).toBeNull();
  });

  it('enforces the new-password length locally', () => {
    expect(validateNewPassword('')).toBe('Choose a password.');
    expect(validateNewPassword('short')).toBe('Use at least 8 characters.');
    expect(validateNewPassword('long-enough')).toBeNull();
  });

  it('validates confirmation presence before mismatch', () => {
    expect(validatePasswordConfirmation('abcdefgh', '')).toBe('Confirm your password.');
    expect(validatePasswordConfirmation('abcdefgh', 'different')).toBe('Passwords do not match.');
    expect(validatePasswordConfirmation('abcdefgh', 'abcdefgh')).toBeNull();
  });
});

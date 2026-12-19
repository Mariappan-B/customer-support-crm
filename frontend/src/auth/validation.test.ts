import { describe, expect, it } from 'vitest';
import {
  validateEmail, validateInviteAcceptance, validateLoginForm, validateName,
  validateNewPassword, validatePasswordChange, validateSignupForm,
} from './validation';

describe('auth form validation', () => {
  it('validates names and email addresses', () => {
    expect(validateName('')).toBe('Full name is required.');
    expect(validateName('   ')).toBe('Full name is required.');
    expect(validateName('A'.repeat(151))).toMatch(/at most 150/);
    expect(validateName('Priya Sharma')).toBeNull();
    expect(validateEmail('')).toBe('Email address is required.');
    expect(validateEmail('bad')).toMatch(/valid email/);
    expect(validateEmail('not@valid')).toMatch(/valid email/);
    expect(validateEmail(' user@example.com ')).toBeNull();
  });

  it('enforces password strength and confirmation matching', () => {
    expect(validateNewPassword('')).toBe('Password is required.');
    expect(validateNewPassword('Abc123')).toMatch(/at least 8/);
    expect(validateNewPassword('abcdefgh')).toMatch(/at least one number/);
    expect(validateNewPassword('12345678')).toMatch(/at least one letter/);
    expect(validateNewPassword('a'.repeat(73))).toMatch(/at most 72/);
    expect(validateNewPassword('SecurePass123')).toBeNull();
    expect(validateNewPassword('a1'.repeat(36))).toBeNull();
  });

  it('returns field-level errors for login and signup', () => {
    expect(validateLoginForm({ email: '', password: '' })).toEqual({
      email: 'Email address is required.',
      password: 'Password is required.',
    });
    expect(validateLoginForm({ email: 'bad', password: 'x' })).toEqual({
      email: 'Enter a valid email address.',
    });
    const signup = validateSignupForm({ name: '', email: 'bad', password: 'short', confirmPassword: 'other' });
    expect(Object.keys(signup).sort()).toEqual(['confirmPassword', 'email', 'name', 'password']);
    expect(signup.confirmPassword).toBe('Passwords do not match.');
    expect(validateSignupForm({ name: 'Priya', email: 'priya@example.com', password: 'SecurePass123', confirmPassword: 'SecurePass123' })).toEqual({});
    expect(validateInviteAcceptance({ password: 'SecurePass123', confirmPassword: '' }).confirmPassword).toMatch(/confirm/i);
    expect(validatePasswordChange({ currentPassword: '', newPassword: 'SecurePass123', confirmPassword: 'SecurePass123' }).currentPassword).toBe('Current password is required.');
    expect(validatePasswordChange({ currentPassword: 'SecurePass123', newPassword: 'SecurePass123', confirmPassword: 'SecurePass123' }).newPassword).toMatch(/different/);
  });
});

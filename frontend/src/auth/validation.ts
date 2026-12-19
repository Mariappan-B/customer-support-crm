const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateName(value: string): string | null {
  const name = value.trim();
  if (!name) return 'Full name is required.';
  if (name.length > 150) return 'Full name must be at most 150 characters.';
  return null;
}

export function validateEmail(value: string): string | null {
  const email = value.trim();
  if (!email) return 'Email address is required.';
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return 'Enter a valid email address.';
  return null;
}

export function validateNewPassword(value: string): string | null {
  if (!value) return 'Password is required.';
  if (value.length < 8) return 'Password must be at least 8 characters.';
  if (value.length > 72) return 'Password must be at most 72 characters.';
  if (!/[A-Za-z]/.test(value)) return 'Password must include at least one letter.';
  if (!/[0-9]/.test(value)) return 'Password must include at least one number.';
  return null;
}

export function validateLoginForm(values: { email: string; password: string }) {
  const errors: { email?: string; password?: string } = {};
  const emailError = validateEmail(values.email);
  if (emailError) errors.email = emailError;
  if (!values.password) errors.password = 'Password is required.';
  return errors;
}

export function validateSignupForm(values: { name: string; email: string; password: string; confirmPassword: string }) {
  const errors: { name?: string; email?: string; password?: string; confirmPassword?: string } = {};
  const nameError = validateName(values.name);
  if (nameError) errors.name = nameError;
  const emailError = validateEmail(values.email);
  if (emailError) errors.email = emailError;
  const passwordError = validateNewPassword(values.password);
  if (passwordError) errors.password = passwordError;
  if (!values.confirmPassword) errors.confirmPassword = 'Please confirm your password.';
  else if (values.confirmPassword !== values.password) errors.confirmPassword = 'Passwords do not match.';
  return errors;
}

export function validateInviteAcceptance(values: { password: string; confirmPassword: string }) {
  const errors: { password?: string; confirmPassword?: string } = {};
  const passwordError = validateNewPassword(values.password);
  if (passwordError) errors.password = passwordError;
  if (!values.confirmPassword) errors.confirmPassword = 'Please confirm your password.';
  else if (values.confirmPassword !== values.password) errors.confirmPassword = 'Passwords do not match.';
  return errors;
}

export function validatePasswordChange(values: { currentPassword: string; newPassword: string; confirmPassword: string }) {
  const errors: { currentPassword?: string; newPassword?: string; confirmPassword?: string } = {};
  if (!values.currentPassword) errors.currentPassword = 'Current password is required.';
  const passwordError = validateNewPassword(values.newPassword);
  if (passwordError) errors.newPassword = passwordError;
  else if (values.newPassword === values.currentPassword) errors.newPassword = 'New password must be different from your current password.';
  if (!values.confirmPassword) errors.confirmPassword = 'Please confirm your new password.';
  else if (values.confirmPassword !== values.newPassword) errors.confirmPassword = 'Passwords do not match.';
  return errors;
}

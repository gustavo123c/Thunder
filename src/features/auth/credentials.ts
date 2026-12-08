export const MIN_PASSWORD_LENGTH = 8; // keep in sync with supabase/config.jsonc
/** Digits in the e-mail codes (sign-up confirmation, password recovery). */
export const OTP_LENGTH = 6; // keep in sync with supabase/config.jsonc (auth.email.otp_length)

export type CredentialErrors = {
  email?: string;
  password?: string;
  passwordConfirmation?: string;
  code?: string;
};

// Intentionally permissive: the server is the source of truth for email validity.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Keeps only the digits of a pasted or typed code ("123 456" → "123456"). */
export function normalizeCode(code: string): string {
  return code.replace(/\D/g, '').slice(0, OTP_LENGTH);
}

export function validateEmail(email: string): CredentialErrors {
  return EMAIL_PATTERN.test(normalizeEmail(email)) ? {} : { email: 'Informe um e-mail válido.' };
}

export function validateSignIn(email: string, password: string): CredentialErrors {
  const errors: CredentialErrors = { ...validateEmail(email) };
  if (password.length === 0) errors.password = 'Informe sua senha.';
  return errors;
}

/** Rules for a new password (sign up and password recovery). */
export function validateNewPassword(
  password: string,
  passwordConfirmation: string,
): CredentialErrors {
  const errors: CredentialErrors = {};
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (passwordConfirmation !== password) {
    errors.passwordConfirmation = 'As senhas não coincidem.';
  }
  return errors;
}

export function validateSignUp(
  email: string,
  password: string,
  passwordConfirmation: string,
): CredentialErrors {
  return { ...validateEmail(email), ...validateNewPassword(password, passwordConfirmation) };
}

export function validateCode(code: string): CredentialErrors {
  return normalizeCode(code).length === OTP_LENGTH
    ? {}
    : { code: `Digite os ${OTP_LENGTH} números do código.` };
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some(Boolean);
}

/** The same errors without the one for `field` (cleared as soon as the field is edited). */
export function withoutError<T extends object>(errors: T, field: keyof T): T {
  if (!errors[field]) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
}

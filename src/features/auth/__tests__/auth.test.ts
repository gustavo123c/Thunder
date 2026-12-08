import {
  authErrorCode,
  GENERIC_AUTH_ERROR,
  getAuthErrorMessage,
  MESSAGES_BY_CODE,
  NETWORK_AUTH_ERROR,
} from '../auth-errors';
import {
  type CredentialErrors,
  hasErrors,
  normalizeCode,
  normalizeEmail,
  validateCode,
  validateEmail,
  validateNewPassword,
  validateSignIn,
  validateSignUp,
  withoutError,
} from '../credentials';

describe('getAuthErrorMessage', () => {
  it('maps every known Supabase error code to its own Portuguese message', () => {
    for (const [code, message] of Object.entries(MESSAGES_BY_CODE)) {
      expect(getAuthErrorMessage({ code, status: 400 })).toBe(message);
    }
  });

  it('covers the codes the sign-in, sign-up and recovery screens can get', () => {
    const codes = [
      'invalid_credentials',
      'email_not_confirmed',
      'user_already_exists',
      'email_exists',
      'weak_password',
      'same_password',
      'email_address_invalid',
      'signup_disabled',
      'user_banned',
      'otp_expired',
      'refresh_token_not_found',
      'refresh_token_already_used',
      'session_not_found',
      'over_request_rate_limit',
      'over_email_send_rate_limit',
      'validation_failed',
    ];
    for (const code of codes) {
      expect(getAuthErrorMessage({ code })).not.toBe(GENERIC_AUTH_ERROR);
    }
    expect(getAuthErrorMessage({ code: 'invalid_credentials' })).toBe(
      'E-mail ou senha incorretos.',
    );
    expect(getAuthErrorMessage({ code: 'otp_expired' })).toMatch(/Código incorreto ou vencido/);
    expect(getAuthErrorMessage({ code: 'same_password' })).toMatch(/diferente da anterior/);
  });

  it('detects network failures', () => {
    expect(getAuthErrorMessage({ name: 'AuthRetryableFetchError', status: 0 })).toBe(
      NETWORK_AUTH_ERROR,
    );
    expect(getAuthErrorMessage({ status: 0 })).toBe(NETWORK_AUTH_ERROR);
    expect(getAuthErrorMessage(new TypeError('Network request failed'))).toBe(NETWORK_AUTH_ERROR);
  });

  it('reads rate limits, old token errors and server failures from the status', () => {
    expect(getAuthErrorMessage({ status: 429 })).toBe(MESSAGES_BY_CODE.over_request_rate_limit);
    expect(getAuthErrorMessage({ status: 403, message: 'Token has expired or is invalid' })).toBe(
      MESSAGES_BY_CODE.otp_expired,
    );
    expect(getAuthErrorMessage({ status: 502 })).toMatch(/servidor/);
  });

  it('falls back to a generic message', () => {
    expect(getAuthErrorMessage({ code: 'something_new' })).toBe(GENERIC_AUTH_ERROR);
    expect(getAuthErrorMessage(null)).toBe(GENERIC_AUTH_ERROR);
    expect(getAuthErrorMessage('boom')).toBe(GENERIC_AUTH_ERROR);
  });

  it('exposes the error code', () => {
    expect(authErrorCode({ code: 'email_not_confirmed' })).toBe('email_not_confirmed');
    expect(authErrorCode(null)).toBeUndefined();
  });
});

describe('credentials', () => {
  it('normalizes e-mails (spaces, upper case)', () => {
    expect(normalizeEmail('  Ana@Thunder.App ')).toBe('ana@thunder.app');
    expect(hasErrors(validateEmail('  ANA@THUNDER.APP '))).toBe(false);
  });

  it('validates sign in fields', () => {
    expect(hasErrors(validateSignIn('ana@thunder.app', 'x'))).toBe(false);
    expect(validateSignIn('ana', '')).toEqual({
      email: 'Informe um e-mail válido.',
      password: 'Informe sua senha.',
    });
    expect(validateSignIn('', '')).toEqual({
      email: 'Informe um e-mail válido.',
      password: 'Informe sua senha.',
    });
  });

  it('requires 8+ char passwords that match on sign up and recovery', () => {
    expect(hasErrors(validateSignUp('ana@thunder.app', 'corrida123', 'corrida123'))).toBe(false);

    const errors = validateSignUp('ana@thunder.app', 'curta', 'outra');
    expect(errors.password).toMatch(/8 caracteres/);
    expect(errors.passwordConfirmation).toBe('As senhas não coincidem.');

    expect(validateNewPassword('corrida123', 'corrida124')).toEqual({
      passwordConfirmation: 'As senhas não coincidem.',
    });
  });

  it('keeps only the digits of a code and asks for all 6', () => {
    expect(normalizeCode(' 123 456 ')).toBe('123456');
    expect(normalizeCode('12-34-56-78')).toBe('123456');
    expect(validateCode('12345')).toEqual({ code: 'Digite os 6 números do código.' });
    expect(validateCode('123 456')).toEqual({});
  });

  it('drops one field error and keeps the others', () => {
    const errors: CredentialErrors = { email: 'a', password: 'b' };
    expect(withoutError(errors, 'email')).toEqual({ password: 'b' });
    expect(withoutError(errors, 'passwordConfirmation')).toBe(errors);
  });
});

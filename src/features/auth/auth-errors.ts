/**
 * Maps Supabase Auth errors to calm Portuguese messages.
 * Accepts a structural shape so it works with AuthError and plain objects (tests).
 */

type AuthErrorLike = {
  code?: string | undefined;
  name?: string | undefined;
  status?: number | undefined;
  message?: string | undefined;
};

const WRONG_CODE = 'Código incorreto ou vencido. Confira o e-mail ou peça um novo código.';
const SESSION_ENDED = 'Sua sessão terminou. Entre de novo.';

export const MESSAGES_BY_CODE: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_not_confirmed: 'Seu e-mail ainda não foi confirmado. Digite o código que enviamos.',
  user_already_exists: 'Já existe uma conta com este e-mail. Entre ou recupere a senha.',
  email_exists: 'Já existe uma conta com este e-mail. Entre ou recupere a senha.',
  weak_password: 'Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.',
  same_password: 'A nova senha precisa ser diferente da anterior.',
  email_address_invalid: 'E-mail inválido.',
  email_address_not_authorized: 'Não foi possível enviar e-mail para este endereço.',
  signup_disabled: 'Novos cadastros estão temporariamente desativados.',
  email_provider_disabled: 'Entrar com e-mail está temporariamente desativado.',
  user_banned: 'Esta conta está suspensa. Fale com o suporte.',
  user_not_found: 'Não encontramos uma conta com este e-mail.',
  otp_expired: WRONG_CODE,
  otp_disabled: 'Códigos por e-mail estão desativados no momento.',
  bad_jwt: SESSION_ENDED,
  invalid_jwt: SESSION_ENDED,
  session_expired: SESSION_ENDED,
  session_not_found: SESSION_ENDED,
  refresh_token_not_found: SESSION_ENDED,
  refresh_token_already_used: SESSION_ENDED,
  reauthentication_needed: 'Por segurança, entre de novo antes de trocar a senha.',
  over_request_rate_limit: 'Muitas tentativas. Aguarde um pouco e tente de novo.',
  over_email_send_rate_limit: 'Muitos e-mails enviados. Aguarde alguns minutos e tente de novo.',
  request_timeout: 'O servidor demorou para responder. Tente de novo.',
  validation_failed: 'Confira os dados informados e tente de novo.',
};

export const GENERIC_AUTH_ERROR = 'Algo deu errado. Tente de novo.';
export const NETWORK_AUTH_ERROR = 'Sem conexão com o servidor. Verifique sua internet.';

export function authErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  return (error as AuthErrorLike).code;
}

export function getAuthErrorMessage(error: unknown): string {
  if (!error || typeof error !== 'object') return GENERIC_AUTH_ERROR;

  const { code, name, status, message } = error as AuthErrorLike;

  if (code && MESSAGES_BY_CODE[code]) return MESSAGES_BY_CODE[code];
  if (
    name === 'AuthRetryableFetchError' ||
    status === 0 ||
    (name === 'TypeError' && /network/i.test(message ?? ''))
  ) {
    return NETWORK_AUTH_ERROR;
  }
  if (status === 429) return MESSAGES_BY_CODE.over_request_rate_limit ?? GENERIC_AUTH_ERROR;
  // Older servers answer a wrong or used code with a 403 and no code.
  if (status === 403 && /token/i.test(message ?? '')) return WRONG_CODE;
  if (status !== undefined && status >= 500)
    return 'O servidor está com problemas. Tente de novo em instantes.';

  return GENERIC_AUTH_ERROR;
}

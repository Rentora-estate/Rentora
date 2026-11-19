import type { AxiosError } from 'axios';

export const USER_TOKEN_KEY = 'rentora_token';
export const AUTH_FAILURE_EVENT = 'rentora:auth-failure';

export type AuthFailureKind = 'session-ended' | 'account-blocked';

type ErrorPayload = { message?: string | string[] };

function errorMessage(error: unknown) {
  const message = (error as AxiosError<ErrorPayload>)?.response?.data?.message;
  return Array.isArray(message) ? message[0] || '' : message || '';
}

export function getAuthFailureKind(error: unknown): AuthFailureKind | null {
  const axiosError = error as AxiosError<ErrorPayload>;
  const status = axiosError.response?.status;
  const message = errorMessage(error).toLowerCase();

  if (status === 401 && message.includes('your account has been blocked'))
    return 'account-blocked';
  if (
    status === 403 &&
    (message.includes('permanently banned') ||
      message.includes('навсегда заблокирован') ||
      message.includes('մշտապես արգելափակված'))
  )
    return 'account-blocked';
  if (status === 401) return 'session-ended';
  return null;
}

export function clearUserSession() {
  if (typeof window !== 'undefined') localStorage.removeItem(USER_TOKEN_KEY);
}

export function getUserToken(): string | null {
  if (typeof window === 'undefined') return null;

  const token = localStorage.getItem(USER_TOKEN_KEY)?.trim();
  return token || null;
}

export function setUserToken(token: string) {
  if (typeof window === 'undefined') return;

  const normalizedToken = token.trim();
  if (!normalizedToken) {
    throw new Error('Authentication token is missing');
  }

  localStorage.setItem(USER_TOKEN_KEY, normalizedToken);
}

export function isCurrentUserToken(expectedToken: string): boolean {
  return getUserToken() === expectedToken;
}

export function authFailureBelongsToSession(
  authorizationHeader: unknown,
  currentToken: string | null,
): boolean {
  if (!currentToken || typeof authorizationHeader !== 'string') return false;
  if (!authorizationHeader.startsWith('Bearer ')) return false;

  return authorizationHeader.slice(7).trim() === currentToken;
}

export function emitAuthFailure(kind: AuthFailureKind) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<AuthFailureKind>(AUTH_FAILURE_EVENT, { detail: kind }),
  );
}

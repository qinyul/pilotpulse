import type { AuthUser } from './api';

const TOKEN_KEY = 'pilotpulse_access_token';
const USER_KEY = 'pilotpulse_user';

export function saveSession(accessToken: string, user: AuthUser): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_KEY, accessToken);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function loadSession(): { accessToken: string; user: AuthUser } | null {
  if (typeof window === 'undefined') return null;
  const accessToken = window.localStorage.getItem(TOKEN_KEY);
  const rawUser = window.localStorage.getItem(USER_KEY);
  if (!accessToken || !rawUser) return null;

  try {
    return {
      accessToken,
      user: JSON.parse(rawUser) as AuthUser,
    };
  } catch {
    clearSession();
    return null;
  }
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

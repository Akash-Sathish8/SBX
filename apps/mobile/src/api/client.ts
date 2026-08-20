import { authClient } from '@/auth/authClient';
import { absUrl } from './config';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// One deterministic auth path: the Better Auth expo plugin keeps the session
// cookie in SecureStore, and we attach it explicitly on every request rather
// than trusting iOS's implicit cookie jar.
export async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  const cookie = authClient.getCookie();
  if (cookie) headers.cookie = cookie;

  const res = await fetch(absUrl(path), { ...init, headers });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    // non-JSON body (e.g. HTML error page) — fall through to status check
  }
  if (!res.ok || json?.ok === false) {
    throw new ApiError(json?.error || `Request failed (${res.status})`, res.status);
  }
  return json as T;
}

// Convenience for the standard { ok, data } envelope.
export async function apiData<T>(path: string, init?: RequestInit): Promise<T> {
  const json = await apiFetch<{ ok: true; data: T }>(path, init);
  return json.data;
}

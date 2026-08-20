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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // non-JSON body (e.g. HTML error page) — fall through to status check
  }
  // Not every body is the { ok, error } envelope (/data/*.json is a plain
  // array/record), so narrow before reading either field off it.
  const body = isRecord(json) ? json : null;
  if (!res.ok || body?.ok === false) {
    const message = typeof body?.error === 'string' && body.error ? body.error : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return json as T;
}

// Convenience for the standard { ok, data } envelope.
export async function apiData<T>(path: string, init?: RequestInit): Promise<T> {
  const json = await apiFetch<{ ok: true; data: T }>(path, init);
  return json.data;
}

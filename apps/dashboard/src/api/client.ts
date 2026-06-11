/**
 * Thin fetch client for the AnnounceIt API worker.
 *
 * Base URL comes from `VITE_API_BASE_URL`. Auth: in production the caller's
 * Supabase access token is sent as a Bearer token (wired by WP-06). In dev, a
 * `X-Dev-User-Id` header (from `VITE_DEV_USER_ID`) lets the Billing UI work
 * against the API before real auth exists; the API only honours it when
 * ALLOW_DEV_AUTH is enabled there.
 */
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8787';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  // TODO(WP-06): attach `Authorization: Bearer <supabase access token>` from session.
  if (import.meta.env.DEV && import.meta.env.VITE_DEV_USER_ID) {
    headers['X-Dev-User-Id'] = import.meta.env.VITE_DEV_USER_ID;
  }
  return headers;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // non-JSON error body; keep default message
    }
    throw new ApiError(message, res.status);
  }
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

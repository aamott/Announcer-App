/**
 * Thin fetch client for the AnnounceIt API worker.
 *
 * Base URL comes from `VITE_API_BASE_URL`. Auth uses the current Supabase
 * session as a Bearer token. In dev only, `X-Dev-User-Id` (from
 * `VITE_DEV_USER_ID`) is a fallback when no usable session exists; the API only
 * honours it when ALLOW_DEV_AUTH is enabled there.
 */
import { getDashboardSupabase } from '../auth/supabaseClient.js';

function apiBaseUrl(): string {
  // Hosted environment variables are operator input: a trailing slash must not
  // turn every API route into an unrouted double-slash URL.
  const configured = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8787';
  let end = configured.length;
  while (end > 0 && configured.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return configured.slice(0, end);
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Resolves request authentication without persisting tokens locally.
 *
 * `supabase.auth.getSession()` owns loading and refreshing the persisted session.
 * A real Bearer token always wins over the development identity fallback; this
 * matters because the API worker accepts the dev header before Bearer auth when
 * its dev bypass is enabled.
 */
async function authHeaders(): Promise<Record<string, string>> {
  const supabase = getDashboardSupabase();
  let sessionError: string | null = null;

  if (supabase) {
    try {
      const { data, error } = await supabase.auth.getSession();
      const accessToken = error ? null : data.session?.access_token;
      if (accessToken) return { Authorization: `Bearer ${accessToken}` };
      if (error) sessionError = error.message;
    } catch (error: unknown) {
      sessionError = error instanceof Error ? error.message : 'Unknown session error';
    }
  }

  // This bypass is deliberately compile-time gated to non-production builds.
  if (import.meta.env.DEV && import.meta.env.VITE_DEV_USER_ID) {
    return { 'X-Dev-User-Id': import.meta.env.VITE_DEV_USER_ID };
  }

  const detail = sessionError ? ` Session refresh failed: ${sessionError}.` : '';
  throw new ApiError(
    `Authentication is required to use the AnnounceIt API. Sign in and try again.${detail}`,
    401,
  );
}

/** Uses a token when available for public invitation review and decline. */
async function optionalAuthHeaders(): Promise<Record<string, string>> {
  try {
    return await authHeaders();
  } catch {
    return {};
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  optionalAuth = false,
): Promise<T> {
  const authorization = optionalAuth ? await optionalAuthHeaders() : await authHeaders();
  const res = await fetch(`${apiBaseUrl()}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...authorization },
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
  getOptionalAuth: <T>(path: string) => request<T>('GET', path, undefined, true),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  postOptionalAuth: <T>(path: string, body?: unknown) => request<T>('POST', path, body, true),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

/**
 * Admin lookup API client (WP-13).
 *
 * Calls `GET /admin/lookup?q=<query>` on the API worker with the current
 * session's bearer token. The server enforces `is_admin`; the client just
 * passes the query through.
 */
import type { AdminLookupResponse } from '@announceit/types';

const API_URL = (import.meta.env['VITE_API_URL'] as string | undefined) ?? 'http://localhost:8787';

export async function adminLookup(
  query: string,
  accessToken: string,
): Promise<AdminLookupResponse> {
  const url = `${API_URL}/admin/lookup?q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new AdminLookupError(body.error ?? `Lookup failed (${res.status})`, res.status);
  }
  return (await res.json()) as AdminLookupResponse;
}

export class AdminLookupError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AdminLookupError';
  }
}

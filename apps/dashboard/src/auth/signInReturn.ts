const key = 'announceit-agent-consent';
const consentPath = /^\/agent\/authorize\?intent=[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

/** Preserve this one internal return URL across Google's existing /overview callback. */
export function rememberAgentConsent(path: string): void {
  try {
    if (consentPath.test(path)) sessionStorage.setItem(key, `${Date.now()}|${path}`);
    else sessionStorage.removeItem(key);
  } catch {
    // Restricted browser storage still permits normal sign-in.
  }
}

export function takeAgentConsent(): string | undefined {
  try {
    const value = sessionStorage.getItem(key);
    if (!value) return undefined;
    sessionStorage.removeItem(key);
    const [since, path] = value.split('|');
    return path && consentPath.test(path) && Date.now() - Number(since) < 600_000
      ? path
      : undefined;
  } catch {
    return undefined;
  }
}

/** Both the sign-in handler and auth guard must resume the same in-app route. */
export function signInDestination(state: unknown): string {
  const from = state && typeof state === 'object' && 'from' in state ? state.from : undefined;
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//'))
    return '/overview';
  const base = 'https://dashboard.invalid';
  try {
    return new URL(from, base).origin === base ? from : '/overview';
  } catch {
    return '/overview';
  }
}

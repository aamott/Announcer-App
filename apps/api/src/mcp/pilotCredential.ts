const tokenPattern = /^Bearer (ait_dev_([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\.([\w-]{43}))$/;
const encoder = new TextEncoder();

export interface PilotCredential {
  readonly id: string;
  readonly hash: string;
}

async function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

/** Used by the operator smoke runner and the Worker so the signing format stays in sync. */
export async function mintPilotBearer(id: string, secret: string): Promise<string> {
  const key = await signingKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(id));
  const bytes = new Uint8Array(signature);
  return `ait_dev_${id}.${btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=$/, '')}`;
}

export async function pilotBearerHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Reject unknown credentials at the edge before they can cause a database request. */
export async function verifyPilotCredential(
  authorization: string | null,
  secret: string,
): Promise<PilotCredential | null> {
  const match = authorization?.match(tokenPattern);
  const token = match?.[1];
  const id = match?.[2];
  const encoded = match?.[3];
  if (!token || !id || !encoded) return null;
  const signature = Uint8Array.from(
    atob(encoded.replaceAll('-', '+').replaceAll('_', '/') + '='),
    (c) => c.charCodeAt(0),
  );
  const key = await signingKey(secret);
  if (!(await crypto.subtle.verify('HMAC', key, signature, encoder.encode(id)))) return null;
  return { id, hash: await pilotBearerHash(token) };
}

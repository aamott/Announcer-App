/**
 * Bounded request-body readers shared by the JSON API routes and the Stripe
 * webhook. Bodies are streamed chunk-by-chunk with a hard byte cap so a
 * spoofed `Content-Length` header can never bypass the limit.
 */

export class PayloadTooLargeError extends Error {
  readonly status = 413;
  constructor() {
    super('Request body is too large.');
    this.name = 'PayloadTooLargeError';
  }
}

export class BodyReadError extends Error {
  constructor() {
    super('Could not read the request body.');
    this.name = 'BodyReadError';
  }
}

/**
 * Reads the request body as text, throwing {@link PayloadTooLargeError} once
 * more than `maxBytes` have arrived. Any other stream failure surfaces as
 * {@link BodyReadError}; a `reader.cancel()` rejection never masks the 413.
 */
export async function readBoundedText(request: Request, maxBytes: number): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return request.text();

  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new PayloadTooLargeError();
      }
      chunks.push(value);
    }
  } catch (err) {
    if (err instanceof PayloadTooLargeError) throw err;
    throw new BodyReadError();
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

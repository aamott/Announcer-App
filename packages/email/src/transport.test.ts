import { describe, expect, it } from 'vitest';
import {
  NoopTransport,
  ResendTransport,
  isEmailConfigured,
  transportFromEnv,
  type FetchLike,
} from './transport.js';
import { EmailConfigError, EmailSendError } from './types.js';

const message = {
  to: 'a@example.com',
  subject: 'Hi',
  html: '<p>Hi</p>',
  text: 'Hi',
};

/** Builds a fake `fetch` returning the given status/body and capturing the call. */
function fakeFetch(
  status: number,
  body: unknown,
): { fetchImpl: FetchLike; calls: Array<{ url: string; init: RequestInit }> } {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  };
  return { fetchImpl, calls };
}

describe('ResendTransport', () => {
  it('throws EmailConfigError when constructed without an api key or from', () => {
    expect(() => new ResendTransport({ apiKey: '', from: 'x@y.com' })).toThrow(EmailConfigError);
    expect(() => new ResendTransport({ apiKey: 'k', from: '' })).toThrow(EmailConfigError);
  });

  it('POSTs to Resend with auth + default from and returns the message id', async () => {
    const { fetchImpl, calls } = fakeFetch(200, { id: 'resend_123' });
    const transport = new ResendTransport({
      apiKey: 'key_test',
      from: 'noreply@announceit.com',
      fetchImpl,
    });

    const result = await transport.send({ ...message, idempotencyKey: 'notification/test-row' });

    expect(result).toEqual({ id: 'resend_123', provider: 'resend' });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://api.resend.com/emails');
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer key_test');
    expect(headers['Idempotency-Key']).toBe('notification/test-row');
    const sentBody = JSON.parse(calls[0]?.init.body as string);
    expect(sentBody.from).toBe('noreply@announceit.com');
    expect(sentBody.to).toBe('a@example.com');
  });

  it('throws EmailSendError on a non-2xx response with the status', async () => {
    const { fetchImpl } = fakeFetch(422, { message: 'invalid' });
    const transport = new ResendTransport({ apiKey: 'k', from: 'x@y.com', fetchImpl });
    await expect(transport.send(message)).rejects.toMatchObject({
      name: 'EmailSendError',
      status: 422,
    });
  });

  it('wraps a network error as a (retryable) EmailSendError', async () => {
    const fetchImpl: FetchLike = async () => {
      throw new Error('ECONNRESET');
    };
    const transport = new ResendTransport({ apiKey: 'k', from: 'x@y.com', fetchImpl });
    await expect(transport.send(message)).rejects.toBeInstanceOf(EmailSendError);
  });
});

describe('NoopTransport', () => {
  it('reports the noop provider and sends nothing', async () => {
    const result = await new NoopTransport().send(message);
    expect(result).toEqual({ id: null, provider: 'noop' });
  });
});

describe('transportFromEnv / isEmailConfigured', () => {
  it('returns a NoopTransport when credentials are missing', () => {
    expect(transportFromEnv({})).toBeInstanceOf(NoopTransport);
    expect(transportFromEnv({ RESEND_API_KEY: 'k' })).toBeInstanceOf(NoopTransport);
    expect(transportFromEnv({ EMAIL_FROM: 'x@y.com' })).toBeInstanceOf(NoopTransport);
    expect(isEmailConfigured({})).toBe(false);
  });

  it('returns a ResendTransport when both credentials are present', () => {
    const env = { RESEND_API_KEY: 'k', EMAIL_FROM: 'x@y.com' };
    expect(transportFromEnv(env)).toBeInstanceOf(ResendTransport);
    expect(isEmailConfigured(env)).toBe(true);
  });
});

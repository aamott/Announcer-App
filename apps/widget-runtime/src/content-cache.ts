import type { WidgetRuntimePayload } from '@announceit/types';
import type { Env } from './env.js';
import type { WidgetRow } from './supabase.js';
import { nextWidgetContentTransition } from './supabase.js';

const MAX_SNAPSHOT_SECONDS = 300;

interface Snapshot {
  readonly validUntil: number;
  readonly payload: WidgetRuntimePayload;
}

function withFreshTtl(payload: WidgetRuntimePayload, validUntil: number): WidgetRuntimePayload {
  const remaining = Math.max(0, Math.floor((validUntil - Date.now()) / 1_000));
  return { ...payload, cacheTtlSeconds: Math.min(payload.cacheTtlSeconds, remaining) };
}

async function readSnapshot(cache: Cache, key: string): Promise<Snapshot | undefined> {
  try {
    const response = await cache.match(key);
    return response ? await response.json<Snapshot>() : undefined;
  } catch {
    // The uncached runtime path is available during cache errors.
    return undefined;
  }
}

/** Cache rendered content after the live lifecycle and billing checks have passed. */
export async function loadCachedWidgetContent(
  origin: string,
  env: Env,
  ctx: ExecutionContext,
  widget: WidgetRow,
  load: () => Promise<WidgetRuntimePayload>,
): Promise<WidgetRuntimePayload> {
  const version = env.CF_VERSION_METADATA?.id;
  if (!globalThis.caches || !version || !widget.content_revision) return load();
  const cache = await globalThis.caches.open('announceit-content').catch(() => undefined);
  if (!cache) return load();

  const key = `${origin}/_content/${encodeURIComponent(widget.id)}/${encodeURIComponent(widget.content_revision)}/${encodeURIComponent(version)}`;
  const snapshot = await readSnapshot(cache, key);
  if (snapshot && snapshot.validUntil > Date.now()) {
    return withFreshTtl(snapshot.payload, snapshot.validUntil);
  }

  const started = Date.now();
  const [payload, next] = await Promise.all([
    load(),
    widget.type === 'callout'
      ? null
      : nextWidgetContentTransition(env, widget.id, new Date(started).toISOString()).catch(
          () => undefined,
        ),
  ]);
  if (next === undefined) return payload;
  const ceiling = started + MAX_SNAPSHOT_SECONDS * 1_000;
  const validUntil = next === null ? ceiling : Math.min(ceiling, Date.parse(next));
  const seconds = Math.floor((validUntil - Date.now()) / 1_000);
  if (seconds > 0) {
    const body: Snapshot = { validUntil, payload };
    ctx.waitUntil(
      cache
        .put(
          key,
          Response.json(body, {
            headers: { 'Cache-Control': `public, max-age=${seconds}` },
          }),
        )
        .catch(() => undefined),
    );
  }
  return withFreshTtl(payload, validUntil);
}

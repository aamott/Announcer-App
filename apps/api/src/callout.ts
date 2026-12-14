import { parseCalloutContent, type WidgetConfig } from '@announceit/types';
import type { Env } from './env.js';
import { createPostgrestClient } from './postgrest.js';

export async function saveWidgetCallout(
  env: Env,
  widgetId: string,
  actorId: string,
  input: unknown,
) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(widgetId)) {
    return { status: 404, body: { error: 'Callout unavailable.' } };
  }
  const content = parseCalloutContent(input);
  if (!content) {
    return {
      status: 400,
      body: { error: 'Check the text lengths and use an HTTP or HTTPS URL with a link label.' },
    };
  }
  const result = await createPostgrestClient(env).request(
    'rpc/save_widget_callout',
    'saveWidgetCallout',
    {
      method: 'POST',
      body: JSON.stringify({ p_widget_id: widgetId, p_actor: actorId, p_content: content }),
    },
  );
  const saved = (await result.json()) as { config: WidgetConfig; updatedAt: string } | null;
  return saved
    ? { status: 200, body: saved }
    : { status: 404, body: { error: 'Callout unavailable.' } };
}

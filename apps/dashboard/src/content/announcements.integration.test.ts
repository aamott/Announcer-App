/// <reference types="node" />
/**
 * Announcement CRUD integration test (WP-08) against the real (test) Supabase
 * project.
 *
 * Exercises the data-access helpers in `@announceit/api-client` end-to-end with
 * an authenticated anon session, proving the `announcements_write` RLS policy
 * lets an owner create / read / filter / update / delete announcements on their
 * own widget. Provisions a throwaway, email-confirmed user via the admin API
 * (matching the WP-06/07 pattern) and cleans it up afterwards.
 *
 * Skips automatically when the Supabase env is absent so offline runs stay green.
 * Run with `npm run verify:content` (or `npm run verify:auth`, which includes all
 * dashboard *.integration.test.ts files).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  createAnnouncement,
  createWidget,
  deleteAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from '@announceit/api-client';

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasEnv = Boolean(url && anonKey && serviceKey);
const run = describe.skipIf(!hasEnv);

run('Announcement CRUD via Supabase (RLS-enforced)', () => {
  let admin: SupabaseClient;
  let anon: SupabaseClient;
  let userId: string;
  let widgetId: string;

  const email = `wp08.content.${Date.now()}.${crypto.randomUUID().slice(0, 8)}@example.test`;
  const password = 'Sup3r-Secret-Pw!';

  beforeAll(async () => {
    admin = createClient(url as string, serviceKey as string, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    anon = createClient(url as string, anonKey as string, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    expect(error).toBeNull();
    userId = data.user?.id as string;
    const signIn = await anon.auth.signInWithPassword({ email, password });
    expect(signIn.error).toBeNull();

    const widget = await createWidget(anon, { ownerId: userId, name: 'Integration feed' });
    widgetId = widget.id;
  });

  afterAll(async () => {
    // Browser hard delete is retired (migration 0009); cleanup uses the
    // service role, which cascades to announcements.
    if (widgetId) await admin.from('widgets').delete().eq('id', widgetId);
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it('creates, lists, filters, updates, and deletes announcements', async () => {
    expect(await listAnnouncements(anon, widgetId)).toHaveLength(0);

    const first = await createAnnouncement(anon, {
      widgetId,
      title: 'Hello world',
      content: 'Our first announcement.',
    });
    expect(first.published).toBe(true); // schema default; no drafts in Phase 1
    expect(first.sortOrder).toBe(0);

    await createAnnouncement(anon, {
      widgetId,
      title: 'Draft-style hidden item',
      content: 'Not visible yet.',
      published: false,
      sortOrder: 1,
    });

    const all = await listAnnouncements(anon, widgetId);
    expect(all).toHaveLength(2);
    // Cross-widget listing (no filter) also sees them.
    expect((await listAnnouncements(anon)).length).toBeGreaterThanOrEqual(2);

    const originalRevision = first.revision ?? null;
    const updated = await updateAnnouncement(
      anon,
      first.id,
      { title: 'Hello (edited)' },
      originalRevision,
    );
    await expect(
      updateAnnouncement(anon, first.id, { published: false }, originalRevision),
    ).rejects.toMatchObject({
      name: 'AnnouncementConflictError',
    });
    expect(updated.title).toBe('Hello (edited)');

    await deleteAnnouncement(anon, first.id);
    expect(await listAnnouncements(anon, widgetId)).toHaveLength(1);
  });
});

/**
 * Typed wrapper around Supabase Auth + the profile/subscription tables for the
 * dashboard. Components call these helpers instead of touching the Supabase
 * client directly, keeping auth side effects in one tested module.
 *
 * Authentication methods (email/password, Google SSO, reset) accept an optional
 * Turnstile `captchaToken`; WP-15 supplies it via {@link TurnstileSlot}. The
 * token is forwarded to Supabase when present and tolerated when absent (dev).
 *
 * All authorization is still enforced server-side (RLS); these helpers only
 * drive the client experience.
 */
import type { Session, SupabaseClient, User as SupabaseAuthUser } from '@supabase/supabase-js';
import type { Tier, User } from '@announceit/types';
import { TIERS } from '@announceit/types';
import { getDashboardSupabase, authRedirectUrl } from './supabaseClient.js';

/** Resolved client state used by the session provider after a sign-in. */
export interface ResolvedSession {
  readonly user: User;
  readonly tier: Tier;
  readonly emailVerified: boolean;
}

export interface SignUpParams {
  readonly email: string;
  readonly password: string;
  readonly displayName?: string;
  readonly captchaToken?: string;
}

export interface SignInParams {
  readonly email: string;
  readonly password: string;
  readonly captchaToken?: string;
}

/** Returns the configured client or throws a clear error for action handlers. */
function requireClient(): SupabaseClient {
  const client = getDashboardSupabase();
  if (!client) {
    throw new Error(
      'Authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    );
  }
  return client;
}

/**
 * Maps a Supabase Auth user onto the shared `User` domain model.
 *
 * `emailVerified` is derived from `email_confirmed_at`, the authoritative
 * verification signal (the mirrored `public.users.email_verified` column is kept
 * in sync by a DB trigger but is not trusted here).
 */
export function mapSupabaseUser(u: SupabaseAuthUser): User {
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  // Metadata is user-influenced JSON: narrow to real strings instead of
  // casting, so a non-string value can never reach the domain model.
  const stringMeta = (key: string): string | undefined => {
    const value = meta[key];
    return typeof value === 'string' ? value : undefined;
  };
  const displayName =
    stringMeta('display_name') ?? stringMeta('full_name') ?? stringMeta('name') ?? null;
  return {
    id: u.id,
    email: u.email ?? '',
    displayName,
    emailVerified: u.email_confirmed_at != null,
    createdAt: u.created_at,
  };
}

/** Reads the user's subscription tier, defaulting to `free` when unavailable. */
async function fetchTier(client: SupabaseClient, userId: string): Promise<Tier> {
  const { data, error } = await client
    .from('subscriptions')
    .select('tier')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return 'free';
  // Validate rather than cast: a malformed/legacy tier string in the row must
  // not flow into client quota logic as a bogus `Tier`.
  const raw: unknown = data.tier;
  return typeof raw === 'string' && (TIERS as readonly string[]).includes(raw)
    ? (raw as Tier)
    : 'free';
}

/**
 * Self-healing profile provisioning.
 *
 * The `on_auth_user_created` DB trigger creates the profile + free subscription
 * for every new auth user. This client-side fallback re-creates a missing row
 * (e.g. for accounts that predate the trigger) without clobbering existing data
 * — it relies on `ON CONFLICT DO NOTHING` via `ignoreDuplicates`.
 */
async function ensureProfile(client: SupabaseClient, user: User): Promise<void> {
  await client.from('users').upsert(
    {
      id: user.id,
      email: user.email,
      display_name: user.displayName,
      email_verified: user.emailVerified,
    },
    { onConflict: 'id', ignoreDuplicates: true },
  );
  await client
    .from('subscriptions')
    .upsert(
      { user_id: user.id, tier: 'free', status: 'active' },
      { onConflict: 'user_id', ignoreDuplicates: true },
    );
}

/** Builds the resolved session (user + tier) and self-heals the profile row. */
export async function resolveSession(
  client: SupabaseClient,
  session: Session,
): Promise<ResolvedSession> {
  const user = mapSupabaseUser(session.user);
  // Only verified users reach the app shell; provision lazily on first load.
  if (user.emailVerified) {
    try {
      await ensureProfile(client, user);
    } catch {
      // Non-fatal: the trigger is the primary path; surface nothing to the user.
    }
  }
  const tier = user.emailVerified ? await fetchTier(client, user.id) : 'free';
  return { user, tier, emailVerified: user.emailVerified };
}

/**
 * Registers a new account with email/password.
 *
 * @returns `needsVerification: true` when Supabase requires email confirmation
 *   before a session is issued (the Phase 1 default — verification is required).
 */
export async function signUpWithPassword(
  params: SignUpParams,
): Promise<{ needsVerification: boolean }> {
  const client = requireClient();
  const emailRedirectTo = authRedirectUrl('/signin');
  const options: {
    data?: Record<string, string>;
    emailRedirectTo?: string;
    captchaToken?: string;
  } = {};
  if (params.displayName) options.data = { display_name: params.displayName };
  if (emailRedirectTo) options.emailRedirectTo = emailRedirectTo;
  if (params.captchaToken) options.captchaToken = params.captchaToken;

  const { data, error } = await client.auth.signUp({
    email: params.email,
    password: params.password,
    options,
  });
  if (error) throw error;
  return { needsVerification: data.session === null };
}

/** Signs in with email/password. Throws on bad credentials or unverified email. */
export async function signInWithPassword(params: SignInParams): Promise<void> {
  const client = requireClient();
  const credentials: {
    email: string;
    password: string;
    options?: { captchaToken: string };
  } = { email: params.email, password: params.password };
  if (params.captchaToken) credentials.options = { captchaToken: params.captchaToken };

  const { error } = await client.auth.signInWithPassword(credentials);
  if (error) throw error;
}

/** Starts the Google SSO redirect flow. Returns to the app shell on success. */
export async function signInWithGoogle(): Promise<void> {
  const client = requireClient();
  const redirectTo = authRedirectUrl('/overview');
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: redirectTo ? { redirectTo } : {},
  });
  if (error) throw error;
}

/** Sends a password-reset email that links back to the update-password screen. */
export async function requestPasswordReset(email: string, captchaToken?: string): Promise<void> {
  const client = requireClient();
  const redirectTo = authRedirectUrl('/update-password');
  const options: { redirectTo?: string; captchaToken?: string } = {};
  if (redirectTo) options.redirectTo = redirectTo;
  if (captchaToken) options.captchaToken = captchaToken;

  const { error } = await client.auth.resetPasswordForEmail(email, options);
  if (error) throw error;
}

/** Updates the signed-in (recovery-session) user's password. */
export async function updatePassword(newPassword: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

/** Re-sends the signup verification email. */
export async function resendVerification(email: string, captchaToken?: string): Promise<void> {
  const client = requireClient();
  const emailRedirectTo = authRedirectUrl('/signin');
  const options: { emailRedirectTo?: string; captchaToken?: string } = {};
  if (emailRedirectTo) options.emailRedirectTo = emailRedirectTo;
  if (captchaToken) options.captchaToken = captchaToken;

  const { error } = await client.auth.resend({ type: 'signup', email, options });
  if (error) throw error;
}

/** Signs the current user out. No-op when auth is not configured. */
export async function signOut(): Promise<void> {
  const client = getDashboardSupabase();
  if (!client) return;
  await client.auth.signOut();
}

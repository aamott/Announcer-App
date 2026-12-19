/**
 * Core domain models. These mirror the database tables defined in
 * `plans/features/database.md` and the Supabase migrations under `supabase/`.
 *
 * Field names use camelCase in TypeScript; the data-access layer in
 * `@announceit/api-client` is responsible for mapping to/from snake_case columns.
 */
import type { Role } from './roles.js';
import type { Tier } from './tiers.js';

/** ISO-8601 timestamp string (UTC). */
export type IsoTimestamp = string;

export type WidgetType = 'announcement' | 'callout' | 'blog' | 'faq';

/**
 * Customer-facing lifecycle state of a widget.
 *
 * - `active` — served by the runtime (subject to billing restricted state).
 * - `draft` — managed in the dashboard but renders nothing publicly.
 * - `archived` — user-restorable retirement; renders a generic public
 *   unavailable state. Never served, never billable.
 *
 * Deletion is NOT a status: it is the `deletedAt` soft-delete tombstone,
 * which preserves usage/billing/audit history and requires operator help to
 * restore. Browser clients can never write lifecycle columns directly;
 * transitions go through the API worker and are owner-only.
 */
export type WidgetStatus = 'active' | 'draft' | 'archived';

/** Valid customer lifecycle transition actions (API worker contract). */
export type WidgetLifecycleAction = 'activate' | 'draft' | 'archive' | 'delete';

/** A registered account holder. */
export interface User {
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly emailVerified: boolean;
  readonly createdAt: IsoTimestamp;
}

/**
 * Visual + behavioral configuration for a widget.
 *
 * Persisted configuration edited via the Widget Designer (WP-16) and rendered
 * by the widget runtime. See `plans/features/database.md`.
 */
export interface WidgetConfig {
  /** Identifier of a built-in theme (e.g. 'default'). */
  readonly themeId: string;
  /** Design token overrides (colors, typography). */
  readonly tokens: Record<string, string>;
  /** Raw custom CSS applied by the runtime. */
  readonly customCss: string | null;
  /**
   * Optional owner-authored copy for the public spending-cap state.
   *
   * Missing values are treated as `null` so widgets saved before this field was
   * introduced continue to disappear when restricted.
   */
  readonly restrictedMessage?: string | null;
  /** Exact embedding domains controlled by the owner. An empty list leaves included views open. */
  readonly allowedDomains?: readonly string[];
  /** Inline content for a Callout, saved separately from appearance settings. */
  readonly callout?: CalloutContent;
  /**
   * Legacy maximum number of feed entries. Valid values migrate into
   * `includeUpTo`; this remains for backward compatibility with existing rows.
   */
  readonly maxItems: number | null;
  /** Stage-1 embed placement. Only `inline` is currently served. */
  readonly placement?: string | null;
  /** Type-aware visual layout preset id. */
  readonly layout?: string | null;
  /** Maximum feed entries included in the public payload after validation. */
  readonly includeUpTo?: number | null;
  /** Layout-dependent number of entries visible at one time. */
  readonly visibleAtOnce?: number | null;
  /** Advanced browsing rotation; always opt-in and never the only navigation. */
  readonly autoRotate?: boolean | null;
  /** Auto-rotate cadence in seconds when `autoRotate` is enabled. */
  readonly autoRotateSeconds?: number | null;
}

export interface CalloutContent {
  readonly heading: string;
  readonly body: string;
  readonly linkLabel: string;
  readonly linkUrl: string;
}

export interface Widget {
  readonly id: string;
  readonly ownerId: string;
  readonly type: WidgetType;
  readonly name: string;
  readonly config: WidgetConfig;
  /** Lifecycle state. Defaults to 'active' for rows predating lifecycle. */
  readonly status: WidgetStatus;
  /** Soft-delete tombstone; `null` while the widget is live. */
  readonly deletedAt: IsoTimestamp | null;
  /**
   * First time the runtime served a real active payload to a request appearing
   * browser/embed-originated; `null` when no such serve is recorded. This is
   * onboarding evidence only, not proof of installation/rendering on a page.
   */
  readonly firstServedAt: IsoTimestamp | null;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

export interface Announcement {
  readonly id: string;
  /** Database-owned edit revision. Older entries acquire one on their next save. */
  readonly revision?: string;
  readonly agentConnectionName?: string;
  readonly widgetId: string;
  readonly title: string;
  readonly content: string;
  /**
   * Draft-vs-live INTENT flag. Effective serving is derived:
   * `published` AND now within [`startsAt`, `endsAt`).
   */
  readonly published: boolean;
  /**
   * Optional scheduling window start (half-open, inclusive). `null` means
   * "started": a published announcement with no start is live immediately.
   */
  readonly startsAt: IsoTimestamp | null;
  /**
   * Optional scheduling window end (half-open, exclusive). `null` means no
   * automatic end. When both bounds are set, `endsAt` must be after
   * `startsAt` (enforced by the database CHECK constraint and API validation).
   */
  readonly endsAt: IsoTimestamp | null;
  /** Manual ordering within the widget feed; lower sorts first. */
  readonly sortOrder: number;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

/** Membership row linking a user to a widget with a role. */
export interface WidgetCollaborator {
  readonly id: string;
  readonly widgetId: string;
  readonly userId: string;
  readonly role: Role;
  /** Invitations are inactive until accepted (see auth/permissions doc). */
  readonly accepted: boolean;
  readonly invitedAt: IsoTimestamp;
  readonly acceptedAt: IsoTimestamp | null;
}

export type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'incomplete';

export interface Subscription {
  readonly id: string;
  readonly userId: string;
  readonly tier: Tier;
  readonly status: SubscriptionStatus;
  /** Stripe is the source of truth; this mirrors the Stripe subscription id. */
  readonly stripeSubscriptionId: string | null;
  readonly paygEnabled: boolean;
  /** User-defined monthly spend cap in cents (subscription + PAYG). */
  readonly spendingCapCents: number | null;
  readonly currentPeriodStart: IsoTimestamp;
  readonly currentPeriodEnd: IsoTimestamp;
}

/** A recorded widget view used for analytics and billing reporting. */
export interface UsageEvent {
  readonly id: string;
  readonly widgetId: string;
  readonly occurredAt: IsoTimestamp;
  readonly viewCount: number;
  /** Whether this usage has been reported to Stripe. */
  readonly billingReported: boolean;
}

export type AuditAction =
  | 'collaborator.added'
  | 'collaborator.removed'
  | 'collaborator.invited'
  | 'collaborator.invite_resent'
  | 'collaborator.invite_revoked'
  | 'collaborator.invite_declined'
  | 'ownership.transferred'
  | 'role.changed'
  | 'widget.shared'
  | 'billing.action'
  | 'widget.changed';

/** Immutable audit record. Never updated or deleted. */
export interface AuditLog {
  readonly id: string;
  readonly widgetId: string | null;
  /**
   * Null for token-only invitation transitions (e.g. decline) that have no
   * authenticated actor; `metadata` carries the honest recipient context.
   */
  readonly actorUserId: string | null;
  readonly action: AuditAction;
  readonly metadata: Record<string, unknown>;
  readonly createdAt: IsoTimestamp;
}

export type NotificationChannel = 'email' | 'dashboard';
export type NotificationStatus = 'pending' | 'sent' | 'failed';

export interface Notification {
  readonly id: string;
  /**
   * Null when the recipient has no account (invitation lifecycle emails);
   * `recipientEmail` always carries the delivery address.
   */
  readonly userId: string | null;
  /** Delivery address of the recipient, whether or not they have an account. */
  readonly recipientEmail: string | null;
  readonly channel: NotificationChannel;
  readonly kind: string;
  readonly status: NotificationStatus;
  readonly payload: Record<string, unknown>;
  readonly createdAt: IsoTimestamp;
  readonly sentAt: IsoTimestamp | null;
}

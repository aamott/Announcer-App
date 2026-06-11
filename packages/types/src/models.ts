/**
 * Core domain models. These mirror the database tables defined in
 * `plan docs/11_DATABASE_SCHEMA.md` and the Supabase migrations under `supabase/`.
 *
 * Field names use camelCase in TypeScript; the data-access layer in
 * `@announceit/api-client` is responsible for mapping to/from snake_case columns.
 */
import type { Role } from './roles.js';
import type { Tier } from './tiers.js';

/** ISO-8601 timestamp string (UTC). */
export type IsoTimestamp = string;

export type WidgetType = 'announcement';
// Future: 'blog' | 'changelog' | 'status' | 'newsletter' (Phase 2+).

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
 * The Widget Customizer UI (Design tab) is DEFERRED, but this typed contract is
 * persisted now so the runtime and the future customizer share a stable shape.
 * See `plan docs/PHASE_1_BUILD_PLAN.md` §5.
 */
export interface WidgetConfig {
  /** Identifier of a built-in theme (e.g. 'default'). Theme gallery is deferred. */
  readonly themeId: string;
  /** Design token overrides (colors, typography). Editing UI is deferred. */
  readonly tokens: Record<string, string>;
  /** Raw custom CSS applied by the runtime. Editing UI is deferred. */
  readonly customCss: string | null;
  /** Reserved for future custom HTML support. Not editable in Phase 1. */
  readonly customHtml: string | null;
}

export interface Widget {
  readonly id: string;
  readonly ownerId: string;
  readonly type: WidgetType;
  readonly name: string;
  readonly config: WidgetConfig;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

export interface Announcement {
  readonly id: string;
  readonly widgetId: string;
  readonly title: string;
  readonly content: string;
  /** Whether the announcement is currently served by the widget runtime. */
  readonly published: boolean;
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
  | 'ownership.transferred'
  | 'role.changed'
  | 'widget.shared'
  | 'billing.action'
  | 'widget.changed';

/** Immutable audit record. Never updated or deleted. */
export interface AuditLog {
  readonly id: string;
  readonly widgetId: string | null;
  readonly actorUserId: string;
  readonly action: AuditAction;
  readonly metadata: Record<string, unknown>;
  readonly createdAt: IsoTimestamp;
}

export type NotificationChannel = 'email' | 'dashboard';
export type NotificationStatus = 'pending' | 'sent' | 'failed';

export interface Notification {
  readonly id: string;
  readonly userId: string;
  readonly channel: NotificationChannel;
  readonly kind: string;
  readonly status: NotificationStatus;
  readonly payload: Record<string, unknown>;
  readonly createdAt: IsoTimestamp;
  readonly sentAt: IsoTimestamp | null;
}

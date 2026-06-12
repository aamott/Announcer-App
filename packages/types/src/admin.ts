/** Shared DTOs for the Phase 1 admin lookup surface. */
import type { IsoTimestamp, SubscriptionStatus } from './models.js';
import type { Tier } from './tiers.js';

export type AdminLookupKind = 'user' | 'widget' | 'subscription';

export interface AdminUserLookupResult {
  readonly kind: 'user';
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly emailVerified: boolean;
  readonly isAdmin: boolean;
  readonly createdAt: IsoTimestamp;
}

export interface AdminWidgetLookupResult {
  readonly kind: 'widget';
  readonly id: string;
  readonly ownerId: string;
  readonly ownerEmail: string | null;
  readonly name: string;
  readonly type: string;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

export interface AdminSubscriptionLookupResult {
  readonly kind: 'subscription';
  readonly id: string;
  readonly userId: string;
  readonly userEmail: string | null;
  readonly tier: Tier;
  readonly status: SubscriptionStatus;
  readonly stripeSubscriptionId: string | null;
  readonly stripeCustomerId: string | null;
  readonly paygEnabled: boolean;
  readonly spendingCapCents: number | null;
  readonly currentPeriodEnd: IsoTimestamp;
}

export type AdminLookupResult =
  | AdminUserLookupResult
  | AdminWidgetLookupResult
  | AdminSubscriptionLookupResult;

export interface AdminLookupResponse {
  readonly query: string;
  readonly results: readonly AdminLookupResult[];
}

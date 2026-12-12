/**
 * Pure needs-attention derivation for the established-account Overview
 * (`plan:overview-content-refresh`; ordering spec:
 * plans/ui-overhaul/03-overview-content.md).
 *
 * One pure function over ALREADY-LOADED account data — the widget list, the
 * cross-widget announcements list, and the owner's billing status — so the
 * Overview never pays N+1 widget fetches. Two anti-crying-wolf rules are
 * deliberate:
 *
 * - Billing enforcement fails OPEN: when billing data is absent, errored, or
 *   the user is not an owner, no cap item is ever produced. Product copy must
 *   not promise a hard cap (plans/features/billing.md).
 * - Aging work is surfaced only past explicit age thresholds: a never-served
 *   widget or a draft that is minutes old is normal work in progress, not a
 *   problem.
 *
 * Ordering is visitor-impact-first: hidden-at-cap widgets, then activation
 * blockers (never-served), then aging work (stale drafts).
 *
 * EXTENSION SEAM — pending invitations: `plan:collaboration-inbox` will supply
 * account-wide invitation data with Accept/Decline actions. The `invitations`
 * input and the `pending-invitation` kind exist so those items slot into the
 * ordering without reshaping this module; they must NEVER be fabricated from
 * widget-local membership data, so until that plan lands the input stays
 * empty and no invitation items are produced.
 */
import type { Announcement, Widget } from '@announceit/types';
import { announcementGroupOf, type GroupableAnnouncement } from '../content/announcementGroups.js';

/** How long an active widget may go unserved before it is an activation blocker. */
const NEVER_SERVED_ATTENTION_AGE_MS = 24 * 60 * 60 * 1000;

/** How long a draft may wait before it surfaces as aging work. */
const STALE_DRAFT_AGE_MS = 3 * 24 * 60 * 60 * 1000;

/** Maximum visible attention items; the rest collapse into an overflow count. */
export const ATTENTION_VISIBLE_LIMIT = 4;

type AttentionItemKind = 'spending-capped' | 'pending-invitation' | 'never-served' | 'stale-drafts';

export type AttentionSeverity = 'warning' | 'info' | 'neutral';

interface AttentionAction {
  readonly label: string;
  readonly href: string;
  readonly primary?: boolean;
}

export interface AttentionItem {
  /** Stable id for React keys; unique within one derivation. */
  readonly id: string;
  readonly kind: AttentionItemKind;
  readonly severity: AttentionSeverity;
  readonly title: string;
  readonly body: string;
  readonly actions: readonly AttentionAction[];
}

/** Minimal billing facts the derivation consumes. `null` means fail open. */
interface AttentionBillingInput {
  readonly billableUsageBlocked: boolean;
  readonly allowanceRestricted: boolean;
  readonly spendingCapBlocked: boolean;
}

/**
 * EXTENSION SEAM shape for `plan:collaboration-inbox`. Not produced today —
 * the account-wide invitation query does not exist yet.
 */
interface AttentionInvitationInput {
  readonly id: string;
  readonly widgetName: string;
  readonly inviterLabel: string;
}

export interface AttentionInput {
  readonly widgets: readonly Pick<
    Widget,
    'id' | 'name' | 'status' | 'firstServedAt' | 'createdAt'
  >[];
  readonly announcements: readonly (GroupableAnnouncement &
    Pick<Announcement, 'title' | 'widgetId' | 'updatedAt'>)[];
  /** Owner billing facts, or null when unknown/unavailable (fail open). */
  readonly billing: AttentionBillingInput | null;
  /** Reference instant, injected for deterministic tests. */
  readonly now: number;
  /** EXTENSION SEAM: always empty until `plan:collaboration-inbox` lands. */
  readonly invitations?: readonly AttentionInvitationInput[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function wholeDays(ageMs: number): number {
  return Math.max(1, Math.floor(ageMs / DAY_MS));
}

/**
 * Derives the prioritized attention list. Returns every item in priority
 * order — the caller caps visible items at {@link ATTENTION_VISIBLE_LIMIT}
 * and renders the remainder as an overflow count.
 */
export function deriveAttentionItems(input: AttentionInput): readonly AttentionItem[] {
  const items: AttentionItem[] = [];
  const widgetNameOf = new Map(input.widgets.map((widget) => [widget.id, widget.name]));

  // 1. Visitor impact: the account is over a serving boundary and active
  //    widgets may be hidden. Account-level enforcement (billing.md), so the
  //    item is account-level too — naming one widget would be a fabrication.
  if (input.billing?.billableUsageBlocked) {
    const allowance = input.billing.allowanceRestricted;
    const moneyCap = input.billing.spendingCapBlocked;
    let title = 'Your widgets are hidden — spending cap reached';
    if (allowance) {
      title = moneyCap
        ? 'Your widgets are hidden — view allowance and spending cap reached'
        : 'Your widgets are hidden — monthly view allowance reached';
    }
    items.push({
      id: 'spending-capped',
      kind: 'spending-capped',
      severity: 'warning',
      title,
      body: allowance
        ? 'Visitors may not see your content while enforcement is active. The included monthly view allowance is exhausted; usage enforcement is best-effort.'
        : 'Visitors may not see your content while enforcement is active. Usage enforcement is best-effort, but the account is currently over cap.',
      actions: allowance
        ? [{ label: 'Review billing', href: '/billing', primary: true }]
        : [
            { label: 'Raise cap', href: '/billing', primary: true },
            { label: 'Review billing', href: '/billing' },
          ],
    });
  }

  // 2. EXTENSION SEAM: pending invitations sort here — a real person is
  //    waiting on the user's answer, ahead of the user's own setup work but
  //    below content being hidden from visitors. No items exist until
  //    `plan:collaboration-inbox` supplies account-wide invitation data.
  for (const invitation of input.invitations ?? []) {
    items.push({
      id: `pending-invitation-${invitation.id}`,
      kind: 'pending-invitation',
      severity: 'info',
      title: `${invitation.inviterLabel} invited you to ${invitation.widgetName}`,
      body: 'Accept to collaborate on this widget, or decline the invitation.',
      actions: [], // Accept/Decline wire up with plan:collaboration-inbox.
    });
  }

  // 3. Activation blockers: active widgets that have never been served, oldest
  //    first. Draft/archived widgets are excluded — nothing is expected of them.
  const neverServed = input.widgets
    .filter((widget) => {
      if (widget.status !== 'active' || widget.firstServedAt !== null) return false;
      const createdMs = Date.parse(widget.createdAt);
      if (Number.isNaN(createdMs)) return true;
      return input.now - createdMs >= NEVER_SERVED_ATTENTION_AGE_MS;
    })
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  for (const widget of neverServed) {
    items.push({
      id: `never-served-${widget.id}`,
      kind: 'never-served',
      severity: 'info',
      title: `${widget.name} has never served content`,
      body: 'The widget is active, but no verified browser serve has been recorded. Finish installing the embed before relying on it.',
      actions: [{ label: 'Finish setup', href: `/widgets/${widget.id}/setup` }],
    });
  }

  // 4. Aging work: drafts past the staleness threshold. Aggregated into ONE
  //    item — a count with the oldest draft named — so a busy drafting week
  //    can never flood the triage list.
  const drafts = input.announcements.filter(
    (announcement) => announcementGroupOf(announcement, input.now) === 'draft',
  );
  if (drafts.length > 0) {
    let oldest: (typeof drafts)[number] | null = null;
    for (const draft of drafts) {
      if (!oldest || Date.parse(draft.updatedAt) < Date.parse(oldest.updatedAt)) oldest = draft;
    }
    const oldestAgeMs = oldest ? input.now - Date.parse(oldest.updatedAt) : 0;
    if (oldest && oldestAgeMs >= STALE_DRAFT_AGE_MS) {
      const days = wholeDays(oldestAgeMs);
      const dayLabel = days === 1 ? 'day' : 'days';
      const widgetName = widgetNameOf.get(oldest.widgetId);
      const location = widgetName ? ` in ${widgetName}` : '';
      items.push({
        id: 'stale-drafts',
        kind: 'stale-drafts',
        severity: 'neutral',
        title:
          drafts.length === 1
            ? `A draft has been waiting ${days} ${dayLabel}`
            : `${drafts.length} drafts waiting to be published`,
        body:
          drafts.length === 1
            ? `“${oldest.title}” is still a draft${location}.`
            : `Oldest is “${oldest.title}”${location} — waiting ${days} ${dayLabel}.`,
        actions: [
          {
            label: drafts.length === 1 ? 'Review draft' : 'Review drafts',
            href: '/content?status=draft',
          },
        ],
      });
    }
  }

  return items;
}

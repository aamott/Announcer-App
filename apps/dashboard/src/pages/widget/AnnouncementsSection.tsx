/**
 * The widget page body (plan:widget-page): "Announcements" heading + New
 * primary action, then the list grouped Live now / Scheduled / Drafts / Ended
 * (Ended collapsed). Visual spec: mockup/widget.html and
 * plans/ui-overhaul/04-widget-detail.md.
 *
 * Rows carry Edit, one contextual verb (End now / Publish now / Publish /
 * Republish — hidden below 640px, always present in the kebab), and a kebab.
 * Grouping is derived with the shared `groupAnnouncements` helper — the exact
 * same published+window rule the runtime serving filter uses — so the groups
 * agree with what is actually served. Presentational: mutations are injected
 * by the page; role gating arrives as plain booleans (hide-never-disable).
 */
import { useState, type ReactNode } from 'react';
import { FEED_CONTENT, type Announcement, type FeedWidgetType } from '@announceit/types';
import {
  Button,
  DropdownMenu,
  DropdownMenuDivider,
  DropdownMenuItem,
  RelativeTime,
  cn,
} from '@announceit/ui';
import {
  ANNOUNCEMENT_GROUP_LABELS,
  ANNOUNCEMENT_GROUP_ORDER,
  groupAnnouncements,
  type AnnouncementGroup,
} from '../../content/announcementGroups.js';
import { ROW_VERB_LABELS, goesLiveLabel, rowVerbForGroup, type RowVerb } from './widgetPageCopy.js';
import { PlusIcon } from './widgetIcons.js';

/** Group heading tone per the mockups (live=success, scheduled=info, rest muted). */
const GROUP_TONE_CLASSES: Record<AnnouncementGroup, string> = {
  live: 'text-success',
  scheduled: 'text-info',
  draft: 'text-muted',
  ended: 'text-muted',
};

export interface AnnouncementsSectionProps {
  readonly feedType?: FeedWidgetType;
  readonly announcements: readonly Announcement[];
  readonly canCreate: boolean;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly onCreate: () => void;
  readonly onEdit: (announcement: Announcement) => void;
  /** Applies the row's contextual verb (End now / Publish now / Publish / Republish). */
  readonly onVerb: (announcement: Announcement, verb: RowVerb) => void;
  readonly onDelete: (announcement: Announcement) => void;
}

/** The primary New action — full label collapses to "New" on phones. */
function NewAnnouncementButton({
  onCreate,
  busy,
  item,
}: {
  readonly onCreate: () => void;
  readonly busy: boolean;
  readonly item: string;
}) {
  return (
    <Button
      onClick={onCreate}
      disabled={busy}
      className="whitespace-nowrap"
      aria-label={`New ${item}`}
    >
      <PlusIcon className="size-4" />
      <span>
        New<span className="max-sm:hidden">&nbsp;{item}</span>
      </span>
    </Button>
  );
}

export function AnnouncementsSection({
  feedType = 'announcement',
  announcements,
  canCreate,
  canEdit,
  busy,
  onCreate,
  onEdit,
  onVerb,
  onDelete,
}: AnnouncementsSectionProps) {
  const copy = FEED_CONTENT[feedType];
  // Grouping recomputes at render time; the reference instant is captured once
  // per render so a straddling boundary instant never splits one render's rows.
  const now = Date.now();
  const grouped = groupAnnouncements(announcements, now);
  const isEmpty = announcements.length === 0;

  return (
    <section className="min-w-0" aria-label={copy.list}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="m-0 text-title font-semibold text-foreground">{copy.list}</h2>
        {/* Per the empty-state mockup: when the list is empty the single New
            action lives in the empty body rather than duplicating it here. */}
        {!isEmpty && canCreate ? (
          <NewAnnouncementButton onCreate={onCreate} busy={busy} item={copy.item} />
        ) : null}
      </div>

      {isEmpty ? (
        <div className="rounded-card border border-border bg-surface px-5 py-12 text-center">
          <h3 className="m-0 text-title font-semibold text-foreground">Nothing showing yet</h3>
          <p className="m-0 mx-auto mt-1 max-w-copy text-caption text-muted">
            {canCreate
              ? `Publish your first ${copy.item} and it will appear on your site right away.`
              : 'Nothing has been published to this widget yet.'}
          </p>
          {canCreate ? (
            <div className="mt-5">
              <NewAnnouncementButton onCreate={onCreate} busy={busy} item={copy.item} />
            </div>
          ) : null}
        </div>
      ) : (
        <>
          {ANNOUNCEMENT_GROUP_ORDER.filter((group) => group !== 'ended').map((group) => {
            const items = grouped[group];
            if (items.length === 0) return null;
            return (
              <div key={group}>
                <h3
                  className={cn(
                    `
                      m-0 mt-5 mb-2 flex items-center gap-2 text-micro font-semibold tracking-wide
                      uppercase
                      first:mt-0
                    `,
                    GROUP_TONE_CLASSES[group],
                  )}
                >
                  {ANNOUNCEMENT_GROUP_LABELS[group]}
                  <span className="font-normal tracking-normal text-muted normal-case">
                    · {items.length}
                  </span>
                </h3>
                <ul
                  className="
                    m-0 list-none divide-y divide-border rounded-card border border-border
                    bg-surface p-0
                  "
                >
                  {items.map((announcement) => (
                    <AnnouncementRow
                      key={announcement.id}
                      announcement={announcement}
                      group={group}
                      canEdit={canEdit}
                      busy={busy}
                      onEdit={onEdit}
                      onVerb={onVerb}
                      onDelete={onDelete}
                    />
                  ))}
                </ul>
              </div>
            );
          })}

          {grouped.ended.length > 0 ? (
            <details className="mt-5 rounded-card border border-border bg-surface px-4 py-2.5">
              <summary
                className="
                  cursor-pointer text-micro font-semibold tracking-wide text-muted uppercase
                "
              >
                Ended · {grouped.ended.length}
              </summary>
              <ul className="m-0 mt-1 list-none divide-y divide-border p-0">
                {grouped.ended.map((announcement) => (
                  <EndedRow
                    key={announcement.id}
                    announcement={announcement}
                    canEdit={canEdit}
                    busy={busy}
                    onVerb={onVerb}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </section>
  );
}

interface RowProps {
  readonly announcement: Announcement;
  readonly group: AnnouncementGroup;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly onEdit: (announcement: Announcement) => void;
  readonly onVerb: (announcement: Announcement, verb: RowVerb) => void;
  readonly onDelete: (announcement: Announcement) => void;
}

/** Meta line under the content preview: relative edit time or the go-live instant. */
function RowMeta({
  announcement,
  group,
}: {
  readonly announcement: Announcement;
  readonly group: AnnouncementGroup;
}) {
  if (group === 'scheduled') {
    const label = goesLiveLabel(announcement.startsAt);
    if (label) return <p className="m-0 mt-1 text-micro text-muted">{label}</p>;
  }
  const prefix = group === 'live' ? 'Updated' : 'Edited';
  return (
    <p className="m-0 mt-1 text-micro text-muted">
      {prefix} <RelativeTime date={announcement.updatedAt} />
    </p>
  );
}

const rowActionClasses = cn(
  `
    shrink-0 cursor-pointer rounded-control border border-border bg-surface px-3 py-1.5 text-micro
    font-semibold text-foreground transition-feedback
    focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
    disabled:cursor-not-allowed disabled:opacity-50
  `,
);

/**
 * Inline two-step delete confirmation shared by the main rows and the compact
 * Ended rows: the first tap (in the kebab) arms it, and the row's action area
 * swaps to the explicit confirm so a stray tap can never destroy content.
 */
function InlineDeleteConfirm({
  busy,
  onConfirm,
  onCancel,
}: {
  readonly busy: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <span className="text-micro font-semibold text-danger">Delete?</span>
      <button
        type="button"
        className="cursor-pointer text-micro font-semibold text-danger underline"
        disabled={busy}
        onClick={onConfirm}
      >
        Yes, delete
      </button>
      <button
        type="button"
        className="cursor-pointer text-micro font-semibold text-foreground underline"
        disabled={busy}
        onClick={onCancel}
      >
        Keep
      </button>
    </span>
  );
}

/** One interactive row in a Live/Scheduled/Drafts group list. */
function AnnouncementRow({
  announcement,
  group,
  canEdit,
  busy,
  onEdit,
  onVerb,
  onDelete,
}: RowProps) {
  const verb = rowVerbForGroup(group);
  const [confirming, setConfirming] = useState(false);

  let rowActions: ReactNode = null;
  if (canEdit) {
    rowActions = confirming ? (
      <InlineDeleteConfirm
        busy={busy}
        onConfirm={() => onDelete(announcement)}
        onCancel={() => setConfirming(false)}
      />
    ) : (
      <>
        {/* The contextual verb collapses into the kebab below 640px. */}
        <button
          type="button"
          className={cn(rowActionClasses, 'hidden sm:inline-flex')}
          disabled={busy}
          onClick={() => onVerb(announcement, verb)}
        >
          {ROW_VERB_LABELS[verb]}
        </button>
        <button
          type="button"
          className={rowActionClasses}
          disabled={busy}
          onClick={() => onEdit(announcement)}
        >
          Edit
        </button>
        <RowKebab
          announcement={announcement}
          verb={verb}
          busy={busy}
          onEdit={onEdit}
          onVerb={onVerb}
          onRequestDelete={() => setConfirming(true)}
        />
      </>
    );
  }

  return (
    <li className="flex items-center gap-3 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="m-0 text-caption font-semibold wrap-anywhere text-foreground">
          {announcement.title}
        </p>
        <p className="m-0 mt-0.5 truncate text-micro text-muted">{announcement.content}</p>
        <RowMeta announcement={announcement} group={group} />
      </div>
      {rowActions}
    </li>
  );
}

/** Compact row inside the collapsed Ended group. */
function EndedRow({
  announcement,
  canEdit,
  busy,
  onVerb,
  onEdit,
  onDelete,
}: Omit<RowProps, 'group'>) {
  const [confirming, setConfirming] = useState(false);

  let rowActions: ReactNode = null;
  if (canEdit) {
    rowActions = confirming ? (
      <InlineDeleteConfirm
        busy={busy}
        onConfirm={() => onDelete(announcement)}
        onCancel={() => setConfirming(false)}
      />
    ) : (
      <>
        <button
          type="button"
          className="shrink-0 cursor-pointer font-semibold text-primary"
          disabled={busy}
          onClick={() => onVerb(announcement, 'republish')}
        >
          Republish
        </button>
        <RowKebab
          announcement={announcement}
          verb="republish"
          busy={busy}
          onEdit={onEdit}
          onVerb={onVerb}
          onRequestDelete={() => setConfirming(true)}
        />
      </>
    );
  }

  return (
    <li className="flex items-center gap-2 py-2 text-micro text-muted">
      <span className="min-w-0 flex-1 truncate">{announcement.title}</span>
      {rowActions}
    </li>
  );
}

interface KebabProps {
  readonly announcement: Announcement;
  readonly verb: RowVerb;
  readonly busy: boolean;
  readonly onEdit: (announcement: Announcement) => void;
  readonly onVerb: (announcement: Announcement, verb: RowVerb) => void;
  /** Arms the row-level inline delete confirmation. */
  readonly onRequestDelete: () => void;
}

/**
 * Row overflow menu: Edit, the contextual verb (its only home on phones), and
 * Delete — which closes the menu and arms the row's inline confirmation rather
 * than destroying content on a single stray tap.
 */
function RowKebab({ announcement, verb, busy, onEdit, onVerb, onRequestDelete }: KebabProps) {
  return (
    <DropdownMenu
      label={`More actions for ${announcement.title}`}
      triggerClassName="size-8 border-0 bg-transparent text-muted"
    >
      {(close) => (
        <>
          <DropdownMenuItem
            disabled={busy}
            onClick={() => {
              close();
              onEdit(announcement);
            }}
          >
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={busy}
            onClick={() => {
              close();
              onVerb(announcement, verb);
            }}
          >
            {ROW_VERB_LABELS[verb]}
          </DropdownMenuItem>
          <DropdownMenuDivider />
          <DropdownMenuItem
            danger
            disabled={busy}
            onClick={() => {
              close();
              onRequestDelete();
            }}
          >
            Delete…
          </DropdownMenuItem>
        </>
      )}
    </DropdownMenu>
  );
}

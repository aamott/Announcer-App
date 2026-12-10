/**
 * The Share toolbar entry point (plan:widget-page): a button carrying the
 * avatar stack of everyone with access — who the widget is shared with is
 * visible without a click. Opens the owner-management {@link ShareSheet}.
 *
 * Data honesty: the collaborators endpoint is owner-only server-side, so the
 * faces load ONLY for owners. Non-owner roles get no interactive share entry
 * here (per the role table their chip is read-only) and — because no member-
 * readable identity data exists yet — no fabricated faces either; the access
 * explanation lives in the status-line area instead. The member-readable faces
 * chip is a documented gap for the share-dialog story.
 */
import { useEffect, useState } from 'react';
import type { CollaboratorView } from '@announceit/types';
import { AvatarStack, cn } from '@announceit/ui';
import { fetchCollaborators } from '../../sharing/sharingApi.js';
import { PeopleIcon } from './widgetIcons.js';

/** Display name used for avatar initials, mirroring the Sharing panel's fallback. */
function personName(person: CollaboratorView): string {
  return person.displayName ?? person.email;
}

export interface ShareEntryProps {
  readonly widgetId: string;
  readonly onOpen: () => void;
}

/** Shared toolbar-button chrome, matching the Customize/gear buttons. */
export const toolbarButtonClasses = cn(
  `
    inline-flex cursor-pointer items-center justify-center gap-2 rounded-card border border-border
    bg-surface px-3 py-2 text-caption font-semibold text-foreground transition-feedback
    focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
  `,
);

export function ShareEntry({ widgetId, onOpen }: ShareEntryProps) {
  const [people, setPeople] = useState<readonly CollaboratorView[]>([]);

  // Best-effort faces: failures degrade to a plain Share button (the sheet
  // surfaces its own error state on open), never blocking the entry point.
  useEffect(() => {
    let current = true;
    fetchCollaborators(widgetId)
      .then((data) => {
        if (current) setPeople(data.collaborators);
      })
      .catch(() => {
        // Intentionally silent in the UI — see the module docstring.
      });
    return () => {
      current = false;
    };
  }, [widgetId]);

  // AvatarStack owns the visual cap and overflow count; pass everyone so a
  // large roster renders truthful "+N" overflow rather than capping it at +1.
  const faces = people.map((person) => ({ name: personName(person) }));
  const names = people.map(personName).join(', ');

  return (
    <button
      type="button"
      className={cn(toolbarButtonClasses, faces.length > 0 ? 'pl-1.5' : '')}
      aria-label={names ? `Share: ${names} have access` : 'Share this widget'}
      onClick={onOpen}
    >
      {faces.length > 0 ? (
        <AvatarStack people={faces} max={3} size="sm" />
      ) : (
        <PeopleIcon className="size-4 sm:hidden" />
      )}
      <span className="max-sm:hidden">Share</span>
      <span className="sr-only sm:hidden">Share</span>
    </button>
  );
}

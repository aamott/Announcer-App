/** Widget Sharing tab: collaborator management + invitations + ownership (WP-09). */
import { EmptyState, Button } from '@announceit/ui';
import { PermissionGate } from '../../auth/PermissionGate.js';

export function SharingTab() {
  return (
    <PermissionGate
      capability="collaborator.manage"
      fallback={
        <EmptyState title="Sharing" description="Only the owner can manage collaborators." />
      }
    >
      <EmptyState
        title="No collaborators yet"
        description="Invite teammates and assign roles. Invitations are active once accepted."
        action={<Button>Invite collaborator</Button>}
      />
    </PermissionGate>
  );
}

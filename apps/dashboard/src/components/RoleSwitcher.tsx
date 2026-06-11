/**
 * DEV-ONLY role switcher to preview permission-gated UI. Replaced by real
 * role resolution in WP-06/WP-09. Rendered only in development builds.
 */
import type { ChangeEvent } from 'react';
import { ROLES, type Role } from '@announceit/types';
import { useSession } from '../auth/SessionContext.js';

export function RoleSwitcher() {
  const { activeRole, setActiveRole } = useSession();
  const onChange = (e: ChangeEvent<HTMLSelectElement>) => setActiveRole(e.target.value as Role);

  return (
    <label className="dev-role">
      <span>Preview role:</span>
      <select value={activeRole} onChange={onChange} aria-label="Preview role">
        {ROLES.map((role) => (
          <option key={role} value={role}>
            {role}
          </option>
        ))}
      </select>
    </label>
  );
}

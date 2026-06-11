/**
 * Widget Settings tab: name, basic config, embed code access, destructive
 * actions (delete). WP-07 implements these controls behind role gates.
 */
import { StatusMessage, Button } from '@announceit/ui';
import { PermissionGate } from '../../auth/PermissionGate.js';

export function SettingsTab() {
  return (
    <>
      {/* TODO(WP-07): widget name, embed code, basic configuration. */}
      <StatusMessage tone="info">Widget settings (name, embed code) will appear here.</StatusMessage>
      <PermissionGate capability="widget.delete">
        {/* TODO(WP-07): wire destructive-action confirmation dialog. */}
        <Button variant="danger">Delete widget</Button>
      </PermissionGate>
    </>
  );
}

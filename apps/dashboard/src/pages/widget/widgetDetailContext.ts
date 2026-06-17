/**
 * Outlet context for the widget-detail shell (UI-C).
 *
 * `WidgetDetailLayout` loads the widget once and exposes it to child tabs via
 * the router `Outlet` context, so lightweight tabs (e.g. the Overview tab) can
 * reuse the already-loaded widget instead of issuing their own request. This
 * keeps the detail surface aligned with the low-API guidance in
 * PHASE_1_UI_IMPLEMENTATION_BRIEF.md.
 */
import { useOutletContext } from 'react-router-dom';
import type { WidgetState } from '../../widgets/useWidgets.js';

/** The widget-detail context value is the single shared {@link WidgetState}. */
export type WidgetDetailContext = WidgetState;

/** Reads the widget loaded by `WidgetDetailLayout` from the Outlet context. */
export function useWidgetDetail(): WidgetDetailContext {
  return useOutletContext<WidgetDetailContext>();
}

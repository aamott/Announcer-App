import type { WidgetConfig } from '@announceit/types';

export type WidgetDesignPatch = Partial<
  Pick<
    WidgetConfig,
    | 'themeId'
    | 'tokens'
    | 'customCss'
    | 'layout'
    | 'includeUpTo'
    | 'visibleAtOnce'
    | 'autoRotate'
    | 'autoRotateSeconds'
  >
>;

/** Shallow value-equality for a `Record<string, string>` token map. */
function tokensEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => a[key] === b[key]);
}

/** Compares and persists the same design fields so Save only sends actual edits. */
export function getDesignPatch(saved: WidgetConfig, draft: WidgetConfig): WidgetDesignPatch {
  const customCss = draft.customCss?.trim() || null;
  return {
    ...(draft.themeId !== saved.themeId && { themeId: draft.themeId }),
    ...(!tokensEqual(draft.tokens, saved.tokens) && { tokens: { ...draft.tokens } }),
    ...(customCss !== (saved.customCss?.trim() || null) && { customCss }),
    ...(draft.layout !== saved.layout && { layout: draft.layout }),
    ...(draft.includeUpTo !== saved.includeUpTo && { includeUpTo: draft.includeUpTo }),
    ...(draft.visibleAtOnce !== saved.visibleAtOnce && { visibleAtOnce: draft.visibleAtOnce }),
    ...(draft.autoRotate !== saved.autoRotate && { autoRotate: draft.autoRotate }),
    ...(draft.autoRotateSeconds !== saved.autoRotateSeconds && {
      autoRotateSeconds: draft.autoRotateSeconds,
    }),
  };
}

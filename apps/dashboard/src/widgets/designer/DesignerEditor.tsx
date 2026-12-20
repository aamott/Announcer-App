/** Visual controls for the shared Designer draft. */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { Button } from '@announceit/ui';
import { TOKEN_DEFS, resolveTokens, themeById, type TokenDef } from './themes.js';
import { PresentationControls } from './PresentationControls.js';
import { SegmentedRadioGroup } from './SegmentedRadioGroup.js';
import { ThemeGallery, hasOverride } from './DesignerThemeGallery.js';
import {
  ColorTokenControl,
  FontFamilyControl,
  SizeTokenControl,
  type TokenControlProps,
} from './DesignerTokenControls.js';

const DESIGN_PANELS = [
  { value: 'theme', label: 'Theme' },
  { value: 'layout', label: 'Layout' },
  { value: 'colors', label: 'Colors' },
  { value: 'text', label: 'Text' },
  { value: 'spacing', label: 'Spacing' },
] as const;

export type DesignPanel = (typeof DESIGN_PANELS)[number]['value'];

export interface DesignerEditorProps {
  readonly config: WidgetConfig;
  readonly widgetId: string;
  readonly widgetType: WidgetType;
  readonly onSelectTheme: (themeId: string, layout?: string) => void;
  readonly onSetToken: (key: string, value: string) => void;
  readonly onResetToken: (key: string) => void;
  readonly onResetTokens: () => void;
  readonly onOpenCode: () => void;
  readonly panel: DesignPanel;
  readonly onPanelChange: (panel: DesignPanel) => void;
  readonly compact: boolean;
  readonly previewWithoutCustomCss: boolean;
  readonly onPresentationChange: (patch: Partial<WidgetConfig>) => void;
  /** Optional control rendered at the far right of the panel-switcher row. */
  readonly resizeHandle?: ReactNode;
}

function requiredTokenDef(key: string): TokenDef {
  const def = TOKEN_DEFS.find((token) => token.key === key);
  if (!def) throw new Error(`Unknown designer token: ${key}`);
  return def;
}

/** Visual settings, grouped by the selected customization button. */
export function DesignerEditor({
  config,
  widgetId,
  widgetType,
  onSelectTheme,
  onSetToken,
  onResetToken,
  onResetTokens,
  onOpenCode,
  onPresentationChange,
  panel,
  onPanelChange,
  compact,
  previewWithoutCustomCss,
  resizeHandle,
}: DesignerEditorProps) {
  const tokens = resolveTokens(config);
  const theme = themeById(config.themeId);
  let cssSummary = 'No custom CSS.';
  if (config.customCss?.trim()) {
    cssSummary = previewWithoutCustomCss
      ? 'Previewing without custom CSS.'
      : 'Custom CSS can override visual settings.';
  }

  function controlProps(def: TokenDef): TokenControlProps {
    return {
      def,
      value: tokens[def.key] ?? '',
      overridden: hasOverride(config, def.key),
      onSetToken,
      onResetToken,
    };
  }

  function sizeControls(group: TokenDef['group']) {
    return TOKEN_DEFS.filter((def) => def.group === group && def.kind === 'size').map((def) => (
      <SizeTokenControl
        key={def.key}
        {...controlProps(def)}
        themeDefault={theme.tokens[def.key] ?? ''}
      />
    ));
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {!compact && (
        <div className="shrink-0 border-b border-border px-2 py-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <SegmentedRadioGroup
              ariaLabel="Customize widget"
              value={panel}
              onChange={onPanelChange}
              options={DESIGN_PANELS}
              className="flex w-fit flex-wrap"
              compact
            />
            {resizeHandle}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 px-1">
            <p className="m-0 text-micro text-muted">{cssSummary}</p>
            <Button
              variant="secondary"
              className="shrink-0 px-2 py-1 text-micro"
              onClick={onOpenCode}
            >
              Edit CSS
            </Button>
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {panel === 'theme' && (
          <ThemeGallery
            config={config}
            widgetType={widgetType}
            onSelectTheme={onSelectTheme}
            onResetTokens={onResetTokens}
          />
        )}
        {panel === 'layout' && (
          <PresentationControls
            config={config}
            widgetType={widgetType}
            onPresentationChange={onPresentationChange}
          />
        )}
        {panel === 'colors' && (
          <section aria-label="Colors">
            {TOKEN_DEFS.filter((def) => def.group === 'colors').map((def) => (
              <ColorTokenControl key={def.key} {...controlProps(def)} />
            ))}
          </section>
        )}
        {panel === 'text' && (
          <section aria-label="Text">
            <FontFamilyControl {...controlProps(requiredTokenDef('fontFamily'))} />
            {sizeControls('typography')}
          </section>
        )}
        {panel === 'spacing' && <section aria-label="Spacing">{sizeControls('layout')}</section>}
        <p className="mt-4 text-center text-micro text-muted">
          <Link
            className="font-semibold text-primary underline underline-offset-2"
            to={`/widgets/${widgetId}/settings`}
          >
            widget Settings
          </Link>
        </p>
      </div>
    </div>
  );
}

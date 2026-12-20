/** Theme preset gallery + theme-token override helpers for the Designer. */
import { useId } from 'react';
import type { CSSProperties } from 'react';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { cn } from '@announceit/ui';
import { THEMES, TOKEN_DEFS, themeById } from './themes.js';

export function hasOverride(config: WidgetConfig, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(config.tokens, key);
}

function overrideCount(config: WidgetConfig, keys: readonly string[]): number {
  return keys.filter((key) => hasOverride(config, key)).length;
}

function allOverrideCount(config: WidgetConfig): number {
  return overrideCount(
    config,
    TOKEN_DEFS.map((token) => token.key),
  );
}

/** Pure-CSS theme miniature rendered from the theme's real token values. */
function ThemeMiniature({ theme }: { readonly theme: (typeof THEMES)[number] }) {
  const tokens = theme.tokens;
  const shellStyle: CSSProperties = {
    background: tokens.backgroundColor,
    fontFamily: tokens.fontFamily,
    padding: '7px',
  };
  const cardStyle: CSSProperties = {
    background: tokens.backgroundColor,
    border: `1px solid ${tokens.borderColor}`,
    borderRadius: tokens.cornerRadius,
    padding: '5px 6px',
  };
  const titleStyle: CSSProperties = {
    color: tokens.accentColor,
    fontSize: '8px',
    fontWeight: 700,
    lineHeight: 1.2,
  };
  const lineStyle: CSSProperties = {
    color: tokens.textColor,
    background: 'currentColor',
    borderRadius: '2px',
    height: '3px',
    opacity: 0.35,
  };

  return (
    <span className="pointer-events-none block h-18 overflow-hidden rounded-control">
      <span className="block size-full" style={shellStyle}>
        <span className="block" style={cardStyle}>
          <span className="block" style={titleStyle}>
            Holiday sale
          </span>
          <span className="mt-1 block w-11/12" style={lineStyle} />
          <span className="mt-0.5 block w-2/3" style={lineStyle} />
        </span>
      </span>
    </span>
  );
}

export interface ThemeGalleryProps {
  readonly config: WidgetConfig;
  readonly widgetType: WidgetType;
  readonly onSelectTheme: (themeId: string, layout?: string) => void;
  readonly onResetTokens: () => void;
}

export function ThemeGallery({
  config,
  widgetType,
  onSelectTheme,
  onResetTokens,
}: ThemeGalleryProps) {
  const baseId = useId();
  const activeTheme = themeById(config.themeId);
  const count = allOverrideCount(config);
  const themes = THEMES.filter(({ preset }) => !preset || preset.type === widgetType);

  return (
    <section aria-label="Theme">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-caption font-semibold text-foreground">Theme</h2>
        <span className="text-micro text-muted">arrow keys move</span>
      </div>
      <div
        className="
          mt-2 flex snap-x gap-2 overflow-x-auto pb-1
          lg:grid lg:grid-cols-2 lg:overflow-visible lg:pb-0
        "
      >
        {themes.map((theme) => {
          const selected = config.themeId === theme.id;
          return (
            <label
              key={theme.id}
              className={cn(
                `
                  relative block w-36 shrink-0 cursor-pointer snap-start rounded-card border-2
                  border-border bg-canvas p-1 text-left transition-feedback
                  focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary
                  hover:border-primary
                  lg:w-auto
                `,
                selected ? 'border-primary-solid ring-1 ring-primary' : '',
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={`${baseId}-theme`}
                value={theme.id}
                aria-label={theme.label}
                checked={selected}
                onChange={() => onSelectTheme(theme.id, theme.preset?.layout)}
              />
              {selected ? (
                <span
                  className="
                    absolute top-2 right-2 z-10 flex size-5 items-center justify-center rounded-full
                    bg-primary text-micro font-bold text-primary-contrast
                  "
                  aria-hidden="true"
                >
                  ✓
                </span>
              ) : null}
              <ThemeMiniature theme={theme} />
              <span className="mt-1 block px-0.5 text-caption font-semibold text-foreground">
                {theme.label}
              </span>
              <span className="line-clamp-2 px-0.5 pb-0.5 text-micro text-muted">
                {theme.description}
              </span>
            </label>
          );
        })}
      </div>
      {count > 0 ? (
        <div
          className="
            mt-2 flex items-center gap-2 rounded-control border border-border bg-canvas px-2.5
            py-1.5 text-micro text-muted
          "
        >
          <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-foreground">
              {count} {count === 1 ? 'customization' : 'customizations'}
            </strong>{' '}
            applied over the {activeTheme.label} base
          </span>
          <button
            type="button"
            className="
              ml-auto shrink-0 cursor-pointer font-semibold whitespace-nowrap text-primary underline
              underline-offset-2
            "
            onClick={onResetTokens}
          >
            Reset all
          </button>
        </div>
      ) : null}
    </section>
  );
}

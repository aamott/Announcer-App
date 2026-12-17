/** Widget layout and the controls available for the selected layout. */
import { useId } from 'react';
import {
  FEED_CONTENT,
  WIDGET_LAYOUTS,
  isFeedWidgetType,
  layoutSupportsAutoRotate,
  resolveAutoRotateSeconds,
  resolveWidgetPresentation,
  type WidgetConfig,
  type WidgetType,
} from '@announceit/types';
import { Input, Select, cn } from '@announceit/ui';

export interface PresentationControlsProps {
  readonly config: WidgetConfig;
  readonly widgetType: WidgetType;
  readonly onPresentationChange: (patch: Partial<WidgetConfig>) => void;
}

const INCLUDE_OPTIONS = Array.from({ length: 25 }, (_, index) => index + 1);

function ChoiceCard({
  name,
  value,
  checked,
  title,
  description,
  onChange,
}: {
  readonly name: string;
  readonly value: string;
  readonly checked: boolean;
  readonly title: string;
  readonly description: string;
  readonly onChange: () => void;
}) {
  return (
    <label
      className={cn(
        `
          block cursor-pointer rounded-card border border-border bg-canvas p-2.5 transition-feedback
          focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary
          hover:border-primary
        `,
        checked ? 'border-primary-solid ring-1 ring-primary' : '',
      )}
    >
      <input
        type="radio"
        className="sr-only"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
      />
      <span className="block text-caption font-semibold text-foreground">{title}</span>
      <span className="mt-0.5 block text-micro text-muted">{description}</span>
    </label>
  );
}

function CountSelect({
  id,
  label,
  value,
  max,
  help,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly max: number;
  readonly help: string;
  readonly onChange: (value: number) => void;
}) {
  return (
    <div>
      <label className="block text-caption font-semibold text-foreground" htmlFor={id}>
        {label}
      </label>
      <Select
        id={id}
        className="mt-1.5 h-9 w-full max-w-32"
        value={String(value)}
        onChange={(event) => onChange(Number.parseInt(event.target.value, 10))}
      >
        {INCLUDE_OPTIONS.filter((option) => option <= max).map((option) => (
          <option key={option} value={String(option)}>
            {option}
          </option>
        ))}
      </Select>
      <p className="m-0 mt-1 text-micro text-muted">{help}</p>
    </div>
  );
}

/** Available layouts, item counts, and advanced rotation. */
export function PresentationControls({
  config,
  widgetType,
  onPresentationChange,
}: PresentationControlsProps) {
  const baseId = useId().replace(/:/g, '');
  const presentation = resolveWidgetPresentation(config, widgetType);
  const layouts = WIDGET_LAYOUTS[widgetType];
  const feed = isFeedWidgetType(widgetType);
  const item = feed ? FEED_CONTENT[widgetType].item : 'item';
  const items = feed ? `${FEED_CONTENT[widgetType].item}s` : 'items';
  const supportsRotation = layoutSupportsAutoRotate(widgetType, presentation.layout);

  function changeIncludeUpTo(includeUpTo: number): void {
    onPresentationChange({
      includeUpTo,
      ...(presentation.visibleCountConfigurable && {
        visibleAtOnce: Math.min(presentation.visibleAtOnce, includeUpTo),
      }),
    });
  }

  function changeLayout(layout: string): void {
    onPresentationChange({
      layout,
      // Let the newly selected type-aware preset supply its own visible-count
      // default until the user explicitly chooses another count.
      visibleAtOnce: null,
      ...(layoutSupportsAutoRotate(widgetType, layout) ? {} : { autoRotate: false }),
    });
  }

  return (
    <section aria-label="Layout" className="grid gap-4">
      {layouts.length > 1 ? (
        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="mb-2 text-caption font-semibold text-foreground">Layout</legend>
          {layouts.map((layout) => (
            <ChoiceCard
              key={layout.id}
              name={`${baseId}-layout`}
              value={layout.id}
              checked={presentation.layout === layout.id}
              title={layout.label}
              description={layout.description}
              onChange={() => changeLayout(layout.id)}
            />
          ))}
        </fieldset>
      ) : (
        <div>
          <h2 className="text-caption font-semibold text-foreground">
            {presentation.layoutDef.label}
          </h2>
          <p className="text-micro text-muted">Place the embed where the widget should appear.</p>
        </div>
      )}

      {feed && (
        <div className="grid gap-3 rounded-card border border-border bg-canvas p-3">
          <CountSelect
            id={`${baseId}-include`}
            label="Include up to"
            value={presentation.includeUpTo}
            max={25}
            help={`Maximum published ${items} the widget includes.`}
            onChange={changeIncludeUpTo}
          />
          {presentation.visibleCountConfigurable && (
            <CountSelect
              id={`${baseId}-visible`}
              label="Visible at once"
              value={presentation.visibleAtOnce}
              max={presentation.includeUpTo}
              help={`How many ${items} visitors see before they browse.`}
              onChange={(visibleAtOnce) => onPresentationChange({ visibleAtOnce })}
            />
          )}
          {presentation.usesVisibleCount && !presentation.visibleCountConfigurable && (
            <p className="m-0 text-micro text-muted">
              Shows {presentation.visibleAtOnce} {item} at a time.
            </p>
          )}
        </div>
      )}

      {supportsRotation && (
        <details className="rounded-control border border-border bg-surface px-3 py-2">
          <summary className="cursor-pointer text-caption font-semibold text-foreground">
            Advanced auto-rotate
          </summary>
          <div className="mt-2 grid gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-caption text-foreground">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={presentation.autoRotate}
                onChange={(event) => onPresentationChange({ autoRotate: event.target.checked })}
              />
              Automatically advance {items}
            </label>
            {presentation.autoRotate ? (
              <div>
                <label
                  className="block text-caption font-semibold text-foreground"
                  htmlFor={`${baseId}-rotate-seconds`}
                >
                  Seconds between advances
                </label>
                <Input
                  id={`${baseId}-rotate-seconds`}
                  type="number"
                  min={2}
                  max={30}
                  className="mt-1 h-9 w-24"
                  value={String(presentation.autoRotateSeconds)}
                  onChange={(event) => {
                    const seconds = Number.parseInt(event.target.value, 10);
                    if (Number.isFinite(seconds)) {
                      onPresentationChange({
                        autoRotateSeconds: resolveAutoRotateSeconds(seconds),
                      });
                    }
                  }}
                />
              </div>
            ) : null}
            <p className="m-0 text-micro text-muted">
              Off by default. Manual browsing always remains available; rotation pauses on
              hover/focus and is disabled for visitors who prefer reduced motion.
            </p>
          </div>
        </details>
      )}
    </section>
  );
}

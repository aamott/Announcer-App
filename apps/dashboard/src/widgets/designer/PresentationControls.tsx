/**
 * Placement-first presentation controls: where → shape → browsing.
 *
 * These controls edit Designer-owned presentation config while relying on the
 * shared `@announceit/types` normalizers for every display value. Stage 1 is
 * honestly inline-only: shell positions are visible as future work rather than
 * pretending a pasted inline snippet can become fixed viewport chrome.
 */
import { useId, type ReactNode } from 'react';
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

const BROWSING_LABELS = {
  'arrows-dots': 'Arrows and dots',
  scroll: 'Swipe or horizontal scroll',
  disclosure: 'Expand and collapse',
  none: 'No browsing needed',
} as const;

function ChoiceCard({
  name,
  value,
  checked,
  title,
  description,
  disabled = false,
  badge,
  onChange,
}: {
  readonly name: string;
  readonly value: string;
  readonly checked: boolean;
  readonly title: string;
  readonly description: string;
  readonly disabled?: boolean;
  readonly badge?: string;
  readonly onChange?: () => void;
}) {
  return (
    <label
      className={cn(
        'block rounded-card border border-border bg-canvas p-2.5 transition-feedback',
        disabled ? 'opacity-65' : 'cursor-pointer hover:border-primary',
        checked ? 'border-primary-solid ring-1 ring-primary' : '',
      )}
    >
      <input
        type="radio"
        className="sr-only"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange ?? (() => {})}
      />
      <span className="flex items-center gap-2 text-caption font-semibold text-foreground">
        {title}
        {badge ? (
          <span
            className="
              rounded-full border border-border px-1.5 py-0.5 text-micro font-semibold text-muted
            "
          >
            {badge}
          </span>
        ) : null}
      </span>
      <span className="mt-0.5 block text-micro text-muted">{description}</span>
    </label>
  );
}

function CountSelect({
  id,
  label,
  value,
  max,
  disabled,
  help,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly max: number;
  readonly disabled?: boolean;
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
        disabled={disabled}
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

/** Stage-1 placement, type-aware layout, item count, and browsing controls. */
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
  let browsingDetail: string;
  if (presentation.browsing === 'arrows-dots') {
    browsingDetail = `Visitors can move between ${items} with keyboard-operable previous/next buttons and dots.`;
  } else if (presentation.browsing === 'scroll') {
    browsingDetail =
      'Visitors can swipe or horizontally scroll the card row; buttons remain available as a precise affordance.';
  } else if (presentation.browsing === 'disclosure') {
    browsingDetail = `Visitors open ${items} with native keyboard-operable disclosure controls.`;
  } else {
    browsingDetail = `Every included ${item} is visible in reading order.`;
  }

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

  let visibleCountControl: ReactNode = (
    <p className="m-0 text-micro text-muted">
      This layout shows all included {items}; use Include up to to control payload size.
    </p>
  );
  if (presentation.visibleCountConfigurable) {
    visibleCountControl = (
      <CountSelect
        id={`${baseId}-visible`}
        label="Visible at once"
        value={presentation.visibleAtOnce}
        max={presentation.includeUpTo}
        help={`How many ${items} are visible initially. Browsing never fetches more ${items} or creates another billable view.`}
        onChange={(visibleAtOnce) => onPresentationChange({ visibleAtOnce })}
      />
    );
  } else if (presentation.usesVisibleCount) {
    visibleCountControl = (
      <p className="m-0 text-micro text-muted">
        This layout always shows {presentation.visibleAtOnce} {item} at a time; use Include up to to
        control payload size.
      </p>
    );
  }

  return (
    <>
      <section aria-label="Where">
        <h2 className="m-0 text-caption font-semibold text-foreground">1 · Where</h2>
        <div className="mt-2 grid gap-2">
          <ChoiceCard
            name={`${baseId}-placement`}
            value="inline"
            checked
            title="Inline in the page"
            description="The widget appears exactly where the embed snippet is pasted."
            onChange={() => {}}
          />
          {[
            ['top-bar', 'Top bar', 'A slim bar fixed to the top of the page.'],
            ['bottom-bar', 'Bottom bar', 'A slim bar fixed to the bottom of the page.'],
            ['floating-corner', 'Floating corner', 'A compact card floating in a page corner.'],
          ].map(([value, title, description]) => (
            <ChoiceCard
              key={value}
              name={`${baseId}-placement`}
              value={value ?? ''}
              checked={false}
              disabled
              badge="Future"
              title={title ?? ''}
              description={`${description} Runtime shell placement is planned separately.`}
            />
          ))}
        </div>
      </section>
      <section className="mt-5" aria-label="Shape">
        <h2 className="m-0 text-caption font-semibold text-foreground">2 · Shape</h2>
        <div className="mt-2 grid gap-2">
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
        </div>

        {feed ? (
          <div className="mt-4 grid gap-3 rounded-card border border-border bg-canvas p-3">
            <CountSelect
              id={`${baseId}-include`}
              label="Include up to"
              value={presentation.includeUpTo}
              max={25}
              help={`How many published ${items} may be included in the widget payload. Legacy item-count settings migrate here when saved.`}
              onChange={changeIncludeUpTo}
            />
            {visibleCountControl}
          </div>
        ) : null}
      </section>
      <section className="mt-5" aria-label="Browsing">
        <h2 className="m-0 text-caption font-semibold text-foreground">3 · Browsing</h2>
        <div className="mt-2 rounded-card border border-border bg-canvas p-3">
          <p className="m-0 text-caption font-semibold text-foreground">
            {BROWSING_LABELS[presentation.browsing]}
          </p>
          <p className="m-0 mt-1 text-micro text-muted">{browsingDetail}</p>

          {supportsRotation ? (
            <details className="mt-3 rounded-control border border-border bg-surface px-3 py-2">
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
          ) : (
            <p className="m-0 mt-2 text-micro text-muted">
              Auto-rotate is only available for one-at-a-time and card-row layouts.
            </p>
          )}
        </div>
      </section>
    </>
  );
}

import { cva } from 'class-variance-authority';
import { createContext, useCallback, useContext, useId, useMemo, useState } from 'react';
import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
} from 'react';
import { cn } from '../utils/cn.js';

interface TabsContextValue {
  readonly baseId: string;
  readonly selectedValue: string | undefined;
  readonly selectTab: (value: string) => void;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext(componentName: string): TabsContextValue {
  const context = useContext(TabsContext);
  if (!context) {
    throw new Error(`${componentName} must be rendered inside Tabs.`);
  }
  return context;
}

function tabDomId(baseId: string, value: string): string {
  return `${baseId}-tab-${encodeURIComponent(value)}`;
}

function panelDomId(baseId: string, value: string): string {
  return `${baseId}-panel-${encodeURIComponent(value)}`;
}

export interface TabsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue'> {
  /** Controlled selected tab value. */
  readonly value?: string;
  /** Initial selected value for uncontrolled usage. */
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly children: ReactNode;
}

/**
 * Controlled or uncontrolled accessible tab container with automatic activation.
 * Provide value or defaultValue so a panel is selected initially.
 */
export function Tabs({
  value,
  defaultValue,
  onValueChange,
  className,
  children,
  ...rest
}: TabsProps) {
  const baseId = useId().replace(/:/g, '');
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const selectedValue = value ?? uncontrolledValue;

  const selectTab = useCallback(
    (nextValue: string) => {
      if (value === undefined) {
        setUncontrolledValue(nextValue);
      }
      onValueChange?.(nextValue);
    },
    [onValueChange, value],
  );

  const contextValue = useMemo(
    () => ({ baseId, selectedValue, selectTab }),
    [baseId, selectedValue, selectTab],
  );

  return (
    <TabsContext.Provider value={contextValue}>
      <div className={cn('w-full', className)} {...rest}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export interface TabListProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
}

/** Horizontal tab list implementing arrow-key, Home, and End navigation. */
export function TabList({ className, onKeyDown, children, ...rest }: TabListProps) {
  const { selectTab } = useTabsContext('TabList');

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) {
      return;
    }

    const key = event.key;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) {
      return;
    }

    const enabledTabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'),
    );
    if (enabledTabs.length === 0) {
      return;
    }

    const currentIndex = enabledTabs.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number;
    if (key === 'Home') {
      nextIndex = 0;
    } else if (key === 'End') {
      nextIndex = enabledTabs.length - 1;
    } else {
      const direction = key === 'ArrowRight' ? 1 : -1;
      nextIndex =
        currentIndex === -1
          ? 0
          : (currentIndex + direction + enabledTabs.length) % enabledTabs.length;
    }

    const nextTab = enabledTabs[nextIndex];
    if (!nextTab) {
      return;
    }

    event.preventDefault();
    nextTab.focus();
    selectTab(nextTab.value);
  };

  return (
    <div
      role="tablist"
      // Focusable (but not tabbable) so the interactive tablist role is
      // keyboard-accessible per WAI-ARIA; tabs inside use roving tabindex.
      tabIndex={-1}
      className={cn('flex overflow-x-auto border-b border-border', className)}
      onKeyDown={handleKeyDown}
      {...rest}
    >
      {children}
    </div>
  );
}

const tabVariants = cva(
  `
    -mb-px cursor-pointer border-b-2 px-3 py-2 text-caption font-semibold whitespace-nowrap
    transition-feedback
    focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
    disabled:cursor-not-allowed disabled:opacity-50
  `,
  {
    variants: {
      selected: {
        true: 'border-primary-solid text-primary',
        false: 'border-transparent text-muted hover:text-foreground',
      },
    },
  },
);

export interface TabProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value'> {
  readonly value: string;
  readonly children: ReactNode;
}

/** Individual tab. Pairing and keyboard behavior are supplied by Tabs and TabList. */
export function Tab({ value, className, onClick, children, ...rest }: TabProps) {
  const { baseId, selectedValue, selectTab } = useTabsContext('Tab');
  const selected = selectedValue === value;

  return (
    <button
      {...rest}
      type="button"
      role="tab"
      id={tabDomId(baseId, value)}
      value={value}
      aria-selected={selected}
      aria-controls={panelDomId(baseId, value)}
      tabIndex={selected || selectedValue === undefined ? 0 : -1}
      className={cn(tabVariants({ selected }), className)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) {
          selectTab(value);
        }
      }}
    >
      {children}
    </button>
  );
}

export interface TabPanelProps extends HTMLAttributes<HTMLDivElement> {
  readonly value: string;
  readonly children: ReactNode;
}

/** Panel associated with a same-valued Tab. Inactive panels stay mounted but hidden. */
export function TabPanel({ value, className, children, ...rest }: TabPanelProps) {
  const { baseId, selectedValue } = useTabsContext('TabPanel');
  const selected = selectedValue === value;

  return (
    <div
      {...rest}
      role="tabpanel"
      id={panelDomId(baseId, value)}
      aria-labelledby={tabDomId(baseId, value)}
      hidden={!selected}
      tabIndex={0}
      className={cn(
        `py-4 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary`,
        className,
      )}
    >
      {children}
    </div>
  );
}

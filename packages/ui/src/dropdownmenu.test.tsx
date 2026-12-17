import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DropdownMenu,
  DropdownMenuDivider,
  DropdownMenuItem,
  DropdownMenuLink,
} from './components/DropdownMenu.js';

afterEach(() => {
  cleanup();
});

interface RenderedMenu {
  readonly trigger: HTMLButtonElement;
  readonly itemSpy: (name: string) => void;
}

function renderMenu(itemSpy = vi.fn()): RenderedMenu {
  render(
    <DropdownMenu label="Actions for Product updates">
      {(close) => (
        <>
          <DropdownMenuItem
            onClick={() => {
              itemSpy('clone');
              close();
            }}
          >
            Clone
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              itemSpy('copy');
              close();
            }}
          >
            Copy embed code
          </DropdownMenuItem>
          <DropdownMenuLink href="/widgets/w1/settings" onClick={close}>
            Settings
          </DropdownMenuLink>
          <DropdownMenuDivider />
          <DropdownMenuItem
            danger
            onClick={() => {
              itemSpy('delete');
              close();
            }}
          >
            Delete
          </DropdownMenuItem>
        </>
      )}
    </DropdownMenu>,
  );
  return {
    trigger: screen.getByRole('button', { name: 'Actions for Product updates' }),
    itemSpy: itemSpy as (name: string) => void,
  };
}

function openWithClick(trigger: HTMLButtonElement): HTMLElement {
  fireEvent.click(trigger);
  return screen.getByRole('menu', { name: 'Actions for Product updates' });
}

describe('DropdownMenu', () => {
  it('exposes menu button semantics and opens on click', () => {
    const { trigger } = renderMenu();
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();

    const menu = openWithClick(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe(menu.id);
    expect(menu.getAttribute('aria-label')).toBe('Actions for Product updates');
  });

  it('renders menuitem roles for items and links', () => {
    const { trigger } = renderMenu();
    const menu = openWithClick(trigger);
    const items = menu.querySelectorAll('[role="menuitem"]');
    expect(items).toHaveLength(4);
    expect(menu.querySelector('[role="separator"]')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Clone' }).getAttribute('tabindex')).toBe('-1');
  });

  it('moves focus to the first item on open and closes with focus returning on selection', () => {
    const { trigger, itemSpy } = renderMenu();
    trigger.focus();
    openWithClick(trigger);

    const clone = screen.getByRole('menuitem', { name: 'Clone' });
    expect(document.activeElement).toBe(clone);

    fireEvent.click(clone);
    expect(itemSpy).toHaveBeenCalledWith('clone');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('navigates items with arrows (wrapping), Home, and End', () => {
    const { trigger } = renderMenu();
    openWithClick(trigger);

    const clone = screen.getByRole('menuitem', { name: 'Clone' });
    const copy = screen.getByRole('menuitem', { name: 'Copy embed code' });
    const remove = screen.getByRole('menuitem', { name: 'Delete' });

    expect(document.activeElement).toBe(clone);

    fireEvent.keyDown(clone, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(copy);

    fireEvent.keyDown(copy, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(clone);

    fireEvent.keyDown(clone, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(remove);

    fireEvent.keyDown(remove, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(clone);

    fireEvent.keyDown(clone, { key: 'End' });
    expect(document.activeElement).toBe(remove);

    fireEvent.keyDown(remove, { key: 'Home' });
    expect(document.activeElement).toBe(clone);
  });

  it('opens with ArrowDown/ArrowUp on the trigger, focusing first/last item', () => {
    const { trigger } = renderMenu();
    trigger.focus();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Clone' }));

    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete' }));
  });

  it('activates items through the click path browsers use for Enter/Space', () => {
    const itemSpy = vi.fn();
    const { trigger } = renderMenu(itemSpy);
    trigger.focus();
    openWithClick(trigger);

    // jsdom does not synthesize click activation from Enter/Space keydown on a
    // button; the click path is the same handler browsers invoke for both.
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy embed code' }));
    expect(itemSpy).toHaveBeenCalledWith('copy');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on Escape and returns focus to the trigger', () => {
    const { trigger } = renderMenu();
    trigger.focus();
    openWithClick(trigger);
    expect(document.activeElement).not.toBe(trigger);

    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on outside pointer-down without stealing focus back', () => {
    const { trigger } = renderMenu();
    openWithClick(trigger);

    fireEvent.mouseDown(document.body);

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).not.toBe(trigger);
  });

  it('stays open on internal clicks that do not call close (multi-step flows)', () => {
    render(
      <DropdownMenu label="Actions for Product updates">
        {() => <button type="button">Inline confirm step</button>}
      </DropdownMenu>,
    );
    const trigger = screen.getByRole('button', { name: 'Actions for Product updates' });
    fireEvent.click(trigger);

    fireEvent.click(screen.getByRole('button', { name: 'Inline confirm step' }));
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('closes on Tab and returns focus to the trigger so focus is never lost', () => {
    const { trigger } = renderMenu();
    trigger.focus();
    openWithClick(trigger);

    fireEvent.keyDown(document.activeElement as Element, { key: 'Tab' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('merges menuClassName onto the popup menu container', () => {
    render(
      <DropdownMenu label="Actions for Product updates" menuClassName="max-h-60 w-64">
        {(close) => <DropdownMenuItem onClick={close}>Clone</DropdownMenuItem>}
      </DropdownMenu>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Product updates' }));

    const menu = screen.getByRole('menu');
    expect(menu.className).toContain('max-h-60');
    expect(menu.className).toContain('w-64');
  });

  it('does not restore trigger focus on close when restoreFocusOnClose is false', () => {
    render(
      <DropdownMenu label="Actions for Product updates" restoreFocusOnClose={false}>
        {(close) => <DropdownMenuItem onClick={close}>Clone</DropdownMenuItem>}
      </DropdownMenu>,
    );
    const trigger = screen.getByRole('button', { name: 'Actions for Product updates' });
    trigger.focus();
    fireEvent.click(trigger);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Clone' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).not.toBe(trigger);
  });

  it('still restores trigger focus on Escape when restoreFocusOnClose is false', () => {
    render(
      <DropdownMenu label="Actions for Product updates" restoreFocusOnClose={false}>
        {(close) => <DropdownMenuItem onClick={close}>Clone</DropdownMenuItem>}
      </DropdownMenu>,
    );
    const trigger = screen.getByRole('button', { name: 'Actions for Product updates' });
    fireEvent.click(trigger);

    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('skips disabled items during keyboard navigation', () => {
    render(
      <DropdownMenu label="Actions for Product updates">
        {(close) => (
          <>
            <DropdownMenuItem disabled onClick={close}>
              Disabled
            </DropdownMenuItem>
            <DropdownMenuItem onClick={close}>Enabled</DropdownMenuItem>
          </>
        )}
      </DropdownMenu>,
    );
    const trigger = screen.getByRole('button', { name: 'Actions for Product updates' });
    fireEvent.click(trigger);

    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Enabled' }));
  });
});

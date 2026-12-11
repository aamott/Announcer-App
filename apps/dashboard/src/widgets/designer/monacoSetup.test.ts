/**
 * Regression coverage for the self-hosted Monaco boundary: accidental removal
 * of `loader.config({ monaco })` silently reverts the authenticated dashboard
 * to executing CDN-supplied editor code.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ loaderConfig: vi.fn() }));

vi.mock('@monaco-editor/react', () => ({ loader: { config: mocks.loaderConfig } }));
vi.mock('monaco-editor', () => ({ editor: { local: true } }));
vi.mock('monaco-editor/editor/editor.worker.js?worker', () => ({
  default: class MockEditorWorker {},
}));
vi.mock('monaco-editor/language/css/css.worker.js?worker', () => ({
  default: class MockCssWorker {},
}));

describe('monacoSetup', () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.loaderConfig.mockClear();
    self.MonacoEnvironment = undefined;
  });

  it('configures the React loader with the locally bundled editor', async () => {
    await import('./monacoSetup.js');

    expect(mocks.loaderConfig).toHaveBeenCalledTimes(1);
    const config = mocks.loaderConfig.mock.calls[0]?.[0] as
      { monaco?: { editor?: { local?: boolean } } } | undefined;
    expect(config?.monaco?.editor?.local).toBe(true);
  });

  it('routes CSS work to the CSS worker and other work to the editor worker', async () => {
    await import('./monacoSetup.js');

    const getWorker = self.MonacoEnvironment?.getWorker;
    expect(getWorker).toBeTypeOf('function');
    if (!getWorker) throw new Error('MonacoEnvironment.getWorker missing');
    expect(getWorker('test-worker', 'css').constructor.name).toBe('MockCssWorker');
    expect(getWorker('test-worker', 'plaintext').constructor.name).toBe('MockEditorWorker');
  });
});

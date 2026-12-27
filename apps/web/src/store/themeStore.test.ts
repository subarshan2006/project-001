import { describe, expect, it, vi } from 'vitest';
import { applyThemeToDocument } from './themeStore';

describe('themeStore', () => {
  it('toggles dark class cleanly on documentElement', () => {
    const classList = new Set<string>();
    const toggle = vi.fn((token: string, force?: boolean) => {
      if (force) classList.add(token);
      else classList.delete(token);
      return force ?? false;
    });

    vi.stubGlobal('document', {
      documentElement: { classList: { toggle } },
    });

    applyThemeToDocument('dark');
    expect(toggle).toHaveBeenCalledWith('dark', true);

    applyThemeToDocument('light');
    expect(toggle).toHaveBeenCalledWith('dark', false);

    vi.unstubAllGlobals();
  });
});

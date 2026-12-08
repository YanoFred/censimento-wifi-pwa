import { beforeEach, describe, expect, it } from 'vitest';
import {
  detectPlatformHint,
  getPreferredInitialViewMode,
  isStandaloneDisplayMode,
  readSavedViewMode,
  registerServiceWorker,
  saveViewMode,
} from '../../src/domain/pwa';

describe('pwa configuration & helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('rileva correttamente la piattaforma da User-Agent', () => {
    expect(
      detectPlatformHint(
        'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36',
      ),
    ).toBe('android');
    expect(
      detectPlatformHint(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      ),
    ).toBe('windows');
    expect(
      detectPlatformHint(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
      ),
    ).toBe('ios');
    expect(detectPlatformHint('CustomBrowser/1.0')).toBe('other');
  });

  it('sceglie Card su Pixel 7, Tabella su schermi ampi Windows 11 e rispetta la preferenza salvata', () => {
    expect(getPreferredInitialViewMode(412, null)).toBe('cards');
    expect(getPreferredInitialViewMode(1024, null)).toBe('cards');
    expect(getPreferredInitialViewMode(1366, null)).toBe('table');
    expect(getPreferredInitialViewMode(1366, 'cards')).toBe('cards');
    expect(getPreferredInitialViewMode(412, 'table')).toBe('table');

    saveViewMode('table');
    expect(readSavedViewMode()).toBe('table');
    saveViewMode('cards');
    expect(readSavedViewMode()).toBe('cards');
  });

  it('gestisce in sicurezza isStandaloneDisplayMode e registerServiceWorker in ambiente test', async () => {
    expect(isStandaloneDisplayMode()).toBe(false);
    await expect(registerServiceWorker()).resolves.toBeNull();
  });
});

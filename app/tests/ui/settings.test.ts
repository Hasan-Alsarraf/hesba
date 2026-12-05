// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/data/db';
import { getSetting, setSetting } from '../../src/data/repo';
import i18n from '../../src/i18n';
import { getSnapshot, loadSettings, setLanguage, setTheme } from '../../src/ui/settings/settingsStore';

const html = () => document.documentElement;

function mockColorScheme(light: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('light') ? light : !light,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('settings store', () => {
  it('defaults to Arabic, RTL and auto theme (dark when the system is dark)', async () => {
    mockColorScheme(false);
    await loadSettings();
    expect(getSnapshot()).toMatchObject({ language: 'ar', theme: 'auto' });
    expect(html().lang).toBe('ar');
    expect(html().dir).toBe('rtl');
    expect(html().dataset.theme).toBe('dark');
    expect(i18n.language).toBe('ar');
  });

  it('switching language flips lang/dir immediately and persists', async () => {
    await loadSettings();
    const p = setLanguage('en');
    expect(html().lang).toBe('en');
    expect(html().dir).toBe('ltr');
    expect(i18n.language).toBe('en');
    await p;
    expect(await getSetting('language')).toBe('en');
    await setLanguage('ar');
    expect(html().dir).toBe('rtl');
  });

  it('theme: explicit values apply directly, auto follows prefers-color-scheme', async () => {
    mockColorScheme(true);
    await loadSettings();
    expect(html().dataset.theme).toBe('light');
    await setTheme('dark');
    expect(html().dataset.theme).toBe('dark');
    expect(await getSetting('theme')).toBe('dark');
    await setTheme('light');
    expect(html().dataset.theme).toBe('light');
  });

  it('loads persisted values and ignores invalid ones', async () => {
    await setSetting('language', 'en');
    await setSetting('theme', 'light');
    await loadSettings();
    expect(getSnapshot()).toMatchObject({ language: 'en', theme: 'light' });
    expect(html().dir).toBe('ltr');
    await setSetting('language', 'fr');
    await setSetting('theme', 'neon');
    await loadSettings();
    expect(getSnapshot()).toMatchObject({ language: 'ar', theme: 'auto' });
  });
});

describe('boot mirror', () => {
  it('seeds the initial state and i18n language from localStorage before IndexedDB loads', async () => {
    localStorage.setItem('hesba.boot', JSON.stringify({ language: 'en', theme: 'light' }));
    vi.resetModules();
    const store = await import('../../src/ui/settings/settingsStore');
    const freshI18n = (await import('../../src/i18n')).default;
    expect(store.getSnapshot()).toEqual({ language: 'en', theme: 'light' });
    expect(freshI18n.language).toBe('en');
  });

  it('ignores a corrupt mirror', async () => {
    localStorage.setItem('hesba.boot', '{not json');
    vi.resetModules();
    const store = await import('../../src/ui/settings/settingsStore');
    expect(store.getSnapshot()).toEqual({ language: 'ar', theme: 'auto' });
  });
});

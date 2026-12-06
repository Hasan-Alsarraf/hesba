import { getSetting, setSetting } from '../../data/repo';
import i18n, { LANGUAGES, type Language } from '../../i18n';

export type { Language };
export type ThemePref = 'dark' | 'light' | 'auto';
export const THEMES: readonly ThemePref[] = ['dark', 'light', 'auto'];

export interface SettingsState {
  language: Language;
  theme: ThemePref;
}

/** localStorage mirror read by the inline boot script in index.html to avoid a flash before IndexedDB loads. */
export const BOOT_KEY = 'hesba.boot';

const DEFAULTS: SettingsState = { language: 'ar', theme: 'auto' };
const listeners = new Set<() => void>();

const isLanguage = (v: unknown): v is Language => (LANGUAGES as readonly unknown[]).includes(v);
const isTheme = (v: unknown): v is ThemePref => (THEMES as readonly unknown[]).includes(v);

/** Last applied settings from the localStorage mirror, so the first render already uses the right language. */
function readBoot(): SettingsState {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(BOOT_KEY) ?? 'null');
    const b = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof SettingsState, unknown>>;
    return {
      language: isLanguage(b.language) ? b.language : DEFAULTS.language,
      theme: isTheme(b.theme) ? b.theme : DEFAULTS.theme,
    };
  } catch {
    return DEFAULTS;
  }
}

let state: SettingsState = readBoot();
// Same values the inline boot script in index.html put on <html>; align i18n before the first render.
if (i18n.language !== state.language) void i18n.changeLanguage(state.language);

const LIGHT_QUERY = '(prefers-color-scheme: light)';

/** 'auto' follows the system; without a light preference it resolves to theme B dark. */
export function resolveTheme(pref: ThemePref): 'dark' | 'light' {
  if (pref !== 'auto') return pref;
  const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(LIGHT_QUERY) : null;
  return mq?.matches ? 'light' : 'dark';
}

function apply(s: SettingsState): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.lang = s.language;
  html.dir = s.language === 'ar' ? 'rtl' : 'ltr';
  html.dataset.theme = resolveTheme(s.theme);
  if (i18n.language !== s.language) void i18n.changeLanguage(s.language);
  try {
    localStorage.setItem(BOOT_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable (private mode): the boot mirror is only an optimisation */
  }
}

function update(next: SettingsState): void {
  state = next;
  apply(state);
  listeners.forEach((l) => l());
}

export function getSnapshot(): SettingsState {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let watchingSystem = false;
function watchSystemTheme(): void {
  if (watchingSystem || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  watchingSystem = true;
  window.matchMedia(LIGHT_QUERY).addEventListener('change', () => {
    if (state.theme === 'auto') apply(state);
  });
}

/** Reads persisted settings (falling back to defaults for missing/invalid values) and applies them. */
export async function loadSettings(): Promise<SettingsState> {
  const [language, theme] = await Promise.all([getSetting<unknown>('language'), getSetting<unknown>('theme')]);
  update({
    language: isLanguage(language) ? language : DEFAULTS.language,
    theme: isTheme(theme) ? theme : DEFAULTS.theme,
  });
  watchSystemTheme();
  return state;
}

/** Applies to <html> synchronously, then persists. */
export function setLanguage(language: Language): Promise<void> {
  update({ ...state, language });
  return setSetting('language', language);
}

export function setTheme(theme: ThemePref): Promise<void> {
  update({ ...state, theme });
  return setSetting('theme', theme);
}

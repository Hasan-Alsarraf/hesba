import { useSyncExternalStore } from 'react';
import { getSnapshot, setLanguage, setTheme, subscribe, type Language, type ThemePref } from './settingsStore';

export interface UseSettings {
  language: Language;
  theme: ThemePref;
  setLanguage: (language: Language) => Promise<void>;
  setTheme: (theme: ThemePref) => Promise<void>;
}

export function useSettings(): UseSettings {
  const { language, theme } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return { language, theme, setLanguage, setTheme };
}

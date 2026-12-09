import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { setLanguage } from '@/lib/i18n';
import { getHistory, getSaved, getSettings, KEYS } from '@/lib/storage';
import { DEFAULT_SETTINGS, type HistoryEntry, type SavedEntry, type Settings } from '@/lib/types';

/** Reads a value from storage and refreshes it whenever the given key changes. */
function useStored<T>(key: string, read: () => Promise<T>, initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    let alive = true;
    const load = () => read().then((v) => alive && setValue(v));
    void load();
    const listener = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && key in changes) void load();
    };
    browser.storage.onChanged.addListener(listener);
    return () => {
      alive = false;
      browser.storage.onChanged.removeListener(listener);
    };
  }, [key]);
  return value;
}

export function useSettings(): Settings {
  const settings = useStored(KEYS.settings, getSettings, DEFAULT_SETTINGS);
  setLanguage(settings.language);
  return settings;
}

export const useHistory = (): HistoryEntry[] => useStored(KEYS.history, getHistory, []);
export const useSaved = (): SavedEntry[] => useStored(KEYS.saved, getSaved, []);

/** Applies the theme setting to the popup document. */
export function useTheme(theme: Settings['theme']): void {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}

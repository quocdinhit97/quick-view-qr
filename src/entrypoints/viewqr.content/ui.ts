import css from './styles';
import { getSettings, updateSettings } from '@/lib/storage';
import { setLanguage } from '@/lib/i18n';
import type { ThemeSetting } from '@/lib/types';

let host: HTMLElement | null = null;
let root: HTMLDivElement | null = null;
let theme: ThemeSetting = 'auto';

let media: MediaQueryList | null = null;

/** Created lazily: entrypoint modules are also loaded at build time, outside a browser. */
function darkQuery(): MediaQueryList {
  if (!media) {
    media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', paintTheme);
  }
  return media;
}

/**
 * Every ViewQR element lives in one closed shadow root, so page styles cannot
 * leak in and page scripts cannot read scan results.
 */
export function uiRoot(): HTMLDivElement {
  if (root && host?.isConnected) return root;
  host = document.createElement('viewqr-ui');
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = css;
  root = document.createElement('div');
  root.className = 'root';
  shadow.append(style, root);
  document.documentElement.appendChild(host);
  paintTheme();
  return root;
}

function paintTheme(): void {
  if (!root) return;
  const dark = theme === 'dark' || (theme === 'auto' && darkQuery().matches);
  root.dataset.theme = dark ? 'dark' : 'light';
}

export async function loadPreferences(): Promise<void> {
  const settings = await getSettings();
  theme = settings.theme;
  setLanguage(settings.language);
  paintTheme();
}

export function currentTheme(): ThemeSetting {
  return theme;
}

/** Cycles System -> Light -> Dark and stores the choice in extension storage. */
export async function cycleTheme(): Promise<ThemeSetting> {
  const order: ThemeSetting[] = ['auto', 'light', 'dark'];
  theme = order[(order.indexOf(theme) + 1) % order.length] ?? 'auto';
  paintTheme();
  await updateSettings({ theme });
  return theme;
}

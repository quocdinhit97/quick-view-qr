import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { t } from '@/lib/i18n';
import type { IconName } from '@/lib/icons';
import { updateSettings } from '@/lib/storage';
import type { LanguageSetting, ThemeSetting } from '@/lib/types';
import { Icon } from '../popup/common';
import { useSettings, useTheme } from '../popup/hooks';
import '../popup/style.css';
import './style.css';

const ALL_URLS = { origins: ['<all_urls>'] };

const STEPS: Array<{ icon: IconName; title: 'stepAreaTitle' | 'stepPageTitle' | 'stepImageTitle' | 'stepPopupTitle'; desc: 'stepAreaDesc' | 'stepPageDesc' | 'stepImageDesc' | 'stepPopupDesc'; keys?: string[] }> = [
  { icon: 'crop', title: 'stepAreaTitle', desc: 'stepAreaDesc', keys: ['Alt', 'Shift', 'Q'] },
  { icon: 'search', title: 'stepPageTitle', desc: 'stepPageDesc', keys: ['Alt', 'Shift', 'W'] },
  { icon: 'qr', title: 'stepImageTitle', desc: 'stepImageDesc' },
  { icon: 'logo', title: 'stepPopupTitle', desc: 'stepPopupDesc' },
];

/** Chromium browsers expose a shortcuts page; Firefox has no URL for it. */
function shortcutsUrl(): string | null {
  if (import.meta.env.FIREFOX || import.meta.env.SAFARI) return null;
  return import.meta.env.EDGE ? 'edge://extensions/shortcuts' : 'chrome://extensions/shortcuts';
}

function Welcome() {
  const settings = useSettings();
  useTheme(settings.theme);
  const [hoverOn, setHoverOn] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    void browser.permissions.contains(ALL_URLS).then((granted) => setHoverOn(granted && settings.hoverEnabled));
  }, [settings.hoverEnabled]);

  useEffect(() => {
    document.title = `ViewQR: ${t('welcomeTitle')}`;
  }, [settings.language]);

  function enableHover() {
    // Must run directly in the click handler for Firefox.
    browser.permissions.request(ALL_URLS).then((granted) => {
      if (granted) void updateSettings({ hoverEnabled: true });
      else setDenied(true);
    });
  }

  const shortcuts = shortcutsUrl();

  return (
    <div class="welcome-page">
      <header class="hero">
        <img src={browser.runtime.getURL('/icon/128.png')} alt="" width={72} height={72} />
        <h1>{t('welcomeTitle')}</h1>
        <p>{t('welcomeSub')}</p>
      </header>

      <h2 class="section-title">{t('howTo')}</h2>
      <div class="steps">
        {STEPS.map((step) => (
          <div class="step" key={step.title}>
            <span class="step-icon">
              <Icon name={step.icon} size={20} />
            </span>
            <div>
              <strong>{t(step.title)}</strong>
              <p>{t(step.desc)}</p>
              {step.keys && (
                <div class="keys">
                  {step.keys.map((k) => (
                    <kbd key={k}>{k}</kbd>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div class="hover-card">
        <div class="grow">
          <strong>{t('hoverSection')}</strong>
          <p>{t('hoverPitch')}</p>
          <p class="muted small">{t('hoverDesc')}</p>
        </div>
        {hoverOn ? (
          <span class="hover-on">
            <Icon name="check" size={16} />
            {t('hoverOn')}
          </span>
        ) : (
          <button class="btn primary" onClick={enableHover}>{t('enableHover')}</button>
        )}
      </div>
      {denied && <div class="notice warn">{t('hoverDenied')}</div>}

      <div class="prefs">
        <label class="field grow">
          {t('language')}
          <select value={settings.language} onChange={(e) => updateSettings({ language: e.currentTarget.value as LanguageSetting })}>
            <option value="auto">{t('lang.auto')}</option>
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </label>
        <label class="field grow">
          {t('theme')}
          <select value={settings.theme} onChange={(e) => updateSettings({ theme: e.currentTarget.value as ThemeSetting })}>
            <option value="auto">{t('theme.auto')}</option>
            <option value="light">{t('theme.light')}</option>
            <option value="dark">{t('theme.dark')}</option>
          </select>
        </label>
      </div>

      <p class="tip">{t('pinTip')}</p>

      <footer class="welcome-actions">
        {shortcuts && (
          <button class="btn" onClick={() => browser.tabs.create({ url: shortcuts })}>
            {t('changeShortcuts')}
          </button>
        )}
        <button class="btn primary" onClick={() => window.close()}>
          {t('getStarted')}
        </button>
      </footer>
    </div>
  );
}

render(<Welcome />, document.getElementById('app')!);

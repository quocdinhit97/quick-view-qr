import { useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { t } from '@/lib/i18n';
import { exportBackup, importBackup, updateSettings } from '@/lib/storage';
import type { LanguageSetting, Settings, ThemeSetting } from '@/lib/types';
import { downloadText } from './common';

const ALL_URLS = { origins: ['<all_urls>'] };

export function SettingsTab({ settings }: { settings: Settings }) {
  const [message, setMessage] = useState('');
  const [blocklist, setBlocklist] = useState(settings.hoverBlocklist.join('\n'));

  function toggleHover(enabled: boolean) {
    if (!enabled) {
      // Give the "all sites" access back as soon as it is no longer needed.
      void updateSettings({ hoverEnabled: false }).then(() => browser.permissions.remove(ALL_URLS));
      return;
    }
    // permissions.request must run directly inside the click handler (Firefox).
    browser.permissions.request(ALL_URLS).then((granted) => {
      if (granted) void updateSettings({ hoverEnabled: true });
      else setMessage(t('hoverDenied'));
    });
  }

  async function onImport(file: File) {
    try {
      const count = await importBackup(JSON.parse(await file.text()));
      setMessage(t('importDone', { n: count }));
    } catch {
      setMessage(t('importFailed'));
    }
  }

  return (
    <>
      <h2 class="section-title">{t('appearance')}</h2>
      <div class="row">
        <label class="field grow">
          {t('theme')}
          <select value={settings.theme} onChange={(e) => updateSettings({ theme: e.currentTarget.value as ThemeSetting })}>
            <option value="auto">{t('theme.auto')}</option>
            <option value="light">{t('theme.light')}</option>
            <option value="dark">{t('theme.dark')}</option>
          </select>
        </label>
        <label class="field grow">
          {t('language')}
          <select value={settings.language} onChange={(e) => updateSettings({ language: e.currentTarget.value as LanguageSetting })}>
            <option value="auto">{t('lang.auto')}</option>
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>

      <h2 class="section-title">{t('historySection')}</h2>
      <label class="check">
        <input type="checkbox" checked={settings.saveHistory} onChange={(e) => updateSettings({ saveHistory: e.currentTarget.checked })} />
        {t('saveHistory')}
      </label>
      <label class="check">
        <input type="checkbox" checked={settings.saveSourcePage} onChange={(e) => updateSettings({ saveSourcePage: e.currentTarget.checked })} />
        {t('saveSourcePage')}
      </label>
      <label class="row">
        {t('historyLimit')}
        <input
          type="number"
          min={50}
          max={5000}
          step={50}
          style="width:90px"
          value={settings.historyLimit}
          onChange={(e) => {
            const n = Math.min(5000, Math.max(50, Number(e.currentTarget.value) || 500));
            void updateSettings({ historyLimit: n });
          }}
        />
        {t('entries')}
      </label>

      <h2 class="section-title">{t('hoverSection')}</h2>
      <label class="check">
        <input type="checkbox" checked={settings.hoverEnabled} onChange={(e) => toggleHover(e.currentTarget.checked)} />
        <span>
          {t('hoverEnable')}
          <br />
          <span class="muted small">{t('hoverDesc')}</span>
        </span>
      </label>
      {settings.hoverEnabled && (
        <label class="field">
          <span class="small">{t('hoverBlocklist')}</span>
          <textarea
            value={blocklist}
            placeholder="example.com"
            onInput={(e) => setBlocklist(e.currentTarget.value)}
            onBlur={() =>
              updateSettings({
                hoverBlocklist: blocklist
                  .split(/\s+/)
                  .map((d) => d.trim().toLowerCase())
                  .filter(Boolean),
              })
            }
          />
        </label>
      )}

      <h2 class="section-title">{t('backup')}</h2>
      <div class="row">
        <button
          class="btn small"
          onClick={async () => {
            const date = new Date().toISOString().slice(0, 10);
            downloadText(`viewqr-backup-${date}.json`, JSON.stringify(await exportBackup(), null, 2), 'application/json');
          }}
        >
          {t('exportData')}
        </button>
        <label class="btn small">
          {t('importData')}
          <input
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) void onImport(file);
            }}
          />
        </label>
      </div>
      {message && <div class="notice warn">{message}</div>}

      <button class="btn small" style="align-self:flex-start" onClick={() => browser.tabs.create({ url: browser.runtime.getURL('/welcome.html') })}>
        {t('openGuide')}
      </button>
      <p class="muted small">{t('privacy')}</p>
    </>
  );
}

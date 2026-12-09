import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { t, type MessageKey } from '@/lib/i18n';
import { CreateTab } from './CreateTab';
import { HistoryTab } from './HistoryTab';
import { useSettings, useTheme } from './hooks';
import { onEditInCreate } from './nav';
import { UndoBar } from './undo';
import { SavedTab } from './SavedTab';
import { ScanTab } from './ScanTab';
import { SettingsTab } from './SettingsTab';

const TABS = ['scan', 'history', 'saved', 'create', 'settings'] as const;
type Tab = (typeof TABS)[number];

export function App() {
  const settings = useSettings();
  useTheme(settings.theme);
  const [tab, setTab] = useState<Tab>('scan');
  const [prefill, setPrefill] = useState<{ text: string; n: number }>();

  useEffect(
    () =>
      onEditInCreate((text) => {
        setPrefill((p) => ({ text, n: (p?.n ?? 0) + 1 }));
        setTab('create');
      }),
    [],
  );

  return (
    <>
      <header class="top">
        <span class="brand">
          <img src={browser.runtime.getURL('/icon/48.png')} alt="" />
          ViewQR
        </span>
      </header>
      <nav class="tabs" role="tablist">
        {TABS.map((id) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {t(`tab.${id}` as MessageKey)}
          </button>
        ))}
      </nav>
      <main>
        {tab === 'scan' && <ScanTab settings={settings} onViewAll={() => setTab('history')} />}
        {tab === 'history' && <HistoryTab />}
        {tab === 'saved' && <SavedTab />}
        {tab === 'create' && <CreateTab key={prefill?.n ?? 0} prefill={prefill?.text} />}
        {tab === 'settings' && <SettingsTab settings={settings} />}
      </main>
      <UndoBar />
    </>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { browser, type Browser } from 'wxt/browser';
import { decodeBlob } from '@/lib/decoder';
import { describe } from '@/lib/describe';
import { t } from '@/lib/i18n';
import { isSensitive, toScanResult } from '@/lib/parsers';
import { isRestrictedUrl } from '@/lib/restricted';
import { addHistory, addSaved } from '@/lib/storage';
import type { ScanResult, Settings } from '@/lib/types';
import { RawText, CopyButton, KindChip, OpenButton, send, Warnings } from './common';
import { PageQr } from './PageQr';
import { Recent } from './Recent';

export function ScanTab({ settings, onViewAll }: { settings: Settings; onViewAll: () => void }) {
  const [tab, setTab] = useState<Browser.tabs.Tab>();
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [results, setResults] = useState<ScanResult[] | null>(null);

  useEffect(() => {
    void browser.tabs.query({ active: true, currentWindow: true }).then(([active]) => setTab(active));
  }, []);

  // Paste an image anywhere in the popup to decode it.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'));
      if (file) void decodeFile(file);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [settings]);

  const restricted = !tab || isRestrictedUrl(tab.url);

  async function run(type: 'viewqr:start-snip' | 'viewqr:scan-viewport') {
    if (!tab?.id) return;
    await send({ type, tabId: tab.id });
    window.close();
  }

  async function decodeFile(file: Blob) {
    setBusy(true);
    try {
      const found = (await decodeBlob(file)).map((c) => toScanResult(c));
      setResults(found);
      if (settings.saveHistory) {
        await addHistory(
          found.filter((r) => !isSensitive(r.parsed)).map((r) => ({ text: r.text, format: r.format, kind: r.parsed.kind })),
          settings.historyLimit,
        );
      }
    } catch {
      setResults([]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {restricted ? (
        <div class="notice warn">{t('restrictedPage')}</div>
      ) : (
        <div class="row">
          <button class="btn primary block" onClick={() => run('viewqr:start-snip')}>{t('scanArea')}</button>
          <button class="btn block" onClick={() => run('viewqr:scan-viewport')}>{t('scanPage')}</button>
        </div>
      )}
      <p class="muted small" style="margin:0">{t('shortcuts')}</p>

      <Recent onViewAll={onViewAll} />

      <label
        class={`dropzone ${over ? 'over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = e.dataTransfer?.files?.[0];
          if (file) void decodeFile(file);
        }}
      >
        <span>{busy ? t('decoding') : t('dropImage')}</span>
        <span class="btn small">{t('chooseImage')}</span>
        <input
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = (e.currentTarget as HTMLInputElement).files?.[0];
            if (file) void decodeFile(file);
          }}
        />
      </label>

      {results && results.length === 0 && <div class="notice warn">{t('noneInImage')}</div>}
      {results && results.length > 0 && (
        <ul class="list">
          {results.map((r) => (
            <ResultItem key={r.text} result={r} />
          ))}
        </ul>
      )}

      {!restricted && tab?.url && (
        <>
          <h2 class="section-title">{t('pageQr')}</h2>
          <PageQr url={tab.url} title={tab.title} />
        </>
      )}
    </>
  );
}

function ResultItem({ result }: { result: ScanResult }) {
  const summary = describe(result.text, result.parsed);
  const [saved, setSaved] = useState(false);
  return (
    <li class="item">
      <div class="item-head">
        <KindChip parsed={result.parsed} warn={summary.warn} />
        <div class="grow">
          <div class="item-title">{summary.primary}</div>
          {summary.secondary && <div class="item-sub">{summary.secondary}</div>}
        </div>
      </div>
      <Warnings parsed={result.parsed} />
      <RawText text={result.text} />
      <div class="row wrap">
        <OpenButton text={result.text} parsed={result.parsed} />
        <CopyButton text={result.text} />
        {result.parsed.kind !== 'otp' && (
          <button
            class="btn small"
            disabled={saved}
            onClick={async () => {
              await addSaved({ text: result.text, format: result.format, origin: 'scan' });
              setSaved(true);
            }}
          >
            {saved ? t('saved') : t('save')}
          </button>
        )}
      </div>
    </li>
  );
}

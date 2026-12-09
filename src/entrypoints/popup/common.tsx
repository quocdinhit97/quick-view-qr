import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { describe } from '@/lib/describe';
import { t, type MessageKey } from '@/lib/i18n';
import type { ToBackground } from '@/lib/messages';
import { qrPng } from '@/lib/qrgen';
import { ICONS, type IconName } from '@/lib/icons';
import type { ParsedContent, Warning } from '@/lib/types';

export function send(message: ToBackground): Promise<unknown> {
  return browser.runtime.sendMessage(message);
}

export function KindChip({ parsed, warn }: { parsed: ParsedContent; warn?: boolean }) {
  return <span class={`chip ${warn ? 'warn' : ''}`}>{t(`kind.${parsed.kind}` as MessageKey)}</span>;
}

export function CopyButton({ text, label = t('copy') }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      class="btn small"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? t('copied') : label}
    </button>
  );
}

/** Opens links through the background script, which re-checks the scheme. */
export function OpenButton({ text, parsed }: { text: string; parsed: ParsedContent }) {
  const summary = describe(text, parsed);
  const [armed, setArmed] = useState(!summary.warn);
  if (!summary.openUrl) return null;
  return (
    <button
      class={`btn small ${armed ? 'primary' : ''}`}
      onClick={async () => {
        if (!armed) return setArmed(true);
        await send({ type: 'viewqr:open', url: summary.openUrl! });
        window.close();
      }}
    >
      {parsed.kind === 'product' ? t('searchWeb') : armed && summary.warn ? t('openAnyway') : t('open')}
    </button>
  );
}

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Long text clamped to three lines, expandable, wrapping anywhere so URLs never overflow. */
export function RawText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 110 || text.split('\n').length > 3;
  return (
    <div class={`rawbox ${open ? 'open' : ''}`}>
      <div class="rawbox-text">{text}</div>
      {long && (
        <button class="rawbox-toggle" onClick={() => setOpen(!open)}>
          {open ? t('showLess') : t('showMore')}
        </button>
      )}
    </div>
  );
}

type AlertLevel = 'warn' | 'info' | 'danger';

function AlertList({ items }: { items: Array<{ level: AlertLevel; title: string; desc?: string }> }) {
  if (items.length === 0) return null;
  return (
    <ul class="alerts">
      {items.map((a) => (
        <li class={`alert ${a.level}`} key={a.title}>
          <span class="alert-icon">
            <Icon name={a.level === 'info' ? 'info' : a.level === 'danger' ? 'block' : 'warn'} size={14} />
          </span>
          <div>
            <strong>{a.title}</strong>
            {a.desc && <p>{a.desc}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

const warningItem = (w: Warning) => ({
  level: w.level as AlertLevel,
  title: t(`warn.${w.kind}.title` as MessageKey),
  desc: t(`warn.${w.kind}.desc` as MessageKey, { detail: w.detail ?? '' }),
});

/** Lists the security notes for a parsed code. */
export function Warnings({ parsed }: { parsed: ParsedContent }) {
  if (parsed.kind === 'url') return <AlertList items={parsed.warnings.map(warningItem)} />;
  if ((parsed.kind === 'vietqr' || parsed.kind === 'emv') && !parsed.crcValid) {
    return <AlertList items={[{ level: 'danger', title: t('crcInvalid') }]} />;
  }
  if (parsed.kind === 'blocked') return <AlertList items={[{ level: 'danger', title: t('kind.blocked'), desc: t('blockedDesc', { scheme: parsed.scheme }) }]} />;
  if (parsed.kind === 'otp') return <AlertList items={[{ level: 'warn', title: t('kind.otp'), desc: t('otpWarn') }]} />;
  return null;
}

export function QrImage({ text, size = 512 }: { text: string; size?: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    if (!text) return setSrc('');
    qrPng(text, size)
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(''));
    return () => {
      alive = false;
    };
  }, [text, size]);
  if (!src) return null;
  return (
    <div class="qr">
      <img src={src} alt={t('generatedTitle')} />
    </div>
  );
}

export function download(filename: string, href: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
}

export function downloadText(filename: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  download(filename, url);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function timeAgo(ts: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' }).format(ts);
}

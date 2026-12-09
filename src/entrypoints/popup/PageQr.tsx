import { useState } from 'preact/hooks';
import { t } from '@/lib/i18n';
import { qrPng } from '@/lib/qrgen';
import { addSaved } from '@/lib/storage';
import { download, Icon, QrImage, RawText, send } from './common';
import { slug } from './SavedTab';

interface Target {
  name: string;
  /** Builds the share URL for a page link and title. */
  href: (url: string, title: string) => string;
}

const enc = encodeURIComponent;

/** Share pages that accept a link through the URL (no SDK, no tracking scripts). */
const TARGETS: Target[] = [
  { name: 'Facebook', href: (u) => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}` },
  { name: 'X', href: (u, ti) => `https://x.com/intent/post?url=${enc(u)}&text=${enc(ti)}` },
  { name: 'Telegram', href: (u, ti) => `https://t.me/share/url?url=${enc(u)}&text=${enc(ti)}` },
  { name: 'WhatsApp', href: (u, ti) => `https://wa.me/?text=${enc(`${ti} ${u}`.trim())}` },
  { name: 'LinkedIn', href: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}` },
  { name: 'Reddit', href: (u, ti) => `https://www.reddit.com/submit?url=${enc(u)}&title=${enc(ti)}` },
  { name: 'Email', href: (u, ti) => `mailto:?subject=${enc(ti)}&body=${enc(u)}` },
];

async function pngBlob(text: string): Promise<Blob> {
  return (await fetch(await qrPng(text, 1024))).blob();
}

export function PageQr({ url, title = '' }: { url: string; title?: string }) {
  const [flash, setFlash] = useState<string | null>(null);
  const done = (key: string) => {
    setFlash(key);
    setTimeout(() => setFlash(null), 1300);
  };

  async function copyImage() {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob(url) })]);
    done('qr');
  }

  async function copyLink() {
    await navigator.clipboard.writeText(url);
    done('link');
  }

  /** The system share sheet can send the QR image itself (Windows, macOS, ChromeOS, Android). */
  async function nativeShare() {
    const file = new File([await pngBlob(url)], `${slug(title || 'viewqr')}-qr.png`, { type: 'image/png' });
    const data: ShareData = { title, url, files: [file] };
    try {
      if (navigator.canShare?.(data)) await navigator.share(data);
      else await navigator.share({ title, url });
    } catch {
      // Cancelled by the user.
    }
  }

  const canNativeShare = typeof navigator.share === 'function';

  return (
    <div class="pageqr">
      <div class="pageqr-main">
        <QrImage text={url} />
        <div class="pageqr-actions">
          <button class="btn small primary" onClick={copyImage}>
            <Icon name={flash === 'qr' ? 'check' : 'qr'} size={14} />
            {flash === 'qr' ? t('copied') : t('copyQr')}
          </button>
          <button class="btn small" onClick={copyLink}>
            <Icon name={flash === 'link' ? 'check' : 'copy'} size={14} />
            {flash === 'link' ? t('copied') : t('copyLink')}
          </button>
          <button class="btn small" onClick={async () => download(`${slug(title || 'viewqr')}-qr.png`, await qrPng(url, 1024))}>
            <Icon name="download" size={14} />
            PNG
          </button>
          <button
            class="btn small"
            onClick={async () => {
              await addSaved({ text: url, label: title, origin: 'manual' });
              done('save');
            }}
          >
            <Icon name={flash === 'save' ? 'check' : 'save'} size={14} />
            {flash === 'save' ? t('saved') : t('save')}
          </button>
        </div>
      </div>

      <div class="share">
        <span class="share-label">{t('share')}</span>
        <div class="share-list">
          {TARGETS.map((target) => (
            <button key={target.name} class="share-chip" onClick={() => send({ type: 'viewqr:open', url: target.href(url, title) })}>
              {target.name}
            </button>
          ))}
          {canNativeShare && (
            <button class="share-chip" onClick={nativeShare}>
              {t('shareMore')}
            </button>
          )}
        </div>
      </div>

      <RawText text={url} />
    </div>
  );
}

import { useMemo, useState } from 'preact/hooks';
import { describe } from '@/lib/describe';
import { t } from '@/lib/i18n';
import { parseContent } from '@/lib/parsers';
import { qrPng } from '@/lib/qrgen';
import { removeSaved, restoreSaved, updateSaved } from '@/lib/storage';
import { editInCreate } from './nav';
import { showUndo } from './undo';
import { Icon } from './common';
import type { SavedEntry } from '@/lib/types';
import { RawText, CopyButton, download, KindChip, OpenButton, QrImage, Warnings } from './common';
import { useSaved } from './hooks';

export function SavedTab() {
  const saved = useSaved();
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? saved.filter((e) => e.label.toLowerCase().includes(q) || e.text.toLowerCase().includes(q)) : saved;
  }, [saved, query]);

  if (saved.length === 0) return <div class="empty">{t('emptySaved')}</div>;

  return (
    <>
      <input type="search" placeholder={t('search')} value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
      <ul class="list">
        {filtered.map((entry) => (
          <SavedItem key={entry.id} entry={entry} />
        ))}
      </ul>
    </>
  );
}

function SavedItem({ entry }: { entry: SavedEntry }) {
  const [open, setOpen] = useState(false);
  const parsed = useMemo(() => parseContent(entry.text, entry.format), [entry]);
  const summary = describe(entry.text, parsed);
  const isQr = /QR/i.test(entry.format);

  return (
    <li class="item">
      <div class="item-head" onClick={() => setOpen(!open)} role="button" aria-expanded={open}>
        <KindChip parsed={parsed} warn={summary.warn} />
        <div class="grow">
          <div class="item-title">{entry.label}</div>
          <div class="item-sub">{summary.primary}</div>
        </div>
      </div>
      {open && (
        <>
          <Warnings parsed={parsed} />
          {isQr && <QrImage text={entry.text} />}
          <RawText text={entry.text} />
        </>
      )}
      <div class="row wrap">
        <OpenButton text={entry.text} parsed={parsed} />
        <CopyButton text={entry.text} />
        {isQr && (
          <button class="btn small" onClick={async () => download(`${slug(entry.label)}.png`, await qrPng(entry.text, 1024))}>
            PNG
          </button>
        )}
        <button
          class="btn small"
          onClick={() => {
            const label = prompt(t('rename'), entry.label);
            if (label !== null && label.trim()) void updateSaved(entry.id, { label: label.trim() });
          }}
        >
          {t('rename')}
        </button>
        {parsed.kind === 'vietqr' && (
          <button class="btn small" onClick={() => editInCreate(entry.text)}>
            <Icon name="edit" size={13} />
            {t('editVietQr')}
          </button>
        )}
        <button
          class="btn small danger"
          onClick={async () => {
            await removeSaved(entry.id);
            showUndo(t('deleted'), () => restoreSaved(entry));
          }}
        >
          {t('delete')}
        </button>
      </div>
    </li>
  );
}

export function slug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/gi, 'd')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40)
      .toLowerCase() || 'viewqr'
  );
}

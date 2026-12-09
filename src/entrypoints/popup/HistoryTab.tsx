import { useMemo, useState } from 'preact/hooks';
import { describe } from '@/lib/describe';
import { t, type MessageKey } from '@/lib/i18n';
import { parseContent } from '@/lib/parsers';
import { addSaved, clearHistory, removeHistory, restoreHistory } from '@/lib/storage';
import { editInCreate } from './nav';
import { showUndo } from './undo';
import { Icon } from './common';
import type { ContentKind, HistoryEntry } from '@/lib/types';
import { RawText, CopyButton, KindChip, OpenButton, timeAgo, Warnings } from './common';
import { useHistory } from './hooks';

export function HistoryTab() {
  const history = useHistory();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<ContentKind | 'all'>('all');

  const kinds = useMemo(() => Array.from(new Set(history.map((e) => e.kind))), [history]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter(
      (e) =>
        (kind === 'all' || e.kind === kind) &&
        (!q || e.text.toLowerCase().includes(q) || e.source?.title?.toLowerCase().includes(q) || e.source?.url.toLowerCase().includes(q)),
    );
  }, [history, query, kind]);

  if (history.length === 0) return <div class="empty">{t('emptyHistory')}</div>;

  return (
    <>
      <div class="row">
        <input class="grow" type="search" placeholder={t('search')} value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
        <select style="width:auto" value={kind} onChange={(e) => setKind(e.currentTarget.value as ContentKind | 'all')}>
          <option value="all">{t('all')}</option>
          {kinds.map((k) => (
            <option key={k} value={k}>{t(`kind.${k}` as MessageKey)}</option>
          ))}
        </select>
      </div>
      <ul class="list">
        {filtered.map((entry) => (
          <HistoryItem key={entry.id} entry={entry} />
        ))}
      </ul>
      <button
        class="btn danger small"
        style="align-self:flex-start"
        onClick={async () => {
          const snapshot = history;
          await clearHistory();
          showUndo(t('historyCleared'), () => restoreHistory(snapshot));
        }}
      >
        {t('clearAll')}
      </button>
    </>
  );
}

function HistoryItem({ entry }: { entry: HistoryEntry }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const parsed = useMemo(() => parseContent(entry.text, entry.format, entry.source?.url), [entry]);
  const summary = describe(entry.text, parsed);
  let sourceHost = '';
  try {
    sourceHost = entry.source ? new URL(entry.source.url).hostname : '';
  } catch {
    // ignore
  }

  return (
    <li class="item">
      <div class="item-head" onClick={() => setOpen(!open)} role="button" aria-expanded={open}>
        <KindChip parsed={parsed} warn={summary.warn} />
        <div class="grow">
          <div class="item-title">{summary.primary}</div>
          <div class="item-sub">
            {timeAgo(entry.createdAt)}
            {sourceHost && ` · ${t('from')} ${sourceHost}`}
          </div>
        </div>
      </div>
      {open && (
        <>
          <Warnings parsed={parsed} />
          <RawText text={entry.text} />
          {entry.source?.title && <div class="item-sub" title={entry.source.url}>{entry.source.title}</div>}
        </>
      )}
      <div class="row wrap">
        <OpenButton text={entry.text} parsed={parsed} />
        <CopyButton text={entry.text} />
        <button
          class="btn small"
          disabled={saved}
          onClick={async () => {
            await addSaved({ text: entry.text, format: entry.format, origin: 'scan' });
            setSaved(true);
          }}
        >
          {saved ? t('saved') : t('save')}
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
            await removeHistory(entry.id);
            showUndo(t('deleted'), () => restoreHistory([entry]));
          }}
        >
          {t('delete')}
        </button>
      </div>
    </li>
  );
}

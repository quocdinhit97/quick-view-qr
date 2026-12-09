import { useMemo, useState } from 'preact/hooks';
import { describe } from '@/lib/describe';
import { t } from '@/lib/i18n';
import { parseContent } from '@/lib/parsers';
import type { HistoryEntry } from '@/lib/types';
import { Icon, KindChip, send } from './common';
import { useHistory } from './hooks';

/** The last three scans at the top of the Scan tab, one click to open or copy. */
export function Recent({ onViewAll }: { onViewAll: () => void }) {
  const history = useHistory();
  const items = history.slice(0, 3);
  if (items.length === 0) return null;
  return (
    <section class="recent">
      <div class="recent-head">
        <h2 class="section-title" style="margin:0">{t('recent')}</h2>
        <button class="link-btn" onClick={onViewAll}>{t('viewAll')}</button>
      </div>
      {items.map((entry) => (
        <RecentItem key={entry.id} entry={entry} />
      ))}
    </section>
  );
}

function RecentItem({ entry }: { entry: HistoryEntry }) {
  const parsed = useMemo(() => parseContent(entry.text, entry.format, entry.source?.url), [entry]);
  const info = describe(entry.text, parsed);
  const [armed, setArmed] = useState(!info.warn);
  const [copied, setCopied] = useState(false);

  return (
    <div class="recent-item">
      <KindChip parsed={parsed} warn={info.warn} />
      <div class="grow">
        <div class="item-title" title={entry.text}>{info.primary}</div>
      </div>
      {info.openUrl && (
        <button
          class="icon-btn"
          style={armed && info.warn ? 'background:var(--warn);color:#fff' : undefined}
          title={armed && info.warn ? t('openAnyway') : t('open')}
          aria-label={t('open')}
          onClick={async () => {
            if (!armed) return setArmed(true);
            await send({ type: 'viewqr:open', url: info.openUrl! });
            window.close();
          }}
        >
          <Icon name={info.warn ? 'warn' : 'open'} size={15} />
        </button>
      )}
      <button
        class="icon-btn"
        title={t('copy')}
        aria-label={t('copy')}
        onClick={async () => {
          await navigator.clipboard.writeText(entry.text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
      >
        <Icon name={copied ? 'check' : 'copy'} size={15} />
      </button>
    </div>
  );
}

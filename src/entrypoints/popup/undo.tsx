import { useEffect, useState } from 'preact/hooks';
import { t } from '@/lib/i18n';

interface UndoItem {
  id: number;
  message: string;
  undo: () => Promise<void> | void;
}

type Listener = (item: UndoItem | null) => void;
const listeners = new Set<Listener>();
let seq = 0;

/** Shows "message · Undo" at the bottom of the popup for a few seconds. */
export function showUndo(message: string, undo: UndoItem['undo']): void {
  const item = { id: ++seq, message, undo };
  for (const listener of listeners) listener(item);
}

const DURATION_MS = 6000;

export function UndoBar() {
  const [item, setItem] = useState<UndoItem | null>(null);

  useEffect(() => {
    const listener: Listener = (next) => setItem(next);
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, []);

  useEffect(() => {
    if (!item) return;
    const timer = setTimeout(() => setItem((cur) => (cur?.id === item.id ? null : cur)), DURATION_MS);
    return () => clearTimeout(timer);
  }, [item]);

  if (!item) return null;
  return (
    <div class="undo-bar" role="status">
      <span class="grow">{item.message}</span>
      <button
        class="undo-btn"
        onClick={async () => {
          setItem(null);
          await item.undo();
        }}
      >
        {t('undo')}
      </button>
    </div>
  );
}

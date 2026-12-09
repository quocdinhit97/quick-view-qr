import { browser } from 'wxt/browser';
import { DEFAULT_SETTINGS, type HistoryEntry, type SavedEntry, type Settings } from './types';
import { isSensitive, parseContent } from './parsers';

export const KEYS = {
  settings: 'viewqr.settings',
  history: 'viewqr.history',
  saved: 'viewqr.saved',
} as const;

export function newId(): string {
  return crypto.randomUUID();
}

export async function getSettings(): Promise<Settings> {
  const data = await browser.storage.local.get(KEYS.settings);
  return { ...DEFAULT_SETTINGS, ...((data[KEYS.settings] as Partial<Settings>) ?? {}) };
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await browser.storage.local.set({ [KEYS.settings]: next });
  return next;
}

export async function getHistory(): Promise<HistoryEntry[]> {
  const data = await browser.storage.local.get(KEYS.history);
  return (data[KEYS.history] as HistoryEntry[]) ?? [];
}

/** Adds entries to the top of the history, moving repeats up instead of duplicating them. */
export async function addHistory(entries: Omit<HistoryEntry, 'id' | 'createdAt'>[], limit: number): Promise<void> {
  if (entries.length === 0) return;
  const now = Date.now();
  const incoming = entries.map((e, i) => ({ ...e, id: newId(), createdAt: now - i }));
  const keys = new Set(incoming.map((e) => `${e.format}\u0000${e.text}`));
  const rest = (await getHistory()).filter((e) => !keys.has(`${e.format}\u0000${e.text}`));
  await browser.storage.local.set({ [KEYS.history]: [...incoming, ...rest].slice(0, limit) });
}

export async function removeHistory(id: string): Promise<void> {
  const list = (await getHistory()).filter((e) => e.id !== id);
  await browser.storage.local.set({ [KEYS.history]: list });
}

/** Puts entries back (undo), keeping the list sorted by date. */
export async function restoreHistory(entries: HistoryEntry[]): Promise<void> {
  const current = await getHistory();
  const ids = new Set(current.map((e) => e.id));
  const merged = [...current, ...entries.filter((e) => !ids.has(e.id))].sort((a, b) => b.createdAt - a.createdAt);
  const { historyLimit } = await getSettings();
  await browser.storage.local.set({ [KEYS.history]: merged.slice(0, historyLimit) });
}

export async function restoreSaved(entry: SavedEntry): Promise<void> {
  const current = await getSaved();
  if (current.some((e) => e.id === entry.id)) return;
  const merged = [...current, entry].sort((a, b) => b.createdAt - a.createdAt);
  await browser.storage.local.set({ [KEYS.saved]: merged });
}

export async function clearHistory(): Promise<void> {
  await browser.storage.local.set({ [KEYS.history]: [] });
}

export async function getSaved(): Promise<SavedEntry[]> {
  const data = await browser.storage.local.get(KEYS.saved);
  return (data[KEYS.saved] as SavedEntry[]) ?? [];
}

export async function addSaved(input: { text: string; format?: string; label?: string; origin: SavedEntry['origin'] }): Promise<SavedEntry> {
  const format = input.format ?? 'QRCode';
  const entry: SavedEntry = {
    id: newId(),
    text: input.text,
    format,
    kind: parseContent(input.text, format).kind,
    label: input.label?.trim() || input.text.slice(0, 60),
    createdAt: Date.now(),
    origin: input.origin,
  };
  const list = (await getSaved()).filter((e) => e.text !== entry.text);
  await browser.storage.local.set({ [KEYS.saved]: [entry, ...list] });
  return entry;
}

export async function updateSaved(id: string, patch: Partial<Pick<SavedEntry, 'label'>>): Promise<void> {
  const list = (await getSaved()).map((e) => (e.id === id ? { ...e, ...patch } : e));
  await browser.storage.local.set({ [KEYS.saved]: list });
}

export async function removeSaved(id: string): Promise<void> {
  const list = (await getSaved()).filter((e) => e.id !== id);
  await browser.storage.local.set({ [KEYS.saved]: list });
}

export interface BackupFile {
  app: 'ViewQR';
  version: 1;
  exportedAt: string;
  history: HistoryEntry[];
  saved: SavedEntry[];
}

export async function exportBackup(): Promise<BackupFile> {
  return {
    app: 'ViewQR',
    version: 1,
    exportedAt: new Date().toISOString(),
    history: await getHistory(),
    saved: await getSaved(),
  };
}

const MAX_TEXT = 8192;
const str = (v: unknown, max = MAX_TEXT): string | undefined => (typeof v === 'string' && v.length <= max ? v : undefined);

/**
 * Rebuilds an entry from a backup file field by field, so a hand edited or
 * hostile file cannot store unexpected shapes (and crash the popup later).
 * The content kind is recomputed instead of trusted.
 */
function cleanBase(raw: unknown): Pick<HistoryEntry, 'id' | 'text' | 'format' | 'kind' | 'createdAt'> | null {
  const e = raw as Record<string, unknown> | null;
  const id = str(e?.id, 100);
  const text = str(e?.text);
  if (!id || !text) return null;
  const format = str(e?.format, 40) ?? 'QRCode';
  const createdAt = typeof e?.createdAt === 'number' && Number.isFinite(e.createdAt) ? e.createdAt : Date.now();
  return { id, text, format, kind: parseContent(text, format).kind, createdAt };
}

function cleanHistory(raw: unknown): HistoryEntry | null {
  const base = cleanBase(raw);
  if (!base) return null;
  // Same rule as live scans: 2FA secrets and Wi-Fi passwords never enter history.
  if (isSensitive(parseContent(base.text, base.format))) return null;
  const src = (raw as { source?: { url?: unknown; title?: unknown } }).source;
  const url = str(src?.url, 2048);
  const source = url && /^https?:\/\//i.test(url) ? { url, title: str(src?.title, 500) } : undefined;
  return { ...base, source };
}

function cleanSaved(raw: unknown): SavedEntry | null {
  const base = cleanBase(raw);
  if (!base) return null;
  const e = raw as { label?: unknown; origin?: unknown };
  const origin: SavedEntry['origin'] = e.origin === 'manual' ? 'manual' : 'scan';
  return { ...base, label: str(e.label, 200) || base.text.slice(0, 60), origin };
}

/** Merges a backup into the current data. Returns how many entries were added. */
export async function importBackup(raw: unknown): Promise<number> {
  const file = raw as Partial<BackupFile>;
  if (!file || file.app !== 'ViewQR' || !Array.isArray(file.history) || !Array.isArray(file.saved)) {
    throw new Error('Invalid backup file');
  }
  const [history, saved] = [await getHistory(), await getSaved()];
  const historyIds = new Set(history.map((e) => e.id));
  const savedIds = new Set(saved.map((e) => e.id));
  const newHistory = file.history.map(cleanHistory).filter((e): e is HistoryEntry => !!e && !historyIds.has(e.id));
  const newSaved = file.saved.map(cleanSaved).filter((e): e is SavedEntry => !!e && !savedIds.has(e.id));
  const settings = await getSettings();
  await browser.storage.local.set({
    [KEYS.history]: [...history, ...newHistory].sort((a, b) => b.createdAt - a.createdAt).slice(0, settings.historyLimit),
    [KEYS.saved]: [...saved, ...newSaved].sort((a, b) => b.createdAt - a.createdAt),
  });
  return newHistory.length + newSaved.length;
}

/** Tiny event bus so list items can send a code to the Create tab for editing. */
type Listener = (text: string) => void;
const listeners = new Set<Listener>();

export function editInCreate(text: string): void {
  for (const listener of listeners) listener(text);
}

export function onEditInCreate(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

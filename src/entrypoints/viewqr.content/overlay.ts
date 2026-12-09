import { t } from '@/lib/i18n';
import type { Region } from '@/lib/messages';
import { h, icon } from './dom';
import { uiRoot } from './ui';

let teardown: (() => void) | null = null;

export function closeOverlay(): void {
  teardown?.();
  teardown = null;
}

const MIN_SIZE = 8;

/**
 * Dims the page and lets the user drag a rectangle with mouse, touch or pen.
 * Resolves with the rectangle in CSS pixels, or null when cancelled.
 */
export function selectRegion(): Promise<Region | null> {
  closeOverlay();
  return new Promise((resolve) => {
    const selection = h('div', { class: 'selection' }, h('span', { class: 'size' }));
    const cancelBtn = h('button', { class: 'cancel' }, t('cancel'));
    const hint = h('div', { class: 'hint' }, icon('logo', 16), h('span', {}, t('dragHint')), h('kbd', {}, 'Esc'), cancelBtn);
    const overlay = h('div', { class: 'overlay', role: 'application', 'aria-label': t('dragHint') }, selection);
    const root = uiRoot();
    root.append(overlay, hint);

    let start: { x: number; y: number } | null = null;
    let rect = { x: 0, y: 0, width: 0, height: 0 };
    let pointerId: number | null = null;

    const finish = (region: Region | null) => {
      cleanup();
      resolve(region);
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      pointerId = e.pointerId;
      overlay.setPointerCapture(e.pointerId);
      start = { x: e.clientX, y: e.clientY };
      rect = { x: start.x, y: start.y, width: 0, height: 0 };
      overlay.classList.add('selecting');
      hint.style.display = 'none';
      draw();
    };

    const onMove = (e: PointerEvent) => {
      if (!start || e.pointerId !== pointerId) return;
      e.preventDefault();
      const x = Math.max(0, Math.min(e.clientX, window.innerWidth));
      const y = Math.max(0, Math.min(e.clientY, window.innerHeight));
      rect = {
        x: Math.min(start.x, x),
        y: Math.min(start.y, y),
        width: Math.abs(x - start.x),
        height: Math.abs(y - start.y),
      };
      draw();
    };

    const onUp = (e: PointerEvent) => {
      if (!start || e.pointerId !== pointerId) return;
      e.preventDefault();
      start = null;
      if (rect.width < MIN_SIZE || rect.height < MIN_SIZE) {
        overlay.classList.remove('selecting');
        selection.style.display = 'none';
        hint.style.display = '';
        return;
      }
      finish({ ...rect, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight });
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finish(null);
      }
    };

    function draw() {
      selection.style.display = 'block';
      selection.style.left = `${rect.x}px`;
      selection.style.top = `${rect.y}px`;
      selection.style.width = `${rect.width}px`;
      selection.style.height = `${rect.height}px`;
      (selection.firstChild as HTMLElement).textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
    }

    function cleanup() {
      overlay.removeEventListener('pointerdown', onDown);
      overlay.removeEventListener('pointermove', onMove);
      overlay.removeEventListener('pointerup', onUp);
      overlay.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      hint.remove();
      teardown = null;
    }

    overlay.addEventListener('pointerdown', onDown);
    overlay.addEventListener('pointermove', onMove);
    overlay.addEventListener('pointerup', onUp);
    overlay.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey, true);
    cancelBtn.addEventListener('click', () => finish(null));
    teardown = () => finish(null);
  });
}

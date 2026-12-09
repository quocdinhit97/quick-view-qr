import { browser } from 'wxt/browser';
import { t, type MessageKey } from '@/lib/i18n';
import type { DecodeResponse, ToBackground } from '@/lib/messages';
import { getSettings } from '@/lib/storage';
import type { ScanResult } from '@/lib/types';
import { describe } from '@/lib/describe';
import { copyText, h, icon } from './dom';
import { isPanelOpen, showLinkWarning, showResults } from './panel';
import { uiRoot } from './ui';

const DELAY_MS = 350;
const MIN_SIDE = 64;
const MAX_RATIO = 1.6;

const cache = new Map<string, ScanResult[] | null>();
let timer: number | undefined;
let badge: HTMLElement | null = null;
let badgeTarget: Element | null = null;
let hideTimer: number | undefined;
let active = false;

/** Bumped on every image load, so a reused <img> with the same src is decoded again. */
const loadVersion = new WeakMap<Element, number>();
const MAX_CACHE = 100;

/** FNV-1a: cheap content fingerprint for canvas pixels and data URLs. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

interface Snapshot {
  /** Identifies the current content, not the element: redrawn codes get a new key. */
  key: string;
  message: ToBackground;
}

function snapshot(el: Element): Snapshot | null {
  const page = { pageUrl: location.href, pageTitle: document.title, record: false };
  if (el instanceof HTMLImageElement) {
    const src = el.currentSrc || el.src;
    if (!src) return null;
    const id = src.startsWith('data:') ? `data:${hash(src)}` : src;
    return {
      key: `img:${id}#${loadVersion.get(el) ?? 0}:${el.naturalWidth}x${el.naturalHeight}`,
      message: { type: 'viewqr:decode-url', src, ...page },
    };
  }
  if (el instanceof HTMLCanvasElement) {
    try {
      const image = el.toDataURL('image/png');
      return { key: `canvas:${hash(image)}`, message: { type: 'viewqr:decode', image, ...page } };
    } catch {
      return null; // tainted canvas
    }
  }
  return null;
}

function remember(key: string, value: ScanResult[] | null): void {
  cache.set(key, value);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
}

function isVisible(el: Element): boolean {
  for (let node: Element | null = el, depth = 0; node && depth < 6; node = node.parentElement, depth++) {
    const style = getComputedStyle(node);
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) < 0.1) return false;
  }
  return true;
}

/**
 * The topmost visible image or canvas under the pointer. Pages often stack
 * the previous code under (or invisibly over) the new one, or cover images
 * with a transparent link layer.
 */
function pickTarget(x: number, y: number): Element | null {
  for (const el of document.elementsFromPoint(x, y)) {
    if (isCandidate(el) && isVisible(el)) return el;
  }
  return null;
}

/** Only roughly square, reasonably large images can hold a QR code worth previewing. */
function isCandidate(el: Element): boolean {
  if (!(el instanceof HTMLImageElement || el instanceof HTMLCanvasElement)) return false;
  const r = el.getBoundingClientRect();
  if (r.width < MIN_SIDE || r.height < MIN_SIDE) return false;
  const ratio = r.width / r.height;
  return ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO;
}

async function decode(message: ToBackground): Promise<ScanResult[] | null> {
  try {
    const res = (await browser.runtime.sendMessage(message)) as DecodeResponse;
    return res?.ok && res.results.length > 0 ? res.results : null;
  } catch {
    return null;
  }
}

/** First warning worth showing on the badge, if any. */
function riskOf(result: ScanResult): string | null {
  const p = result.parsed;
  if (p.kind === 'blocked') return t('kind.blocked');
  if (p.kind === 'url') {
    const w = p.warnings.find((x) => x.level === 'warn');
    return w ? t(`warn.${w.kind}.title` as MessageKey) : null;
  }
  if ((p.kind === 'vietqr' || p.kind === 'emv') && !p.crcValid) return t('crcInvalid').split(':')[0] ?? null;
  return null;
}

function hideBadge(): void {
  badge?.remove();
  badge = null;
  badgeActions = null;
  badgeTarget = null;
}

/** Hover previews are recorded in history only once the user acts on them. */
function record(el: Element): void {
  if (el instanceof HTMLImageElement) {
    void browser.runtime.sendMessage({
      type: 'viewqr:decode-url',
      src: el.currentSrc || el.src,
      pageUrl: location.href,
      pageTitle: document.title,
    } satisfies ToBackground);
  }
}

/** Short one line label, e.g. "Link: example.com" or "VietQR: Vietcombank · 0123". */
function label(results: ScanResult[]): string {
  const first = results[0]!;
  const info = describe(first.text, first.parsed);
  const more = results.length > 1 ? ` +${results.length - 1}` : '';
  return `${t(`kind.${first.parsed.kind}` as MessageKey)}: ${info.primary}${more}`;
}

/** Actions of the badge on screen, shared by its buttons and the keyboard. */
let badgeActions: { primary: () => void; copy: () => Promise<void> } | null = null;

function showBadge(el: Element, results: ScanResult[]): void {
  hideBadge();
  const first = results[0]!;
  const info = describe(first.text, first.parsed);
  const risk = riskOf(first);
  const isLink = ['url', 'email', 'phone', 'sms', 'geo'].includes(first.parsed.kind) && !!info.openUrl;

  const primary = () => {
    hideBadge();
    record(el);
    if (!isLink) return showResults(results);
    if (first.parsed.kind === 'url' && risk) {
      return showLinkWarning(info.openUrl!, first.parsed.host, first.parsed.warnings, first.text);
    }
    void browser.runtime.sendMessage({ type: 'viewqr:open', url: info.openUrl! } satisfies ToBackground);
  };

  const copyBtn = h('button', { class: 'badge-icon', title: t('keyCopy'), 'aria-label': t('keyCopy') }, icon('copy', 16));
  const copy = async () => {
    if (await copyText(first.text)) {
      copyBtn.replaceChildren(icon('check', 16));
      record(el);
      setTimeout(hideBadge, 900);
    }
  };

  const act = (fn: () => unknown) => (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    void fn();
  };

  const mainLabel = isLink ? t('keyOpen') : t('keyDetails');
  const mainBtn = h('button', { class: 'badge-icon', title: mainLabel, 'aria-label': mainLabel }, icon(isLink ? 'open' : 'search', 16));
  mainBtn.addEventListener('click', act(primary));
  copyBtn.addEventListener('click', act(copy));

  // Clicking the text does the same as the open button: new tab (or details for non links).
  const labelBtn = h('button', { class: `label ${isLink ? 'link' : ''}`, title: mainLabel }, label(results));
  labelBtn.addEventListener('click', act(primary));

  badge = h('div', { class: `badge ${risk ? 'risky' : ''}` }, h('span', { class: 'logo' }, icon(risk ? 'warn' : 'logo', 18)), labelBtn, mainBtn, copyBtn);
  badgeActions = { primary, copy };

  // Pinned to the image's top right corner, kept inside the viewport.
  const r = el.getBoundingClientRect();
  uiRoot().appendChild(badge);
  const bw = badge.offsetWidth;
  badge.style.top = `${Math.min(Math.max(8, r.top + 8), window.innerHeight - badge.offsetHeight - 8)}px`;
  badge.style.left = `${Math.max(8, Math.min(r.right - bw - 8, window.innerWidth - bw - 8))}px`;
  badge.addEventListener('mouseenter', () => window.clearTimeout(hideTimer));
  badge.addEventListener('mouseleave', scheduleHide);
  badgeTarget = el;
}

function isTyping(e: KeyboardEvent): boolean {
  const el = e.composedPath()[0] as HTMLElement | undefined;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/** Enter opens (or shows details), C copies, Escape closes, while a badge is visible. */
function onKey(e: KeyboardEvent): void {
  if (!badge || !badgeActions || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const actions = badgeActions;
  if (e.key === 'Enter') actions.primary();
  else if (e.key === 'c' || e.key === 'C') void actions.copy();
  else if (e.key === 'Escape') hideBadge();
  else return;
  e.preventDefault();
  e.stopPropagation();
}

function scheduleHide(): void {
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(hideBadge, 700);
}

function onOver(e: MouseEvent): void {
  const el = pickTarget(e.clientX, e.clientY);
  if (!el) return;
  if (el === badgeTarget) {
    window.clearTimeout(hideTimer);
    return;
  }
  window.clearTimeout(timer);
  const { clientX, clientY } = e;
  timer = window.setTimeout(async () => {
    // Re-check what is under the pointer now: the page may have swapped the code.
    const target = pickTarget(clientX, clientY);
    if (!target || isPanelOpen()) return;
    const snap = snapshot(target);
    if (!snap) return;
    let results = cache.get(snap.key);
    if (results === undefined) {
      results = await decode(snap.message);
      remember(snap.key, results);
    }
    if (results && pickTarget(clientX, clientY) === target) showBadge(target, results);
  }, DELAY_MS);
}

/** Moving inside a large image does not fire mouseover again, so track it too. */
let lastMove = 0;
function onMove(e: MouseEvent): void {
  if (badge && badgeTarget) {
    // Keep the badge while the pointer is on it or on its image, hide it otherwise.
    if (e.composedPath().includes(badge)) return window.clearTimeout(hideTimer);
    const r = badgeTarget.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (inside) window.clearTimeout(hideTimer);
    else scheduleHide();
    return;
  }
  const now = performance.now();
  if (now - lastMove < 250) return;
  lastMove = now;
  onOver(e);
}

function onLoad(e: Event): void {
  const el = e.target;
  if (el instanceof HTMLImageElement) {
    loadVersion.set(el, (loadVersion.get(el) ?? 0) + 1);
    if (el === badgeTarget) hideBadge();
  }
}

function onOut(e: MouseEvent): void {
  const el = e.target as Element | null;
  if (el && el === badgeTarget) scheduleHide();
  window.clearTimeout(timer);
}

function blocked(blocklist: string[]): boolean {
  const host = location.hostname.toLowerCase();
  return blocklist.some((d) => {
    const domain = d.trim().toLowerCase();
    return domain && (host === domain || host.endsWith(`.${domain}`));
  });
}

/** Turns hover preview on or off for this page according to the current settings. */
export async function syncHover(): Promise<void> {
  const settings = await getSettings();
  const should = settings.hoverEnabled && !blocked(settings.hoverBlocklist) && /^https?:|^file:/.test(location.protocol);
  if (should === active) return;
  active = should;
  if (should) {
    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('mouseout', onOut, true);
    document.addEventListener('mousemove', onMove, { capture: true, passive: true });
    document.addEventListener('load', onLoad, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', hideBadge, { capture: true, passive: true });
  } else {
    document.removeEventListener('mouseover', onOver, true);
    document.removeEventListener('mouseout', onOut, true);
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('load', onLoad, true);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('scroll', hideBadge, true);
    hideBadge();
  }
}

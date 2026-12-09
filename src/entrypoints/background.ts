import { browser, type Browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { decodeBlob, decodeDataUrl } from '@/lib/decoder';
import { setLanguage, t } from '@/lib/i18n';
import type { CropResponse, DecodeResponse, GenerateResponse, PingResponse, ToBackground, ToContent } from '@/lib/messages';
import { isFetchableImageUrl, isOpenableUrl, isSensitive, toScanResult } from '@/lib/parsers';
import { qrPngDataUrl, qrSvg } from '@/lib/qrgen';
import { isRestrictedUrl } from '@/lib/restricted';
import { addHistory, addSaved, getSettings, KEYS } from '@/lib/storage';
import type { DecodedCode, ScanResult } from '@/lib/types';

type Tab = Browser.tabs.Tab;

const CONTENT_SCRIPT = '/content-scripts/viewqr.js';
const HOVER_SCRIPT_ID = 'viewqr-hover';
const ALL_URLS = { origins: ['<all_urls>'] };

const MENU = {
  scanImage: 'viewqr-scan-image',
  qrPage: 'viewqr-qr-page',
  qrLink: 'viewqr-qr-link',
  qrSelection: 'viewqr-qr-selection',
} as const;

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    void init();
    if (reason === 'install') void browser.tabs.create({ url: browser.runtime.getURL('/welcome.html') });
  });
  browser.runtime.onStartup.addListener(() => void init());

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEYS.settings]) void init();
  });
  browser.permissions.onAdded.addListener(() => void syncHoverScript());
  browser.permissions.onRemoved.addListener(() => void syncHoverScript());

  browser.commands.onCommand.addListener(async (command, tab) => {
    const target = tab ?? (await activeTab());
    if (!target) return;
    if (command === 'start-snip') await startSnip(target);
    if (command === 'scan-viewport') await scanViewport(target);
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (tab) void onMenuClick(info, tab);
  });

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    handleMessage(message as ToBackground, sender).then(sendResponse, (err: unknown) =>
      sendResponse({ ok: false, results: [], error: String(err) }),
    );
    return true; // keep the channel open for the async response
  });
});

async function init(): Promise<void> {
  const settings = await getSettings();
  setLanguage(settings.language);
  await setupMenus();
  await syncHoverScript();
}

async function setupMenus(): Promise<void> {
  await browser.contextMenus.removeAll();
  const create = (props: Browser.contextMenus.CreateProperties) =>
    new Promise<void>((resolve) => {
      browser.contextMenus.create(props, () => {
        void browser.runtime.lastError; // duplicate ids after a quick restart are harmless
        resolve();
      });
    });
  // Browsers fold an extension's items into a submenu when more than one applies.
  // Keeping a single item per context puts "Scan code in this image" at the top
  // level of the menu. Page and link QR codes are in the popup instead.
  const qrIcon = import.meta.env.FIREFOX ? { icons: { 16: '/icon/menu-qr.svg' } } : {};
  await create({ id: MENU.scanImage, title: t('menuScanImage'), contexts: ['image'], ...qrIcon });
  await create({ id: MENU.qrSelection, title: t('menuQrSelection'), contexts: ['selection'] });
}

/** Registers the content script on every page only while hover preview is on and allowed. */
async function syncHoverScript(): Promise<void> {
  const settings = await getSettings();
  const granted = await browser.permissions.contains(ALL_URLS);
  const wanted = settings.hoverEnabled && granted;
  const existing = await browser.scripting.getRegisteredContentScripts({ ids: [HOVER_SCRIPT_ID] });
  if (wanted && existing.length === 0) {
    await browser.scripting.registerContentScripts([
      { id: HOVER_SCRIPT_ID, matches: ['<all_urls>'], js: [CONTENT_SCRIPT.slice(1)], runAt: 'document_idle' },
    ]);
  } else if (!wanted && existing.length > 0) {
    await browser.scripting.unregisterContentScripts({ ids: [HOVER_SCRIPT_ID] });
  }
}

async function activeTab(): Promise<Tab | undefined> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function notifyRestricted(): void {
  void browser.notifications.create({
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png'),
    title: t('restrictedTitle'),
    message: t('restrictedMessage'),
  });
}

async function capture(tab: Tab): Promise<string> {
  return browser.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
}

/** Injects the content script once; later calls only ping it. */
async function ensureContent(tabId: number): Promise<void> {
  try {
    const res = (await browser.tabs.sendMessage(tabId, { type: 'viewqr:ping' } satisfies ToContent)) as PingResponse;
    if (res?.pong) return;
  } catch {
    // Not injected yet.
  }
  await browser.scripting.executeScript({ target: { tabId }, files: [CONTENT_SCRIPT] });
}

async function sendToContent<T = unknown>(tabId: number, message: ToContent): Promise<T> {
  await ensureContent(tabId);
  return browser.tabs.sendMessage(tabId, message) as Promise<T>;
}

function guard(tab: Tab): tab is Tab & { id: number } {
  if (tab.id === undefined || isRestrictedUrl(tab.url)) {
    notifyRestricted();
    return false;
  }
  return true;
}

async function startSnip(tab: Tab): Promise<void> {
  if (!guard(tab)) return;
  const screenshot = await capture(tab);
  await sendToContent(tab.id, { type: 'viewqr:start-snip', screenshot });
}

/** Scans the whole visible tab; falls back to manual selection when nothing is found. */
async function scanViewport(tab: Tab): Promise<void> {
  if (!guard(tab)) return;
  const screenshot = await capture(tab);
  const results = await decodeAndRecord(await decodeDataUrl(screenshot), tab.url, tab.title);
  if (results.length > 0) {
    await sendToContent(tab.id, { type: 'viewqr:show-results', results, origin: 'viewport' });
  } else {
    await sendToContent(tab.id, { type: 'viewqr:start-snip', screenshot });
  }
}

async function decodeAndRecord(codes: DecodedCode[], pageUrl?: string, pageTitle?: string, record = true): Promise<ScanResult[]> {
  const results = codes.map((c) => toScanResult(c, pageUrl));
  if (record) await recordHistory(results, pageUrl, pageTitle);
  return results;
}

async function recordHistory(results: ScanResult[], pageUrl?: string, pageTitle?: string): Promise<void> {
  const settings = await getSettings();
  if (!settings.saveHistory) return;
  const source = settings.saveSourcePage && pageUrl && /^https?:/.test(pageUrl) ? { url: pageUrl, title: pageTitle } : undefined;
  await addHistory(
    results
      .filter((r) => !isSensitive(r.parsed))
      .map((r) => ({ text: r.text, format: r.format, kind: r.parsed.kind, source })),
    settings.historyLimit,
  );
}

/** Images larger than this are not worth decoding (and could exhaust memory). */
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

async function fetchAndDecode(src: string, pageUrl?: string): Promise<DecodedCode[]> {
  if (!isFetchableImageUrl(src, pageUrl)) throw new Error('Image source not allowed');
  const res = await fetch(src, { credentials: 'include' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (Number(res.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES) throw new Error('Image too large');
  const blob = await res.blob();
  if (blob.size > MAX_IMAGE_BYTES) throw new Error('Image too large');
  return decodeBlob(blob);
}

async function onMenuClick(info: Browser.contextMenus.OnClickData, tab: Tab): Promise<void> {
  if (info.menuItemId === MENU.scanImage) {
    if (!guard(tab)) return;
    // Capture before any UI shows up, for the screenshot fallback.
    const screenshot = await capture(tab);
    let codes: DecodedCode[] = [];
    if (info.srcUrl) {
      try {
        codes = await fetchAndDecode(info.srcUrl, info.pageUrl ?? tab.url);
      } catch {
        // Cross origin image without permission: use the screenshot instead.
      }
    }
    if (codes.length === 0) {
      const crop = await sendToContent<CropResponse>(tab.id, { type: 'viewqr:crop-element' });
      if (crop?.ok && crop.region) codes = await decodeDataUrl(screenshot, crop.region);
    }
    const results = await decodeAndRecord(codes, tab.url, tab.title);
    await sendToContent(
      tab.id,
      results.length > 0
        ? { type: 'viewqr:show-results', results, origin: 'image' }
        : { type: 'viewqr:show-none', origin: 'image' },
    );
    return;
  }

  const text =
    info.menuItemId === MENU.qrLink ? info.linkUrl :
    info.menuItemId === MENU.qrSelection ? info.selectionText :
    info.menuItemId === MENU.qrPage ? (info.pageUrl ?? tab.url) : undefined;
  if (!text || !guard(tab)) return;
  const svg = await qrSvg(text);
  await sendToContent(tab.id, { type: 'viewqr:show-generated', text, svg });
}

async function handleMessage(message: ToBackground, sender: Browser.runtime.MessageSender): Promise<unknown> {
  switch (message.type) {
    case 'viewqr:decode': {
      if (typeof message.image !== 'string' || !message.image.startsWith('data:image/')) return { ok: false, results: [] };
      const codes = await decodeDataUrl(message.image, message.region);
      const results = await decodeAndRecord(
        codes,
        message.pageUrl ?? sender.tab?.url,
        message.pageTitle ?? sender.tab?.title,
        message.record !== false,
      );
      return { ok: true, results } satisfies DecodeResponse;
    }
    case 'viewqr:decode-url': {
      const pageUrl = message.pageUrl ?? sender.tab?.url;
      // The tab's real URL decides what may be fetched, not what the message claims.
      const codes = await fetchAndDecode(message.src, sender.tab?.url ?? pageUrl);
      const results = await decodeAndRecord(codes, pageUrl, message.pageTitle ?? sender.tab?.title, message.record !== false);
      return { ok: true, results } satisfies DecodeResponse;
    }
    case 'viewqr:open': {
      // Second check: only web, mail, phone and SMS links leave the extension.
      if (!isOpenableUrl(message.url)) return { ok: false };
      await browser.tabs.create({ url: message.url, active: true, openerTabId: sender.tab?.id });
      return { ok: true };
    }
    case 'viewqr:save': {
      await addSaved({ text: message.text, format: message.format, label: message.label, origin: 'scan' });
      return { ok: true };
    }
    case 'viewqr:generate': {
      const [svg, png] = await Promise.all([qrSvg(message.text), qrPngDataUrl(message.text)]);
      return { svg, png } satisfies GenerateResponse;
    }
    case 'viewqr:start-snip':
    case 'viewqr:scan-viewport': {
      // Popup only: a content script must not trigger captures of other tabs.
      if (sender.tab) return { ok: false };
      const tab = await browser.tabs.get(message.tabId);
      if (message.type === 'viewqr:start-snip') await startSnip(tab);
      else await scanViewport(tab);
      return { ok: true };
    }
    default:
      return { ok: false };
  }
}

import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { t } from '@/lib/i18n';
import type { CropResponse, DecodeResponse, PingResponse, Region, ToBackground, ToContent } from '@/lib/messages';
import { KEYS } from '@/lib/storage';
import { syncHover } from './hover';
import { closeOverlay, selectRegion } from './overlay';
import { closePanel, showGenerated, showNone, showResults } from './panel';
import { loadPreferences, uiRoot } from './ui';

declare global {
  interface Window {
    __viewqr?: boolean;
  }
}

export default defineContentScript({
  // Injected on demand (toolbar, shortcut, context menu) or registered at
  // runtime for every page when the user turns on hover preview.
  registration: 'runtime',
  matches: ['<all_urls>'],
  main() {
    // The script can be injected twice (hover registration + on demand).
    if (window.__viewqr) return;
    window.__viewqr = true;

    let lastContextTarget: Element | null = null;
    document.addEventListener('contextmenu', (e) => (lastContextTarget = e.target as Element), true);

    void loadPreferences().then(syncHover);
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[KEYS.settings]) void loadPreferences().then(syncHover);
    });

    browser.runtime.onMessage.addListener((raw: unknown, _sender, sendResponse) => {
      const message = raw as ToContent;
      switch (message.type) {
        case 'viewqr:ping':
          sendResponse({ pong: true } satisfies PingResponse);
          return;
        case 'viewqr:start-snip':
          sendResponse({ ok: true });
          void snip(message.screenshot);
          return;
        case 'viewqr:show-results':
          showResults(message.results);
          sendResponse({ ok: true });
          return;
        case 'viewqr:show-none':
          showNone(message.origin === 'image' ? t('noneInImage') : t('noneFound'));
          sendResponse({ ok: true });
          return;
        case 'viewqr:crop-element':
          sendResponse(cropElement(lastContextTarget));
          return;
        case 'viewqr:show-generated':
          showGenerated(message.text, message.svg);
          sendResponse({ ok: true });
          return;
        default:
          return;
      }
    });
  },
});

/** Lets the user select an area of the screenshot and decodes it in the background. */
async function snip(screenshot: string): Promise<void> {
  closePanel();
  closeOverlay();
  await loadPreferences();
  uiRoot();
  const region = await selectRegion();
  if (!region) return;

  const message: ToBackground = {
    type: 'viewqr:decode',
    image: screenshot,
    region,
    pageUrl: location.href,
    pageTitle: document.title,
  };
  const rescan = () => void snip(screenshot);
  try {
    const res = (await browser.runtime.sendMessage(message)) as DecodeResponse;
    if (res?.ok && res.results.length > 0) showResults(res.results, rescan);
    else showNone(t('noneFound'), t('noneFoundHint'), rescan);
  } catch {
    showNone(t('noneFound'), t('noneFoundHint'), rescan);
  }
}

/** Measures the right-clicked element so the background can crop it from a screenshot. */
function cropElement(el: Element | null): CropResponse {
  if (!el) return { ok: false };
  const r = el.getBoundingClientRect();
  const x = Math.max(0, r.left);
  const y = Math.max(0, r.top);
  const region: Region = {
    x,
    y,
    width: Math.min(r.right, window.innerWidth) - x,
    height: Math.min(r.bottom, window.innerHeight) - y,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
  };
  return region.width > 4 && region.height > 4 ? { ok: true, region } : { ok: false };
}

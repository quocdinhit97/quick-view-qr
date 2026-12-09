import { browser } from 'wxt/browser';
import { locale, t, type MessageKey } from '@/lib/i18n';
import type { GenerateResponse, ToBackground } from '@/lib/messages';
import { rebuildPaymentQr } from '@/lib/qrgen';
import { formatAmount, isOpenableUrl } from '@/lib/parsers';
import type { EmvPaymentContent, ParsedContent, ScanResult, VietQrContent, Warning } from '@/lib/types';
import { copyText, h, icon, trustedSvg, type IconName } from './dom';
import { currentTheme, cycleTheme, uiRoot } from './ui';

let panel: HTMLElement | null = null;
let keyHandler: ((e: KeyboardEvent) => void) | null = null;

export function isPanelOpen(): boolean {
  return !!panel?.isConnected;
}

export function closePanel(): void {
  panel?.remove();
  panel = null;
  if (keyHandler) window.removeEventListener('keydown', keyHandler, true);
  keyHandler = null;
}

function send(message: ToBackground): Promise<unknown> {
  return browser.runtime.sendMessage(message);
}

const themeIcon = (): IconName => ({ auto: 'auto', light: 'sun', dark: 'moon' } as const)[currentTheme()];

/** Builds the floating panel frame and returns its body element. */
function openPanel(title: string, footer?: HTMLElement): HTMLElement {
  closePanel();
  const themeBtn = h('button', { class: 'icon-btn', title: t('theme'), 'aria-label': t('theme') }, icon(themeIcon()));
  themeBtn.addEventListener('click', async () => {
    await cycleTheme();
    themeBtn.replaceChildren(icon(themeIcon()));
  });
  const body = h('div', { class: 'panel-body' });
  panel = h(
    'section',
    { class: 'panel', role: 'dialog', 'aria-label': `${t('appName')}: ${title}` },
    h(
      'header',
      { class: 'panel-head' },
      h('span', { class: 'brand' }, icon('logo', 18), t('appName')),
      h('span', { class: 'panel-title' }, title),
      themeBtn,
      h('button', { class: 'icon-btn', title: t('close'), 'aria-label': t('close'), onclick: closePanel }, icon('close')),
    ),
    body,
    footer ?? null,
  );
  uiRoot().appendChild(panel);
  keyHandler = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closePanel();
    }
  };
  window.addEventListener('keydown', keyHandler, true);
  return body;
}

function rescanFooter(onRescan?: () => void): HTMLElement | undefined {
  if (!onRescan) return undefined;
  return h('footer', { class: 'panel-foot' }, h('button', { class: 'btn', onclick: onRescan }, icon('crop'), t('rescan')));
}

export function showResults(results: ScanResult[], onRescan?: () => void): void {
  const title = results.length === 1 ? t('results') : t('codesFound', { n: results.length });
  const body = openPanel(title, rescanFooter(onRescan));
  for (const result of results) body.appendChild(resultCard(result));
}

export function showNone(message: string, hint?: string, onRescan?: () => void): void {
  const body = openPanel(t('results'), rescanFooter(onRescan));
  body.appendChild(h('div', { class: 'empty' }, icon('search', 28), h('strong', {}, message), hint ? h('span', {}, hint) : null));
}

export function showGenerated(text: string, svgMarkup: string): void {
  const body = openPanel(t('generatedTitle'));
  const svg = trustedSvg(svgMarkup);
  body.append(
    h('div', { class: 'qr-box' }, svg),
    h('div', { class: 'raw' }, text),
    h('div', { class: 'actions' }, copyButton(text), saveButton(text, 'QRCode')),
  );
}

/** Shown before opening a link with warn level issues: one click to open anyway, or cancel. */
export function showLinkWarning(url: string, host: string, warnings: Warning[], copyValue: string, sameTab = false): void {
  const body = openPanel(t('linkWarningTitle'));
  const openBtn = h('button', { class: 'btn danger' }, icon('warn'), t('openAnyway'));
  openBtn.addEventListener('click', async () => {
    closePanel();
    if (sameTab) navigate(url);
    else await send({ type: 'viewqr:open', url });
  });
  body.append(
    h('div', { class: 'domain' }, host),
    h('div', { class: 'raw' }, url),
    h('div', { class: 'format' }, t('linkWarningIntro')),
    alertList(warnings) ?? '',
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: closePanel }, t('cancel')), openBtn, copyButton(copyValue)),
  );
}

function editButton(result: ScanResult, parsed: VietQrContent | EmvPaymentContent): HTMLElement {
  return h('button', { class: 'btn primary', onclick: () => showPaymentEditor(result.text, parsed) }, icon('edit'), t('editVietQr'));
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, b64 = ''] = dataUrl.split(',');
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: /data:([^;]+)/.exec(head ?? '')?.[1] ?? 'image/png' });
}

/**
 * Lets the user change amount and transfer note of a payment QR and get a new
 * code. Every other field is kept and the checksum is recomputed.
 */
export function showPaymentEditor(original: string, parsed: VietQrContent | EmvPaymentContent): void {
  const body = openPanel(t('editVietQr'));
  const who =
    parsed.kind === 'vietqr'
      ? `${parsed.bankShort ?? parsed.bin} · ${parsed.account}${parsed.merchantName ? ` · ${parsed.merchantName}` : ''}`
      : parsed.merchantName ?? parsed.provider ?? 'EMV';

  const amountInput = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'VND', value: parsed.amount ?? '' });
  const purposeInput = h('input', { type: 'text', maxlength: 50, value: parsed.kind === 'vietqr' ? parsed.purpose ?? '' : '' });
  const amountHint = h('span', { class: 'format' });
  const qrBox = h('div', { class: 'qr-box' });
  let payload = original;
  let png = '';
  let timer: number | undefined;

  const render = async () => {
    const next = rebuildPaymentQr(original, { amount: amountInput.value, purpose: purposeInput.value });
    if (!next) return;
    payload = next;
    const digits = amountInput.value.replace(/\D/g, '');
    amountHint.textContent = digits ? formatAmount(digits, parsed.currency ?? 'VND', locale()) : '';
    const res = (await send({ type: 'viewqr:generate', text: payload })) as GenerateResponse;
    png = res.png;
    const svg = trustedSvg(res.svg);
    qrBox.replaceChildren(...(svg ? [svg] : []));
  };
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void render(), 200);
  };
  amountInput.addEventListener('input', schedule);
  purposeInput.addEventListener('input', schedule);

  const copyImage = h('button', { class: 'btn primary' }, icon('copy'), t('copyQr'));
  copyImage.addEventListener('click', async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': dataUrlToBlob(png) })]);
      flash(copyImage, t('copyQr'), t('copied'), 'copy');
    } catch {
      // Some pages block clipboard images; copying the text still works.
    }
  });
  const copyText_ = h('button', { class: 'btn' }, icon('copy'), t('copy'));
  copyText_.addEventListener('click', async () => {
    if (await copyText(payload)) flash(copyText_, t('copy'), t('copied'), 'copy');
  });
  const save = h('button', { class: 'btn' }, icon('save'), t('save'));
  save.addEventListener('click', async () => {
    await send({ type: 'viewqr:save', text: payload, format: 'QRCode', label: who });
    flash(save, t('save'), t('saved'), 'save');
  });

  body.append(
    h('div', { class: 'domain' }, who),
    h('label', { class: 'field' }, h('span', {}, t('amount')), amountInput, amountHint),
    h('label', { class: 'field' }, h('span', {}, t('purpose')), purposeInput),
    qrBox,
    h('div', { class: 'actions' }, copyImage, copyText_, save),
  );
  void render();
  amountInput.focus();
}

/** Sends the current tab to a link, re-checking the scheme first. */
export function navigate(url: string): void {
  if (isOpenableUrl(url)) window.location.assign(url);
}

// ---------------------------------------------------------------------------

function resultCard(result: ScanResult): HTMLElement {
  const { parsed } = result;
  const chip = h('span', { class: `chip ${parsed.kind === 'blocked' ? 'blocked' : ''}` }, t(`kind.${parsed.kind}` as MessageKey));
  return h(
    'article',
    { class: 'card' },
    h('div', { class: 'card-head' }, chip, h('span', { class: 'format' }, result.format)),
    ...renderBody(parsed, result).filter((x): x is HTMLElement => x !== null),
  );
}

function renderBody(parsed: ParsedContent, result: ScanResult): Array<HTMLElement | null> {
  const raw = result.text;
  switch (parsed.kind) {
    case 'url': {
      const hasWarn = parsed.warnings.some((w) => w.level === 'warn');
      return [
        h('div', { class: 'domain' }, parsed.host),
        h('div', { class: 'raw' }, parsed.href),
        alertList(parsed.warnings),
        actions(openButton(parsed.href, hasWarn), copyButton(parsed.href), saveButton(raw, result.format)),
      ];
    }
    case 'vietqr': {
      const bank = parsed.bankShort ? `${parsed.bankShort}` : t('unknownBank', { bin: parsed.bin });
      return [
        fields([
          [t('bank'), bank, parsed.bankName],
          [parsed.service === 'card' ? t('card') : t('account'), parsed.account, undefined, true],
          parsed.merchantName ? [t('merchant'), parsed.merchantName] : null,
          parsed.amount ? [t('amount'), formatAmount(parsed.amount, parsed.currency, locale()), undefined, parsed.amount, 'amount'] : null,
          parsed.purpose ? [t('purpose'), parsed.purpose, undefined, true] : null,
        ]),
        crcNotice(parsed.crcValid, parsed.dynamic ? t('qrDynamic') : t('qrStatic')),
        actions(editButton(result, parsed), copyButton(raw), saveButton(raw, result.format)),
      ];
    }
    case 'emv':
      return [
        fields([
          parsed.provider ? [t('provider'), parsed.provider] : null,
          parsed.merchantName ? [t('merchant'), parsed.merchantName] : null,
          parsed.merchantCity ? [t('city'), parsed.merchantCity] : null,
          parsed.amount ? [t('amount'), formatAmount(parsed.amount, parsed.currency, locale()), undefined, parsed.amount, 'amount'] : null,
        ]),
        crcNotice(parsed.crcValid),
        actions(editButton(result, parsed), copyButton(raw), saveButton(raw, result.format)),
      ];
    case 'wifi':
      return [
        fields([
          [t('network'), parsed.ssid, parsed.hidden ? t('hiddenNetwork') : undefined, true],
          [t('security'), parsed.security],
        ]),
        parsed.password ? secretRow(parsed.password) : h('span', {}),
        actions(copyButton(raw)),
      ];
    case 'contact':
      return [
        fields([
          parsed.name ? [t('name'), parsed.name, undefined, true] : null,
          parsed.org ? [t('org'), parsed.org] : null,
          ...parsed.phones.map((p): FieldRow => [t('phone'), p, undefined, true]),
          ...parsed.emails.map((e): FieldRow => [t('email'), e, undefined, true]),
          ...parsed.urls.map((u): FieldRow => [t('website'), u, undefined, true]),
        ]),
        actions(copyButton(raw), saveButton(raw, result.format)),
      ];
    case 'email':
    case 'phone':
    case 'sms':
    case 'geo': {
      const label = { email: t('email'), phone: t('phone'), sms: t('phone'), geo: t('coordinates') }[parsed.kind];
      return [
        fields([
          [label, parsed.value, undefined, true],
          parsed.body ? [parsed.kind === 'email' ? t('subject') : t('message'), parsed.body] : null,
        ]),
        actions(openButton(parsed.href, false), copyButton(raw), saveButton(raw, result.format)),
      ];
    }
    case 'otp':
      return [
        fields([parsed.issuer ? [t('issuer'), parsed.issuer] : null, parsed.account ? [t('account'), parsed.account] : null]),
        notice('warn', 'warn', t('otpWarn')),
      ];
    case 'blocked':
      return [notice('danger', 'block', t('blockedDesc', { scheme: parsed.scheme })), h('div', { class: 'raw' }, raw), actions(copyButton(raw))];
    case 'product':
      return [
        h('div', { class: 'domain' }, parsed.code),
        actions(
          openButton(`https://www.google.com/search?q=${encodeURIComponent(parsed.code)}`, false, t('searchWeb'), 'search'),
          copyButton(raw),
          saveButton(raw, result.format),
        ),
      ];
    case 'text':
    default:
      return [h('div', { class: 'raw' }, raw), actions(copyButton(raw), saveButton(raw, result.format))];
  }
}

/** [label, value, sub label, copy value (true = value), extra class] */
type FieldRow = [string, string, string?, (string | boolean)?, string?];

function fields(rows: Array<FieldRow | null>): HTMLElement {
  const dl = h('dl', { class: 'fields' });
  for (const row of rows) {
    if (!row) continue;
    const [label, value, sub, copy, cls] = row;
    const copyValue = copy === true ? value : typeof copy === 'string' ? copy : undefined;
    dl.append(
      h('dt', {}, label),
      h('dd', { class: cls }, value, sub ? h('div', { class: 'format' }, sub) : null),
      copyValue ? miniCopy(copyValue) : h('span', {}),
    );
  }
  return dl;
}

function actions(...buttons: HTMLElement[]): HTMLElement {
  return h('div', { class: 'actions' }, ...buttons);
}

function notice(level: 'warn' | 'info' | 'danger' | 'ok', iconName: IconName, text: string, title?: string): HTMLElement {
  return h('div', { class: `notice ${level}`, role: level === 'warn' || level === 'danger' ? 'alert' : undefined }, icon(iconName), h('div', {}, title ? h('strong', {}, title) : null, text));
}

/** Compact list of security notes: tinted icon, title, one line explanation. */
function alertList(warnings: Warning[]): HTMLElement | null {
  if (warnings.length === 0) return null;
  return h(
    'ul',
    { class: 'alerts' },
    ...warnings.map((w) =>
      h(
        'li',
        { class: `alert ${w.level}` },
        h('span', { class: 'alert-icon' }, icon(w.level === 'warn' ? 'warn' : 'info', 14)),
        h(
          'div',
          {},
          h('strong', {}, t(`warn.${w.kind}.title` as MessageKey)),
          h('p', {}, t(`warn.${w.kind}.desc` as MessageKey, { detail: w.detail ?? '' })),
        ),
      ),
    ),
  );
}

function crcNotice(valid: boolean, extra?: string): HTMLElement {
  return valid
    ? notice('ok', 'check', [t('crcValid'), extra].filter(Boolean).join(' · '))
    : notice('danger', 'warn', t('crcInvalid'));
}

function secretRow(secret: string): HTMLElement {
  let shown = false;
  const value = h('dd', {}, '••••••••');
  const toggle = h('button', { class: 'icon-btn mini', title: t('show'), 'aria-label': t('show') }, icon('eye'));
  toggle.addEventListener('click', () => {
    shown = !shown;
    value.textContent = shown ? secret : '••••••••';
    toggle.title = shown ? t('hide') : t('show');
  });
  const dl = h('dl', { class: 'fields' }, h('dt', {}, t('password')), value, h('span', { style: 'display:flex' }, toggle, miniCopy(secret, t('copyPassword'))));
  return dl;
}

function flash(btn: HTMLElement, label: string, done: string, iconName: IconName): void {
  btn.replaceChildren(icon('check'), done);
  setTimeout(() => btn.replaceChildren(icon(iconName), label), 1400);
}

function copyButton(text: string): HTMLElement {
  const btn = h('button', { class: 'btn' }, icon('copy'), t('copy'));
  btn.addEventListener('click', async () => {
    if (await copyText(text)) flash(btn, t('copy'), t('copied'), 'copy');
  });
  return btn;
}

function miniCopy(text: string, label = t('copy')): HTMLElement {
  const btn = h('button', { class: 'icon-btn mini', title: label, 'aria-label': label }, icon('copy', 14));
  btn.addEventListener('click', async () => {
    if (await copyText(text)) {
      btn.replaceChildren(icon('check', 14));
      setTimeout(() => btn.replaceChildren(icon('copy', 14)), 1200);
    }
  });
  return btn;
}

function saveButton(text: string, format: string): HTMLElement {
  const btn = h('button', { class: 'btn' }, icon('save'), t('save'));
  btn.addEventListener('click', async () => {
    await send({ type: 'viewqr:save', text, format });
    btn.replaceChildren(icon('check'), t('saved'));
    btn.setAttribute('disabled', '');
  });
  return btn;
}

/**
 * Links never open on their own. With warnings the first click arms the
 * button ("Open anyway") and only the second click opens the link.
 */
function openButton(url: string, needsConfirm: boolean, label = t('open'), iconName: IconName = 'open'): HTMLElement {
  let armed = !needsConfirm;
  const btn = h('button', { class: 'btn primary' }, icon(iconName), label);
  btn.addEventListener('click', async () => {
    if (!armed) {
      armed = true;
      btn.className = 'btn danger';
      btn.replaceChildren(icon('warn'), t('openAnyway'));
      return;
    }
    await send({ type: 'viewqr:open', url });
    closePanel();
  });
  return btn;
}

import { useMemo, useState } from 'preact/hooks';
import { t } from '@/lib/i18n';
import banks from '@/lib/parsers/banks.json';
import { parseContent } from '@/lib/parsers';
import { buildVietQr, buildWifi, qrPng, qrSvg, rebuildPaymentQr, type WifiInput } from '@/lib/qrgen';
import { addSaved } from '@/lib/storage';
import { download, downloadText, QrImage } from './common';
import { slug } from './SavedTab';

type Mode = 'text' | 'wifi' | 'vietqr';

const BANK_OPTIONS = Object.entries(banks as Record<string, { short: string; name: string }>)
  .map(([bin, b]) => ({ bin, label: `${b.short} (${bin})` }))
  .sort((a, b) => a.label.localeCompare(b.label));

/** Initial form state, optionally from an existing code the user wants to edit. */
function initialState(prefill?: string) {
  const state = {
    mode: 'text' as Mode,
    text: '',
    wifi: { ssid: '', password: '', security: 'WPA', hidden: false } as WifiInput,
    bank: { bin: '', account: '', amount: '', purpose: '' },
    /** Original payment payload: edits keep its other fields (merchant name, city...). */
    base: null as null | { payload: string; bin: string; account: string },
  };
  if (!prefill) return state;
  const parsed = parseContent(prefill);
  if (parsed.kind === 'vietqr') {
    state.mode = 'vietqr';
    state.bank = { bin: parsed.bin, account: parsed.account, amount: parsed.amount ?? '', purpose: parsed.purpose ?? '' };
    state.base = { payload: prefill, bin: parsed.bin, account: parsed.account };
  } else if (parsed.kind === 'wifi') {
    state.mode = 'wifi';
    const security = /WEP/i.test(parsed.security) ? 'WEP' : parsed.security === 'Open' ? 'nopass' : 'WPA';
    state.wifi = { ssid: parsed.ssid, password: parsed.password ?? '', security, hidden: parsed.hidden };
  } else {
    state.text = prefill;
  }
  return state;
}

export function CreateTab({ prefill }: { prefill?: string }) {
  const init = useMemo(() => initialState(prefill), [prefill]);
  const [mode, setMode] = useState<Mode>(init.mode);
  const [label, setLabel] = useState('');
  const [saved, setSaved] = useState(false);

  const [text, setText] = useState(init.text);
  const [wifi, setWifi] = useState<WifiInput>(init.wifi);
  const [bank, setBank] = useState(init.bank);
  const base = init.base;

  const bankOptions = useMemo(
    () => (bank.bin && !BANK_OPTIONS.some((b) => b.bin === bank.bin) ? [{ bin: bank.bin, label: `BIN ${bank.bin}` }, ...BANK_OPTIONS] : BANK_OPTIONS),
    [bank.bin],
  );

  const payload = useMemo(() => {
    if (mode === 'text') return text.trim();
    if (mode === 'wifi') return wifi.ssid.trim() ? buildWifi(wifi) : '';
    if (!bank.bin || !bank.account.trim()) return '';
    if (base && base.bin === bank.bin && base.account === bank.account.trim()) {
      return rebuildPaymentQr(base.payload, bank) ?? buildVietQr(bank);
    }
    return buildVietQr(bank);
  }, [mode, text, wifi, bank, base]);

  const change = <T,>(fn: (v: T) => void) => (v: T) => {
    setSaved(false);
    fn(v);
  };

  const name = label.trim() || (mode === 'wifi' ? wifi.ssid : mode === 'vietqr' ? bank.account : text.slice(0, 40));

  return (
    <>
      <label class="field">
        {t('createType')}
        <select value={mode} onChange={(e) => change(setMode)(e.currentTarget.value as Mode)}>
          <option value="text">{t('create.text')}</option>
          <option value="wifi">{t('create.wifi')}</option>
          <option value="vietqr">{t('create.vietqr')}</option>
        </select>
      </label>

      {mode === 'text' && (
        <label class="field">
          {t('content')}
          <textarea value={text} onInput={(e) => change(setText)(e.currentTarget.value)} />
        </label>
      )}

      {mode === 'wifi' && (
        <>
          <label class="field">
            {t('ssid')}
            <input type="text" value={wifi.ssid} onInput={(e) => change(setWifi)({ ...wifi, ssid: e.currentTarget.value })} />
          </label>
          <div class="row">
            <label class="field grow">
              {t('encryption')}
              <select value={wifi.security} onChange={(e) => change(setWifi)({ ...wifi, security: e.currentTarget.value as WifiInput['security'] })}>
                <option value="WPA">WPA/WPA2/WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">{t('noPassword')}</option>
              </select>
            </label>
            {wifi.security !== 'nopass' && (
              <label class="field grow">
                {t('password')}
                <input type="password" value={wifi.password} onInput={(e) => change(setWifi)({ ...wifi, password: e.currentTarget.value })} />
              </label>
            )}
          </div>
          <label class="check">
            <input type="checkbox" checked={wifi.hidden} onChange={(e) => change(setWifi)({ ...wifi, hidden: e.currentTarget.checked })} />
            {t('hiddenNetwork')}
          </label>
        </>
      )}

      {mode === 'vietqr' && (
        <>
          <label class="field">
            {t('bank')}
            <select value={bank.bin} onChange={(e) => change(setBank)({ ...bank, bin: e.currentTarget.value })}>
              <option value="">{t('selectBank')}</option>
              {bankOptions.map((b) => (
                <option key={b.bin} value={b.bin}>{b.label}</option>
              ))}
            </select>
          </label>
          <label class="field">
            {t('account')}
            <input type="text" inputMode="numeric" value={bank.account} onInput={(e) => change(setBank)({ ...bank, account: e.currentTarget.value })} />
          </label>
          <div class="row" style="align-items:flex-end">
            <label class="field grow">
              <span class="label-text">{t('amount')} <span class="muted small">({t('optional')})</span></span>
              <input type="text" inputMode="numeric" placeholder="VND" value={bank.amount} onInput={(e) => change(setBank)({ ...bank, amount: e.currentTarget.value })} />
            </label>
            <label class="field grow">
              <span class="label-text">{t('purpose')} <span class="muted small">({t('optional')})</span></span>
              <input type="text" maxLength={50} value={bank.purpose} onInput={(e) => change(setBank)({ ...bank, purpose: e.currentTarget.value })} />
            </label>
          </div>
        </>
      )}

      <label class="field">
        <span class="label-text">{t('label')} <span class="muted small">({t('optional')})</span></span>
        <input type="text" value={label} onInput={(e) => change(setLabel)(e.currentTarget.value)} />
      </label>

      {payload && (
        <>
          <QrImage text={payload} />
          <div class="row wrap">
            <button
              class="btn primary small"
              disabled={saved}
              onClick={async () => {
                await addSaved({ text: payload, format: 'QRCode', label: name, origin: 'manual' });
                setSaved(true);
              }}
            >
              {saved ? t('saved') : t('saveToLibrary')}
            </button>
            <button class="btn small" onClick={async () => download(`${slug(name)}.png`, await qrPng(payload, 1024))}>{t('downloadPng')}</button>
            <button class="btn small" onClick={async () => downloadText(`${slug(name)}.svg`, await qrSvg(payload), 'image/svg+xml')}>{t('downloadSvg')}</button>
          </div>
        </>
      )}
    </>
  );
}

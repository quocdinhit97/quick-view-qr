import QRCode from 'qrcode';
import { crc16, parseTlv, tlv } from './parsers/emv';
import { NAPAS_GUID } from './parsers/vietqr';

/** Renders text as an SVG QR code. Works in service workers (no DOM needed). */
export function qrSvg(text: string, opts: { dark?: string; light?: string } = {}): Promise<string> {
  return QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    color: { dark: opts.dark ?? '#111111', light: opts.light ?? '#ffffff' },
  });
}

/**
 * Renders a PNG data URL with OffscreenCanvas, so it also works in the
 * background service worker (the qrcode package needs a DOM canvas for PNG).
 */
export async function qrPngDataUrl(text: string, moduleSize = 10, margin = 4): Promise<string> {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const px = (n + margin * 2) * moduleSize;
  const canvas = new OffscreenCanvas(px, px);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#111111';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.modules.get(x, y)) ctx.fillRect((x + margin) * moduleSize, (y + margin) * moduleSize, moduleSize, moduleSize);
    }
  }
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(binary)}`;
}

/** Renders text as a PNG data URL (needs a DOM canvas: popup only). */
export function qrPng(text: string, size = 512): Promise<string> {
  return QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: size });
}

export interface VietQrInput {
  bin: string;
  account: string;
  amount?: string;
  purpose?: string;
}

/** Builds a NAPAS VietQR payload for a bank account transfer. */
export function buildVietQr({ bin, account, amount, purpose }: VietQrInput): string {
  const cleanAmount = (amount ?? '').replace(/\D/g, '');
  const beneficiary = tlv('00', bin) + tlv('01', account.replace(/\s/g, ''));
  const napas = tlv('00', NAPAS_GUID) + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA');
  let payload =
    tlv('00', '01') +
    tlv('01', cleanAmount ? '12' : '11') +
    tlv('38', napas) +
    tlv('53', '704') +
    (cleanAmount ? tlv('54', cleanAmount) : '') +
    tlv('58', 'VN');
  const note = (purpose ?? '').trim();
  if (note) payload += tlv('62', tlv('08', note.slice(0, 50)));
  payload += '6304';
  return payload + crc16(payload);
}

export interface WifiInput {
  ssid: string;
  password?: string;
  security: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
}

const escapeWifi = (v: string) => v.replace(/([\\;,:"])/g, '\\$1');

export function buildWifi({ ssid, password, security, hidden }: WifiInput): string {
  const parts = [`T:${security}`, `S:${escapeWifi(ssid)}`];
  if (security !== 'nopass' && password) parts.push(`P:${escapeWifi(password)}`);
  if (hidden) parts.push('H:true');
  return `WIFI:${parts.join(';')};;`;
}

export interface PaymentEdit {
  amount?: string;
  purpose?: string;
}

/**
 * Changes the amount and transfer note of an existing EMV/VietQR payload while
 * keeping every other field (bank, account, merchant name, city...) and
 * recomputing the CRC. Returns null when the payload is not valid EMV TLV.
 */
export function rebuildPaymentQr(payload: string, { amount, purpose }: PaymentEdit): string | null {
  const root = parseTlv(payload.trim());
  if (!root || root.get('00') !== '01') return null;
  root.delete('63');

  const cleanAmount = (amount ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (cleanAmount && cleanAmount !== '0') {
    root.set('54', cleanAmount);
    root.set('01', '12');
  } else {
    root.delete('54');
    root.set('01', '11');
  }

  const additional = parseTlv(root.get('62') ?? '') ?? new Map<string, string>();
  const note = (purpose ?? '').trim().slice(0, 50);
  if (note) additional.set('08', note);
  else additional.delete('08');
  if (additional.size > 0) root.set('62', serialize(additional));
  else root.delete('62');

  const body = serialize(root) + '6304';
  return body + crc16(body);
}

function serialize(map: Map<string, string>): string {
  return [...map.entries()]
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([id, value]) => tlv(id, value))
    .join('');
}

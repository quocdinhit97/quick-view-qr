import type { DecodedCode, ParsedContent, ScanResult } from '../types';
import { checkBlocked, parseWebUrl } from './url';
import { parseAction, parseContact, parseOtp, parseWifi } from './structured';
import { parsePaymentQr } from './vietqr';

const MATRIX_FORMATS = /QR|DataMatrix|Aztec|PDF417|MaxiCode/i;

/** Turns raw decoded text into a typed, display ready structure. */
export function parseContent(text: string, format = 'QRCode', pageUrl?: string): ParsedContent {
  const t = text.trim();
  return (
    checkBlocked(t) ??
    parsePaymentQr(t) ??
    parseWebUrl(t, pageUrl) ??
    parseWifi(t) ??
    parseOtp(t) ??
    parseContact(t) ??
    parseAction(t) ??
    (!MATRIX_FORMATS.test(format) && t ? { kind: 'product', code: t } : { kind: 'text' })
  );
}

export function toScanResult(code: DecodedCode, pageUrl?: string): ScanResult {
  return { ...code, text: code.text.trim(), parsed: parseContent(code.text, code.format, pageUrl) };
}

/** Contents that must never be written to history (2FA secrets, Wi-Fi passwords). */
export function isSensitive(parsed: ParsedContent): boolean {
  return parsed.kind === 'otp' || (parsed.kind === 'wifi' && !!parsed.password);
}

export { formatAmount, lookupBank } from './vietqr';
export { isFetchableImageUrl, isOpenableUrl, registrableDomain } from './url';

import type { EmvPaymentContent, VietQrContent } from '../types';
import { CURRENCIES, looksLikeEmv, parseTlv, verifyCrc } from './emv';
import banks from './banks.json';

/** NAPAS GUID used by VietQR in data object 38. */
export const NAPAS_GUID = 'A000000727';

const BANKS = banks as Record<string, { short: string; name: string }>;

export function lookupBank(bin: string): { short: string; name: string } | undefined {
  return BANKS[bin];
}

/**
 * Parses an EMVCo payload. Returns VietQR details when data object 38 carries
 * the NAPAS GUID, a generic EMV payment otherwise, and null for non EMV text.
 */
export function parsePaymentQr(payload: string): VietQrContent | EmvPaymentContent | null {
  const text = payload.trim();
  if (!looksLikeEmv(text)) return null;
  const root = parseTlv(text);
  if (!root || root.get('00') !== '01') return null;

  const crcValid = verifyCrc(text);
  const currencyCode = root.get('53');
  const currency = currencyCode ? (CURRENCIES[currencyCode] ?? currencyCode) : undefined;
  const amount = root.get('54');
  const merchantName = root.get('59');
  const merchantCity = root.get('60');

  const napas = root.get('38');
  const consumer = napas ? parseTlv(napas) : null;
  if (consumer && consumer.get('00') === NAPAS_GUID) {
    const beneficiary = parseTlv(consumer.get('01') ?? '');
    const bin = beneficiary?.get('00') ?? '';
    const account = beneficiary?.get('01') ?? '';
    const serviceCode = consumer.get('02') ?? '';
    const additional = parseTlv(root.get('62') ?? '');
    const bank = lookupBank(bin);
    return {
      kind: 'vietqr',
      bin,
      bankShort: bank?.short,
      bankName: bank?.name,
      account,
      service: serviceCode === 'QRIBFTTA' ? 'account' : serviceCode === 'QRIBFTTC' ? 'card' : 'unknown',
      amount,
      currency,
      purpose: additional?.get('08'),
      merchantName,
      merchantCity,
      dynamic: root.get('01') === '12',
      crcValid,
    };
  }

  return {
    kind: 'emv',
    provider: detectProvider(text),
    merchantName,
    merchantCity,
    amount,
    currency,
    crcValid,
  };
}

function detectProvider(payload: string): string | undefined {
  const upper = payload.toUpperCase();
  if (upper.includes('VNPAY')) return 'VNPAY';
  if (upper.includes('MOMO')) return 'MoMo';
  if (upper.includes('ZALOPAY')) return 'ZaloPay';
  return undefined;
}

/** Formats an EMV amount for display, e.g. "150000" + VND -> "150.000 ₫". */
export function formatAmount(amount: string, currency = 'VND', locale = 'vi-VN'): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return amount;
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(n);
  } catch {
    return `${amount} ${currency}`;
  }
}

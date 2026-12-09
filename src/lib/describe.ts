import { locale } from './i18n';
import { formatAmount } from './parsers';
import type { ParsedContent } from './types';

export interface Summary {
  primary: string;
  secondary?: string;
  /** Link the user may open (web, mail, phone or a web search for barcodes). */
  openUrl?: string;
  warn: boolean;
}

/** One line description of a parsed code, used by lists and badges. */
export function describe(text: string, parsed: ParsedContent): Summary {
  const firstLine = (text.split(/\r?\n/)[0] ?? '').slice(0, 120);
  switch (parsed.kind) {
    case 'url':
      return { primary: parsed.host, secondary: parsed.href, openUrl: parsed.href, warn: parsed.warnings.some((w) => w.level === 'warn') };
    case 'vietqr': {
      const amount = parsed.amount ? formatAmount(parsed.amount, parsed.currency, locale()) : undefined;
      return {
        primary: `${parsed.bankShort ?? parsed.bin} · ${parsed.account}`,
        secondary: [amount, parsed.purpose].filter(Boolean).join(' · ') || parsed.merchantName,
        warn: !parsed.crcValid,
      };
    }
    case 'emv':
      return {
        primary: parsed.merchantName ?? parsed.provider ?? 'EMV',
        secondary: parsed.amount ? formatAmount(parsed.amount, parsed.currency, locale()) : undefined,
        warn: !parsed.crcValid,
      };
    case 'wifi':
      return { primary: parsed.ssid, secondary: parsed.security, warn: false };
    case 'contact':
      return { primary: parsed.name ?? parsed.org ?? parsed.phones[0] ?? firstLine, secondary: parsed.phones[0] ?? parsed.emails[0], warn: false };
    case 'email':
    case 'phone':
    case 'sms':
    case 'geo':
      return { primary: parsed.value, secondary: parsed.body, openUrl: parsed.href, warn: false };
    case 'otp':
      return { primary: [parsed.issuer, parsed.account].filter(Boolean).join(' · ') || 'otpauth', warn: false };
    case 'blocked':
      return { primary: firstLine, warn: true };
    case 'product':
      return { primary: parsed.code, openUrl: `https://www.google.com/search?q=${encodeURIComponent(parsed.code)}`, warn: false };
    case 'text':
    default:
      return { primary: firstLine, warn: false };
  }
}

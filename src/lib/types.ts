/** A single symbol returned by the decoder. */
export interface DecodedCode {
  text: string;
  /** Barcode format name from zxing, e.g. "QRCode", "EAN13". */
  format: string;
}

export type WarningKind = 'http' | 'punycode' | 'shortener' | 'ip-host' | 'credentials' | 'domain-mismatch';

export interface Warning {
  kind: WarningKind;
  /** "warn" is shown in amber, "info" in neutral colors. */
  level: 'warn' | 'info';
  /** Extra value shown in the message (for example the current page domain). */
  detail?: string;
}

export interface UrlContent {
  kind: 'url';
  href: string;
  host: string;
  warnings: Warning[];
}

export interface VietQrContent {
  kind: 'vietqr';
  /** Six digit acquirer BIN (bank id). */
  bin: string;
  bankShort?: string;
  bankName?: string;
  /** Account or card number. */
  account: string;
  service: 'account' | 'card' | 'unknown';
  amount?: string;
  currency?: string;
  purpose?: string;
  merchantName?: string;
  merchantCity?: string;
  /** True when the QR is meant for a single payment (point of initiation 12). */
  dynamic: boolean;
  crcValid: boolean;
}

export interface EmvPaymentContent {
  kind: 'emv';
  /** Name of the scheme when known, e.g. "MoMo", "VNPAY". */
  provider?: string;
  merchantName?: string;
  merchantCity?: string;
  amount?: string;
  currency?: string;
  crcValid: boolean;
}

export interface WifiContent {
  kind: 'wifi';
  ssid: string;
  security: string;
  password?: string;
  hidden: boolean;
}

export interface ContactContent {
  kind: 'contact';
  name?: string;
  org?: string;
  phones: string[];
  emails: string[];
  urls: string[];
}

export interface ActionContent {
  kind: 'email' | 'phone' | 'sms' | 'geo';
  /** Value shown to the user (address, number, coordinates). */
  value: string;
  /** Link opened on user request. */
  href: string;
  body?: string;
}

export interface OtpContent {
  kind: 'otp';
  issuer?: string;
  account?: string;
}

export interface BlockedContent {
  kind: 'blocked';
  scheme: string;
}

export interface ProductContent {
  kind: 'product';
  /** Linear barcode such as EAN-13, UPC-A, Code 128. */
  code: string;
}

export interface TextContent {
  kind: 'text';
}

export type ParsedContent =
  | UrlContent
  | VietQrContent
  | EmvPaymentContent
  | WifiContent
  | ContactContent
  | ActionContent
  | OtpContent
  | BlockedContent
  | ProductContent
  | TextContent;

export type ContentKind = ParsedContent['kind'];

export interface ScanResult extends DecodedCode {
  parsed: ParsedContent;
}

export interface HistoryEntry {
  id: string;
  text: string;
  format: string;
  kind: ContentKind;
  createdAt: number;
  source?: { url: string; title?: string };
}

export interface SavedEntry {
  id: string;
  text: string;
  format: string;
  kind: ContentKind;
  label: string;
  createdAt: number;
  origin: 'manual' | 'scan';
}

export type ThemeSetting = 'auto' | 'light' | 'dark';
export type LanguageSetting = 'auto' | 'vi' | 'en';

export interface Settings {
  theme: ThemeSetting;
  language: LanguageSetting;
  saveHistory: boolean;
  saveSourcePage: boolean;
  historyLimit: number;
  hoverEnabled: boolean;
  /** Hostnames where hover preview stays off. */
  hoverBlocklist: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto',
  language: 'auto',
  saveHistory: true,
  saveSourcePage: true,
  historyLimit: 500,
  hoverEnabled: false,
  hoverBlocklist: [],
};

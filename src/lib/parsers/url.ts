import type { BlockedContent, UrlContent, Warning } from '../types';

/** Schemes that must never be opened from a scanned code. */
export const BLOCKED_SCHEMES = ['javascript', 'data', 'vbscript', 'file', 'blob'];

export const KNOWN_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'buff.ly', 'ow.ly', 'cutt.ly',
  'rebrand.ly', 'bl.ink', 'shorturl.at', 'tiny.cc', 'clck.ru', 's.id', 'v.gd', 'trib.al',
  'qr.ae', 'rb.gy', 'lnkd.in', 'linktr.ee', 'fb.me', 'wp.me', 'amzn.to', 'ift.tt',
  'bit.do', 'mcaf.ee', 'su.pr', 'shorturl.asia', 'urlz.fr', 'surl.li', 'qrco.de', 'tinyurl.vn',
]);

/** Second level labels used under country code TLDs, e.g. com.vn, co.uk. */
const SECOND_LEVEL = new Set(['com', 'net', 'org', 'gov', 'edu', 'co', 'ac', 'info', 'biz', 'name', 'health', 'int']);

/**
 * Approximate registrable domain without a full public suffix list:
 * "shop.example.com.vn" -> "example.com.vn", "a.b.example.com" -> "example.com".
 */
export function registrableDomain(hostname: string): string {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (isIpHost(host)) return host;
  const labels = host.split('.');
  if (labels.length <= 2) return host;
  const tld = labels[labels.length - 1] ?? '';
  const sld = labels[labels.length - 2] ?? '';
  const take = tld.length === 2 && SECOND_LEVEL.has(sld) ? 3 : 2;
  return labels.slice(-take).join('.');
}

export function isIpHost(hostname: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.startsWith('[');
}

function schemeOf(text: string): string | null {
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(text.trim());
  return m?.[1] ? m[1].toLowerCase() : null;
}

/** Returns a blocked marker for dangerous schemes, otherwise null. */
export function checkBlocked(text: string): BlockedContent | null {
  const scheme = schemeOf(text.replace(/[\u0000- ]/g, ''));
  return scheme && BLOCKED_SCHEMES.includes(scheme) ? { kind: 'blocked', scheme } : null;
}

/**
 * Parses http(s) links (and bare "www." links) and lists security warnings.
 * @param pageUrl URL of the page the code was found on, used for the domain mismatch hint.
 */
export function parseWebUrl(text: string, pageUrl?: string): UrlContent | null {
  let candidate = text.trim();
  if (/^www\./i.test(candidate)) candidate = `https://${candidate}`;
  if (!/^https?:\/\//i.test(candidate)) return null;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  // URL() converts internationalized names to punycode, so "xn--" catches lookalikes.
  const host = url.hostname.toLowerCase();
  const warnings: Warning[] = [];

  if (url.protocol === 'http:') warnings.push({ kind: 'http', level: 'warn' });
  if (host.split('.').some((label) => label.startsWith('xn--'))) warnings.push({ kind: 'punycode', level: 'warn' });
  if (url.username || url.password) warnings.push({ kind: 'credentials', level: 'warn' });
  if (isIpHost(host)) warnings.push({ kind: 'ip-host', level: 'warn' });

  const isShortener = [...KNOWN_SHORTENERS].some((s) => host === s || host.endsWith(`.${s}`));
  if (isShortener) warnings.push({ kind: 'shortener', level: 'warn' });

  if (pageUrl) {
    try {
      const page = new URL(pageUrl);
      if (/^https?:$/.test(page.protocol)) {
        const pageDomain = registrableDomain(page.hostname);
        if (pageDomain && pageDomain !== registrableDomain(host)) {
          warnings.push({ kind: 'domain-mismatch', level: 'info', detail: pageDomain });
        }
      }
    } catch {
      // Ignore pages without a parsable URL.
    }
  }

  return { kind: 'url', href: url.href, host: url.hostname, warnings };
}

/** Loopback, private, link-local and .local hosts (the user's own network). */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (host.startsWith('[')) {
    const v6 = host.slice(1, -1);
    return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith('::ffff:');
  }
  return false;
}

/**
 * Image URLs the background agrees to fetch on behalf of a page. The page
 * controls `src`, so a public page must not make the extension (which has
 * host access and sends cookies) request addresses on the user's own network.
 */
export function isFetchableImageUrl(src: string, pageUrl?: string): boolean {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return false;
  }
  if (url.protocol === 'data:') return /^data:image\//i.test(src);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (!isPrivateHost(url.hostname)) return true;
  try {
    const page = new URL(pageUrl ?? '');
    return page.protocol === 'file:' || isPrivateHost(page.hostname);
  } catch {
    return false;
  }
}

/** Links that the background script agrees to open in a new tab. */
export function isOpenableUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return ['http:', 'https:', 'mailto:', 'tel:', 'sms:'].includes(protocol);
  } catch {
    return false;
  }
}

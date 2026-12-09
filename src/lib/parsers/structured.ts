import type { ActionContent, ContactContent, OtpContent, WifiContent } from '../types';

/**
 * Splits "KEY:value;KEY:value;;" records used by WIFI: and MECARD:, honouring
 * backslash escapes (\; \, \: \\ \").
 */
function splitFields(body: string): Array<[string, string]> {
  const fields: Array<[string, string]> = [];
  let current = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '\\' && i + 1 < body.length) {
      current += ch + body[i + 1];
      i++;
    } else if (ch === ';') {
      if (current) fields.push(splitKey(current));
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) fields.push(splitKey(current));
  return fields;
}

function splitKey(field: string): [string, string] {
  const idx = field.indexOf(':');
  if (idx < 0) return [field.toUpperCase(), ''];
  return [field.slice(0, idx).toUpperCase(), unescape(field.slice(idx + 1))];
}

function unescape(value: string): string {
  return value.replace(/\\(.)/g, '$1');
}

export function parseWifi(text: string): WifiContent | null {
  if (!/^WIFI:/i.test(text)) return null;
  const fields = new Map(splitFields(text.slice(5)));
  const ssid = fields.get('S');
  if (!ssid) return null;
  const type = (fields.get('T') || 'nopass').toUpperCase();
  return {
    kind: 'wifi',
    ssid,
    security: type === 'NOPASS' ? 'Open' : type,
    password: fields.get('P') || undefined,
    hidden: (fields.get('H') || '').toLowerCase() === 'true',
  };
}

export function parseContact(text: string): ContactContent | null {
  if (/^BEGIN:VCARD/i.test(text)) return parseVcard(text);
  if (/^MECARD:/i.test(text)) return parseMecard(text);
  return null;
}

function parseVcard(text: string): ContactContent {
  // Unfold continuation lines first (RFC 6350 section 3.2).
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const contact: ContactContent = { kind: 'contact', phones: [], emails: [], urls: [] };
  let structuredName: string | undefined;
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = (line.slice(0, idx).split(';')[0] ?? '').toUpperCase().replace(/^ITEM\d+\./, '');
    const value = line.slice(idx + 1).replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').trim();
    if (!value) continue;
    if (key === 'FN') contact.name = value;
    else if (key === 'N') structuredName = value.split(';').filter(Boolean).reverse().join(' ');
    else if (key === 'ORG') contact.org = value.replace(/;/g, ', ');
    else if (key === 'TEL') contact.phones.push(value);
    else if (key === 'EMAIL') contact.emails.push(value);
    else if (key === 'URL') contact.urls.push(value);
  }
  contact.name ??= structuredName;
  return contact;
}

function parseMecard(text: string): ContactContent {
  const contact: ContactContent = { kind: 'contact', phones: [], emails: [], urls: [] };
  for (const [key, value] of splitFields(text.slice(7))) {
    if (!value) continue;
    if (key === 'N') contact.name = value.split(',').filter(Boolean).reverse().join(' ');
    else if (key === 'ORG') contact.org = value;
    else if (key === 'TEL') contact.phones.push(value);
    else if (key === 'EMAIL') contact.emails.push(value);
    else if (key === 'URL') contact.urls.push(value);
  }
  return contact;
}

export function parseAction(text: string): ActionContent | null {
  const t = text.trim();
  let m: RegExpExecArray | null;

  if ((m = /^mailto:([^?]*)(\?.*)?$/i.exec(t))) {
    const params = new URLSearchParams(m[2]?.slice(1) ?? '');
    return { kind: 'email', value: safeDecode(m[1] ?? ''), href: t, body: params.get('subject') ?? undefined };
  }
  if (/^MATMSG:/i.test(t)) {
    const fields = new Map(splitFields(t.slice(7)));
    const to = fields.get('TO') ?? '';
    const sub = fields.get('SUB');
    const body = fields.get('BODY');
    const query = new URLSearchParams();
    if (sub) query.set('subject', sub);
    if (body) query.set('body', body);
    const qs = query.toString();
    return { kind: 'email', value: to, href: `mailto:${to}${qs ? `?${qs}` : ''}`, body: sub };
  }
  if ((m = /^tel:(.+)$/i.exec(t))) {
    const num = m[1] ?? '';
    return { kind: 'phone', value: num, href: `tel:${num}` };
  }
  if ((m = /^(?:smsto|sms):([^:?]+)(?:[:?](?:body=)?(.*))?$/i.exec(t))) {
    const body = m[2] ? safeDecode(m[2]) : undefined;
    const num = m[1] ?? '';
    return {
      kind: 'sms',
      value: num,
      href: `sms:${num}${body ? `?body=${encodeURIComponent(body)}` : ''}`,
      body,
    };
  }
  if ((m = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(t))) {
    const [lat, lon] = [m[1], m[2]];
    return {
      kind: 'geo',
      value: `${lat}, ${lon}`,
      href: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`,
    };
  }
  return null;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** otpauth:// codes hold 2FA secrets: only issuer and account are exposed. */
export function parseOtp(text: string): OtpContent | null {
  if (!/^otpauth:\/\//i.test(text)) return null;
  try {
    const url = new URL(text);
    const label = decodeURIComponent(url.pathname.replace(/^\//, ''));
    const [labelIssuer, account] = label.includes(':') ? label.split(':', 2) : [undefined, label];
    return {
      kind: 'otp',
      issuer: url.searchParams.get('issuer') ?? labelIssuer,
      account: account?.trim() || undefined,
    };
  } catch {
    return { kind: 'otp' };
  }
}

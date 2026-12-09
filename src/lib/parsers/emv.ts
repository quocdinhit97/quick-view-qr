/**
 * EMVCo Merchant Presented QR helpers (the format behind VietQR, NAPAS 247,
 * MoMo, VNPAY-QR and most bank QR codes in Vietnam).
 * Data objects are encoded as ID (2 digits) + length (2 digits) + value.
 */

export type TlvMap = Map<string, string>;

/** Parses one level of EMV TLV data. Returns null when the payload is malformed. */
export function parseTlv(payload: string): TlvMap | null {
  const out: TlvMap = new Map();
  let i = 0;
  while (i < payload.length) {
    if (i + 4 > payload.length) return null;
    const id = payload.slice(i, i + 2);
    const lenStr = payload.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) return null;
    const len = Number(lenStr);
    const value = payload.slice(i + 4, i + 4 + len);
    if (value.length !== len) return null;
    out.set(id, value);
    i += 4 + len;
  }
  return out;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) as 4 uppercase hex digits. */
export function crc16(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let crc = 0xffff;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let k = 0; k < 8; k++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Checks tag 63 against the CRC of everything before its value. */
export function verifyCrc(payload: string): boolean {
  const idx = payload.lastIndexOf('6304');
  if (idx < 0 || idx + 8 !== payload.length) return false;
  const expected = payload.slice(idx + 4).toUpperCase();
  return crc16(payload.slice(0, idx + 4)) === expected;
}

/** Quick structural check: payload format indicator "000201" and a CRC tag at the end. */
export function looksLikeEmv(payload: string): boolean {
  return payload.startsWith('000201') && /6304[0-9A-Fa-f]{4}$/.test(payload);
}

/** Builds a TLV string; handy for tests and for generating payment QR codes. */
export function tlv(id: string, value: string): string {
  return id + String(value.length).padStart(2, '0') + value;
}

/** ISO 4217 numeric codes that show up in Vietnamese payment QR codes. */
export const CURRENCIES: Record<string, string> = {
  '704': 'VND',
  '840': 'USD',
  '978': 'EUR',
};

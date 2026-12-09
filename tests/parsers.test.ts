import { describe, expect, it } from 'vitest';
import { crc16, parseTlv, verifyCrc } from '../src/lib/parsers/emv';
import { parseContent, isSensitive } from '../src/lib/parsers';
import { isFetchableImageUrl, registrableDomain } from '../src/lib/parsers/url';
import { buildVietQr, buildWifi, rebuildPaymentQr } from '../src/lib/qrgen';
import { tlv } from '../src/lib/parsers/emv';

describe('emv', () => {
  it('computes CRC-16/CCITT-FALSE', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('parses TLV and rejects malformed data', () => {
    expect(parseTlv('0002010102115802VN')?.get('58')).toBe('VN');
    expect(parseTlv('000201019')).toBeNull();
  });
});

describe('vietqr', () => {
  const payload = buildVietQr({ bin: '970436', account: '0123456789', amount: '150000', purpose: 'Tien nha T12' });

  it('round trips a generated payload', () => {
    expect(verifyCrc(payload)).toBe(true);
    const parsed = parseContent(payload);
    expect(parsed).toMatchObject({
      kind: 'vietqr',
      bin: '970436',
      bankShort: 'Vietcombank',
      account: '0123456789',
      service: 'account',
      amount: '150000',
      currency: 'VND',
      purpose: 'Tien nha T12',
      dynamic: true,
      crcValid: true,
    });
  });

  it('flags a tampered payload', () => {
    const tampered = payload.replace('0123456789', '0123456780');
    expect(parseContent(tampered)).toMatchObject({ kind: 'vietqr', crcValid: false });
  });

  it('builds a static QR without amount', () => {
    const p = buildVietQr({ bin: '970422', account: '999' });
    expect(parseContent(p)).toMatchObject({ kind: 'vietqr', bankShort: 'MB Bank', dynamic: false, amount: undefined });
  });
});

describe('url', () => {
  it('warns about http, shorteners, punycode, IPs and credentials', () => {
    const kinds = (text: string) => {
      const p = parseContent(text);
      return p.kind === 'url' ? p.warnings.map((w) => w.kind) : [];
    };
    expect(kinds('http://example.com')).toEqual(['http']);
    expect(kinds('https://bit.ly/abc')).toEqual(['shortener']);
    expect(kinds('https://аpple.com')).toContain('punycode');
    expect(kinds('https://192.168.1.10/login')).toContain('ip-host');
    expect(kinds('https://google.com@evil.example/')).toContain('credentials');
    expect(kinds('https://example.com')).toEqual([]);
  });

  it('adds www. links as https', () => {
    expect(parseContent('www.example.com')).toMatchObject({ kind: 'url', href: 'https://www.example.com/' });
  });

  it('flags a domain mismatch with the current page', () => {
    const p = parseContent('https://pay.other.vn/x', 'QRCode', 'https://shop.example.com.vn/checkout');
    expect(p.kind === 'url' && p.warnings).toEqual([{ kind: 'domain-mismatch', level: 'info', detail: 'example.com.vn' }]);
    const same = parseContent('https://cdn.example.com.vn/x', 'QRCode', 'https://shop.example.com.vn/');
    expect(same.kind === 'url' && same.warnings).toEqual([]);
  });

  it('computes registrable domains', () => {
    expect(registrableDomain('a.b.example.com')).toBe('example.com');
    expect(registrableDomain('shop.example.com.vn')).toBe('example.com.vn');
  });

  it('blocks dangerous schemes', () => {
    expect(parseContent('javascript:alert(1)')).toEqual({ kind: 'blocked', scheme: 'javascript' });
    expect(parseContent(' JaVa\tScript:alert(1)')).toEqual({ kind: 'blocked', scheme: 'javascript' });
    expect(parseContent('data:text/html,hi')).toEqual({ kind: 'blocked', scheme: 'data' });
  });
});

describe('structured', () => {
  it('parses Wi-Fi with escapes and marks it sensitive', () => {
    const text = buildWifi({ ssid: 'Cafe;Home', password: 'p@ss:1', security: 'WPA' });
    const p = parseContent(text);
    expect(p).toMatchObject({ kind: 'wifi', ssid: 'Cafe;Home', password: 'p@ss:1', security: 'WPA', hidden: false });
    expect(isSensitive(p)).toBe(true);
  });

  it('parses vCard and MECARD', () => {
    const vcard = 'BEGIN:VCARD\nVERSION:3.0\nFN:Nguyen Van A\nORG:ACME\nTEL;TYPE=CELL:+84901234567\nEMAIL:a@example.com\nEND:VCARD';
    expect(parseContent(vcard)).toMatchObject({ kind: 'contact', name: 'Nguyen Van A', org: 'ACME', phones: ['+84901234567'], emails: ['a@example.com'] });
    expect(parseContent('MECARD:N:Van A,Nguyen;TEL:0901;;')).toMatchObject({ kind: 'contact', name: 'Nguyen Van A', phones: ['0901'] });
  });

  it('parses actions', () => {
    expect(parseContent('tel:+84901234567')).toMatchObject({ kind: 'phone', href: 'tel:+84901234567' });
    expect(parseContent('SMSTO:0901:Xin chao')).toMatchObject({ kind: 'sms', value: '0901', body: 'Xin chao' });
    expect(parseContent('mailto:a@example.com?subject=Hi')).toMatchObject({ kind: 'email', value: 'a@example.com', body: 'Hi' });
    expect(parseContent('geo:10.776,106.700')).toMatchObject({ kind: 'geo', value: '10.776, 106.700' });
  });

  it('hides OTP secrets', () => {
    const p = parseContent('otpauth://totp/GitHub:eric?secret=ABC&issuer=GitHub');
    expect(p).toEqual({ kind: 'otp', issuer: 'GitHub', account: 'eric' });
    expect(isSensitive(p)).toBe(true);
  });

  it('treats linear barcodes as products', () => {
    expect(parseContent('8934563138164', 'EAN13')).toEqual({ kind: 'product', code: '8934563138164' });
    expect(parseContent('hello', 'QRCode')).toEqual({ kind: 'text' });
  });
});

describe('rebuildPaymentQr', () => {
  it('adds an amount and note to a static QR and keeps other fields', () => {
    // Static QR with a merchant name (tag 59) that buildVietQr does not produce.
    const base = buildVietQr({ bin: '970422', account: '999' }).slice(0, -8);
    const withName = base + tlv('59', 'NGUYEN VAN A') + '6304';
    const original = withName + crc16(withName);
    const edited = rebuildPaymentQr(original, { amount: '50.000', purpose: 'Cafe' })!;
    expect(verifyCrc(edited)).toBe(true);
    expect(parseContent(edited)).toMatchObject({
      kind: 'vietqr',
      bankShort: 'MB Bank',
      account: '999',
      amount: '50000',
      purpose: 'Cafe',
      merchantName: 'NGUYEN VAN A',
      dynamic: true,
      crcValid: true,
    });
  });

  it('removes amount and note when cleared', () => {
    const original = buildVietQr({ bin: '970436', account: '1', amount: '1000', purpose: 'x' });
    const edited = rebuildPaymentQr(original, { amount: '', purpose: '' })!;
    expect(parseContent(edited)).toMatchObject({ kind: 'vietqr', amount: undefined, purpose: undefined, dynamic: false, crcValid: true });
  });

  it('rejects non EMV text', () => {
    expect(rebuildPaymentQr('hello', {})).toBeNull();
  });
});

describe('image fetch guard', () => {
  it('allows public images and data images', () => {
    expect(isFetchableImageUrl('https://cdn.example.com/qr.png', 'https://example.com/')).toBe(true);
    expect(isFetchableImageUrl('data:image/png;base64,AAAA', 'https://example.com/')).toBe(true);
  });

  it('rejects other schemes', () => {
    expect(isFetchableImageUrl('data:text/html,<b>x</b>', 'https://example.com/')).toBe(false);
    expect(isFetchableImageUrl('file:///etc/passwd', 'https://example.com/')).toBe(false);
    expect(isFetchableImageUrl('chrome://settings', 'https://example.com/')).toBe(false);
  });

  it('keeps public pages away from the local network', () => {
    for (const src of ['http://192.168.1.1/a.png', 'http://localhost:8080/x', 'http://127.0.0.1/x', 'http://[::1]/x', 'http://router.local/x', 'http://10.0.0.5/x', 'http://172.20.0.1/x']) {
      expect(isFetchableImageUrl(src, 'https://evil.example/')).toBe(false);
    }
  });

  it('lets local pages load their own images', () => {
    expect(isFetchableImageUrl('http://192.168.1.1/qr.png', 'http://192.168.1.1/admin')).toBe(true);
    expect(isFetchableImageUrl('http://localhost:3000/qr.png', 'file:///C:/test.html')).toBe(true);
  });
});

# Changelog

## 1.0.0 (2026-12-09)

First public release.

- Scan an area (Alt+Shift+Q), the whole visible page (Alt+Shift+W), a right-clicked image, or a pasted/dropped image file.
- Optional hover preview with a per-site blocklist.
- VietQR and EMV payment QR decoding with CRC check; links, Wi-Fi, contacts, email, phone, SMS, geo, 2FA.
- Link safety warnings and blocking of dangerous schemes.
- History, saved codes, QR creation (text, Wi-Fi, VietQR), JSON backup and restore.
- Vietnamese and English UI, light/dark theme.

### Security hardening before release

- Background only fetches `http(s)` and `data:image` sources for decoding, refuses requests from public pages to localhost and private network addresses, and caps image size at 20 MB.
- Decode requests must carry a `data:image/` screenshot; capture requests are accepted from the popup only.
- Generated SVG sanitizing now covers the root element.
- Backup import rebuilds every entry field by field and drops 2FA / Wi-Fi password entries.
- Turning hover preview off releases the optional "all sites" permission.

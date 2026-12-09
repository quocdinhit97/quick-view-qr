# ViewQR

Scan QR codes and barcodes anywhere on a web page, understand what they contain before you open them, and keep a private history. Built for Vietnamese users first: VietQR transfers are decoded into bank, account, amount and note, with a checksum check against tampered codes.

Works on Chrome, Edge, Brave, Opera (Chromium MV3) and Firefox 140+ (MV3). Safari builds are available through Xcode.

## Features

| Area | What it does |
| :--- | :--- |
| Scan an area | <kbd>Alt+Shift+Q</kbd> or the popup: dim the page, drag over a code with mouse, touch or pen. |
| Scan the whole page | <kbd>Alt+Shift+W</kbd>: decodes every code in the visible tab. Falls back to area selection when nothing is found. |
| Right click an image | "Scan code in this image". Fetches the image, or crops it from a screenshot when the site blocks cross origin access. |
| Hover preview (opt-in) | Rest the mouse on an image to see what the QR holds. Needs optional access to all sites; per-site blocklist. |
| Multiple codes and barcodes | QR, Micro QR, rMQR, Data Matrix, Aztec, PDF417, EAN/UPC, Code 128/39/93, ITF, Codabar. |
| VietQR | Bank name (from BIN), account or card number, amount, transfer note, static or one-time QR, CRC check. Other EMV payment QR codes are recognized too. |
| Smart content | Links, Wi-Fi (masked password), vCard/MeCard, email, phone, SMS, geo, 2FA secrets (never stored). |
| Link safety | Blocks `javascript:`, `data:`, `vbscript:`, `file:`, `blob:`. Warns about HTTP, lookalike (punycode) domains, shorteners, raw IP hosts, hidden user names and links pointing to a different site than the current page. Links open only on click, risky ones need a second click. |
| History | Searchable, filterable by type, keeps the source page (optional), configurable size. |
| Saved codes | Save from any result, rename, download PNG. |
| Create | Text or link, Wi-Fi, VietQR transfer. Download PNG/SVG or save. Context menu: QR for the page, a link or the selected text. |
| Popup decoding | Paste (Ctrl+V), drop or choose an image file. |
| Other | QR for the current page, dark/light/system theme, Vietnamese and English UI, JSON backup and restore. |

Everything runs locally. See [PRIVACY.md](PRIVACY.md).

## Tech stack

- [WXT](https://wxt.dev) + Vite + TypeScript
- [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (ZXing C++ compiled to WebAssembly) for decoding, running in the background context
- [Preact](https://preactjs.com) for the popup, plain DOM in a closed shadow root for in-page UI
- [qrcode](https://github.com/soldair/node-qrcode) for generating codes
- Vitest for unit tests

## Development

```bash
npm install
npm run dev            # Chrome with hot reload
npm run dev:firefox    # Firefox MV3
npm test               # parser and VietQR tests
npm run typecheck
```

### Build

```bash
npm run build:chrome    # .output/chrome-mv3
npm run build:edge      # .output/edge-mv3
npm run build:firefox   # .output/firefox-mv3
npm run zip             # store-ready zip files for all three
```

Each browser gets its own manifest. Chrome and Edge only see `background.service_worker`; Firefox only sees `background.scripts`, so the old "Unrecognized manifest key 'scripts'" warning is gone.

### Load unpacked

- **Chrome / Edge / Brave:** `chrome://extensions` → Developer mode → Load unpacked → `.output/chrome-mv3`
- **Firefox:** `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → `.output/firefox-mv3/manifest.json`
- **Safari (macOS):** `npm run build:safari && npm run safari:convert`, then open the Xcode project. Distribution needs an Apple Developer account.

## Project layout

```
src/
  entrypoints/
    background.ts          capture, decode, history, context menus, safe link opening
    viewqr.content/        selection overlay, result panel, hover preview (shadow DOM)
    popup/                 Scan, History, Saved, Create, Settings tabs
  lib/
    decoder.ts             zxing-wasm wrapper (quiet zone padding, upscaling, cropping)
    parsers/               URL safety, EMV/VietQR, Wi-Fi, vCard, actions, OTP
    qrgen.ts               QR, VietQR and Wi-Fi payload generation
    storage.ts             settings, history, saved codes, backup
    i18n.ts                Vietnamese and English strings
tests/                     Vitest unit tests
public/                    icons and manifest locales
```

## Permissions

| Permission | Why |
| :--- | :--- |
| `activeTab` | Capture and inject only into the tab you scan, when you ask. |
| `scripting` | Inject the selection UI on demand. |
| `contextMenus` | Right click actions. |
| `storage` | History, saved codes, settings. |
| `notifications` | Explain why scanning is unavailable on browser pages. |
| `<all_urls>` (optional) | Requested only when you enable hover preview. |

## Credits

The Vietnamese bank BIN table is derived from [vietnam-qr-pay](https://github.com/xuannghia/vietnam-qr-pay) (MIT).

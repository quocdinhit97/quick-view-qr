# Privacy Policy

ViewQR processes everything on your device.

- **No network requests of its own.** The QR/barcode decoder (zxing-wasm) and the QR generator are bundled in the extension. Nothing is downloaded from a CDN.
- **No analytics, no tracking, no accounts.**
- **Screenshots stay in memory.** When you scan, the visible tab is captured, decoded locally and discarded.
- **Local storage only.** Scan history, saved codes and settings are kept in `browser.storage.local` on your device. You can turn history off, stop recording the source page, export, import or clear everything from Settings.
- **Sensitive codes are never stored in history:** 2FA secrets (`otpauth://`) and Wi-Fi codes that contain a password.
- **Hover preview is opt-in.** It needs the optional "read data on all sites" permission so images can be fetched and decoded locally. Images are never uploaded. Turning it off unregisters the script.
- **Links never open automatically.** Only `http`, `https`, `mailto`, `tel` and `sms` links can be opened, and only after you click.

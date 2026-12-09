# Chrome Web Store: hồ sơ phát hành ViewQR 1.0.0

Tài liệu này gom mọi thứ cần dán vào [Developer Dashboard](https://chrome.google.com/webstore/devconsole) khi nộp bản 1.0.0.

## 1. Checklist trước khi nộp

| Mục | Trạng thái | Ghi chú |
| :--- | :--- | :--- |
| Tài khoản developer (phí 5 USD một lần), bật xác minh 2 bước | Cần làm | Dùng tài khoản Google lâu dài, không dùng tài khoản test. |
| Xác minh email liên hệ trong tab **Account** | Cần làm | Không xác minh thì không publish được. |
| File zip: `npm run zip` → `.output/view-qr-1.0.0-chrome.zip` | Đã có lệnh | Zip phải có `manifest.json` ở gốc (WXT làm sẵn). |
| Icon 128×128 | Có, nên chỉnh | Google khuyên hình 96×96 đặt giữa canvas 128×128 với 16px trong suốt mỗi cạnh. Icon hiện tại phủ kín 128px nên trông to hơn các extension khác. |
| Ảnh chụp màn hình 1280×800 (hoặc 640×400), 1 đến 5 ảnh | **Thiếu** | Xem gợi ý ở mục 4. |
| Small promo tile 440×280 | **Thiếu** | Bắt buộc. |
| Marquee 1400×560 | Không bắt buộc | Chỉ cần khi muốn được featured. |
| Privacy policy có URL công khai | Cần push repo | Dùng `https://github.com/quocdinhit97/quick-view-qr/blob/main/PRIVACY.md` (có hiệu lực khi repo public). |
| Mô tả, danh mục, ngôn ngữ | Có sẵn bên dưới | |
| Khai báo quyền và dữ liệu (Privacy practices) | Có sẵn bên dưới | |
| Không có remote code | Đạt | zxing wasm đóng gói trong extension, CSP chỉ thêm `wasm-unsafe-eval`. |

## 2. Store listing

- **Category:** Tools (hoặc Productivity)
- **Language:** English (mặc định), thêm bản Vietnamese.
- **Homepage URL:** https://github.com/quocdinhit97/quick-view-qr
- **Support URL:** https://github.com/quocdinhit97/quick-view-qr/issues

### Summary (lấy từ `extDescription`, tối đa 132 ký tự)

- en: Scan QR codes and barcodes on any page, read VietQR transfers, and keep a private history. Works offline.
- vi: lấy từ `public/_locales/vi/messages.json`.

### Description (English)

```
ViewQR reads QR codes and barcodes right on the web page, shows you what they contain before you open anything, and keeps a private history on your device.

SCAN ANYWHERE
• Alt+Shift+Q: drag over a code to scan just that area
• Alt+Shift+W: scan every code in the visible page
• Right click an image → "Scan code in this image"
• Paste, drop or pick an image file in the popup
• Optional hover preview: rest the mouse on an image to see what the code holds

UNDERSTAND BEFORE YOU OPEN
• Links are never opened automatically
• Warnings for HTTP, lookalike (punycode) domains, URL shorteners, raw IP addresses, hidden user names, and links pointing to a different site than the page you are on
• javascript:, data:, file: and similar links are blocked

VIETQR AND PAYMENT CODES
• Bank name, account number, amount and transfer note
• Static or one time QR
• Checksum check to spot tampered codes
• Other EMV payment QR codes (MoMo, VNPAY…) are recognized

SMART CONTENT
Wi-Fi (password hidden), contacts (vCard/MeCard), email, phone, SMS, map locations, 2FA setup codes (never stored).

FORMATS
QR, Micro QR, rMQR, Data Matrix, Aztec, PDF417, EAN/UPC, Code 128/39/93, ITF, Codabar.

CREATE
Text, link, Wi-Fi and VietQR transfer codes. Download as PNG or SVG. QR for the current page or selected text.

PRIVATE BY DESIGN
Everything runs on your device. No accounts, no analytics, no servers. Screenshots are decoded in memory and discarded. History can be turned off, exported or cleared at any time.
```

### Mô tả (Tiếng Việt)

```
ViewQR đọc mã QR và mã vạch ngay trên trang web, cho bạn biết bên trong có gì trước khi mở, và lưu lịch sử riêng tư trên máy.

QUÉT Ở MỌI NƠI
• Alt+Shift+Q: kéo chọn vùng có mã để quét
• Alt+Shift+W: quét mọi mã trên phần trang đang hiển thị
• Chuột phải vào ảnh → "Quét mã trong ảnh này"
• Dán, kéo thả hoặc chọn file ảnh trong popup
• Xem nhanh khi rê chuột (tùy chọn): để chuột lên ảnh là thấy nội dung mã

HIỂU TRƯỚC KHI MỞ
• Không bao giờ tự mở link
• Cảnh báo HTTP, tên miền giả mạo (punycode), link rút gọn, địa chỉ IP, tên đăng nhập ẩn, link dẫn sang trang khác với trang đang xem
• Chặn link javascript:, data:, file:…

VIETQR VÀ MÃ THANH TOÁN
• Tên ngân hàng, số tài khoản, số tiền, nội dung chuyển khoản
• Phân biệt QR tĩnh và QR dùng một lần
• Kiểm tra checksum để phát hiện mã bị sửa
• Nhận diện các mã thanh toán EMV khác (MoMo, VNPAY…)

NỘI DUNG THÔNG MINH
Wi-Fi (ẩn mật khẩu), danh bạ (vCard/MeCard), email, điện thoại, SMS, vị trí bản đồ, mã cài 2FA (không bao giờ lưu).

TẠO MÃ
Văn bản, link, Wi-Fi, VietQR chuyển khoản. Tải PNG hoặc SVG. Tạo QR cho trang hiện tại hoặc đoạn văn bản đang chọn.

RIÊNG TƯ
Mọi xử lý diễn ra trên máy bạn. Không tài khoản, không thống kê, không máy chủ. Ảnh chụp màn hình được giải mã trong bộ nhớ rồi bỏ đi. Có thể tắt, xuất hoặc xóa lịch sử bất cứ lúc nào.
```

## 3. Privacy practices (tab Privacy)

### Single purpose

```
Scan, decode and explain QR codes and barcodes shown on web pages, and generate QR codes, entirely on the user's device.
```

### Permission justifications

| Quyền | Nội dung dán vào ô justification |
| :--- | :--- |
| `activeTab` | Captures the visible part of the current tab only when the user starts a scan (toolbar, keyboard shortcut or context menu), so the codes on screen can be decoded locally. |
| `scripting` | Injects the area selection overlay and the result panel into the current tab when the user starts a scan, and registers the hover preview script only after the user turns that feature on. |
| `contextMenus` | Adds "Scan code in this image" for images and "Create QR code for selected text" for text selections. |
| `storage` | Stores settings, scan history and saved codes locally on the device. Nothing is synced or sent anywhere. |
| `notifications` | Tells the user when a page cannot be scanned (browser internal pages, the Web Store) because extensions are not allowed there. |
| Host permission `<all_urls>` (optional) | Optional, requested only when the user enables hover preview in Settings. It lets the extension read images on the page under the mouse pointer to decode QR codes locally. The permission is released when the feature is turned off. |

### Remote code

`No, I am not using remote code.` Bộ giải mã zxing (WebAssembly) nằm trong gói extension; `wasm-unsafe-eval` chỉ để chạy file wasm đó.

### Data usage

Không tick mục nào trong danh sách loại dữ liệu (extension không thu thập hay truyền dữ liệu nào ra khỏi máy). Tick đủ 3 cam kết:

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** link tới `PRIVACY.md` trên repo public.

## 4. Gợi ý ảnh chụp màn hình (1280×800)

1. Kết quả VietQR: panel hiển thị ngân hàng, số tài khoản, số tiền, checksum hợp lệ.
2. Cảnh báo link: một QR dẫn tới link rút gọn/punycode, panel hiện cảnh báo màu vàng.
3. Quét vùng: lớp phủ tối với khung chọn quanh mã.
4. Hover preview: badge nhỏ ở góc ảnh QR.
5. Popup: tab History hoặc tab Create với VietQR.

Cách chụp: load unpacked `.output/chrome-mv3`, đặt cửa sổ Chrome 1280×800 (DevTools → device toolbar → Responsive 1280×800, hoặc thu nhỏ cửa sổ), chụp, rồi thêm tiêu đề ngắn bằng Figma/Canva. Dùng số tài khoản giả, không dùng dữ liệu thật.

## 5. Sau khi nộp

- Review thường mất vài ngày; quyền `<all_urls>` (dù optional) có thể khiến review lâu hơn.
- Mỗi lần cập nhật: tăng `version` trong `package.json`, tạo tag `vX.Y.Z`, workflow Release sẽ build zip và đính kèm vào GitHub Release, rồi tải zip đó lên Dashboard.
- Edge Add-ons và Firefox AMO dùng lại cùng mô tả; zip tương ứng nằm trong `.output/`.

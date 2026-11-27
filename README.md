# SecureVault – Secure File Encryption & Image Steganography System

Browser-only Cyber Security PBL project (HTML5, CSS3, Bootstrap 5, vanilla JS, Web Crypto API, Canvas API).

## Run
1. Open the `SecureVault` folder in VS Code and start **Live Server** on `index.html` (Web Crypto needs `localhost` or HTTPS; `file://` may not work).
2. An internet connection is needed once for the Bootstrap CDN files.

## Architecture
| File | Responsibility |
|---|---|
| `index.html` | All views (dashboard, encryption, steganography, history, learning, about) |
| `js/app.js` | Navigation, theme, dashboard stats, history table |
| `js/encryption.js` | `SVCrypto` (AES-GCM, PBKDF2, .svault format) + page handlers |
| `js/steganography.js` | `Stego` (LSB encode/decode on canvas) + page handlers |
| `js/history.js` | LocalStorage activity metadata |
| `js/utils.js` | Toasts, confirm modal, dropzone, downloads, password helpers |

## Algorithms
**Encryption:** random 16-byte salt -> PBKDF2-HMAC-SHA-256 (310,000 iterations) -> 256-bit AES key -> AES-GCM with a random 12-byte IV. The payload (metadata JSON + file bytes) is encrypted; the header is authenticated as additional data. Format: `SVLT | version | salt | IV | ciphertext+tag`.

**Steganography:** payload `SVST | flag | length | data` is written bit by bit (MSB first) into the least significant bits of R, G, B (alpha unused). Capacity = width x height x 3 / 8 - 9 bytes. With a password, the UTF-8 message is AES-GCM encrypted first (flag = 1).

## Testing
- Encrypt a .txt and an image, decrypt with the correct password, compare with the original (e.g. checksum).
- Wrong password, a non-.svault file, and a .svault file edited in a hex editor must all show errors.
- Hide a short message in a PNG, download, re-upload, extract. Repeat with Unicode text (e.g. नमस्ते 🔐) and with a password (also try a wrong one).
- Try a tiny image with a long message (capacity error) and an ordinary PNG (no message detected).
- Verify dashboard counts match the History table, test Clear history, theme toggle and the mobile menu (narrow the window).

## Limitations / future scope
- LSB is not encryption, is detectable, and does not survive JPEG, resizing or screenshots.
- Passwords cannot be recovered; whole files are processed in memory (50 MB limit); original files are not deleted.
- Future: file-in-image hiding, random LSB positions, key files, audio steganography.

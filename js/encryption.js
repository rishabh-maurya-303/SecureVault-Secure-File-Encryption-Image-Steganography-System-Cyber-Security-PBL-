/* encryption.js - AES-256-GCM file encryption with PBKDF2 key derivation (Web Crypto API)
 *
 * .svault FILE FORMAT (v1)
 *  bytes 0-3   magic "SVLT"
 *  byte  4     format version (1)
 *  bytes 5-20  salt  (16 random bytes, PBKDF2)
 *  bytes 21-32 IV    (12 random bytes, AES-GCM)
 *  bytes 33-.. ciphertext + 16-byte GCM auth tag of the payload:
 *              payload = metaLength (uint32 BE) | metadata JSON (name,type,size,created) | file bytes
 *  The 5-byte header is authenticated as GCM "additional data", so editing it is detected.
 */
const SVCrypto = {
  HEADER: Uint8Array.of(0x53, 0x56, 0x4c, 0x54, 1),
  ITERATIONS: 310000,

  // Password -> 256-bit AES key using PBKDF2 (HMAC-SHA-256). Key is non-extractable.
  async deriveKey(password, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: this.ITERATIONS, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },

  // Returns salt(16) | iv(12) | ciphertext+tag. Fresh random salt and IV every call.
  async encrypt(bytes, password, aad) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const params = { name: 'AES-GCM', iv }; if (aad) params.additionalData = aad;
    const ct = new Uint8Array(await crypto.subtle.encrypt(params, await this.deriveKey(password, salt), bytes));
    return Utils.concat(salt, iv, ct);
  },

  // Inverse of encrypt(). GCM throws if the password is wrong OR the data was modified.
  async decrypt(blob, password, aad) {
    if (blob.length < 16 + 12 + 16) throw new Error('Data is too short or corrupted.');
    const salt = blob.slice(0, 16), iv = blob.slice(16, 28), ct = blob.slice(28);
    const params = { name: 'AES-GCM', iv }; if (aad) params.additionalData = aad;
    try { return new Uint8Array(await crypto.subtle.decrypt(params, await this.deriveKey(password, salt), ct)); }
    catch { throw new Error('Incorrect password, or the data has been corrupted/tampered with.'); }
  },

  async encryptFile(file, password) {
    const meta = new TextEncoder().encode(JSON.stringify({ name: file.name, type: file.type, size: file.size, created: new Date().toISOString() }));
    const data = new Uint8Array(await file.arrayBuffer());
    const payload = new Uint8Array(4 + meta.length + data.length);
    new DataView(payload.buffer).setUint32(0, meta.length);
    payload.set(meta, 4); payload.set(data, 4 + meta.length);
    return Utils.concat(this.HEADER, await this.encrypt(payload, password, this.HEADER));
  },

  async decryptFile(file, password) {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (buf.length < 61 || this.HEADER.slice(0, 4).some((b, i) => buf[i] !== b)) throw new Error('Not a valid SecureVault (.svault) file.');
    if (buf[4] !== 1) throw new Error('Unsupported SecureVault file version.');
    const payload = await this.decrypt(buf.slice(5), password, buf.slice(0, 5));
    const metaLen = new DataView(payload.buffer).getUint32(0);
    if (metaLen > payload.length - 4) throw new Error('File is corrupted.');
    const meta = JSON.parse(new TextDecoder().decode(payload.slice(4, 4 + metaLen)));
    return { meta, data: payload.slice(4 + metaLen) };
  }
};

document.addEventListener('DOMContentLoaded', () => {
  let encFile = null, decFile = null;

  Utils.dropzone($('#encDrop'), f => {
    if (f.size > Utils.MAX_FILE) return Utils.toast('File too large (max 50 MB).', 'warning');
    encFile = f; $('#encInfo').innerHTML = Utils.fileInfo(f); $('#encResult').innerHTML = '';
  });
  Utils.dropzone($('#decDrop'), f => {
    if (!f.name.toLowerCase().endsWith('.svault')) return Utils.toast('Please choose a .svault file.', 'warning');
    if (f.size > Utils.MAX_FILE + 1024) return Utils.toast('File too large.', 'warning');
    decFile = f; $('#decInfo').innerHTML = Utils.fileInfo(f); $('#decResult').innerHTML = '';
  });

  $('#encBtn').onclick = async e => {
    const pw = $('#encPw').value;
    if (!encFile) return Utils.toast('Choose a file first.', 'warning');
    if (pw.length < 8) return Utils.toast('Use a password of at least 8 characters.', 'warning');
    await Utils.busy(e.currentTarget, async () => {
      try {
        const out = await SVCrypto.encryptFile(encFile, pw);
        Utils.result('#encResult', encFile.name + '.svault', out);
        History.add('encrypt', encFile.name, 'Success'); Utils.toast('File encrypted successfully.');
      } catch (err) { History.add('encrypt', encFile.name, 'Failed'); Utils.toast(err.message, 'danger'); }
    });
  };

  $('#decBtn').onclick = async e => {
    const pw = $('#decPw').value;
    if (!decFile) return Utils.toast('Choose a .svault file first.', 'warning');
    if (!pw) return Utils.toast('Enter the password.', 'warning');
    await Utils.busy(e.currentTarget, async () => {
      try {
        const { meta, data } = await SVCrypto.decryptFile(decFile, pw);
        Utils.result('#decResult', meta.name, data, meta.type || undefined);
        History.add('decrypt', meta.name, 'Success'); Utils.toast('File decrypted successfully.');
      } catch (err) { History.add('decrypt', decFile.name, 'Failed'); Utils.toast(err.message, 'danger'); }
    });
  };

  $('#encClear').onclick = () => { encFile = null; $('#encPw').value = ''; $('#encInfo').innerHTML = $('#encResult').innerHTML = ''; $('#encBar').style.width = 0; $('#encBar').textContent = ''; };
  $('#decClear').onclick = () => { decFile = null; $('#decPw').value = ''; $('#decInfo').innerHTML = $('#decResult').innerHTML = ''; };
});

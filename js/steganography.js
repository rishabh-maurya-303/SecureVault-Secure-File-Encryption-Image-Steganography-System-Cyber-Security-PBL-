/* steganography.js - LSB image steganography on the HTML5 Canvas
 *
 * EMBEDDED PAYLOAD LAYOUT (bits are written MSB-first into the least significant bit
 * of the R, G, B channels of each pixel; alpha is never touched):
 *   bytes 0-3  magic "SVST"   -> lets the decoder recognise SecureVault images
 *   byte  4    flag           -> 0 = plain UTF-8 text, 1 = AES-GCM encrypted (salt|iv|ciphertext)
 *   bytes 5-8  length (uint32 BE) of the data that follows
 *   bytes 9..  message data
 * Capacity = floor(width * height * 3 / 8) - 9 bytes.
 * NOTE: LSB hiding is NOT encryption and is detectable by steganalysis.
 */
const Stego = {
  MAGIC: [0x53, 0x56, 0x53, 0x54], HDR: 9,

  load(file) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        const x = c.getContext('2d', { willReadFrequently: true });
        // Paint opaque black first so every pixel has alpha 255 (avoids lossy premultiplied-alpha rounding)
        x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0);
        URL.revokeObjectURL(url); res({ c, x });
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read this image.')); };
      img.src = url;
    });
  },
  capacity(w, h) { return Math.max(0, Math.floor(w * h * 3 / 8) - this.HDR); },
  idx(bit) { return Math.floor(bit / 3) * 4 + (bit % 3); }, // RGBA index of the Nth usable bit

  write(px, bytes) {
    let bit = 0;
    for (const b of bytes) for (let i = 7; i >= 0; i--, bit++) { const k = this.idx(bit); px[k] = (px[k] & 0xFE) | ((b >> i) & 1); }
  },
  read(px, startByte, count) {
    const out = new Uint8Array(count);
    for (let n = 0; n < count; n++) {
      let v = 0; for (let i = 0; i < 8; i++) v = (v << 1) | (px[this.idx((startByte + n) * 8 + i)] & 1);
      out[n] = v;
    }
    return out;
  },

  // Bytes needed for a message (UTF-8, plus 28 salt/iv + 16 tag if encrypted)
  neededBytes(text, protectedMsg) { return new TextEncoder().encode(text).length + (protectedMsg ? 44 : 0); },

  async hide(file, text, password) {
    const { c, x } = await this.load(file);
    let data = new TextEncoder().encode(text), flag = 0;
    if (password) { data = await SVCrypto.encrypt(data, password); flag = 1; } // encrypt BEFORE embedding
    if (data.length > this.capacity(c.width, c.height)) throw new Error('Message is too large for this image.');
    const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, data.length);
    const img = x.getImageData(0, 0, c.width, c.height);
    this.write(img.data, Utils.concat(Uint8Array.from(this.MAGIC), Uint8Array.of(flag), len, data));
    x.putImageData(img, 0, 0);
    return new Promise(r => c.toBlob(r, 'image/png')); // PNG is lossless, so bits survive
  },

  async extract(file, password) {
    const { c, x } = await this.load(file), cap = this.capacity(c.width, c.height);
    if (cap < 0 || c.width * c.height * 3 < this.HDR * 8) throw new Error('No hidden message detected (image too small).');
    const px = x.getImageData(0, 0, c.width, c.height).data, head = this.read(px, 0, this.HDR);
    if (this.MAGIC.some((b, i) => head[i] !== b)) throw new Error('No hidden SecureVault message detected in this image.');
    const len = new DataView(head.buffer).getUint32(5);
    if (len > cap) throw new Error('Hidden data is corrupted (invalid length).');
    let data = this.read(px, this.HDR, len);
    if (head[4] === 1) {
      if (!password) throw new Error('This message is password-protected. Enter the password.');
      data = await SVCrypto.decrypt(data, password);
    }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(data); }
    catch { throw new Error('Extracted data is not valid text.'); }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  let hideFile = null, hideCap = 0, outBlob = null, extFile = null;
  const okImage = f => {
    if (!['image/png', 'image/bmp'].includes(f.type)) { Utils.toast('Use a lossless PNG (or BMP) image.', 'warning'); return false; }
    if (f.size > Utils.MAX_IMG) { Utils.toast('Image too large (max 10 MB).', 'warning'); return false; }
    return true;
  };
  const updateCap = () => {
    if (!hideFile) return;
    const need = Stego.neededBytes($('#msg').value, $('#protect').checked);
    const el = $('#capInfo'); el.className = 'badge ' + (need > hideCap ? 'text-bg-danger' : 'text-bg-success');
    el.textContent = `Message ≈ ${Utils.formatBytes(need)} / capacity ${Utils.formatBytes(hideCap)}`;
  };

  Utils.dropzone($('#hideDrop'), async f => {
    if (!okImage(f)) return;
    try {
      const { c } = await Stego.load(f); hideFile = f; hideCap = Stego.capacity(c.width, c.height);
      $('#hideBefore').src = URL.createObjectURL(f); $('#hidePreview').classList.remove('d-none');
      $('#hideAfterBox').classList.add('d-none'); $('#hideResult').innerHTML = ''; updateCap();
      $('#hideDims').textContent = `${c.width} × ${c.height}px`;
    } catch (e) { Utils.toast(e.message, 'danger'); }
  });
  $('#msg').addEventListener('input', updateCap);
  $('#protect').addEventListener('change', () => { $('#hidePwBox').classList.toggle('d-none', !$('#protect').checked); updateCap(); });

  $('#hideBtn').onclick = async e => {
    const text = $('#msg').value, pw = $('#hidePw').value, prot = $('#protect').checked;
    if (!hideFile) return Utils.toast('Upload a PNG image first.', 'warning');
    if (!text) return Utils.toast('Enter a secret message.', 'warning');
    if (prot && pw.length < 8) return Utils.toast('Use a password of at least 8 characters.', 'warning');
    await Utils.busy(e.currentTarget, async () => {
      try {
        outBlob = await Stego.hide(hideFile, text, prot ? pw : null);
        $('#hideAfter').src = URL.createObjectURL(outBlob); $('#hideAfterBox').classList.remove('d-none');
        History.add('hide', hideFile.name, 'Success'); Utils.toast('Message hidden inside the image.');
      } catch (err) { History.add('hide', hideFile.name, 'Failed'); Utils.toast(err.message, 'danger'); }
    });
  };
  $('#hideDownload').onclick = () => outBlob && Utils.download(outBlob, hideFile.name.replace(/\.\w+$/, '') + '_secured.png', 'image/png');
  $('#hideClear').onclick = () => {
    hideFile = outBlob = null; $('#msg').value = $('#hidePw').value = ''; $('#protect').checked = false;
    $('#hidePwBox').classList.add('d-none'); $('#hidePreview').classList.add('d-none'); $('#hideAfterBox').classList.add('d-none'); $('#capInfo').textContent = '';
  };

  Utils.dropzone($('#extDrop'), f => {
    if (!okImage(f)) return;
    extFile = f; $('#extPreview').src = URL.createObjectURL(f); $('#extPreviewBox').classList.remove('d-none'); $('#extOut').classList.add('d-none');
  });
  $('#extBtn').onclick = async e => {
    if (!extFile) return Utils.toast('Upload an image first.', 'warning');
    await Utils.busy(e.currentTarget, async () => {
      try {
        const text = await Stego.extract(extFile, $('#extPw').value);
        $('#extText').value = text; $('#extOut').classList.remove('d-none');
        History.add('extract', extFile.name, 'Success'); Utils.toast('Message extracted.');
      } catch (err) { History.add('extract', extFile.name, 'Failed'); $('#extOut').classList.add('d-none'); Utils.toast(err.message, 'danger'); }
    });
  };
  $('#extCopy').onclick = () => navigator.clipboard.writeText($('#extText').value).then(() => Utils.toast('Copied.', 'info'));
  $('#extClear').onclick = () => { extFile = null; $('#extPw').value = $('#extText').value = ''; $('#extPreviewBox').classList.add('d-none'); $('#extOut').classList.add('d-none'); };
});

/* utils.js - shared helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const Utils = {
  MAX_FILE: 50 * 1024 * 1024, // 50 MB limit for encryption
  MAX_IMG: 10 * 1024 * 1024,  // 10 MB limit for images

  formatBytes(n) {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB'], i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), 3);
    return (n / 1024 ** i).toFixed(i ? 1 : 0) + ' ' + u[i];
  },
  concat(...arrs) {
    const out = new Uint8Array(arrs.reduce((s, a) => s + a.length, 0));
    let o = 0; arrs.forEach(a => { out.set(a, o); o += a.length; });
    return out;
  },
  esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; },

  toast(msg, type = 'success') {
    const icons = { success: 'check-circle', danger: 'x-octagon', warning: 'exclamation-triangle', info: 'info-circle' };
    const el = document.createElement('div');
    el.className = `toast align-items-center text-bg-${type} border-0`;
    el.innerHTML = `<div class="d-flex"><div class="toast-body"><i class="bi bi-${icons[type]} me-2"></i><span></span></div><button class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>`;
    $('span', el).textContent = msg;
    $('#toastBox').append(el);
    new bootstrap.Toast(el, { delay: 4500 }).show();
    el.addEventListener('hidden.bs.toast', () => el.remove());
  },

  // Promise-based confirmation modal
  confirm(title, body) {
    return new Promise(res => {
      $('#confirmTitle').textContent = title; $('#confirmBody').textContent = body;
      const modalEl = $('#confirmModal'), m = bootstrap.Modal.getOrCreateInstance(modalEl);
      let ok = false; const yes = $('#confirmYes');
      const h = () => { ok = true; m.hide(); };
      yes.addEventListener('click', h, { once: true });
      modalEl.addEventListener('hidden.bs.modal', () => { yes.removeEventListener('click', h); res(ok); }, { once: true });
      m.show();
    });
  },

  download(bytes, name, type = 'application/octet-stream') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type }));
    a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },

  // Disable a button + show spinner while an async task runs
  async busy(btn, fn) {
    const html = btn.innerHTML; btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Working...';
    await new Promise(r => setTimeout(r, 30)); // let the spinner paint
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = html; }
  },

  // Drag-and-drop + click-to-browse zone. cb(file) is called with the chosen file.
  dropzone(zone, cb) {
    const input = $('input[type=file]', zone);
    zone.addEventListener('click', e => { if (e.target !== input) input.click(); });
    input.addEventListener('change', () => { if (input.files[0]) cb(input.files[0]); input.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('drag'); }));
    zone.addEventListener('drop', e => { if (e.dataTransfer.files[0]) cb(e.dataTransfer.files[0]); });
  },

  fileInfo(f) {
    return `<div class="file-info"><i class="bi bi-file-earmark-lock2 fs-3 me-3"></i><div><div class="fw-semibold">${Utils.esc(f.name)}</div><small class="text-body-secondary">${Utils.formatBytes(f.size)} &middot; ${Utils.esc(f.type || 'unknown type')}</small></div></div>`;
  },

  // Result box with a download button
  result(sel, name, bytes, type) {
    const box = $(sel);
    box.innerHTML = `<div class="alert alert-success d-flex align-items-center justify-content-between flex-wrap gap-2 mb-0"><span><i class="bi bi-check-circle me-2"></i><b>${Utils.esc(name)}</b> (${Utils.formatBytes(bytes.length)}) is ready.</span><button class="btn btn-success btn-sm"><i class="bi bi-download me-1"></i>Download</button></div>`;
    $('button', box).onclick = () => Utils.download(bytes, name, type);
  },

  strengthOf(pw) {
    let s = 0;
    if (pw.length >= 8) s++; if (pw.length >= 12) s++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
    if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
    return pw ? Math.max(1, s) : 0;
  },

  // Wire show/hide toggles and strength meters
  initPasswordFields() {
    $$('.pw-toggle').forEach(b => b.addEventListener('click', () => {
      const i = b.parentElement.querySelector('input'); const show = i.type === 'password';
      i.type = show ? 'text' : 'password'; b.innerHTML = `<i class="bi bi-eye${show ? '-slash' : ''}"></i>`;
    }));
    $$('input[data-strength]').forEach(i => i.addEventListener('input', () => {
      const s = Utils.strengthOf(i.value), bar = $('#' + i.dataset.strength);
      const cols = ['secondary', 'danger', 'warning', 'info', 'success'], labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
      bar.style.width = s * 25 + '%'; bar.className = 'progress-bar bg-' + cols[s]; bar.textContent = labels[s];
    }));
  }
};

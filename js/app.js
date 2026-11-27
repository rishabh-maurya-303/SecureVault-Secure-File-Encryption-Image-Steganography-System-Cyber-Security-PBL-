/* app.js - navigation, theme, dashboard, history table, initialisation */
const App = {
  LABELS: { encrypt: ['File encrypted', 'file-earmark-lock2'], decrypt: ['File decrypted', 'unlock'], hide: ['Message hidden', 'image'], extract: ['Message extracted', 'search'] },

  show(view) {
    $$('.view').forEach(v => v.classList.toggle('d-none', v.id !== 'view-' + view));
    $$('.nav-link[data-view]').forEach(l => l.classList.toggle('active', l.dataset.view === view));
    const oc = bootstrap.Offcanvas.getInstance($('#sidebar')); if (oc) oc.hide();
    window.scrollTo(0, 0); location.hash = view;
  },

  time(iso) { return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); },

  row(e) {
    const [label, icon] = this.LABELS[e.type];
    return `<tr><td><i class="bi bi-${icon} me-2"></i>${label}</td><td class="text-break">${Utils.esc(e.name)}</td><td><span class="badge text-bg-${e.status === 'Success' ? 'success' : 'danger'}">${e.status}</span></td><td class="text-nowrap">${this.time(e.time)}</td></tr>`;
  },

  // Recalculate everything from real history data
  refresh() {
    const all = History.all();
    $('#statEnc').textContent = History.count('encrypt');
    $('#statDec').textContent = History.count('decrypt');
    $('#statStego').textContent = History.count('hide', 'extract');
    $('#statTotal').textContent = all.length;
    const empty = (m) => `<div class="empty"><i class="bi bi-inbox"></i><p class="mb-0">${m}</p></div>`;
    $('#recent').innerHTML = all.length ? all.slice(0, 5).map(e => {
      const [label, icon] = this.LABELS[e.type];
      return `<li class="list-group-item bg-transparent d-flex justify-content-between"><span><i class="bi bi-${icon} me-2"></i>${label}: <span class="text-body-secondary">${Utils.esc(e.name)}</span></span><span class="badge text-bg-${e.status === 'Success' ? 'success' : 'danger'}">${e.status}</span></li>`;
    }).join('') : empty('No activity yet. Try encrypting a file!');
    $('#historyBody').innerHTML = all.map(e => this.row(e)).join('');
    $('#historyEmpty').classList.toggle('d-none', all.length > 0);
    $('#historyTable').classList.toggle('d-none', all.length === 0);
  },

  setTheme(t) {
    document.documentElement.setAttribute('data-bs-theme', t); localStorage.setItem('sv_theme', t);
    $('#themeBtn').innerHTML = `<i class="bi bi-${t === 'dark' ? 'sun' : 'moon-stars'}"></i>`;
  },

  init() {
    this.setTheme(localStorage.getItem('sv_theme') || 'dark');
    $('#themeBtn').onclick = () => this.setTheme(document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark');
    document.addEventListener('click', e => { const t = e.target.closest('[data-view]'); if (t) { e.preventDefault(); this.show(t.dataset.view); } });
    $('#clearHistory').onclick = async () => {
      if (!History.all().length) return Utils.toast('History is already empty.', 'info');
      if (await Utils.confirm('Clear history?', 'All activity records will be removed. Your files are not affected.')) { History.clear(); Utils.toast('History cleared.', 'info'); }
    };
    // About page: editable student info saved locally
    $$('[data-key]').forEach(i => { i.value = localStorage.getItem('sv_' + i.dataset.key) || ''; i.addEventListener('input', () => localStorage.setItem('sv_' + i.dataset.key, i.value)); });
    Utils.initPasswordFields();
    const start = location.hash.slice(1); this.show($('#view-' + start) ? start : 'dashboard');
    this.refresh();
  }
};
document.addEventListener('DOMContentLoaded', () => App.init());

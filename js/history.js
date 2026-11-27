/* history.js - activity log in LocalStorage (metadata only: never passwords, messages or keys) */
const History = {
  KEY: 'securevault_history',
  all() { try { return JSON.parse(localStorage.getItem(this.KEY)) || []; } catch { return []; } },
  add(type, name, status) { // type: encrypt | decrypt | hide | extract
    const list = this.all();
    list.unshift({ type, name, status, time: new Date().toISOString() });
    localStorage.setItem(this.KEY, JSON.stringify(list.slice(0, 200)));
    if (window.App) App.refresh();
  },
  clear() { localStorage.removeItem(this.KEY); if (window.App) App.refresh(); },
  count(...types) { return this.all().filter(e => types.includes(e.type) && e.status === 'Success').length; }
};

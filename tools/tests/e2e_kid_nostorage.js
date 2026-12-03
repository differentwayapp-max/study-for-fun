// A kid's phone with no storage at all (private mode / a blocked site) and no module script: everything in memory, the backup
// connection, connected from "אני ילד/ה" – and again each time it is opened (the owner's decision). The body: _kid_phone.js
require('./_kid_phone.js')({ fam: 'FAMNOST1', via: /^rest/, noStorage: true,
  init: () => { delete window.WebAssembly; for (const n of ['localStorage', 'sessionStorage']) Object.defineProperty(window, n, { get() { throw new DOMException('denied', 'SecurityError'); }, configurable: true }); },   // on window itself: Chrome's storage is not on Window.prototype, so a getter there blocks nothing
  html: t => t.replace('<script type="module">', '<script type="text/x-blocked">') }).catch(e => { console.error('FAIL', e); process.exit(1); });

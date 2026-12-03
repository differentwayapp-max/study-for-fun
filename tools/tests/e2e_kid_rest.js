// A kid's phone where the module script cannot run (like iPhone Lockdown Mode): the backup connection (kid-rest.js). The body: _kid_phone.js
require('./_kid_phone.js')({ fam: 'FAMREST1', via: /^rest/, init: () => { delete window.WebAssembly; }, html: t => t.replace('<script type="module">', '<script type="text/x-blocked">') }).catch(e => { console.error('FAIL', e); process.exit(1); });

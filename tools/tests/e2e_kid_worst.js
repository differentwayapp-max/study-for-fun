// The worst phone: no module script and the backup connection's file did not load either – it says so and shows no one's data. The body: _kid_phone.js
require('./_kid_phone.js')({ fam: 'FAMWORST', dead: true, init: () => { delete window.WebAssembly; },
  html: t => t.replace('<script type="module">', '<script type="text/x-blocked">').replace(/<script src="\/kid-rest\.js[^"]*"><\/script>/, '') }).catch(e => { console.error('FAIL', e); process.exit(1); });

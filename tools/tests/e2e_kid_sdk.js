// A kid's phone through the app's main connection (the Firebase library). The body: _kid_phone.js
require('./_kid_phone.js')({ fam: 'FAMSDK1', via: /^(sdk|undefined|)$/ }).catch(e => { console.error('FAIL', e); process.exit(1); });

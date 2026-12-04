// The iPhone app (apple/): iOS closes the app at once when it touches the camera / the photo library / the microphone / speech
// recognition / the location without a usage sentence in Info.plist (4.12: a new set → 📷 → the app closed, TestFlight).
// From what index.html uses: a file field that takes pictures (accept image / capture) → NSCameraUsageDescription +
// NSPhotoLibraryUsageDescription; getUserMedia → the camera (+ the microphone with audio); SpeechRecognition → both speech keys;
// geolocation → the location key. Every sentence also in Hebrew (he.lproj/InfoPlist.strings), and the Xcode project builds it
// (the file is in the Resources phase, he in knownRegions / CFBundleLocalizations). No browser needed: node tools/tests/local_ios_plist.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', '..'), APP = path.join(R, 'apple/ios/App/App');
const errs = [], ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
const plist = fs.readFileSync(path.join(APP, 'Info.plist'), 'utf8');
const key = k => { const m = new RegExp(`<key>${k}</key>\\s*<string>([^<]*)</string>`).exec(plist); return m ? m[1].trim() : ''; };
const html = fs.readFileSync(path.join(R, 'public/index.html'), 'utf8');
const need = new Set();
const files = [...html.matchAll(/<input\b[^>]*type="file"[^>]*>/g)].map(m => m[0]);
const pics = files.filter(t => /capture|accept="[^"]*image/.test(t));
if (pics.length) { need.add('NSCameraUsageDescription'); need.add('NSPhotoLibraryUsageDescription'); }
if (/getUserMedia/.test(html)) need.add('NSCameraUsageDescription');
if (/getUserMedia\(\s*\{[^}]*audio\s*:\s*(true|\{)/.test(html)) need.add('NSMicrophoneUsageDescription');
if (/SpeechRecognition/.test(html)) { need.add('NSSpeechRecognitionUsageDescription'); need.add('NSMicrophoneUsageDescription'); }
if (/navigator\.geolocation/.test(html)) need.add('NSLocationWhenInUseUsageDescription');
console.log(`index.html: ${files.length} file field(s), ${pics.length} take pictures → ${[...need].join(', ') || 'no key'}`);
ok(need.has('NSCameraUsageDescription') && need.has('NSPhotoLibraryUsageDescription'), 'the camera / the photos are used (a new set\'s photo)');
const strings = l => { try { return fs.readFileSync(path.join(APP, `${l}.lproj/InfoPlist.strings`), 'utf8'); } catch (e) { return ''; } };
const sk = (s, k) => { const m = new RegExp(`"${k}"\\s*=\\s*"((?:[^"\\\\]|\\\\.)*)"\\s*;`).exec(s); return m ? m[1].trim() : ''; };
const he = strings('he'), en = strings('en');
for (const k of need) {
  ok(key(k).length >= 20, `Info.plist: ${k} = "${key(k)}"`);
  ok(sk(he, k).length >= 10 && /[א-ת]/.test(sk(he, k)), `he.lproj: ${k} = "${sk(he, k)}"`);
  ok(sk(en, k) === key(k), `en.lproj: ${k} = the English of Info.plist`);
}
ok(/scan|code/i.test(key('NSCameraUsageDescription')) && /photo/i.test(key('NSCameraUsageDescription')), 'the camera sentence covers both uses (a page\'s photo + the barcode of a kid\'s phone)');
// every .strings line is "key" = "value"; (a broken file makes iOS fall back to the English silently)
for (const [l, s] of [['he', he], ['en', en]]) ok(s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').every(x => !x.trim() || /^"[A-Za-z]+"\s*=\s*"(?:[^"\\]|\\.)*";$/.test(x.trim())), `${l}.lproj/InfoPlist.strings: valid lines`);
// the Xcode project builds the Hebrew in
const pbx = fs.readFileSync(path.join(R, 'apple/ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
const vg = /(\w{24}) \/\* InfoPlist\.strings \*\/ = \{\s*isa = PBXVariantGroup;[\s\S]*?\};/.exec(pbx);
ok(!!vg && /path = he\.lproj\/InfoPlist\.strings/.test(pbx) && /path = en\.lproj\/InfoPlist\.strings/.test(pbx), 'project: InfoPlist.strings (en + he) is a variant group');
ok(!!vg && new RegExp(`\\w{24} /\\* InfoPlist\\.strings in Resources \\*/ = \\{isa = PBXBuildFile; fileRef = ${vg[1]}`).test(pbx)
  && /PBXResourcesBuildPhase;[\s\S]*?InfoPlist\.strings in Resources[\s\S]*?\);/.test(pbx), 'project: it is in the Resources phase');
ok(/knownRegions = \([^)]*\bhe,/.test(pbx), 'project: he in knownRegions');
ok(/<key>CFBundleLocalizations<\/key>\s*<array>[\s\S]*?<string>he<\/string>[\s\S]*?<\/array>/.test(plist), 'Info.plist: he in CFBundleLocalizations');
for (const k of new Set([...plist.matchAll(/<key>(\w+)<\/key>/g)].map(m => m[1]))) if (plist.split(`<key>${k}</key>`).length > 2) ok(false, `Info.plist: ${k} twice (a merge – keep one, the two-use camera sentence)`);
ok(pbx.split('{').length === pbx.split('}').length && pbx.split('(').length === pbx.split(')').length, 'project: braces balanced');
console.log(JSON.stringify({ errs })); process.exit(errs.length ? 1 : 0);

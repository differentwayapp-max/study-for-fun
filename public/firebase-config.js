// Study for fun – Firebase settings.
// Copy these values from: Firebase console → Project settings → General → Your apps → Web app.
// They are not secret (the browser needs them); access is protected by firestore.rules.
// Two environments, one code (docs/staging.md): the site's address decides which Firebase project the page talks to.
//   production – the PROD block below (study.d-way.app, *.web.app) – and every local address (tests, emulators).
//   staging    – a separate project with its own data: everything is tried there first, then released (tools/deploy.sh).
(function () {
  var PROD = {
    apiKey: "AIzaSyDDHe8rCMpZDNcACG5_AJD3lw_Q5j0Nj0I",
    authDomain: "study-for-fun-7b03c.firebaseapp.com",
    projectId: "study-for-fun-7b03c",
    storageBucket: "study-for-fun-7b03c.firebasestorage.app",
    messagingSenderId: "16935647883",
    appId: "1:16935647883:web:63eabfaeddaeb3877ff28e"
  };
  // The staging project (Firebase console of the staging project → Project settings → Your apps → Web app).
  // Its projectId must be the one in .firebaserc ("staging") – tools/staging.sh checks it.
  var STAGING = {
    apiKey: "AIzaSyCXHWGS9jlm8s_UoU6ltZOd0jr0MMN-hw0",
    authDomain: "study-for-fun-staging.firebaseapp.com",
    projectId: "study-for-fun-staging",
    storageBucket: "study-for-fun-staging.firebasestorage.app",
    messagingSenderId: "147483577641",
    appId: "1:147483577641:web:3190495801b082dbc6bb38"
  };
  var STAGING_HOSTS = [STAGING.projectId + '.web.app', STAGING.projectId + '.firebaseapp.com'];   // + a custom domain, if one is added
  // The packed app (app/, tools/build_app.sh) runs at https://localhost – an address that says nothing: the build writes
  // window.SFF_ENV_FORCE before this file. The test app is built with 'staging' and never talks to production.
  var h = location.hostname, stg = STAGING_HOSTS.indexOf(h) >= 0 || window.SFF_ENV_FORCE === 'staging';
  window.SFF_ENV = stg ? 'staging' : 'prod';
  window.SFF_FIREBASE_CONFIG = stg ? STAGING : PROD;
  // Web Push (notifications on the site – functions/push.js): the project's public VAPID key (not secret). Firebase console →
  // Project settings → Cloud Messaging → Web Push certificates → Generate key pair. Empty → the site offers no notifications.
  window.SFF_VAPID = stg ? '' : '';
  // App Check (only a real copy of the app may call the server – functions/index.js APP_CHECK): the reCAPTCHA Enterprise SITE key
  // of the project's web app (Firebase console → App Check → Apps → the web app → reCAPTCHA Enterprise; not secret).
  // Empty → the app sends no App Check token (as before). The packed Android app needs Play Integrity instead – not here.
  window.SFF_APPCHECK_KEY = stg ? '' : '';
  // Sign-in with an email link (a parent with no Google account): true once the project has Authentication → Sign-in method →
  // Email/Password → "Email link (passwordless sign-in)" on – each project apart, so staging can open first.
  window.SFF_EMAIL_LINK = stg ? false : false;
  if (stg) {
    // never confuse the two: a ribbon on every screen (takes no taps), "בדיקות" in the tab's title, not for search engines
    var m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex, nofollow'; document.head.appendChild(m);
    document.addEventListener('DOMContentLoaded', function () {
      document.title = '🧪 ' + document.title;
      var r = document.createElement('div'); r.id = 'sffEnvRibbon'; r.textContent = 'סביבת בדיקות · STAGING';
      r.style.cssText = 'position:fixed;z-index:2147483647;top:calc(env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);' +
        'background:#ff6a00;color:#fff;font:700 10px/1.6 system-ui,sans-serif;padding:0 8px;border-radius:0 0 6px 6px;pointer-events:none;opacity:.9';
      document.body.appendChild(r);
    });
  }
})();

// Region of the Cloud Function that talks to Claude (functions/index.js).
window.SFF_FUNCTIONS_REGION = "europe-west1";

// Firebase JS SDK version loaded from gstatic.
window.SFF_FIREBASE_SDK = "10.14.1";

// Building practice sets with AI (Claude). Turn on once Blaze + the ANTHROPIC_API_KEY secret + the `ask` function are deployed.
window.SFF_AI_ENABLED = true;    // building practice sets with AI is open (3 new sets a month per family – limits are enforced on the server)
// Building with AI before it opens to everyone: these accounts (SHA-256 of the email, so no address is published) can already build.
window.SFF_AI_TESTERS = ['ebf9003385d411ad744e12c85496c220e990903620afdc6ca2cf203c6bca7bef', '6106bfb901583efd98d73db3e8ffa3939b022e26a8cbdcd4474dc97c89dc8d51'];

/* A stand-in for Capacitor when the EXISTING tests run on the packed copy (SFF_PACKED_TEST=1 python3 tools/serve.py):
   the app believes it is the Android app (isNativePlatform, platform 'android'), and each plugin does in the browser the
   least that lets a test go on. Every call is written to window.__cap. local_app_bundle.js has its own, stricter one. */
(function(){
  if(window.Capacitor) return;                      /* a test with its own Capacitor (local_haptics) keeps it */
  var log=window.__cap=[], L={}, note=function(p,m,a){ log.push([p,m,a]); };
  var ok=function(v){ return Promise.resolve(v); };
  var plug=function(name,methods){ var o={ addListener:function(ev,fn){ (L[name+':'+ev]=L[name+':'+ev]||[]).push(fn); return ok({remove:function(){}}); }, removeAllListeners:function(){ return ok(); } };
    Object.keys(methods).forEach(function(k){ o[k]=function(a){ note(name,k,a); return methods[k](a); }; }); return o; };
  var Plugins={
    CapacitorHttp: plug('CapacitorHttp',{ get:function(o){ return fetch(o.url,{cache:'no-store'}).then(function(r){ return r.text().then(function(t){ return {status:r.status,data:t,headers:{}}; }); }); } }),
    App: plug('App',{ getLaunchUrl:function(){ return ok({}); }, minimizeApp:function(){ return ok(); }, exitApp:function(){ return ok(); }, getInfo:function(){ return ok({id:'app.dway.studyforfun.dev',version:'test'}); }, getState:function(){ return ok({isActive:true}); } }),
    FirebaseAuthentication: plug('FirebaseAuthentication',{ signInWithGoogle:function(){ return Promise.reject(new Error('no phone sheet in a test')); }, signOut:function(){ return ok(); } }),
    LocalNotifications: plug('LocalNotifications',{ checkPermissions:function(){ return ok({display:'prompt'}); }, requestPermissions:function(){ return ok({display:'denied'}); }, schedule:function(){ return ok({notifications:[]}); }, cancel:function(){ return ok(); }, getPending:function(){ return ok({notifications:[]}); } }),
    Share: plug('Share',{ share:function(){ return ok({}); }, canShare:function(){ return ok({value:true}); } }),
    TextToSpeech: plug('TextToSpeech',{ speak:function(){ return ok(); }, stop:function(){ return ok(); }, getSupportedLanguages:function(){ return ok({languages:['en-US','he-IL']}); } })
  };
  window.Capacitor={ isNativePlatform:function(){ return true; }, getPlatform:function(){ return 'android'; }, isPluginAvailable:function(n){ return !!Plugins[n]; }, Plugins:Plugins,
    __fire:function(name,ev,data){ (L[name+':'+ev]||[]).forEach(function(fn){ fn(data); }); } };
})();

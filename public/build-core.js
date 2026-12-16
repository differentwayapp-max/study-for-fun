// Study for fun – building and checking practice-set questions with the AI, shared by the app and the server.
// The app loads it as a plain script (its names are globals there: the practice screen adds questions, fixes pictures and
// checks new questions with these same functions); the server (functions/index.js) requires it and runs a whole new
// practice set with buildSet – so a parent can close the phone while a set is built.
// Nothing here may touch the page (no DOM, no storage): the AI step is always passed in (askFn).
// The server's copy is functions/build-core.js, written from this file before every functions deploy (firebase.json).

const GRADES = ["א'","ב'","ג'","ד'","ה'","ו'","ז'","ח'","ט'","י'","י\"א","י\"ב"];
// the app is for grades 1–8 (א'–ח', the owner's decision 1.12): GRADES keeps all 12 names (old data with a higher grade still shows a
// name), but every choice and check goes through gradeIx – an integer 0..MAX_GRADE
const MAX_GRADE = 7;
const gradeIx = g => { const n = parseInt(g, 10); return Number.isFinite(n) ? Math.max(0, Math.min(MAX_GRADE, n)) : 0; };

// the student and the test – the server builds every prompt from this (functions/prompts.js)
function aiCtx(gi, subject, topics, extra={}){ gi=gradeIx(gi); return {gi, grade:GRADES[gi], subject:String(subject||'').replace(/^🎯\s*/,''), topics:(topics||[]).slice(0,30), ...extra}; }
// the scope of the parent's material (the scan step): per topic what the pages hold – kinds of exercises, numbers and ranges,
// what is NOT there, examples of the structure. A set built with material keeps it (set.scope, never the files), so more
// questions, a new chapter and focused practice stay inside it too (the owner's decision 6.12: only what is in the material)
const cleanScope=v=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object').slice(0,10).map(x=>({topic:String(x.topic||'').trim().slice(0,120), what:String(x.what||'').trim().slice(0,300),
  not_in:String(x.not_in||'').trim().slice(0,200), examples:(Array.isArray(x.examples)?x.examples:[]).map(e=>String(e||'').trim().slice(0,80)).filter(Boolean).slice(0,4)})).filter(x=>x.topic&&x.what):[];
// "אחר" (11.12, the owner's decision): a free subject the parent names (ספרדית, פיזיקה…) – the set stays under "אחר" everywhere,
// its name (set.other, ≤ 30) is what the AI is told the subject is
const otherName=o=>String(o||'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,30);
const aiSubj=(s,o)=>{ s=String(s||'').replace(/^🎯\s*/,''); return s==='אחר'&&otherName(o)?otherName(o):s; };
const setAiCtx=set=>aiCtx(set.grade, aiSubj(set.subject, set.other), set.topics, cleanScope(set.scope).length?{scope:cleanScope(set.scope)}:{});
const qSend=(q,i,extra={})=>({i, topic:q.topic||'', question:q.question, options:q.options, answer:q.answer, explanation:q.explanation||'', emoji:q.emoji||'', scene:q.scene||null, ...extra});
const isPool=q=>!!q.srcq;            // a ready, already-checked question (srcq = its source) – never re-solved or changed

async function genChapter(askFn, ctx, o){
  const r=await askFn('gen', {ctx, chapter:{i:o.ci||0, n:o.n||1, title:o.title||'', topics:o.topics||[], ...(o.part?{part:o.part}:{})}, quota:o.quota, avoid:(o.avoid||[]).slice(-120),
    styles:o.styles||'', difficulty:o.difficulty||'', nameIt:!!o.nameIt, ...(o.mat&&o.mat.length?{mat:o.mat.slice(0,150)}:{}), ...(Number.isInteger(o.seed)&&o.seed>0?{seed:o.seed}:{}),
    ...(o.words&&o.words.length?{words:o.words.slice(0,12), dir:o.dir||'both', wlang:o.wlang||'', ...(o.fill?{fill:true}:{})}:{})}, o.images&&o.images.length&&canImages?{images:o.images}:{});
  const tp=o.nameIt?Object.keys(o.quota):(o.topics||[]);
  return {title:String(r?.title||'').slice(0,40), setName:String(r?.set_name||'').slice(0,80), qs:clean(r?.questions, tp).map(q=>({...q,ch:o.ci||0}))};
}
/* a practice set's short name (8.12): shown big, the subject and the date small under it – display only, never a key.
   The AI's name (gen, chapter 1) is kept only when it is short and made of the practice's own words (its topics, chapter titles, the
   material's topics, the subject) – so no child's name, no real person / place, no grade; else the first two topics. */
const SN_MAX=24, SN_GLUE=/^(ו|של|עם|ועוד|and|of|the|&|\+)$/i;
function snameFrom(topics){ const t=(topics||[]).map(x=>String(x||'').replace(/[<>"]/g,'').replace(/\s+/g,' ').trim()).filter(Boolean);
  let s=t.slice(0,2).join(' · '); if(s.length>SN_MAX) s=t[0]||''; if(s.length>SN_MAX) s=s.slice(0,SN_MAX-1).trim()+'…'; return s; }
function cleanSname(raw, src, kidName){ const s=String(raw||'').replace(/[<>"]/g,'').replace(/\s+/g,' ').trim(); if(!s||s.length>SN_MAX) return '';
  const kn=String(kidName||'').trim(); if(kn&&s.toLowerCase().includes(kn.toLowerCase())) return '';
  if(/כיתה|מבחן|\bgrade\b|\btest\b|\bexam\b/i.test(s)) return '';
  const hay=(src||[]).map(x=>String(x||'')).join(' | ').toLowerCase();
  for(const w0 of s.toLowerCase().split(/[\s·,:;–\-+&/()]+/).filter(Boolean)){ if(SN_GLUE.test(w0)) continue;
    const w=w0.replace(/^[וה](?=\S{2})/,''); if(!hay.includes(w0)&&!hay.includes(w)) return ''; }
  if(SN_APP.test(s)) return '';   // a word that reads like a part of the app alone ("מקצועות" = school subjects? – 11.12, the owner)
  return s; }
/* a name that is only a word the app itself uses (מקצועות, נושאים, תרגול, פרקים, שיעורים…) reads like part of the app, not what is
   practised (11.12: "מקצועות" = jobs, read as school subjects) – the AI is told so; the fallback adds what makes it clear */
const SN_APP=/^\s*ה?(מקצוע|מקצועות|נושא|נושאים|תרגול|תרגולים|פרק|פרקים|שיעור|שיעורים|משימה|משימות|מבחן|מבחנים)\s*$/;
function snameBuild(topics, chTitles, subject){ const s=snameFrom(topics); if(!SN_APP.test(s)) return s;
  const w=s.trim(), t=(chTitles||[]).map(x=>String(x||'').replace(/\s*·\s*(חלק|Part)\s*\d+$/,'').trim()).find(x=>x&&x.length<=SN_MAX&&!SN_APP.test(x)&&x.includes(w)&&x!==w);
  if(t) return t; const sb=String(subject||'').replace(/^🎯\s*/,'').split(' / ')[0].trim(); return (sb&&!SN_APP.test(sb)?`${w} · ${sb}`:w).slice(0,SN_MAX); }

/* chapters of the same topic (11.12, the owner: one topic → 4 chapters named "מקצועות" – nobody could tell them apart): a chapter
   whose topics another chapter has too is part K of M (the review chapter apart); the gen step names each part by its focus, else
   "<topic> · חלק K"; and never two chapters with one name (uniqTitles – also how an older set is SHOWN, never saved). */
const CH_REVIEW='חזרה כללית', CH_PG=/\s*·\s*((?:עמ'|pp\.)[^·]*)$/;
function chParts(chapters){ const key=c=>[...new Set((c&&c.topics)||[])].map(String).sort().join('\u0001'), g={};
  (chapters||[]).forEach((c,i)=>{ if(!c||c.title===CH_REVIEW||!(c.topics||[]).length) return; (g[key(c)]=g[key(c)]||[]).push(i); });
  const out=(chapters||[]).map(()=>null); Object.values(g).forEach(L=>{ if(L.length>1) L.forEach((i,k)=>{ out[i]={k:k+1, m:L.length}; }); }); return out; }
const chNorm=t=>String(t||'').replace(CH_PG,'').replace(/\s+/g,' ').trim().toLowerCase();
function uniqTitles(titles, word){ word=word||'חלק'; const cnt={}, seen={}; (titles||[]).forEach(t=>{ const n=chNorm(t); cnt[n]=(cnt[n]||0)+1; });
  return (titles||[]).map(t=>{ const n=chNorm(t); if(cnt[n]<2||!n) return t; seen[n]=(seen[n]||0)+1;
    const pg=(String(t).match(CH_PG)||[''])[0]; return `${String(t).replace(CH_PG,'').trim()} · ${word} ${seen[n]}${pg}`; }); }
// a part's own name from the AI: short (2–6 words, ≤ 32), not empty, no < >, not just the topic, not another chapter's
function partTitle(raw, base, others){ const t=String(raw||'').replace(/[<>"]/g,'').replace(/\s+/g,' ').trim();
  if(!t||t.length>32||t.length<3||t.split(' ').length>7) return ''; const n=chNorm(t);
  if(n===chNorm(base)||(others||[]).some(o=>chNorm(o)===n)) return ''; return t; }

// a focused build: a question whose answer is a word that is not in the material stays out (the AI was told so – this makes
// sure). Numbers and answers of several words are kept (a sum, a short phrase); when that would leave under half, all stay.
function matOnly(qs, mat){
  const txt=' '+mat.join(' ').toLowerCase().replace(/[^\p{L}\p{N}']+/gu,' ')+' ';
  const ok=q=>{ const a=String(q.options[q.answer]).trim().toLowerCase(); return /\d/.test(a) || /\s/.test(a) || txt.includes(' '+a.replace(/[^\p{L}\p{N}']+/gu,' ').trim()+' '); };
  const keep=qs.filter(ok); return keep.length*2>=qs.length?keep:qs; }
async function poolPick(askFn, ctx, I, profile, poolFn, rand=Math.random){
  const out={}, pool=await poolFn(I.kidId, I.gi, I.subject); if(!pool.length) return out;
  const want=[...new Set([...I.topics, ...(profile.detected_topics||[])])].slice(0,40);
  const m=await askFn('match', {ctx, want, pool:pool.map(c=>({ref:c.ref,title:c.title,topics:c.topics}))});
  const refs=t=>(((m&&m.map)||[]).find(x=>x.topic===t)||{}).refs||[];
  const groups=[]; let total=0;
  I.chapters.forEach((ch,ci)=>{ const seen=new Set(), cand=[];
    ch.topics.forEach(t=>refs(t).forEach(r=>{ const c=pool.find(x=>x.ref===r); if(c) c.qs.forEach(q=>{ if(!seen.has(q.srcq)){ seen.add(q.srcq); cand.push({...q,topic:t}); } }); }));
    const c80=cand.slice(0,80); if(c80.length && groups.length<12 && total+c80.length<=400){ total+=c80.length; groups.push({ci, topic:ch.topics.join(' + ').slice(0,120), cand:c80}); } });
  if(!groups.length) return out;
  const r=await askFn('select', {ctx, groups:groups.map(g=>({topic:g.topic, questions:g.cand.map((q,i)=>({i,question:q.question,answer:String(q.options[q.answer])}))}))});
  const taken=new Set();
  groups.forEach((g,k)=>{ const p=((r&&r.picks)||[]).find(x=>x.topic===g.topic)||((r&&r.picks)||[])[k]; if(!p||!Array.isArray(p.i)) return;
    const max=Math.floor(I.chapters[g.ci].count/2);
    const pick=[...new Set(p.i)].map(i=>g.cand[i]).filter(q=>q&&!taken.has(q.srcq)).sort(()=>rand()-.5).slice(0,max);
    pick.forEach(q=>taken.add(q.srcq));
    if(pick.length) out[g.ci]=pick.map(({topic,question,options,answer,explanation,emoji,scene,core,srcq})=>({topic,question,options,answer,explanation,emoji:emoji||'',...(scene?{scene}:{}),...(core?{core:true}:{}),ch:g.ci,srcq})); });
  return out;
}

function distribute(n, topics){
  const per={}; const base=Math.floor(n/topics.length); let rem=n-base*topics.length;
  topics.forEach(t=>{per[t]=Math.max(1,base+(rem>0?1:0)); if(rem>0) rem--;});
  return per;
}
const TOO_NEW_SEQ=['🧑‍🌾','🧑‍🍳','🧑‍🏫','🧑‍🎓','🧑‍⚕️','🧑‍💻','🧑‍🚀','🧑‍🎨','🧑‍🔧','🧑‍🚒'];
const TOO_NEW=new Set([...'🪑🪭🛝🪁🪀🟦🟥🟫🟩🟪🟧🟨🟢🩻🪼🫏🪿🪸🫧🧇🦘🩶🪢🫖🪴🪨🪵🛖🫐🫒🫑🫓🫔🫕🦬🦣🦫🦤🪶🦭🪲🪳🪰🪱🫀🫁🥷🫂🪄🪅🪆🧋🛻🛼🪃🪓🪔🪕🦯🦽🦾🧃🧉🧊🧄🧅🦩🦥🦦🦨🦪🧆🧈🧏🧍🧎🪐🪂🤿🥽🥼🦺🩰🩱🩲🩳🩸🩹🩺']);
const tooNew=e=>TOO_NEW_SEQ.includes(e)||[...String(e)].some(c=>TOO_NEW.has(c));
/* a drawn shape (geometry questions): one scene item {e:'\uFE0F', shape:{k, l:{role: label}, r?}} – drawn in the app as an SVG (shapeSvg
   in index.html). Its e is an invisible sign, so an app from before shapes shows nothing for it (and the text cards beside it,
   when a catalog set keeps them as a backup). The AI writes it as one item whose e is "SHAPE trap a=5 ס״מ | b=9 ס״מ | h=?". */
const SHAPE_KEYS={tri:['b','h','s1','s2','v'], rtri:['a','b','c','v'], iso:['b','s','h','v','m'], para:['b','h','s','t','v','x'], trap:['a','b','h','s','v'], rect:['a','b','d','v','x'], sq:['a','d','v','x'], sqc:['a','r'], rhomb:['a','a2','d1','d2','v']};
// v = the vertices' letters ("ABCD": a triangle from its top, a quadrilateral from its top left, clockwise; a rhombus from its top), x = both diagonals and the
// letter of their meeting point ("." = no letter), m = the line from an isosceles triangle's top to the middle of its base and the letter there, t = a parallelogram's top side;
// n1 / n2 = a caption for data named by letters ("AC = 12", "AM = ?")
const SHAPE_E='\uFE0F';
function cleanShape(sh){
  if(typeof sh==='string'){ const m=sh.trim().match(/^SHAPE\s+([a-z]+)\s*(.*)$/); if(!m) return null;
    const l={}; m[2].split('|').forEach(p=>{ const k=p.indexOf('='); if(k>0) l[p.slice(0,k).trim()]=p.slice(k+1).trim(); }); sh={k:m[1], l}; }
  if(!sh||typeof sh!=='object'||!SHAPE_KEYS[sh.k]||!sh.l||typeof sh.l!=='object') return null;
  const l={}; SHAPE_KEYS[sh.k].concat('area','per','n1','n2').forEach(k=>{ const v=sh.l[k]; if((typeof v==='string'||typeof v==='number')&&String(v).trim()) l[k]=String(v).trim().slice(0,16); });
  if(!Object.keys(l).length) return null;
  const r=+sh.r; return {k:sh.k, l, ...(r>0?{r:Math.max(.35,Math.min(1,+r.toFixed(2)))}:{})};
}
const sceneShape=sc=>{ const it=Array.isArray(sc)&&sc.find(x=>x&&x.shape); return it?it.shape:null; };
function cleanScene(sc){
  if(!Array.isArray(sc)||!sc.length) return null;
  sc=sc.filter(it=>!(it&&tooNew(it.e))); if(!sc.length) return null;
  const n=v=>Math.max(0,Math.min(100,+v||0));
  let shp=null;   // one shape a picture; the AI's "SHAPE …" text becomes the item
  sc=sc.filter(it=>{ if(!it) return false; const s=it.shape?cleanShape(it.shape):(typeof it.e==='string'&&/^SHAPE\s/.test(it.e.trim())?cleanShape(it.e):undefined);
    if(s===undefined) return true; if(s&&!shp) shp=s; return false; });
  const out=sc.slice(0,12).filter(it=>it&&typeof it.e==='string'&&([...it.e].length<=4||(it.e.length<=16&&!PIC_CH.test(it.e)))).map(it=>({e:it.e.trim(),x:n(it.x),y:n(it.y),s:Math.max(10,Math.min(90,+it.s||40))}));
  if(shp) out.push({e:SHAPE_E, x:50, y:50, s:10, shape:shp});
  return out.length?sceneFix(out):null;
}
/* A text item of a picture is drawn as a card (index.html .scene span.tx: white, a 2px border, padding .08em .35em): its size and
   place are worked out here, for the app (sceneHtml) and for sceneFix – one measure. The picture is 16:10 (container units: cqw = 1%
   of its width, cqh = 1% of its height); a card's font is min(s cqh, 92/txEm cqw) and its centre is moved in so it stays inside. */
const txEm=it=>[...String(it.e)].length*.62+.9;                       // the card's width in em (the letters + padding + border)
const txSize=it=>`min(${it.s}cqh,${(92/txEm(it)).toFixed(2)}cqw)`;
const txX=it=>{ const half=Math.min(46,it.s*.625*txEm(it)/2); return +Math.min(Math.max(it.x,4+half),96-half).toFixed(1); };
const TX_HE=/[\u0590-\u05FF]/;
// a card's box in % of the picture (x of its width, y of its height): the font in % of the width is min(s × .625, 92 / em)
function txBox(it){ const em=txEm(it), f=Math.min(it.s*.625,92/em), w=f*em, h=f/.625*(TX_HE.test(it.e)?1.55:1.3), x=txX(it);
  return {l:x-w/2, r:x+w/2, t:it.y-h/2, b:it.y+h/2}; }
/* Text cards that cover each other (an AI's "و ن م ل" at s 40, x 20/40/60/80) or run out of the picture: first every text card gets
   smaller in its own place (a table stays a table; down to s 7); still not right → the text cards are laid again by rows (the rows they
   were in, at most 2; else one row), in their order (left to right as drawn), the same gap between them, s smaller until they fit;
   nothing fits → null (no picture rather than a broken one) – except a table / graph (2 rows or more), which stays as it is (its data is the question's). Emoji are never moved (a cat on a chair is a picture); an emoji over a
   card is left as it is. A picture with nothing wrong comes back as it is (the same array) – so it is idempotent. What counts: two
   cards on one row that cover a good part of each other – never a line / tick of a number line (━━━ with | on it). The real cards
   are measured by their letters (txW); a picture made smaller / laid again has no touch at all. */
const TX_MIN=14, TX_SHRINK=7, TX_GAP=3, TX_HIT=.25, TX_OUT=3, TX_LINE=/^[━─│┃|_—\-–·.:]+$/;
// a card's real width in em, by its letters (measured in the card's font: padding + border .8, i / l / י / ו about .3, 1 .48,
// m / W / ₪ / % / ש about .9, a digit .67, a space .26, most others .64) – txEm is the app's sizing rule and stays as it is
const txW=e=>[...String(e)].reduce((a,c)=>a+(c==='1'?.48:/[iIl.,:;'|!()\[\]jtfrיוןׂ׳״]/.test(c)?.3:/[mMwW₪%שش@]/.test(c)?.9:c===' '?.26:/[0-9]/.test(c)?.67:.64),.8);
function txReal(it){ const b=txBox(it), f=Math.min(it.s*.625,92/txEm(it)), w=f*txW(it.e), c=(b.l+b.r)/2; return {...b, l:c-w/2, r:c+w/2}; }
function txBad(T, all){ const B=T.map(txReal), ln=T.map(it=>TX_LINE.test(it.e.trim())), hit=all?0:TX_HIT;   // all: any touch at all (a layout of its own)
  if(B.some(b=>b.t< -TX_OUT||b.b>100+TX_OUT)) return true;
  return B.some((a,i)=>B.some((b,j)=>{ if(j<=i||ln[i]||ln[j]) return false;
    const ox=Math.min(a.r,b.r)-Math.max(a.l,b.l), oy=Math.min(a.b,b.b)-Math.max(a.t,b.t);
    return ox>hit*Math.min(a.r-a.l,b.r-b.l)&&oy>(all?0:.5)*Math.min(a.b-a.t,b.b-b.t); })); }
function sceneFix(sc){
  if(!Array.isArray(sc)||sceneShape(sc)) return sc;
  const T=sc.map((it,i)=>({it,i})).filter(o=>o.it&&typeof o.it.e==='string'&&o.it.e.trim()&&!PIC_CH.test(o.it.e));
  if(!T.length||!txBad(T.map(o=>o.it))) return sc;
  const put=(f)=>{ const res=sc.slice(); T.forEach(o=>{ res[o.i]=f(o); }); return res; };
  // 1. smaller, in place
  for(let k=.9; k>0; k-=.1){ const S=T.map(o=>({...o.it, s:+Math.max(Math.min(o.it.s,TX_SHRINK),o.it.s*k).toFixed(1)}));   // down to 7 (a 15px letter on a 360px phone)
    if(!txBad(S,true)) return put(o=>S[T.indexOf(o)]); if(S.every((it,j)=>it.s<=Math.min(T[j].it.s,TX_SHRINK))) break; }
  // 2. laid again by rows
  const W=(it,s)=>Math.min(92,s*.625*Math.max(txEm(it),txW(it.e))), H=(it,s)=>Math.min(s*.625,92/txEm(it))/.625*(TX_HE.test(it.e)?1.55:1.3);
  const ys=[...new Set(T.map(o=>Math.round(o.it.y/8)))].sort((a,b)=>a-b), s0=Math.max(...T.map(o=>o.it.s));
  if(ys.length>2) return sc;          // a table / a graph (3 rows or more): its data is the question's – never laid again, never dropped
  const byX=L=>L.slice().sort((a,b)=>(txX(a.it)-txX(b.it))||(a.i-b.i));
  const plans=[ys.length<=2?ys.map(y=>byX(T.filter(o=>Math.round(o.it.y/8)===y))):null, [byX(T)]];
  if(T.length>1) { const o=byX(T), h=Math.ceil(o.length/2); plans.push([o.slice(0,h),o.slice(h)]); }
  for(const R of plans.filter(Boolean)) for(let s=Math.min(s0,90); s>=TX_MIN; s-=2){
    const ws=R.map(r=>r.map(o=>W(o.it,s))), tot=ws.map(w=>w.reduce((a,b)=>a+b,0)+TX_GAP*(w.length-1));
    if(tot.some(t=>t>92)) continue;
    const hs=R.map(r=>Math.max(...r.map(o=>H(o.it,s)))), tH=hs.reduce((a,b)=>a+b,0)+TX_GAP*(R.length-1); if(tH>96) continue;
    const y0=T.reduce((a,o)=>a+o.it.y,0)/T.length, top=R.length===1?Math.min(Math.max(y0,2+hs[0]/2),98-hs[0]/2)-hs[0]/2:50-tH/2;
    const pos=new Map(); let y=top;
    R.forEach((r,k)=>{ let x=50-tot[k]/2; r.forEach((o,j)=>{ pos.set(o,{x:+(x+ws[k][j]/2).toFixed(1), y:+(y+hs[k]/2).toFixed(1)}); x+=ws[k][j]+TX_GAP; }); y+=hs[k]+TX_GAP; });
    return put(o=>({...o.it, ...pos.get(o), s}));
  }
  return ys.length>1?sc:null;          // a table of two rows keeps its data; one row that never fits → no picture
}
/* Math inside a Hebrew sentence ("מהו √1.21?") goes in Unicode isolates ⁦…⁩, like the catalog's {…} (build_set.py) – otherwise the
   right-to-left line mirrors √ (Bidi_Mirrored) and puts it after the number. The app draws each isolate as a left-to-right <bdi>.
   Wrapped: a run with a math sign (√ ∛ ^ ² ³ π + − × ÷ · = < > /, or a minus between numbers) – in a text with Hebrew, or a text
   that is only math (an option "√49"). Never a lone number ("3 ילדים"), never English text, never what is already isolated:
   idempotent. History keys strip the isolates (tkey / ansVal / mNorm), so they never change. */
const M_RUN=/(?:[-−](?=\d)|[\d√∛π(_]|[a-zA-Z](?=\s?[=+−×÷^²³<>·]))[\d\s.,:/^²³√∛π+\-−×÷·=<>()_?a-zA-Z]*/gu;
const M_SIGN=/[√∛^²³π+−×÷·=<>/]|\d\s?-\s?\d|^[-−]\d|[\d)]\s?:\s?[-−(\d]/;
function mathIso(t){ t=String(t??''); if(!/[\d√∛π]/.test(t)) return t;
  const he=/[\u0590-\u05FF]/.test(t); if(!he&&/[A-Za-z]{2}/.test(t)) return t;            // English text: never
  return t.split(/([\u2066-\u2068][^\u2069]*\u2069)/).map((s,k)=>k%2?s:s.replace(M_RUN,(m,at,all)=>{
    const prev=at?all[at-1]:'';                                                                // (no lookbehind: Safari before 16.4 cannot parse it)
    if(/[A-Za-z]/.test(m[0])&&/[\p{L}\d]/u.test(prev)) return m;                             // a letter inside a word
    if(/[-−]/.test(m[0])&&/[\p{L}\d]/u.test(prev)) return m[0]+mathIso(m.slice(1));          // "ב-5": a hyphen, not a minus
    let r=m.replace(/\s+$/,'');
    while(/[.,?:]$/.test(r)&&!/[=]\s?\?$/.test(r)) r=r.slice(0,-1);                          // a sentence's "?" / "." stays outside ("5 + 3 = ?" keeps it)
    if(/[A-Za-z]{2}/.test(r)) return m;                                                       // a word, not a variable
    const o=(r.match(/\(/g)||[]).length, c=(r.match(/\)/g)||[]).length;
    if(o>c&&r[0]==='(') { r=r.slice(1); return '('+wrapRun(r)+m.slice(r.length+1); }
    if(c>o&&/\)$/.test(r)){ const rr=r.slice(0,-1); return wrapRun(rr)+m.slice(rr.length); }
    return wrapRun(r)+m.slice(r.length); })).join('');
  function wrapRun(r){ return r&&M_SIGN.test(r)&&/[\dπa-zA-Z]/.test(r)?'\u2066'+r+'\u2069':r; } }
/* A coordinate pair is written with a space after the comma: "(2,180)" reads as 2,180 (two thousand…) – "(2, 180)". Idempotent.
   "(1,500)" alone could be a thousands number: a second part of exactly 3 digits after 1–3 digits is a pair only when the question
   speaks of points / axes / a graph (ctx). History keys (tkey / mNorm / ansVal) strip spaces, so they never move. */
const PAIR_RE=/\((-?[\d.]+),(-?[\d.]+)\)/g, PAIR_HINT=/נקוד|ציר|גרף|שיעור|רביע|ראשית|point|axis|axes|graph|coordinat|quadrant|origin|\b[xy]\b/i;
function pairSp(t, ctx){ return String(t??'').replace(PAIR_RE,(m,a,b)=>/^\d{1,3}$/.test(a)&&/^\d{3}$/.test(b)&&!PAIR_HINT.test(String(ctx||'')+' '+t)?m:'('+a+', '+b+')'); }
const pairSpQ=q=>{ const ctx=[q.question,...q.options].join(' '); return {...q, question:pairSp(q.question,ctx), options:q.options.map(o=>pairSp(o,ctx)), explanation:pairSp(q.explanation,ctx)}; };
const mathIsoQ=q=>({...q, question:mathIso(q.question), options:q.options.map(mathIso), explanation:mathIso(q.explanation),
  ...(Array.isArray(q.scene)?{scene:q.scene.map(it=>it&&/[\u0590-\u05FF]/.test(it.e)&&[...mathIso(it.e)].length<=18?{...it,e:mathIso(it.e)}:it)}:{})});
function clean(arr, topics){
  if(!Array.isArray(arr)) return [];
  return arr.filter(q=>q && typeof q.question==='string' && Array.isArray(q.options) && q.options.length===4
      && Number.isInteger(+q.answer) && +q.answer>=0 && +q.answer<4 && new Set(q.options.map(o=>String(o).trim())).size===4)
    .map(q=>mathIsoQ(pairSpQ({topic: topics.includes(q.topic)?q.topic:(topics.find(t=>t.toLowerCase()===String(q.topic||'').toLowerCase())||topics[0]),
      question:String(q.question).trim(), options:q.options.map(o=>String(o).trim()), answer:+q.answer, explanation:String(q.explanation||'').trim(), emoji:(typeof q.emoji==='string'&&[...q.emoji].length<=4)?q.emoji.trim():'', ...(cleanScene(q.scene)?{scene:cleanScene(q.scene)}:{}), ...(Number.isInteger(q.ch)?{ch:q.ch}:{}), ...(q.core===true?{core:true}:{})})));
}

/* picture pass: every question gets a scene and a short stem that does not give the answer away */
const words=t=>String(t||'').trim().split(/\s+/).filter(Boolean).length;
const needsPic=q=>!q.scene || words(q.question)>6 || words(q.explanation)>14 || q.options.some(o=>words(o)>4) || q.question.toLowerCase().includes(String(q.options[q.answer]).toLowerCase());
// The rules for questions and pictures (BUILD_RULES, PIC_RULE, COPY_RULE) are in functions/prompts.js – the server puts them
// in every AI call (one cached system prompt).
async function picturePass(qs, ctx, askFn=ask, onProgress, want=needsPic){
  for(let round=0; round<2; round++){                       // a second round for any question still without a picture
  const idx=qs.map((q,i)=>(isPool(q)?false:round?noPic(q):want(q))?i:-1).filter(i=>i>=0); if(!idx.length) break;
  for(let k=0;k<idx.length;k+=12){
    if(onProgress) onProgress(k, idx.length);
    const part=idx.slice(k,k+12);
    const r=await askFn('pics', {ctx, items:part.map(i=>({i, question:qs[i].question, options:qs[i].options, answer:qs[i].answer}))});
    (Array.isArray(r?.items)?r.items:[]).forEach(it=>{ const q=qs[it.i]; if(!q||!part.includes(it.i)) return;
      const sc=cleanScene(it.scene); if(sc) q.scene=sc;
      if(Array.isArray(it.options)&&it.options.length===4&&it.options.every(o=>typeof o==='string'&&o.trim())&&new Set(it.options.map(o=>o.trim())).size===4) q.options=it.options.map(o=>mathIso(pairSp(o.trim(),q.question)));
      if(typeof it.question==='string' && it.question.trim() && !it.question.toLowerCase().includes(String(q.options[q.answer]).replace(/[⁦-⁩]/g,'').toLowerCase())) q.question=mathIso(pairSp(it.question.trim(),q.options.join(' ')));
      if(typeof it.explanation==='string' && it.explanation.trim() && words(it.explanation)<=16) q.explanation=mathIso(pairSp(it.explanation.trim(),q.question)); });
  }
  }
  return qs;
}
// the rules a program can check by itself, before any AI review (the reviewer is asked only about the rest)
const ansOf=q=>String(q.options[q.answer]).trim();
function codeChecks(qs){
  const bad=[], seen={}, val=a=>String(a).replace(/[\s⁦-⁩]/g,'').replace(/(₪|ש״ח|ס״מ|מ״מ|ק״מ|ק״ג|גרם|מטר|ליטר|מ״ל|%)$/,'');
  const add=(i,why)=>{ if(!bad.some(b=>b.i===i)) bad.push({i,why}); };
  qs.forEach((q,i)=>{
    if(q.emoji && tooNew(q.emoji)) q.emoji='';                                   // an emoji older phones cannot show: just dropped
    const a=ansOf(q).replace(/[⁦-⁩]/g,''), t=String(q.question).toLowerCase().replace(/[⁦-⁩]/g,'');
    if(words(a)>3) add(i,'התשובה ארוכה מ-3 מילים');
    if(!/^[\d\s.,/−+×÷:=%-]+$/.test(a) && a.length>=2 && !needOpts(q) && new RegExp('(^|[^\\p{L}])'+a.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^\\p{L}]|$)','u').test(t)) add(i,'השאלה מסגירה את התשובה');
    const sh=sceneShape(q.scene); if(sh && !Object.values(sh.l).some(v=>String(v).includes('?')) && Object.values(sh.l).some(v=>val(v)===val(a))) add(i,'השרטוט מסגיר את התשובה – המידה המבוקשת מסומנת "?"');
    const k=String(q.question).trim().toLowerCase(); if(seen[k]!=null) add(i,'אותה שאלה מופיעה פעמיים'); seen[k]=i;
    const j=qs.findIndex((o,k2)=>k2<i && (o.ch??0)===(q.ch??0) && ansOf(o)!==a && val(ansOf(o))===val(a) && /\d/.test(a));
    if(j>=0 && !needOpts(q)) add(i,`התשובה "${a}" היא אותו ערך כמו התשובה "${ansOf(qs[j])}" של שאלה אחרת בפרק – לכתוב אותן באותה צורה`);
  });
  return bad;
}
// QA of new questions: the whole list solved blind once (40 per call), every chapter reviewed with its answers (the
// questions already in the chapter – o.context – and the pool's come along "locked": seen for clashes, never changed),
// the flagged ones fixed per chapter, every fix solved blind again and reviewed again with its chapter.
// run fn over the items, at most n at a time; the results keep the items' order
async function pmap(items, n, fn){ const out=new Array(items.length); let k=0;
  await Promise.all(Array.from({length:Math.min(n,items.length)}, async()=>{ while(k<items.length){ const i=k++; out[i]=await fn(items[i],i); } })); return out; }
// o.par: how many AI calls at a time. The server's build replays its log by call order (runBuild), so it checks one call
// at a time (the default); the phone (more questions, a new chapter) passes 3.
async function qaSet(qs, ctx, askFn=ask, o={}){
  const log=[]; let fixed=0, dropped=0; const prog=o.onProgress||(()=>{}), context=o.context||[], QA_PAR=Math.max(1,Math.min(3,o.par||1));
  const parts=list=>{ const p=[]; for(let k=0;k<list.length;k+=40) p.push(list.slice(k,k+40)); return p; };
  const solve=async list=>(await pmap(parts(list), QA_PAR, async part=>{
      const r=await askFn('solve', {ctx, questions:part.map(([q,i])=>qSend(q,i))}); return Array.isArray(r?.results)?r.results:[]; })).flat();
  const review=async list=>(await pmap(parts(list), QA_PAR, async part=>{
      const r=await askFn('review', {ctx, questions:part.map(([q,i,locked])=>qSend(q,i,locked?{locked:true}:{}))}); return Array.isArray(r?.flags)?r.flags:[]; })).flat();
  const open=qs.map((q,i)=>[q,i]).filter(([q])=>!isPool(q));
  const chs=[...new Set(qs.map(q=>q.ch??0))];
  // the chapter as the games see it: its new questions (index i) and the locked ones (index 1000+)
  const chapterList=(ch, list)=>list.map((q,i)=>[q,i,isPool(q)||q._lock]).filter(([q])=>(q.ch??0)===ch)
    .concat(context.filter(q=>(q.ch??0)===ch).map((q,k)=>[q,1000+k,true]));
  prog('בודקים את התשובות…');
  const res=await solve(open), byI=Object.fromEntries(res.map(r=>[+r.i,r]));
  const bad=codeChecks(qs).filter(b=>!isPool(qs[b.i]));
  open.forEach(([q,i])=>{ if(bad.some(b=>b.i===i)) return; const r=byI[i];
    if(!r){ bad.push({i,why:'הבודק לא החזיר תשובה'}); return; }
    if(r.pick!==q.answer || r.multiple_correct || (r.problem&&r.problem.trim()))
      bad.push({i,why: r.pick!==q.answer?`הבודק בחר תשובה ${+r.pick+1} במקום ${q.answer+1}`:(r.multiple_correct?'יותר מתשובה נכונה אחת':r.problem)}); });
  let rdone=0; prog(`סוקרים את הפרקים… 0 מתוך ${chs.length}`);
  const rflags=await pmap(chs, QA_PAR, async ch=>{ const f=await review(chapterList(ch, qs)); prog(`סוקרים את הפרקים… ${++rdone} מתוך ${chs.length}`); return f; });
  rflags.forEach(fl=>fl.forEach(f=>{ const i=+f.i; if(!Number.isInteger(i)||i>=1000||!qs[i]||isPool(qs[i])||bad.some(b=>b.i===i)) return;
      if(f.kind==='clash'&&needOpts(qs[i])) return; bad.push({i, why:(f.kind==='beyond'?'מחוץ לחומר: ':'')+String(f.note||f.kind).slice(0,200)}); }));
  const out=qs.slice();
  if(bad.length){
    const fixedIdx=[];
    prog('מתקנים…');
    const fixChs=chs.filter(ch=>bad.some(b=>(qs[b.i].ch??0)===ch));
    const fxs=await pmap(fixChs, QA_PAR, async ch=>{ const mine=bad.filter(b=>(qs[b.i].ch??0)===ch);
      const others=qs.map((q,i)=>[q,i]).filter(([q,i])=>(q.ch??0)===ch&&!mine.some(b=>b.i===i)).map(([q,i])=>qSend(q,i)).concat(context.filter(q=>(q.ch??0)===ch).map((q,k)=>qSend(q,1000+k))).slice(0,40);
      return askFn('fix', {ctx, items:mine.slice(0,40).map(b=>qSend(qs[b.i],b.i,{why:b.why})), others}); });
    fixChs.forEach((ch,n)=>{ const mine=bad.filter(b=>(qs[b.i].ch??0)===ch), fx=fxs[n];
      const items=Array.isArray(fx?.items)?fx.items:[];
      mine.forEach(b=>{ const it=items.find(x=>+x.i===b.i);
        const cq=it&&it.action==='fix'&&it.question ? clean([it.question], [qs[b.i].topic, ...new Set(qs.map(q=>q.topic))])[0] : null;
        if(cq){ out[b.i]={...cq, ch:qs[b.i].ch}; fixedIdx.push(b.i); }
        else { out[b.i]=null; dropped++; log.push({q:qs[b.i].question, why:b.why, result:'הוסרה'}); } });
    });
    if(fixedIdx.length){
      // every fix: solved blind again, then reviewed again together with its chapter (a fix must not create a clash)
      prog('בודקים את התיקונים…');
      const re=await solve(fixedIdx.map(i=>[out[i],i])), reBy=Object.fromEntries(re.map(r=>[+r.i,r]));
      const why=i=>bad.find(b=>b.i===i).why, fail=new Set();
      fixedIdx.forEach(i=>{ const r=reBy[i]; if(!(r && r.pick===out[i].answer && !r.multiple_correct && !(r.problem&&r.problem.trim()))) fail.add(i); });
      const cur=out.map(q=>q&&{...q}); fixedIdx.forEach(i=>{ if(cur[i]&&!fail.has(i)) cur[i]._fix=1; });
      const reChs=[...new Set(fixedIdx.filter(i=>!fail.has(i)).map(i=>out[i].ch??0))];
      (await pmap(reChs, QA_PAR, ch=>{ const list=cur.map((q,i)=>[q,i]).filter(([q])=>q&&(q.ch??0)===ch).map(([q,i])=>[q,i,!q._fix])
          .concat(context.filter(q=>(q.ch??0)===ch).map((q,k)=>[q,1000+k,true])); return review(list); }))
        .forEach(fl=>fl.forEach(f=>{ const i=+f.i; if(fixedIdx.includes(i)&&!(f.kind==='clash'&&needOpts(out[i]))) fail.add(i); }));
      fixedIdx.forEach(i=>{ if(fail.has(i)){ out[i]=null; dropped++; log.push({q:qs[i].question, why:why(i), result:'הוסרה (התיקון לא עבר בדיקה חוזרת)'}); }
        else { out[i]={...out[i],fixed:true}; fixed++; log.push({q:out[i].question, why:why(i), result:'תוקנה ואומתה'}); } });
    }
  }
  return {questions:out.filter(Boolean), checked:qs.length, passed:qs.length-bad.length, fixed, dropped, log};
}

const noPic=q=>!Array.isArray(q.scene)||!q.scene.length;

// questions that only make sense next to their options ("Which is correct?", "מה נכון?", "מה מהבאים…") – choice only
const OPTS_EN=/\bcorrect\b|\b(is|are) (correct|true|right|wrong|false)\b|^which (one|of these)\b|\bof these\b|odd one|doesn't belong|does not belong/i, OPTS_NOT=/\bNOT\b/;
const OPTS_HE=/(מה|מי|איזה|איזו|אילו)\s+(נכון|נכונה|נכונים|לא נכון|שגוי)|מהבאים|מבין האפשרויות|לא שיי?ך|יוצא דופן|יוצאת דופן|אינו |אינה |אינם |אינן |איננה|כתוב נכון|כתובה נכון|כתובות נכון|מבין אלה|מאלה|איזה משפט נכון|באיזו מילה יש|יש טעות|איזו מהן|איזה מהם|מי מהם|מה מהם|מי מהן|איזה מהן/;
const needOpts=q=>{ const t=String(q.question).replace(/[\u2066-\u2069]/g,'').replace(/[\u0591-\u05C7]/g,''); return OPTS_EN.test(t)||OPTS_NOT.test(t)||OPTS_HE.test(t); };

const PIC_CH=/[\u2300-\u23FF\u2600-\u27BF\u2B00-\u2BFF\u{1F000}-\u{1FAFF}\uFE0F\u20E3]/u;   // arrows (→) and math signs (−) are text

// a short key of a text (question / option) – history keeps it next to the index, so an updated set still finds them
const tkey=t=>{ let h=2166136261; for(const c of String(t).replace(/[\s⁦-⁩]/g,'')){ h^=c.codePointAt(0); h=Math.imul(h,16777619)>>>0; } return h.toString(36); };

/* ---------- a whole new practice set (the server runs this: functions/index.js → runBuild) ----------
   I – the parent's form (subject, grade, topics, chapters…); askB(step, data) – one AI step; env:
   progress(stepId, state, detail) – what the build screen shows · pool(kidId, gi, subject) – the ready chapters poolPick may
   use · rand – a random source (the server's is seeded by the build, so a build that goes on repeats the same choices).
   Errors marked ctl (a step that may go better later, a cancelled build, time to hand over) are not swallowed anywhere. */
/* vocabulary (the scan found a word list, the parent confirmed it – chapters[].items): every word must be practised. A word is met
   when it is in a question's text or its correct answer – without vowel marks (Hebrew niqqud, Arabic harakat, tatweel), case or
   punctuation. */
const vNorm=t=>' '+String(t||'').normalize('NFC').replace(/[\u0591-\u05C7\u064B-\u065F\u0670\u0640]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
function wordHits(qs, it){ const w=vNorm(it&&it.w); if(!w.trim()) return 0; return qs.filter(q=>vNorm(q.question+' '+q.options[q.answer]).includes(w)).length; }
const vocabMat=items=>items.map(x=>`${x.w} ${x.t||''}`);
const SCAN_NONE={detected_topics:[],styles:'',difficulty:'',missing_from_parent_list:[],scope:[]};
/* הסברים in an AI build (the owner's decision 16.12: a box in the wizard's summary, on by default – I.expl): after the questions are
   checked, the explain step writes 2–4 cards per topic in the catalog's form (set.explain – the app shows them like a catalog set's).
   ONE call for the whole set (up to EXP_PER_CALL topics a call – a set of 30 topics makes 3): the rules, the scope and the context are
   paid once, and the cards of one set are written together (no two topics with the same example). A call that fails leaves the set
   without explanations (or without that call's topics) – never the build. Every card is checked here like build_set.py explain_cards:
   the first a rule, at least one example (or a word list), sentences ≤ EXP_T, math fields ≤ EXP_M with no Hebrew, an example is never
   a question of the set; a card that fails is dropped, a topic left without a rule + an example is dropped. Steps are {a, b} (Firestore
   takes no list inside a list). */
const EXP_PER_CALL=10, EXP_T=110, EXP_ST=60, EXP_M=30, EXP_KINDS=['rule','ex','warn','words'], EXP_HE=/[֐-׿]/;
const expLen=t=>String(t).replace(/[⁦-⁩‏֑-ֽֿ-ׇ]/g,'').length;   // isolates and niqqud take no room
const expKey=t=>String(t||'').trim().replace(/=\s*\?\s*$/,'').replace(/[\s⁦-⁩]/g,'').replace(/=\?$/,'');
function cleanExpAI(raw, topics, qs){
  const qset=new Set((qs||[]).map(q=>expKey(q.question))), want=new Set((topics||[]).map(String)), out={};
  const sent=(v,n)=>{ v=mathIso(String(v||'').replace(/\s+/g,' ').trim()); return v&&expLen(v)<=n&&v.length<=140?v:(v?null:''); };   // null = too long
  const math=v=>{ v=String(v||'').replace(/\s+/g,' ').trim(); return !v||EXP_HE.test(v)?'':v.length>EXP_M?null:v; };   // Hebrew in a math field: the field goes (it is drawn left to right); too long: the card goes
  for(const it of Array.isArray(raw)?raw:[]){ const t=String(it&&it.topic||'').trim(); if(!want.has(t)||out[t]) continue;
    const L=[];
    for(const c of (Array.isArray(it.cards)?it.cards:[]).slice(0,6)){ if(!c||!EXP_KINDS.includes(c.k)) continue; const o={k:c.k}; let bad=false;
      for(const f of ['t','n']){ const v=sent(c[f],EXP_T); if(v===null) bad=true; else if(v) o[f]=v; }
      for(const f of ['m','r','ok','bad']){ const v=math(c[f]); if(v===null) bad=true; else if(v) o[f]=v; }
      if(Array.isArray(c.s)&&c.s.length){ const st=[];
        for(const x of c.s.slice(0,c.k==='words'?7:4)){ const a=sent(x&&x.a,EXP_ST), b=c.k==='words'?String(x&&x.b||'').trim().slice(0,EXP_M):math(x&&x.b);
          if(!a||b===null){ bad=true; break; } st.push(b?{a,b}:{a}); }
        if(st.length>=2) o.s=st; }
      if(bad) continue;
      if(c.k!=='warn'){ delete o.ok; delete o.bad; } else if(!o.ok!==!o.bad){ delete o.ok; delete o.bad; }
      if((c.k==='rule'||c.k==='warn')&&!o.t) continue;
      if(c.k==='ex'&&!o.s) continue;
      if(c.k==='words'&&(!o.s||o.s.some(x=>!x.b))) continue;
      if(c.k!=='rule'&&o.m&&qset.has(expKey(o.m))) continue;      // an example is never a question of the set (it would hand over its answer)
      if(c.k==='ex'&&o.t&&qset.has(expKey(o.t))) continue;
      L.push(o); }
    const first=L.findIndex(o=>o.k==='rule'); if(first<0) continue;
    const cards=[L[first], ...L.filter((o,i)=>i!==first)].slice(0,4);
    if(cards.length<2||!cards.some(o=>o.k==='ex'||o.k==='words')) continue;
    out[t]=cards; }
  return out; }
// the explain step for a whole set: env.warn(code, msg) hears of a call that failed (the server's log); returns {explain, failed}
async function explainPass(askFn, ctx, topics, qs, chapters, o={}){
  const T=[...new Set(topics||[])], out={}; let failed=0, err='';
  const words=t=>(chapters||[]).filter(c=>(c.topics||[]).includes(t)).flatMap(c=>Array.isArray(c.items)?c.items:[]).slice(0,12).map(x=>({w:x.w,t:x.t||''}));
  const calls=Math.ceil(T.length/EXP_PER_CALL), per=Math.ceil(T.length/Math.max(1,calls));
  for(let k=0;k<calls;k++){ const part=T.slice(k*per,(k+1)*per); if(!part.length) continue;
    o.progress&&o.progress(calls>1?`📘 הסברים · ${k+1} מתוך ${calls}…`:'📘 כותבים הסברים…');
    const data={ctx, topics:part.map(t=>{ const tq=qs.filter(q=>q.topic===t), w=words(t);
        return {topic:t, questions:tq.slice(0,6).map(q=>({q:String(q.question).slice(0,200), a:String(q.options[q.answer]).slice(0,100)})), ...(w.length?{words:w}:{})}; }),
      avoid:qs.filter(q=>part.includes(q.topic)).map(q=>String(q.question).slice(0,200)).slice(0,120)};
    try{ const r=await askFn('explain', data); Object.assign(out, cleanExpAI(r&&r.topics, part, qs)); }
    catch(e){ if(e&&e.ctl) throw e; failed++; err=String((e&&(e.code||e.message))||'error'); }
  }
  return {explain:Object.keys(out).length?out:null, failed, err, asked:T.length}; }
async function buildSet(I, askB, env={}){
  const P=env.progress||(()=>{}), {gi, subject, topics}=I, chapters=(I.chapters||[]).map(c=>({...c})), parts=chParts(chapters);
  const aiS=aiSubj(subject, I.other), other=aiS!==String(subject||'').replace(/^🎯\s*/,'')?otherName(I.other):'';
  let ctx=aiCtx(gi, aiS, topics, {pages:I.pages, link:I.link});
  /* 1. scan (the files were read when the build was sent – the answer comes from the build's log) */
  P('scan','run');
  const profile = (I.text || I.files) ? ((await askB('scan', {ctx, text:I.text})) || SCAN_NONE) : SCAN_NONE;
  // with material: every later step stays inside its scope (a focused build of a set built with material: the source's scope)
  const scope=cleanScope(profile.scope).length?cleanScope(profile.scope):cleanScope(I.scope);
  if(scope.length) ctx=aiCtx(gi, aiS, topics, {pages:I.pages, link:I.link, scope});
  P('scan','done', (I.text||I.files||profile.detected_topics?.length)?`נמצאו ${profile.detected_topics?.length||0} נושאים בחומר. ${profile.styles||''}`:'לא הועלה חומר – השאלות ייבנו לפי הנושאים והכיתה בלבד');

  /* 2. questions – one call per chapter (with checked questions from the pool where they fit, up to half a chapter) */
  P('gen','run');
  // a focused build (reinf + mat): only the source's own words / facts – no ready questions from the catalog (other words)
  const mat=Array.isArray(I.mat)&&I.mat.length?I.mat:null;
  let pool={}; if(!mat) try{ pool=await poolPick(askB, ctx, I, profile, env.pool||(async()=>[]), env.rand||Math.random); }catch(e){ if(e&&e.ctl) throw e; pool={}; }
  const gen=[]; let aiName='';
  for(let ci=0;ci<chapters.length;ci++){
    const ch=chapters[ci], words=Array.isArray(ch.items)&&ch.items.length?ch.items:null, taken=words?[]:(pool[ci]||[]); P('gen','run',`פרק ${ci+1} מתוך ${chapters.length}…`);   // a word chapter: only its words, nothing from the pool, never "part K of M" (its title says which words)
    const need=Math.max(1,ch.count-taken.length), before=gen.flat().concat(taken);
    const pt=words?null:parts[ci], key=[...new Set(ch.topics||[])].sort().join('\u0001'),
      sibs=pt?chapters.filter((c,j)=>j<ci&&parts[j]&&[...new Set(c.topics||[])].sort().join('\u0001')===key).map(c=>c.title):[];
    const g=await genChapter(askB, ctx, {ci, n:chapters.length, title:ch.title, topics:ch.topics, quota:distribute(need, ch.topics),
      avoid:before.map(q=>q.question).slice(-120), styles:profile.styles, difficulty:profile.difficulty, mat, ...(pt?{part:{k:pt.k, m:pt.m, others:sibs}}:{}), ...(words?{words, dir:I.vocab&&I.vocab.dir, wlang:I.vocab&&I.vocab.lang}:{})});
    if(pt){ const base=String(ch.title||'').replace(CH_PG,'').trim(), own=partTitle(g.title, base, chapters.filter((c,j)=>j!==ci).map(c=>c.title));
      ch.title=own||`${base} · חלק ${pt.k}`; }   // the part's own name, else "<topic> · חלק K"
    gen[ci]=taken.map(q=>({...q,ch:ci})).concat(words?matOnly(g.qs, vocabMat(words)):g.qs); if(ci===0) aiName=g.setName||'';
  }
  { const u=uniqTitles(chapters.map(c=>c.title)); chapters.forEach((c,i)=>{ c.title=u[i]; }); }   // never two chapters with one name
  let qs=gen.flat();
  P('gen','done',`${chapters.length} פרקים · ${qs.length} שאלות`);

  /* 3. coverage – every topic gets questions */
  P('cover','run');
  for(const t of topics){
    if(qs.some(q=>q.topic===t)) continue;
    const ci=Math.max(0,chapters.findIndex(c=>c.topics.includes(t)));
    const g=await genChapter(askB, ctx, {ci, n:chapters.length, title:t, topics:[t], quota:{[t]:3}, avoid:qs.map(q=>q.question).slice(-120), mat});
    qs=qs.concat(g.qs);
  }
  if(mat) qs=matOnly(qs, mat);
  // vocabulary: a word with no question yet gets its own (once, in its chapter – "fill"), so none of the confirmed words is left out
  const allWords=chapters.flatMap(c=>Array.isArray(c.items)?c.items:[]);
  if(allWords.length){ P('cover','run','📖 כל המילים…');
    for(let ci=0;ci<chapters.length;ci++){ const it=(chapters[ci].items||[]).filter(x=>!wordHits(qs.filter(q=>q.ch===ci),x)); if(!it.length) continue;
      const g=await genChapter(askB, ctx, {ci, n:chapters.length, title:chapters[ci].title, topics:chapters[ci].topics, quota:distribute(Math.min(40,it.length*2), chapters[ci].topics),
        avoid:qs.map(q=>q.question).slice(-120), words:it, dir:I.vocab&&I.vocab.dir, wlang:I.vocab&&I.vocab.lang, fill:true});
      qs=qs.concat(matOnly(g.qs, vocabMat(it))); } }
  const missingTopics=topics.filter(t=>!qs.some(q=>q.topic===t));
  /* pictures – only for questions that do not follow the picture rules yet */
  P('cover','run','🖼️ תמונות…');
  qs=await picturePass(qs, ctx, askB, null, q=>!isPool(q)&&needsPic(q));
  P('cover', missingTopics.length?'fail':'done', missingTopics.length?`חסר: ${missingTopics.join(', ')}`:'✓ כל הנושאים · 🖼️ תמונות');

  /* 4. QA – the whole set solved blind once; every chapter reviewed with its answers; fixes checked again */
  P('qa','run');
  const qa=await qaSet(qs, ctx, askB, {onProgress:t=>P('qa','run',t)}); qs=qa.questions;
  P('qa','done',`נבדקו ${qa.checked} · עברו ${qa.passed} · תוקנו ${qa.fixed} · הוסרו ${qa.dropped}`);

  const coverage={}; topics.forEach(t=>coverage[t]=qs.filter(q=>q.topic===t).length);
  // the words after the check (a fix may have rewritten a question): how many, and any still with no question
  const wordsMissing=allWords.filter(x=>!wordHits(qs,x)).map(x=>x.w);
  const qaLine=`נבדקו ${qa.checked} · עברו ${qa.passed} · תוקנו ${qa.fixed} · הוסרו ${qa.dropped}`+(allWords.length?` · 📖 ${allWords.length-wordsMissing.length}/${allWords.length} מילים`:'');
  if(allWords.length) P('qa','done',qaLine);
  /* 5. explanations (I.expl): a short lesson per topic, after the questions (it must never be a question of the set) */
  let explain=null;
  if(I.expl&&qs.length&&!I.reinf){ P('qa','run','📘 כותבים הסברים…');
    const x=await explainPass(askB, ctx, topics.filter(t=>qs.some(q=>q.topic===t)), qs, chapters, {progress:t=>P('qa','run',t)});
    explain=x.explain;
    if(x.failed&&env.warn) await env.warn('explain', `${x.err} · ${x.failed} call(s) failed · explanations for ${Object.keys(explain||{}).length} of ${x.asked} topics`);
    P('qa','done',qaLine+(explain?` · 📘 הסברים ל-${Object.keys(explain).length} נושאים`:'')); }
  // the name: a focused build's is given ("חיזוק: <the source's name>"); else the AI's, checked; else the first two topics
  const sname=String(I.sname||'').trim().slice(0,40)||cleanSname(aiName, [subject, ...(other?[other]:[]), ...topics, ...chapters.map(c=>c.title), ...(profile.detected_topics||[]), ...qs.flatMap(q=>[q.question, ...(q.options||[]), q.explanation])], I.name)||snameBuild(topics, chapters.map(c=>c.title), other||subject);
  return {sname, ...(I.reinf?{reinf:I.reinf}:{}), name:I.name, grade:gi, subject:I.reinf?'🎯 '+subject:subject, ...(other?{other}:{}), topics, questions:qs, source:{link:I.link,pages:I.pages}, examDate:I.examDate, dailyGoal:I.dailyGoal, perRound:I.perRound, kidId:I.kidId, chapters,
    qa:{checked:qa.checked,passed:qa.passed,fixed:qa.fixed,dropped:qa.dropped,log:qa.log}, coverage, ...(allWords.length?{vocab:{words:allWords.length, missing:wordsMissing.slice(0,40), ...(I.vocab||{})}}:{}), ...(scope.length?{scope}:{}), ...(explain?{explain}:{}), suggestions:(profile.missing_from_parent_list||[]).filter(t=>!topics.includes(t))};
}

/* ---------- an update of an existing practice set (the server runs this: functions/index.js → runBuild, kind 'update') ----------
   The parent's one edit: new topics (a new chapter each, at the end of the road), more questions for chapters of the set (a count
   each), and the pages read on the phone (the scan – its answer comes from the build's log). U – the checked request (U.topics,
   U.more [{ch, n}] in the set's numbering when it was sent, U.perRound = the questions of a new chapter); base – the set as it was
   when the update was sent (the server's own copy, never the phone's). Work goes unit by unit (a new chapter, or more questions of
   one chapter): written, pictured and checked whole before the next starts. Before each unit env.afford(k, unit) says whether the
   money left is enough for it (a logged answer – a replay asks nothing); a cap reached inside a unit drops that unit whole. What
   was finished always comes back (the partial update); the rest is listed in `left`. Nothing here writes the set. */
const UPD_CAP=new Set(['budget','family_budget']);
// units: a new chapter per topic, more questions per chapter, and – a set with a general review chapter (revChapter) and new topics –
// review questions on the new topics for that chapter (U.rev = {ch, n}: its number in the base, the questions; written last)
const updUnits=U=>[...(U.topics||[]).map(t=>({kind:'new', topic:t, n:U.perRound})), ...(U.more||[]).map(m=>({kind:'more', ch:m.ch, n:m.n})),
  ...(U.rev&&U.rev.n>0&&(U.topics||[]).length?[{kind:'rev', ch:U.rev.ch, n:U.rev.n}]:[])];
/* Chapter numbers that move. A set's chapters may change place (removed, or new ones put before the general review chapter); every
   change is kept on the set as set.chMap = [{at, m}] – m[old number] = the new number (-1 = removed). A game in the history (h.ch)
   played before the change (h.at, or h.cn – the last change already applied to it) is moved by every later entry, in order, and
   stamped h.cn – on the server, on every phone and kid-rest.js alike, so a phone that pushes an old copy of the history
   moves it the same way again (never twice). */
const REV_TITLE='חזרה כללית';
// the set's general review chapter: the last real chapter of a wizard-built set (defChapters names it 'חזרה כללית') – else -1
function revChapter(set){ const C=Array.isArray(set&&set.chapters)?set.chapters:[]; return C.length>1&&String((C[C.length-1]||{}).title||'').trim()===REV_TITLE?C.length-1:-1; }
// how many review questions a new topic gets: the review chapter's own share of a topic (its questions ÷ the set's topics), 2–4
function revPer(set){ const ri=revChapter(set); if(ri<0) return 0; const n=(set.questions||[]).filter(q=>q&&q.lvl!==2&&q.ch===ri).length,
  T=Math.max(1,(set.topics||[]).length||((set.chapters[ri]||{}).topics||[]).length); return Math.max(2,Math.min(4,Math.round(n/T)||2)); }
function chRemap(h, set){ const L=Array.isArray(set&&set.chMap)?set.chMap:[]; if(!h||!Number.isInteger(h.ch)||h.ch<0||!L.length) return false;
  const t0=+h.cn||+h.at||0; let ch=h.ch, cn=+h.cn||0, did=false;
  L.slice().sort((a,b)=>(+a.at||0)-(+b.at||0)).forEach(e=>{ if(!e||!(+e.at>t0)||!Array.isArray(e.m)) return;
    if(ch>=0){ const x=e.m[ch]; ch=Number.isInteger(x)?x:-1; } cn=Math.max(cn,+e.at); did=true; });
  if(!did) return false; h.ch=ch; h.cn=cn; return true; }
/* One change of a set's chapters (the server's update and the phone's own removal share it): del – chapter numbers to remove; add –
   new chapters [{title, topics, qs}], put before the general review chapter (at the end when there is none); at – the time (set.chMap
   and the new chapters' `nu`, the map's "חדש"). The review chapter loses the questions only about a removed chapter's topics, and
   takes the new topics. Removed questions (both levels) come back in `gone` (their per-question memory goes too). Changes `set`. */
function chapterChange(set, o){
  const C=set.chapters, n=C.length, del=new Set((o.del||[]).filter(i=>Number.isInteger(i)&&i>=0&&i<n)), add=o.add||[];
  const rv=revChapter(set), rev=rv>=0&&!del.has(rv)?rv:-1, order=[];
  for(let i=0;i<n;i++) if(!del.has(i)&&i!==rev) order.push(i);
  const map=Array(n).fill(-1); order.forEach((i,k)=>{ map[i]=k; }); if(rev>=0) map[rev]=order.length+add.length;
  const removed=[...del].sort((a,b)=>a-b).map(i=>String((C[i]||{}).title||'')), newT=add.flatMap(a=>a.topics||[]);
  const kept=new Set([...order.flatMap(i=>C[i].topics||[]), ...newT]), delT=new Set([...del].flatMap(i=>C[i].topics||[]).filter(t=>!kept.has(t)));
  const gone=[], keepQ=q=>{ if(!q||q.ch==null) return true; if(del.has(q.ch)||(q.ch===rev&&q.topic&&delT.has(q.topic))){ gone.push(q); return false; } return true; };
  const re=q=>q&&Number.isInteger(q.ch)&&q.ch>=0&&q.ch<n?{...q,ch:map[q.ch]}:q;
  set.questions=set.questions.filter(keepQ).map(re); if(Array.isArray(set.qs2)) set.qs2=set.qs2.filter(keepQ).map(re);
  const NC=order.map(i=>C[i]), a0=NC.length;
  add.forEach((a,k)=>{ NC.push({title:String(a.title).slice(0,80), topics:a.topics, count:a.qs.length, ...(o.at?{nu:o.at}:{})}); set.questions.push(...a.qs.map(q=>({...q,ch:a0+k}))); });
  if(rev>=0){ const R={...C[rev]}; R.topics=[...new Set([...(R.topics||[]).filter(t=>!delT.has(t)), ...newT])]; R.count=set.questions.filter(q=>q&&q.lvl!==2&&q.ch===map[rev]).length; NC.push(R); }
  if(add.length){ const u=uniqTitles(NC.map(c=>c.title)); for(let k=a0;k<a0+add.length;k++) NC[k].title=u[k]; }   // a new chapter never shares a name with another (11.12) – the old ones keep theirs
  set.chapters=NC;
  set.topics=[...new Set([...(set.topics||[]).filter(t=>!delT.has(t)), ...newT])];
  if(map.some((x,i)=>x!==i)) set.chMap=[...(Array.isArray(set.chMap)?set.chMap:[]), {at:o.at||Date.now(), m:map}].slice(-30);
  return {map, gone, removed};
}
async function updateSet(U, base, askB, env={}){
  const P=env.progress||(()=>{}), gi=gradeIx(base.grade), subject=String(base.subject||'').replace(/^🎯\s*/,'');
  const BQ=(Array.isArray(base.questions)?base.questions:[]).filter(q=>q&&q.lvl!==2), BC=Array.isArray(base.chapters)?base.chapters:[];
  P('scan','run');
  const profile=U.files ? ((await askB('scan', {ctx:aiCtx(gi, subject, [...U.topics, ...(base.topics||[])]), text:''})) || SCAN_NONE) : SCAN_NONE;
  // the set's own scope (its material) and what the new pages hold – both, the set's first (≤ 10 topics in all)
  const s0=cleanScope(base.scope), scope=cleanScope([...s0, ...cleanScope(profile.scope).filter(x=>!s0.some(y=>y.topic===x.topic))]);
  P('scan','done', U.files?`נמצאו ${(profile.detected_topics||[]).length} נושאים בדפים`:'');
  const units=updUnits(U), out=[], left={topics:[], more:[]}; let stopped=null, all=BQ.slice(), added=0;
  const ctxFor=tp=>aiCtx(gi, subject, [...new Set([...tp, ...U.topics, ...(base.topics||[])])], scope.length?{scope}:{});
  const keyOf=q=>tkey(q.question);
  P('gen','run');
  for(let k=0;k<units.length;k++){
    const u=units[k], label=u.kind==='new'?u.topic:String((BC[u.ch]||{}).title||'');
    if(stopped){ if(u.kind==='new') left.topics.push(u.topic); else if(u.kind==='more') left.more.push({ch:u.ch, n:u.n}); continue; }   // the review questions come again with the topics
    const newDone=out.filter(x=>x.kind==='new'&&x.qs.length).map(x=>x.topic);
    if(u.kind==='rev'&&!newDone.length) continue;                                    // no new chapter went in: nothing to review
    if(env.afford && !(await env.afford(k, u))){ stopped='cap'; k--; continue; }     // not started: this unit and the rest are left
    P('gen','run',`${k+1} מתוך ${units.length}: ${label}`);
    try{
      const ci=u.kind==='new'?BC.length+added:u.ch, tp=u.kind==='new'?[u.topic]:u.kind==='rev'?newDone:((BC[u.ch]&&Array.isArray(BC[u.ch].topics)&&BC[u.ch].topics.length)?BC[u.ch].topics:(base.topics||[]).slice(0,20));
      const context=u.kind!=='new'?BQ.filter(q=>(q.ch??0)===u.ch):[], ctx=ctxFor(tp);
      const avoid=[...context, ...all.filter(q=>!context.includes(q))].map(q=>q.question).slice(0,120).reverse();
      const g=await genChapter(askB, ctx, {ci, n:Math.max(ci+1, BC.length+(U.topics||[]).length), title:label, topics:tp, quota:distribute(u.n, tp),
        avoid, styles:profile.styles, difficulty:profile.difficulty, seed:all.length+k*100+1});
      const have=new Set(all.map(keyOf));
      let qs=g.qs.filter(q=>!have.has(keyOf(q))).map(q=>({...q, ch:ci}));
      if(qs.length){
        qs=await picturePass(qs, ctx, askB, null, q=>needsPic(q));
        const qa=await qaSet(qs, ctx, askB, {context, onProgress:t=>P('qa','run',`${label}: ${t}`)});
        qs=qa.questions.map(q=>({...q, ch:ci}));
        out.push({...u, ci, qs, qa:{checked:qa.checked, passed:qa.passed, fixed:qa.fixed, dropped:qa.dropped}});
      } else out.push({...u, ci, qs:[], qa:{checked:0, passed:0, fixed:0, dropped:0}});
      if(u.kind==='new') added++;
      all=all.concat(qs);
    }catch(e){
      if(!(e && UPD_CAP.has(e.code||(e.details&&e.details.reason)||e.message))) throw e;
      stopped='cap'; k--;                                                      // this unit is dropped whole – it goes to `left` too
    }
  }
  P('gen','done',`${out.reduce((a,x)=>a+x.qs.length,0)} שאלות חדשות`); P('qa','done','');
  return {units:out, left, stopped, scope, profile};
}

/* Notifications – when a message may reach a phone (docs/notifications-plan.md §2, the owner's decisions 4.12): Israel time,
   07:30–20:30 only, never on Shabbat or a holiday (from the Hebrew calendar – Intl's 'hebrew', no fixed table); a kid's reminder
   also only Sunday–Thursday. The same code on the server (the parent's push) and on the kid's phone (its local reminders). */
const IL_TZ='Asia/Jerusalem', PUSH_WIN=[7*60+30, 20*60+30];
const IL_FMT={};
function ilFmt(k,o){ return IL_FMT[k]||(IL_FMT[k]=new Intl.DateTimeFormat(k==='he'?'en-u-ca-hebrew':'en-US',{timeZone:IL_TZ,...o})); }
// an instant in Israel: {y, m, d, wd (0 = Sunday), min (minutes since midnight), day: "YYYY-MM-DD"}
function ilAt(t){
  const P={}; for(const x of ilFmt('g',{year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t))) P[x.type]=x.value;
  return {y:+P.year, m:+P.month, d:+P.day, wd:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(P.weekday), min:(+P.hour%24)*60+(+P.minute), day:`${P.year}-${P.month}-${P.day}`};
}
// a holiday in Israel (the day itself; its eve is a weekday like any other): Rosh Hashana (two days), Yom Kippur,
// Sukkot and Shemini Atzeret, Pesach's first and seventh day, Shavuot
const IL_HOLY={Tishri:[1,2,10,15,22], Nisan:[15,21], Sivan:[6]};
function heHoliday(t){
  const P={}; for(const x of ilFmt('he',{month:'long',day:'numeric'}).formatToParts(new Date(t))) P[x.type]=x.value;
  return (IL_HOLY[P.month]||[]).includes(+P.day);
}
// why a message may not go now ('' = it may): 'night' | 'shabbat' | 'holiday' | 'weekday' (a kid: Friday – only Sun–Thu)
function pushQuiet(t, who){
  const a=ilAt(t);
  if(a.min<PUSH_WIN[0]||a.min>=PUSH_WIN[1]) return 'night';
  if(a.wd===6) return 'shabbat';
  if(who==='kid'&&a.wd===5) return 'weekday';
  if(heHoliday(t)) return 'holiday';
  return '';
}
// the first moment from t when a message may go (t itself when it may) – the morning's 07:30 of the next open day
function pushNextOpen(t, who){
  if(!pushQuiet(t, who)) return t;
  let x=t;
  for(let i=0;i<14*48;i++){          // half-hour steps, two weeks at most (Rosh Hashana + Shabbat is three days)
    const a=ilAt(x), at=a.min<PUSH_WIN[0]?PUSH_WIN[0]:null;
    // jump to this day's 07:30 if before it, else to the next day's 07:30
    x = at!==null ? x+(at-a.min)*60e3 : x+(24*60-a.min+PUSH_WIN[0])*60e3;
    x=Math.round(x/60e3)*60e3;
    const b=ilAt(x); if(b.min!==PUSH_WIN[0]) x+= (PUSH_WIN[0]-b.min)*60e3;   // a summer / winter clock change on the way
    if(!pushQuiet(x, who)) return x;
  }
  return x;
}

if(typeof module!=='undefined' && module.exports) module.exports={wordHits, vNorm, GRADES, MAX_GRADE, gradeIx, otherName, aiSubj, SN_APP, snameBuild, chParts, uniqTitles, partTitle, SN_MAX, snameFrom, cleanSname, matOnly, aiCtx, cleanScope, setAiCtx, mathIso, mathIsoQ, pairSp, qSend, isPool, genChapter, poolPick, distribute, tooNew, cleanScene, sceneFix, txBad, txW, txEm, txX, txBox, cleanShape, sceneShape, SHAPE_KEYS, SHAPE_E, clean, words, needsPic,
  picturePass, codeChecks, qaSet, noPic, needOpts, PIC_CH, tkey, buildSet, explainPass, cleanExpAI, EXP_PER_CALL, updateSet, updUnits, UPD_CAP, revChapter, revPer, chRemap, chapterChange, REV_TITLE, ilAt, heHoliday, pushQuiet, pushNextOpen, PUSH_WIN};

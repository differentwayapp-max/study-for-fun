// functions/ai-retry.js: a 429 / 529 / 5xx / dropped connection is tried again inside one AI call (≤ 3 tries, retry-after capped,
// only while the call is young); a slow answer, a 400 / 401 and the third failure are not.
const { aiCall, aiRetryable, aiWaitMs, AI_TRIES } = require('../../functions/ai-retry.js');
let ok = 0, bad = 0;
const check = (c, m) => { if (c) { ok++; console.log('✓', m); } else { bad++; console.log('✗', m); } };
const err = (status, extra = {}) => Object.assign(new Error('x' + status), { status }, extra);
(async () => {
  check(aiRetryable(err(429)) && aiRetryable(err(529)) && aiRetryable(err(503)) && aiRetryable(Object.assign(new Error(), { name: 'APIConnectionError' })), 'retryable: 429 / 529 / 503 / dropped connection');
  check(!aiRetryable(err(400)) && !aiRetryable(err(401)) && !aiRetryable(Object.assign(new Error(), { aiSlow: true })) && !aiRetryable(Object.assign(new Error(), { name: 'APIConnectionTimeoutError' })), 'not retryable: 400 / 401 / slow / timeout');
  check(aiWaitMs(err(429, { headers: new Map([['retry-after', '3']]) }), 0) === 3000, 'retry-after 3 → 3 s');
  check(aiWaitMs(err(429, { headers: { 'retry-after': '120' } }), 0) === 20000, 'retry-after 120 → capped at 20 s');
  check(aiWaitMs(err(529), 0, () => 0.5) === 2000 && aiWaitMs(err(529), 1, () => 0.5) === 6000, 'no header: 2 s, then 6 s');
  // a 529 then an answer
  let t = 0, waits = [], calls = 0;
  const opt = { now: () => t, sleep: ms => { waits.push(ms); t += ms; }, rnd: () => 0.5 };
  let r = await aiCall(i => { calls++; if (i === 0) throw err(529); return 'ok'; }, opt);
  check(r === 'ok' && calls === 2 && waits[0] === 2000, '529 then an answer: 2 calls, one wait of 2 s');
  // always 429 → AI_TRIES calls, the last error thrown
  calls = 0; waits = []; t = 0;
  try { await aiCall(() => { calls++; throw err(429); }, opt); check(false, 'always 429 throws'); }
  catch (e) { check(e.status === 429 && calls === AI_TRIES, `always 429: ${AI_TRIES} calls, then the error`); }
  // a 400 → never again
  calls = 0;
  try { await aiCall(() => { calls++; throw err(400); }, opt); } catch (e) { check(calls === 1, '400: one call only'); }
  // the call is already old (the first try took 89 s) → no retry
  calls = 0; t = 0;
  try { await aiCall(() => { calls++; t += 89000; throw err(529); }, opt); } catch (e) { check(calls === 1, 'an old call (89 s) is not tried again'); }
  // the code uses it
  const src = require('fs').readFileSync(__dirname + '/../../functions/index.js', 'utf8');
  check(/require\('\.\/ai-retry'\)\.aiCall\(/.test(src) && /maxRetries: 0/.test(src), 'ask() goes through aiCall (the SDK itself still retries nothing)');
  console.log(`\n${ok} ✓  ${bad} ✗`); process.exit(bad ? 1 : 0);
})();

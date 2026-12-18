/* A short retry inside one AI call, for the launch day: Anthropic answers 429 (rate limit) or 529 (overloaded) / 5xx at once,
   and before this the whole Cloud Tasks attempt was used up on it (4 attempts, 30–300 s apart). Here: at most AI_TRIES tries
   of the same request, waiting what the answer's retry-after says (capped) or 2 s / 6 s with jitter, and only while the call is
   young (AI_RETRY_WINDOW_MS since it started) – so one call never runs past its own timeout. Nothing is billed for a refused
   request, so the reservation made before the call stays as it is and is settled once, after the last try.
   A slow answer (our own timeout) is never tried again here: it may have been billed. */
const AI_TRIES = 3, AI_RETRY_WINDOW_MS = 90 * 1000, AI_WAIT_MAX_MS = 20 * 1000;
const RETRY_STATUS = new Set([429, 500, 502, 503, 504, 529]);
function aiRetryable(e) {
  if (!e || e.aiSlow) return false;
  if (e.name === 'APIConnectionTimeoutError') return false;
  if (e.name === 'APIConnectionError') return true;             // the connection dropped before an answer
  return typeof e.status === 'number' && RETRY_STATUS.has(e.status);
}
function aiWaitMs(e, i, rnd = Math.random) {
  let h = null;
  try { h = e && e.headers && (typeof e.headers.get === 'function' ? e.headers.get('retry-after') : e.headers['retry-after']); } catch (_) {}
  const s = Number(h);
  if (h != null && isFinite(s) && s >= 0) return Math.min(AI_WAIT_MAX_MS, Math.round(s * 1000));
  const base = i === 0 ? 2000 : 6000;
  return Math.round(base * (0.75 + rnd() * 0.5));
}
// run fn(tryNo) until it answers, a non-retryable error, AI_TRIES, or the window is over; onRetry(e, waitMs, tryNo) for the log
async function aiCall(fn, { now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)), onRetry = () => {}, rnd } = {}) {
  const t0 = now();
  for (let i = 0; ; i++) {
    try { return await fn(i); }
    catch (e) {
      if (i + 1 >= AI_TRIES || !aiRetryable(e)) throw e;
      const w = aiWaitMs(e, i, rnd);
      if (now() - t0 + w > AI_RETRY_WINDOW_MS) throw e;
      onRetry(e, w, i + 1);
      await sleep(w);
    }
  }
}
module.exports = { aiCall, aiRetryable, aiWaitMs, AI_TRIES, AI_RETRY_WINDOW_MS, AI_WAIT_MAX_MS };

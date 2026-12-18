/**
 * #138 (Math Gym #239) Perf_Log: how long "Next question" takes in Practice with teacher.
 * The student's page says how long Next took and which way the question came:
 *   peek   = shown at once from the prefetched question (the save / key came after)
 *   server = Next waited for the server's answer (no prefetch yet)
 * Each server call of a session adds its time and the time it waited for the script lock. Rows are timing only (no answers,
 * no names): date, role, fn, ms, lock_ms, path, session. They gather in the script cache and are written 25 at a time by a call
 * that already holds the lock; the tab keeps the last 5 000 rows. The student's last Next shows on the teacher's Control.
 */
var PERF_BUF_KEY_ = 'sml_perf_buf', PERF_FLUSH_N_ = 25, PERF_KEEP_ = 5000, PERF_PATHS_ = { peek: 1, server: 1 };
function perfLog_(row) {
  try {
    var c = CacheService.getScriptCache(), b = []; try { b = JSON.parse(c.get(PERF_BUF_KEY_) || '[]'); } catch (e) { b = []; }
    b.push({ date: nowIso_(), role: String(row.role || ''), fn: String(row.fn || '').slice(0, 30), ms: Math.round(Number(row.ms) || 0),
             lock_ms: Math.round(Number(row.lock_ms) || 0), path: String(row.path || '').slice(0, 30), session: String(row.session || '').slice(0, 40) });
    if (b.length > 200) b = b.slice(-200);
    if (b.length >= PERF_FLUSH_N_ && _inLock) { c.remove(PERF_BUF_KEY_); perfWrite_(b); } else c.put(PERF_BUF_KEY_, JSON.stringify(b), 21600);
  } catch (e) { console.warn('perf log: ' + e); }
}
function perfWrite_(rows) {
  try {
    if (!hasTab_('Perf_Log')) return;
    appendObjects_('Perf_Log', rows);
    var sh = sheet_('Perf_Log'), n = sh.getLastRow() - 1;
    if (n > PERF_KEEP_ + 500) { sh.deleteRows(2, n - PERF_KEEP_); tabChanged_('Perf_Log'); }   // keep the last 5 000 rows
  } catch (e) { console.warn('perf write: ' + e); }
}
/** Student page (fire and forget, no lock): how long Next took → Perf_Log + the teacher's Control ("Next took 2.1 s"). */
function pwtPerfNote(code, sid, d) {
  var st = requireStudent_(code); d = d || {};
  var ms = Math.max(0, Math.min(600000, Math.round(Number(d.ms) || 0))), key = Math.max(0, Math.min(600000, Math.round(Number(d.key_ms) || 0)));
  var path = PERF_PATHS_[String(d.path)] ? String(d.path) : 'other';
  perfLog_({ role: 'page', fn: 'next', ms: ms, lock_ms: 0, path: path + (key ? ' · key ' + key : ''), session: String(sid || '') });
  try { CacheService.getScriptCache().put('pwt_nx_' + String(sid), JSON.stringify({ ms: ms, key_ms: key, path: path, at: nowIso_().slice(11, 16), code: normCode_(st.student_code) }), 3600); } catch (e) {}
  return { ok: true };
}
/** For Control: the student's last Next in this session, or null. */
function pwtNextPerf_(sid) {
  try { var v = CacheService.getScriptCache().get('pwt_nx_' + String(sid)); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
/** Inside a lock: write the gathered rows when there are 25 or more. */
function perfFlushIf_() {
  try {
    var c = CacheService.getScriptCache(), b = JSON.parse(c.get(PERF_BUF_KEY_) || '[]');
    if (b.length >= PERF_FLUSH_N_ && _inLock) { c.remove(PERF_BUF_KEY_); perfWrite_(b); }
  } catch (e) { console.warn('perf flush: ' + e); }
}

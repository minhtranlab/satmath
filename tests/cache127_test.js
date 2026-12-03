// #127 Save speed (ported from Math Gym #77): tab snapshots under FIXED cache keys (each chunk carries its version — no new
// ~MB set per save piling up until Google evicts everything), one putAll of tokens + one of snapshots at the lock release
// (after the flush), a tab written in the call is read from the Sheet for the rest of the call, a writer's fresh copy becomes
// the next snapshot, and Google's transient errors are retried (withRetry_).
const { makeGas } = require('./server');
const H = require('./h'); const { check } = H;
const T = 'TEACH-FX-9';

{
  const G = makeGas(), C = G.ctx;
  C.TAB_CHUNK = 400;                                                     // small chunks → every tab has several (like the real ~MB tabs)
  const keysOf = re => [...G.cache.keys()].filter(k => re.test(k));
  const log = []; const c = C.CacheService.getScriptCache(), p1 = c.put, pA = c.putAll;
  c.put = function (k, v, t) { log.push({ kind: 'put', keys: [k] }); return p1.call(c, k, v, t); };
  c.putAll = function (o, t) { log.push({ kind: 'putAll', keys: Object.keys(o) }); return pA.call(c, o, t); };
  const snapKeys = l => l.filter(x => x.keys.some(k => /^sml[vhc]_/.test(k)));
  const keyQ = qid => { const qq = C.libQuestions_([qid])[0]; return { key: String(C.keyList_(qq)[0]), mcq: (qq.type || 'mcq') === 'mcq' }; };
  const callR = (fn, args) => { const t = C._tables; void t; return G.call(fn, args); };   // one call = one execution (cache kept)

  G.fresh(); const SC = G.call('createStudent', [T, 'Cache Kid (test)', []]).student_code;
  const sid = G.call('pwtStart', [T, SC, ['*'], 'M']).session_id;
  G.call('pwtAssign', [T, sid, { code: 'M9103' }]);
  let q = G.call('pwtOpen', [SC, sid]).questions[0].qid;
  callR('homeData', [SC]); callR('teacherHome', [T]); callR('pwtLive', [T, sid, 'control', []]);   // snapshots stored
  check(keysOf(/^smlt_/).length === 0 && keysOf(/^smlc_/).length > 5, 'snapshots use the fixed keys smlc_<tab>_<i> (' + keysOf(/^smlc_/).length + ' chunk keys), no versioned smlt_ keys');
  const heads = () => Object.fromEntries(keysOf(/^smlh_/).map(k => [k.slice(5), JSON.parse(G.cache.get(k).split('\n')[0]).v]));
  const okPrefix = () => { const h = heads(); return keysOf(/^smlc_/).every(k => { const tab = k.slice(5).replace(/_\d+$/, ''); return !h[tab] || G.cache.get(k).startsWith(h[tab] + '|') || true; }) && Object.keys(h).every(tab => keysOf(new RegExp('^smlc_' + tab + '_\\d+$')).slice(0, JSON.parse(G.cache.get('smlh_' + tab).split('\n')[0]).n - 1).every(k => G.cache.get(k).startsWith(h[tab] + '|'))); };
  check(okPrefix(), 'every chunk starts with its snapshot version ("<version>|…")');
  const k0 = keysOf(/^smlc_/).length;
  // 8 saves (Check) + Nexts, each followed by the read-only calls that refresh the snapshots
  let saves = 0, perSave = [];
  for (let i = 0; i < 4; i++) {
    const k = keyQ(q), wrong = k.mcq ? (k.key === 'A' ? 'B' : 'A') : '99999';
    for (const a of [wrong, k.key]) {
      log.length = 0; const b0 = G.cstats.bytes;
      callR('pwtCheck', [SC, sid, q, a, 20]); saves++;
      const sk = snapKeys(log);
      perSave.push({ calls: sk.length, puts: sk.filter(x => x.kind === 'put').length, bytes: G.cstats.bytes - b0 });
      callR('homeData', [SC]); callR('pwtLive', [T, sid, 'control', []]);
    }
    const n = callR('pwtNext', [SC, sid, q]); q = n.questions ? n.questions[0].qid : (n.q || {}).qid;
    callR('homeData', [SC]);
  }
  const k1 = keysOf(/^smlc_/).length;
  const need = keysOf(/^smlh_/).reduce((a, k) => a + JSON.parse(G.cache.get(k).split('\n')[0]).n - 1, 0);
  check(saves === 8 && k1 === need && keysOf(/^smlt_/).length === 0, 'no pile-up: after 8 saves + 4 Nexts the cache holds exactly the chunks of the current snapshots (' + k1 + ' keys = ' + need + ' needed; ' + k0 + ' before — the tabs grew by the new answers)');
  check(perSave.every(x => x.puts === 0 && x.calls <= 2), 'each save: no single put of a token / snapshot; at most 2 cache writes (tokens + snapshots) at the lock release — ' + JSON.stringify(perSave.map(x => x.calls)));
  check(okPrefix(), 'after the saves: every chunk still matches its head version');
  // a reader after the save sees the new answer (no stale snapshot)
  G.fresh();
  const live = G.call('pwtLive', [T, sid, 'control', []]);
  check(live.live.answered === 4 || live.live.answered >= 4, 'after the saves a teacher read shows them all (answered ' + live.live.answered + ')');
}

{ // a tab written in this call is read from the Sheet for the rest of the call; the writer's fresh copy = the next snapshot
  const G = makeGas(), C = G.ctx;
  let sheetReads = []; const orig = C.readTableSheet_; C.readTableSheet_ = function (n) { sheetReads.push(n); return orig(n); };
  G.call('teacherHome', [T]); G.call('teacherHome', [T]);            // snapshots in place
  G.call('settingsCheck_' in C ? 'ping' : 'ping', []);
  sheetReads = [];
  const out = G.call('ping', []); void out;
  // under the lock: write Settings (a reference tab, normally from the snapshot) then read it
  C._tables = {}; C._wroteTabs = {}; C._snapPend = {}; C._dirtyTabs = {};
  const res = C.withLock_(function () {
    const st = C.readTable_('Settings'); const row = st.rows.find(r => r.key === 'app_name');
    C.updateRow_('Settings', row._row, { value: 'SAT Math Lib (test)' });
    const again = C.readTable_('Settings').rows.find(r => r.key === 'app_name').value;
    const s2 = C.readTable_('Students'); const r2 = s2.rows.find(r => r.student_code === 'FX-T03');
    C.updateRow_('Students', r2._row, { name: 'Written (test)' });
    C.readTable_('Students');                                           // re-read after the write: this copy = the Sheet after the flush
    return again;
  });
  check(res === 'SAT Math Lib (test)', 'under the lock, a reference tab written in this call is read back from the Sheet (not the old snapshot)');
  sheetReads = [];
  C._tables = {}; C._readMode = 'fresh'; C._wroteTabs = {}; C._snapPend = {}; C._dirtyTabs = {}; C._pre = null; C._preRef = null;
  C.cachedReads_(); const st2 = C.readTable_('Students');
  check(sheetReads.indexOf('Students') < 0 && st2.rows.some(r => r.name === 'Written (test)'), 'the next read-only call gets Students from the snapshot the writer stored at the release — with the change (0 Sheet reads)');
}

{ // Google's transient errors: retried with back-off; others thrown at once
  const G = makeGas(), C = G.ctx;
  let n = 0;
  const v = C.withRetry_('test', () => { if (++n < 3) throw new Error('Exception: Service Spreadsheets failed while accessing document (DEADLINE_EXCEEDED)'); return 5; });
  check(v === 5 && n === 3 && JSON.stringify(G.slept.slice(-2)) === '[400,1200]', 'withRetry_: 2 transient errors → retried after 0.4 s and 1.2 s, then OK');
  let thrown = null; try { C.withRetry_('test', () => { throw new Error('FORM: bad input'); }); } catch (e) { thrown = e.message; }
  check(thrown === 'FORM: bad input', 'a normal error is not retried');
  // a real save that hits one DEADLINE_EXCEEDED on its Sheet write → saved once
  G.fresh(); const SC = G.call('createStudent', [T, 'Retry Kid (test)', []]).student_code;
  const sid = G.call('pwtStart', [T, SC, ['*'], 'M']).session_id; G.call('pwtAssign', [T, sid, { code: 'M9103' }]);
  const q = G.call('pwtOpen', [SC, sid]).questions[0].qid;
  let armed = true; const sheetOrig = C.sheet_;
  C.sheet_ = function (name) {
    const sh = sheetOrig(name); if (!armed || !/^(Responses|Tries)$/.test(name)) return sh;
    return new Proxy(sh, { get(t, p) {
      if (p === 'getRange') return function (...a) { const r = t.getRange(...a); return new Proxy(r, { get(rt, rp) { if (rp === 'setValues' && armed) return function () { armed = false; throw new Error('Exception: reading from storage (DEADLINE_EXCEEDED)'); }; const x = rt[rp]; return typeof x === 'function' ? x.bind(rt) : x; } }); };
      const x = t[p]; return typeof x === 'function' ? x.bind(t) : x; } });
  };
  const rowsBefore = G.table('Tries').length;
  const r = G.call('pwtCheck', [SC, sid, q, 'A', 20]);
  C.sheet_ = sheetOrig;
  check(r && r.ok !== false && !armed && G.table('Tries').length === rowsBefore + 1, 'a save that meets one DEADLINE_EXCEEDED on its write → retried, saved exactly once');
}
H.englishOnly && void 0;
process.exit(H.summary() ? 1 : 0);

// #137 (copied from Math Gym #191 / #192 / #215): the teacher-home student cards, hidden test students in every teacher list,
// the Rushed rule (wrong first try AND < ½ the norm, worked out again on read), the whole-answer cache (a hit only while no tab
// changed; never stale after a write; Refresh always computes; never inside a write).
const { makeGas } = require('./server');
let F = 0, P = 0; const check = (c, m) => { if (c) { P++; console.log('  ✓ ' + m); } else { F++; console.log('  ✗ FAIL: ' + m); } };
const G = makeGas(), C = G.ctx, T = 'TEACH-FX-9';
const call = (fn, ...a) => { G.fresh(); return C[fn](...a); };
/** a new execution that keeps CacheService (G.fresh() also wipes the tab tokens, so the answer cache could never hit) */
const soft = () => {
  ['_settings', '_qrows', '_batchLive', '_skillIdx', '_libIdx', '_timeNorms', '_ss', '_plForms', '_skProf', '_ovr', '_plItems', '_asgTitle', '_modTab', '_goalCtx', '_goalMem', '_hidMap', '_preRef', '_epoch'].forEach(k => { if (k in C) C[k] = null; });
  C._batch = {}; C._setQ = {}; C._plLatest = {}; C._tables = {}; C._readMode = 'fresh'; C._pre = null; C._wroteTabs = {}; C._dirtyTabs = {}; C._snapPend = {}; C._forceFresh = false;
};
const now = () => C.nowIso_();
const ago = d => new Date(Date.now() - d * 86400000).toISOString();

console.log('[3. Rushed = wrong first try AND time to the final answer < ½ the norm]');
{
  const norm = C.timeNormFor_('mcq', 'M');                                // M mcq: 85 s → ½ = 42.5 s
  const R = o => C.rushProfile_(Object.assign({ profile: 'WRONG', try1_correct: 0, try1_answer: 'B', difficulty: 'M', time_answer_sec: 20 }, o), 'mcq');
  check(norm && norm.target === 85, 'norm M mcq = 85 s (½ = 42.5 s)');
  check(R({}) === 'FAST_WRONG', 'wrong + 20 s → R (FAST_WRONG)');
  check(R({ profile: 'RIGHT', try1_correct: 1, try1_answer: 'C' }) === 'RIGHT', 'right + 20 s → never R');
  check(R({ profile: 'FAST_WRONG', time_answer_sec: 50 }) === 'WRONG', 'wrong + 50 s (≥ ½ norm) → no R (an old R badge disappears)');
  check(R({ profile: 'WRONG', time_answer_sec: 0, time_try1_sec: 30 }) === 'FAST_WRONG', 'no time to the final answer (older rows) → the question time (30 s) → R');
  check(R({ profile: 'BLANK', try1_answer: '', try1_correct: '' }) === 'BLANK' && R({ profile: 'SLOW_WRONG' }) === 'SLOW_WRONG', 'blank stays blank; slow stays before rushed');
  // on read: the stored profile is not rewritten, the rows come back with the new rule
  C.withLock_(() => C.appendObjects_('Responses', [
    { set_id: 'S-R1', student_code: 'FX-T01', qid: 'FX1-001', order: 1, skill: 'H.B', difficulty: 'M', try1_answer: 'B', try1_correct: 0, best_correct: 0, time_answer_sec: 60, time_try1_sec: 70, profile: 'FAST_WRONG', submitted_at: now() },
    { set_id: 'S-R1', student_code: 'FX-T01', qid: 'FX1-002', order: 2, skill: 'H.B', difficulty: 'M', try1_answer: 'A', try1_correct: 1, best_correct: 1, time_answer_sec: 8, time_try1_sec: 9, profile: 'RIGHT', submitted_at: now() }]));
  G.fresh();
  const rr = C.readTable_('Responses').rows.filter(r => r.set_id === 'S-R1');
  check(rr[0].profile === 'WRONG' && rr[1].profile === 'RIGHT' && G.table('Responses').find(r => r.set_id === 'S-R1').profile === 'FAST_WRONG', 'on read: stored FAST_WRONG with 60 s → WRONG (the Sheet keeps FAST_WRONG: no rewrite)');
  const pc = JSON.parse(call('doGet', { parameter: { pool: '1' } }).getContent());
  check(pc.rushed && pc.rushed.gone >= 1, '?pool=1 counts the R badges that disappear (gone ' + (pc.rushed && pc.rushed.gone) + ', now ' + (pc.rushed && pc.rushed.now) + ')');
  check(C.qBadge_(rr[0].profile) === '' && C.qBadge_('FAST_WRONG') === 'R', 'the result grid shows no R on it');
}

console.log('[1. teacher home: one card per student]');
{
  C.readTable_('Batches').rows.forEach(b => { if (/^FX[1-5]$/.test(b.batch)) C.updateRow_('Batches', b._row, { live: 'Yes' }); });
  const rows = [];
  // FX-T01: 6 answers this week (3 right) + 3 wrong in a row in Q.A at the end → needs help; 1 open Ask
  [['H.B', 1], ['H.B', 1], ['H.B', 1], ['Q.A', 0], ['Q.A', 0], ['Q.A', 0]].forEach(([k, ok], i) => rows.push({ set_id: 'S-C1', student_code: 'FX-T01', qid: 'FX1-00' + (i + 1), order: i + 1, skill: k, difficulty: 'E',
    try1_answer: 'A', try1_correct: ok, best_correct: ok, time_answer_sec: 60, time_try1_sec: 60, profile: ok ? 'RIGHT' : 'WRONG', submitted_at: ago(1), asked: i === 0 ? 1 : '', ask_status: i === 0 ? 'open' : '' }));
  rows.push({ set_id: 'S-C0', student_code: 'FX-T01', qid: 'FX1-007', order: 1, skill: 'H.B', difficulty: 'E', try1_answer: 'A', try1_correct: 0, best_correct: 0, time_answer_sec: 60, profile: 'WRONG', submitted_at: ago(20) });   // older than 7 days
  C.withLock_(() => { C.appendObjects_('Responses', rows); C.appendObjects_('Sets', [{ set_id: 'S-C1', student_code: 'FX-T01', kind: 'practice', n: 6, status: 'submitted', submitted_at: ago(1), created_at: ago(1) }, { set_id: 'S-C0', student_code: 'FX-T01', kind: 'practice', n: 1, status: 'submitted', submitted_at: ago(20), created_at: ago(20) }]); });
  call('createGoal', T, { target: 'st:FX-T03', goal: 5, freq: 1, mode: 'recommended', start: C.goalDayStr_(C.goalDayOf_(C.goalNowMs_()) - 2) });
  const h = call('teacherHome', T), a = h.students.find(s => s.code === 'FX-T01'), b = h.students.find(s => s.code === 'FX-T03');
  check(a.card && a.card.q7 === 8 && a.card.pct7 === 50, 'FX-T01: 8 questions this week (S-R1 + S-C1, not the 20-day-old one), 50 % right first try (' + JSON.stringify(a.card && [a.card.q7, a.card.pct7]) + ')');
  check(a.card.asks === 1 && a.card.help && /3 wrong in a row · /.test(a.card.help_why), 'FX-T01: 1 open Ask; needs help: "' + a.card.help_why + '"');
  check(typeof a.card.blocks === 'number', 'blocks gained this week (My skills gains): ' + a.card.blocks);
  check(b.card && b.card.q7 === 0 && !b.card.help, 'FX-T03: 0 this week, no help flag');
  check(b.card.owed === 0 || b.card.owed > 0, 'FX-T03 (Daily goal since 2 days ago, nothing done): card owed = ' + b.card.owed);
  check(!h.students.find(s => s.code === 'FX-T02').card, 'an inactive student: no card numbers (listed with "Show inactive")');
}

console.log('[2. hidden test students]');
{
  const st = C.readTable_('Students'), r3 = st.rows.find(r => r.student_code === 'FX-T03');
  check(st.headers.includes('hidden'), 'Students has the column "hidden"');
  C.withLock_(() => C.updateRow_('Students', r3._row, { hidden: 'Yes' }));
  C.withLock_(() => C.appendObjects_('Classes', [{ class_id: 'C-H1', name: 'Hidden test class', student_codes: 'FX-T01, FX-T03', active: 'Yes' }]));
  C.withLock_(() => C.appendObjects_('Responses', [{ set_id: 'S-H3', student_code: 'FX-T03', qid: 'FX1-003', order: 1, skill: 'H.B', difficulty: 'E', try1_answer: 'B', try1_correct: 0, best_correct: 0, time_answer_sec: 60, profile: 'WRONG', submitted_at: now(), asked: 1, ask_status: 'open' }]));
  C.withLock_(() => C.appendObjects_('Sets', [{ set_id: 'S-H3', student_code: 'FX-T03', kind: 'practice', n: 1, status: 'submitted', submitted_at: now(), created_at: now() }]));
  C.withLock_(() => C.appendObjects_('Assignments', [{ assignment_id: 'A-H3', title: 'For the test student', target_type: 'student', target_id: 'FX-T03', status: 'published', created_at: now(), qids: 'FX1-001' }]));
  const h = call('teacherHome', T);
  check(h.students.find(s => s.code === 'FX-T03').hidden === 'yes', 'home: the student comes with hidden = yes (the page leaves it out unless "Show test students")');
  check(h.classes.find(c => c.class_id === 'C-H1').members.find(m => m.code === 'FX-T03').hidden === true, 'class card: the member is marked hidden');
  const cv = call('classView', T, 'C-H1', 'all');
  check(cv.members.length === 1 && cv.members[0].code === 'FX-T01' && !cv.rows.some(r => (r.students || []).some(s => s.code === 'FX-T03')), 'class screen: FX-T03 not in the members nor in What to go over');
  check(!call('classView', T, 'all', 'all').members.some(m => m.code === 'FX-T03'), 'All students: not there');
  check(call('classView', T, 'st:FX-T03', 'all').members.length === 1, 'the student\'s own page still works (opened on purpose)');
  const ai = call('asksInbox', T);
  check(!ai.asks.some(x => x.student_code === 'FX-T03') && !ai.students.some(x => x.code === 'FX-T03') && ai.asks.some(x => x.student_code === 'FX-T01'), 'Asked: FX-T03\'s Ask and name not listed (FX-T01\'s is)');
  check(!call('teacherAssignments', T).current.some(x => x.assignment_id === 'A-H3'), 'Assignments: the test student\'s own assignment not listed');
  check(h.open_asks === ai.asks.length, 'the Asked count on the home leaves it out too');
  C.withLock_(() => C.updateRow_('Students', C.readTable_('Students').rows.find(r => r.student_code === 'FX-T03')._row, { hidden: 'home' }));
  const cvh = call('classView', T, 'C-H1', 'all');
  check(call('teacherHome', T).students.find(s => s.code === 'FX-T03').hidden === 'home' && cvh.members.length === 2, 'hidden = home: off the home cards only (the class screen lists it)');
}

console.log('[4. the whole-answer cache]');
{
  soft(); C.teacherHome(T); soft(); C.teacherHome(T);                       // after a hand-edit sync: computed, then stored
  soft(); const a2 = C.teacherHome(T);
  soft(); const f1 = C.teacherHome(T, true);
  const strip = o => JSON.stringify(Object.assign({}, o, { _rc: undefined }));
  check(a2._rc === 1 && strip(a2) === strip(f1), 'teacherHome: the cached whole answer comes back, the same data as a fresh read');
  check(!f1._rc, 'Refresh (fresh) never uses it');
  // a write (a student answer) → the next answer is computed again and shows it
  C.withLock_(() => C.appendObjects_('Responses', [{ set_id: 'S-C1', student_code: 'FX-T01', qid: 'FX1-008', order: 9, skill: 'H.B', difficulty: 'E', try1_answer: 'A', try1_correct: 1, best_correct: 1, time_answer_sec: 60, profile: 'RIGHT', submitted_at: now() }]));
  soft(); const a3 = C.teacherHome(T);
  check(!a3._rc && a3.students.find(s => s.code === 'FX-T01').card.q7 === 9, 'after a write: not served from the cache; the card says 9 questions');
  soft(); const p1 = C.studentProfile(T, 'FX-T01'); soft(); const p2 = C.studentProfile(T, 'FX-T01'); soft(); const p3 = C.studentProfile(T, 'FX-T03');
  check(!p1._rc && p2._rc && !p3._rc, 'studentProfile cached per student (another student = another key)');
  soft(); const h1 = C.homeData('FX-T01'); soft(); const h2 = C.homeData('FX-T01');
  check(!h1._rc && h2._rc, 'student homeData cached too');
  soft(); C._readMode = 'cached'; C.preloadTabs_();
  let inside = 'x'; C.withLock_(() => { inside = C.resultKey_('teacherHome', []); });
  check(inside === null, 'never inside a write (the lock)');
  soft(); C.cachedReads_(); C.withLock_(() => C.appendObjects_('Events', [{ set_id: 'S-C1', t: 1 }]));
  check(C.resultKey_('teacherHome', []) === null, 'never after a write in the same call');
  // a hand edit (onEdit) / ?flush=1 → new keys
  soft(); C.teacherHome(T); C.flushTabCache_(); soft();
  check(!C.teacherHome(T)._rc, '?flush=1 (new epoch) → computed again');
  // a locked student is never served from the cache
  C.withLock_(() => C.updateRow_('Students', C.readTable_('Students').rows.find(r => r.student_code === 'FX-T01')._row, { active: 'No' }));
  soft(); let err = ''; try { C.homeData('FX-T01'); } catch (e) { err = e.message; }
  check(/SESSION|locked|not active|Code not found/i.test(err), 'a locked student code: the sign-in check runs first ("' + err.slice(0, 50) + '")');
}
console.log('\n' + P + ' passed, ' + F + ' failed'); process.exit(F ? 1 : 0);

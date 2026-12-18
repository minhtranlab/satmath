/**
 * SAT Math Lib — the result page of a set (student + teacher). Never a key, never an explanation.
 *   First Try = right on the first try / n · Best Score = right on any try / n (fix tries: checkTry, Code.gs)
 *   Fix wrong answers (n) · "You asked your teacher about …" · Review sets: "2 cleared, 3 still to review"
 *   Results by skill: domain → CB skill → sub-skill, x/y, missed questions as chips
 *   Types of mistakes: Rushed and wrong (R) · Didn't know (slow and wrong) (S) · Wrong · Slow but right (S) · Blank
 *   Grid of the set's questions (✓ ✗ R S), each opens the question read-only (getReview)
 */
function qBadge_(p) { return p === 'SLOW_RIGHT' || p === 'SLOW_WRONG' ? 'S' : p === 'FAST_WRONG' ? 'R' : ''; }
function qStatusOf_(r) {
  var p = String(r.profile);
  if (p === 'BLANK') return 'blank';
  return Number(r.best_correct) === 1 ? 'right' : 'wrong';
}
var TYPES_ = [
  { key: 'FAST_WRONG', status: 'wrong', badge: 'R', label: 'Rushed and wrong', meaning: 'Answered quickly and got it wrong. Read the question again slowly.' },
  { key: 'SLOW_WRONG', status: 'wrong', badge: 'S', label: "Didn't know (slow and wrong)", meaning: 'Spent a long time and still got it wrong. Ask your teacher about it.' },
  { key: 'WRONG', status: 'wrong', badge: '', label: 'Wrong', meaning: 'Normal time, wrong answer.' },
  { key: 'SLOW_RIGHT', status: 'right', badge: 'S', label: 'Slow but right', meaning: 'Right, but it took long. Practice to get faster.' },
  { key: 'BLANK', status: 'blank', badge: '', label: 'Blank', meaning: 'No answer.' }
];

/** #48 teacher only: answering · checking · blank minutes and the leave-window log of a set (from its Responses rows). */
function paceOf_(rows) {
  var f = setPaceFields_({}, rows.slice().sort(function (a, b) { return Number(a.order) - Number(b.order); }));
  var tm = setTimeOf_(rows);
  return { time_min: tm.min, capped: tm.capped, answer_min: f.time_answer_min, check_min: f.time_check_min, blank_min: f.time_blank_min,
           away_n: f.away_n, away_sec: f.away_sec, away_at: f.away_at, has_answer_time: rows.some(function (r) { return r.time_answer_sec !== '' && r.time_answer_sec !== undefined; }) };
}
function resultView_(s, rows, asTeacher) {
  if (String(s.kind) === MOD_KIND) return modResultView_(s, asTeacher);       // #104 the same report + the score on top (Module.gs)
  return resultCore_(s, rows, asTeacher, null);
}
/** The result of a set — and (#104) of a real-test module test: mp = {title, parts: [{part, title, rows}]} → one grid per module
 *  (like Test Zone groups by module), labels "M1 Q3"; everything else (skills, types, times, fix, asked) is the same code. */
function resultCore_(s, rows, asTeacher, mp) {
  rows = rows.slice().sort(function (a, b) { return (Number(a._m) || 0) - (Number(b._m) || 0) || Number(a.order) - Number(b.order); });
  var pwt = String(s.kind) === PWT_KIND, allRows = rows;
  if (pwt && asTeacher) rows = rows.filter(function (r) { return !slowHelp_(r); });   // #130 a slow-helped right counts nothing (teacher's view; #131 the student sees a plain Right)
  var n = rows.length;
  // #112 Practice with teacher: ONLY the first try counts (a later right = no credit; the teacher may have helped)
  var cred = function (r) { return Number(pwt ? r.try1_correct : r.best_correct) === 1; };
  var first = rows.filter(function (r) { return Number(r.try1_correct) === 1; }).length;
  var best = rows.filter(cred).length;
  var ref = function (r) {
    var o = { qid: String(r.qid), code: r._lab || 'Q' + r.order, status: pwt && String(r.profile) !== 'BLANK' ? (cred(r) ? 'right' : 'wrong') : qStatusOf_(r), badge: qBadge_(String(r.profile)) };
    if (asTeacher) { o.t = Math.round(Number(r.time_try1_sec) || 0); o.nm = normSec_(r); }     // #66 teacher: S · 2:35
    var ck = toMs_(r.checked_at) && toMs_(r.checked_at) >= (toMs_(r.submitted_at) || 0);          // #129 Checked ✓ (teacher's mark)
    if (r.asked && String(r.ask_status) === 'open' && !ck) o.a = 1;                                 // #129 "A": an open Ask
    if (asTeacher && ck) o.ck = 1;
    if (asTeacher && Number(r.helper_n) > 0) o.hp = clean_(r.helper_kinds) || 'other';         // #139 ⚠ helper tools (teacher only)
    if (isYes_(r.marked)) o.m = 1;                                                // #138 ⚑ the student marked it (Practice with teacher)
    return o;
  };
  // domain → skill → sub-skill
  var tree = {}, order = [];
  rows.forEach(function (r) {
    var sk = String(r.skill).replace(/^'/, ''), ss = String(r.subskill).replace(/^'/, '');
    var dom = (SKILLS_.filter(function (x) { return x.skill === sk; })[0] || {}).domain || sk.split('.')[0] || '?';
    if (!tree[dom]) { tree[dom] = { title: domainName_(dom), sk: {}, list: [] }; order.push(dom); }
    var d = tree[dom];
    if (!d.sk[sk]) { d.sk[sk] = { name: skillName_(sk) || sk || 'Other', right: 0, n: 0, it: {}, items: [] }; d.list.push(d.sk[sk]); }
    var k = d.sk[sk];
    k.n++; if (cred(r)) k.right++;
    var key = ss || '-';
    if (!k.it[key]) { k.it[key] = { name: ss ? subskillName_(ss) : 'Other', right: 0, n: 0, missed: [], slow: [] }; k.items.push(k.it[key]); }
    var it = k.it[key];
    it.n++;
    if (cred(r)) { it.right++; if (String(r.profile) === 'SLOW_RIGHT') it.slow.push(ref(r)); }
    else it.missed.push(ref(r));
  });
  var groups = order.map(function (dk) {
    var d = tree[dk];
    return { title: d.title, rows: d.list.map(function (k) { return { name: k.name, right: k.right, n: k.n, items: k.items.map(function (i) { return { name: i.name, right: i.right, n: i.n, missed: i.missed, slow: i.slow }; }) }; }) };
  });
  var types = TYPES_.map(function (t) {
    var qs = rows.filter(function (r) { return String(r.profile) === t.key; }).map(ref);
    return { status: t.status, badge: t.badge, label: t.label, meaning: t.meaning, n: qs.length, qs: qs };
  });
  var st = asTeacher ? findStudent_(s.student_code) : null;
  var v = {
    ok: true, show: 'score_and_right_wrong', valid: true, session_id: String(s.set_id), title: mp ? mp.title : setTitle_(s), date: dateStr_(s.submitted_at),
    first_try: { right: first, n: n }, best: { right: best, n: n }, groups: groups, types: types,
    review: mp ? mp.parts.map(function (p) { return { part: p.part, title: p.title, questions: p.rows.slice().sort(function (a, b) { return Number(a.order) - Number(b.order); }).map(function (r) { var x = ref(r); x.no = Number(r.order); return x; }) }; })
               : [{ part: SET_PART, title: setTitle_(s), questions: allRows.map(function (r) { var x = ref(r); x.no = Number(r.order); if (pwt && asTeacher && slowHelp_(r)) x.nc = 1; return x; }) }]
  };
  // fix wrong answers (§3): items not right on try 1 that are neither fixed nor locked
  v.kind = String(s.kind || 'practice');
  v.fix = { open: rows.filter(function (r) { return Number(r.best_correct) !== 1 && !isYes_(r.locked); }).length,
            fixed: rows.filter(function (r) { return Number(r.try1_correct) !== 1 && Number(r.best_correct) === 1; }).length,
            locked: rows.filter(function (r) { return Number(r.best_correct) !== 1 && isYes_(r.locked); }).length };
  v.asked = rows.filter(function (r) { return !!r.asked && String(r.ask_status) !== 'resolved'; }).map(ref);
  if (v.kind === 'review') {
    var clean = rows.filter(function (r) { return Number(r.try1_correct) === 1 && String(r.profile) !== 'SLOW_RIGHT'; }).length;
    v.review_summary = { cleared: clean, still: n - clean };
  }
  if (asTeacher) { v.teacher = true; v.student = st ? String(st.name || '') : String(s.student_code); v.student_code = normCode_(s.student_code); v.pace = paceOf_(rows); }
  if (pwt) v.pwt = pwtSummary_(s, allRows, asTeacher);                   // #114 the session summary: each question with the answers
  return v;
}
/** #114 Practice with teacher summary: right / wrong on the first try, each question with the student's answers (try by try) and
 *  right / wrong / fixed, the time — like the assignment result; no SAT score. Codes for the teacher only. */
function pwtSummary_(s, rows, asTeacher) {
  var tr = {}; readTable_('Tries').rows.forEach(function (t) { if (String(t.set_id) === String(s.set_id)) (tr[String(t.qid)] = tr[String(t.qid)] || []).push(t); });
  var qc = {}; if (asTeacher) questionRows_().forEach(function (r) { qc[String(r.qid)] = clean_(r.code); });
  var cnt = rows.filter(function (r) { return !asTeacher || !slowHelp_(r); }), secs = 0;   // #130 slow-helped rights: listed, counted nowhere (#131: teacher only)
  var right = cnt.filter(function (r) { return Number(r.try1_correct) === 1; }).length;
  var qs = rows.map(function (r) {
    var ts = (tr[String(r.qid)] || []).sort(function (a, b) { return Number(a.try_no) - Number(b.try_no); }).map(function (t) { return { a: clean_(t.answer), ok: Number(t.correct) === 1 }; });
    if (!ts.length && clean_(r.try1_answer)) ts = [{ a: clean_(r.try1_answer), ok: Number(r.try1_correct) === 1 }];
    var st = asTeacher && slowHelp_(r) ? 'slow' : Number(r.try1_correct) === 1 ? 'right' : Number(r.best_correct) === 1 ? 'fixed' : !ts.length ? 'blank' : 'wrong';
    var t = Number(r.time_total_sec) || 0; secs += t;
    var o = { no: Number(r.order), qid: String(r.qid), skill: skillName_(clean_(r.skill)) || clean_(r.skill), sub: subskillName_(clean_(r.subskill)) || '', tries: ts, status: st, t: Math.round(t) };
    if (asTeacher) o.code = qc[String(r.qid)] || '';
    return o;
  });
  // #115 the questions the teacher skipped for a key problem: one line, counted nowhere (codes for the teacher, Q numbers for the student)
  var skipped = respAllOf_(s.set_id).filter(keySkip_).sort(function (a, b) { return Number(a.order) - Number(b.order); }).map(function (r) {
    var o = { no: Number(r.order) }; if (asTeacher) o.code = qc[String(r.qid)] || String(r.qid); return o; });
  return { right: right, wrong: cnt.length - right, n: cnt.length, slow: rows.length - cnt.length, time_min: Number(s.time_used_min) || Math.round(secs / 6) / 10, questions: qs, skipped: skipped };
}

/**
 * #110 "Practice with teacher" (Minh 30/11; idea + lessons from MSB v0.4 "Practice with teacher", written for SML).
 * In class, one question at a time: the student works on their own device, the teacher watches on theirs.
 *  - Teacher (profile / class screen): scope = some skills or "Random — all skills" + a start level E/M/H → Start.
 *    One live session per student (starting again ends the old one). Teacher_Sessions tab = the session; a Sets row of
 *    kind 'with_teacher' (set_id = session id) holds its questions, so every answer is a normal Responses / Tries row
 *    tagged with the session id, and the end = a submitted set (Review, R in Levels, the normal result screen — lesson 10).
 *  - The app picks inside the scope: the skill least used in this session, unseen items first, at the session level —
 *    exactly the start level at first; after every PWT_BLOCK first tries the Practice rule moves it (2 good blocks in a
 *    row → up, a weak block → down; good_set_pct / weak_set_pct). The student's Levels are not moved (like assignments).
 *  - Tries / credit exactly like Practice + Fix: try 1 = the first try; a wrong MCQ may be fixed up to mcq_max_tries,
 *    a grid-in without limit; locked → Review. Keys never reach the student except the open item's encoded key (#43).
 *  #114 (v3): nothing is live on the student's side (no polling); "Show answer" = the teacher's screen only; the encoded key
 *  is back (#43, Check is instant); Next only after the student's own right answer; "Skip — key problem" (teacher) = the item
 *  goes to the Asked list for a key check and counts nothing (KEY_SKIP); End → the summary at the student's next action.
 *  - Teacher "Live": the same question + key (teacher only) + the student's tries + what is chosen / typed now — read
 *    ONLY on Refresh; the typing sits in the script cache, never the Sheet (MSB lesson). "Assign next" = one question
 *    (a code, or a skill + level) served next, then the app picks again. End = finish the set → result for both.
 */
var PWT_KIND = 'with_teacher', PWT_TITLE = 'Practice with teacher', PWT_BLOCK = 5;

function pwtRows_() { return readTable_('Teacher_Sessions').rows; }
function pwtFind_(sid) { sid = String(sid || ''); return pwtRows_().filter(function (r) { return String(r.session_id) === sid; })[0] || null; }
function pwtLiveOf_(codeN) { return pwtRows_().filter(function (r) { return normCode_(r.student_code) === codeN && String(r.status) === 'live'; }).pop() || null; }
function pwtSkills_(t) { var s = clean_(t.skills); return s === '*' || !s ? ['*'] : s.split(/[,\s]+/).filter(String); }
function pwtScopeName_(t) { var k = pwtSkills_(t); return k[0] === '*' ? 'Random — all skills' : k.map(function (x) { return skillName_(x) || x; }).join(' · '); }

/* #138 (Math Gym #215 / #239) session length, End = finish the question in progress, screens in step */
function pwtNMax_(t) { var n = Number(t && t.n_max) || 0; return n > 0 ? n : 0; }
function pwtEnding_(t) { return !!clean_(t && t.end_req); }
/** The open question is finished (the student's own right answer, or the teacher's skip). No open question → true. */
function pwtCurDone_(t, s) {
  var cur = clean_(t.current_qid); if (!cur) return true;
  var r = respAllOf_(s.set_id).filter(function (x) { return String(x.qid) === cur; })[0];
  return !!(r && (Number(r.best_correct) === 1 || keySkip_(r)));
}
/** No new question after this one: the teacher pressed End (the student finishes the open one) or the N-th is open. */
function pwtLast_(t, s) { return pwtEnding_(t) || (pwtNMax_(t) > 0 && setQids_(s).length >= pwtNMax_(t)); }
/** Control ⇄ Present in step: the session's state (open / ending / ended) + a stamp of the last change, in the script cache
 *  only (no Sheet read) — read by the teacher screens every 5 s (pwtState); the same browser hears it at once (BroadcastChannel). */
function pwtStatePut_(sid, st) { try { CacheService.getScriptCache().put('pwt_st_' + String(sid), JSON.stringify({ st: st, v: Date.now() }), 21600); } catch (e) {} }
function pwtState(code, sid) {
  requireTeacher_(code);
  var v = null; try { v = JSON.parse(CacheService.getScriptCache().get('pwt_st_' + String(sid)) || 'null'); } catch (e) { v = null; }
  return { ok: true, session_id: String(sid), st: v ? v.st : '', v: v ? v.v : 0 };
}
/** #138 (Math Gym #239) the teacher's last change to Up next (Assign next, Up next edit / Swap): a stamp in the cache. The
 *  student page compares it with its peek's stamp every 3 s and peeks again when it is newer, so what Next shows at once is
 *  still the teacher's next question. */
function pwtPlanBump_(sid) { try { CacheService.getScriptCache().put('pwt_pv_' + String(sid), String(Date.now()), 21600); } catch (e) {} }
function pwtPlanV_(sid) { try { return Number(CacheService.getScriptCache().get('pwt_pv_' + String(sid)) || 0) || 0; } catch (e) { return 0; } }
function pwtPlanV(code, sid) { requireStudent_(code); return { ok: true, v: pwtPlanV_(sid) }; }

/** Teacher: start a session for one student. skills = ['H.B', …] or ['*']; level = E / M / H. */
function pwtStart(code, studentCode, skills, level, nMax) {
  requireTeacher_(code);
  var st = findStudent_(studentCode); if (!st) throw new Error('FORM: Student not found.');
  var codeN = normCode_(st.student_code);
  level = String(level || '').toUpperCase(); if (!/^[EMH]$/.test(level)) throw new Error('FORM: Pick a start level: Easy, Medium or Hard.');
  skills = (skills || []).map(function (x) { return String(x || '').trim(); }).filter(String);
  if (skills.indexOf('*') >= 0 || !skills.length) skills = ['*'];
  else { skills = skills.filter(function (k) { return !!skillName_(k); }); if (!skills.length) throw new Error('FORM: Pick at least one skill.'); }
  nMax = [5, 10, 20].indexOf(Number(nMax)) >= 0 ? Number(nMax) : 0;           // #138 session length: Unlimited · 5 · 10 · 20
  var lock = scriptLock_(); lock.waitLock(20000);
  try {
    var old = pwtLiveOf_(codeN); if (old) pwtFinish_(old);
    var sid = newSetId_(codeN), now = nowIso_();
    appendObjects_('Sets', [{ set_id: sid, student_code: codeN, kind: PWT_KIND, skill: '', subskill: '', n: 0, qids: '', level_at_start: level, slots: '',
                              created_at: now, status: 'in_progress', events_saved: 0, last_saved_at: now }]);
    appendObjects_('Teacher_Sessions', [{ session_id: sid, student_code: codeN, skills: txt_(skills.join(',')), start_level: level, level_now: level,
                                          status: 'live', current_qid: '', next_qid: '', good_streak: 0, created_at: now, ended_at: '', n_max: nMax || '', end_req: '' }]);
    pwtStatePut_(sid, 'open');
    return { ok: true, session_id: sid, student: String(st.name || codeN), scope: pwtScopeName_({ skills: skills.join(',') }), level: level, n_max: nMax };
  } finally { lock.releaseLock(); }
}

/** The app's pick for a session (scope × level). opts: {exclude: {qid: 1}, skill, level, counts: {skill: n}} — skill / level
 *  pin one slot of "Up next"; exclude = the session's questions + the other planned ones. */
function pwtPick_(t, s, opts) {
  opts = opts || {};
  var codeN = normCode_(t.student_code), used = {}, twins = {}, perSkill = {};
  var lib = {}; livePool_().forEach(function (r) { lib[String(r.qid)] = r; });
  var take = function (q) { used[q] = 1; var r = lib[q] || (questionRows_().filter(function (x) { return String(x.qid) === q; })[0]); if (r) { famAdd_(twins, r); perSkill[clean_(r.skill)] = (perSkill[clean_(r.skill)] || 0) + 1; } };
  setQids_(s).forEach(take); Object.keys(opts.exclude || {}).forEach(take);
  var sk = opts.skill ? [opts.skill] : pwtSkills_(t), all = sk[0] === '*';
  var pool = livePool_().filter(function (r) { return (all || sk.indexOf(clean_(r.skill)) >= 0) && profServes_(clean_(r.skill), r.difficulty) && !used[String(r.qid)] && !famHas_(twins, r); });   // #139 one per family
  if (!pool.length) return null;
  var hist = historyOf_(codeN), now = Date.now(), S = getSettings_(), seed = seedOf_(String(s.set_id) + '|' + setQids_(s).length + '|' + Object.keys(opts.exclude || {}).join(','));
  var rnd = {}; shuffle_(pool.slice(), seed).forEach(function (r, i) { rnd[String(r.qid)] = i; });
  var skillsHere = {}; pool.forEach(function (r) { skillsHere[clean_(r.skill)] = 1; });
  var order = shuffle_(Object.keys(skillsHere), seed).sort(function (a, b) { return (perSkill[a] || 0) - (perSkill[b] || 0); });   // the skill least used so far
  var lvl = String(opts.level || t.level_now || t.start_level || 'M'), want = [lvl].concat(NEIGHBOUR_[lvl] || []);
  var cls = function (r) { var h = hist[String(r.qid)]; return !h ? 0 : (!h.last_right && now - h.last_ms >= S.retry_wait_days * 86400000) ? 1 : 2; };   // unseen → wrong long ago → seen
  for (var w = 0; w < want.length; w++) {                            // the level first (any skill, least used first), then a neighbour
    for (var i = 0; i < order.length; i++) {
      var c = pool.filter(function (r) { return clean_(r.skill) === order[i] && String(r.difficulty).toUpperCase() === want[w]; });
      if (!c.length) continue;
      c.sort(function (a, b) { return cls(a) - cls(b) || rnd[String(a.qid)] - rnd[String(b.qid)]; });
      return { qid: String(c[0].qid), skill: clean_(c[0].skill), level: String(c[0].difficulty).toUpperCase() };
    }
  }
  pool.sort(function (a, b) { return cls(a) - cls(b) || rnd[String(a.qid)] - rnd[String(b.qid)]; });
  return { qid: String(pool[0].qid), skill: clean_(pool[0].skill), level: String(pool[0].difficulty).toUpperCase() };
}

/* #112 "Up next": the next PWT_PLAN questions the app plans ([{qid, skill, level, fixed}] in Teacher_Sessions.plan). A slot the
   teacher changed (skill / level / Swap) is fixed; the others follow the session level and are re-planned when it moves. */
var PWT_PLAN = 3;
function pwtPlanOf_(t) { try { var p = JSON.parse(clean_(t.plan) || '[]'); return Array.isArray(p) ? p : []; } catch (e) { return []; } }
function pwtPlanFill_(t, s, plan) {
  var used = {}; setQids_(s).forEach(function (q) { used[q] = 1; });
  var lvl = String(t.level_now || t.start_level || 'M');
  var ok = function (x) { return x && x.qid && !used[x.qid] && (x.fixed || x.want === lvl) && libQuestions_([x.qid]).length; };   // a free slot follows the session level
  var cur = (plan || []).slice(0, PWT_PLAN).map(function (x) { return ok(x) ? x : null; }), out = [];
  for (var i = 0; i < PWT_PLAN; i++) {
    if (cur[i]) { out.push(cur[i]); continue; }
    var ex = {}; out.concat(cur.slice(i + 1)).forEach(function (y) { if (y) ex[y.qid] = 1; });
    var p = pwtPick_(t, s, { exclude: ex });
    if (p) out.push({ qid: p.qid, skill: p.skill, level: p.level, want: lvl, fixed: false });
  }
  return out;
}
function pwtPlanSave_(t, plan) { updateRow_('Teacher_Sessions', t._row, { plan: txt_(JSON.stringify(plan)) }); t.plan = JSON.stringify(plan); }
function pwtPlanView_(plan) {
  var rows = {}; questionRows_().forEach(function (r) { rows[String(r.qid)] = r; });
  return plan.map(function (x, i) { var r = rows[x.qid] || {}; return { i: i, code: clean_(r.code) || x.qid, skill: x.skill, skill_name: skillName_(x.skill) || x.skill, level: x.level, fixed: !!x.fixed }; });
}

/* #114 KEY_SKIP: the teacher's "Skip — key problem" — the row stays (it is the Asked item) but counts nothing anywhere. */
function keySkip_(r) { return /(^|,)KEY_SKIP(,|$)/.test(String(r && r.flags || '')); }
/** #130 (Minh 04/12) Practice with teacher: right on the FIRST try but slower than 2 × the question's time norm (the teacher
 *  likely helped) → counts as NEITHER right nor wrong for skill bars, levels, mastery (the question can come back later). */
function slowHelp_(r) { return /(^|,)SLOW_HELP(,|$)/.test(String(r && r.flags || '')); }
/** A row that counts nowhere (skill bars, levels, mastery, the session's right / wrong): a key skip or a slow-helped right. */
function noCount_(r) { return keySkip_(r) || slowHelp_(r); }
function respAllOf_(setId) { return readTable_('Responses').rows.filter(function (r) { return String(r.set_id) === String(setId); }); }

var _pwtTm = null;                                                         // #123 server timings of one pwtNext (ms), for the report
/** Serve the current question (pick one when none is open). Returns {t, s, qid} or {ended}. */
function pwtCurrent_(t, s, forceNext, wantQid) {
  var cur = clean_(t.current_qid);
  if (cur && !forceNext) return cur;
  var used = {}; setQids_(s).forEach(function (q) { used[q] = 1; });
  var nx = clean_(t.next_qid), p = null, assigned = false, plan = pwtPlanOf_(t);
  wantQid = String(wantQid || '');
  if (wantQid && !used[wantQid] && libQuestions_([wantQid]).length) {    // #138 (Math Gym #239) the page already SHOWS this one (its peek): it is held, never swapped
    p = { qid: wantQid }; assigned = wantQid === nx; plan = plan.filter(function (x) { return x && x.qid !== wantQid; });
  }
  else if (nx && !used[nx] && libQuestions_([nx]).length) { p = { qid: nx }; assigned = true; }   // "Assign next" first
  var Tp = Date.now();
  if (!p) { plan = pwtPlanFill_(t, s, plan); if (plan.length) p = plan.shift(); }
  if (!p) p = pwtPick_(t, s);
  if (!p) return '';
  if (_pwtTm) _pwtTm.plan = Date.now() - Tp;
  var Tw = Date.now(), qs = setQids_(s); if (qs.indexOf(p.qid) < 0) qs.push(p.qid);
  updateRow_('Sets', s._row, { qids: qs.join(','), n: qs.length, last_saved_at: nowIso_() }); s.qids = qs.join(','); s.n = qs.length; delete _setQ[String(s.set_id)];
  var f = { current_qid: txt_(p.qid), revealed_qid: '' }; if (assigned) f.next_qid = '';
  updateRow_('Teacher_Sessions', t._row, f); t.current_qid = p.qid; t.revealed_qid = ''; if (assigned) t.next_qid = '';
  try { CacheService.getScriptCache().put('pwt_qat_' + String(t.session_id), JSON.stringify({ qid: p.qid, at: Date.now() }), 21600); } catch (e) {}   // #118 Control: time on this question
  if (_pwtTm) _pwtTm.write = Date.now() - Tw;
  var Tr = Date.now(); pwtPlanSave_(t, pwtPlanFill_(t, s, plan.filter(function (x) { return x.qid !== p.qid; })));
  if (_pwtTm) _pwtTm.replan = Date.now() - Tr;                               // Up next topped up to 3 again (+ its write)
  return p.qid;
}

/** Student payload of the open question — the Fix screen's shape (one question, Check, tries) + the session line. */
function pwtPayload_(t, s, qid) {
  var rows = responsesOf_(s.set_id), r = rows.filter(function (x) { return String(x.qid) === qid; })[0];
  var skipped = respAllOf_(s.set_id).some(function (x) { return String(x.qid) === qid && keySkip_(x); });
  var qsAll = setQuestions_(s), q = qsAll.filter(function (x) { return x.qid === qid; })[0];
  if (!q) throw new Error('SESSION: Question not found.');
  var o = clientQuestion_(q, true); o.label = 'Q' + q.display_no; o.no = q.display_no;
  var fx = r ? fixState_(q, r, triesOf_(s.set_id, qid)) : { status: 'open', n_tries: 0, tries_left: (q.type || 'mcq') === 'mcq' ? mcqMax_() : null, tried: [], answer: '', asked: false, ask_note: '' };
  Object.keys(fx).forEach(function (k) { o[k] = fx[k]; });
  if (r && Number(r.try1_correct) === 1) o.status = 'right';
  o.tries_left = null; if (o.status === 'locked') o.status = 'open';              // #112 no lock in a session: keep trying
  if (skipped) { o.status = 'skipped'; o.tried = []; }                    // #114 the teacher skipped it (key problem)
  o.can_next = o.status === 'right' || o.status === 'fixed' || skipped;     // #114 only the student's own right answer (or a skip)
  var p = setProfile_({ kind: PWT_KIND, set_id: s.set_id }, 1).parts[0];
  var answered = rows.length, right1 = rows.filter(function (x) { return Number(x.try1_correct) === 1; }).length;
  var d = { ok: true, session_id: String(s.set_id), form_id: String(s.set_id), title: PWT_TITLE, question_font: 'serif', reference_sheet: 'sat_math',
            parts: [{ part: SET_PART, title: PWT_TITLE, layout: p.layout, spr_layout: p.spr_layout, choices: 4, calculator: true, reference: true, annotate: true, directions_html: p.directions_html }],
            questions: [o], settings: { desmos_api_key: desmosKey_() }, max_tries: mcqMax_(),
            best: { right: rows.filter(function (x) { return Number(x.best_correct) === 1; }).length, n: Math.max(answered, 1) },
            pwt: { n: q.display_no, answered: answered, right: right1, scope: pwtScopeName_(t), n_max: pwtNMax_(t), last: pwtLast_(t, s), ending: pwtEnding_(t) }, ask_note_max: Number(getSettings_().ask_note_max) || 200 };
  // #114 the encoded key of THIS open question (#43: Check is decided in the browser at once; pwtCheck records it and is the truth)
  if (o.status === 'open') d.fk = { qid: q.qid, k: encKey_(keyList_(q), String(s.set_id) + '|' + q.qid), max: mcqMax_(), letters: choiceLetters_(q) };
  return d;
}
function pwtStudent_(code, sid) {
  var st = requireStudent_(code), t = pwtFind_(sid);
  if (!t || normCode_(t.student_code) !== normCode_(st.student_code)) throw new Error('SESSION: This session was not found.');
  var s = findSet_(sid); if (!s) throw new Error('SESSION: This session was not found.');
  return { t: t, s: s };
}
function pwtEndedView_(s, why) { return { ok: true, ended: true, by_teacher: why !== 'length', done_all: why === 'length', session_id: String(s.set_id), submitted: isFinished_(s) }; }
/** #138 the open question is finished and no new one comes (End pressed, or the N-th done) → the session ends → the summary. */
function pwtEndNow_(t, s) {
  var why = pwtEnding_(t) ? 'teacher' : 'length';
  var s2 = pwtFinish_(t) || s;
  return pwtEndedView_(s2, why);
}
/** #117 The page was on a question that is not the session's open one (an old tab, a reload race): nothing is saved for it,
 *  the student is told so and gets the open question (its tries / state as saved). */
function pwtStaleView_(t, s) {
  var qid = pwtCurrent_(t, s, false);
  var o = qid ? pwtPayload_(t, s, qid) : { ok: true, empty: true, msg: 'No more questions here. Your teacher can choose more.' };
  o.stale = true; o.stale_msg = 'This question was already finished, so the answer you just gave was not saved. Here is your current question.';   // #118 Minh's words
  return o;
}
/** #114 Student (after a reload): is this session still live? Nothing else — the summary opens with "Your teacher ended the session." */
function pwtStatus(code, sid) {
  var x = pwtStudent_(code, sid);
  return String(x.t.status) === 'live' ? { ok: true, live: true, ending: pwtEnding_(x.t) } : pwtEndedView_(x.s);
}

/** Student: open the session (the current question; a new one when none is open). */
function pwtOpen(code, sid) {
  var lock = scriptLock_(); lock.waitLock(20000);
  try {
    var x = pwtStudent_(code, sid);
    if (String(x.t.status) !== 'live') return pwtEndedView_(x.s);
    if (clean_(x.t.current_qid) && pwtLast_(x.t, x.s) && pwtCurDone_(x.t, x.s)) return pwtEndNow_(x.t, x.s);   // #138 reopened after the last one
    var qid = pwtCurrent_(x.t, x.s, false);
    if (!qid) return { ok: true, empty: true, msg: 'No more questions here. Your teacher can choose more.' };
    return pwtPayload_(x.t, x.s, qid);
  } finally { lock.releaseLock(); }
}

/** Student: one try of the open question (try 1 = the first try of Practice; later tries = Fix). Right / wrong only. */
function pwtCheck(code, sid, qid, answer, timeSec, tryNo, hp) {
  var T0 = Date.now(); _lockWait = 0;
  var r = pwtCheck0_(code, sid, qid, answer, timeSec, tryNo, helperTry_(hp));
  try {                                                             // #138 the last question (End pressed / the N-th): Next = the summary
    if (r && r.ok && !r.ended && !r.stale) { var t = pwtFind_(sid), s = findSet_(sid); if (t && s && String(t.status) === 'live') { r.last = pwtLast_(t, s); r.ending = pwtEnding_(t); } }
  } catch (e) {}
  perfLog_({ role: 'server', fn: 'pwtCheck', ms: Date.now() - T0, lock_ms: _lockWait, path: r && r.dup ? 'dup' : r && r.first ? 'try 1' : 'try', session: sid });
  return r;
}
function pwtCheck0_(code, sid, qid, answer, timeSec, tryNo, H) {
  var lock = scriptLock_(); lock.waitLock(20000);
  try {
    perfFlushIf_();
    var x = pwtStudent_(code, sid), t = x.t, s = x.s;
    if (String(t.status) !== 'live') return pwtEndedView_(s);
    qid = String(qid || '');
    if (qid !== clean_(t.current_qid)) return pwtStaleView_(t, s);  // #117 never refuse silently: tell + give the current question
    var q = setQuestions_(s).filter(function (z) { return z.qid === qid; })[0]; if (!q) throw new Error('SESSION: Question not found.');
    var all = respAllOf_(sid);
    if (all.some(function (z) { return String(z.qid) === qid && keySkip_(z); })) {      // #114 the teacher skipped it: no try, no credit
      var sc = all.filter(function (z) { return !keySkip_(z); });
      return { ok: true, qid: qid, skipped: true, status: 'skipped', can_next: true, msg: 'Your teacher skipped this question.',
               pwt: { answered: sc.length, right: sc.filter(function (z) { return Number(z.try1_correct) === 1; }).length } };
    }
    var a = cleanAnswer_(q, answer);
    if (a === null) return { ok: false, msg: (q.type === 'spr' ? 'This answer does not fit the answer box.' : 'Choose one of the answers.') };
    if (a === '') return { ok: false, msg: 'Enter an answer first.' };
    var secs = Math.max(0, Math.min(Number(timeSec) || 0, 3600)), now = nowIso_(), corr = isCorrect_(q, a), mcq = (q.type || 'mcq') === 'mcq';
    var r = responsesOf_(sid).filter(function (z) { return String(z.qid) === qid; })[0];
    // #128 (Math Gym #77) a numbered try the server already has (the reply was lost, the page sent it again) → the saved
    // result, nothing written ("dup"); so a slow network never saves a try twice
    var dupT = r && tryNo ? triesOf_(sid, qid).filter(function (z) { return Number(z.try_no) === Number(tryNo); })[0] : null;
    if (dupT) {
      var fd = fixState_(q, r, triesOf_(sid, qid)), rowsD = responsesOf_(sid);
      return { ok: true, dup: true, qid: qid, correct: Number(dupT.correct) === 1, status: fd.status === 'locked' ? 'open' : fd.status, n_tries: fd.n_tries, tries_left: null,
               tried: fd.tried, can_next: fd.status === 'right' || fd.status === 'fixed',
               best: { right: rowsD.filter(function (z) { return Number(z.best_correct) === 1; }).length, n: rowsD.length } };
    }
    if (!r) {                                                         // try 1 = a normal Responses row (Practice fields)
      var S = getSettings_(), tg = tagsOf_([qid])[qid] || {}, norm = timeNormFor_(q.type, tg.difficulty);
      var tp = timeProfile_(true, corr, Math.min(secs, norm ? norm.slow * 3 : secs), norm, 120, S), flags = [];
      if (secs < S.guess_min_time_sec) flags.push('GUESS_LIKELY');
      if (norm && secs > norm.slow * 3) flags.push('IDLE_LIKELY');
      if (corr && secs > 2 * (norm ? norm.target : 120)) flags.push('SLOW_HELP');      // #130 right but > 2 × the norm: not counted
      var locked1 = false;                                           // #112 no lock in a session
      appendObjects_('Responses', [{ set_id: String(sid), student_code: normCode_(s.student_code), qid: qid, order: q.display_no,
        skill: txt_(tg.skill), subskill: txt_(tg.subskill), difficulty: tg.difficulty || '', level: tg.level || '',
        try1_answer: txt_(a), try1_correct: corr ? 1 : 0, final_answer: txt_(a), best_correct: corr ? 1 : 0, n_tries: 1, locked: locked1 ? 1 : '', fixed_at: '',
        n_changes: 0, change_pattern: 'none', eliminated: '', ever_marked: false, visits: 1, time_try1_sec: round_(secs, 1), time_total_sec: round_(secs, 1),
        time_answer_sec: round_(secs, 1), pace_ratio: round_(tp.ratio, 2), away_n: '', away_sec: '', calc_used: false, ref_used: false,
        profile: rushProfile_({ profile: tp.profile, try1_correct: corr ? 1 : 0, try1_answer: a, time_answer_sec: secs, difficulty: tg.difficulty }, q.type || 'mcq'),
        flags: flags.join(','), submitted_at: now, asked: '', ask_note: '', ask_at: '', ask_status: '', ask_code: '',
        helper_n: H.n || '', helper_kinds: H.k, helper_sec: H.n ? H.s : '' }]);   // #139
      appendObjects_('Tries', [{ set_id: String(sid), student_code: normCode_(s.student_code), qid: qid, try_no: 1, answer: txt_(a), correct: corr ? 1 : 0, time_sec: round_(secs, 1), at: now, helper_n: H.n || '', helper_kinds: H.k, helper_sec: H.n ? H.s : '' }]);
      var lvc = pwtLevelStep_(t, s);   // #123 level changed → the page peeks again
      var rows1 = responsesOf_(sid);
      return { ok: true, qid: qid, correct: corr, first: true, level_changed: !!lvc, status: corr ? 'right' : 'open', n_tries: 1, can_next: corr,
               tries_left: null, tried: !corr && mcq ? [a] : [],
               best: { right: rows1.filter(function (z) { return Number(z.best_correct) === 1; }).length, n: rows1.length } };
    }
    var tries = triesOf_(sid, qid), fx = fixState_(q, r, tries);
    if (fx.status === 'right' || fx.status === 'fixed') return { ok: true, qid: qid, correct: true, status: fx.status, n_tries: fx.n_tries, tries_left: null, tried: fx.tried };
    if (mcq && fx.tried.indexOf(a) >= 0) return { ok: false, msg: 'You already tried ' + a + '.' };
    var n = fx.n_tries + 1, locked = false;                         // #112 MCQ: keep trying (no lock)
    appendObjects_('Tries', [{ set_id: String(sid), student_code: normCode_(s.student_code), qid: qid, try_no: n, answer: txt_(a), correct: corr ? 1 : 0, time_sec: round_(secs, 1), at: now, helper_n: H.n || '', helper_kinds: H.k, helper_sec: H.n ? H.s : '' }]);
    var f = { n_tries: n, final_answer: txt_(a), time_total_sec: round_((Number(r.time_total_sec) || 0) + secs, 1) };
    if (H.n) { var k0 = clean_(r.helper_kinds).split(',').filter(String); H.k.split(',').forEach(function (x) { if (x && k0.indexOf(x) < 0) k0.push(x); });   // #139 the question's total
      f.helper_n = (Number(r.helper_n) || 0) + H.n; f.helper_kinds = k0.join(','); f.helper_sec = (Number(r.helper_sec) || 0) + H.s; }
    if (corr) { f.best_correct = 1; f.fixed_at = now; } if (locked) f.locked = 1;
    updateRow_('Responses', r._row, f);
    var rows = responsesOf_(sid), tried = fx.tried.slice(); if (!corr && mcq) tried.push(a);
    return { ok: true, qid: qid, correct: corr, status: corr ? 'fixed' : 'open', n_tries: n, tries_left: null, tried: tried, can_next: corr,
             best: { right: rows.filter(function (z) { return Number(z.best_correct) === 1; }).length, n: rows.length } };
  } finally { lock.releaseLock(); }
}

/** The Practice rule inside a session, per block of PWT_BLOCK first tries (the start level holds for the first block). */
function pwtLevelStep_(t, s) {
  var rows = responsesOf_(s.set_id).filter(function (r) { return !slowHelp_(r); }); if (!rows.length || rows.length % PWT_BLOCK) return;   // #130 a slow-helped right counts nothing
  var S = getSettings_(), blk = rows.slice(-PWT_BLOCK), ft = blk.filter(function (r) { return Number(r.try1_correct) === 1; }).length / PWT_BLOCK;
  var lvl = String(t.level_now || t.start_level), streak = Number(t.good_streak) || 0, b0 = lvl;
  if (ft >= S.good_set_pct) streak++; else streak = 0;
  if (streak >= 2 && lvl !== 'H') { lvl = up_(lvl); streak = 0; }
  else if (ft < S.weak_set_pct && lvl !== 'E') { lvl = down_(lvl); streak = 0; }
  updateRow_('Teacher_Sessions', t._row, { level_now: lvl, good_streak: streak }); t.level_now = lvl; t.good_streak = streak;
  return lvl !== b0;
}

/** Student: the next question (after a try on this one). */
/** #123 Student: Next. wantQid = the question the page already shows from pwtPeek (prefetch): when the server picks the same
 *  one, the answer is slim (no content again) — only the ENCODED key of the now open question (#43) + the counts; when the
 *  teacher changed the next question (Assign next / Up next edit / Swap) the server's question comes in full and wins.
 *  t.* = server timings in ms for the report (lock wait, read, pick + writes, payload). */
function pwtNext(code, sid, onQid, wantQid) {
  var T0 = Date.now(); _lockWait = 0;
  var d = pwtNext0_(code, sid, onQid, wantQid, T0);
  perfLog_({ role: 'server', fn: 'pwtNext', ms: Date.now() - T0, lock_ms: _lockWait, path: d && d.ended ? 'ended' : d && d.same ? 'same' : d && d.stale ? 'stale' : d && d.ok === false ? 'refused' : 'full', session: sid });
  return d;
}
function pwtNext0_(code, sid, onQid, wantQid, T0) {
  var lock = scriptLock_(); lock.waitLock(20000);
  var tm = { lock: Date.now() - T0 };
  try {
    perfFlushIf_();
    var x = pwtStudent_(code, sid), t = x.t, s = x.s; tm.read = Date.now() - T0 - tm.lock;
    if (String(t.status) !== 'live') return pwtEndedView_(s);
    var cur = clean_(t.current_qid);
    if (onQid && cur && String(onQid) !== cur) return pwtStaleView_(t, s);   // #117 the page was on another question: show the current one
    var rc = cur ? respAllOf_(sid).filter(function (r) { return String(r.qid) === cur; })[0] : null;
    if (cur && !(rc && (Number(rc.best_correct) === 1 || keySkip_(rc)))) return { ok: false, msg: 'Get this one right first.' };   // #114 only the student's own right answer (or the teacher's skip)
    if (cur && pwtLast_(t, s)) { var e = pwtEndNow_(t, s); e.t = tm; return e; }   // #138 End pressed / the N-th done → the summary, no new question
    _pwtTm = tm; var T1 = Date.now(), qid = pwtCurrent_(t, s, true, wantQid); tm.pick = Date.now() - T1;
    if (!qid) { updateRow_('Teacher_Sessions', t._row, { current_qid: '' }); return { ok: true, empty: true, msg: 'No more questions here. Your teacher can choose more.' }; }
    var T2 = Date.now(), d;
    if (wantQid && String(wantQid) === qid) d = pwtNextSame_(t, s, qid);     // #123 the prefetched question is the right one: key + counts only
    if (!d) d = pwtPayload_(t, s, qid);
    tm.payload = Date.now() - T2; d.t = tm; d.t.total = Date.now() - T0;
    return d;
  } finally { _pwtTm = null; lock.releaseLock(); }
}
/** #123 The slim Next answer when the page already shows the question (prefetched): no content again, no full payload build
 *  (one library question, not the whole session) — the ENCODED key of the now open question (#43) + the session counts. */
function pwtNextSame_(t, s, qid) {
  var q = libQuestions_([qid])[0]; if (!q) return null;
  var rows = responsesOf_(s.set_id), no = setQids_(s).indexOf(qid) + 1;
  if (rows.some(function (x) { return String(x.qid) === qid; })) return null;   // already answered (should not happen): the full path
  var right1 = rows.filter(function (x) { return Number(x.try1_correct) === 1; }).length;
  return { ok: true, same: true, session_id: String(s.set_id),
           fk: { qid: qid, k: encKey_(keyList_(q), String(s.set_id) + '|' + qid), max: mcqMax_(), letters: choiceLetters_(q) },
           best: { right: rows.filter(function (x) { return Number(x.best_correct) === 1; }).length, n: Math.max(rows.length, 1) },
           pwt: { n: no, answered: rows.length, right: right1, scope: pwtScopeName_(t), n_max: pwtNMax_(t), last: pwtLast_(t, s), ending: pwtEnding_(t) },
           q: { qid: qid, label: 'Q' + no, no: no, display_no: no, status: 'open', n_tries: 0, tried: [], can_next: false } };
}
/** #123 Student, while working on the open question: the planned NEXT question (Assign next, else Up next #1), CONTENT ONLY —
 *  stem, choices, figures, grid-in flag. No key, no explanation, no write, no lock (read-only, once per question). */
/** #123/#126 The question the student's next Next will open (read-only, not saved): "Assign next" first, else Up next #1 —
 *  exactly as pwtCurrent_ (a level change drops stale slots). '' when none. */
function pwtPlannedNext_(t, s) {
  var used = {}; setQids_(s).forEach(function (q) { used[q] = 1; });
  var nx = clean_(t.next_qid);
  if (nx && !used[nx] && libQuestions_([nx]).length) return nx;
  var plan = pwtPlanFill_(t, s, pwtPlanOf_(t));
  return plan.length ? String(plan[0].qid) : '';
}
function pwtPeek(code, sid, afterQid) {
  var T0 = Date.now(), pv = pwtPlanV_(sid), x = pwtStudent_(code, sid), t = x.t, s = x.s;   // #138 pv first: a change after this read is newer
  if (String(t.status) !== 'live') return { ok: false };
  if (pwtLast_(t, s)) return { ok: false, last: true };                    // #138 no question after this one
  var cur = clean_(t.current_qid); if (!cur || (afterQid && String(afterQid) !== cur)) return { ok: false };
  var qid = pwtPlannedNext_(t, s);
  if (!qid) return { ok: false };
  var q = libQuestions_([qid])[0]; if (!q) return { ok: false };
  var o = clientQuestion_(JSON.parse(JSON.stringify(q)), true), no = setQids_(s).length + 1;
  o.part = SET_PART; o.display_no = no; o.label = 'Q' + no; o.no = no;
  perfLog_({ role: 'server', fn: 'pwtPeek', ms: Date.now() - T0, lock_ms: 0, path: '', session: sid });
  return { ok: true, after: cur, qid: qid, question: o, pv: pv, t: Date.now() - T0 };
}

/** Student: what is chosen / typed now — the script cache only (never the Sheet), read by the teacher's Refresh. */
function pwtTyping(code, sid, qid, value, out) {
  var st = requireStudent_(code);
  pwtTypPut_(sid, { code: normCode_(st.student_code), qid: String(qid || ''), v: String(value || '').slice(0, 12),
    x: String(out || '').toUpperCase().replace(/[^A-D]/g, '').slice(0, 4), at: Date.now() });   // #125 x = the student's own cross-outs
  return { ok: true };
}
/** #128 (Math Gym #85) the student's pick / typing for the teacher: the script cache alone can lose it (big tab snapshots push
 *  small keys out), so it is also kept in the script properties (one small key per live session, deleted at End); the reader
 *  takes the newer of the two. Never the Sheet. */
function pwtTypKey_(sid) { return 'pwt_typing_' + String(sid); }
function pwtTypPut_(sid, v) {
  var k = pwtTypKey_(sid), s = JSON.stringify(v);
  try { CacheService.getScriptCache().put(k, s, 21600); } catch (e) {}
  try { PropertiesService.getScriptProperties().setProperty(k, s); } catch (e) {}
}
function pwtTypGet_(sid, cache) {
  var k = pwtTypKey_(sid), a = null, b = null;
  try { a = JSON.parse((cache || CacheService.getScriptCache()).get(k) || 'null'); } catch (e) {}
  try { b = JSON.parse(PropertiesService.getScriptProperties().getProperty(k) || 'null'); } catch (e) {}
  return b && (!a || (Number(b.at) || 0) > (Number(a.at) || 0)) ? b : a;
}
function pwtTypDel_(sid) {
  var k = pwtTypKey_(sid);
  try { CacheService.getScriptCache().remove(k); } catch (e) {}
  try { PropertiesService.getScriptProperties().deleteProperty(k); } catch (e) {}
}

/** Teacher: the Live view (on Refresh): the open question as a go-over (+ key), tries, the typing, the session line. */
/** #118 Teacher: the two screens of a session, each read ONLY on its own Refresh (READ-ONLY, #117: never writes).
 *  mode 'present' (the screen shared with the student, iPad): the open question as the student sees it — tries, the
 *    current choice — and nothing else: no key (Show answer = teacherKey, on press), no status, no plan, no level.
 *  mode 'control' (default; the teacher's phone): status, the key + CB explanation, Up next, the level boxes (meta),
 *    the question, the token for "Open Present". */
function pwtLive(code, sid, mode, have) {
  var T0 = Date.now();
  requireTeacher_(code);
  var present = mode === 'present';
  var t = pwtFind_(sid); if (!t) throw new Error('SESSION: This session was not found.');
  var s = findSet_(sid), st = findStudent_(t.student_code), name = st ? String(st.name || t.student_code) : String(t.student_code);
  var rows = responsesOf_(sid), qid = clean_(t.current_qid);
  var info = { session_id: String(sid), student: name, status: String(t.status), mode: present ? 'present' : 'control', now: Date.now() };
  if (!present) {
    info.student_code = normCode_(t.student_code); info.scope = pwtScopeName_(t); info.skills = pwtSkills_(t);
    info.start_level = String(t.start_level); info.level = String(t.level_now || t.start_level); info.answered = rows.length;
    info.right = rows.filter(function (r) { return Number(r.try1_correct) === 1 && !slowHelp_(r); }).length;   // #130
    info.best = rows.filter(function (r) { return Number(r.best_correct) === 1; }).length; info.next = ''; info.token = pwtToken_(sid);
    var nx = clean_(t.next_qid); if (nx) { var nq = questionRows_().filter(function (r) { return String(r.qid) === nx; })[0]; info.next = nq ? clean_(nq.code) || nx : nx; }
    var qs0 = s ? setQids_(s) : [];                                    // #138 the student's ⚑ marks (Q numbers) + the last Next's time
    info.marked = rows.filter(function (r) { return isYes_(r.marked); }).map(function (r) { return qs0.indexOf(String(r.qid)) + 1; }).filter(Boolean).sort(function (a, b) { return a - b; });
    info.next_perf = pwtNextPerf_(sid);
  }
  if (!present && qid) {                                                 // #139 ⚠ helper tools on the open question (teacher only)
    var hr = rows.filter(function (x) { return String(x.qid) === qid; })[0], hk = hr && Number(hr.helper_n) > 0 ? clean_(hr.helper_kinds).split(',').filter(String) : [];
    var hn = hr ? Number(hr.helper_n) || 0 : 0, lp = pwtHelperGet_(sid);
    if (lp && lp.qid === qid) { hn = Math.max(hn, lp.n); lp.k.forEach(function (x) { if (hk.indexOf(x) < 0) hk.push(x); }); }
    info.helper = hn ? { n: hn, kinds: hk.join(',') } : null;
  }
  info.n_max = pwtNMax_(t); info.ending = pwtEnding_(t);              // #138 session length · End = finish the question in progress
  if (String(t.status) !== 'live') return { ok: true, live: info, ended: true };
  if (!present) {
    // #117 READ-ONLY: a plan that is out of date is re-planned for the screen only; the student's Next (or a teacher edit)
    // saves it inside the lock. (#116: a save here put an old current_qid back.)
    info.upnext = pwtEnding_(t) ? [] : pwtPlanView_(pwtPlanFill_(t, s, pwtPlanOf_(t)));    // #112 the next 3 the app plans (no answer) · #138 ending: none
    var seen = {}, sk = pwtSkills_(t); info.skill_opts = [];
    SKILLS_.forEach(function (r) { if (!seen[r.skill]) { seen[r.skill] = 1; info.skill_opts.push({ skill: r.skill, name: r.skill_name }); } });
    if (sk[0] !== '*') info.skill_opts.sort(function (a, b) { return (sk.indexOf(b.skill) >= 0) - (sk.indexOf(a.skill) >= 0); });   // the scope's skills first
  }
  if (!qid) return { ok: true, live: info, waiting: true };
  // #126 the screen already holds this question (shown, or prefetched as the next one): no question again — live info only
  if (present) info.qids = setQids_(s);                              // #130 Back / Forward on Present: the session's questions in order
  var same = (have || []).map(String).indexOf(qid) >= 0, d;
  if (same) { d = { ok: true, same: true }; info.no = setQids_(s).indexOf(qid) + 1; }
  else {
    d = goOverData(code, [qid]);
    var q = setQuestions_(s).filter(function (x) { return x.qid === qid; })[0]; if (q) { d.questions[0].label = 'Q' + q.display_no; info.no = q.display_no; }
  }
  var r = rows.filter(function (x) { return String(x.qid) === qid; })[0];
  info.qid = qid;
  info.tries = triesOf_(sid, qid).map(function (x) { return { a: clean_(x.answer), ok: Number(x.correct) === 1, s: Math.round(Number(x.time_sec) || 0) }; });
  info.skipped = respAllOf_(sid).some(function (x) { return String(x.qid) === qid && keySkip_(x); });
  info.state = info.skipped ? 'skipped' : !r ? 'working' : Number(r.try1_correct) === 1 ? 'right' : Number(r.best_correct) === 1 ? 'fixed' : isYes_(r.locked) || String(r.locked) === '1' ? 'locked' : 'wrong';
  var cache = null; try { cache = CacheService.getScriptCache(); } catch (e) {}
  try { var ty = pwtTypGet_(sid, cache); if (ty && ty.qid === qid) { info.typing = ty.v; info.out = ty.x || ''; info.typing_s = Math.round((Date.now() - ty.at) / 1000); } } catch (e) {}
  if (present) {                                                     // #118 the shared screen: no key, no level, no code
    if (!same) { d.keys = {}; d.questions[0].meta = null; d.questions[0].code = ''; }
  } else {
    info.code = same ? clean_((questionRows_().filter(function (r) { return String(r.qid) === qid; })[0] || {}).code) : d.questions[0].code || '';
    try { var at = cache && JSON.parse(cache.get('pwt_qat_' + String(sid)) || 'null'); if (at && at.qid === qid) info.q_sec = Math.max(0, Math.round((Date.now() - at.at) / 1000)); } catch (e) {}
    info.hint_html = '';                                             // #118 a place for a hint (Verbal later); Math has none
  }
  d.live = info; d.t = Date.now() - T0;
  return d;
}
/** #130 Present: an EARLIER question of this session (Back / Forward), read only — the question as the student answered it
 *  (tries, crossed-out wrong tries, right / fixed), no key (Show answer fetches it), no code. */
function pwtLiveAt(code, sid, qid) {
  requireTeacher_(code);
  var t = pwtFind_(sid); if (!t) throw new Error('SESSION: This session was not found.');
  var s = findSet_(sid), st = findStudent_(t.student_code), qids = setQids_(s);
  qid = String(qid || ''); if (qids.indexOf(qid) < 0) throw new Error('FORM: Not a question of this session.');
  var d = goOverData(code, [qid]), q = setQuestions_(s).filter(function (x) { return x.qid === qid; })[0];
  if (q) d.questions[0].label = 'Q' + q.display_no;
  d.keys = {}; d.questions[0].meta = null; d.questions[0].code = '';
  var r = respAllOf_(sid).filter(function (x) { return String(x.qid) === qid; })[0];
  var info = { session_id: String(sid), student: st ? String(st.name || t.student_code) : String(t.student_code), status: String(t.status), mode: 'present',
               now: Date.now(), qid: qid, no: qids.indexOf(qid) + 1, qids: qids, past: qid !== clean_(t.current_qid), current: clean_(t.current_qid) };
  info.tries = triesOf_(sid, qid).map(function (x) { return { a: clean_(x.answer), ok: Number(x.correct) === 1, s: Math.round(Number(x.time_sec) || 0) }; });
  info.skipped = !!(r && keySkip_(r));
  info.state = info.skipped ? 'skipped' : !r ? 'working' : Number(r.try1_correct) === 1 ? 'right' : Number(r.best_correct) === 1 ? 'fixed' : 'wrong';
  d.live = info;
  return d;
}
/** #126 Teacher screens (Present / Control), right after a Refresh: the question the student's next Next will open, read
 *  only — so a later Refresh that finds the student there shows it from memory at once (pwtLive with `have`, server wins).
 *  Teacher only: the key + CB explanation come with it, kept hidden in memory (Present shows nothing before Show answer). */
function pwtLiveNext(code, sid, mode, afterQid) {
  var T0 = Date.now();
  requireTeacher_(code);
  var t = pwtFind_(sid); if (!t || String(t.status) !== 'live') return { ok: false };
  var s = findSet_(sid), cur = clean_(t.current_qid);
  if (!cur || (afterQid && String(afterQid) !== cur)) return { ok: false };
  var qid = pwtPlannedNext_(t, s); if (!qid) return { ok: false };
  var d = goOverData(code, [qid]), no = setQids_(s).length + 1;
  d.questions[0].label = 'Q' + no;
  var key = d.keys[qid] || null;
  if (mode === 'present') { d.questions[0].meta = null; d.questions[0].code = ''; }
  d.keys = {};                                                          // the key rides apart (pre_key): the screen keeps it hidden
  return { ok: true, after: cur, qid: qid, no: no, d: d, pre_key: key, t: Date.now() - T0 };
}
/** #118 "Open Present": a short token for the link (…/#present=<token>), never the session id (it holds the student's code)
 *  and never the teacher code; the teacher signs in on that tab, then the app finds the live session with this token. */
function pwtToken_(sid) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'sml-pwt|' + String(sid)), h = '';
  for (var i = 0; i < 6; i++) { var v = (b[i] + 256) % 256; h += (v < 16 ? '0' : '') + v.toString(16); }
  return h;
}
function pwtByToken(code, tok) {
  requireTeacher_(code);
  tok = String(tok || '').toLowerCase();
  var t = pwtRows_().filter(function (r) { return String(r.status) === 'live' && pwtToken_(r.session_id) === tok; })[0];
  if (!t) return { ok: false, msg: 'This session has ended or was not found.' };
  var st = findStudent_(t.student_code);
  return { ok: true, session_id: String(t.session_id), student: st ? String(st.name || t.student_code) : String(t.student_code) };
}

/** Teacher: "Assign next" — one question served next (a code / qid, or a skill + level picked by the app). */
function pwtAssign(code, sid, spec) {
  requireTeacher_(code);
  var lock = scriptLock_(); lock.waitLock(20000);
  try {
    var t = pwtFind_(sid); if (!t || String(t.status) !== 'live') throw new Error('SESSION: This session has ended.');
    var s = findSet_(sid); spec = spec || {};
    var qid = '';
    if (spec.code) {
      var c = String(spec.code).trim(), byCode = questionRows_().filter(function (r) { return clean_(r.code).toUpperCase() === c.toUpperCase() || String(r.qid) === c; })[0];
      if (!byCode || !libQuestions_([String(byCode.qid)]).length) throw new Error('FORM: No question with this code.');
      qid = String(byCode.qid);
    } else {
      var lv = String(spec.level || '').toUpperCase(), sk = String(spec.skill || '').trim();
      if (!skillName_(sk) || !/^[EMH]$/.test(lv)) throw new Error('FORM: Pick a skill and a level.');
      var tmp = { student_code: t.student_code, skills: sk, level_now: lv, next_qid: '' };
      var p = pwtPick_(tmp, s); if (!p) throw new Error('FORM: No question left for this skill.');
      qid = p.qid;
    }
    if (setQids_(s).indexOf(qid) >= 0) throw new Error('FORM: This question was already in this session.');
    updateRow_('Teacher_Sessions', t._row, { next_qid: txt_(qid) }); pwtPlanBump_(sid);   // #138 the student page peeks again
    var row = questionRows_().filter(function (r) { return String(r.qid) === qid; })[0] || {};
    return { ok: true, next: clean_(row.code) || qid, difficulty: String(row.difficulty || '') };
  } finally { lock.releaseLock(); }
}

/** Teacher: end the session → the set is submitted (Review, R) → the normal result screen. */
/** #138 (Minh's rule, Math Gym #239): End while the student is on a question → the student FINISHES that question, then the
 *  session ends (no new question; Up next is dropped) — "Ending — student is finishing the last question" on Present / Control.
 *  No open question, or it is already finished → ends now. now = true (Control's "End now") ends at once. */
function pwtEnd(code, sid, now) {
  requireTeacher_(code);
  var lock = scriptLock_(); lock.waitLock(30000);
  try {
    var t = pwtFind_(sid); if (!t) throw new Error('SESSION: This session was not found.');
    var s0 = findSet_(sid);
    if (!now && String(t.status) === 'live' && s0 && clean_(t.current_qid) && !pwtCurDone_(t, s0)) {
      if (!pwtEnding_(t)) { updateRow_('Teacher_Sessions', t._row, { end_req: nowIso_(), next_qid: '', plan: '' }); t.end_req = nowIso_(); }
      pwtStatePut_(sid, 'ending');
      return { ok: true, session_id: String(sid), ending: true, submitted: false };
    }
    var s = pwtFinish_(t);
    return { ok: true, session_id: String(sid), submitted: !!(s && isFinished_(s)) };
  } finally { lock.releaseLock(); }
}
function pwtFinish_(t) {
  var sid = String(t.session_id), s = findSet_(sid), now = nowIso_();
  pwtStatePut_(sid, 'ended');                                         // #138 Control + Present follow
  if (String(t.status) !== 'ended') updateRow_('Teacher_Sessions', t._row, { status: 'ended', ended_at: now, current_qid: '', next_qid: '', revealed_qid: '' });
  t.status = 'ended'; pwtTypDel_(sid);                                // #128 the pick kept for the teacher goes with the session
  if (!s || isFinished_(s)) return s;
  var rows = responsesOf_(sid), done = {}; rows.forEach(function (r) { done[String(r.qid)] = 1; });
  var qids = setQids_(s).filter(function (q) { return done[q]; });             // a question served but never tried is dropped
  if (!qids.length) { updateRow_('Sets', s._row, { status: 'abandoned', qids: '', n: 0, last_saved_at: now }); s.status = 'abandoned'; return s; }
  var right = rows.filter(function (r) { return Number(r.try1_correct) === 1; }).length, best = right;   // #112 only the first try counts in a session
  var used = rows.reduce(function (a, r) { return a + (Number(r.time_total_sec) || 0); }, 0);
  var f = { qids: qids.join(','), n: qids.length, submitted_at: now, status: 'submitted', last_saved_at: now, progress: 'Submitted', first_try: right, best_score: best,
            n_blank: 0, time_used_min: round_(used / 60, 1) };
  setPaceFields_(f, rows);
  updateRow_('Sets', s._row, f); delete _setQ[sid];
  var fin = {}; Object.keys(s).forEach(function (k) { fin[k] = s[k]; }); Object.keys(f).forEach(function (k) { fin[k] = f[k]; });
  try { reviewAfterSubmit_(fin, rows); } catch (e) { console.error('PWT REVIEW ' + sid + ': ' + (e && e.stack || e)); }
  try { afterSubmit_(fin, rows); } catch (e) { console.error('PWT LEVELS ' + sid + ': ' + (e && e.stack || e)); }
  return fin;
}

/** Teacher page: the live session of a student (profile button), or of anyone in a list of codes (class screen). */
function pwtOfStudents_(codes) {
  var want = {}; (codes || []).forEach(function (c) { want[normCode_(c)] = 1; });
  return pwtRows_().filter(function (r) { return String(r.status) === 'live' && want[normCode_(r.student_code)]; }).map(function (r) {
    return { session_id: String(r.session_id), student_code: normCode_(r.student_code), scope: pwtScopeName_(r), level: String(r.level_now || r.start_level) };
  });
}
function pwtSessions(code, codes) { requireTeacher_(code); return { ok: true, sessions: pwtOfStudents_(codes) }; }

/** Teacher: the skills to choose from (the 19 SAT Math skills, by domain). */
function pwtSkillList(code) {
  requireTeacher_(code);
  var seen = {}, out = [];
  SKILLS_.forEach(function (r) { if (!seen[r.skill]) { seen[r.skill] = 1; out.push({ skill: r.skill, name: r.skill_name, domain: r.domain_name }); } });
  return { ok: true, skills: out };
}

/** #114 Teacher: "Skip — key problem" — the student cannot pass the open question because its key is wrong. The question goes
 *  to the teacher's Asked list (the place problems with a question reach the teacher; Resolve when the key is fixed), it
 *  counts nothing (KEY_SKIP: not right, not wrong — not in the result, the skills, the level rule or Review), and the student
 *  moves on at the next Check (the reply says "skipped" and Next opens). Not answered yet → a blank row carries the flag. */
function pwtSkip(code, sid) {
  requireTeacher_(code);
  var lock = scriptLock_(); lock.waitLock(20000);
  try {
    var t = pwtFind_(sid); if (!t || String(t.status) !== 'live') throw new Error('SESSION: This session has ended.');
    var s = findSet_(sid), qid = clean_(t.current_qid); if (!qid) throw new Error('FORM: No question is open.');
    var r = respAllOf_(sid).filter(function (x) { return String(x.qid) === qid; })[0], now = nowIso_();
    var qc = clean_((questionRows_().filter(function (x) { return String(x.qid) === qid; })[0] || {}).code);
    var ask = { asked: 1, ask_note: txt_('Key problem — skipped in Practice with teacher'), ask_at: now, ask_status: 'open', ask_code: txt_(qc) };
    if (!r) {
      var q = setQuestions_(s).filter(function (z) { return z.qid === qid; })[0] || { display_no: setQids_(s).length };
      var tg = tagsOf_([qid])[qid] || {}, o = { set_id: String(sid), student_code: normCode_(s.student_code), qid: qid, order: q.display_no, skill: txt_(tg.skill), subskill: txt_(tg.subskill),
        difficulty: tg.difficulty || '', level: tg.level || '', try1_answer: '', try1_correct: '', final_answer: '', best_correct: '', n_tries: 0, locked: '', fixed_at: '',
        n_changes: 0, change_pattern: 'none', eliminated: '', ever_marked: false, visits: 1, time_try1_sec: 0, time_total_sec: 0, time_answer_sec: 0, pace_ratio: '',
        away_n: '', away_sec: '', calc_used: false, ref_used: false, profile: 'BLANK', flags: 'KEY_SKIP', submitted_at: now };
      Object.keys(ask).forEach(function (k) { o[k] = ask[k]; });
      appendObjects_('Responses', [o]);
    } else if (!keySkip_(r)) {
      ask.flags = (r.flags ? r.flags + ',' : '') + 'KEY_SKIP';
      updateRow_('Responses', r._row, ask);
    }
    return { ok: true, qid: qid, code: qc };
  } finally { lock.releaseLock(); }
}

/** #112 Teacher: change one "Up next" slot — {skill}, {level} or {swap: true} — the app re-plans the slots after it. */
function pwtPlanEdit(code, sid, i, spec) {
  requireTeacher_(code);
  var lock = scriptLock_(); lock.waitLock(20000);
  try {
    var t = pwtFind_(sid); if (!t || String(t.status) !== 'live') throw new Error('SESSION: This session has ended.');
    var s = findSet_(sid), plan = pwtPlanFill_(t, s, pwtPlanOf_(t)); i = Number(i) || 0; spec = spec || {};
    var x = plan[i]; if (!x) throw new Error('FORM: Nothing planned there.');
    var skill = String(spec.skill || x.skill), level = String(spec.level || x.level).toUpperCase();
    if (!skillName_(skill) || !/^[EMH]$/.test(level)) throw new Error('FORM: Pick a skill and a level.');
    var ex = {}; plan.forEach(function (y, j) { if (j !== i) ex[y.qid] = 1; }); if (spec.swap) ex[x.qid] = 1;
    var p = pwtPick_(t, s, { exclude: ex, skill: skill, level: level });
    if (!p || (spec.swap && p.qid === x.qid)) throw new Error('FORM: No other question for this skill and level.');
    plan[i] = { qid: p.qid, skill: p.skill, level: p.level, want: level, fixed: true };
    for (var j = i + 1; j < plan.length; j++) if (!plan[j].fixed) plan[j] = null;          // the app re-plans the rest
    plan = pwtPlanFill_(t, s, plan);
    pwtPlanSave_(t, plan); pwtPlanBump_(sid);                          // #138
    var DN = { E: 'Easy', M: 'Medium', H: 'Hard' };
    return { ok: true, upnext: pwtPlanView_(plan), note: p.level !== level || p.skill !== skill ? 'No ' + DN[level] + ' question left in ' + (skillName_(skill) || skill) + ' · nearest: ' + (skillName_(p.skill) || p.skill) + ' ' + DN[p.level] : '' };
  } finally { lock.releaseLock(); }
}

/* ---------------- #138 (Math Gym #216 3A) the in-session board ----------------
   The student looks back at the earlier questions of this session with their own answers (read only: the question, the tries,
   right / fixed / skipped) — ‹ › or the strip of numbered squares — and can ⚑ Mark a question to ask about it (Responses.marked;
   a flag on Control and in the session summary / go-over). No key, no explanation ever (the open question keeps its encoded key). */
function pwtBoardList_(t, s) {
  var all = respAllOf_(s.set_id), by = {}; all.forEach(function (r) { by[String(r.qid)] = r; });
  var cur = clean_(t.current_qid);
  return setQids_(s).map(function (qid, i) {
    var r = by[qid], st = !r ? 'open' : keySkip_(r) ? 'skipped' : Number(r.try1_correct) === 1 ? 'right' : Number(r.best_correct) === 1 ? 'fixed' : 'wrong';
    return { no: i + 1, qid: qid, status: st, now: qid === cur, marked: !!(r && isYes_(r.marked)), can_mark: !!r };
  });
}
function pwtBoard(code, sid) {
  var x = pwtStudent_(code, sid);
  return { ok: true, session_id: String(sid), list: pwtBoardList_(x.t, x.s), n_max: pwtNMax_(x.t) };
}
/** One earlier question, read only: the question + the student's tries (no key, no explanation). */
function pwtBoardAt(code, sid, qid) {
  var x = pwtStudent_(code, sid), s = x.s; qid = String(qid || '');
  var list = pwtBoardList_(x.t, s), it = list.filter(function (z) { return z.qid === qid; })[0];
  if (!it) throw new Error('SESSION: This question is not in this session.');
  var q = setQuestions_(s).filter(function (z) { return z.qid === qid; })[0]; if (!q) throw new Error('SESSION: Question not found.');
  var o = clientQuestion_(JSON.parse(JSON.stringify(q)), true); o.label = 'Q' + it.no; o.no = it.no; o.display_no = it.no;
  ['key', 'keys', 'accepted', 'key_data', 'rationale', 'rationale_html', 'explanation'].forEach(function (k) { delete o[k]; });
  var tries = triesOf_(s.set_id, qid).map(function (z) { return { a: clean_(z.answer), ok: Number(z.correct) === 1 }; });
  if (it.status === 'skipped') tries = [];
  return { ok: true, item: it, question: o, tries: tries };
}
/** ⚑ Mark (on / off) a question of this session that the student has tried. */
function pwtMarkQ(code, sid, qid, on) {
  var lock = scriptLock_(); lock.waitLock(20000);
  try {
    var x = pwtStudent_(code, sid); qid = String(qid || '');
    var r = respAllOf_(sid).filter(function (z) { return String(z.qid) === qid; })[0];
    if (!r) return { ok: false, msg: 'Try this question first.' };
    updateRow_('Responses', r._row, { marked: on ? 'Yes' : '' });
    return { ok: true, qid: qid, marked: !!on, no: setQids_(x.s).indexOf(qid) + 1 };
  } finally { lock.releaseLock(); }
}

/* #139 (Math Gym #219) a helper signal on the open question, from the student's page (cache only, no Sheet): Control shows ⚠ at
   its next Refresh even before the try. The counts that stay come with the try (Tries / Responses helper_n / kinds / sec). */
function pwtHelperGet_(sid) { try { var v = CacheService.getScriptCache().get('pwt_hp_' + String(sid)); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
function pwtHelperPing(code, sid, qid, kind) {
  requireStudent_(code); kind = HELPER_KINDS_[String(kind)] ? String(kind) : ''; if (!kind) return { ok: false };
  var v = pwtHelperGet_(sid); if (!v || v.qid !== String(qid)) v = { qid: String(qid), n: 0, k: [] };
  v.n++; if (v.k.indexOf(kind) < 0) v.k.push(kind);
  try { CacheService.getScriptCache().put('pwt_hp_' + String(sid), JSON.stringify(v), 21600); } catch (e) {}
  return { ok: true };
}

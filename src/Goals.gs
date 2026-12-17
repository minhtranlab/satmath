/**
 * SAT Math Lib — #136 "Daily goal" (Minh 17/12/2026): a recurring assignment by COUNT. The teacher sets how many questions
 * (5 / 10 / 15 or any number) and how often (every 1 / 2 / 3 / 7 days); the app picks the topics and the difficulty.
 *
 * Periods (Asia/Saigon days): period 1 starts 00:00 (goal_start_hour) on the start day and lasts freq days; each next one
 * starts the day after. Optional end day (the last period is the one that starts on or before it). Changes (count,
 * frequency, topics, students, Pause / Resume / Stop) apply from the NEXT period: each is a version {from: first day, …}
 * kept in Goals.versions; the period grid follows the version in force on its first day.
 *
 * Owed (Minh 17/12): size_k = min(goal + owed_{k-1}, cap × goal) (cap = goal_cap_mult, 3); owed_k = size_k − answered_k
 * (answered = right or wrong; a blank does not count). A period with no visit owes its whole size. A paused period owes
 * nothing and keeps what was owed. Owed above the cap is not served but counted for the teacher ("missed in total").
 *
 * The set of a period is built the first time the student opens it in that period (one call) and is then FIXED — the same
 * Sets row (kind 'assignment', assignment_id = goal id), so Result / Go over / Fix / Review / Levels / time flags are a
 * normal assignment's. At the end of its period an unfinished set closes: the answered questions are graded like a
 * submit (status submitted, progress "Closed at the end of its period"), the unanswered ones are dropped from the set (never
 * marked seen); nothing answered → status expired. This happens the next time the student opens the app (lazy, under the
 * lock); every teacher screen works the same numbers out without writing.
 *
 * Tabs: Goals (one row per goal) · Goal_Periods (one row per goal × student × period: written when a set opens and when a
 * period is closed — a log for Minh; the app trusts its size + set id).
 */
var GOAL_LABEL = 'Daily goal';                                     // the one place the student / teacher label lives
var GOAL_FREQS_ = [1, 2, 3, 7];
var GOAL_FREQ_NAMES_ = { 1: 'every day', 2: 'every 2 days', 3: 'every 3 days', 7: 'every week' };
var GOAL_MAX_ = 40;
var LADDER_ = ['E1', 'E2', 'E3', 'M1', 'M2', 'M3', 'H1', 'H2', 'H3'];
var _goalNow = 0;                                                  // tests: the clock (ms); 0 = now
function goalNowMs_() { return _goalNow || Date.now(); }
function goalHour_() { var h = Number(getSettings_().goal_start_hour); return h >= 0 && h < 24 ? Math.floor(h) : 0; }
function goalCap_() { var c = Number(getSettings_().goal_cap_mult); return c >= 1 ? c : 3; }
/** Day number of a moment in Asia/Saigon (UTC+7), shifted by the period start hour. */
function goalDayOf_(ms) { return Math.floor((ms + (7 - goalHour_()) * 3600000) / 86400000); }
function goalDayFromStr_(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fmtDay_(v)); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null; }
function goalDayStr_(d) { return new Date(d * 86400000).toISOString().slice(0, 10); }
/** "Fri 18/12" */
function goalDayLabel_(d) { var x = new Date(d * 86400000); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getUTCDay()] + ' ' + ('0' + x.getUTCDate()).slice(-2) + '/' + ('0' + (x.getUTCMonth() + 1)).slice(-2); }
function goalFreqName_(f) { return GOAL_FREQ_NAMES_[f] || 'every ' + f + ' days'; }
function goalPer_(v) { return v.goal + (v.freq === 1 ? '/day' : v.freq === 7 ? '/week' : ' every ' + v.freq + ' days'); }

/* ---------------- rows ---------------- */
function goalTabRows_(name) { try { return hasTab_(name) ? readTable_(name).rows : []; } catch (e) { return []; } }
function goalRows_() { return goalTabRows_('Goals').filter(function (g) { return g.goal_id && String(g.status) !== 'deleted'; }); }
function isGoalId_(aid) { return /^G-/.test(String(aid || '')); }
/** A Goals row → {id, start, end, versions: [{from, goal, freq, mode, topics, target, state}]} */
function goalParse_(g) {
  var vs = []; try { vs = JSON.parse(String(g.versions || '[]')) || []; } catch (e) { vs = []; }
  var start = goalDayFromStr_(g.start), end = g.end ? goalDayFromStr_(g.end) : null;
  if (!vs.length) {                                                // a row typed by hand: one version from its columns
    var tp = []; try { tp = JSON.parse(String(g.topics || '[]')) || []; } catch (e) {}
    vs = [{ from: start, goal: Number(g.goal) || 5, freq: Number(g.freq_days) || 1, mode: String(g.topics_mode || 'recommended'), topics: tp,
            target: String(g.target_type) === 'student' ? 'st:' + normCode_(g.target_id) : String(g.target_id), state: 'active' }];
  }
  vs.sort(function (a, b) { return a.from - b.from; });
  return { id: String(g.goal_id), row: g, start: start, end: end, versions: vs, created: g.created };
}
function goalVersionAt_(G, day) {
  var v = G.versions[0];
  for (var i = 0; i < G.versions.length; i++) if (G.versions[i].from <= day) v = G.versions[i];
  return v;
}
var _goalMem = {};
function goalMembers_(target) {
  var t = String(target || ''); if (!_goalMem) _goalMem = {};
  if (_goalMem[t]) return _goalMem[t];
  var m = [];
  if (t.indexOf('st:') === 0) m = [normCode_(t.slice(3))];
  else { var c = readTable_('Classes').rows.filter(function (x) { return String(x.class_id) === t; })[0]; m = c ? codesOf_(c.student_codes) : []; }
  return (_goalMem[t] = m);
}
function goalHasStudent_(G, codeN) { return G.versions.some(function (v) { return goalMembers_(v.target).indexOf(codeN) >= 0; }); }

/* ---------------- one student's periods (pure: reads only) ---------------- */
var _goalCtx = null;
function goalCtx_() {
  if (_goalCtx) return _goalCtx;
  var recs = {}, sets = {}, ans = {};
  goalTabRows_('Goal_Periods').forEach(function (r) { recs[String(r.goal_id) + '|' + normCode_(r.student_code) + '|' + fmtDay_(r.period_start)] = r; });
  readTable_('Sets').rows.forEach(function (s) { if (isGoalId_(s.assignment_id)) sets[String(s.set_id)] = s; });
  readTable_('Responses').rows.forEach(function (r) {
    var id = String(r.set_id); if (!sets[id]) return;
    if (String(r.try1_answer === undefined ? '' : r.try1_answer).replace(/^'/, '') !== '') ans[id] = (ans[id] || 0) + 1;
  });
  _goalCtx = {
    rec: function (gid, c, day) { return recs[gid + '|' + c + '|' + goalDayStr_(day)] || null; },
    set: function (id) { return sets[String(id)] || null; },
    answered: function (s) {
      if (isFinished_(s)) return ans[String(s.set_id)] || 0;
      var st = parseState_(s) || {}, a = ((st.parts || {})[SET_PART] || {}).ans || {}, q = setQids_(s);
      return q.filter(function (x) { return a[x] !== undefined && a[x] !== null && a[x] !== ''; }).length;
    }
  };
  return _goalCtx;
}
function goalReset_() { _goalCtx = null; _goalMem = {}; }
/**
 * The periods of goal G for one student up to now: [{no, start, end, current, goal, freq, size, owed_in, owed_out, answered,
 * dropped, set_id, set_done, status (done / partial / missed / open / due / paused)}] + owed now + missed in total.
 */
function goalTimeline_(G, codeN, nowMs) {
  var ctx = goalCtx_(), today = goalDayOf_(nowMs || goalNowMs_()), cap = goalCap_();
  var out = [], owed = 0, missed = 0, day = G.start, k = 0, cur = null;
  if (day === null) return { periods: [], owed: 0, missed: 0, current: null };
  while (day <= today && (G.end === null || day <= G.end) && k < 3000) {
    var v = goalVersionAt_(G, day);
    if (v.state === 'stopped') break;
    var len = Math.max(1, Number(v.freq) || 1), end = day + len - 1, isCur = today <= end;
    k++;
    if (goalMembers_(v.target).indexOf(codeN) < 0) { day = end + 1; continue; }        // not in the goal then: no period
    var p = { no: k, start: day, end: end, current: isCur, goal: Number(v.goal) || 0, freq: len, owed_in: owed, dropped: 0, answered: 0, set_id: '', set_done: false };
    if (v.state === 'paused') {
      p.paused = true; p.size = 0; p.owed_out = owed; p.status = 'paused';
    } else {
      var rec = ctx.rec(G.id, codeN, day), want = p.goal + owed, capN = cap * p.goal;
      if (rec && rec.set_id) { p.size = Number(rec.size) || 0; p.set_id = String(rec.set_id); p.dropped = Number(rec.missed) || 0; p.owed_in = Number(rec.owed_in) || 0; }
      else { p.size = Math.min(want, capN); p.dropped = Math.max(0, want - capN); }
      var s = p.set_id ? ctx.set(p.set_id) : null;
      if (s) { p.answered = ctx.answered(s); p.set_done = isFinished_(s); p.set_open = isOpenStatus_(s.status); }
      if (isCur) { p.status = p.set_done ? 'done' : s ? 'open' : 'due'; p.owed_out = null; if (s) missed += p.dropped; }
      else {
        p.owed_out = Math.max(0, p.size - p.answered);
        p.status = p.size && p.answered >= p.size ? 'done' : p.answered > 0 ? 'partial' : 'missed';
        owed = p.owed_out; missed += p.dropped;
      }
    }
    out.push(p); if (isCur) cur = p;
    day = end + 1;
  }
  // owed now: still in today's set while it is not done; once done, only what was left blank
  return { periods: out, owed: cur ? (cur.set_done ? Math.max(0, cur.size - cur.answered) : cur.owed_in) : owed, missed: missed, current: cur, next_day: cur ? goalNextDay_(G, cur.end + 1, codeN) : null };
}
/** The first day of the next period that will have a set for this student (null: paused / stopped / ended / not in it). */
function goalNextDay_(G, day, codeN) {
  if (G.end !== null && day > G.end) return null;
  var v = goalVersionAt_(G, day);
  if (v.state !== 'active' || goalMembers_(v.target).indexOf(codeN) < 0) return null;
  return day;
}
/** First day of the period after the one running now (changes start there); before the start: the start day. */
function goalNextStart_(G, nowMs) {
  var today = goalDayOf_(nowMs || goalNowMs_()), day = G.start, k = 0;
  if (today < G.start) return G.start;
  while (day <= today && k < 3000) { var v = goalVersionAt_(G, day); day += Math.max(1, Number(v.freq) || 1); k++; }
  return day;
}

/* ---------------- the picker (Brain 17/12) ---------------- */
function goalLadder_(r) {
  var d = String(r.difficulty).toUpperCase(), b = { E: 0, M: 3, H: 6 }[d]; if (b === undefined) b = 3;
  return b + Math.min(3, Math.max(1, Number(r.level) || 2)) - 1;
}
/** j-th item of a skill for a student at level E / M / H: one step BELOW the level, then up to it (Hard: M3 → H1 → H2 → H3,
 *  then H2 / H3; Medium: E3 → M1 → M2 → M3; Easy: E1 → E2 → E3). */
function goalTarget_(level, j) {
  var base = { E: 0, M: 3, H: 6 }[String(level || 'E').toUpperCase()]; if (base === undefined) base = 0;
  if (j <= 3) return Math.min(base + 2, Math.max(0, base - 1) + j);
  return base + 1 + (j % 2);
}
/** Goal items this student already had, per skill (+ Mixed items) — the weights then even out over time. */
function goalPast_(codeN) {
  var sk = {}; questionRows_().forEach(function (r) { sk[String(r.qid)] = clean_(r.skill); });
  var out = {};
  readTable_('Sets').rows.forEach(function (s) {
    if (normCode_(s.student_code) !== codeN || !(String(s.kind) === 'mixed' || isGoalId_(s.assignment_id))) return;
    setQids_(s).forEach(function (q) { var k = sk[q]; if (k) out[k] = (out[k] || 0) + 1; });
  });
  return out;
}
/**
 * n questions for one student. v.mode 'choose' → only the ticked skills / sub-skills, spread evenly (round robin);
 * otherwise "Recommended" = the Mixed Practice / Focus order: skills with unfixed wrong answers or tagged mistakes first,
 * then by Skill_Profile weight (rare Q.F / Q.G come seldom), ≤ 2 per skill per 5 questions. Each item: its ladder step
 * (goalTarget_), version A, live, Skill_Profile difficulties only (no Easy for S.C / S.D, no Hard for Q.D / Q.E), questions
 * not seen in block_days first, unseen first, one per twin group. The set goes easy → hard.
 */
function goalPick_(codeN, n, v, seed) {
  var S = getSettings_(), tries = firstTries_(codeN), hist = historyOf_(codeN, tries), now = Date.now();
  var pool = livePool_(), bySkill = {};
  pool.forEach(function (r) { (bySkill[clean_(r.skill)] = bySkill[clean_(r.skill)] || []).push(r); });
  var lvRows = {}; readTable_('Levels').rows.forEach(function (r) { if (normCode_(r.student_code) === codeN && /^[EMH]$/.test(String(r.level))) lvRows[clean_(r.skill)] = String(r.level); });
  var lvl = {}, levelOf = function (k) { return lvl[k] || (lvl[k] = lvRows[k] || initialLevel_(tries, k, S, codeN)); };
  var sd = seedOf_(seed || (codeN + now));
  var plan = [];
  var topics = (v.topics || []).map(String).filter(String);
  if (v.mode === 'choose' && topics.length) {
    var tps = topics.map(function (c) {
      var sub = /\.\d+$/.test(c), sk = sub ? (SKILLS_.filter(function (x) { return x.subskill === c; })[0] || {}).skill : c;
      return { code: c, sub: sub, skill: sk };
    }).filter(function (t) { return t.skill && (bySkill[t.skill] || []).some(function (r) { return !t.sub || clean_(r.subskill) === t.code; }); });
    tps = shuffle_(tps, sd);                                         // which topic gets the extra items when n does not divide
    for (var i = 0; i < n && tps.length; i++) plan.push(tps[i % tps.length]);
  } else {
    var skills = []; SKILLS_.forEach(function (r) { if (skills.indexOf(r.skill) < 0 && (bySkill[r.skill] || []).length) skills.push(r.skill); });
    var weights = mixedWeights_(skills), perSkill = Math.max(1, Math.floor(2 * n / 5));
    var kinds = setKinds_(), hurt = {};
    readTable_('Responses').rows.forEach(function (r) {
      if (normCode_(r.student_code) !== codeN || kinds[String(r.set_id)] === 'placement' || noCount_(r)) return;
      var k = clean_(r.skill); if (!k) return;
      var t = clean_(r.mistake_type), unfixed = Number(r.try1_correct) !== 1 && Number(r.best_correct) !== 1;
      if (unfixed || (t && t !== 'Not A Mistake')) hurt[k] = Math.max(hurt[k] || 0, toMs_(r.submitted_at));
    });
    var rr = {}; shuffle_(skills.slice(), sd).forEach(function (k, i) { rr[k] = i; });
    var first = skills.filter(function (k) { return hurt[k]; }).sort(function (a, b) { return hurt[b] - hurt[a] || rr[a] - rr[b]; }).slice(0, Math.ceil(n / 2));
    var tie = {}; skills.forEach(function (k) { tie[k] = (DIFF_ORDER_[levelOf(k)] || 2) * 1000 + rr[k]; });
    plan = mixedPlan_(skills, weights, goalPast_(codeN), n, perSkill, first, tie).map(function (k) { return { code: k, sub: false, skill: k }; });
  }
  var used = {}, twins = {}, cnt = {}, picked = [];
  var take = function (t, pi) {
    var j = cnt[t.code] || 0, target = goalTarget_(levelOf(t.skill), j), prof = skillProfile_(t.skill);
    var c0 = (bySkill[t.skill] || []).filter(function (r) {
      var tw = String(r.twin_group || '');
      return (!t.sub || clean_(r.subskill) === t.code) && !used[String(r.qid)] && !(tw && twins[tw]);
    });
    if (!c0.length) return false;
    var cands = c0.filter(function (r) { return !!prof.allowed[String(r.difficulty).toUpperCase()]; });
    if (!cands.length) cands = c0;
    var rnd = {}; shuffle_(cands.slice(), sd + pi + 1).forEach(function (r, i) { rnd[String(r.qid)] = i; });
    var key = function (r) {
      var h = hist[String(r.qid)], dist = Math.abs(goalLadder_(r) - target);
      return [h && now - h.last_ms < S.block_days * 86400000 ? 1 : 0, dist > 1 ? 1 : 0, h ? 1 : 0, dist, rnd[String(r.qid)]];
    };
    cands.sort(function (a, b) { var x = key(a), y = key(b); for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
    var r0 = cands[0];
    used[String(r0.qid)] = 1; if (r0.twin_group) twins[String(r0.twin_group)] = 1;
    cnt[t.code] = j + 1; picked.push({ r: r0, slot: LADDER_[target], i: picked.length });
    return true;
  };
  plan.forEach(function (t, pi) { take(t, pi); });
  // a topic that ran out: the others fill (same order), so the set still has n questions when the library allows it
  for (var round = 0; picked.length < n && plan.length && round < n; round++) {
    var before = picked.length;
    for (var q = 0; q < plan.length && picked.length < n; q++) take(plan[q], 1000 + round * 50 + q);
    if (picked.length === before) break;
  }
  picked = picked.slice(0, n).sort(function (a, b) { return goalLadder_(a.r) - goalLadder_(b.r) || a.i - b.i; });   // easy → hard
  return { qids: picked.map(function (x) { return String(x.r.qid); }), slots: picked.map(function (x) { return x.slot; }).join(','),
           skills: Object.keys(cnt) };
}

/* ---------------- writes: close past periods, log them (under the lock) ---------------- */
/** Close a set whose period is over: answered questions graded (like a submit), the rest dropped; nothing → expired. */
function goalExpireSet_(s) {
  var st = parseState_(s) || {}, a = ((st.parts || {})[SET_PART] || {}).ans || {}, q = setQids_(s);
  var done = q.filter(function (x) { return a[x] !== undefined && a[x] !== null && a[x] !== ''; });
  if (!done.length) { updateRow_('Sets', s._row, { status: 'expired', progress: 'Closed at the end of its period: nothing answered', last_saved_at: nowIso_() }); return 0; }
  updateRow_('Sets', s._row, { qids: done.join(','), n: done.length });
  var s2 = {}; Object.keys(s).forEach(function (k) { s2[k] = s[k]; }); s2.qids = done.join(','); s2.n = done.length;
  delete _setQ[String(s.set_id)];
  finishSet_(s2, { state: st }, 'Closed at the end of its period: ' + done.length + ' of ' + q.length + ' answered');
  return done.length;
}
/** Does this student need goalSync_ (a past period not closed / not logged)? Read-only. */
function goalNeedsSync_(codeN) {
  var gs = goalRows_().map(goalParse_).filter(function (G) { return goalHasStudent_(G, codeN); });
  if (!gs.length) return false;
  var ctx = goalCtx_();
  return gs.some(function (G) {
    return goalTimeline_(G, codeN).periods.some(function (p) {
      var rec = ctx.rec(G.id, codeN, p.start);
      if (p.current) return !!(rec && p.set_done && String(rec.status) !== 'done');
      return !rec || String(rec.status) === 'open' || !!p.set_open;
    });
  });
}
/** Close every past period of this student's goals: open sets → graded / expired; Goal_Periods rows written. Caller holds the lock. */
function goalSync_(codeN) {
  goalReset_();
  var gs = goalRows_().map(goalParse_).filter(function (G) { return goalHasStudent_(G, codeN); }), n = 0;
  gs.forEach(function (G) {
    goalTimeline_(G, codeN).periods.forEach(function (p) {
      if (p.current || !p.set_open) return;
      goalExpireSet_(goalCtx_().set(p.set_id)); n++;
    });
  });
  if (n) { _tables = {}; goalReset_(); }
  var at = nowIso_(), add = [];
  gs.forEach(function (G) {
    var tl = goalTimeline_(G, codeN);
    tl.periods.forEach(function (p) {
      var rec = goalCtx_().rec(G.id, codeN, p.start);
      if (p.current && !(rec && p.set_done)) return;
      var f = { goal_id: G.id, student_code: codeN, period_no: p.no, period_start: txt_(goalDayStr_(p.start)), period_end: txt_(goalDayStr_(p.end)),
                size: p.size, owed_in: p.owed_in, set_id: p.set_id || '', answered: p.answered, owed_out: p.owed_out === null ? '' : p.owed_out,
                status: p.status, missed: p.dropped || 0, updated: at };
      if (!rec) { add.push(f); return; }
      var ch = {}; ['size', 'owed_in', 'answered', 'owed_out', 'status', 'missed'].forEach(function (k) { if (String(rec[k]) !== String(f[k])) ch[k] = f[k]; });
      if (Object.keys(ch).length) { ch.updated = at; updateRow_('Goal_Periods', rec._row, ch); }
    });
  });
  if (add.length) appendObjects_('Goal_Periods', add);
  goalReset_();
  return n + add.length;
}
/** homeData: close past periods first when needed (fresh reads + the lock), once per period. */
function goalSyncIfNeeded_(codeN) {
  try {
    if (!hasTab_('Goals') || !goalNeedsSync_(codeN)) return false;
  } catch (e) { return false; }
  _readMode = 'fresh'; _tables = {}; goalReset_();
  var lock = scriptLock_(); lock.waitLock(20000);
  try { goalSync_(codeN); } finally { lock.releaseLock(); }
  _tables = {}; goalReset_(); _setQ = {};
  return true;
}

/* ---------------- student ---------------- */
/** Home cards: one per goal with a period running now (not paused). Done → "Done ✓ · next set Fri 18/12". */
function goalCardsFor_(codeN) {
  var out = [];
  goalRows_().map(goalParse_).forEach(function (G) {
    if (!goalHasStudent_(G, codeN)) return;
    var tl = goalTimeline_(G, codeN), p = tl.current;
    if (!p || p.paused) return;
    var s = p.set_id ? goalCtx_().set(p.set_id) : null;
    out.push({ goal: true, assignment_id: G.id, goal_id: G.id, title: GOAL_LABEL, n: s ? Number(s.n) || p.size : p.size, owed: p.owed_in,
               set_id: s && !p.set_done ? String(s.set_id) : '', result_set: s && p.set_done ? String(s.set_id) : '', answered: p.answered,
               done: p.set_done, left_blank: p.set_done ? Math.max(0, p.size - p.answered) : 0,
               next: tl.next_day !== null ? goalDayLabel_(tl.next_day) : '', due: p.freq > 1 ? goalDayLabel_(p.end) : '', per: goalPer_(p), when: goalFreqName_(p.freq) });
  });
  return out.sort(function (a, b) { return (a.done ? 1 : 0) - (b.done ? 1 : 0); });
}
function startGoal(code, gid, opts) { return withSet_(startGoalCore_(code, gid), code, opts); }
function startGoalCore_(code, gid) {
  var st = requireStudent_(code), c = normCode_(st.student_code);
  var lock = scriptLock_(); lock.waitLock(20000);
  try {
    goalSync_(c);                                                   // close the past periods first (owed is then right)
    var g = goalRows_().filter(function (x) { return String(x.goal_id) === String(gid); })[0];
    if (!g) throw new Error('FORM: This goal is not available.');
    var G = goalParse_(g);
    if (!goalHasStudent_(G, c)) throw new Error('FORM: This goal is not available.');
    var tl = goalTimeline_(G, c), p = tl.current;
    if (!p || p.paused) throw new Error('FORM: There is no set for today. Come back ' + (tl.next_day !== null ? 'on ' + goalDayLabel_(tl.next_day) : 'later') + '.');
    if (p.set_id) { var s0 = goalCtx_().set(p.set_id); return { ok: true, set_id: p.set_id, resumed: true, done: !!(s0 && isFinished_(s0)) }; }
    var v = goalVersionAt_(G, p.start), setId = newSetId_(c);
    var pk = goalPick_(c, p.size, v, setId);
    if (!pk.qids.length) throw new Error('FORM: There are no questions for this goal yet. Tell your teacher.');
    var dropped = p.dropped;                                        // fewer in the library than asked: not owed (size = what was served)
    appendObjects_('Sets', [{ set_id: setId, student_code: c, kind: 'assignment', assignment_id: G.id, skill: '', n: pk.qids.length, qids: pk.qids.join(','),
                              level_at_start: 'goal', slots: pk.slots, created_at: nowIso_(), status: 'in_progress', events_saved: 0, last_saved_at: nowIso_() }]);
    var rec = goalCtx_().rec(G.id, c, p.start), f = { goal_id: G.id, student_code: c, period_no: p.no, period_start: txt_(goalDayStr_(p.start)), period_end: txt_(goalDayStr_(p.end)),
      size: pk.qids.length, owed_in: p.owed_in, set_id: setId, answered: 0, owed_out: '', status: 'open', missed: dropped, updated: nowIso_() };
    if (rec) updateRow_('Goal_Periods', rec._row, f); else appendObjects_('Goal_Periods', [f]);
    goalReset_();
    return { ok: true, set_id: setId, n: pk.qids.length, owed: p.owed_in };
  } finally { lock.releaseLock(); }
}

/* ---------------- teacher ---------------- */
function goalSpec_(f, base) {
  var o = {}; base = base || {};
  var n = f.goal !== undefined ? Math.round(Number(f.goal)) : base.goal;
  if (!(n >= 1 && n <= GOAL_MAX_)) throw new Error('FORM: The goal is 1 to ' + GOAL_MAX_ + ' questions.');
  var fr = f.freq !== undefined ? Number(f.freq) : base.freq;
  if (GOAL_FREQS_.indexOf(fr) < 0) throw new Error('FORM: Choose every day, every 2 days, every 3 days or every week.');
  var mode = String(f.mode !== undefined ? f.mode : base.mode || 'recommended') === 'choose' ? 'choose' : 'recommended';
  var tps = (f.topics !== undefined ? f.topics : base.topics || []).map(String).filter(function (c) { return /\.\d+$/.test(c) ? !!SKILLS_.filter(function (x) { return x.subskill === c; })[0] : !!skillName_(c); });
  if (mode === 'choose' && !tps.length) throw new Error('FORM: Tick at least one topic, or choose Recommended.');
  var target = f.target !== undefined && f.target !== '' ? f.target : base.target;
  var T = resolveTarget_(target); if (T.kind === 'all') throw new Error('FORM: Choose a student or a class.');
  o.goal = n; o.freq = fr; o.mode = mode; o.topics = mode === 'choose' ? tps : []; o.target = T.kind === 'student' ? 'st:' + T.id : T.id; o.T = T;
  return o;
}
function goalRowFields_(G, vs) {
  var last = vs[vs.length - 1], T = resolveTarget_(last.target);
  return { goal: last.goal, freq_days: last.freq, topics_mode: last.mode, topics: txt_(JSON.stringify(last.topics || [])),
           target_type: T.kind, target_id: T.id, status: last.state, versions: txt_(JSON.stringify(vs)), updated: nowIso_() };
}
/** New daily goal: {target, goal, freq, mode, topics, start, end}. */
function createGoal(code, spec) {
  requireTeacher_(code); spec = spec || {};
  var o = goalSpec_(spec, {});
  var today = goalDayOf_(goalNowMs_()), start = /^\d{4}-\d{2}-\d{2}$/.test(String(spec.start || '')) ? goalDayFromStr_(spec.start) : today;
  var end = /^\d{4}-\d{2}-\d{2}$/.test(String(spec.end || '')) ? goalDayFromStr_(spec.end) : null;
  if (start < today) start = today;                                 // never owes for days before it was set
  if (end !== null && end < start) throw new Error('FORM: The end date is before the start.');
  return withLock_(function () {
    var day = fmtDate_(new Date(), 'yyyyMMdd'), n = goalTabRows_('Goals').filter(function (x) { return String(x.goal_id).indexOf('G-' + day + '-') === 0; }).length;
    var id = 'G-' + day + '-' + (n + 1);
    var vs = [{ from: start, goal: o.goal, freq: o.freq, mode: o.mode, topics: o.topics, target: o.target, state: 'active' }];
    var f = goalRowFields_(null, vs);
    f.goal_id = id; f.title = GOAL_LABEL; f.start = txt_(goalDayStr_(start)); f.end = end === null ? '' : txt_(goalDayStr_(end)); f.created = nowIso_();
    appendObjects_('Goals', [f]);
    return { ok: true, goal_id: id, per: goalPer_(o), who: o.T.title, starts: goalDayLabel_(start) };
  });
}
function goalRowById_(gid) {
  var g = goalTabRows_('Goals').filter(function (x) { return String(x.goal_id) === String(gid); })[0];
  if (!g || String(g.status) === 'deleted') throw new Error('FORM: Goal not found.');
  return g;
}
/** A new version from the next period (or from the start, before it). */
function goalNewVersion_(gid, change) {
  var g = goalRowById_(gid), G = goalParse_(g), from = goalNextStart_(G);
  var cur = goalVersionAt_(G, from), nv = {};                       // a change already waiting for that day is the base
  Object.keys(cur).forEach(function (k) { nv[k] = cur[k]; });
  Object.keys(change).forEach(function (k) { nv[k] = change[k]; });
  nv.from = from;
  var vs = G.versions.filter(function (v) { return v.from < from; }).concat([nv]);
  var f = goalRowFields_(G, vs);
  updateRow_('Goals', g._row, f);
  return { ok: true, from: goalDayLabel_(from), state: nv.state };
}
/** Edit: count, frequency, topics, students (from the next period); end date at once. */
function editGoal(code, gid, f) {
  requireTeacher_(code); f = f || {};
  return withLock_(function () {
    var G = goalParse_(goalRowById_(gid)), last = G.versions[G.versions.length - 1];
    var o = goalSpec_(f, last);
    var r = goalNewVersion_(gid, { goal: o.goal, freq: o.freq, mode: o.mode, topics: o.topics, target: o.target });
    if (f.end !== undefined) {
      var end = /^\d{4}-\d{2}-\d{2}$/.test(String(f.end || '')) ? goalDayFromStr_(f.end) : null;
      if (end !== null && end < G.start) throw new Error('FORM: The end date is before the start.');
      updateRow_('Goals', goalRowById_(gid)._row, { end: end === null ? '' : txt_(goalDayStr_(end)) });
    }
    return r;
  });
}
/** Pause / Resume / Stop (from the next period). */
function goalAction(code, gid, action) {
  requireTeacher_(code);
  var st = { pause: 'paused', resume: 'active', stop: 'stopped' }[String(action)];
  if (!st) throw new Error('FORM: Unknown action.');
  return withLock_(function () { return goalNewVersion_(gid, { state: st }); });
}
/** Teacher list (Assignment tab): every goal with who / count / frequency / topics, its state now and the change waiting. */
function teacherGoals_() {
  var today = goalDayOf_(goalNowMs_());
  return goalRows_().map(goalParse_).map(function (G) {
    var now = goalVersionAt_(G, today), last = G.versions[G.versions.length - 1], T = null;
    try { T = resolveTarget_(last.target); } catch (e) { T = { title: String(last.target), members: [], kind: '' }; }
    var ended = (G.end !== null && today > G.end) || (now.state === 'stopped' && now.from <= today);
    var pend = last.from > today && (last.state !== now.state || last.goal !== now.goal || last.freq !== now.freq || last.mode !== now.mode || String(last.target) !== String(now.target) || JSON.stringify(last.topics) !== JSON.stringify(now.topics));
    return { goal_id: G.id, title: GOAL_LABEL, who: T.title, target: last.target, n_students: T.members.length, goal: last.goal, freq: last.freq,
             per: goalPer_(now.from <= today ? now : last), when: goalFreqName_(last.freq), mode: last.mode, topics: last.topics || [],
             topic_names: (last.topics || []).map(function (c) { return /\.\d+$/.test(c) ? subskillName_(c) : skillName_(c); }),
             start: goalDayStr_(G.start), end: G.end === null ? '' : goalDayStr_(G.end), start_label: goalDayLabel_(G.start), end_label: G.end === null ? '' : goalDayLabel_(G.end), state: today < G.start ? 'starts ' + goalDayLabel_(G.start) : now.state,
             pending: pend ? { state: last.state, from: goalDayLabel_(last.from), per: goalPer_(last) } : null, ended: ended,
             paused: now.state === 'paused' && now.from <= today, created: dateStr_(G.created) };
  });
}
/** Per student: "Daily goal 5/day · last 7 days 5/7 periods done · owed 2 · missed in total 0" + the last 14 periods. */
function goalLines_(members) {
  var out = [];
  try {
    if (!hasTab_('Goals')) return out;
    var names = {}; readTable_('Students').rows.forEach(function (r) { names[normCode_(r.student_code)] = String(r.name || r.student_code); });
    var today = goalDayOf_(goalNowMs_()), gs = goalRows_().map(goalParse_);
    members.forEach(function (c) {
      gs.forEach(function (G) {
        if (!goalHasStudent_(G, c)) return;
        var tl = goalTimeline_(G, c); if (!tl.periods.length && today >= G.start) return;
        var ps = tl.periods.filter(function (p) { return !p.paused; });
        var wk = ps.filter(function (p) { return p.start >= today - 6 && (!p.current || p.status === 'done'); });
        var v = goalVersionAt_(G, today);
        out.push({ code: c, name: names[c] || c, goal_id: G.id, per: goalPer_(v), state: today < G.start ? 'starts ' + goalDayLabel_(G.start) : v.state,
                   week: { done: wk.filter(function (p) { return p.status === 'done'; }).length, total: wk.length }, owed: tl.owed, missed: tl.missed,
                   strip: tl.periods.slice(-14).map(function (p) {
                     var s = p.set_id ? goalCtx_().set(p.set_id) : null;
                     return { day: goalDayLabel_(p.start), st: p.status, answered: p.answered, size: p.size, set_id: s && isFinished_(s) ? String(s.set_id) : '', current: p.current };
                   }) });
      });
    });
  } catch (e) { console.error('GOAL LINES ' + (e && e.stack || e)); }
  return out;
}

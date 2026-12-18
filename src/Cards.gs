/**
 * SAT Math Lib — #137 copied from Math Gym (MSB #191 / #215, Minh 18/12).
 *  1. Teacher home = one card per student: last active · questions this week · % right first try (7 days) · blocks gained this
 *     week (My skills "This week's gains") · open Asks · Daily goal owed · "needs help" (≥ 3 wrong first tries in a row in one
 *     skill, or ≥ 2 open Asks) → tap = the student page. Classes stay below.
 *  2. Hidden test students: Students.hidden "Yes" = off every teacher list (home cards, class lists, Assign pickers, What to
 *     go over, Asked); "home" = off the home cards only. "Show test students" on the home and in the Assign pickers. Nothing
 *     is deleted; the student can still sign in.
 *  4. Whole-answer cache for the heavy read-only calls (MSB #215 resultCached_): key = call + args + the version token of
 *     every tab + the cache epoch + the app version, so any write, hand edit, ?flush=1 or deploy makes a new key; never inside
 *     or after a write in the same call; Refresh always computes.
 */
var HELP_RUN_ = 3, HELP_ASKS_ = 2, CARD_DAYS_ = 7;

/* ---------------- 2. hidden test students ---------------- */
/** 'yes' (off every teacher list) · 'home' (off the home cards only) · '' */
function hiddenVal_(r) { var v = String(r && r.hidden || '').trim().toLowerCase(); return v === 'yes' || v === 'y' || v === 'true' ? 'yes' : v === 'home' ? 'home' : ''; }
var _hidMap = null;
function hiddenMap_() {
  if (_hidMap) return _hidMap;
  var m = {}; readTable_('Students').rows.forEach(function (r) { var v = hiddenVal_(r); if (v) m[normCode_(r.student_code)] = v; });
  return (_hidMap = m);
}
function isHiddenStu_(c) { return hiddenMap_()[normCode_(c)] === 'yes'; }

/* ---------------- 1. the home cards ---------------- */
/** Card numbers of every student (one pass over the snapshots). blocks = My skills "This week's gains" (computed only for a
 *  student who answered within 7 days — no answer, no gain). */
function teacherCards_(codes) {
  var now = Date.now(), t7 = now - CARD_DAYS_ * 86400000, t30 = now - 30 * 86400000, kinds = setKinds_();
  var by = {}; codes.forEach(function (c) { by[c] = { q: 0, r1: 0, asks: 0, runs: {}, help: [], seq: {} }; });
  readTable_('Responses').rows.forEach(function (r) {
    var o = by[normCode_(r.student_code)]; if (!o) return;
    if (r.asked && String(r.ask_status) === 'open') o.asks++;
    if (kinds[String(r.set_id)] === 'placement' || noCount_(r)) return;
    var ms = toMs_(r.submitted_at);
    if (ms >= t7) { o.q++; if (Number(r.try1_correct) === 1) o.r1++; }
    if (ms >= t30) { var k = clean_(r.skill); if (k) (o.seq[k] = o.seq[k] || []).push({ ms: ms, ord: Number(r.order) || 0, ok: Number(r.try1_correct) === 1 }); }
  });
  var owed = {}; try { goalLines_(codes).forEach(function (g) { owed[g.code] = (owed[g.code] || 0) + (g.owed || 0); }); } catch (e) {}
  var out = {};
  codes.forEach(function (c) {
    var o = by[c], help = [];
    Object.keys(o.seq).forEach(function (k) {                       // the latest answers of a skill: ≥ 3 wrong first tries in a row now
      var xs = o.seq[k].sort(function (a, b) { return a.ms - b.ms || a.ord - b.ord; }), run = 0;
      for (var i = xs.length - 1; i >= 0 && !xs[i].ok; i--) run++;
      if (run >= HELP_RUN_) help.push({ skill: k, name: skillName_(k), run: run });
    });
    var blocks = 0;
    if (o.q) { try { var ms = mySkillsOf_(c, false); blocks = (ms.skills || []).reduce(function (s, x) { return s + (Number(x.gw) || 0); }, 0); } catch (e) { blocks = 0; } }
    out[c] = { q7: o.q, pct7: o.q ? Math.round(100 * o.r1 / o.q) : null, blocks: blocks, asks: o.asks, owed: owed[c] || 0,
               help: help.length || o.asks >= HELP_ASKS_, help_why: help.length ? help.map(function (h) { return h.run + ' wrong in a row · ' + h.name; }).join(' · ') : o.asks >= HELP_ASKS_ ? o.asks + ' open questions asked' : '' };
  });
  return out;
}

/* ---------------- 4. whole-answer cache (MSB #215) ---------------- */
var RESULT_TTL_ = 900, RC_EXTRA_TABS_ = ['Teacher_Sessions', 'Modules', 'Book_Chapters', 'Book_Homework', 'Gridin_Keys', 'Gridin_Regrade', 'Skill_Summary'];
var _rcHit = 0, _rcKeyMs = 0;
function resultKey_(name, args) {
  if (_readMode !== 'cached' || !_pre || _forceFresh || _inLock || Object.keys(_wroteTabs || {}).length) return null;   // never inside / after a write
  var c = CacheService.getScriptCache(), ep = _pre[EPOCH_KEY_];
  if (!ep) { ep = c.get(EPOCH_KEY_); if (!ep) { ep = newToken_(); c.put(EPOCH_KEY_, ep, 21600); } _pre[EPOCH_KEY_] = ep; }
  var tabs = PRELOAD_TABS_.concat(RC_EXTRA_TABS_), have = {}, need = [];
  tabs.forEach(function (n) { var v = _pre[tabVerKey_(n)]; if (v) have[n] = v; else need.push(tabVerKey_(n)); });
  if (need.length) {
    var got = c.getAll(need) || {}, miss = {};
    need.forEach(function (k) { if (got[k]) have[k.slice(5)] = got[k]; else miss[k] = newToken_(); });
    if (Object.keys(miss).length) { c.putAll(miss, 21600); Object.keys(miss).forEach(function (k) { have[k.slice(5)] = miss[k]; }); }   // a tab nobody touched for 6 h: give it a token
  }
  var parts = [APP_VERSION, APP_BUILD, name, JSON.stringify(args || []), ep];
  tabs.forEach(function (n) { parts.push(n + '=' + have[n]); });
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, parts.join('|'), Utilities.Charset.UTF_8);
  return 'smlr_' + Utilities.base64EncodeWebSafe(d).replace(/=+$/, '');
}
/** The cached whole answer of a read-only call, else fn() (stored when nothing was written meanwhile). */
function resultCached_(name, args, fn) {
  var key = null; try { key = resultKey_(name, args); } catch (e) { key = null; }
  if (key) {
    try {
      var c = CacheService.getScriptCache(), n = Number(c.get(key + '_n'));
      if (n > 0) {
        var ks = []; for (var i = 0; i < n; i++) ks.push(key + '_' + i);
        var got = c.getAll(ks), parts = [];
        for (var j = 0; j < n && parts; j++) { if (got[ks[j]] == null) parts = null; else parts.push(got[ks[j]]); }
        if (parts) { var o = JSON.parse(parts.join('')); if (o && typeof o === 'object') { _rcHit++; o._rc = 1; return o; } }
      }
    } catch (e) {}
  }
  var out = fn();
  if (key && out && typeof out === 'object' && out.ok !== false && !Object.keys(_wroteTabs || {}).length) {
    try {
      var text = JSON.stringify(out), put = {}, k = 0;
      for (var p = 0; p < text.length; p += 45000) put[key + '_' + (k++)] = text.slice(p, p + 45000);   // < 100 KB a value even in UTF-8
      put[key + '_n'] = String(k);
      if (k <= 60) CacheService.getScriptCache().putAll(put, RESULT_TTL_);
    } catch (e) { console.warn('result cache put failed: ' + e); }
  }
  return out;
}

/* ---------------- the cached read-only calls (the browser names stay the same; the work is in …0_) ---------------- */
function rcTeacher_(name, code, fresh, args, inner) {
  if (fresh) { _forceFresh = true; requireTeacher_(code); return inner(); }   // Refresh: the Sheet itself, never the cache
  cachedReads_(); requireTeacher_(code);
  return resultCached_(name, args, inner);
}
function teacherHome(code, fresh) {
  if (fresh) _forceFresh = true;
  cachedReads_(); requireTeacher_(code);
  teacherSync_();                                                   // a hand edit in the Sheet: sync first (a write → not cached this time)
  return fresh ? teacherHome0_() : resultCached_('teacherHome', [], teacherHome0_);
}
function classView(code, target, scope, fresh) { return rcTeacher_('classView', code, fresh, [String(target || ''), String(scope || '')], function () { return classView0_(code, target, scope, fresh); }); }
function studentProfile(code, sc, fresh) { return rcTeacher_('studentProfile', code, fresh, [normCode_(sc)], function () { return studentProfile0_(code, sc, fresh); }); }
function teacherAssignments(code, fresh) { return rcTeacher_('teacherAssignments', code, fresh, [goalDayOf_(goalNowMs_())], function () { return teacherAssignments0_(code); }); }
function asksInbox(code, fresh) { return rcTeacher_('asksInbox', code, fresh, [], function () { return asksInbox0_(code); }); }
/** Student screens: the sign-in check runs every time (a locked code is never served from the cache); the day is in the key
 *  (a Daily goal period starts at midnight). */
function homeData(code, fresh) {
  if (fresh) _forceFresh = true;
  cachedReads_();
  var st = requireStudent_(code), c = normCode_(st.student_code);
  goalSyncIfNeeded_(c);                                             // #136 a Daily goal period ended: close it first (a write → not cached)
  return fresh ? homeData0_(code) : resultCached_('homeData', [c, goalDayOf_(goalNowMs_())], function () { return homeData0_(code); });
}
function mySkills(code, fresh) {
  if (fresh) _forceFresh = true;
  cachedReads_();
  var st = requireStudent_(code), c = normCode_(st.student_code);
  return fresh ? mySkills0_(code) : resultCached_('mySkills', [c, goalDayOf_(goalNowMs_())], function () { return mySkills0_(code); });
}

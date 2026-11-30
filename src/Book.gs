/**
 * #106 Book chapter homework (Minh 25/11): homework for each chapter of his book v2 (Ch 1–24; Ch 25 Desmos has no sets).
 *   Teacher: New assignment → "Book chapter" → chapter → set: Basic (Cơ bản) · Advanced (Nâng cao) · Full · By level → a
 *   number (5–50; presets capped at the length of the chapter's list) → a student or a whole class.
 *   - Basic / Advanced / Full = the SAME questions for everyone (easy to go over in class): the first N of #105's ordered list
 *     (book section order, easy → hard); frozen when published, like any assignment.
 *   - By level = built for each student when they start it: N unseen questions over the chapter's sub-skills (homework_map),
 *     each at the student's level for that skill (Levels) with a little stretch (every 3rd one a step up); a skill with no
 *     level yet → the level the chapter's Basic list uses for that sub-skill.
 *   Result + teacher report = a normal assignment (kind 'assignment', title "Ch 7 · Word Problems · Basic").
 *   Teacher class screen → "Book chapters": chapters × students, the latest chapter homework (first try %) + set letter.
 * Data: BookHomework.gs (codes only, built from #105's CSVs) → the Sheet tabs Book_Chapters / Book_Homework at every update;
 * the app reads the tabs. A new CSV = tools/build_book_homework.py, commit, push.
 */
var BOOK_SET_NAMES_ = { C: 'Basic', N: 'Advanced', F: 'Full', L: 'By level' };
var BOOK_DEFAULT_N_ = { C: 10, N: 10, F: 25, L: 10 };
var BOOK_MIN_N_ = 5, BOOK_MAX_N_ = 50;

/** Update step: rewrite Book_Chapters + Book_Homework from BookHomework.gs (the repo copy of #105's CSVs). */
function syncBookHomework_() {
  if (typeof BOOK_SETS_ === 'undefined' || typeof BOOK_CHAPTERS_ === 'undefined') return 'book homework: no data';
  var ch = BOOK_CHAPTERS_.map(function (c) {
    return { no: c.no, title: c.title, subskills_main: txt_(c.main.join(' ')), subskills_secondary: txt_(c.sec.join(' ')),
             n_basic: (BOOK_SETS_[c.no + '|C'] || []).length, n_advanced: (BOOK_SETS_[c.no + '|N'] || []).length, n_full: (BOOK_SETS_[c.no + '|F'] || []).length,
             version: typeof BOOK_VER_ !== 'undefined' ? BOOK_VER_ : '' };
  });
  var rows = [];
  Object.keys(BOOK_SETS_).sort(function (a, b) { var x = a.split('|'), y = b.split('|'); return Number(x[0]) - Number(y[0]) || ('CNF'.indexOf(x[1]) - 'CNF'.indexOf(y[1])); }).forEach(function (k) {
    var p = k.split('|');
    BOOK_SETS_[k].forEach(function (it, i) { rows.push({ chapter: Number(p[0]), set: p[1], order: i + 1, code: txt_(it[0]), sub_skill: txt_(it[1]), level: it[2] }); });
  });
  rewriteTable_('Book_Chapters', function () { return false; }, ch);
  rewriteTable_('Book_Homework', function () { return false; }, rows);
  _book = null;
  return 'book homework: ' + ch.length + ' chapters, ' + rows.length + ' items' + (typeof BOOK_VER_ !== 'undefined' ? ' (' + BOOK_VER_ + ')' : '');
}

/** The tabs → {chapters: [{no, title, main, sec}], sets: {'7|C': [{code, sub, level}]}}. */
var _book = null;
function bookData_() {
  if (_book) return _book;
  var chapters = [], sets = {};
  try {
    readTable_('Book_Chapters').rows.forEach(function (r) {
      var no = Number(r.no); if (!no) return;
      chapters.push({ no: no, title: clean_(r.title), main: clean_(r.subskills_main).split(/\s+/).filter(String), sec: clean_(r.subskills_secondary).split(/\s+/).filter(String) });
    });
    readTable_('Book_Homework').rows.forEach(function (r) {
      var k = Number(r.chapter) + '|' + clean_(r.set).toUpperCase(); if (!Number(r.chapter)) return;
      (sets[k] = sets[k] || []).push({ code: clean_(r.code).toUpperCase(), sub: clean_(r.sub_skill), level: clean_(r.level), order: Number(r.order) || 0 });
    });
  } catch (e) {}
  Object.keys(sets).forEach(function (k) { sets[k].sort(function (a, b) { return a.order - b.order; }); });
  chapters.sort(function (a, b) { return a.no - b.no; });
  return (_book = { chapters: chapters, sets: sets });
}
function bookChapter_(no) { return bookData_().chapters.filter(function (c) { return c.no === Number(no); })[0] || null; }
/** The live questions of a preset list, in book order: [{qid, code, sub, difficulty}] (codes not in the live library are skipped). */
function bookLive_(no, set) {
  var byCode = {}; livePool_().forEach(function (r) { var c = clean_(r.code).toUpperCase(); if (c) byCode[c] = r; });
  return (bookData_().sets[Number(no) + '|' + set] || []).map(function (it) { var r = byCode[it.code]; return r ? { qid: String(r.qid), code: it.code, sub: clean_(r.subskill), difficulty: String(r.difficulty).toUpperCase() } : null; }).filter(Boolean);
}
function bookTitle_(no, set) { var c = bookChapter_(no); return 'Ch ' + Number(no) + (c ? ' · ' + c.title : '') + ' · ' + (BOOK_SET_NAMES_[set] || set); }
/** The assignment's book spec ({chapter, set, n}) from its topics, or null. */
function bookSpec_(a) {
  if (String(a.kind) !== 'book') return null;
  var tp = []; try { tp = JSON.parse(String(a.topics || '[]')) || []; } catch (e) {}
  var t = (Array.isArray(tp) ? tp : []).filter(function (x) { return x && x.code === 'BOOK'; })[0];
  return t ? { chapter: Number(t.chapter), set: String(t.set || a.form || ''), n: Number(t.n) || 0 } : { chapter: 0, set: String(a.form || ''), n: 0 };
}

/** Teacher (assignment builder): the chapters with the live length of each preset list. */
function bookChapterList(code) {
  requireTeacher_(code); cachedReads_();
  var D = bookData_();
  return { ok: true, sets: BOOK_SET_NAMES_, default_n: BOOK_DEFAULT_N_, min: BOOK_MIN_N_, max: BOOK_MAX_N_,
           chapters: D.chapters.map(function (c) {
             var n = {}; ['C', 'N', 'F'].forEach(function (s) { n[s] = bookLive_(c.no, s).length; });
             return { no: c.no, title: c.title, n: n, subs: c.main.length + c.sec.length };
           }) };
}

/** publishAssignment, kind 'book': {chapter, set, n} → qids (presets: the first n; By level: none — built per student). */
function bookPublishSpec_(a) {
  var no = Number(a.chapter), set = String(a.set || '').toUpperCase(), c = bookChapter_(no);
  if (!c) throw new Error('FORM: Choose a chapter.');
  if (!BOOK_SET_NAMES_[set]) throw new Error('FORM: Choose Basic, Advanced, Full or By level.');
  var n = Math.max(BOOK_MIN_N_, Math.min(BOOK_MAX_N_, Math.round(Number(a.n) || BOOK_DEFAULT_N_[set])));
  var qids = [];
  if (set !== 'L') {
    var list = bookLive_(no, set); if (!list.length) throw new Error('FORM: This chapter has no ' + BOOK_SET_NAMES_[set] + ' list.');
    n = Math.min(n, list.length); qids = list.slice(0, n).map(function (x) { return x.qid; });
  } else if (!c.main.length && !c.sec.length) throw new Error('FORM: This chapter has no skills for By level.');
  return { chapter: no, set: set, n: n, qids: qids, title: bookTitle_(no, set), topics: [{ code: 'BOOK', chapter: no, set: set, n: n, diffs: '' }] };
}

/** By level, for one student when they start: n unseen questions over the chapter's sub-skills (main first, then secondary),
 *  each at the student's level for that skill, every 3rd one of a sub-skill a step up ("a little stretch"). Book order. */
function bookByLevel_(codeN, no, n, seed) {
  var c = bookChapter_(no); if (!c) return [];
  var subs = c.main.concat(c.sec), seen = modSeen_(codeN), pool = livePool_(), rnd = {};
  shuffle_(pool.slice(), seedOf_(String(seed || codeN + no))).forEach(function (r, i) { rnd[String(r.qid)] = i; });
  var basic = {}; (bookData_().sets[no + '|C'] || []).forEach(function (it) { var d = String(it.level).charAt(0); if (/[EMH]/.test(d)) (basic[it.sub] = basic[it.sub] || {})[d] = ((basic[it.sub] || {})[d] || 0) + 1; });
  var lvlOf = {}, tries = firstTries_(codeN), S = getSettings_();
  subs.forEach(function (sb) {
    var skill = sb.split('.').slice(0, 2).join('.'), row = levelRow_(codeN, skill);
    if (row && /^[EMH]$/.test(String(row.level))) { lvlOf[sb] = String(row.level); return; }
    var b = basic[sb]; lvlOf[sb] = b ? Object.keys(b).sort(function (x, y) { return b[y] - b[x] || DIFF_ORDER_[x] - DIFF_ORDER_[y]; })[0] : 'E';
  });
  var used = {}, twins = {}, out = [], per = {};
  var cand = function (sb) { return pool.filter(function (r) { var q = String(r.qid); return clean_(r.subskill) === sb && !seen[q] && !used[q] && !(r.twin_group && twins[String(r.twin_group)]) && profServes_(clean_(r.skill), r.difficulty); }); };
  var takeOne = function (sb) {
    var k = per[sb] || 0, L = lvlOf[sb], want = k % 3 === 2 ? up_(L) : L;
    var order = [want, L, up_(want), down_(L), 'M', 'E', 'H'].filter(function (d, i, a) { return a.indexOf(d) === i; });   // the level (or one up), then the nearest
    var cs = cand(sb);
    for (var i = 0; i < order.length; i++) {
      var hit = cs.filter(function (r) { return String(r.difficulty).toUpperCase() === order[i]; }).sort(function (a, b) { return rnd[String(a.qid)] - rnd[String(b.qid)]; })[0];
      if (hit) { used[String(hit.qid)] = 1; if (hit.twin_group) twins[String(hit.twin_group)] = 1; per[sb] = k + 1; out.push({ r: hit, sub: subs.indexOf(sb) }); return true; }
    }
    return false;
  };
  var live = subs.slice(0, c.main.length || subs.length);           // the main sub-skills first; the secondary ones only to fill
  for (var pass = 0; pass < 2 && out.length < n; pass++) {
    var list = pass ? subs : live, dead = {};
    while (out.length < n && Object.keys(dead).length < list.length) {
      list.forEach(function (sb) { if (out.length >= n || dead[sb]) return; if (!takeOne(sb)) dead[sb] = 1; });
    }
  }
  out.sort(function (a, b) { return a.sub - b.sub || DIFF_ORDER_[String(a.r.difficulty).toUpperCase()] - DIFF_ORDER_[String(b.r.difficulty).toUpperCase()] || (Number(a.r.level) || 0) - (Number(b.r.level) || 0); });
  return out.map(function (x) { return String(x.r.qid); });
}

/** Teacher: class (or student) screen → "Book chapters": rows = chapters, columns = students, cell = the latest chapter
 *  homework (first try %) + the set letter (shown as B Basic · A Advanced · F Full · L By level, #115; stored C / N / F / L); click → that result. */
function bookChapterView(code, target) {
  requireTeacher_(code); cachedReads_();
  var T = resolveTarget_(target), mem = T.members, names = {};
  readTable_('Students').rows.forEach(function (r) { names[normCode_(r.student_code)] = String(r.name || r.student_code); });
  var spec = {}; readTable_('Assignments').rows.forEach(function (a) { var b = bookSpec_(a); if (b && String(a.status) !== 'deleted') spec[String(a.assignment_id)] = b; });
  var cells = {};
  readTable_('Sets').rows.forEach(function (s) {
    var b = spec[String(s.assignment_id)], c = normCode_(s.student_code);
    if (!b || !isFinished_(s) || mem.indexOf(c) < 0 || isHidden_(s)) return;
    var k = b.chapter + '|' + c, ms = toMs_(s.submitted_at), n = Number(s.n) || 0;
    if (cells[k] && cells[k].ms >= ms) return;
    cells[k] = { ms: ms, pct: n ? Math.round(100 * (Number(s.first_try) || 0) / n) : 0, right: Number(s.first_try) || 0, n: n, set: b.set, set_id: String(s.set_id), date: dateStr_(s.submitted_at) };
  });
  Object.keys(cells).forEach(function (k) { delete cells[k].ms; });
  return { ok: true, target: { kind: T.kind, id: T.id, title: T.title }, sets: BOOK_SET_NAMES_,
           chapters: bookData_().chapters.filter(function (c) { return c.main.length || c.sec.length; }).map(function (c) { return { no: c.no, title: c.title }; }),
           students: mem.map(function (c) { return { code: c, name: names[c] || c }; }), cells: cells };
}

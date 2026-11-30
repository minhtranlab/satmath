// #106 Book chapter homework: the lists load into Book_Chapters / Book_Homework at every update (from BookHomework.gs = the
// repo copy of #105's CSVs) and reload when they change; New assignment → Book chapter → chapter → Basic / Advanced / Full
// (the SAME questions for everyone, book order, first N, capped at the list) or By level (built per student at start: unseen
// questions of the chapter's sub-skills at the student's level, a little stretch; no level → the Basic list's level); whole
// class in one click; result + report like any assignment; teacher "Book chapters" (chapters × students: first try % + set).
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
const FX_CH = [{ no: 1, title: 'Linear Functions (fx)', main: ['H.B.1', 'H.B.2', 'H.B.3'], sec: ['H.B.5'] },
               { no: 2, title: 'Percent (fx)', main: ['Q.B.1', 'Q.B.2'], sec: [] }, { no: 25, title: 'Desmos Toolkit (fx)', main: [], sec: [] }];
const FX_SETS = { '1|C': [['E9101', 'H.B.1', 'E1'], ['M9102', 'H.B.2', 'M1'], ['M9103', 'H.B.3', 'M3']], '1|N': [['H9104', 'H.B.4', 'H1'], ['H9105', 'H.B.3', 'H2']],
                  '1|F': [['E9101', 'H.B.1', 'E1'], ['M9102', 'H.B.2', 'M1'], ['ZZ999', 'H.B.2', 'M2'], ['M9103', 'H.B.3', 'M3'], ['H9104', 'H.B.4', 'H1'], ['H9105', 'H.B.3', 'H2'], ['H9106', 'H.B.5', 'H3']],
                  '2|C': [['E9107', 'Q.B.1', 'E1'], ['M9108', 'Q.B.2', 'M1']] };
function useFixtureBook(X) { X.BOOK_CHAPTERS_ = FX_CH; X.BOOK_SETS_ = FX_SETS; X.BOOK_VER_ = 'fx'; X._book = null; return X.syncBookHomework_(); }

console.log('[server]');
const { makeGas } = require('./server');
{
  const G = makeGas(), X = G.ctx, codeOf = q => X.questionRows_().find(r => r.qid === q).code;
  const thr = f => { try { f(); return ''; } catch (e) { return String(e.message); } };
  G.fresh();
  check(G.table('Book_Chapters').length === 25 && G.table('Book_Homework').length > 2000, 'the update loads the real lists: Book_Chapters ' + G.table('Book_Chapters').length + ' rows, Book_Homework ' + G.table('Book_Homework').length + ' rows (codes only)');
  check(!G.table('Book_Homework').some(r => 'qid' in r || 'note' in r), 'no qid / note column (codes, sub-skill, level only)');
  const msg = useFixtureBook(X); G.fresh();
  check(/3 chapters, 14 items/.test(msg) && G.table('Book_Homework').length === 14 && G.table('Book_Chapters').length === 3, 'a changed list → the tabs are rewritten (' + msg + ')');
  const hb = G.table('Book_Homework').filter(r => +r.chapter === 1 && r.set === 'F').map(r => r.code);
  check(hb.join() === 'E9101,M9102,ZZ999,M9103,H9104,H9105,H9106', 'book order kept (' + hb.join(' ') + ')');
  check(/LOGIN/.test(thr(() => G.call('bookChapterList', ['FX-T01']))), 'a student cannot read the chapter list');
  G.fresh(); const L = G.call('bookChapterList', [T]);
  const c1 = L.chapters.find(c => c.no === 1), c25 = L.chapters.find(c => c.no === 25);
  check(c1.n.C === 3 && c1.n.N === 2 && c1.n.F === 6 && c25.n.C === 0 && L.default_n.F === 25 && L.min === 5 && L.max === 50, 'chapter list: live lengths (an unknown code is skipped: Full 6/7), Ch 25 has none; sizes 10/10/25/10, 5–50');
  // whole class, one click
  G.fresh(); const cls = G.call('saveClass', [T, { name: 'Book class (test)', student_codes: ['FX-T01', 'FX-T03'] }]);
  G.fresh(); const pub = G.call('publishAssignment', [T, { kind: 'book', target: cls.class_id, chapter: 1, set: 'F', n: 5, due: '2099-01-01' }]);
  G.fresh(); const a = G.table('Assignments').find(r => r.assignment_id === pub.assignment_id);
  check(pub.ok && pub.n === 5 && a.kind === 'book' && a.form === 'F' && a.title === 'Ch 1 · Linear Functions (fx) · Full', 'publish to a class: "' + a.title + '", 5 questions');
  check(a.qids.split(',').map(codeOf).join() === 'E9101,M9102,M9103,H9104,H9105', 'Full = the first 5 of the list in book order (easy → hard)');
  G.fresh(); const p2 = G.call('publishAssignment', [T, { kind: 'book', target: 'st:FX-T01', chapter: 1, set: 'N', n: 10 }]);
  check(p2.n === 2, 'a preset is capped at the length of its list (Advanced: 10 → 2)');
  check(/no Basic|no Advanced|no Full/.test(thr(() => G.call('publishAssignment', [T, { kind: 'book', target: 'st:FX-T01', chapter: 25, set: 'C', n: 10 }]))), 'Ch 25 (no list) → refused');
  G.fresh(); const h1 = G.call('homeData', ['FX-T01']), card = h1.assignments.find(x => x.assignment_id === pub.assignment_id);
  check(card && card.n === 5 && card.title === 'Ch 1 · Linear Functions (fx) · Full' && !card.skills.length, 'student home card: the title (chapter + set), 5 questions');
  G.fresh(); const s1 = G.call('startAssignment', ['FX-T01', pub.assignment_id]), s3 = G.call('startAssignment', ['FX-T03', pub.assignment_id]);
  G.fresh(); const q1 = G.table('Sets').find(r => r.set_id === s1.set_id).qids, q3 = G.table('Sets').find(r => r.set_id === s3.set_id).qids;
  check(q1 === q3 && q1 === a.qids, 'the same questions for everyone (easy to go over in class)');
  check(/book chapter homework keeps its list/.test(thr(() => G.call('editAssignment', [T, p2.assignment_id, { qids: [a.qids.split(',')[0]] }]))), 'its list cannot be edited (cancel + assign another set)');
  // By level
  const fresh = X.bookByLevel_('FX-T03', 1, 3, 'seed');
  check(fresh.map(codeOf).join() === 'H9106', 'By level: unseen only — FX-T03 has the 5 of the Full set (published to the class) → only the secondary sub-skill is left (' + fresh.map(codeOf).join(' ') + ')');
  const T3 = X.bookByLevel_('FX-T01', 1, 3, 's');
  check(T3.length === 0 || !T3.some(q => a.qids.split(',').includes(q)), 'By level: unseen only (the 5 of the Full set in their open set are left out → ' + (T3.map(codeOf).join(' ') || 'none') + ')');
  // level: no Levels row → the Basic list's level for H.B.3 (M) → M9103; a Levels row H.B = H → H9105
  G.fresh(); const s0 = G.call('createStudent', [T, 'Level Kid (test)', []]);
  G.fresh(); let pick = X.bookByLevel_(X.normCode_(s0.student_code), 1, 3, 'x').map(codeOf);
  check(pick.includes('M9103') && !pick.includes('H9105'), 'no level yet → the level the Basic list uses for the sub-skill (H.B.3: Medium → M9103): ' + pick.join(' '));
  X.appendObjects_('Levels', [{ student_code: X.normCode_(s0.student_code), skill: 'H.B', level: 'H', recent_pct: '', good_streak: 0, n_items: 0, last_set_id: '', updated_at: X.nowIso_(), history: '' }]); G.fresh();
  pick = X.bookByLevel_(X.normCode_(s0.student_code), 1, 3, 'x').map(codeOf);
  check(pick.includes('H9105') && !pick.includes('M9103'), 'Levels H.B = Hard → H.B.3 at Hard (H9105): ' + pick.join(' '));
  const pick5 = X.bookByLevel_(X.normCode_(s0.student_code), 1, 5, 'x');
  const subs5 = pick5.map(q => X.clean_(X.questionRows_().find(r => r.qid === q).subskill));
  check(pick5.length === 5 && subs5.includes('H.B.5') && subs5.indexOf('H.B.5') === 4, 'not enough in the main sub-skills → the secondary one fills, last (book order): ' + subs5.join(' '));
  G.fresh(); const pL = G.call('publishAssignment', [T, { kind: 'book', target: 'st:' + X.normCode_(s0.student_code), chapter: 1, set: 'L', n: 5 }]);
  G.fresh(); const aL = G.table('Assignments').find(r => r.assignment_id === pL.assignment_id);
  check(aL.qids === '' && aL.form === 'L' && /By level/.test(aL.title), 'By level publishes no list ("' + aL.title + '")');
  G.fresh(); const sL = G.call('startAssignment', [s0.student_code, pL.assignment_id]); G.fresh();
  const qL = G.table('Sets').find(r => r.set_id === sL.set_id).qids.split(',');
  check(qL.length === 5, 'By level: built when the student starts (' + qL.length + ' questions)');
  // result + report + Book chapters
  const Q = {}; G.table('Questions').forEach(r => { Q[r.qid] = r; });
  const keyOf = id => String(Q[id].key).replace(/^'/, '');
  G.fresh(); const t = G.call('getSet', ['FX-T01', s1.set_id, {}]);
  check(!/"key"|"keys"|"accepted"|rationale/.test(JSON.stringify(t)), 'no key in the student\'s set payload');
  const ans = {}, ev = [{ part: 'P', t_ms: 0, qid: null, type: 'part_start', value: 'P' }];
  t.questions.forEach((q, i) => { ans[q.qid] = i < 3 ? keyOf(q.qid) : (q.type === 'spr' ? '999' : ['A', 'B', 'C', 'D'].find(l => l !== keyOf(q.qid))); ev.push({ part: 'P', t_ms: i * 40000 + 1000, qid: q.qid, type: 'q_enter', value: i + 1 }, { part: 'P', t_ms: i * 40000 + 30000, qid: q.qid, type: 'select', value: ans[q.qid] }, { part: 'P', t_ms: i * 40000 + 39000, qid: q.qid, type: 'q_leave', value: null }); });
  G.fresh(); G.call('submit', ['FX-T01', s1.set_id, { state: { v: 1, current_part: 'P', phase: 'review', part_starts: { P: Date.now() - 600000 }, ended: {}, parts: { P: { cur: 0, ans, elim: {}, mark: {}, ask: {}, hl: {} } } }, events: ev, ev_from: 0, copy: t.copy }]);
  G.fresh(); const res = G.call('getResult', ['FX-T01', s1.set_id]);
  check(res.title === 'Ch 1 · Linear Functions (fx) · Full' && res.first_try.right === 3 && res.first_try.n === 5, 'result: like any assignment (title, First Try 3/5)');
  G.fresh(); const tr = G.call('teacherResult', [T, s1.set_id]);
  check(tr.teacher && tr.first_try.right === 3, 'teacher report: the normal one');
  G.fresh(); const bv = G.call('bookChapterView', [T, cls.class_id]);
  check(bv.chapters.length === 2 && bv.students.length === 2 && bv.cells['1|FX-T01'] && bv.cells['1|FX-T01'].pct === 60 && bv.cells['1|FX-T01'].set === 'F' && !bv.cells['1|FX-T03'],
        'Book chapters: chapters × students, cell = 60% F (latest, first try); Ch 25 left out; not done = empty');
  G.fresh(); const info = G.call('teacherAssignments', [T]).current.find(x => x.assignment_id === pub.assignment_id);
  check(info.kind === 'book' && info.n === 5, 'Assignment tab: kind book, 5 questions');
}

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    console.log('[browser]');
    useFixtureBook(G().ctx);
    G().fresh(); const cls = G().call('saveClass', [T, { name: 'Book class (test)', student_codes: ['FX-T01', 'FX-T03'] }]);
    const t = (await E.newPage('desktop1280')).page;
    await H.login(t, E.url, T); await t.waitForSelector('[data-class="' + cls.class_id + '"]');
    await t.$eval('[data-class="' + cls.class_id + '"]', e => e.click()); await t.waitForSelector('#t-new-asg');
    await t.click('#t-new-asg'); await t.waitForSelector('#b-kind-book');
    await t.click('#b-kind-book'); await t.waitForSelector('#b-ch');
    check(await t.$eval('#b-ch', e => [...e.options].map(o => o.textContent).join('|')) === 'Ch 1 · Linear Functions (fx)|Ch 2 · Percent (fx)|Ch 25 · Desmos Toolkit (fx) (no homework)' && await t.$eval('#b-ch option[value="25"]', o => o.disabled), 'builder: chapter list (Ch 25 greyed: no homework)');
    check(await t.$eval('#b-title', e => e.value) === 'Ch 1 · Linear Functions (fx) · Basic' && await t.$eval('#b-bkn', e => e.value) === '3' && /of 3/.test(await t.$eval('#b-bkcap', e => e.textContent)), 'Basic: title "Ch 1 · … · Basic", 10 → capped at the list (3 of 3)');
    await t.selectOption('#b-set', 'F');
    check(await t.$eval('#b-bkn', e => e.value) === '6' && await t.$eval('#b-title', e => e.value) === 'Ch 1 · Linear Functions (fx) · Full', 'Full: 25 → 6 (the list), title follows');
    await t.fill('#b-bkn', '5'); await shot(t, 'book106_builder');
    await t.click('#b-bkpub'); await t.waitForFunction(() => /Ch 1 · Linear Functions \(fx\) · Full/.test(document.body.innerText) && /published/.test(document.body.innerText), null, { timeout: 15000 });
    check(/Book chapter · Full · 5 questions/.test(await t.$eval('#t-body', e => e.innerText)), 'class Assignments: "Book chapter · Full · 5 questions" for the whole class');
    await shot(t, 'book106_class_assignments');
    // student
    const s = (await E.newPage('ipad')).page;
    await H.login(s, E.url, 'FX-T01'); await s.waitForFunction(() => /Ch 1 · Linear Functions/.test(document.body.innerText), null, { timeout: 15000 });
    await shot(s, 'book106_student_home');
    G().fresh(); const a = G().table('Assignments').slice(-1)[0];
    G().fresh(); const st = G().call('startAssignment', ['FX-T01', a.assignment_id]);
    G().fresh(); const tq = G().call('getSet', ['FX-T01', st.set_id, {}]);
    const Q = {}; G().table('Questions').forEach(r => { Q[r.qid] = r; }); const keyOf = id => String(Q[id].key).replace(/^'/, '');
    const ans = {}, ev = [{ part: 'P', t_ms: 0, qid: null, type: 'part_start', value: 'P' }];
    tq.questions.forEach((q, i) => { ans[q.qid] = i % 2 ? keyOf(q.qid) : (q.type === 'spr' ? '999' : ['A', 'B', 'C', 'D'].find(l => l !== keyOf(q.qid))); ev.push({ part: 'P', t_ms: i * 40000 + 1000, qid: q.qid, type: 'q_enter', value: i + 1 }, { part: 'P', t_ms: i * 40000 + 30000, qid: q.qid, type: 'select', value: ans[q.qid] }, { part: 'P', t_ms: i * 40000 + 39000, qid: q.qid, type: 'q_leave', value: null }); });
    G().fresh(); G().call('submit', ['FX-T01', st.set_id, { state: { v: 1, current_part: 'P', phase: 'review', part_starts: { P: Date.now() - 600000 }, ended: {}, parts: { P: { cur: 0, ans, elim: {}, mark: {}, ask: {}, hl: {} } } }, events: ev, ev_from: 0, copy: tq.copy }]);
    // teacher Book chapters
    await t.click('#t-refresh').catch(() => {}); await sleep(600);
    await t.click('[data-tab="book"]'); await t.waitForSelector('#t-bk');
    const cell = await t.$eval('#t-bk [data-bkres]', e => e.textContent);
    check(/40% F/.test(cell) && /B Basic · A Advanced · F Full · L By level/.test(await t.$eval('.t-bk-key', e => e.textContent)), 'class → Book chapters: the cell says "' + cell + '" (first try %, set F); letters B / A / F / L (#115)');
    await shot(t, 'book106_book_chapters');
    await t.click('#t-bk [data-bkres]'); await t.waitForSelector('#scr-result.on');
    check(/Ch 1 · Linear Functions \(fx\) · Full/.test(await t.$eval('#scr-result', e => e.innerText)), 'click → that result (the normal report)');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

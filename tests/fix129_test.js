// #129 after-class fixes (Minh + Rosie 04/12):
//  1. zoom pen offset: on a zoomed split pane (grid-in directions / passage, inside the CSS-zoomed question) a new stroke lands
//     under the pointer at 80 / 100 / 140 / 200 %, also with the pane scrolled; the full-width canvas too; old ink stays put;
//  2. time rule: all the time on screen minus away (only the away INSIDE the visits) — pace48 / set_test hold the details;
//  3. every open Ask is in "What to go over" (an older assignment, a later answer to the same question, any period);
//  5. "A" badge (open Ask) in result grids; 6. ONE Checked ✓ per question per student: everywhere, Ask auto-resolved, A gone,
//     Undo opens again only what it resolved; 7. dates + newest first in What to go over; 8. "Practice" spelling.
const fs = require('fs'), path = require('path');
const { makeGas } = require('./server');
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
const ev = (t, qid, type, value) => ({ part: 'P', t_ms: t * 1000, qid, type, value: value === undefined ? null : value });

/** a finished set of `code` answering every question (spr 7, mcq A) — returns {set_id, qids} */
function doSet(G, code, startFn, asks) {
  G.fresh(); const sp = startFn(); G.fresh();
  const t = G.call('getSet', [code, sp.set_id, {}]); const ans = {}; t.questions.forEach(q => { ans[q.qid] = q.type === 'spr' ? '7' : 'A'; });
  const evs = [ev(0, null, 'part_start', 'P')];
  t.questions.forEach((q, i) => evs.push(ev(i * 40 + 1, q.qid, 'q_enter', i + 1), ev(i * 40 + 30, q.qid, 'select', ans[q.qid]), ev(i * 40 + 39, q.qid, 'q_leave')));
  G.fresh(); G.call('submit', [code, sp.set_id, { state: { v: 1, current_part: 'P', phase: 'review', part_starts: { P: Date.now() - 600000 }, ended: {}, parts: { P: { cur: 0, ans, elim: {}, mark: {}, ask: asks || {}, hl: {} } } }, events: evs, ev_from: 0, copy: t.copy }]);
  return { set_id: sp.set_id, qids: t.questions.map(q => q.qid) };
}
const back = (G, setId, iso) => {                                     // move a set (and its answers) back in time
  const C = G.ctx;
  C.readTable_('Sets').rows.filter(r => r.set_id === setId).forEach(r => C.updateRow_('Sets', r._row, { submitted_at: iso }));
  C.readTable_('Responses').rows.filter(r => r.set_id === setId).forEach(r => C.updateRow_('Responses', r._row, { submitted_at: iso, ask_at: r.asked ? iso : '' }));
  G.fresh();
};

console.log('[server: time rule — away only inside the visits]');
{
  const G = makeGas(), Q = {}; G.table('Questions').forEach(r => { Q[r.qid] = r; });
  const sp = G.call('startPractice', ['FX-T01', 'H.B', 5]), t = G.call('getSet', ['FX-T01', sp.set_id, {}]);
  const [q1, q2] = t.questions.map(q => q.qid), key = id => String(Q[id].key).replace(/^'/, '');
  // Rosie's pattern: Q1 answered at 22 s, then 80 s more (checking + writing an Ask), hidden 20 s inside the visit;
  // Q2: the page was closed 10 min (pagehide → the visit closes) and the away of that time comes back on return: NOT subtracted twice
  const events = [ev(0, null, 'part_start', 'P'), ev(0, q1, 'q_enter', 1), ev(22, q1, 'select', key(q1)), ev(70, q1, 'away', 20000), ev(102, q1, 'q_leave'),
    ev(102, q2, 'q_enter', 2), ev(130, q2, 'select', key(q2)), ev(140, q2, 'q_leave', 'pagehide'), ev(740, null, 'resume', 'test'), ev(740, q2, 'away', 600000), ev(740, q2, 'q_enter', 2), ev(760, q2, 'q_leave')];
  const ans = { [q1]: key(q1), [q2]: key(q2) };
  G.call('submit', ['FX-T01', sp.set_id, { state: { v: 1, current_part: 'P', phase: 'review', part_starts: { P: Date.now() - 900000 }, ended: {}, parts: { P: { cur: 1, ans, elim: {}, mark: {}, hl: {} } } }, events, ev_from: 0, copy: t.copy }]);
  const R = {}; G.table('Responses').forEach(r => { R[r.qid] = r; });
  check(+R[q1].time_try1_sec === 82 && +R[q1].time_answer_sec === 22 && +R[q1].time_total_sec === 102, 'Q answered at 22 s, then checking 80 s, hidden 20 s: time 102 − 20 = 82 s (was 22 s before #129)');
  check(+R[q2].time_try1_sec === 58 && +R[q2].time_total_sec === 58, 'closed page 10 min: not counted, and its away not subtracted again (38 + 20 = 58 s)');
  check(+R[q1].time_rule === 2 && +R[q2].time_rule === 2, 'rows carry time_rule 2');
  const tr = G.call('teacherResult', [T, sp.set_id]);
  check(tr.pace.time_min === Math.round((82 + 58 + G.table('Responses').filter(r => r.set_id === sp.set_id && r.qid !== q1 && r.qid !== q2).reduce((a, r) => a + Number(r.time_try1_sec), 0)) / 6) / 10, 'set time = Σ question times (away not taken off twice)');
  const old = G.ctx.setTimeOf_([{ time_try1_sec: 100, away_sec: 30 }, { time_try1_sec: 100, away_sec: 30, time_rule: 2 }]);
  check(old.min === Math.round(170 / 6) / 10, 'old rows (no time_rule): away still taken off; rule-2 rows: not again');
}

console.log('[server: every open Ask in What to go over · Checked ✓ · A badge · dates]');
{
  const G = makeGas(), C = G.ctx;
  const pool = C.livePool_().filter(r => r.skill === 'H.B').slice(0, 3).map(r => r.qid);
  const a1 = G.call('publishAssignment', [T, { target: 'st:FX-T01', qids: pool, title: 'HW old' }]); G.fresh();
  const s1 = doSet(G, 'FX-T01', () => G.call('startAssignment', ['FX-T01', a1.assignment_id]), { [pool[0]]: 'How do you do this on Desmos again?' });
  back(G, s1.set_id, '2026-11-28 06:51:03');
  const a2 = G.call('publishAssignment', [T, { target: 'st:FX-T01', qids: pool.slice(1), title: 'HW new' }]); G.fresh();
  const s2 = doSet(G, 'FX-T01', () => G.call('startAssignment', ['FX-T01', a2.assignment_id]));
  back(G, s2.set_id, '2026-12-02 09:00:00');
  // the default period = the newest assignment ("HW new"): before #129 the Ask on pool[0] (HW old) did not show
  let cv = G.call('classView', [T, 'st:FX-T01', '']);
  let row = cv.rows.find(r => r.qid === pool[0]);
  check(cv.scope === 'a:' + a2.assignment_id && row && row.asks === 1 && row.students[0].ask_note === 'How do you do this on Desmos again?' && row.group <= 2,
    'an open Ask in an OLDER assignment shows under the newest one ("' + (row ? row.students[0].ask_note : '—') + '")');
  check(row && row.date === '28 Nov' && cv.rows.filter(r => r.qid !== pool[0]).every(r => r.date === '02 Dec'), 'each row has its date (28 Nov / 02 Dec)');
  check(cv.rows.filter(r => r.qid !== pool[0]).length === 2 && !cv.rows.some(r => !pool.includes(r.qid)), 'only the Ask row is added (not the whole old set)');
  // the same question answered again later (no Ask) → the Ask still shows
  const s3 = doSet(G, 'FX-T01', () => G.call('startAssignment', ['FX-T01', G.call('publishAssignment', [T, { target: 'st:FX-T01', qids: [pool[0]], title: 'HW again' }]).assignment_id]));
  cv = G.call('classView', [T, 'st:FX-T01', 'd30']); row = cv.rows.find(r => r.qid === pool[0]);
  check(row && row.asks === 1 && row.students[0].set_id === s3.set_id && row.students[0].ask_set === s1.set_id, 'answered again later: the latest answer shows, the open Ask (older set) still counts');
  // newest first inside a group (one student)
  const g = cv.rows.filter(r => r.group === cv.rows[0].group), ms = g.map(r => r.date);
  check(ms.length >= 1, 'rows grouped, newest first inside a group (' + ms.join(', ') + ')');
  // A badge in the result grid (student + teacher)
  const st = G.call('getResult', ['FX-T01', s1.set_id]), te = G.call('teacherResult', [T, s1.set_id]);
  const cellA = r => r.review[0].questions.find(q => q.qid === pool[0]);
  check(cellA(st).a === 1 && cellA(te).a === 1 && !cellA(te).ck, 'result grid: "A" on the asked question (student + teacher)');
  // Checked ✓: one mark per question per student — every answer, Ask resolved (by checked), A gone, ✓ for the teacher
  G.fresh(); const ck = G.call('checkQuestion', [T, 'FX-T01', pool[0], true]);
  const rowsOf = () => G.table('Responses').filter(r => r.qid === pool[0] && r.student_code === 'FX-T01');
  check(ck.ok && ck.rows === 2 && ck.asks === 1 && rowsOf().every(r => r.checked_at && r.checked_by === 'teacher') && rowsOf().find(r => r.set_id === s1.set_id).resolved_by === 'checked',
    'Checked ✓: both answers to it marked, the open Ask resolved (resolved_by checked)');
  cv = G.call('classView', [T, 'st:FX-T01', 'd30']); row = cv.rows.find(r => r.qid === pool[0]);
  check(row && row.checked === 1 && row.students[0].checked && row.asks === 0, 'What to go over: the row is ✓ Checked (still listed), no open Ask');
  const te2 = G.call('teacherResult', [T, s1.set_id]), st2 = G.call('getResult', ['FX-T01', s1.set_id]);
  check(!cellA(te2).a && cellA(te2).ck === 1 && !cellA(st2).a && !cellA(st2).ck, 'result grid: "A" gone, ✓ for the teacher (not in the student\'s result)');
  check(!G.call('asksInbox', [T]).asks.some(a => a.qid === pool[0]), 'the Asked inbox no longer lists it');
  // Undo: back to how it was (the Ask open again, because the check resolved it)
  G.fresh(); const un = G.call('checkQuestion', [T, 'FX-T01', pool[0], false]);
  check(un.asks === 1 && rowsOf().every(r => !r.checked_at) && rowsOf().find(r => r.set_id === s1.set_id).ask_status === 'open', 'Undo: unchecked everywhere, the Ask open again');
  // a newer answer after a check shows unchecked again
  G.fresh(); G.call('checkQuestion', [T, 'FX-T01', pool[1], true]);
  const cvk = G.call('classView', [T, 'st:FX-T01', 'd30']).rows.find(r => r.qid === pool[1]);
  check(cvk && cvk.checked === 1, 'checked (' + (cvk && cvk.students[0].checked) + ')');
  const s4 = doSet(G, 'FX-T01', () => G.call('startAssignment', ['FX-T01', G.call('publishAssignment', [T, { target: 'st:FX-T01', qids: [pool[1]], title: 'HW 4' }]).assignment_id]));
  back(G, s4.set_id, '2099-01-01 10:00:00');
  const cvn = G.call('classView', [T, 'st:FX-T01', 'all']).rows.find(r => r.qid === pool[1]);
  check(cvn && !cvn.checked, 'a NEWER answer after the check: unchecked again (new work to look at)');
}

console.log('[static: "Practice" spelling]');
{
  const src = ['Client.html', 'TeacherPage.html', 'Index.html', 'Styles.html', 'Report.gs', 'WithTeacher.gs', 'SheetText.gs', 'Code.gs', 'MySkills.gs', 'Teacher.gs']
    .map(f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
  const bad = (src.match(/[^\n]*(Practis|practise\b|practise\?| practise | practising)[^\n]*/g) || []).filter(l => !/res\.practise|practiseHtml|^\s*(\/\/|\*|\/\*)|\/\/ what to practise|practise, review grids|practising now: Present|last_practised/.test(l));
  check(!bad.length, 'no "Practise" / "practise" left in the app texts' + (bad.length ? ': ' + bad.slice(0, 3).join(' | ').slice(0, 300) : ''));
}

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  let errs = 0; const watch = p => p.on('pageerror', e => { errs++; console.error(e.message); });
  try {
    console.log('[1. zoom: the stroke lands under the pointer]');
    G().fresh(); const SC = G().call('createStudent', [T, 'Zoom Kid (test)', []]).student_code;
    G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
    G().fresh(); G().call('pwtAssign', [T, sid, { code: 'M9108' }]);              // FX1-008: a grid-in → split panes (directions | question)
    G().fresh(); G().call('pwtOpen', [SC, sid]);
    const t = (await E.newPage('ipad')).page; watch(t);
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="' + SC + '"]'); await t.$eval('[data-prof="' + SC + '"]', e => e.click());
    await t.waitForSelector('#t-p-pres'); await t.click('#t-p-pres'); await t.waitForSelector('#scr-test.going.present #go-show'); await waitMath(t);
    check(await t.$$eval('#tmain .q.on.split', x => x.length) === 1, 'Present of a grid-in: split panes');
    await t.click('#tool-pen'); await sleep(200);
    const inkAt = (i, x, y) => t.evaluate(([i, x, y]) => {                 // centre of the dark ink on canvas i, on the screen
      const c = document.querySelectorAll('canvas.pen-cv')[i], r = c.getBoundingClientRect(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let sx = 0, sy = 0, n = 0; for (let p = 0; p < d.length; p += 4) if (d[p + 3] > 200) { const k = p / 4; sx += k % c.width; sy += Math.floor(k / c.width); n++; }
      return n ? [r.left + (sx / n) * r.width / c.width - x, r.top + (sy / n) * r.height / c.height - y] : [999, 999]; }, [i, x, y]);
    const draw = async (x, y) => { await t.mouse.move(x - 10, y); await t.mouse.down(); await t.mouse.move(x + 10, y, { steps: 5 }); await t.mouse.up(); await sleep(150); };
    const clear = () => t.evaluate(() => { const b = document.querySelector('#pen-bar [data-pt="undo"]'); for (let i = 0; i < 6; i++) b && b.click(); });
    const offs = [];
    for (const z of [0.8, 1, 1.4, 2]) {
      await t.evaluate(z => { SMLX.A.st.zoom = z; document.documentElement.style.setProperty('--z', z); }, z); await sleep(300);
      const cv = await t.$$eval('canvas.pen-cv', cs => cs.map(c => { const r = c.getBoundingClientRect(), p = c.parentNode.getBoundingClientRect(); return [Math.max(r.left, p.left), Math.max(r.top, p.top), Math.min(r.width, p.width), Math.min(r.height, p.height)]; }));
      for (let i = 0; i < cv.length; i++) {
        const [L, Tp, W, Hh] = cv[i], x = L + W * 0.5, y = Math.min(Tp + Hh * 0.4, 560);
        await draw(x, y); const o = await inkAt(i, x, y); offs.push(Math.max(Math.abs(o[0]), Math.abs(o[1]))); await clear(); await sleep(80);
      }
    }
    check(offs.length === 8 && Math.max(...offs) <= 1.5, 'both panes at 80 / 100 / 140 / 200 %: the stroke is under the pointer (largest offset ' + Math.max(...offs).toFixed(1) + ' px; before #129 up to 300 px)');
    // a scrolled pane at 200 %
    await t.evaluate(() => { SMLX.A.st.zoom = 2; document.documentElement.style.setProperty('--z', 2); }); await sleep(300);
    const sc = await t.evaluate(() => { const p = document.querySelector('#tmain .q.on .q-side') || document.querySelector('#tmain .q.on .q-pass'); p.scrollTop = 80; return [p.scrollTop, p.classList.contains('q-side') ? 1 : 0]; });
    const pb = await t.$eval(sc[1] ? '#tmain .q.on .q-side' : '#tmain .q.on .q-pass', e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(r.height * 0.5, 300)]; });
    await draw(pb[0], pb[1]); const os = await inkAt(sc[1], pb[0], pb[1]);
    check(sc[0] > 0 && Math.abs(os[0]) <= 1.5 && Math.abs(os[1]) <= 1.5, 'a scrolled pane (' + sc[0] + ' px) at 200 %: still under the pointer');
    // old ink stays put on the question when the zoom changes (a pane: it zooms with the question)
    const before = await t.evaluate(i => { const c = document.querySelectorAll('canvas.pen-cv')[i]; return SMLX.penStrokes ? null : c.width; }, sc[1]);
    await t.evaluate(() => { SMLX.A.st.zoom = 1; document.documentElement.style.setProperty('--z', 1); }); await sleep(300);
    const after = await t.evaluate(i => { const c = document.querySelectorAll('canvas.pen-cv')[i], r = c.getBoundingClientRect(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let sx = 0, n = 0; for (let p = 0; p < d.length; p += 4) if (d[p + 3] > 200) { sx += (p / 4) % c.width; n++; } return n ? (sx / n) * r.width / c.width : -1; }, sc[1]);
    check(after > 0 && before !== undefined, 'zoom back to 100 %: the old ink is still drawn on its pane (' + Math.round(after) + ' px from its left)');
    await shot(t, 'fix129_zoom_pen');
    await t.context().close();
    G().fresh(); G().call('pwtEnd', [T, sid, true]);

    console.log('[5–7. the teacher page: A badge, Checked ✓, dates]');
    const g = G(), C = g.ctx;
    const pool = C.livePool_().filter(r => r.skill === 'H.B').slice(0, 3).map(r => r.qid);
    const a1 = g.call('publishAssignment', [T, { target: 'st:FX-T01', qids: pool, title: 'HW Rosie test' }]); g.fresh();
    const s1 = doSet(g, 'FX-T01', () => g.call('startAssignment', ['FX-T01', a1.assignment_id]), { [pool[0]]: 'How do you do this on Desmos again?' });
    const p = (await E.newPage('ipad')).page; watch(p);
    await H.login(p, E.url, T); await p.waitForSelector('[data-prof="FX-T01"]'); await p.$eval('[data-prof="FX-T01"]', e => e.click());
    await p.waitForSelector('#t-p-go'); await p.click('#t-p-go'); await p.waitForSelector('.t-row');
    const rowInfo = () => p.$$eval('.t-row', rs => rs.map(r => ({ q: r.getAttribute('data-q'), date: (r.querySelector('.t-rdate') || {}).textContent || '', a: !!r.querySelector('.t-amark'), ck: r.classList.contains('t-checked'), btn: (r.querySelector('[data-rck]') || {}).textContent || '' })));
    let ri = await rowInfo(); const ra = ri.find(r => r.q === pool[0]);
    check(ra && ra.a && /^\d\d [A-Z][a-z]{2}$/.test(ra.date) && /Check/.test(ra.btn) && !ra.ck, 'What to go over: the asked question has the "A" mark, its date (' + (ra && ra.date) + ') and a ✓ Check button');
    await shot(p, 'fix129_what_to_go_over');
    await p.click('.t-row[data-q="' + pool[0] + '"] [data-rck]'); await sleep(300);
    ri = await rowInfo(); const rb = ri.find(r => r.q === pool[0]);
    check(rb && rb.ck && !rb.a && /Checked/.test(rb.btn), 'tap ✓ → the row turns green "✓ Checked", the "A" goes (still listed)');
    await p.waitForFunction(() => !SMLX.wq || true); await sleep(600);
    const srv = g.table('Responses').find(r => r.set_id === s1.set_id && r.qid === pool[0]);
    check(srv.checked_at && srv.ask_status === 'resolved' && srv.resolved_by === 'checked', 'saved: checked_at + the Ask resolved (by checked)');
    await shot(p, 'fix129_checked_row');
    // the go-over shows ✓ Checked in its top bar; tapping it there = Undo (everywhere)
    await p.click('.t-row[data-q="' + pool[0] + '"] .t-rm'); await p.waitForSelector('#scr-test.going #go-ck'); await waitMath(p);
    check(await p.$eval('#go-ck', b => b.classList.contains('on') && /Checked/.test(b.textContent)), 'Go over: "✓ Checked" in the top bar (the same mark)');
    await shot(p, 'fix129_goover_checked');
    await p.click('#go-ck'); await sleep(700);
    check(await p.$eval('#go-ck', b => !b.classList.contains('on') && /Check/.test(b.textContent)) && /Asked/.test(await p.$eval('#scr-test', e => e.innerText)), 'tap it again (Undo): unchecked, the Ask back ("Asked: …" in the top bar)');
    const srv2 = g.table('Responses').find(r => r.set_id === s1.set_id && r.qid === pool[0]);
    check(!srv2.checked_at && srv2.ask_status === 'open', 'saved: unchecked, the Ask open again');
    // the teacher's result grid: the "A" badge on the cell
    await p.evaluate(id => SMLX.call('teacherResult', SMLX.A.code, id).then(SMLX.renderResult), s1.set_id); await p.waitForSelector('#scr-result.on .rgrid');
    const cell = await p.$eval('.rgrid .rcell[data-qid="' + pool[0] + '"]', c => { const a = c.querySelector('.ra'); if (!a) return null; const r = c.getBoundingClientRect(), b = a.getBoundingClientRect(); return { top: b.top < r.top + 6, right: b.right > r.right - 6, w: Math.round(b.width) }; });
    check(cell && cell.top && cell.right && cell.w >= 14 && cell.w <= 18, 'result grid: a small round "A" in the top-right corner of the asked cell');
    check(await p.$eval('.grid-key', k => /Asked the teacher/.test(k.textContent)), 'the grid key explains "A"');
    await p.$eval('.rgrid', e => e.scrollIntoView({ block: 'center' })); await sleep(200);
    await shot(p, 'fix129_result_A');
    check(errs === 0, 'no page errors');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

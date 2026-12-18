// #130 Practice with teacher (Minh 04/12):
//  1. Present auto-refresh: Manual (default) · 1 · 3 · 5 min in the bottom bar, remembered on the device; it refreshes (the same
//     read-only pwtLive as Refresh) only on the CURRENT question with the tab visible; Back pauses it, Current resumes it.
//  2. Present Back / Forward / Current (bottom bar): earlier questions as the student answered them (tries crossed out, the
//     ink of each question kept); Refresh disabled on an earlier question; students get no Back.
//  3. Slow-right does not count: right on the FIRST try but > 2 × the question's time norm → neither right nor wrong for
//     skill bars, levels, mastery; the session summary says "Right (slow — not counted)"; normal practice unchanged.
const { makeGas } = require('./server');
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
const kq = (G, qid) => { const qq = G.ctx.libQuestions_([qid])[0]; return { key: String(G.ctx.keyList_(qq)[0]), mcq: (qq.type || 'mcq') === 'mcq', type: qq.type || 'mcq' }; };

console.log('[server: slow-right does not count]');
{
  const G = makeGas(), C = G.ctx;
  G.fresh(); const SC = G.call('createStudent', [T, 'Slow Kid (test)', []]).student_code;
  G.fresh(); const sid = G.call('pwtStart', [T, SC, ['*'], 'M']).session_id;
  const norm = qid => { const tg = C.tagsOf_([qid])[qid] || {}, q = C.libQuestions_([qid])[0]; return C.timeNormFor_(q.type, tg.difficulty).target; };
  const answer = (secs, ok) => {
    G.fresh(); const o = G.call('pwtOpen', [SC, sid]); const q = o.questions[0].qid, k = kq(G, q);
    const wrong = k.mcq ? ['A', 'B', 'C', 'D'].find(l => l !== k.key) : '99999';
    const s2 = secs === 'slow' ? 2 * norm(q) + 5 : secs === 'edge' ? 2 * norm(q) - 5 : secs;
    G.fresh(); const r = G.call('pwtCheck', [SC, sid, q, ok ? k.key : wrong, s2, 1]);
    if (!ok) { G.fresh(); G.call('pwtCheck', [SC, sid, q, k.key, 10, 2]); }
    G.fresh(); G.call('pwtNext', [SC, sid, q]);
    return { q, r, s2 };
  };
  const a1 = answer('slow', true), a2 = answer('edge', true), a3 = answer('slow', false), a4 = answer(30, true);
  const R = q => G.table('Responses').find(r => r.set_id === sid && r.qid === q);
  check(/SLOW_HELP/.test(R(a1.q).flags) && a1.r.correct === true, 'right on the first try in ' + a1.s2 + ' s (> 2 × norm ' + norm(a1.q) + ' s) → marked SLOW_HELP (the student still sees "right")');
  check(!/SLOW_HELP/.test(R(a2.q).flags) && !/SLOW_HELP/.test(R(a3.q).flags) && !/SLOW_HELP/.test(R(a4.q).flags), 'within 2 × norm: counted; a slow WRONG first try stays wrong');
  const ft = C.firstTries_(SC.toUpperCase());
  check(!ft.some(t => t.qid === a1.q) && ft.some(t => t.qid === a2.q) && ft.find(t => t.qid === a3.q).right === false, 'skill bars / mastery (first tries): the slow right is not there; the others are');
  const ms = G.call('mySkills', [SC]);
  check(ms.ok !== false && !JSON.stringify(ms).includes(a1.q), 'My skills: nothing from the slow right');
  G.fresh(); G.call('pwtEnd', [T, sid, true]);
  G.fresh(); const res = G.call('teacherResult', [T, sid]);
  const P = res.pwt, row = P.questions.find(x => x.qid === a1.q);
  check(P.n === 3 && P.right === 2 && P.wrong === 1 && P.slow === 1 && row.status === 'slow', 'session summary: 2 right · 1 wrong of 3 counted; the slow right listed as "slow" (' + JSON.stringify({ n: P.n, right: P.right, wrong: P.wrong, slow: P.slow }) + ')');
  check(res.first_try.n === 3 && res.first_try.right === 2, 'the session result counts 3 (the slow right in neither)');
  // #131 the label is the TEACHER's: the student's own summary shows a plain "Right" (and counts it), no explanatory line
  G.fresh(); const stu = G.call('getResult', [SC, sid]), SP = stu.pwt, srow = SP.questions.find(x => x.qid === a1.q);
  check(srow.status === 'right' && !SP.slow && SP.n === 4 && SP.right === 3 && SP.wrong === 1 && !/slow/i.test(JSON.stringify(SP.questions.map(x => x.status))),
    '#131 student summary: a plain "Right" for it (4 questions, 3 right, 1 wrong), no "slow" anywhere');
  check(R(a1.q).flags.includes('SLOW_HELP'), '#131 the data keeps SLOW_HELP (counts nothing for skill bars / levels)');
  // normal practice unchanged: a slow right counts as right (SLOW_RIGHT)
  const sp = G.call('startPractice', ['FX-T01', 'H.B', 5]); G.fresh();
  const t = G.call('getSet', ['FX-T01', sp.set_id, {}]); const q0 = t.questions[0].qid, ans = { [q0]: kq(G, q0).key };
  const ev = [{ part: 'P', t_ms: 0, qid: null, type: 'part_start', value: 'P' }, { part: 'P', t_ms: 1000, qid: q0, type: 'q_enter', value: 1 }, { part: 'P', t_ms: 500000, qid: q0, type: 'select', value: ans[q0] }, { part: 'P', t_ms: 501000, qid: q0, type: 'q_leave', value: null }];
  G.fresh(); G.call('submit', ['FX-T01', sp.set_id, { state: { v: 1, current_part: 'P', phase: 'review', part_starts: { P: Date.now() - 600000 }, ended: {}, parts: { P: { cur: 0, ans, elim: {}, mark: {}, hl: {} } } }, events: ev, ev_from: 0, copy: t.copy }]);
  const pr = G.table('Responses').find(r => r.set_id === sp.set_id && r.qid === q0);
  check(+pr.try1_correct === 1 && !/SLOW_HELP/.test(pr.flags) && C.firstTries_('FX-T01').some(x => x.qid === q0 && x.right), 'normal practice: a 500 s right still counts as right (unchanged)');
}

console.log('[server: pwtLiveAt + qids]');
{
  const G = makeGas();
  G.fresh(); const SC = G.call('createStudent', [T, 'Back Kid (test)', []]).student_code;
  G.fresh(); const sid = G.call('pwtStart', [T, SC, ['*'], 'M']).session_id;
  G.fresh(); const q1 = G.call('pwtOpen', [SC, sid]).questions[0].qid, k1 = kq(G, q1);
  const w = k1.mcq ? ['A', 'B', 'C', 'D'].find(l => l !== k1.key) : '99999';
  G.fresh(); G.call('pwtCheck', [SC, sid, q1, w, 20, 1]); G.fresh(); G.call('pwtCheck', [SC, sid, q1, k1.key, 20, 2]);
  G.fresh(); G.call('pwtNext', [SC, sid, q1]);
  G.fresh(); const lv = G.call('pwtLive', [T, sid, 'present', []]);
  check(lv.live.qids.length === 2 && lv.live.qids[0] === q1 && lv.live.qid === lv.live.qids[1] && !lv.live.past, 'pwtLive (Present) carries the session\'s questions in order');
  G.fresh(); const at = G.call('pwtLiveAt', [T, sid, q1]);
  check(at.live.past && at.live.no === 1 && at.live.tries.length === 2 && !at.live.tries[0].ok && at.live.tries[1].ok && at.live.state === 'fixed' && !Object.keys(at.keys).length && at.questions[0].code === '' && at.questions[0].meta === null,
    'pwtLiveAt: Q1 as the student answered it (wrong → right = fixed), no key, no code, no level');
  let e1 = false; try { G.fresh(); G.call('pwtLiveAt', [T, sid, 'NOT-IN-IT']); } catch (e) { e1 = true; }
  let e2 = false; try { G.fresh(); G.call('pwtLiveAt', [SC, sid, q1]); } catch (e) { e2 = true; }
  check(e1 && e2, 'another question → refused; a student code → refused (teacher only)');
}

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  let errs = 0; const watch = p => p.on('pageerror', e => { errs++; console.error(e.message); });
  try {
    G().fresh(); const SC = G().call('createStudent', [T, 'Present Kid (test)', []]).student_code;
    G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
    G().fresh(); G().call('pwtAssign', [T, sid, { code: 'M9103' }]);
    G().fresh(); const q1 = G().call('pwtOpen', [SC, sid]).questions[0].qid, k1 = kq(G(), q1);
    const w1 = ['A', 'B', 'C', 'D'].find(l => l !== k1.key);
    G().fresh(); G().call('pwtCheck', [SC, sid, q1, w1, 20, 1]); G().fresh(); G().call('pwtCheck', [SC, sid, q1, k1.key, 20, 2]);
    G().fresh(); G().call('pwtNext', [SC, sid, q1]);
    G().fresh(); const q2 = G().call('pwtOpen', [SC, sid]).questions[0].qid;
    const t = (await E.newPage('ipad')).page; watch(t);
    await t.addInitScript(() => { const real = Date.now; let off = 0; Date.now = () => real() + off; window.__skip = s => { off += s * 1000; }; });
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="' + SC + '"]'); await t.$eval('[data-prof="' + SC + '"]', e => e.click());
    await t.waitForSelector('#t-p-pres'); await t.click('#t-p-pres'); await t.waitForSelector('#scr-test.going.present #go-show'); await waitMath(t);
    const bar = () => t.$eval('#fbar', e => ({ back: !!e.querySelector('#pv-back') && !e.querySelector('#pv-back').disabled, fwd: !!e.querySelector('#pv-fwd') && !e.querySelector('#pv-fwd').disabled,
      cur: !!e.querySelector('#pv-cur'), ref: !!e.querySelector('#gl-ref') && !e.querySelector('#gl-ref').disabled, at: (e.querySelector('#gl-at') || {}).textContent || '', auto: (e.querySelector('#pa-auto') || {}).value }));
    const tq = () => t.$eval('#scr-test .q.on', e => e.getAttribute('data-qid'));
    let b = await bar();
    check(await tq() === q2 && b.back && !b.fwd && !b.cur && b.ref && b.auto === '0', 'Present on Q2 (current): ◀ Back on, Forward off, no Current, Refresh on, auto "Manual" by default');
    const opts = await t.$$eval('#pa-auto option', o => o.map(x => x.textContent));
    check(opts.join('|') === 'Manual|Every 1 min|Every 3 min|Every 5 min', 'auto-refresh choices: ' + opts.join(' · '));
    // ink on Q2
    await t.click('#tool-pen'); await sleep(150);
    const ink = () => t.$$eval('canvas.pen-cv', cs => cs.reduce((a, c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return a + n; }, 0));
    const scribble = async () => { const r = await (await t.$('#scr-test .q.on .q-stem, #scr-test .q.on')).boundingBox(); await t.mouse.move(r.x + 80, r.y + 60); await t.mouse.down(); for (let i = 1; i < 10; i++) await t.mouse.move(r.x + 80 + i * 14, r.y + 60 + i * 4); await t.mouse.up(); await sleep(150); };
    await scribble(); const ink2 = await ink();
    check(ink2 > 50, 'ink on Q2 (' + ink2 + ' px)');
    // Back → Q1 as answered
    const n0 = E.st.rpcLog.filter(r => r.fn === 'pwtLive').length;
    await t.click('#pv-back'); await t.waitForFunction(q => document.querySelector('#scr-test .q.on') && document.querySelector('#scr-test .q.on').getAttribute('data-qid') === q, q1, { timeout: 8000 }); await waitMath(t); await sleep(200);
    b = await bar();
    const marks = await t.evaluate(() => ({ tried: document.querySelectorAll('#scr-test .q.on .ch-row.tried').length, right: document.querySelectorAll('#scr-test .q.on .ch.pv-right').length }));
    check(!b.back && b.fwd && b.cur && !b.ref && /^Q1 · earlier · now Q2$/.test(b.at), 'Back → Q1: Forward + Current on, Refresh off, "' + b.at + '"');
    check(marks.tried === 1 && marks.right === 1, 'Q1 as the student answered it: the wrong try crossed out, the right one marked');
    check(await ink() === 0, 'Q1 has its own (empty) ink — Q2\'s ink is not on it');
    await shot(t, 'pwt130_present_back_q1');
    await scribble(); const ink1 = await ink();
    // auto-refresh: 1 min — not on an earlier question
    await t.selectOption('#pa-auto', '60'); await sleep(200);
    check(await t.evaluate(() => localStorage.getItem('sml_present_auto')) === '60', 'the choice is remembered on this device (1 min)');
    await t.evaluate(() => window.__skip(70)); await sleep(1500);
    check(E.st.rpcLog.filter(r => r.fn === 'pwtLive').length === n0, 'on an earlier question: no auto-refresh after 70 s');
    // Forward → Q2 = current: its ink back, Refresh on
    await t.click('#pv-fwd'); await t.waitForFunction(q => document.querySelector('#scr-test .q.on').getAttribute('data-qid') === q, q2, { timeout: 8000 }); await sleep(600);
    b = await bar();
    check(b.back && !b.fwd && !b.cur && b.ref, 'Forward to Q2 = the current question again (Current gone, Refresh on)');
    check(Math.abs(await ink() - ink2) <= 5, 'Q2\'s ink is back (' + await ink() + ' px)');
    // auto-refresh on the current question with the tab visible
    const n1 = E.st.rpcLog.filter(r => r.fn === 'pwtLive').length;
    await t.evaluate(() => window.__skip(65)); await t.waitForFunction(n => true, null); await sleep(2500);
    const n2 = E.st.rpcLog.filter(r => r.fn === 'pwtLive').length;
    check(n2 === n1 + 1, 'current question + 1 min: ONE auto-refresh (the same read-only pwtLive)');
    // hidden tab: no refresh
    await t.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); window.__skip(200); }); await sleep(2000);
    check(E.st.rpcLog.filter(r => r.fn === 'pwtLive').length === n2, 'tab hidden: no auto-refresh');
    await t.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); });
    // Back again: Q1 keeps its ink; Current from Q1
    await t.click('#pv-back'); await t.waitForFunction(q => document.querySelector('#scr-test .q.on').getAttribute('data-qid') === q, q1, { timeout: 8000 }); await sleep(600);
    check(Math.abs(await ink() - ink1) <= 5 && ink1 > 50, 'back on Q1: its ink is kept (' + ink1 + ' px)');
    await t.click('#pv-cur'); await t.waitForFunction(q => document.querySelector('#scr-test .q.on').getAttribute('data-qid') === q, q2, { timeout: 8000 }); await sleep(800);
    b = await bar();
    check(!b.cur && b.ref && /^Q2 · updated/.test(b.at), '"Current" → the student\'s question, Refresh back on ("' + b.at + '")');
    await shot(t, 'pwt130_present_current');
    // the student has no Back
    const s = (await E.newPage('ipad')).page; watch(s);
    await H.login(s, E.url, SC); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check');
    check(!(await s.$('#pv-back')) && !(await s.$('#pa-auto')), 'the student\'s screen: no Back, no auto-refresh (unchanged)');
    // #131 the session summary: teacher vs student (one question right but slow)
    G().fresh(); const SC3 = G().call('createStudent', [T, 'Summary Kid (test)', []]).student_code;
    G().fresh(); const sid3 = G().call('pwtStart', [T, SC3, ['*'], 'M']).session_id;
    for (let i = 0; i < 3; i++) {
      G().fresh(); const q = G().call('pwtOpen', [SC3, sid3]).questions[0].qid, k = kq(G(), q);
      G().fresh(); G().call('pwtCheck', [SC3, sid3, q, k.key, i === 1 ? 600 : 40, 1]); G().fresh(); G().call('pwtNext', [SC3, sid3, q]);
    }
    G().fresh(); G().call('pwtEnd', [T, sid3, true]);
    await t.evaluate(id => SMLX.call('teacherResult', SMLX.A.code, id).then(SMLX.renderResult), sid3); await t.waitForSelector('#scr-result.on #pwt-qs');
    const tv = await t.evaluate(() => ({ st: [...document.querySelectorAll('#pwt-qs tbody tr td:nth-child(5)')].map(x => x.textContent), line: !!document.querySelector('#pwt-slowline'), r: document.querySelector('#score-first .v').textContent }));
    check(tv.st[1] === 'Right (slow — not counted)' && tv.line && tv.r === '2/2', '#131 teacher summary: "Right (slow — not counted)" + the line under the scores (Right 2/2)');
    await t.$eval('#pwt-qs', e => e.scrollIntoView({ block: 'center' })); await shot(t, 'pwt131_summary_teacher');
    const s3 = (await E.newPage('ipad')).page; watch(s3);
    await H.login(s3, E.url, SC3); await s3.waitForSelector('#scr-home.on, #scr-home');
    await s3.evaluate(id => SMLX.call('getResult', SMLX.A.code, id).then(SMLX.renderResult), sid3); await s3.waitForSelector('#scr-result.on #pwt-qs');
    const sv = await s3.evaluate(() => ({ st: [...document.querySelectorAll('#pwt-qs tbody tr td:nth-child(4)')].map(x => x.textContent), line: !!document.querySelector('#pwt-slowline'), r: document.querySelector('#score-first .v').textContent, body: document.querySelector('#scr-result').innerText }));
    check(sv.st[1] === '✓ Right' && !sv.line && sv.r === '3/3' && !/not counted|Right \(slow/i.test(sv.body), '#131 student summary: a plain "✓ Right" (Right 3/3), no "not counted" label or line');
    await s3.$eval('#pwt-qs', e => e.scrollIntoView({ block: 'center' })); await shot(s3, 'pwt131_summary_student');
    check(errs === 0, 'no page errors');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

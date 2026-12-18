// #125 Practice with teacher: the student has the ABC cross-out on every try (first try + after a wrong try), MCQ only;
// tried-wrong choices stay marked (no undo on them), the student's own cross-outs are separate and stay after a Check;
// Present keeps hiding ABC (#119) but shows the student's cross-outs (typing cache); normal Fix unchanged (fix47).
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    G().fresh(); const SC = G().call('createStudent', [T, 'Cross Kid (test)', []]).student_code;
    G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
    G().fresh(); G().call('pwtAssign', [T, sid, { code: 'M9103' }]);               // Q1 = an MCQ
    const s = (await E.newPage('ipad')).page; let errs = 0; s.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(s, E.url, SC); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s);
    const q = () => { G().fresh(); return G().table('Teacher_Sessions').find(r => r.session_id === sid).current_qid; };
    const key = String(G().ctx.keyList_(G().ctx.libQuestions_([q()])[0])[0]);
    const vis = sel => s.evaluate(x => { const e = document.querySelector(x); return !!e && getComputedStyle(e).display !== 'none'; }, sel);
    const B = '#scr-test .q.on ';
    check(await vis(B + '.q-elim'), 'first try: the ABC button is there');
    await s.click(B + '.q-elim'); await sleep(150);
    check(await vis(B + '.ch-row[data-l="A"] .strike'), 'ABC on → a cross-out button by each choice');
    const [w1, w2, mine] = ['A', 'B', 'C', 'D'].filter(x => x !== key);
    await s.click(B + '.ch-row[data-l="' + mine + '"] .strike'); await sleep(150);
    check(await s.$eval(B + '.ch-row[data-l="' + mine + '"]', e => e.classList.contains('out')) && await vis(B + '.ch-row[data-l="' + mine + '"] .undo'), 'cross out ' + mine + ' → crossed, Undo shown');
    await s.click(B + '.ch-row[data-l="' + mine + '"] .undo'); await sleep(150);
    check(!(await s.$eval(B + '.ch-row[data-l="' + mine + '"]', e => e.classList.contains('out'))), 'Undo → back');
    await s.click(B + '.ch-row[data-l="' + mine + '"] .strike'); await sleep(150);
    await s.click(B + '.q-elim'); await sleep(100);                              // ABC off to choose
    await s.click(B + '.ch-row[data-l="' + w1 + '"] .ch'); await s.click('#btn-check');
    await s.waitForFunction(() => /Not yet/.test(document.querySelector('#view-bar').innerText)); await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    check(await vis(B + '.q-elim'), 'after a wrong try: the ABC button is still there');
    const st = await s.evaluate(([a, b]) => { const r = L => document.querySelector('#scr-test .q.on .ch-row[data-l="' + L + '"]'); return { triedOut: r(a).classList.contains('tried') && r(a).classList.contains('out'), mine: r(b).classList.contains('out') && !r(b).classList.contains('tried') }; }, [w1, mine]);
    check(st.triedOut && st.mine, 'the wrong try ' + w1 + ' stays marked; the student\'s own cross-out ' + mine + ' stays too (separate)');
    await s.click(B + '.q-elim'); await sleep(150);
    check(!(await vis(B + '.ch-row[data-l="' + w1 + '"] .undo')) && await vis(B + '.ch-row[data-l="' + mine + '"] .undo') && await vis(B + '.ch-row[data-l="' + w2 + '"] .strike'), 'on the retry: no Undo on the tried choice, Undo on the own cross-out, cross-out on the others');
    await s.click(B + '.ch-row[data-l="' + w2 + '"] .strike'); await sleep(1500);
    await shot(s, 'pwt125_student_after_wrong_abc_on');
    // Present: no ABC, but the student's own cross-outs
    const t = (await E.newPage('ipad')).page; t.on('pageerror', () => errs++);
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="' + SC + '"]'); await t.$eval('[data-prof="' + SC + '"]', e => e.click());
    await t.waitForSelector('#t-p-pres'); await t.click('#t-p-pres'); await t.waitForSelector('#scr-test.going.present #gl-ref'); await sleep(300);
    const pv = await t.evaluate(([a, b, c]) => { const r = L => document.querySelector('#scr-test .q.on .ch-row[data-l="' + L + '"]'); const qe = document.querySelector('#scr-test .q.on .q-elim');
      return { abc: !!qe && getComputedStyle(qe).display !== 'none', tried: r(a).classList.contains('tried'), m1: r(b).classList.contains('out'), m2: r(c).classList.contains('out') }; }, [w1, mine, w2]);
    check(!pv.abc && pv.tried && pv.m1 && pv.m2, 'Present: no ABC button; the wrong try marked; the student\'s cross-outs (' + mine + ', ' + w2 + ') shown');
    await shot(t, 'pwt125_present_shows_crossouts');
    // grid-in: no ABC
    await s.click(B + '.q-elim'); await s.click(B + '.ch-row[data-l="' + key + '"] .ch'); await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next'); await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    check(!(await vis(B + '.q-elim')), 'right → the question is done: no ABC any more');
    check(errs === 0, 'no page errors');
    G().fresh(); G().call('pwtEnd', [T, sid, true]);
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

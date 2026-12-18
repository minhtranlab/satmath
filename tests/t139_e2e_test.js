// #139 browser: helper tools (shot / drag / panel / away) → calm note once per question, counts per question (set) and per
// try (Practice with teacher), ⚠ for the teacher only; one place at a time (cover + Use here keeps the typed answer); the maths
// keypad on touch screens only.
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    G().fresh(); const S = G().call('createStudent', [T, 'Helper Kid (test)', []]).student_code;
    const begin = async p => { await p.waitForSelector('#btn-begin, #qwrap .q.on', { state: 'visible' }); if (await p.$('#btn-begin:visible')) await p.click('#btn-begin'); await p.waitForSelector('#qwrap .q.on'); };
    const sp = await E.newPage('ipad'), s = sp.page; let errs = 0; s.on('pageerror', e => { errs++; console.error('student', e.message); });
    await H.login(s, E.url, S); await s.waitForSelector('#btn-mixed'); await s.click('#btn-mixed'); await begin(s); await waitMath(s); await sleep(300);
    const noteOn = () => s.evaluate(() => { const n = document.querySelector('#hlp-note'); return !!(n && n.classList.contains('on')) ? n.textContent : ''; });
    const curQid = () => s.$eval('#qwrap .q.on', e => e.getAttribute('data-qid'));
    const q1 = await curQid();
    // shot (Q1): the note once per question
    await s.keyboard.press('PrintScreen'); await sleep(200);
    check(await noteOn() === 'Try it yourself first', 'screenshot shortcut → a calm note "Try it yourself first" (no block)');
    await shot(s, 't139_helper_note_ipad');
    await sleep(4300); await s.keyboard.press('PrintScreen'); await sleep(250);
    check(await noteOn() === '', 'the same question again → no second note (once per question)');
    // drag (Q2): a screenshot-style drag with a mouse across the question
    await s.click('#btn-next'); await sleep(300); const q2 = await curQid();
    const r = await s.$eval('#qwrap .q.on', e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
    await s.mouse.move(r.x + 8, r.y + 8); await s.mouse.down(); await s.mouse.move(r.x + r.w * 0.6, r.y + 200, { steps: 6 }); await s.mouse.move(r.x + r.w - 10, r.y + Math.min(r.h, 500) - 10, { steps: 6 }); await s.mouse.up();
    await sleep(200); check(/Try it yourself/.test(await noteOn()), 'screenshot-style drag across the question → the note');
    // panel (Q3): the page narrower while the browser window keeps its width
    await s.click('#btn-next'); await sleep(400); const q3 = await curQid();
    await s.evaluate(() => { Object.defineProperty(window, 'outerWidth', { get: () => 1180, configurable: true }); });
    await s.setViewportSize({ width: 900, height: 820 }); await sleep(400);
    check(/Try it yourself/.test(await noteOn()), 'browser side panel (page 1180 → 900 px, window the same) → the note');
    await s.setViewportSize({ width: 1180, height: 820 }); await sleep(300);
    // away (Q4): the #48 leave log, merged
    await s.click('#btn-next'); await sleep(400); const q4 = await curQid();
    await s.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(2600); await s.evaluate(() => window.dispatchEvent(new Event('focus'))); await sleep(300);
    check(/Try it yourself/.test(await noteOn()), 'left the window ≥ 2 s → the note on return');
    // keypad: a grid-in in the set (touch device)
    let kp = false;
    for (let i = 0; i < 12 && !kp; i++) { if (await s.$('#qwrap .q.on .spr-in')) kp = true; else { await s.click('#btn-next'); await sleep(200); if (await s.$('#v-review.on')) break; } }
    if (kp) {
      check(!!(await s.$('#qwrap .q.on .mkpad')) && await s.$eval('#qwrap .q.on .spr-in', e => e.getAttribute('inputmode')) === 'none', 'iPad (touch): the grid-in box has the on-screen keypad, no iPad keyboard (inputmode none)');
      for (const k of ['1', '/', '4', '⌫', '2']) await s.tap('#qwrap .q.on .mkpad [data-k="' + k + '"]');
      check(await s.$eval('#qwrap .q.on .spr-in', e => e.value) === '1/2' && /1\/2|½|\\frac|1 ?\/ ?2/.test(await s.$eval('#qwrap .q.on .spr-prev', e => e.innerText + e.innerHTML)), 'keypad 1 / 4 ⌫ 2 → "1/2", Answer Preview shows it');
      for (const k of ['−', '3', '3', '3', '3', '3', '3']) await s.tap('#qwrap .q.on .mkpad [data-k="' + k + '"]');
      check(await s.$eval('#qwrap .q.on .spr-in', e => e.value) === '-1/233', 'SAT entry rules unchanged (#108): minus first, 6 characters with "−"');
      await shot(s, 't139_keypad_ipad');
    } else check(true, '(no grid-in in this Mixed set — the keypad is checked in Practice with teacher below)');
    // answer everything, submit
    while (!(await s.$('#v-review.on'))) { const box = await s.$('#qwrap .q.on'); if (box) { const spr = await box.$('.spr-in'); if (spr) { if (!(await spr.inputValue())) await spr.fill('2'); } else { const ch = await box.$$('.ch'); if (ch.length) await ch[0].click(); } } await s.click('#btn-next'); await sleep(150); }
    await s.click('#btn-next'); await s.waitForSelector('#modal-root.on'); await s.click('#modal-root .btns button:last-child'); await s.waitForSelector('#score-first', { timeout: 20000 });
    G().fresh(); const set = G().table('Sets').filter(x => x.student_code === S && x.status === 'submitted').pop();
    const resp = G().table('Responses').filter(x => x.set_id === set.set_id), R = q => resp.find(x => x.qid === q) || {};
    check(R(q1).helper_kinds === 'shot' && Number(R(q1).helper_n) === 2, 'Q1: helper shot × 2 saved (Responses helper_n / helper_kinds)');
    check(R(q2).helper_kinds === 'drag' && R(q3).helper_kinds === 'panel', 'Q2: drag · Q3: panel');
    check(R(q4).helper_kinds === 'away' && Number(R(q4).helper_n) === 1 && Number(R(q4).away_n) === 1, 'Q4: away counted ONCE (the #48 leave log merged: away_n 1, helper_n 1)');
    const stuRes = E.st.rpcLog.filter(x => !/^(teacher|pwtLive|classView|studentProfile)/.test(x.fn));
    check(!stuRes.some(x => /"(helper|helper_n|helper_kinds|helper_sec|hp)"\s*:/.test(x.res)), 'student payloads: no helper count, no ⚠ (' + stuRes.length + ' answers)');
    check(!/⚠/.test(await s.$eval('#scr-result', e => e.innerText)), 'the student\'s result: no ⚠');
    // teacher: ⚠ on those questions (result + go-over)
    const tp = (await E.newPage('desktop1280')).page; tp.on('pageerror', e => { errs++; console.error('teacher', e.message); });
    G().fresh(); const tr = G().call('teacherResult', [T, set.set_id]);
    const cells = tr.review[0].questions; check([q1, q2, q3, q4].every(q => cells.find(c => c.qid === q).hp) && cells.filter(c => c.hp).length === 4, 'teacher result: ⚠ on the 4 questions (hp)');
    G().fresh(); const cv = G().call('classView', [T, 'st:' + S, 'd30']);
    check(cv.rows.find(x => x.qid === q1).students[0].helper === 'shot', 'What to go over: the student line carries ⚠ shot');
    await H.login(tp, E.url, T); await tp.waitForSelector('[data-prof="' + S + '"], #t-show-test', { timeout: 20000 });
    await tp.evaluate(sid => window.SMLT && SMLT.openResult ? SMLT.openResult(sid) : null, set.set_id).catch(() => {});

    // Practice with teacher: keypad in the viewer, ping → Control, the try carries the counts
    const SPR = ['FX1-008', 'FX1-004', 'FX1-005'][0];
    G().fresh(); const sid = G().call('pwtStart', [T, S, ['*'], 'M']).session_id; G().fresh(); G().call('pwtAssign', [T, sid, { code: SPR }]);
    await s.goto(E.url); await s.waitForSelector('#pwt-card', { timeout: 20000 }); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s);
    check(!!(await s.$('#scr-test .q.on .mkpad')), 'Practice with teacher (iPad): the grid-in has the keypad');
    for (const k of ['7', '7']) await s.tap('#scr-test .q.on .mkpad [data-k="' + k + '"]');
    await shot(s, 't139_keypad_pwt_ipad');
    await s.keyboard.press('PrintScreen'); await sleep(600);
    G().fresh(); const lv = G().call('pwtLive', [T, sid, 'control', []]);
    check(lv.live.helper && lv.live.helper.kinds === 'shot', 'Control: ⚠ screenshot on the open question (before the try)');
    G().fresh(); check(!JSON.stringify(G().call('pwtLive', [T, sid, 'present', []])).includes('"helper"'), 'Present (shared with the student): no ⚠');
    await s.click('#btn-check'); await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0, null, { timeout: 10000 });
    G().fresh(); const tr1 = G().table('Tries').filter(x => x.set_id === sid).pop();
    check(tr1 && tr1.helper_kinds === 'shot' && Number(tr1.helper_n) === 1 && tr1.answer.replace(/^'/, '') === '77', 'the try saved: answer 77 (keypad) + helper shot (Tries helper_n / kinds)');
    // one place at a time: the same student on a laptop (no touch → no keypad); the iPad gets the cover
    await sleep(1200);                                                     // the iPad's own check after Check has come back
    await s.fill('#scr-test .q.on .spr-in', '').catch(() => {});
    for (const k of ['1', '2']) await s.tap('#scr-test .q.on .mkpad [data-k="' + k + '"]');
    const lp = (await E.newPage('desktop1280')).page; lp.on('pageerror', e => { errs++; console.error('laptop', e.message); });
    await H.login(lp, E.url, S); await lp.waitForSelector('#pwt-card', { timeout: 20000 }); await lp.click('#pwt-go'); await lp.waitForSelector('#scr-test.pwt #btn-check'); await sleep(500);
    check(!(await lp.$('.mkpad')), 'laptop (mouse / keyboard): no keypad, the box is unchanged');
    await s.evaluate(() => { window.dispatchEvent(new Event('focus')); }); await s.waitForSelector('#place-cover:not([hidden])', { timeout: 8000 });
    check(/This is open on another device\./.test(await s.$eval('#place-cover', e => e.innerText)) && !!(await s.$('#place-use')), 'iPad (opened elsewhere): cover "This is open on another device." + Use here');
    await shot(s, 't139_one_place_cover_ipad');
    await s.click('#place-use'); await s.waitForSelector('#place-cover', { state: 'hidden', timeout: 8000 });
    check(await s.$eval('#scr-test .q.on .spr-in', e => e.value) === '12' && await s.$eval('#scr-test .q.on', e => e.getAttribute('data-qid')) === SPR, 'Use here → the cover goes; the typed answer (12) and the question are kept');
    await lp.evaluate(() => { window.dispatchEvent(new Event('focus')); }); await lp.waitForSelector('#place-cover:not([hidden])', { timeout: 8000 });
    check(true, 'the laptop now gets the cover');
    // Fix (checkTry) carries the counts too
    G().fresh(); const fixQ = resp.find(x => Number(x.try1_correct) !== 1);
    if (fixQ) { G().fresh(); G().call('checkTry', [S, set.set_id, fixQ.qid, 'A', 12, 2, { n: 1, k: 'drag', s: 0 }]); G().fresh();
      const t2 = G().table('Tries').filter(x => x.set_id === set.set_id && x.qid === fixQ.qid).pop();
      check(t2 && t2.helper_kinds === 'drag', 'Fix: the try carries its helper counts (Tries)'); }
    check(errs === 0, 'no page errors (' + errs + ')');
  } catch (e) { check(false, 'exception: ' + (e && e.stack || e)); }
  finally { await E.close(); process.exit(H.summary() ? 1 : 0); }
})();

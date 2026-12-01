// #114 Practise with teacher v3: fold the go-over top bar + the Live strip (one thin line + chevron, remembered per device,
// normal Go over too); NOTHING live on the student's side (no polling: 0 calls while idle); "Show answer" = the teacher's
// screen only (nothing new reaches the student; before it no key / right mark / explanation on the Live screen); Next only
// after the student's own right answer; "Skip — key problem" (teacher) → the Asked list, no credit, the student moves on at
// the next Check; the encoded key is back (Check instant); End → the summary at the student's next action (Check / reload)
// with "Your teacher ended the session." — right / wrong (first try), each question with the answers, skills, time, no SAT score.
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';

console.log('[server]');
{
  const { makeGas } = require('./server');
  const G = makeGas(), X = G.ctx, keyOf = q => String(X.keyList_(X.libQuestions_([q])[0])[0]);
  const wrongOf = q => q.type === 'spr' ? '999' : (keyOf(q.qid) === 'A' ? 'B' : 'A');
  check(typeof X.pwtPoll === 'undefined' && typeof X.pwtReveal === 'undefined' && typeof X.pwtSkip === 'function', 'no student poll, no "Show answer to student" on the server; pwtSkip is there');
  G.fresh(); const s1 = G.call('pwtStart', [T, 'FX-T01', ['H.B'], 'M']), sid = s1.session_id;
  G.fresh(); let o = G.call('pwtOpen', ['FX-T01', sid]);
  const q1 = o.questions[0];
  check(o.fk && o.fk.qid === q1.qid && typeof o.fk.k === 'string' && !/"key"|"keys"|"accepted"|rationale/.test(JSON.stringify(o)), 'the encoded key of the open question is back (#43); no plain key');
  // Next only after the student's own right answer
  G.fresh(); G.call('pwtCheck', ['FX-T01', sid, q1.qid, wrongOf(q1), 30]);
  G.fresh(); let nx = G.call('pwtNext', ['FX-T01', sid]);
  check(nx.ok === false && /right first/.test(nx.msg), 'wrong → Next refused (only the student\'s own right answer opens it)');
  G.fresh(); o = G.call('pwtOpen', ['FX-T01', sid]);
  check(o.questions[0].can_next === false && !o.questions[0].reveal, 'reopen: still no Next, nothing revealed');
  // the teacher skips it (key problem) after the wrong try
  G.fresh(); const sk = G.call('pwtSkip', [T, sid]);
  G.fresh(); let rr = G.table('Responses').find(r => r.set_id === sid && r.qid === q1.qid);
  check(sk.ok && /KEY_SKIP/.test(rr.flags) && String(rr.asked) === '1' && rr.ask_status === 'open' && /Key problem/.test(rr.ask_note), 'Skip → the row is flagged KEY_SKIP + an open Ask "Key problem — skipped in Practise with teacher"');
  G.fresh(); const inbox = G.call('asksInbox', [T]);
  check(inbox.asks.some(a => a.set_id === sid && a.qid === q1.qid && /Key problem/.test(a.note)), 'it is in the teacher\'s Asked list (the place a question problem reaches the teacher; Resolve there)');
  const tries0 = G.table('Tries').filter(t => t.set_id === sid).length;
  G.fresh(); const cs = G.call('pwtCheck', ['FX-T01', sid, q1.qid, keyOf(q1.qid), 5]);
  check(cs.ok && cs.skipped && cs.can_next && /skipped/.test(cs.msg) && cs.pwt.answered === 0, 'the student\'s next Check → "Your teacher skipped this question.", Next opens, first try 0/0 (counts nothing)');
  G.fresh(); check(G.table('Tries').filter(t => t.set_id === sid).length === tries0, 'that Check records no try');
  G.fresh(); o = G.call('pwtOpen', ['FX-T01', sid]);
  check(o.questions[0].status === 'skipped' && o.questions[0].can_next && !o.fk, 'reload → skipped, Next (no key needed)');
  G.fresh(); let L = G.call('pwtLive', [T, sid]);
  check(L.live.skipped && L.live.state === 'skipped' && L.live.answered === 0, 'Live: skipped, First try 0/0');
  G.fresh(); o = G.call('pwtNext', ['FX-T01', sid]);
  const q2 = o.questions[0];
  check(q2.qid !== q1.qid, 'Next → a new question');
  // skip before any answer → a blank row carries the flag
  G.fresh(); G.call('pwtSkip', [T, sid]);
  G.fresh(); rr = G.table('Responses').find(r => r.set_id === sid && r.qid === q2.qid);
  check(rr && /KEY_SKIP/.test(rr.flags) && rr.try1_answer === '' && rr.try1_correct === '', 'Skip before any answer → a blank row with KEY_SKIP (not right, not wrong)');
  G.fresh(); G.call('pwtCheck', ['FX-T01', sid, q2.qid, wrongOf(q2), 5]);
  G.fresh(); o = G.call('pwtNext', ['FX-T01', sid]); const q3 = o.questions[0];
  G.fresh(); G.call('pwtCheck', ['FX-T01', sid, q3.qid, wrongOf(q3), 25]); G.fresh(); G.call('pwtCheck', ['FX-T01', sid, q3.qid, keyOf(q3.qid), 15]);
  G.fresh(); o = G.call('pwtNext', ['FX-T01', sid]); const q4 = o.questions[0];
  G.fresh(); G.call('pwtCheck', ['FX-T01', sid, q4.qid, keyOf(q4.qid), 40]);
  G.fresh(); L = G.call('pwtLive', [T, sid]);
  check(L.live.answered === 2 && L.live.right === 1, 'Live: First try 1/2 (the 2 skipped questions count nothing)');
  // not in the student's skills / history
  G.fresh(); const ft = X.firstTries_('FX-T01');
  check(!ft.some(x => x.qid === q1.qid || x.qid === q2.qid), 'skills + picking (first tries) leave the skipped questions out');
  // End → the next action shows the summary
  G.fresh(); G.call('pwtEnd', [T, sid]);
  G.fresh(); const ce = G.call('pwtCheck', ['FX-T01', sid, q4.qid, 'A', 3]);
  check(ce.ended && ce.by_teacher && ce.submitted, 'after End the student\'s next Check → ended (by the teacher), the summary opens');
  G.fresh(); const stt = G.call('pwtStatus', ['FX-T01', sid]);
  check(stt.ended && stt.submitted && stt.by_teacher, 'after a reload: pwtStatus → ended (the summary opens)');
  G.fresh(); const res = G.call('getResult', ['FX-T01', sid]);
  const P = res.pwt || {};
  check(P.n === 2 && P.right === 1 && P.wrong === 1 && res.first_try.n === 2, 'summary: Right 1 / Wrong 1 on the first try (n = 2: skipped ones left out)');
  const fixedQ = (P.questions || []).find(x => x.qid === q3.qid), rightQ = (P.questions || []).find(x => x.qid === q4.qid);
  check(fixedQ && fixedQ.status === 'fixed' && fixedQ.tries.length === 2 && !fixedQ.tries[0].ok && fixedQ.tries[1].ok && rightQ.status === 'right', 'each question with the student\'s answers try by try and right / wrong / fixed');
  check(P.time_min > 0 && !('estimate' in res) && !res.sat && !(P.questions || []).some(x => 'code' in x), 'time ' + P.time_min + ' min; no SAT score / estimate; no codes for the student');
  check(!(P.questions || []).some(x => x.qid === q1.qid || x.qid === q2.qid) && !res.groups.some(g => g.rows.some(k => k.n > 2)), 'the skipped questions are not in the summary, the skills or the grid');
  check((P.skipped || []).length === 2 && P.skipped.every(x => x.no > 0 && !('code' in x)), '#115 the summary lists the 2 skipped questions on their own line (Q numbers for the student, counted nowhere)');
  G.fresh(); const tr = G.call('teacherResult', [T, sid]);
  check(tr.pwt && tr.pwt.questions.every(x => x.code) && tr.pace && tr.pwt.skipped.length === 2 && tr.pwt.skipped.every(x => x.code), 'the teacher\'s summary: the same + codes (also on the Skipped line) + time detail');
  G.fresh(); const set = G.table('Sets').find(r => r.set_id === sid);
  check(+set.n === 2 && !String(set.qids).split(',').includes(q1.qid) && !String(set.qids).split(',').includes(q2.qid), 'the set keeps only the scored questions');
  G.fresh(); check(!G.table('Review').some(r => r.student_code === 'FX-T01' && (r.qid === q1.qid || r.qid === q2.qid)), 'the skipped questions are not sent to Review');
}

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    console.log('[browser: teacher (laptop) + student (iPad)]');
    const t = (await E.newPage('desktop1280')).page, sp = await E.newPage('ipad'), s = sp.page;
    G().fresh(); const sid = G().call('pwtStart', [T, 'FX-T01', ['H.B'], 'M']).session_id;
    await H.login(s, E.url, 'FX-T01'); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go');
    await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s); await sleep(400);
    // idle: no calls at all from the student page
    const n0 = E.st.rpcLog.length; await sleep(10000); const n1 = E.st.rpcLog.length;
    check(n1 === n0, 'student page idle 10 s → ' + (n1 - n0) + ' server calls (no polling)');
    G().fresh(); const cur = () => { G().fresh(); return G().table('Teacher_Sessions').find(r => r.session_id === sid).current_qid; };
    const keyQ = qid => { const qq = G().ctx.libQuestions_([qid])[0]; return { key: String(G().ctx.keyList_(qq)[0]), mcq: (qq.type || 'mcq') === 'mcq' }; };
    let k = keyQ(cur());
    const pick = async a => { if (k.mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + a + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', a); };
    const wrong = k.mcq ? (k.key === 'A' ? 'B' : 'A') : '999';
    // Check is instant even with a slow server (1.5 s)
    E.st.latency = 1500;
    await pick(wrong);
    const ms = await s.evaluate(() => new Promise(res => { const t0 = performance.now(); document.querySelector('#btn-check').click();
      const w = () => /Not yet/.test(document.querySelector('#view-bar').innerText) ? res(Math.round(performance.now() - t0)) : requestAnimationFrame(w); w(); }));
    check(ms < 300, 'Check is instant again (encoded key): "✗ Not yet" in ' + ms + ' ms with a 1.5 s server');
    await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0, null, { timeout: 10000 }); E.st.latency = 0;
    check(!(await s.$('#btn-pwt-next')), 'wrong → no Next');
    await shot(s, 'student_wrong_no_next');
    // teacher Live
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="FX-T01"]');
    await t.$eval('[data-prof="FX-T01"]', e => e.click()); await t.waitForSelector('#t-p-pres');
    await t.click('#t-p-pres'); await t.waitForSelector('#scr-test.going #go-live'); await waitMath(t);
    const noKey = async () => t.evaluate(() => !document.querySelector('#scr-test .rv-key') && !document.querySelector('.go-key') && !document.querySelector('.gd-rat') && !/Correct answer|explanation/i.test(document.querySelector('#scr-test').innerText.replace(/CB explanation/, '')));
    check(await noKey(), 'Present before "Show answer": no key, no right-choice mark, no explanation (screen share safe)');
    check(!(await t.$('#go-det')) && !(await t.$('#view-bar .go-lv')) && !(await t.$('#gl-skip')) && !(await t.$('#gl-asg')) && !(await t.$('#gl-end')) && !!(await t.$('#go-show')), 'Present: no Details / level boxes / Skip / Assign next / End — only the teacher\'s own "Show answer" + Refresh');
    await shot(t, 'teacher_present_before_show_answer');
    const sCalls0 = E.st.rpcLog.filter(r => /^pwt(Open|Next|Check|Status|Typing)$/.test(r.fn)).length;
    await t.click('#go-show'); await t.waitForSelector('.go-key');
    check(new RegExp(k.key).test(await t.$eval('.go-key', e => e.innerText)) && (!k.mcq || await t.$eval('#scr-test .q.on .ch-row[data-l="' + k.key + '"] .ch', e => e.classList.contains('rv-key'))), 'Show answer → the key (+ the right choice marked) on the teacher\'s screen');
    await shot(t, 'teacher_present_show_answer');
    await sleep(3500);
    const sCalls1 = E.st.rpcLog.filter(r => /^pwt(Open|Next|Check|Status|Typing)$/.test(r.fn)).length;
    check(sCalls1 === sCalls0 && !(await s.$('.go-key')) && !(await s.$('#scr-test .rv-key')) && !(await s.$('#pwt-key')), 'nothing reaches the student (no call, no key, no mark on the iPad)');
    // folds: top bar + Live strip
    const hOf = async sel => t.$eval(sel, e => Math.round(e.getBoundingClientRect().height));
    const hTop0 = await hOf('#view-bar'), hStrip0 = await hOf('#go-strip');
    await t.click('#view-bar .fold-btn'); await t.click('#go-strip .fold-btn'); await sleep(200);
    const hTop1 = await hOf('#view-bar'), hStrip1 = await hOf('#go-strip');
    check(hTop1 <= 24 && hStrip1 <= 24 && hTop0 > 40 && hStrip0 > 40, 'fold → one thin line each: top bar ' + hTop0 + ' → ' + hTop1 + ' px, Live strip ' + hStrip0 + ' → ' + hStrip1 + ' px');
    const qh0 = await hOf('#tmain'); check(qh0 > 0, 'the question gets the space (' + qh0 + ' px tall)');
    await shot(t, 'teacher_present_folded');
    await t.reload(); await H.login(t, E.url, T); await t.waitForSelector('[data-prof="FX-T01"]');
    await t.$eval('[data-prof="FX-T01"]', e => e.click()); await t.waitForSelector('#t-p-pres');
    await t.click('#t-p-pres'); await t.waitForSelector('#scr-test.going #go-live', { state: 'attached' }); await sleep(200);
    check(await t.$eval('#scr-test', e => e.classList.contains('fold-top') && e.classList.contains('fold-strip')), 'remembered on this device (after a reload: still folded)');
    await t.click('#view-bar .fold-btn'); await t.click('#go-strip .fold-btn'); await sleep(200);
    check(await hOf('#view-bar') > 40 && await hOf('#go-strip') > 40 && await t.$eval('#view-bar .fold-btn', e => e.getAttribute('aria-expanded')) === 'true', 'pressed again → open');
    // Skip — key problem
    const c = (await E.newPage('phone')).page;                                   // #118 Control on the teacher's phone
    await H.login(c, E.url, T); await c.waitForSelector('[data-prof="FX-T01"]'); await c.$eval('[data-prof="FX-T01"]', e => e.click());
    await c.waitForSelector('#t-p-ctl'); await c.click('#t-p-ctl'); await c.waitForSelector('#pc-stat');
    await c.click('#pc-skip'); await c.waitForSelector('#modal-root.on'); await c.click('#modal-root .btns .btn-blue');
    await c.waitForSelector('#pc-skipd');
    check(/Skipped — key problem/.test(await c.$eval('#pc-main', e => e.innerText)), 'Control: "Skip — key problem" → it says skipped');
    await shot(c, 'teacher_control_skipped');
    await pick(k.mcq ? ['A', 'B', 'C', 'D'].find(x => x !== k.key && x !== wrong) : '998'); await s.click('#btn-check');
    await s.waitForFunction(() => /skipped/.test(document.querySelector('#view-bar').innerText) && document.querySelector('#btn-pwt-next'), null, { timeout: 10000 });
    check(/Your teacher skipped this question/.test(await s.$eval('#view-bar', e => e.innerText)) && !(await s.$('#btn-check')), 'student: the next Check → "Your teacher skipped this question." + Next question');
    await shot(s, 'student_skipped_next');
    await s.click('#btn-pwt-next'); await s.waitForFunction(() => /Q2/.test(document.querySelector('#view-bar').innerText)); await waitMath(s);
    // Q2: wrong, then right → Next (own right answer)
    k = keyQ(cur()); const w2 = k.mcq ? (k.key === 'A' ? 'B' : 'A') : '999';
    await pick(w2); await s.click('#btn-check'); await s.waitForFunction(() => /Not yet/.test(document.querySelector('#view-bar').innerText));
    check(!(await s.$('#btn-pwt-next')), 'Q2 wrong → no Next');
    await pick(k.key); await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next');
    check(/Fixed/.test(await s.$eval('#view-bar', e => e.innerText)), 'Q2 right on the 2nd try → ✓ Fixed + Next (no credit)');
    await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    await s.click('#btn-pwt-next'); await s.waitForFunction(() => /Q3/.test(document.querySelector('#view-bar').innerText)); await waitMath(s);
    k = keyQ(cur()); await pick(k.key); await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next');
    await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    await s.click('#btn-pwt-next'); await s.waitForFunction(() => /Q4/.test(document.querySelector('#view-bar').innerText)); await waitMath(s);
    // End: no push; the student sees the summary at the next action
    await c.click('#pc-ref'); await c.waitForFunction(() => /First try 1\/2/.test(document.querySelector('#pc-main').innerText), null, { timeout: 8000 });
    check(true, 'Control Refresh → First try 1/2 (the skipped one counts nothing)');
    await c.click('#pc-end'); await c.waitForSelector('#modal-root.on'); await c.click('#modal-root .btns .btn-blue');
    await c.waitForSelector('#scr-result.on #pwt-qs', { timeout: 15000 });
    const tTxt = await c.$eval('#scr-result', e => e.innerText);
    check(/Right\s*1\s*\/2/i.test(tTxt) && /Wrong\s*1\s*\/2/i.test(tTxt) && /Time/.test(tTxt) && !/Estimated score|Best Score/.test(tTxt), 'End → the teacher sees the summary (Right 1/2 · Wrong 1/2 · time · no SAT score)');
    check(/Skipped \(key problem\): [A-Z]\d+/.test(await c.$eval('#pwt-skipped', e => e.innerText)), '#115 teacher summary: the Skipped line with the code');
    await shot(c, 'teacher_summary_after_end');
    await sleep(1500);
    check(await s.$('#scr-test.pwt #btn-check') !== null && !(await s.$('#scr-result.on')), 'student: nothing happens by itself (no live push)');
    if (await s.$('#scr-test .q.on .ch-row .ch')) await s.click('#scr-test .q.on .ch-row[data-l="A"] .ch'); else await s.fill('#scr-test .q.on .spr-in', '5');
    await s.click('#btn-check');
    await s.waitForSelector('#scr-result.on #pwt-ended', { timeout: 15000 });
    const sTxt = await s.$eval('#scr-result', e => e.innerText);
    check(/Your teacher ended the session/.test(sTxt) && /Right\s*1\s*\/2/i.test(sTxt) && /Your answers/i.test(sTxt) && /Fixed/.test(sTxt) && !/Estimated score/.test(sTxt), 'student: the next Check → the summary with "Your teacher ended the session." (answers, right / fixed, no SAT score)');
    check(!(await s.$('#pwt-qs th:nth-child(2)')) || !/Code/.test(await s.$eval('#pwt-qs thead', e => e.innerText)), 'no question codes for the student');
    check(/Skipped \(key problem\): Q1 · not counted/.test(await s.$eval('#pwt-skipped', e => e.innerText)) && !(await s.$('#btn-fix')), '#115 student summary: "Skipped (key problem): Q1 · not counted", no "Fix wrong answers"');
    await shot(s, 'student_summary_after_end');
    // reload case: a new session, the teacher ends it while the student's page is away
    G().fresh(); const sid2 = G().call('pwtStart', [T, 'FX-T01', ['H.B'], 'M']).session_id;
    await s.click('#res-home'); await s.waitForSelector('#pwt-go'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s);
    G().fresh(); k = keyQ(G().table('Teacher_Sessions').find(r => r.session_id === sid2).current_qid);
    await pick(k.key); await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next'); await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    G().fresh(); G().call('pwtEnd', [T, sid2]);
    await s.reload(); await s.fill('#login-code', 'FX-T01').catch(() => {}); await s.click('#login-btn').catch(() => {});
    await s.waitForSelector('#scr-result.on #pwt-ended', { timeout: 15000 });
    check(/Your teacher ended the session/.test(await s.$eval('#scr-result', e => e.innerText)), 'reload after End → the summary with "Your teacher ended the session."');
    // normal Go over: the fold works there too (kept)
    G().fresh(); const tr = G().call('teacherResult', [T, sid]); await t.evaluate(r => SMLX.renderResult(r), tr);
    await t.click('#result-body .rcell[data-qid]'); await t.waitForSelector('#scr-test.going #view-bar .fold-btn');
    await t.click('#view-bar .fold-btn'); await sleep(200);
    check(await hOf('#view-bar') <= 24 && !(await t.$('#go-live')), 'normal Go over (from a result): the top bar folds too');
    await shot(t, 'teacher_goover_folded');
    await t.click('#view-bar .fold-btn');
    // payloads
    const studentCalls = E.st.rpcLog.filter(r => /^pwt(Open|Next|Check|Status|Typing)$/.test(r.fn));
    check(!studentCalls.some(r => /"key"|"keys"|"accepted"|rationale/.test(r.res)), 'no plain key in ' + studentCalls.length + ' student session payloads');
    check(!E.st.rpcLog.some(r => /^pwt(Poll|Reveal)$/.test(r.fn)), 'no poll / reveal call at all');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

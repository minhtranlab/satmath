// #110 Practice with teacher: session create / end, scope pick (skills or Random — all skills), start level exactly, the
// Practice rule per 5 first tries, Assign next (code or skill + level), Live read on Refresh only (typing in the script cache,
// not the Sheet), tries / credit like Practice + Fix, answers = normal Responses / Tries with the session id, the end = a
// submitted set (normal result), keys never in a student payload except the open item's encoded key (#114: back again).
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';

console.log('[server]');
{
  const { makeGas } = require('./server');
  const G = makeGas(), X = G.ctx, keyOf = qid => String(X.keyList_(X.libQuestions_([qid])[0])[0]), wrongOf = (q) => q.type === 'spr' ? '999' : (keyOf(q.qid) === 'A' ? 'B' : 'A');
  const thr = f => { try { f(); return ''; } catch (e) { return String(e.message); } };
  check(/LOGIN/.test(thr(() => G.call('pwtStart', ['FX-T01', 'FX-T01', ['H.B'], 'M']))), 'a student code cannot start a session');
  check(/level/.test(thr(() => G.call('pwtStart', [T, 'FX-T01', ['H.B'], 'X']))), 'a start level is needed');
  G.fresh(); const s1 = G.call('pwtStart', [T, 'FX-T01', ['H.B'], 'H']);
  G.fresh(); const t1 = G.table('Teacher_Sessions').find(r => r.session_id === s1.session_id), set1 = G.table('Sets').find(r => r.set_id === s1.session_id);
  check(t1 && t1.status === 'live' && t1.start_level === 'H' && t1.level_now === 'H' && set1 && set1.kind === 'with_teacher' && set1.status === 'in_progress', 'start → Teacher_Sessions row (live, H) + a Sets row kind with_teacher (same id)');
  G.fresh(); const hd = G.call('homeData', ['FX-T01']);
  check(hd.pwt && hd.pwt.session_id === s1.session_id && hd.pwt.scope === 'Linear functions' && !hd.open.some(o => o.set_id === s1.session_id), 'student home: the "Practice with your teacher" card (not in Pick up)');
  G.fresh(); let o = G.call('pwtOpen', ['FX-T01', s1.session_id]);
  const lvlOf = qid => String(X.libQuestions_([qid])[0].tags.difficulty);
  check(o.questions.length === 1 && lvlOf(o.questions[0].qid) === 'H' && X.libQuestions_([o.questions[0].qid])[0].tags.skill === 'H.B', 'first question: in the scope (H.B) at exactly the start level (Hard)');
  const str = JSON.stringify(o);
  check(!/"key"|"accepted"|rationale|"keys"/.test(str) && o.fk && o.fk.qid === o.questions[0].qid && typeof o.fk.k === 'string', 'student payload: no plain key; only the open question\'s encoded key (#114: back, Check is instant)');
  G.fresh(); const again = G.call('pwtOpen', ['FX-T01', s1.session_id]);
  check(again.questions[0].qid === o.questions[0].qid, 'opening again → the same open question');
  G.fresh(); check(G.call('pwtNext', ['FX-T01', s1.session_id]).ok === false, 'Next before a try → "Answer this question first."');
  const q1 = o.questions[0];
  G.fresh(); const c1 = G.call('pwtCheck', ['FX-T01', s1.session_id, q1.qid, wrongOf(q1), 40]);
  check(c1.ok && c1.correct === false && c1.status === (q1.type === 'spr' ? 'open' : 'open') && !/"key"/.test(JSON.stringify(c1)), 'try 1 wrong → right / wrong only');
  G.fresh(); let rr = G.table('Responses').find(r => r.set_id === s1.session_id && r.qid === q1.qid);
  check(rr && String(rr.try1_correct) === '0' && String(rr.best_correct) === '0' && +rr.n_tries === 1 && rr.skill === 'H.B', 'a normal Responses row (first try wrong) with the session id');
  G.fresh(); G.call('pwtTyping', ['FX-T01', s1.session_id, q1.qid, keyOf(q1.qid)]);
  G.fresh(); const writes0 = JSON.stringify(G.table('Teacher_Sessions')) + JSON.stringify(G.table('Responses'));
  G.fresh(); const L1 = G.call('pwtLive', [T, s1.session_id]);
  check(L1.live.typing === keyOf(q1.qid) && L1.live.tries.length === 1 && L1.live.state === 'wrong' && L1.live.answered === 1 && L1.live.right === 0, 'Live: what is chosen now (cache) + tries + first try 0/1');
  check(L1.keys && L1.keys[q1.qid] && L1.questions[0].qid === q1.qid, 'Live (teacher): the same question + its key');
  G.fresh(); check(JSON.stringify(G.table('Teacher_Sessions')) + JSON.stringify(G.table('Responses')) === writes0, 'typing + Live wrote nothing to the Sheet');
  check(/LOGIN/.test(thr(() => G.call('pwtLive', ['FX-T01', s1.session_id]))), 'a student cannot read the Live view');
  G.fresh(); const c2 = G.call('pwtCheck', ['FX-T01', s1.session_id, q1.qid, keyOf(q1.qid), 12]);
  G.fresh(); rr = G.table('Responses').find(r => r.set_id === s1.session_id && r.qid === q1.qid);
  check(c2.correct && c2.status === 'fixed' && String(rr.try1_correct) === '0' && String(rr.best_correct) === '1' && G.table('Tries').filter(t => t.set_id === s1.session_id).length === 2, 'fix try right → fixed (first try stays wrong; 2 Tries rows) — like Practice + Fix');
  // Assign next by code
  const other = X.livePool_().find(r => r.skill === 'Q.B');
  G.fresh(); const as = G.call('pwtAssign', [T, s1.session_id, { code: X.questionRows_().find(r => r.qid === other.qid).code }]);
  G.fresh(); o = G.call('pwtNext', ['FX-T01', s1.session_id]);
  check(as.ok && o.questions[0].qid === other.qid && !G.table('Teacher_Sessions').find(r => r.session_id === s1.session_id).next_qid, 'Assign next (a code, another skill) → served next, then cleared (the app picks again)');
  G.fresh(); G.call('pwtCheck', ['FX-T01', s1.session_id, other.qid, keyOf(other.qid), 30]);
  G.fresh(); o = G.call('pwtNext', ['FX-T01', s1.session_id]);
  check(X.libQuestions_([o.questions[0].qid])[0].tags.skill === 'H.B', 'then the app picks inside the scope again');
  // Assign by skill + level
  G.fresh(); const as2 = G.call('pwtAssign', [T, s1.session_id, { skill: 'H.B', level: 'E' }]);
  check(as2.ok && as2.difficulty === 'E', 'Assign next (skill + level) → an Easy H.B question queued');
  // end
  G.fresh(); const en = G.call('pwtEnd', [T, s1.session_id, true]);
  G.fresh(); const setE = G.table('Sets').find(r => r.set_id === s1.session_id), tE = G.table('Teacher_Sessions').find(r => r.session_id === s1.session_id);
  check(en.submitted && setE.status === 'submitted' && +setE.n === 2 && +setE.first_try === 1 && +setE.best_score === 1 && tE.status === 'ended', 'End → set submitted (2 answered; the open one never tried is dropped), First Try 1, Best = First Try 1 (#112 only the first try counts); session ended');
  G.fresh(); const res = G.call('getResult', ['FX-T01', s1.session_id]);
  check(res.ok !== false && /Practice with teacher/.test(JSON.stringify(res)), 'the normal result screen (title "Practice with teacher")');
  G.fresh(); check(G.call('pwtOpen', ['FX-T01', s1.session_id]).ended === true && !G.call('homeData', ['FX-T01']).pwt, 'after End: the student gets "ended"; no card on the home');
  G.fresh(); const rev = G.table('Review').filter(r => r.student_code === 'FX-T01' && r.qid === q1.qid);
  check(rev.length >= 1, 'the wrong first try went to Review (like Practice)');
  // random scope + level rule
  G.fresh(); const s2 = G.call('pwtStart', [T, 'FX-T03', ['*'], 'E']);
  G.fresh(); o = G.call('pwtOpen', ['FX-T03', s2.session_id]);
  check(lvlOf(o.questions[0].qid) === 'E', 'Random — all skills: starts at exactly Easy');
  const seen = new Set([X.libQuestions_([o.questions[0].qid])[0].tags.skill]);
  let n = 0;
  while (n < 9 && o.questions) { const q = o.questions[0]; G.fresh(); G.call('pwtCheck', ['FX-T03', s2.session_id, q.qid, keyOf(q.qid), 30]); n++; G.fresh(); o = G.call('pwtNext', ['FX-T03', s2.session_id]); if (o.questions) seen.add(X.libQuestions_([o.questions[0].qid])[0].tags.skill); }
  G.fresh(); const t2 = G.table('Teacher_Sessions').find(r => r.session_id === s2.session_id);
  check(seen.size >= 2, 'Random — all skills: questions from several skills (' + [...seen].join(', ') + ')');
  check(t2.level_now === 'E' && +t2.good_streak === 1, 'Practice rule: 1 good block of 5 first tries → streak 1, still Easy (2 good blocks in a row → up)');
  { const L = G.table('Teacher_Sessions').find(r => r.session_id === s2.session_id); const tt = { _row: null, level_now: 'E', start_level: 'E', good_streak: 1 };
    const fake = { set_id: 'x' }; const rows = Array.from({ length: 10 }, () => ({ try1_correct: 1 }));
    const save = X.responsesOf_, up = X.updateRow_; X.responsesOf_ = () => rows; X.updateRow_ = () => {};
    X.pwtLevelStep_(tt, fake); const a = tt.level_now;
    rows.length = 15; rows.fill({ try1_correct: 0 }, 10); tt.level_now = 'H'; tt.good_streak = 0; X.pwtLevelStep_(tt, fake); const b = tt.level_now;
    X.responsesOf_ = save; X.updateRow_ = up;
    check(a === 'M' && b === 'M', 'Practice rule: the 2nd good block → up (E → ' + a + '); a weak block → down (H → ' + b + ')'); }
  G.fresh(); const s3 = G.call('pwtStart', [T, 'FX-T03', ['H.B'], 'M']);
  G.fresh(); check(G.table('Teacher_Sessions').find(r => r.session_id === s2.session_id).status === 'ended' && G.table('Sets').find(r => r.set_id === s2.session_id).status === 'submitted', 'starting a new session ends the old one (its answers kept as a set)');
  G.fresh(); G.call('pwtEnd', [T, s3.session_id, true]); G.fresh();
  check(G.table('Sets').find(r => r.set_id === s3.session_id).status === 'abandoned', 'a session with no answers ends as abandoned (no empty result)');
  // levels of the student not moved (like an assignment)
  check(!G.table('Levels').some(r => r.student_code === 'FX-T03' && r.last_set_id === s2.session_id && r.history && /→/.test(r.history)), 'the student\'s own Levels are not moved by a session');
}

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    console.log('[browser: teacher on one device, student on another]');
    const tp = (await E.newPage('desktop1280')), sp = (await E.newPage('ipad'));
    const t = tp.page, s = sp.page;
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="FX-T01"]');
    await t.$eval('[data-prof="FX-T01"]', e => e.click()); await t.waitForSelector('#t-p-pwt');
    check(/Practice with teacher/.test(await t.$eval('#t-p-pwt', e => e.textContent)), 'profile: "Practice with teacher" button');
    await t.click('#t-p-pwt'); await t.waitForSelector('#modal-root.on [name=sk]');
    check((await t.$$('#modal-root [name=sk]')).length === 19 && !!(await t.$('#modal-root [name=all]')) && await t.$eval('#modal-root [name=lv]', e => e.value) === 'M', 'dialog: 19 skills + "Random — all skills" + start level (Medium)');
    await shot(t, 'pwt110_start');
    await t.click('#modal-root [name=sk][value="H.B"]'); await t.selectOption('#modal-root [name=lv]', 'M');
    await t.click('#modal-root .btns .btn-blue'); await t.waitForSelector('#pc #pc-main .pc-who');
    check(/Waiting for the student/.test(await t.$eval('#t-body', e => e.innerText)) && !!(await t.$('#pc-ref')) && !!(await t.$('#pc-asg')) && !!(await t.$('#pc-end')), 'Start → Control: waiting for the student (Refresh · Assign next · End)');
    // student
    await H.login(s, E.url, 'FX-T01'); await s.waitForSelector('#pwt-card');
    check(/Practice with your teacher/i.test(await s.$eval('#pwt-card', e => e.innerText)) && /Linear functions/i.test(await s.$eval('#pwt-card', e => e.innerText)), 'student home: the card at the top (scope shown)');
    await shot(s, 'pwt110_student_home');
    await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s); await sleep(300);
    check(await s.$eval('#tool-pen', e => getComputedStyle(e).display !== 'none') && !(await s.$eval('#tool-notes', e => getComputedStyle(e).display !== 'none')), 'student screen: one question + Check; the pen is there (Notes stay the teacher\'s)');
    const q1 = await s.$eval('#scr-test .q.on', e => e.getAttribute('data-qid') || e.id);
    const sid = G().table('Teacher_Sessions').slice(-1)[0].session_id;
    G().fresh(); const cur = G().table('Teacher_Sessions').find(r => r.session_id === sid).current_qid;
    const qq = G().ctx.libQuestions_([cur])[0], key = String(G().ctx.keyList_(qq)[0]), mcq = (qq.type || 'mcq') === 'mcq';
    const wrong = mcq ? (key === 'A' ? 'B' : 'A') : '999';
    if (mcq) { await s.click('#scr-test .q.on .ch-row[data-l="' + wrong + '"] .ch'); } else { await s.fill('#scr-test .q.on .spr-in', wrong); }
    await sleep(1400);                                                       // the typing goes to the cache (≤ once a second)
    await s.click('#btn-check'); await s.waitForFunction(() => /Not yet/.test(document.querySelector('#view-bar').innerText));
    check(/✗ Not yet/.test(await s.$eval('#view-bar', e => e.innerText)) && !(await s.$('#btn-pwt-next')), 'wrong → "✗ Not yet", no Next yet (#112: right first)');
    await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    // teacher: Control (this laptop) + Present (another tab / the iPad)
    await t.click('#pc-ref'); await t.waitForSelector('#pc-stat');
    const live = await t.$eval('#pc-main', e => e.innerText);
    check(/Test Student/.test(live) && /First try 0\/1/.test(live) && new RegExp('Tries: ' + wrong).test(live) && /wrong/.test(live), 'Control Refresh → "First try 0/1" + tries (' + wrong + ' ✗)');
    check(new RegExp(key).test(await t.$eval('#pc-key .go-key', e => e.innerText)), 'Control: the key (teacher only)');
    const p2 = (await E.newPage('ipad')).page;
    await H.login(p2, E.url, T); await p2.waitForSelector('[data-prof="FX-T01"]'); await p2.$eval('[data-prof="FX-T01"]', e => e.click());
    await p2.waitForSelector('#t-p-pres'); await p2.click('#t-p-pres'); await p2.waitForSelector('#scr-test.going.present #gl-ref'); await waitMath(p2);
    check(!(await p2.$('#go-stu')) && !!(await p2.$('#go-show')) && !(await p2.$('.go-key')), 'Present: Show answer, no key on screen, no "Student\'s answer"');
    await p2.click('#go-show'); await p2.waitForSelector('.go-key');
    check(new RegExp(key).test(await p2.$eval('.go-key', e => e.innerText)), 'Present: Show answer → the key');
    check(!(await s.$('.go-key')) && !(await s.$('.rv-key')), 'nothing on the student\'s screen');
    await shot(t, 'pwt110_live');
    // the student fixes it, the teacher sees it on Refresh only
    if (mcq) { await s.click('#scr-test .q.on .ch-row[data-l="' + key + '"] .ch'); } else { await s.fill('#scr-test .q.on .spr-in', key); }
    await s.click('#btn-check'); await s.waitForFunction(() => /Fixed/.test(document.querySelector('#view-bar').innerText));
    await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    check(!/fixed/.test(await t.$eval('#pc-main', e => e.innerText)), 'Control unchanged until Refresh (no polling)');
    await t.click('#pc-ref'); await t.waitForFunction(() => /fixed/.test(document.querySelector('#pc-main').innerText));
    check(/fixed ✓/.test(await t.$eval('#pc-stat', e => e.innerText)), 'Refresh → "fixed ✓"');
    // Assign next
    const other = G().ctx.livePool_().find(r => r.skill === 'Q.B'), oc = G().ctx.questionRows_().find(r => r.qid === other.qid).code;
    await t.click('#pc-asg'); await t.waitForSelector('#modal-root.on [name=code]');
    await t.fill('#modal-root [name=code]', oc); await t.click('#modal-root .btns .btn-blue');
    await t.waitForFunction(c => document.querySelector('#pc-main') && document.querySelector('#pc-main').innerText.indexOf('Next: ' + c) >= 0, oc);
    check(true, 'Assign next (code ' + oc + ') → "Next: ' + oc + '" on Control');
    await s.waitForFunction(q => window.SMLX && SMLX.pre() && SMLX.pre().qid === q, other.qid, { timeout: 10000 });   // #138 the page sees the teacher's change within ~3 s and peeks again
    await s.click('#btn-pwt-next'); await s.waitForFunction(q => { const b = document.querySelector('#scr-test .q.on'); return b && document.querySelector('#btn-check'); });
    G().fresh();
    check(G().table('Teacher_Sessions').find(r => r.session_id === sid).current_qid === other.qid, 'student Next → the assigned question');
    await shot(s, 'pwt110_student_q');
    await t.click('#pc-ref'); await t.waitForFunction(c => document.querySelector('#pc-stat') && document.querySelector('#pc-stat').innerText.indexOf(c) >= 0, oc, { timeout: 8000 }).catch(() => {});
    check(new RegExp(oc).test(await t.$eval('#pc-stat', e => e.innerText)), 'Control Refresh → the new question');
    await p2.click('#gl-ref'); await p2.waitForFunction(() => /Q2/.test(document.querySelector('#view-bar').innerText), null, { timeout: 8000 }).catch(() => {});
    check(/Q2/.test(await p2.$eval('#view-bar', e => e.innerText)) && !new RegExp(oc).test(await p2.$eval('#view-bar', e => e.innerText)), 'Present Refresh → Q2 (no code on the shared screen)');
    // End
    await t.click('#pc-end'); await t.waitForSelector('#modal-root.on'); await t.click('#modal-root .btns .btn-blue'); await H.endNowIfEnding(t);
    await t.waitForSelector('#scr-result.on', { timeout: 15000 });
    check(/Practice with teacher/.test(await t.$eval('#scr-result', e => e.innerText)), 'End → the teacher sees the normal result screen');
    await shot(t, 'pwt110_result');
    await s.click('#btn-check').catch(() => {});
    if (await s.$('#scr-test .q.on .ch-row .ch')) { await s.click('#scr-test .q.on .ch-row .ch'); await s.click('#btn-check').catch(() => {}); }
    await s.waitForSelector('#scr-result.on', { timeout: 15000 }).catch(() => {});
    check(await s.$('#scr-result.on') !== null, 'the student\'s next action → their result screen');
    // payloads
    const studentCalls = E.st.rpcLog.filter(r => /^pwt(Open|Next|Check|Typing)$/.test(r.fn));
    check(studentCalls.length >= 4 && !studentCalls.some(r => /"key"|"accepted"|"keys"/.test(r.res)), 'no key in ' + studentCalls.length + ' student session payloads');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

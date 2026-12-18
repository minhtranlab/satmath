// #138 Practice with teacher, batch B from Math Gym (MSB #215 / #239 / #216 3A):
//  1. Session length (Unlimited · 5 · 10 · 20): "k / N" on the bar; after the N-th question the session ends by itself → summary.
//  2. Next at once during the save: the shown peek is HELD by the server (never swapped); a teacher change to Up next is seen
//     within ~3 s (plan stamp) and the page peeks again; Perf_Log (page Next ms + server ms + lock wait), Control "Next took X s".
//  3. End = the student finishes the question in progress, then the summary ("Ending — …" on Control / Present); End on Present
//     (tap twice); Present ⇄ Control follow each other (BroadcastChannel; pwtState cache ping across devices).
//  4. In-session board: earlier questions with the student's own answers (read only, no key), ⚑ Mark → Control / summary / go-over.
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
const NOKEY = /"(key|keys|accepted|key_data|rationale|rationale_html|explanation)"\s*:/;
(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    const row = (tab, sid) => { G().fresh(); return G().table(tab).find(r => (r.session_id || r.set_id) === sid); };
    const keyQ = qid => { const qq = G().ctx.libQuestions_([qid])[0]; return { key: String(G().ctx.keyList_(qq)[0]), mcq: (qq.type || 'mcq') === 'mcq' }; };
    const wrongOf = k => k.mcq ? (k.key === 'A' ? 'B' : 'A') : '99999';
    const call = (fn, args) => { G().fresh(); return G().call(fn, args); };
    const right = (S, sid, q) => call('pwtCheck', [S, sid, q, keyQ(q).key, 30]);
    const freeQid = (sid, not) => { G().fresh(); const used = String(row('Sets', sid).qids || '').split(',');
      return G().ctx.livePool_().map(r => String(r.qid)).find(q => used.indexOf(q) < 0 && not.indexOf(q) < 0 && keyQ(q).mcq); };

    console.log('[1 session length]');
    const S1 = call('createStudent', [T, 'Length Kid (test)', []]).student_code;
    const st1 = call('pwtStart', [T, S1, ['*'], 'M', 5]);
    check(st1.n_max === 5 && Number(row('Teacher_Sessions', st1.session_id).n_max) === 5, 'start with Session length 5 → n_max = 5 on the session');
    const sid1 = st1.session_id;
    let o = call('pwtOpen', [S1, sid1]); let q = o.questions[0].qid;
    check(o.pwt.n_max === 5 && o.pwt.n === 1 && o.pwt.last === false, 'the open question: k = 1, N = 5, not the last');
    for (let i = 1; i < 5; i++) { right(S1, sid1, q); const n = call('pwtNext', [S1, sid1, q]); q = n.questions[0].qid; check(n.pwt.n === i + 1 && n.pwt.n_max === 5, 'Next → question ' + (i + 1) + ' / 5'); }
    check(call('pwtPeek', [S1, sid1, q]).ok === false, 'on question 5 / 5: no peek (nothing after it)');
    const c5 = call('pwtCheck', [S1, sid1, q, wrongOf(keyQ(q)), 20]);
    check(c5.last === true && c5.ending === false, 'a try on 5 / 5 says "last" (Next = Finish)');
    check(call('pwtNext', [S1, sid1, q]).ok === false, 'Next before the right answer → refused (the student finishes the question)');
    right(S1, sid1, q); const e5 = call('pwtNext', [S1, sid1, q]);
    check(e5.ended === true && e5.done_all === true && e5.by_teacher === false && e5.submitted === true, 'right on 5 / 5 → Next ends the session by itself (done_all) → summary');
    check(row('Teacher_Sessions', sid1).status === 'ended' && Number(row('Sets', sid1).n) === 5 && row('Sets', sid1).status === 'submitted', 'session ended · the set submitted with 5 questions');
    const S1b = call('createStudent', [T, 'Unlimited Kid (test)', []]).student_code;
    const st1b = call('pwtStart', [T, S1b, ['*'], 'M', 0]); const o1b = call('pwtOpen', [S1b, st1b.session_id]);
    check(!o1b.pwt.n_max && !row('Teacher_Sessions', st1b.session_id).n_max, 'Unlimited → no n_max');
    check(call('pwtStart', [T, S1b, ['*'], 'M', 7]).n_max === 0, 'only 5 / 10 / 20 are taken (7 → unlimited)');

    console.log('[3 End = finish the question in progress]');
    const S3 = call('createStudent', [T, 'End Kid (test)', []]).student_code;
    const sid3 = call('pwtStart', [T, S3, ['*'], 'M']).session_id;
    o = call('pwtOpen', [S3, sid3]); const q31 = o.questions[0].qid; right(S3, sid3, q31);
    const n32 = call('pwtNext', [S3, sid3, q31]); const q32 = n32.questions[0].qid;
    check(call('pwtState', [T, sid3]).st === 'open', 'pwtState (cache only) = open');
    const en = call('pwtEnd', [T, sid3]);
    check(en.ending === true && !en.submitted && row('Teacher_Sessions', sid3).status === 'live' && !!row('Teacher_Sessions', sid3).end_req, 'End while the student is on Q2 → "ending" (still live, end_req set)');
    check(call('pwtState', [T, sid3]).st === 'ending', 'pwtState → ending (Present / Control follow)');
    const lv = call('pwtLive', [T, sid3, 'control', []]); const lp = call('pwtLive', [T, sid3, 'present', []]);
    check(lv.live.ending === true && lp.live.ending === true && !(lv.live.upnext || []).length, 'Control + Present: ending; Up next dropped');
    check(call('pwtPeek', [S3, sid3, q32]).ok === false, 'no peek while ending (no new question)');
    const c32 = call('pwtCheck', [S3, sid3, q32, wrongOf(keyQ(q32)), 20]);
    check(c32.ok && c32.last === true && c32.ending === true, 'the student keeps working: a wrong try is saved, "last" → Finish');
    right(S3, sid3, q32); const e32 = call('pwtNext', [S3, sid3, q32]);
    check(e32.ended && e32.by_teacher === true && e32.submitted === true && row('Teacher_Sessions', sid3).status === 'ended', 'right → Finish → the session ends → summary (2 questions, no third)');
    check(String(row('Sets', sid3).qids).split(',').length === 2 && call('pwtState', [T, sid3]).st === 'ended', 'no new question was served · pwtState = ended');
    // End when the open question is already finished → ends at once
    const sid4 = call('pwtStart', [T, S3, ['*'], 'M']).session_id; o = call('pwtOpen', [S3, sid4]); right(S3, sid4, o.questions[0].qid);
    const en4 = call('pwtEnd', [T, sid4]);
    check(!en4.ending && en4.submitted === true && row('Teacher_Sessions', sid4).status === 'ended', 'End when the question on screen is finished → ends at once');
    // End now
    const sid5 = call('pwtStart', [T, S3, ['*'], 'M']).session_id; o = call('pwtOpen', [S3, sid5]);
    call('pwtEnd', [T, sid5]); const en5 = call('pwtEnd', [T, sid5, true]);
    check(!en5.ending && row('Teacher_Sessions', sid5).status === 'ended', 'Control "End now" (while ending) → ended at once');
    const o5 = call('pwtCheck', [S3, sid5, o.questions[0].qid, 'A', 10]);
    check(o5.ended === true, 'the student\'s next action → ended');

    console.log('[2 Next during the save · plan stamp · Perf_Log]');
    const S2 = call('createStudent', [T, 'Hold Kid (test)', []]).student_code;
    const sid2 = call('pwtStart', [T, S2, ['*'], 'M']).session_id;
    o = call('pwtOpen', [S2, sid2]); const q21 = o.questions[0].qid; right(S2, sid2, q21);
    const pk = call('pwtPeek', [S2, sid2, q21]);
    check(pk.ok && typeof pk.pv === 'number', 'peek carries the plan stamp (pv)');
    await sleep(5);
    const X = freeQid(sid2, [pk.qid]); call('pwtAssign', [T, sid2, { code: X }]);
    check(call('pwtPlanV', [S2, sid2]).v > pk.pv, 'Assign next → the plan stamp is newer than the peek (the page peeks again within 3 s)');
    const n22 = call('pwtNext', [S2, sid2, q21, pk.qid]);
    check(n22.same === true && row('Teacher_Sessions', sid2).current_qid === pk.qid, 'Next with the SHOWN peek → the server holds it ("same", never swapped)');
    check(row('Teacher_Sessions', sid2).next_qid === X, 'the teacher\'s assigned question stays next');
    right(S2, sid2, pk.qid); const n23 = call('pwtNext', [S2, sid2, pk.qid]);
    check(n23.questions[0].qid === X, '… and comes right after');
    // Perf_Log: rows gather in the cache, written 25 at a time inside a lock
    for (let i = 0; i < 30; i++) call('pwtPerfNote', [S2, sid2, { ms: 300 + i, key_ms: 900, path: 'peek' }]);
    right(S2, sid2, X);                                                  // a call that holds the lock → the buffer is written
    G().fresh(); const pl = G().table('Perf_Log');
    check(pl.length >= 25 && pl.some(r => r.fn === 'next' && r.role === 'page' && /^peek/.test(r.path)) && pl.some(r => r.fn === 'pwtCheck' && r.role === 'server' && r.lock_ms !== ''), 'Perf_Log: page Next ms + path, server ms + lock wait (' + pl.length + ' rows)');
    const plTxt = JSON.stringify(pl), names = G().table('Students').map(r => String(r.name)).filter(Boolean);
    check(!names.some(n => plTxt.indexOf(n) >= 0) && !/"(answer|try1_answer|qid)"/.test(plTxt), 'Perf_Log: timing only (no names, no answers, no questions)');
    check(Object.keys(pl[0]).filter(k => k[0] !== '_').join(',') === 'date,role,fn,ms,lock_ms,path,session', 'Perf_Log columns: date, role, fn, ms, lock_ms, path, session');
    const lc = call('pwtLive', [T, sid2, 'control', []]);
    check(lc.live.next_perf && lc.live.next_perf.ms === 329 && lc.live.next_perf.path === 'peek', 'Control: the student\'s last Next (ms, path) → "Next took X s"');
    // the cap: 5 000 rows kept
    G().fresh(); G().ctx.perfWrite_(Array.from({ length: 5600 }, (_, i) => ({ date: 'x', role: 'server', fn: 'cap', ms: i, lock_ms: 0, path: '', session: '' })));
    G().fresh(); check(G().table('Perf_Log').length === 5000, 'Perf_Log over 5 500 rows → the last 5 000 are kept');

    console.log('[4 board · ⚑ Mark]');
    const S4 = call('createStudent', [T, 'Board Kid (test)', []]).student_code;
    const sid6 = call('pwtStart', [T, S4, ['*'], 'M']).session_id;
    o = call('pwtOpen', [S4, sid6]); const b1 = o.questions[0].qid;
    const w1 = wrongOf(keyQ(b1)); call('pwtCheck', [S4, sid6, b1, w1, 20]); right(S4, sid6, b1);
    const b2 = call('pwtNext', [S4, sid6, b1]).questions[0].qid; right(S4, sid6, b2);
    const b3 = call('pwtNext', [S4, sid6, b2]).questions[0].qid;
    const bd = call('pwtBoard', [S4, sid6]);
    check(bd.list.length === 3 && bd.list[0].status === 'fixed' && bd.list[1].status === 'right' && bd.list[2].now === true && bd.list[2].status === 'open', 'board: Q1 fixed, Q2 right, Q3 = on screen');
    const at1 = call('pwtBoardAt', [S4, sid6, b1]);
    check(at1.tries.length === 2 && at1.tries[0].a.toUpperCase() === w1.toUpperCase() && at1.tries[0].ok === false && at1.tries[1].ok === true, 'look back at Q1: the student\'s own tries (wrong, then right)');
    check(!NOKEY.test(JSON.stringify(at1)) && !NOKEY.test(JSON.stringify(bd)), 'board answers: no key, no explanation');
    check(call('pwtMarkQ', [S4, sid6, b3, true]).ok === false, '⚑ on a question not tried yet → "Try this question first."');
    const mk = call('pwtMarkQ', [S4, sid6, b1, true]);
    check(mk.ok && mk.no === 1 && G().table('Responses').find(r => r.set_id === sid6 && r.qid === b1).marked === 'Yes', '⚑ Mark Q1 → Responses.marked = Yes');
    check(call('pwtBoard', [S4, sid6]).list[0].marked === true, 'the board shows the ⚑');
    const lm = call('pwtLive', [T, sid6, 'control', []]);
    check(JSON.stringify(lm.live.marked) === '[1]', 'Control: "⚑ Marked: Q1"');
    call('pwtMarkQ', [S4, sid6, b2, true]); call('pwtMarkQ', [S4, sid6, b2, false]);
    check(JSON.stringify(call('pwtLive', [T, sid6, 'control', []]).live.marked) === '[1]', '⚑ off again → gone from Control');
    right(S4, sid6, b3); call('pwtEnd', [T, sid6]);
    const tr = call('teacherResult', [T, sid6]); const cells = tr.review[0].questions;
    check(cells.find(x => x.qid === b1).m === 1 && !cells.find(x => x.qid === b2).m, 'session summary: ⚑ on Q1 only');
    const cv = call('classView', [T, 'st:' + S4, 'd30']); const gr = cv.rows.find(r => r.qid === b1);
    check(gr && gr.students.some(x => x.marked === true) && !cv.rows.find(r => r.qid === b2).students.some(x => x.marked), 'What to go over: the student row of Q1 carries ⚑ (marked)');

    // ---------- browser ----------
    console.log('[browser]');
    const SC = call('createStudent', [T, 'Present Kid (test)', []]).student_code;
    const sid = call('pwtStart', [T, SC, ['*'], 'M', 5]).session_id;
    const s = (await E.newPage('ipad')).page; let errs = 0; s.on('pageerror', e => { errs++; console.error('student', e.message); });
    await H.login(s, E.url, SC); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s);
    const onQ = () => s.$eval('#scr-test .q.on', e => e.getAttribute('data-qid'));
    const waitPre = async after => s.waitForFunction(a => window.SMLX && SMLX.pre() && SMLX.pre().after === a, after, { timeout: 10000 });
    const answerRight = async () => { const qq = await onQ(), kk = keyQ(qq);
      if (kk.mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + kk.key + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', kk.key);
      await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next'); await s.waitForFunction(() => SMLX.WQ.list.length === 0); };
    check(/^1 \/ 5$/.test(await s.$eval('#pwt-kn', e => e.textContent.trim())), 'student bar: "1 / 5"');
    // a wrong try first (for the board), then right
    let Q = await onQ(); const k1 = keyQ(Q);
    if (k1.mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + wrongOf(k1) + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', wrongOf(k1));
    await s.click('#btn-check'); await s.waitForFunction(() => SMLX.WQ.list.length === 0);
    await answerRight(); await waitPre(Q);
    // Next while the save is still on its way (slow network): the peek at once; the server holds it
    const pre1 = await s.evaluate(() => SMLX.pre());
    E.st.latency = 2500;
    const Q2b = Q;
    await s.evaluate(() => { const b = document.querySelector('#btn-pwt-next'); b.click(); });
    await s.waitForFunction(pq => { const on = document.querySelector('#scr-test .q.on'); return on && on.getAttribute('data-qid') === pq; }, pre1.qid, { timeout: 1500 });
    check(true, 'Next with a 2.5 s server → the next question is on screen at once (from the peek)');
    await s.waitForFunction(() => { const c = document.querySelector('#btn-check'); return c && !c.disabled && c.textContent === 'Check'; }, null, { timeout: 20000 });
    E.st.latency = 0;
    check(row('Teacher_Sessions', sid).current_qid === pre1.qid, 'the server holds the shown question');
    const pt = await s.evaluate(() => SMLX.pwtT());
    check(pt && pt.show < 400 && pt.swap === false, 'shown in ' + pt.show + ' ms, ready (key) after ' + pt.key + ' ms, no swap');
    check(/^2 \/ 5$/.test(await s.$eval('#pwt-kn', e => e.textContent.trim())), 'student bar: "2 / 5"');
    await sleep(500);
    check(E.st.rpcLog.some(r => r.fn === 'pwtPerfNote'), 'the page sent its Next time (Perf_Log)');
    // the teacher changes Up next → the page peeks again within ~3 s
    Q = await onQ(); await answerRight(); await waitPre(Q);
    const pa = await s.evaluate(() => SMLX.pre()); const X3 = freeQid(sid, [pa.qid]);
    call('pwtAssign', [T, sid, { code: X3 }]);
    const tw = Date.now();
    await s.waitForFunction(x => SMLX.pre() && SMLX.pre().qid === x, X3, { timeout: 8000 });
    check(Date.now() - tw < 4500, 'teacher Assign next → the page sees it and peeks again in ' + (Date.now() - tw) + ' ms');
    await s.click('#btn-pwt-next'); await s.waitForFunction(x => document.querySelector('#scr-test .q.on').getAttribute('data-qid') === x, X3);
    await s.waitForFunction(() => { const c = document.querySelector('#btn-check'); return c && !c.disabled; }, null, { timeout: 10000 });
    check(row('Teacher_Sessions', sid).current_qid === X3, 'Next → the teacher\'s question (no swap needed)');
    // the board + ⚑
    await s.click('#pwt-bd'); await s.waitForSelector('#pwt-board .pb-n'); await s.waitForSelector('#pb-q .pb-st'); await waitMath(s);
    const sq = await s.$$eval('#pwt-board .pb-n', bs => bs.map(b => b.className.replace('pb-n', '').trim()));
    check(sq.length === 3 && /fixed/.test(sq[0]) && /right/.test(sq[1]) && /now/.test(sq[2]), 'board: numbered squares (Q1 fixed, Q2 right, Q3 now): ' + sq.join(' | '));
    check(/Q2/.test(await s.$eval('#pwt-board .pb-lab', e => e.textContent)), 'the board opens on the question before');
    await s.click('#pb-prev'); await s.waitForFunction(() => /Q1/.test(document.querySelector('#pwt-board .pb-lab').textContent) && document.querySelector('#pb-q .pb-st'));
    const at = await s.$eval('#pb-q', e => ({ t: e.innerText, no: e.querySelectorAll('.pb-ch.no').length, ok: e.querySelectorAll('.pb-ch.ok').length }));
    check(k1.mcq ? at.no === 1 && at.ok === 1 && /Fixed/.test(at.t) : /Your answers/.test(at.t), 'look back at Q1: own wrong try crossed out, the right one ✓ (read only)');
    await s.click('#pb-mark'); await s.waitForFunction(() => document.querySelector('#pb-mark').classList.contains('on'));
    await s.waitForFunction(() => SMLX.WQ.list.length === 0); await sleep(600);
    G().fresh(); check(G().table('Responses').find(r => r.set_id === sid && r.qid === Q2b).marked === 'Yes', '⚑ Mark on the board → saved');
    await shot(s, 'pwt138_board_ipad');
    const bodyLeak = await s.evaluate(() => JSON.stringify(window.SMLX && SMLX.pre ? SMLX.pre() : null));
    check(!NOKEY.test(bodyLeak), 'the page memory has no key');
    await s.click('#pb-back'); await s.waitForFunction(() => document.querySelector('#pwt-board').hidden);
    check(await s.$eval('#scr-test .q.on', e => !!e) && !!(await s.$('#btn-check')), 'Back → the question on screen, as it was');

    // Control (phone) + Present (iPad): same browser → follow each other; End on Present (tap twice) → ending; the student finishes
    const pc = await E.newPage('phone'); const ct = pc.page; ct.on('pageerror', e => { errs++; console.error('control', e.message); });
    await H.login(ct, E.url, T); await ct.waitForSelector('[data-prof="' + SC + '"]'); await ct.$eval('[data-prof="' + SC + '"]', e => e.click());
    await ct.waitForSelector('#t-p-ctl'); await ct.click('#t-p-ctl'); await ct.waitForSelector('#pc-stat', { timeout: 20000 });
    const ctl = await ct.$eval('#pc-main', e => e.innerText);
    check(/Question 3 \/ 5/.test(ctl) && /⚑ Marked: Q1/.test(ctl) && /Next took/.test(ctl), 'Control (phone): "Question 3 / 5", "⚑ Marked: Q1", "Next took X s"');
    await shot(ct, 'pwt138_control_phone');
    const pr = await pc.ctx.newPage(); pr.on('pageerror', e => { errs++; console.error('present', e.message); });   // the same browser as Control (BroadcastChannel)
    await pr.setViewportSize({ width: 1180, height: 820 });
    await H.login(pr, E.url, T); await pr.waitForSelector('[data-prof="' + SC + '"]'); await pr.$eval('[data-prof="' + SC + '"]', e => e.click());
    await pr.waitForSelector('#t-p-pres'); await pr.click('#t-p-pres'); await pr.waitForSelector('#pv-end', { timeout: 20000 }); await waitMath(pr);
    await shot(pr, 'pwt138_present_ipad');
    await pr.click('#pv-end');
    check(/Tap again/.test(await pr.$eval('#pv-end', e => e.textContent)) && row('Teacher_Sessions', sid).status === 'live' && !row('Teacher_Sessions', sid).end_req, 'Present End: the first tap only arms it ("Tap again to end")');
    await pr.click('#pv-end');
    await pr.waitForSelector('#pv-ending', { timeout: 15000 });
    check(!!row('Teacher_Sessions', sid).end_req, 'second tap → ending (the student finishes the open question)');
    await ct.waitForSelector('#pc-ending', { timeout: 6000 });
    check(true, 'Control (same browser) follows at once: "Ending — student is finishing the last question"');
    await shot(pr, 'pwt138_present_ending_ipad'); await shot(ct, 'pwt138_control_ending_phone');
    const ct2 = (await E.newPage('desktop1280')).page;                    // another device: hears it from the 5-s ping
    await H.login(ct2, E.url, T); await ct2.waitForSelector('[data-prof="' + SC + '"]'); await ct2.$eval('[data-prof="' + SC + '"]', e => e.click());
    await ct2.waitForSelector('#t-p-ctl'); await ct2.click('#t-p-ctl'); await ct2.waitForSelector('#pc-ending', { timeout: 20000 });
    // the student finishes the question → Finish → summary
    Q = await onQ(); const kk = keyQ(Q);
    if (kk.mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + kk.key + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', kk.key);
    await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next');
    await s.waitForFunction(() => /Finish/.test(document.querySelector('#btn-pwt-next').textContent), null, { timeout: 10000 });
    check(true, 'the student\'s button says Finish (no new question after this one)');
    await s.waitForFunction(() => SMLX.WQ.list.length === 0);
    await s.click('#btn-pwt-next'); await s.waitForSelector('#pwt-ended', { timeout: 15000 });
    check(/Your teacher ended the session/.test(await s.$eval('#pwt-ended', e => e.textContent)) && String(row('Sets', sid).qids).split(',').length === 3, 'Finish → the summary ("Your teacher ended the session."), 3 questions');
    const marks = await s.$$eval('.rcell .rm', x => x.length);
    check(marks === 1, 'the summary shows ⚑ on the marked question');
    await shot(s, 'pwt138_student_summary_ipad');
    // across devices: a Control on another browser context hears "ended" from the 5-s ping
    await ct2.waitForFunction(() => !document.querySelector('#pc-ending'), null, { timeout: 12000 });
    check(!(await ct2.$('#pc-ending')), 'Control on another device → the end shows by itself within 5 s (pwtState ping)');
    check(E.st.rpcLog.filter(r => r.fn === 'pwtState').length >= 1 && E.st.rpcLog.filter(r => r.fn === 'pwtState').every(r => !/qid|answer|name/.test(r.res)), 'the ping answer is tiny: state + stamp only');
    check(errs === 0, 'no page errors (' + errs + ')');
  } catch (e) { check(false, 'exception: ' + (e && e.stack || e)); }
  finally { await E.close(); process.exit(H.summary() ? 1 : 0); }
})();

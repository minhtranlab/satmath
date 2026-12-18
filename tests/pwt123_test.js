// #123 Practice with teacher: seamless Next. While the student works on question N the page fetches the planned next
// question's CONTENT (pwtPeek: no key, no explanation, read-only, once per question) and preloads its images. Next shows
// it at once; pwtNext (lock, #117 rules) confirms it and sends the ENCODED key of the now open question only — Check
// shows "Check …" until it arrives. A teacher change after the prefetch → the server's question wins (swap + a note if
// the student had started). End / Skip / a stale page: the server wins. No polling.
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
const NOKEY = /"(key|keys|accepted|key_data|rationale|rationale_html|explanation|fk)"\s*:/;
(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    const row = (tab, sid) => { G().fresh(); return G().table(tab).find(r => (r.session_id || r.set_id) === sid); };
    const keyQ = qid => { const qq = G().ctx.libQuestions_([qid])[0]; return { key: String(G().ctx.keyList_(qq)[0]), mcq: (qq.type || 'mcq') === 'mcq' }; };
    const wrongOf = k => k.mcq ? (k.key === 'A' ? 'B' : 'A') : '99999';
    const freeQid = (sid, not) => { G().fresh(); const used = String(row('Sets', sid).qids || '').split(',');
      return G().ctx.livePool_().map(r => String(r.qid)).find(q => used.indexOf(q) < 0 && not.indexOf(q) < 0 && keyQ(q).mcq); };

    // ---------- server ----------
    G().fresh(); const S2 = G().call('createStudent', [T, 'Peek Server (test)', []]).student_code;
    G().fresh(); const sid2 = G().call('pwtStart', [T, S2, ['*'], 'M']).session_id;
    G().fresh(); const o = G().call('pwtOpen', [S2, sid2]); const q1 = o.questions[0].qid;
    const snap = () => JSON.stringify([row('Teacher_Sessions', sid2), row('Sets', sid2), G().table('Responses').length]);
    const b0 = snap();
    G().fresh(); const pk = G().call('pwtPeek', [S2, sid2, q1]);
    const plan0 = JSON.parse(row('Teacher_Sessions', sid2).plan || '[]');
    check(pk.ok && pk.after === q1 && pk.qid === (plan0[0] || {}).qid && pk.question && pk.question.qid === pk.qid, 'peek → the planned next question (Up next #1), after the open one');
    check(!NOKEY.test(JSON.stringify(pk)), 'peek: content only — no key, no accepted list, no explanation, no encoded key');
    check(Array.isArray(pk.question.choices) || pk.question.type === 'spr', 'peek: stem + choices (or the grid-in flag)');
    check(snap() === b0, 'peek writes nothing (Teacher_Sessions, Sets, Responses unchanged)');
    G().fresh(); check(G().call('pwtPeek', [S2, sid2, 'NOT-THIS']).ok === false, 'peek for a question that is not the open one → nothing');
    G().fresh(); check(G().call('pwtNext', [S2, sid2, q1, pk.qid]).ok === false, 'Next before the right answer → refused (even with the prefetched id)');
    let k = keyQ(q1); G().fresh(); G().call('pwtCheck', [S2, sid2, q1, k.key, 20]);
    G().fresh(); const n1 = G().call('pwtNext', [S2, sid2, q1, pk.qid]);
    check(n1.ok && n1.same === true && n1.fk && n1.fk.qid === pk.qid && typeof n1.fk.k === 'string', 'Next with the prefetched id → "same" + the ENCODED key of that question');
    check(!n1.questions && !/"(stem|stem_html|choices|figures)"/.test(JSON.stringify(n1)) && !/"(key|accepted|rationale|rationale_html)"\s*:/.test(JSON.stringify(n1)), 'the "same" answer has no content again and no plain key');
    check(n1.q && n1.q.display_no === 2 && n1.q.label === 'Q2' && n1.pwt.answered === 1, 'the "same" answer: Q2, counts');
    check(n1.t && ['lock', 'read', 'pick', 'plan', 'write', 'replan', 'payload', 'total'].every(x => typeof n1.t[x] === 'number'), 'server timings returned (lock, read, pick: plan / write / replan, payload, total)');
    check(row('Teacher_Sessions', sid2).current_qid === pk.qid && String(row('Sets', sid2).qids).split(',').indexOf(pk.qid) === 1, 'the server opened the prefetched question (current_qid, Sets qids)');
    // a teacher change after the prefetch → the teacher's question
    const q2 = pk.qid; k = keyQ(q2); G().fresh(); G().call('pwtCheck', [S2, sid2, q2, k.key, 20]);
    G().fresh(); const pk2 = G().call('pwtPeek', [S2, sid2, q2]);
    const X = freeQid(sid2, [pk2.qid]); G().fresh(); G().call('pwtAssign', [T, sid2, { code: X }]);
    G().fresh(); const n2 = G().call('pwtNext', [S2, sid2, q2, pk2.qid]);
    check(n2.ok && n2.same === true && n2.fk && n2.fk.qid === pk2.qid, '#138: teacher Assign next after the prefetch, the page already shows the peek → the server HOLDS the shown question (never swapped)');
    // a stale page (another tab moved on) → told, the current question
    G().fresh(); const st = G().call('pwtNext', [S2, sid2, q1, pk.qid]);
    check(st.stale === true && st.questions[0].qid === pk2.qid, 'a stale page (on an old question) → "stale" + the open question (#117)');
    k = keyQ(pk2.qid); G().fresh(); G().call('pwtCheck', [S2, sid2, pk2.qid, k.key, 20]);
    G().fresh(); const n2b = G().call('pwtNext', [S2, sid2, pk2.qid]);
    check(n2b.questions && n2b.questions[0].qid === X, '… the teacher\'s question comes next');
    // the teacher ends → the server wins
    k = keyQ(X); G().fresh(); G().call('pwtCheck', [S2, sid2, X, k.key, 20]);
    G().fresh(); const pk3 = G().call('pwtPeek', [S2, sid2, X]); G().fresh(); G().call('pwtEnd', [T, sid2, true]);
    G().fresh(); const n3 = G().call('pwtNext', [S2, sid2, X, pk3.qid]);
    check(n3.ended === true && !n3.fk, 'the teacher ended after the prefetch → Next says ended (no key)');
    G().fresh(); check(G().call('pwtPeek', [S2, sid2, X]).ok === false, 'peek after the end → nothing');

    // the level moved after the plan was saved (a first try changes it; the plan is re-made only at Next) → the peek follows the new level
    G().fresh(); const S3 = G().call('createStudent', [T, 'Peek Level (test)', []]).student_code;
    G().fresh(); const sid3 = G().call('pwtStart', [T, S3, ['*'], 'M']).session_id;
    G().fresh(); const o3 = G().call('pwtOpen', [S3, sid3]); const q31 = o3.questions[0].qid; k = keyQ(q31);
    G().fresh(); G().call('pwtCheck', [S3, sid3, q31, k.key, 20]);
    G().fresh(); const t3 = G().ctx.pwtFind_(sid3); G().ctx.updateRow_('Teacher_Sessions', t3._row, { level_now: 'E' });
    G().fresh(); const pk31 = G().call('pwtPeek', [S3, sid3, q31]);
    G().fresh(); const n31 = G().call('pwtNext', [S3, sid3, q31, pk31.qid]);
    check(n31.same === true && String(G().ctx.libQuestions_([pk31.qid])[0].tags.difficulty) === 'E', 'the level changed after the plan was saved → the peek follows the new level and Next confirms it ("same", no swap)');

    // ---------- browser ----------
    G().fresh(); const SC = G().call('createStudent', [T, 'Peek Kid (test)', []]).student_code;
    G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
    G().fresh(); G().call('pwtAssign', [T, sid, { code: 'M9103' }]);
    const s = (await E.newPage('ipad')).page; let errs = 0; s.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(s, E.url, SC); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s);
    const cur = () => row('Teacher_Sessions', sid).current_qid;
    const onQ = () => s.$eval('#scr-test .q.on', e => e.getAttribute('data-qid'));
    const waitPre = async after => s.waitForFunction(a => window.SMLX && SMLX.pre() && SMLX.pre().after === a, after, { timeout: 10000 });
    const answerRight = async () => { const q = await onQ(), kk = keyQ(q);
      if (kk.mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + kk.key + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', kk.key);
      await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next'); await s.waitForFunction(() => SMLX.WQ.list.length === 0); };
    let Q = await onQ(); await waitPre(Q);
    const pre1 = await s.evaluate(() => SMLX.pre());
    check(!NOKEY.test(JSON.stringify(pre1)), 'browser memory: the prefetched question has no key / encoded key / explanation');
    const peeks0 = E.st.rpcLog.filter(r => r.fn === 'pwtPeek');
    check(peeks0.length === 1 && peeks0.every(r => !NOKEY.test(r.res)), 'one peek for the open question; its answer has no key');
    const nIdle = E.st.rpcLog.length; await sleep(4000);
    check(E.st.rpcLog.slice(nIdle).every(r => r.fn === 'pwtPlanV'), 'idle 4 s after the peek → no server calls but the #138 plan stamp (cache only)');
    await answerRight();
    // Next with a slow server (2.5 s): the question shows at once, Check waits for the key
    E.st.latency = 2500;
    const t1 = await s.evaluate(pq => new Promise(res => { const t0 = performance.now(); document.querySelector('#btn-pwt-next').click();
      const w = () => { const on = document.querySelector('#scr-test .q.on'); return on && on.getAttribute('data-qid') === pq && document.querySelector('#btn-check') ? res(Math.round(performance.now() - t0)) : requestAnimationFrame(w); }; w(); }), pre1.qid);
    check(t1 < 400, 'Next → the prefetched question is on screen in ' + t1 + ' ms with a 2.5 s server');
    const cb = await s.$eval('#btn-check', e => ({ dis: e.disabled, txt: e.textContent, busy: e.getAttribute('aria-busy') }));
    check(cb.dis && /Check …/.test(cb.txt) && cb.busy === 'true', 'Check waits: disabled, "Check …" (aria-busy) until the key arrives');
    check(/\bQ2\b/.test(await s.$eval('#view-bar', e => e.innerText)), 'the bar says Q2 at once');
    await shot(s, 'pwt123_next_instant_check_waits');
    await s.waitForFunction(() => { const c = document.querySelector('#btn-check'); return c && !c.disabled && c.textContent === 'Check'; }, null, { timeout: 15000 });
    const pt = await s.evaluate(() => SMLX.pwtT()); E.st.latency = 0;
    check(pt && pt.show < 200 && pt.key >= 2400 && pt.swap === false, 'the key arrives → Check on (shown in ' + (pt && pt.show) + ' ms, key after ' + (pt && pt.key) + ' ms)');
    check(cur() === pre1.qid, 'the server\'s open question = the shown one');
    // Check is instant with the arrived key
    Q = await onQ(); k = keyQ(Q); E.st.latency = 1500;
    if (k.mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + wrongOf(k) + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', wrongOf(k));
    const ms = await s.evaluate(() => new Promise(res => { const t0 = performance.now(); document.querySelector('#btn-check').click();
      const w = () => /Not yet/.test(document.querySelector('#view-bar').innerText) ? res(Math.round(performance.now() - t0)) : requestAnimationFrame(w); w(); }));
    check(ms < 300, 'Check on the prefetched question is instant (encoded key): "Not yet" in ' + ms + ' ms');
    await s.waitForFunction(() => SMLX.WQ.list.length === 0, null, { timeout: 10000 }); E.st.latency = 0;
    await answerRight(); await waitPre(Q);
    // #138: the teacher changes the next question after the prefetch, the student presses Next at once → the shown one is HELD
    const pre2 = await s.evaluate(() => SMLX.pre());
    const X2 = freeQid(sid, [pre2.qid]); G().fresh(); G().call('pwtAssign', [T, sid, { code: X2 }]);
    E.st.latency = 2000;
    await s.click('#btn-pwt-next'); await s.waitForFunction(pq => document.querySelector('#scr-test .q.on') && document.querySelector('#scr-test .q.on').getAttribute('data-qid') === pq, pre2.qid, { timeout: 3000 });
    await s.waitForFunction(() => { const c = document.querySelector('#btn-check'); return c && !c.disabled && c.textContent === 'Check'; }, null, { timeout: 15000 });
    E.st.latency = 0;
    check(cur() === pre2.qid && await s.$eval('#scr-test .q.on', e => e.getAttribute('data-qid')) === pre2.qid, '#138 teacher change after the peek, Next already pressed → the shown question stays (no swap); the server holds it');
    await answerRight(); await s.click('#btn-pwt-next');
    await s.waitForFunction(x => { const on = document.querySelector('#scr-test .q.on'); return on && on.getAttribute('data-qid') === x; }, X2, { timeout: 15000 });
    await s.waitForFunction(() => { const c = document.querySelector('#btn-check'); return c && !c.disabled; }, null, { timeout: 15000 });
    check(cur() === X2, '… then the teacher\'s question');
    await waitPre(X2);
    // the teacher skips (key problem) → the server wins: the page learns it at its next action
    G().fresh(); G().call('pwtSkip', [T, sid]);
    k = keyQ(X2); if (k.mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + wrongOf(k) + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', wrongOf(k));
    await s.click('#btn-check'); await s.waitForFunction(() => SMLX.WQ.list.length === 0, null, { timeout: 10000 });
    await s.waitForSelector('#btn-pwt-next', { timeout: 10000 }).catch(() => {});
    const bar = await s.$eval('#view-bar', e => e.innerText);
    check(/skipped/.test(bar) && !!(await s.$('#btn-pwt-next')), 'the teacher skipped it → the server\'s answer wins: "skipped", Next');
    const pre3 = await s.evaluate(() => SMLX.pre());
    await s.click('#btn-pwt-next');
    await s.waitForFunction(() => { const c = document.querySelector('#btn-check'); return c && !c.disabled && c.textContent === 'Check'; }, null, { timeout: 15000 });
    check(cur() === await onQ() && (!pre3 || pre3.qid === cur()), 'Next after the skip → the server\'s next question, the page agrees');
    // the teacher ends → the server wins at Next
    Q = await onQ(); await answerRight(); await waitPre(Q);
    G().fresh(); G().call('pwtEnd', [T, sid, true]);
    await s.click('#btn-pwt-next');
    await s.waitForFunction(() => !document.querySelector('#scr-test.pwt'), null, { timeout: 15000 });
    check(!(await s.$('#scr-test.pwt')), 'the teacher ended after the prefetch → Next ends the session on the page (no question left open)');
    await sleep(800); await shot(s, 'pwt123_after_end');
    // keys on the device: only encoded, only the open question's
    const leaks = E.st.rpcLog.filter(r => /^pwt(Peek|Next|Open|Check)$/.test(r.fn) && /"(key|keys|accepted|rationale_html)"\s*:/.test(r.res));
    check(!leaks.length, 'student pwt answers: no plain key anywhere (' + E.st.rpcLog.filter(r => /^pwt/.test(r.fn)).length + ' answers)');
    const fkBad = E.st.rpcLog.filter(r => r.fn === 'pwtNext').map(r => JSON.parse(r.res).result || {}).filter(d => d.fk && !(d.same ? d.q.qid === d.fk.qid : d.questions[0].qid === d.fk.qid));
    check(!fkBad.length, 'every encoded key sent is the one of the question that is open');
    check(errs === 0, 'no page errors');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

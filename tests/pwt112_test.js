// #112 Practise with teacher v2: Next only after RIGHT or the teacher's "Show answer to student"; MCQ no lock (keep trying);
// ONLY the first try counts (result, Best = First Try, skills, the session level rule); the key reaches the student only after
// the reveal, only for that question; the student page notices the reveal by a ≈3 s check of the script CACHE (never the
// Sheet; paused while the tab is hidden; stops at the end); "Up next" = the 3 the app plans, skill / level / Swap per slot.
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';

console.log('[server]');
{
  const { makeGas } = require('./server');
  const G = makeGas(), X = G.ctx, keyOf = q => String(X.keyList_(X.libQuestions_([q])[0])[0]);
  const wrongs = q => { const k = keyOf(q.qid); return q.type === 'spr' ? ['999', '998', '997', '996'] : ['A', 'B', 'C', 'D'].filter(x => x !== k); };
  G.fresh(); const s1 = G.call('pwtStart', [T, 'FX-T01', ['H.B'], 'M']);
  // find an MCQ: answer the first question (spr or not) right, then on
  let o; G.fresh(); o = G.call('pwtOpen', ['FX-T01', s1.session_id]);
  let guard = 0; while (o.questions[0].type === 'spr' && guard++ < 4) { const q = o.questions[0]; G.fresh(); G.call('pwtCheck', ['FX-T01', s1.session_id, q.qid, keyOf(q.qid), 30]); G.fresh(); o = G.call('pwtNext', ['FX-T01', s1.session_id]); }
  const q = o.questions[0], ws = wrongs(q);
  check(q.type === 'mcq', 'an MCQ in the session (' + q.qid + ')');
  const all = [JSON.stringify(o)];
  G.fresh(); let c; ws.forEach(a => { G.fresh(); c = G.call('pwtCheck', ['FX-T01', s1.session_id, q.qid, a, 20]); all.push(JSON.stringify(c)); });
  check(c.ok && c.status === 'open' && c.tries_left === null && c.can_next === false, 'MCQ: 3 wrong tries → still open (no lock), no Next');
  G.fresh(); const nx = G.call('pwtNext', ['FX-T01', s1.session_id]);
  check(nx.ok === false && /right first/.test(nx.msg), 'Next before right / reveal → refused');
  G.fresh(); o = G.call('pwtOpen', ['FX-T01', s1.session_id]); all.push(JSON.stringify(o));
  G.fresh(); const pl0 = G.call('pwtPoll', ['FX-T01', s1.session_id]); all.push(JSON.stringify(pl0));
  check(!all.some(x => /"key"|"keys"|"accepted"|rationale|"fk"/.test(x)), 'no key (not even encoded) in ' + all.length + ' student payloads before the reveal');
  // the poll reads the cache only: empty the Teacher_Sessions rows → the poll still answers
  const TS = G.sheets.Teacher_Sessions.rows, keep = TS.splice(1);
  G.fresh(); const pc = G.call('pwtPoll', ['FX-T01', s1.session_id]);
  TS.push(...keep); G.fresh();
  check(pc.ok && pc.qid === q.qid && pc.revealed === false && pc.ended === false, 'poll = the script cache only (works with the Sheet rows gone): {qid, revealed, ended}');
  check(G.call('pwtPoll', ['FX-T03', s1.session_id]).none === true, 'another student\'s code → nothing');
  // reveal
  G.fresh(); G.call('pwtReveal', [T, s1.session_id]);
  G.fresh(); const pl1 = G.call('pwtPoll', ['FX-T01', s1.session_id]);
  check(pl1.revealed === true && pl1.qid === q.qid && !/"key"/.test(JSON.stringify(pl1)), 'teacher "Show answer to student" → the poll says revealed (no key in the poll)');
  G.fresh(); o = G.call('pwtOpen', ['FX-T01', s1.session_id]);
  const oq = o.questions[0];
  check(oq.reveal && oq.reveal.key.join() === keyOf(q.qid) && oq.can_next && oq.status === 'revealed', 'after the reveal: this question\'s key (+ explanation field) for the student, Next allowed');
  G.fresh(); let rr = G.table('Responses').find(r => r.set_id === s1.session_id && r.qid === q.qid);
  check(String(rr.try1_correct) === '0' && /REVEALED/.test(rr.flags), 'first try stays wrong; the row is flagged REVEALED');
  G.fresh(); o = G.call('pwtNext', ['FX-T01', s1.session_id]);
  check(o.questions && o.questions[0].qid !== q.qid && !/"key"|"keys"|rationale/.test(JSON.stringify(o)), 'Next → a new question, no key again');
  // reveal before any answer = a blank wrong first try
  const q2 = o.questions[0];
  G.fresh(); G.call('pwtReveal', [T, s1.session_id]);
  G.fresh(); rr = G.table('Responses').find(r => r.set_id === s1.session_id && r.qid === q2.qid);
  check(rr && String(rr.try1_correct) === '0' && rr.profile === 'BLANK' && /REVEALED/.test(rr.flags), 'reveal before any answer → counted as a wrong (blank) first try');
  G.fresh(); const cl = G.call('pwtCheck', ['FX-T01', s1.session_id, q2.qid, keyOf(q2.qid), 10]);
  check(cl.correct && cl.status === 'fixed', 'after the reveal the student can still enter it (fixed, no credit)');
  // Up next
  G.fresh(); let L = G.call('pwtLive', [T, s1.session_id]);
  check(L.live.upnext && L.live.upnext.length >= 1 && L.live.upnext.length <= 3 && L.live.upnext.every(x => x.code && x.skill && /^[EMH]$/.test(x.level) && !('key' in x)), 'Live: Up next = ' + L.live.upnext.map(x => x.code + ' ' + x.level).join(', ') + ' (skill · level · code, no answer)');
  const up0 = L.live.upnext[0].code;
  G.fresh(); let pe = G.call('pwtPlanEdit', [T, s1.session_id, 0, { swap: true }]);
  check(pe.upnext[0].code !== up0 && pe.upnext[0].fixed, 'Swap → another question in slot 1 (' + up0 + ' → ' + pe.upnext[0].code + ')');
  G.fresh(); pe = G.call('pwtPlanEdit', [T, s1.session_id, 0, { level: 'E' }]);
  check(pe.upnext[0].fixed && (pe.upnext[0].level === 'E' || /No Easy question left/.test(pe.note)), 'level → Easy: slot 1 = ' + pe.upnext[0].code + ' ' + pe.upnext[0].level + (pe.note ? ' (' + pe.note + ')' : ''));
  G.fresh(); o = G.call('pwtNext', ['FX-T01', s1.session_id]);
  check(X.questionRows_().find(r => r.qid === o.questions[0].qid).code === pe.upnext[0].code, 'the student gets the edited slot next (' + pe.upnext[0].code + ')');
  G.fresh(); L = G.call('pwtLive', [T, s1.session_id]);
  check(!L.live.upnext.some(x => x.code === pe.upnext[0].code), 'the plan moves on (the served one left the list)');
  // credit: first try only
  G.fresh(); G.call('pwtEnd', [T, s1.session_id]);
  G.fresh(); const res = G.call('getResult', ['FX-T01', s1.session_id]), set = G.table('Sets').find(r => r.set_id === s1.session_id);
  const rows = G.table('Responses').filter(r => r.set_id === s1.session_id), first = rows.filter(r => +r.try1_correct === 1).length;
  check(res.best.right === first && res.first_try.right === first && +set.best_score === first, 'result: Best = First Try = ' + first + ' (later right answers give no credit)');
  const skR = res.groups.reduce((a, g) => a + g.rows.reduce((b, k) => b + k.right, 0), 0);
  check(skR === first, 'results by skill count first tries only (' + skR + ')');
  G.fresh(); check(G.call('pwtPoll', ['FX-T01', s1.session_id]).ended === true, 'after End the poll says ended (the page stops checking)');
  // practice outside sessions unchanged
  G.fresh(); const sp = G.call('startPractice', ['FX-T03', 'H.B', 5]); G.fresh(); const t = G.call('getSet', ['FX-T03', sp.set_id, {}]);
  const ans = {}; t.questions.forEach(x => { ans[x.qid] = x.type === 'spr' ? '999' : (keyOf(x.qid) === 'A' ? 'B' : 'A'); });
  const ev = [{ part: 'P', t_ms: 0, qid: null, type: 'part_start', value: 'P' }]; t.questions.forEach((x, i) => ev.push({ part: 'P', t_ms: i * 40000 + 1000, qid: x.qid, type: 'q_enter', value: i + 1 }, { part: 'P', t_ms: i * 40000 + 30000, qid: x.qid, type: 'select', value: ans[x.qid] }, { part: 'P', t_ms: i * 40000 + 39000, qid: x.qid, type: 'q_leave', value: null }));
  G.fresh(); G.call('submit', ['FX-T03', sp.set_id, { state: { v: 1, current_part: 'P', phase: 'review', part_starts: { P: Date.now() - 600000 }, ended: {}, parts: { P: { cur: 0, ans, elim: {}, mark: {}, ask: {}, hl: {} } } }, events: ev, ev_from: 0, copy: t.copy }]);
  const mq = t.questions.find(x => x.type !== 'spr');
  if (mq) { G.fresh(); G.call('checkTry', ['FX-T03', sp.set_id, mq.qid, keyOf(mq.qid), 5]); }
  G.fresh(); const pr = G.call('getResult', ['FX-T03', sp.set_id]);
  check(!mq || pr.best.right === pr.first_try.right + 1, 'Practice outside sessions unchanged: a fix still counts in Best (' + pr.first_try.right + ' → ' + pr.best.right + ')');
}

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    console.log('[browser: reveal reaches the student by itself; Up next in the Live strip]');
    const t = (await E.newPage('desktop1280')).page, s = (await E.newPage('ipad')).page;
    G().fresh(); const st = G().call('pwtStart', [T, 'FX-T01', ['H.B'], 'M']); const sid = st.session_id;
    await H.login(s, E.url, 'FX-T01'); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go');
    await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s); await sleep(300);
    G().fresh(); const cur = G().table('Teacher_Sessions').find(r => r.session_id === sid).current_qid, qq = G().ctx.libQuestions_([cur])[0], key = String(G().ctx.keyList_(qq)[0]), mcq = (qq.type || 'mcq') === 'mcq';
    const tries = mcq ? ['A', 'B', 'C', 'D'].filter(x => x !== key) : ['999', '998', '997'];
    for (const a of tries) {
      if (mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + a + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', a);
      await s.click('#btn-check'); await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0); await sleep(250);
    }
    check(!!(await s.$('#btn-check')) && !(await s.$('#btn-pwt-next')) && !/Locked/.test(await s.$eval('#view-bar', e => e.innerText)), tries.length + ' wrong tries → still Check, no Next, no lock');
    check(await s.$eval('#scr-test .q.on .q-ask', e => getComputedStyle(e).display) === 'none', 'no Ask teacher button in a session');
    await shot(s, 'pwt112_student_wrong');
    // teacher
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="FX-T01"]');
    await t.$eval('[data-prof="FX-T01"]', e => e.click()); await t.waitForSelector('#t-p-pwt[data-live]');
    await t.click('#t-p-pwt'); await t.waitForSelector('#scr-test.going #go-live');
    check(!!(await t.$('#gl-rev')) && (await t.$$('#gl-up .gl-slot')).length >= 1, 'Live strip: "Show answer to student" + Up next (' + (await t.$$('#gl-up .gl-slot')).length + ' slots)');
    await shot(t, 'pwt112_live_upnext');
    const p0 = await s.evaluate(() => SMLX.pwtPollStats()), tp0 = Date.now();
    await t.click('#gl-rev'); await t.waitForSelector('#go-live .gl-rev');
    const tR = Date.now();
    await s.waitForSelector('#pwt-key', { timeout: 8000 });
    const dt = Date.now() - tR;
    check(new RegExp(key).test(await s.$eval('#pwt-key', e => e.innerText)) && !!(await s.$('#btn-pwt-next')), 'the student sees "Correct answer: ' + key + '" + Next by itself in ' + (dt / 1000).toFixed(1) + ' s (no tap)');
    if (mcq) check(await s.$eval('#scr-test .q.on .ch-row[data-l="' + key + '"] .ch', e => e.classList.contains('rv-key')), 'the right choice is marked');
    await shot(s, 'pwt112_student_revealed');
    const pA = await s.evaluate(() => SMLX.pwtPollStats()), tA = Date.now(); await sleep(18000);
    const p1 = await s.evaluate(() => SMLX.pwtPollStats()), tp1 = Date.now();
    const perMin = Math.round((p1.n - pA.n) / ((tp1 - tA) / 60000));
    check(perMin >= 16 && perMin <= 23, 'the check runs ≈ every 3 s: ' + perMin + ' calls/min while visible');
    // hidden tab → paused
    await s.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); });
    const h0 = (await s.evaluate(() => SMLX.pwtPollStats())).n; await sleep(6500); const h1 = (await s.evaluate(() => SMLX.pwtPollStats())).n;
    check(h1 === h0, 'tab hidden → no calls (' + h0 + ' → ' + h1 + ')');
    await s.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });
    // Up next: change slot 1 level + Swap, then the student gets slot 1
    await t.selectOption('[data-uplv="0"]', 'E'); await t.waitForFunction(() => /Easy/.test(document.querySelector('[data-uplv="0"]').selectedOptions[0].textContent)); await sleep(400);
    const c1 = await t.$eval('[data-up="0"] .gl-code', e => e.textContent);
    await t.click('[data-upsw="0"]'); await t.waitForFunction(c => document.querySelector('[data-up="0"] .gl-code').textContent !== c, c1, { timeout: 8000 }).catch(() => {});
    const c2 = await t.$eval('[data-up="0"] .gl-code', e => e.textContent);
    check(c2 !== c1, 'Swap → slot 1: ' + c1 + ' → ' + c2);
    G().fresh(); const plan = JSON.parse(G().table('Teacher_Sessions').find(r => r.session_id === sid).plan || '[]');
    const pcode = G().ctx.questionRows_().find(r => r.qid === plan[0].qid).code;
    check(pcode === c2 && plan[0].fixed, 'the server keeps the edited slot (' + pcode + ', fixed)');
    await shot(t, 'pwt112_upnext_edited');
    await s.click('#btn-pwt-next'); await s.waitForFunction(() => /Q2/.test(document.querySelector('#view-bar').innerText));
    G().fresh(); const cur2 = G().table('Teacher_Sessions').find(r => r.session_id === sid).current_qid;
    check(G().ctx.questionRows_().find(r => r.qid === cur2).code === c2, 'student Next → the edited Up next question (' + c2 + ')');
    check(!(await s.$('#pwt-key')), 'the new question: no answer shown');
    // end: the page stops checking
    G().fresh(); G().call('pwtEnd', [T, sid]); await sleep(3800);
    const e0 = await s.evaluate(() => SMLX.pwtPollStats()); await sleep(3500); const e1 = await s.evaluate(() => SMLX.pwtPollStats());
    check(!e1.on && e1.n === e0.n, 'after End the page stops checking');
    const studentCalls = E.st.rpcLog.filter(r => /^pwt(Open|Next|Check|Poll|Typing)$/.test(r.fn));
    const before = studentCalls.filter(r => !/"reveal"/.test(r.res));
    check(!before.some(r => /"key"|"keys"|rationale/.test(r.res)), 'no key in ' + before.length + ' student payloads outside the revealed one');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

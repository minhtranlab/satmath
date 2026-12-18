// #112 Practice with teacher v2 (as kept by #114 v3): Next only after the student's own RIGHT answer; MCQ no lock (keep
// trying); ONLY the first try counts (result, Best = First Try, skills, the session level rule); "Up next" = the 3 the app plans,
// skill / level / Swap per slot. (#112's "Show answer to student" + the 3 s check were removed by #114 — see pwt114_test.js.)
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
  check(!all.some(x => /"key"|"keys"|"accepted"|rationale/.test(x)), 'no plain key in ' + all.length + ' student payloads (only the encoded one, #114)');
  G.fresh(); const cl = G.call('pwtCheck', ['FX-T01', s1.session_id, q.qid, keyOf(q.qid), 10]);
  check(cl.correct && cl.status === 'fixed' && cl.can_next, 'then right → fixed (no credit), Next allowed');
  G.fresh(); o = G.call('pwtNext', ['FX-T01', s1.session_id]);
  check(o.questions && o.questions[0].qid !== q.qid, 'Next → a new question');
  { const q2 = o.questions[0]; G.fresh(); G.call('pwtCheck', ['FX-T01', s1.session_id, q2.qid, keyOf(q2.qid), 20]); }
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
  G.fresh(); G.call('pwtEnd', [T, s1.session_id, true]);
  G.fresh(); const res = G.call('getResult', ['FX-T01', s1.session_id]), set = G.table('Sets').find(r => r.set_id === s1.session_id);
  const rows = G.table('Responses').filter(r => r.set_id === s1.session_id), first = rows.filter(r => +r.try1_correct === 1).length;
  check(res.best.right === first && res.first_try.right === first && +set.best_score === first, 'result: Best = First Try = ' + first + ' (later right answers give no credit)');
  const skR = res.groups.reduce((a, g) => a + g.rows.reduce((b, k) => b + k.right, 0), 0);
  check(skR === first, 'results by skill count first tries only (' + skR + ')');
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
    console.log('[browser: no lock, right before Next; Up next in the Live strip]');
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
    // teacher
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="FX-T01"]');
    await t.$eval('[data-prof="FX-T01"]', e => e.click()); await t.waitForSelector('#t-p-ctl');
    await t.click('#t-p-ctl'); await t.waitForSelector('#pc-up .gl-slot');
    check((await t.$$('#gl-up .gl-slot')).length >= 1, 'Control: Up next (' + (await t.$$('#gl-up .gl-slot')).length + ' slots)');
    // Up next: change slot 1 level + Swap, then the student gets slot 1
    await t.selectOption('[data-uplv="0"]', 'E'); await t.waitForFunction(() => /Easy/.test(document.querySelector('[data-uplv="0"]').selectedOptions[0].textContent)); await sleep(400);
    const c1 = await t.$eval('[data-up="0"] .gl-code', e => e.textContent);
    await t.click('[data-upsw="0"]'); await t.waitForFunction(c => document.querySelector('[data-up="0"] .gl-code').textContent !== c, c1, { timeout: 8000 }).catch(() => {});
    const c2 = await t.$eval('[data-up="0"] .gl-code', e => e.textContent);
    check(c2 !== c1, 'Swap → slot 1: ' + c1 + ' → ' + c2);
    G().fresh(); const plan = JSON.parse(G().table('Teacher_Sessions').find(r => r.session_id === sid).plan || '[]');
    const pcode = G().ctx.questionRows_().find(r => r.qid === plan[0].qid).code;
    check(pcode === c2 && plan[0].fixed, 'the server keeps the edited slot (' + pcode + ', fixed)');
    // the student gets it right → Next → the edited slot
    if (mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + key + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', key);
    await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next'); await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    await s.waitForFunction(q => !window.SMLX || !SMLX.pre() || SMLX.pre().qid === q, plan[0].qid, { timeout: 10000 });   // #138 the page sees the teacher's edit within ~3 s
    await s.click('#btn-pwt-next'); await s.waitForFunction(() => /Q2/.test(document.querySelector('#view-bar').innerText));
    G().fresh(); const cur2 = G().table('Teacher_Sessions').find(r => r.session_id === sid).current_qid;
    check(G().ctx.questionRows_().find(r => r.qid === cur2).code === c2, 'student Next (after the right answer) → the edited Up next question (' + c2 + ')');
    G().fresh(); G().call('pwtEnd', [T, sid, true]);
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

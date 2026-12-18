// #128 (copied from Math Gym #77 optional part + v0.18) safe save on slow networks:
//  - numbered tries: a try the server already has (the reply was lost, the page sent it again) → the saved result ("dup"),
//    nothing written — Practice with teacher (pwtCheck) and Fix (checkTry);
//  - the page retries quietly (1.5 / 4 / 8 / 15 / 30 s) with "Saving…" → "Saving… (slow connection)", saves chained in order;
//  - the student's current pick for the teacher is also kept in the script properties (survives a cache wipe), deleted at End.
const { makeGas } = require('./server');
const H = require('./h'); const { check, sleep, waitMath } = H;
const T = 'TEACH-FX-9';
const props = () => { const p = {}; return { p, svc: { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = String(v); }, deleteProperty: k => { delete p[k]; } }) } }; };

console.log('[server: numbered tries]');
{
  const G = makeGas(), C = G.ctx;
  G.fresh(); const SC = G.call('createStudent', [T, 'Dup Kid (test)', []]).student_code;
  G.fresh(); const sid = G.call('pwtStart', [T, SC, ['*'], 'M']).session_id;
  G.fresh(); G.call('pwtAssign', [T, sid, { code: 'M9103' }]);
  G.fresh(); const q = G.call('pwtOpen', [SC, sid]).questions[0].qid;
  const qq = C.libQuestions_([q])[0], key = String(C.keyList_(qq)[0]), wrong = ['A', 'B', 'C', 'D'].find(l => l !== key);
  const tries = () => G.table('Tries').filter(r => String(r.set_id) === String(sid) && String(r.qid) === q);
  const resp = () => G.table('Responses').filter(r => String(r.set_id) === String(sid) && String(r.qid) === q);
  G.fresh(); const r1 = G.call('pwtCheck', [SC, sid, q, wrong, 20, 1]);
  G.fresh(); const r1b = G.call('pwtCheck', [SC, sid, q, wrong, 20, 1]);
  check(r1.ok && !r1.correct && !r1.dup && r1b.ok && r1b.dup && r1b.correct === false && r1b.n_tries === 1 && tries().length === 1 && resp().length === 1,
    'Practice with teacher: try 1 sent twice (lost reply) → the second is "dup" with the saved result; 1 Tries row, 1 Responses row');
  G.fresh(); const r2 = G.call('pwtCheck', [SC, sid, q, key, 30, 2]);
  G.fresh(); const r2b = G.call('pwtCheck', [SC, sid, q, key, 30, 2]);
  check(r2.correct && !r2.dup && r2b.dup && r2b.correct && r2b.status === 'fixed' && r2b.can_next && tries().length === 2 && Number(resp()[0].n_tries) === 2,
    'try 2 (right) sent twice → "dup", right, Next allowed; still 2 Tries rows, n_tries 2');
  G.fresh(); const r3 = G.call('pwtCheck', [SC, sid, q, key, 30]);
  check(r3.ok && r3.correct && !r3.dup && tries().length === 2, 'an old page without a try number: the old answer (nothing written twice)');
  // Fix (checkTry)
  const a = G.call('startPractice', ['FX-T01', 'H.B', 5]); G.fresh();
  const s1 = G.call('getSet', ['FX-T01', a.set_id, {}]); G.fresh();
  G.call('submit', ['FX-T01', a.set_id, { state: { parts: { P1: { ans: {}, cur: 0 } } }, events: [], ev_from: 0, copy: s1.copy }]); G.fresh();
  const fx = G.call('getFix', ['FX-T01', a.set_id]); const fq = fx.questions.find(x => x.type !== 'spr') || fx.questions[0]; G.fresh();
  const fk = String(C.keyList_(C.libQuestions_([fq.qid])[0])[0]), fw = fq.type === 'spr' ? '99999' : ['A', 'B', 'C', 'D'].find(l => l !== fk);
  const fTries = () => G.table('Tries').filter(r => String(r.set_id) === String(a.set_id) && String(r.qid) === fq.qid);
  const n0 = fq.n_tries || 0;
  const c1 = G.call('checkTry', ['FX-T01', a.set_id, fq.qid, fw, 10, n0 + 1]); G.fresh();
  const c1b = G.call('checkTry', ['FX-T01', a.set_id, fq.qid, fw, 10, n0 + 1]); G.fresh();
  check(c1.ok && !c1.dup && c1b.dup && c1b.correct === false && c1b.n_tries === n0 + 1 && fTries().length === 1, 'Fix: a try sent twice → "dup" with the saved result (1 Tries row, n_tries ' + (n0 + 1) + ')');
  check(fx.snap === true && s1.profile.snap === true, 'a normal practice set and its Fix carry snap (Snapshot shown)');
}

console.log('[server: the teacher sees the pick after a cache wipe]');
{
  const G = makeGas(), C = G.ctx, P = props(); C.PropertiesService = P.svc;
  G.fresh(); const SC = G.call('createStudent', [T, 'Pick Kid (test)', []]).student_code;
  G.fresh(); const sid = G.call('pwtStart', [T, SC, ['*'], 'M']).session_id;
  G.fresh(); G.call('pwtAssign', [T, sid, { code: 'M9103' }]);
  G.fresh(); const q = G.call('pwtOpen', [SC, sid]).questions[0].qid;
  G.fresh(); G.call('pwtTyping', [SC, sid, q, 'C', 'AB']);
  const k = 'pwt_typing_' + sid;
  check(G.cache.has(k) && /"v":"C"/.test(P.p[k] || ''), 'the pick goes to the script cache AND the script properties (one small key per session)');
  G.cache.delete(k);                                                   // Google evicts the small key (big snapshots push it out)
  G.fresh(); const L = G.call('pwtLive', [T, sid, 'control', []]);
  const info = JSON.stringify(L);
  check(/"typing":"C"/.test(info) && /"out":"AB"/.test(info), 'cache wiped → the teacher\'s Refresh still shows "Now: C" and the cross-outs (from the script properties)');
  G.fresh(); G.call('pwtTyping', [SC, sid, q, 'D', '']);
  P.p[k] = JSON.stringify({ code: SC, qid: q, v: 'B', x: '', at: 1 });  // an older copy in the properties
  G.fresh(); const L2 = JSON.stringify(G.call('pwtLive', [T, sid, 'control', []]));
  check(/"typing":"D"/.test(L2), 'the newer of the two copies wins (cache D, older properties B → D)');
  G.fresh(); G.call('pwtEnd', [T, sid, true]);
  check(!(k in P.p) && !G.cache.has(k), 'End → the kept pick is deleted (cache + properties)');
}

console.log('[browser: lost replies, transient errors, chained saves]');
(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    G().fresh(); const SC = G().call('createStudent', [T, 'Net Kid (test)', []]).student_code;
    G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
    G().fresh(); G().call('pwtAssign', [T, sid, { code: 'M9103' }]);
    const s = (await E.newPage('ipad')).page; let errs = 0; s.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(s, E.url, SC); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s);
    const q = await s.$eval('#scr-test .q.on', e => e.getAttribute('data-qid'));
    const C = G().ctx, key = String(C.keyList_(C.libQuestions_([q])[0])[0]), wr = ['A', 'B', 'C', 'D'].filter(l => l !== key);
    const tries = () => G().table('Tries').filter(r => String(r.set_id) === String(sid) && String(r.qid) === q);
    const pick = async L => { await s.click('#scr-test .q.on .ch-row[data-l="' + L + '"] .ch'); await sleep(120); };
    const checkNow = () => s.$eval('#btn-check', e => e.click());
    const dot = () => s.evaluate(() => { const d = document.querySelector('#wq-dot'); return d ? d.className + '|' + d.textContent : ''; });
    const log = fn => E.st.rpcLog.filter(r => r.fn === fn);
    // 1) the reply of try 1 is lost → the page sends it again (quietly) → "dup", one row
    E.st.lose.pwtCheck = 1;
    await pick(wr[0]); await checkNow();
    const shown = await s.$eval('#scr-test .q.on', e => /Not yet/.test(e.innerText) || /Not yet/.test(document.body.innerText));
    await s.waitForFunction(() => /Saved/.test((document.querySelector('#wq-dot') || {}).textContent || ''), null, { timeout: 8000 });
    const c1 = log('pwtCheck');
    check(shown && c1.length === 2 && c1[0].lost && JSON.parse(c1[1].res).result.dup === true && c1[1].args[5] === 1 && tries().length === 1,
      'try 1: the reply is lost → resent quietly after 1.5 s with the same number → the server says "dup"; 1 Tries row; the screen showed "Not yet" at once');
    check(errs === 0 && !(await s.$('.modal.on, #modal.on')), 'no "Not saved" box, no page error');
    // 2) two transient errors → "Saving… (slow connection)", then saved
    E.st.fail.pwtCheck = 2; const n0 = log('pwtCheck').length;
    await pick(wr[1]); await checkNow(); await sleep(300);
    const d0 = await dot();
    await s.waitForFunction(() => /slow connection/.test((document.querySelector('#wq-dot') || {}).textContent || ''), null, { timeout: 4000 });
    const d1 = await dot();
    await s.waitForFunction(() => /Saved/.test((document.querySelector('#wq-dot') || {}).textContent || ''), null, { timeout: 12000 });
    const c2 = log('pwtCheck').slice(n0);
    check(/^busy\|Saving…$/.test(d0) && /busy\|Saving… \(slow connection\)/.test(d1), '"Saving…" first, then "Saving… (slow connection)" after the 2nd failure (' + d0 + ' → ' + d1 + ')');
    check(c2.length === 3 && c2[0].failed && c2[1].failed && !c2[2].failed && c2.every(x => x.args[5] === 2) && tries().length === 2, '2 transient errors → the 3rd attempt saves try 2 (1.5 s + 4 s later); 2 Tries rows');
    // 3) chained: try 3 waits while try … is still being retried; order kept
    E.st.fail.pwtCheck = 1; const n1 = log('pwtCheck').length;
    await pick(wr[2]); await checkNow(); await sleep(150);
    await pick(key); await checkNow();
    await s.waitForFunction(() => /Saved/.test((document.querySelector('#wq-dot') || {}).textContent || ''), null, { timeout: 12000 });
    await sleep(300);
    const c3 = log('pwtCheck').slice(n1), nums = c3.map(x => x.args[5] + (x.failed ? 'x' : ''));
    check(nums.join(',') === '3x,3,4' && tries().length === 4 && Number(tries().find(t => Number(t.try_no) === 4).correct) === 1,
      'saves chained: try 3 failed once, try 4 waited for it (order ' + nums.join(', ') + '); 4 Tries rows, try 4 right');
    check(await s.$eval('#scr-test .q.on', e => /Right|Fixed/.test(e.innerText)) || /✓/.test(await s.$eval('#scr-test', e => e.innerText)), 'the screen shows the right answer');
    check(errs === 0, 'no page errors');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

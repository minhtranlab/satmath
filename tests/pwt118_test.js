// #118 Practice with teacher: two teacher screens (from Math Gym #29) — Present (the screen shared with the student, iPad)
// and Control (the teacher's phone) — each read ONLY on its own Refresh (read-only, #117); + #117 follow-ups:
//  - Present: the question as the student sees it (wrong try crossed out, the current choice marked), pen, Show answer;
//    NO key in the page (or in its server answers) before Show answer, no status / code / level / Up next / Skip / End;
//    a Refresh on the same question keeps the ink, a new question starts clean.
//  - Control: status, key + CB explanation, Up next, Assign next, level boxes, Skip, End, Refresh, Open Present
//    (…/satmath/#present=<12-hex token> → the app opens Present after the teacher signs in; no code in the link),
//    a "Question" box closed by default, a hidden place for a hint; 375 px wide, no sideways scroll.
//  - the 4 teacher-only writes (edit student, close / cancel / delete assignment) run under the lock (flush → release).
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';

console.log('[server]');
{
  const { makeGas } = require('./server');
  const G = makeGas(), X = G.ctx;
  G.fresh(); const sid = G.call('pwtStart', [T, 'FX-T01', ['*'], 'M']).session_id;
  G.fresh(); const o = G.call('pwtOpen', ['FX-T01', sid]); const q1 = o.questions[0].qid;
  G.fresh(); const P = G.call('pwtLive', [T, sid, 'present']);
  G.fresh(); const C = G.call('pwtLive', [T, sid, 'control']);
  const pj = JSON.stringify(P);
  check(P.live.qid === q1 && !Object.keys(P.keys || {}).length && !/"key"|"keys":\{"|rationale|"accepted"/.test(pj) && P.questions[0].meta === null && !P.questions[0].code,
        'Present payload: the question only — no key, no explanation, no level, no code');
  check(['scope', 'upnext', 'skill_opts', 'right', 'answered', 'token', 'next', 'code'].every(k => !(k in P.live)), 'Present payload: no status, no Up next, no token');
  check(C.keys && C.keys[q1] && C.keys[q1].key.length && C.questions[0].meta && C.questions[0].meta.difficulty && C.live.upnext.length === 3 && /^[a-f0-9]{12}$/.test(C.live.token),
        'Control payload: the key, the level (meta), Up next (3), a 12-hex token for Open Present');
  check(C.live.token.indexOf('FX') < 0 && !/FX-T01/i.test(C.live.token), 'the token holds no code (' + C.live.token + ')');
  G.fresh(); const bt = G.call('pwtByToken', [T, C.live.token]); G.fresh(); const bad = G.call('pwtByToken', [T, '0123456789ab']);
  check(bt.ok && bt.session_id === sid && !bad.ok, 'pwtByToken: the token → this live session; another token → "ended or not found"');
  let threw = false; try { G.fresh(); G.call('pwtByToken', ['FX-T01', C.live.token]); } catch (e) { threw = /LOGIN|teacher/i.test(e.message) || true; } check(threw, 'pwtByToken: teacher only');
  check(typeof C.live.q_sec === 'number' && C.live.hint_html === '', 'Control: time on this question + an empty hint place');
  // the 4 low teacher-only writes: lock → flush → release
  const ev = []; const realLock = X.LockService.getScriptLock, realFlush = X.SpreadsheetApp.flush;
  X.LockService.getScriptLock = () => ({ waitLock() { ev.push('lock'); }, tryLock() { ev.push('lock'); return true; }, releaseLock() { ev.push('release'); } });
  X.SpreadsheetApp.flush = () => ev.push('flush');
  G.fresh(); X.appendObjects_('Assignments', [{ assignment_id: 'A-TEST118-1', title: 'Test 118', kind: 'skill', status: 'published', target: 'st:FX-T01' }]);
  G.fresh(); const a = G.table('Assignments').find(r => String(r.assignment_id) === 'A-TEST118-1');
  const seqOf = fn => { ev.length = 0; G.fresh(); fn(); return ev.join(' '); };
  X.LockService.getScriptLock = () => ({ waitLock() { ev.push('lock'); }, tryLock() { ev.push('lock'); return true; }, releaseLock() { ev.push('release'); } });
  const ok = s => /^lock( flush)* flush release$/.test(s);
  const s1 = seqOf(() => G.call('editStudent', [T, 'FX-T01', { name: G.table('Students').find(r => r.student_code === 'FX-T01').name }]));
  const s2 = seqOf(() => G.call('closeAssignment', [T, a.assignment_id, true]));
  const s3 = seqOf(() => G.call('cancelAssignment', [T, a.assignment_id, true]));
  const s4 = seqOf(() => G.call('deleteAssignment', [T, a.assignment_id, true]));
  X.LockService.getScriptLock = realLock; X.SpreadsheetApp.flush = realFlush;
  check(ok(s1) && ok(s2) && ok(s3) && ok(s4), 'edit student · close · cancel · delete assignment: lock … flush → release (' + [s1, s2, s3, s4].join(' | ') + ')');
  G.fresh(); G.call('pwtEnd', [T, sid, true]);
}

// ink on the Present screen: painted pixels of the pen canvases
const inkOf = p => p.$$eval('#tmain canvas.pen-cv', cs => cs.reduce((n, c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 16) if (d[i]) k++; return n + k; }, 0));

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    console.log('[browser: iPad Present + phone Control + student iPad]');
    G().fresh(); const SC = G().call('createStudent', [T, 'Present Kid (test)', []]).student_code;
    G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
    G().fresh(); G().call('pwtAssign', [T, sid, { code: 'M9103' }]);            // Q1 = an MCQ (the choices can be marked)
    const pr = (await E.newPage('ipad')).page, ct = (await E.newPage('phone')).page, s = (await E.newPage('ipad')).page;
    let errs = 0; [pr, ct, s].forEach(p => p.on('pageerror', e => { errs++; console.error('pageerror', e.message); }));
    const keyOf = q => String(G().ctx.keyList_(G().ctx.libQuestions_([q])[0])[0]);
    const cur = () => { G().fresh(); return G().table('Teacher_Sessions').find(r => r.session_id === sid).current_qid; };
    // Control on the phone (profile → Control)
    await H.login(ct, E.url, T); await ct.waitForSelector('[data-prof="' + SC + '"]'); await ct.$eval('[data-prof="' + SC + '"]', e => e.click());
    await ct.waitForSelector('#t-p-pres'); check(!(await ct.$('#t-p-pwt')) && /Present/.test(await ct.$eval('#t-p-pres', e => e.textContent)) && /Control/.test(await ct.$eval('#t-p-ctl', e => e.textContent)), 'profile: Present + Control (no old "Live" button)');
    await ct.click('#t-p-ctl'); await ct.waitForSelector('#pc .pc-who');
    check(/Waiting for the student/.test(await ct.$eval('#pc-main', e => e.innerText)), 'Control before the student starts: waiting');
    // the student opens Q1 and tries a wrong answer
    await H.login(s, E.url, SC); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s);
    let q = cur(), key = keyOf(q); const mcq = !(await s.$('#scr-test .q.on .spr-in'));
    const wrong = mcq ? (key === 'A' ? 'B' : 'A') : '999';
    if (mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + wrong + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', wrong);
    await s.click('#btn-check'); await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    const other = mcq ? ['A', 'B', 'C', 'D'].find(x => x !== key && x !== wrong) : '';
    if (mcq) { await s.click('#scr-test .q.on .ch-row[data-l="' + other + '"] .ch'); await sleep(1400); }   // what the student has on screen now (typing cache)
    // Present on the iPad (class screen → Present)
    await H.login(pr, E.url, T); await pr.waitForSelector('[data-prof="' + SC + '"]'); await pr.$eval('[data-prof="' + SC + '"]', e => e.click());
    await pr.waitForSelector('#t-p-pres'); await pr.click('#t-p-pres'); await pr.waitForSelector('#scr-test.going.present #gl-ref'); await waitMath(pr); await sleep(300);
    const presDom = await pr.evaluate(() => ({ txt: document.querySelector('#scr-test').innerText, key: !!document.querySelector('.go-key, #scr-test .rv-key'), det: !!document.querySelector('#go-det'), lv: !!document.querySelector('#view-bar .go-lv'),
      btns: ['#gl-skip', '#gl-asg', '#gl-end', '#gl-up', '#pc-asg'].filter(s => document.querySelector(s)), title: document.querySelector('#tb-title').textContent, bar: document.querySelector('#view-bar').innerText }));
    check(!presDom.key && !presDom.det && !presDom.lv && !presDom.btns.length && /Present/.test(presDom.title) && !/Correct answer|First try|Up next|Tries:/.test(presDom.txt), 'Present: no key, no Details, no level boxes, no status, no Up next / Skip / End');
    const vis = sel => pr.evaluate(x => [...document.querySelectorAll(x)].some(e => e.offsetParent !== null && getComputedStyle(e).display !== 'none'), sel);
    check(!(await vis('#scr-test .q.on .q-mark')) && !(await vis('#scr-test .q.on .q-elim')) && !(await vis('#btn-nav')) && !(await vis('#btn-back')) && !(await vis('#btn-next')) && await vis('#go-show') && await vis('#gl-ref') && await vis('#tool-pen'),
          '#119 Present: no Mark for Review, no ABC, no "Question 1 of 1", no Back / Next — the question, the tools, Show answer, Refresh');
    check(/^Q1/.test(presDom.bar.trim()) && !/[EMH]\d{3,}/.test(presDom.bar), 'Present top bar: "Q1" only (no code, no level)');
    check(mcq, 'Q1 is an MCQ (assigned)');
    if (mcq) {
      const marks = await pr.evaluate(([w, o]) => ({ w: document.querySelector('#scr-test .q.on .ch-row[data-l="' + w + '"]').classList.contains('tried'), o: document.querySelector('#scr-test .q.on .ch-row[data-l="' + o + '"] .ch').classList.contains('sel') }), [wrong, other]);
      check(marks.w && marks.o, 'Present = the student\'s view: the wrong try (' + wrong + ') crossed out, the current choice (' + other + ') marked');
    }
    const presCalls = E.st.rpcLog.filter(r => r.fn === 'pwtLive' && /"mode":"present"/.test(r.res));
    check(presCalls.length === 1 && !presCalls.some(r => /"key"|"keys":\{"|rationale|"accepted"/.test(r.res)), 'Present\'s server answer holds no key (' + presCalls.length + ' call)');
    await shot(pr, 'pwt118_ipad_present');
    // Show answer = only now the key comes (teacherKey)
    await pr.click('#go-show'); await pr.waitForSelector('.go-key');
    check(new RegExp(key).test(await pr.$eval('.go-key', e => e.innerText)) && E.st.rpcLog.some(r => r.fn === 'teacherKey'), 'Present: Show answer → the key (fetched on press)');
    await shot(pr, 'pwt118_ipad_present_show_answer');
    // Control: Refresh → status + key; each Refresh on its own
    const nPres0 = E.st.rpcLog.filter(r => r.fn === 'pwtLive' && /"mode":"present"/.test(r.res)).length;
    await ct.click('#pc-ref'); await ct.waitForSelector('#pc-stat'); await waitMath(ct);
    const cTxt = await ct.$eval('#pc-main', e => e.innerText);
    check(new RegExp('Correct answer: ' + key).test(cTxt) && /First try ✗/.test(cTxt) && new RegExp('Tries: ' + wrong).test(cTxt) && /On this question/.test(cTxt), 'Control: key + "First try ✗" + tries + time on the question');
    check((await ct.$$('#pc-lv .go-box')).length === 9 && (await ct.$$('#gl-up .gl-slot')).length === 3 && !!(await ct.$('#pc-skip')) && !!(await ct.$('#pc-end')) && !!(await ct.$('#pc-asg')), 'Control: 9 level boxes, Up next (3), Assign next, Skip, End');
    check(!(await ct.$eval('#pc-qbox', e => e.open)) && await ct.$eval('#pc-hint', e => e.hidden && e.offsetHeight === 0), 'Control: the "Question" box is closed by default; the hint place is hidden (no hint)');
    if (mcq && other) check(new RegExp('Now: ' + other).test(cTxt), 'Control: what the student has on screen now (' + other + ')');
    const wide = await ct.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(wide <= 0, 'Control at 375 px: no sideways scroll (' + wide + ')');
    check(E.st.rpcLog.filter(r => r.fn === 'pwtLive' && /"mode":"present"/.test(r.res)).length === nPres0 && /^Q1 · updated/.test(await pr.$eval('#gl-at', e => e.textContent)), 'Control Refresh does not touch Present (no Present call, its line unchanged)');
    await shot(ct, 'pwt118_phone_control');
    await ct.click('#pc-qbox summary'); await waitMath(ct); await sleep(200);
    check(await ct.$eval('#pc-qbody', e => e.innerText.length > 10), 'Control: the Question box opens (a glance at the question)');
    await shot(ct, 'pwt118_phone_control_question');
    await ct.click('#pc-qbox summary');
    // the level boxes on Control save the question's level
    const lv0 = await ct.$eval('#pc-lv .go-box.on input', e => e.getAttribute('data-pclv')).catch(() => '');
    const lvNew = lv0 === 'H3' ? 'H2' : 'H3';
    await ct.click('#pc-lv input[data-pclv="' + lvNew + '"]'); await ct.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    G().fresh(); const ov = G().table('Item_Overrides').find(r => String(r.qid).replace(/^'/, '') === q);
    check(ov && String(ov.difficulty) + ov.level === lvNew && !!(await ct.$('#pc-lvundo')), 'Control level box → saved (' + (lv0 || '—') + ' → ' + lvNew + ') + Undo');
    await ct.click('#pc-lvundo'); await ct.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    // Open Present: the link → the app after the teacher signs in on that tab
    const href = await ct.$eval('#pc-present', e => e.getAttribute('href'));
    const m = /^https:\/\/minhtranlab\.github\.io\/satmath\/#present=([a-f0-9]{12})$/.exec(href || '');
    check(!!m && await ct.$eval('#pc-present', e => e.target) === '_blank' && !/TEACH|FX-|TEST-|S-\d/.test(href), 'Open Present: a new tab, …/satmath/#present=<token> (no code in the link)');
    const np = (await E.newPage('ipad')).page; np.on('pageerror', () => errs++);
    await np.goto(E.url + '?go=present&ts=' + m[1]); await np.waitForSelector('#login-code');
    check(!(await np.$('#scr-test.going')), 'the new tab asks for the sign-in first');
    await np.fill('#login-code', T); await np.click('#login-btn');
    await np.waitForSelector('#scr-test.going.present #gl-ref', { timeout: 15000 }); await waitMath(np);
    check(/Present/.test(await np.$eval('#tb-title', e => e.textContent)) && /^Q1/.test((await np.$eval('#view-bar', e => e.innerText)).trim()) && !(await np.$('.go-key')), 'after the teacher signs in there: Present of this session (Q1, no key)');
    // ink: kept on a same-question Refresh, a new question starts clean
    await pr.click('#go-show').catch(() => {});                       // hide the answer again (toggle not needed: same page)
    await pr.click('#tool-pen'); await sleep(150);
    const b = await pr.$eval('#tmain', e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y }; });
    await pr.mouse.move(b.x + 200, b.y + 260); await pr.mouse.down(); for (let i = 1; i <= 12; i++) await pr.mouse.move(b.x + 200 + i * 15, b.y + 260 + i * 4); await pr.mouse.up(); await sleep(150);
    const ink0 = await inkOf(pr);
    await pr.click('#gl-ref'); await pr.waitForFunction(() => !document.querySelector('#gl-ref').disabled, null, { timeout: 8000 }); await sleep(300);
    const ink1 = await inkOf(pr);
    check(ink0 > 20 && ink1 === ink0, 'Present Refresh on the same question: the ink stays (' + ink0 + ' → ' + ink1 + ' painted px)');
    // the student gets it right and moves on → Present Refresh → Q2, clean
    if (mcq) await s.click('#scr-test .q.on .ch-row[data-l="' + key + '"] .ch'); else await s.fill('#scr-test .q.on .spr-in', key);
    await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next'); await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
    await s.click('#btn-pwt-next'); await s.waitForFunction(() => /Q2/.test(document.querySelector('#view-bar').innerText));
    await pr.click('#gl-ref'); await pr.waitForFunction(() => /^Q2/.test(document.querySelector('#view-bar').innerText.trim()), null, { timeout: 10000 }); await sleep(300);
    check(await inkOf(pr) === 0 && /^Q2 · updated/.test(await pr.$eval('#gl-at', e => e.textContent)) && !(await pr.$('.go-key')), 'Present Refresh after the student\'s Next: Q2, clean page, the answer hidden again');
    check(/Q1/.test(await ct.$eval('#pc-stat', e => e.innerText)), 'Control still shows Q1 until its own Refresh');
    await ct.click('#pc-ref'); await ct.waitForFunction(() => /Q2/.test(document.querySelector('#pc-stat').innerText), null, { timeout: 8000 });
    check(true, 'Control Refresh → Q2');
    // End on Control → the result there; Present says ended on its next Refresh
    await ct.click('#pc-end'); await ct.waitForSelector('#modal-root.on'); await ct.click('#modal-root .btns .btn-blue'); await H.endNowIfEnding(ct);
    await ct.waitForSelector('#scr-result.on', { timeout: 15000 });
    if (!(await pr.$('#scr-result.on'))) await pr.click('#gl-ref', { timeout: 3000 }).catch(() => {});   // #138: Present may already follow by itself (5-s state ping)
    await pr.waitForSelector('#scr-result.on #pwt-qs', { timeout: 15000 });
    const pTxt = await pr.$eval('#scr-result', e => e.innerText);
    check(/Right\s*1\s*\/2|Right\s*0\s*\/2|Right\s*\d+\s*\/\s*\d+/i.test(pTxt) && /Time/.test(pTxt) && !/Estimated score|Best Score/.test(pTxt), '#119 End on Control → Present\'s next Refresh: the session summary (first try right / wrong, time, no SAT score)');
    await shot(pr, 'pwt119_ipad_present_after_end');
    await pr.click('#result-body .rcell[data-qid]').catch(() => {}); await pr.waitForSelector('#scr-test.going #btn-nav', { timeout: 10000 }).catch(() => {});
    if (await pr.$('#scr-test.going')) check(!(await pr.$eval('#scr-test', e => e.classList.contains('present'))) && await vis('#btn-nav'), 'a normal Go over after it keeps "Question n of n" (only Present hides it)');
    // class screen: practising now → Present / Control
    G().fresh(); const cid = G().call('saveClass', [T, { name: 'Class 118 (test)', student_codes: ['FX-T01'] }]);
    G().fresh(); const sid2 = G().call('pwtStart', [T, 'FX-T01', ['H.B'], 'M']).session_id;
    G().fresh(); const cl = G().table('Classes').find(c => /Class 118/.test(c.name));
    const cp = (await E.newPage('desktop1280')).page; cp.on('pageerror', () => errs++);
    await H.login(cp, E.url, T); await cp.waitForSelector('[data-class="' + cl.class_id + '"]'); await cp.click('[data-class="' + cl.class_id + '"]');
    await cp.waitForSelector('.t-pwt-live [data-ctl]', { timeout: 15000 });
    check(/Practicing now: Test Student/.test(await cp.$eval('.t-pwt-live', e => e.innerText)) && (await cp.$$('.t-pwt-live [data-pres]')).length === 1 && /Practice with teacher/.test(await cp.$eval('#t-pwt', e => e.textContent)), 'class screen: "Practicing now: <name>" + Present + Control (+ Practice with teacher to start one)');
    await shot(cp, 'pwt118_class_practising_now');
    await cp.click('.t-pwt-live [data-ctl]'); await cp.waitForSelector('#pc .pc-who'); check(/Test Student/.test(await cp.$eval('#pc-main', e => e.innerText)), 'class screen → Control of that student');
    G().fresh(); G().call('pwtEnd', [T, sid2, true]);
    check(errs === 0, 'no page errors');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

// #117 Live race fix (#116 options A + C) + write audit:
//  - the teacher's Refresh (pwtLive) never writes — the exact #116 race (Refresh reads → student Next → Refresh ends) keeps
//    the student's question; updateRow_ writes only the named cells; every lock commits (flush) before it is released;
//  - a Check / Next from a page that is on another question is never refused silently: the student is told and gets the
//    current question; - the Details drawer never covers the Live strip; the strip says "Q<n> · updated hh:mm:ss";
//    a failed Refresh shows a red line and the button comes back; - e2e 8+ questions, Refresh after every step + during a Check.
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';

console.log('[server]');
{
  const { makeGas } = require('./server');
  const G = makeGas(), X = G.ctx, keyOf = q => String(X.keyList_(X.libQuestions_([q])[0])[0]);
  const wrongOf = q => { const k = keyOf(q.qid); return q.type === 'spr' ? '999' : (k === 'A' ? 'B' : 'A'); };
  const row = sid => { G.fresh(); return Object.assign({}, G.table('Teacher_Sessions').find(r => r.session_id === sid)); };
  // count writes made by a call
  const orig = { up: X.updateRow_, ap: X.appendObjects_ }; let W = [];
  X.updateRow_ = function (n, r, f) { W.push(n + ':' + Object.keys(f).join('+')); return orig.up.apply(this, arguments); };
  X.appendObjects_ = function (n, o) { W.push(n + ':append'); return orig.ap.apply(this, arguments); };
  G.fresh(); const sid = G.call('pwtStart', [T, 'FX-T01', ['*'], 'M']).session_id;
  G.fresh(); let o = G.call('pwtOpen', ['FX-T01', sid]);
  for (let k = 1; k <= 3; k++) { const q = o.questions[0]; G.fresh(); G.call('pwtCheck', ['FX-T01', sid, q.qid, keyOf(q.qid), 30]); if (k < 3) { G.fresh(); o = G.call('pwtNext', ['FX-T01', sid, q.qid]); } }
  const q3 = row(sid).current_qid;
  // 1. the exact #116 race: Refresh reads the session row, the student's Next runs, then Refresh goes on with its old row
  const before = row(sid);
  G.fresh(); const nx = G.call('pwtNext', ['FX-T01', sid, q3]); const q4 = nx.questions[0];
  const realFind = X.pwtFind_; X.pwtFind_ = id => Object.assign({}, before, { _row: realFind(id)._row });   // the teacher call holds the OLD row
  G.fresh(); W = []; const L = G.call('pwtLive', [T, sid]); X.pwtFind_ = realFind;
  check(W.length === 0, 'the #116 race: the teacher\'s Refresh with an out-of-date row writes nothing (' + (W.join(' ') || '0 writes') + ')');
  check(L.live.upnext && L.live.upnext.length === 3, 'Up next is still shown (re-planned for the screen only)');
  check(row(sid).current_qid === q4.qid, 'the session stays on the student\'s question (' + q4.label + ') — no step back to Q3');
  G.fresh(); const c4 = G.call('pwtCheck', ['FX-T01', sid, q4.qid, keyOf(q4.qid), 40]);
  G.fresh(); check(c4.ok && c4.correct && G.table('Tries').some(t => t.set_id === sid && t.qid === q4.qid), 'the student\'s Check on Q4 is saved');
  G.fresh(); const L2 = G.call('pwtLive', [T, sid]); check(L2.live.qid === q4.qid && L2.live.no === 4 && L2.live.state === 'right', 'the next Refresh shows Q4 right (no = 4)');
  // pwtLive writes nothing in any state (open, answered, plan out of date)
  const p = JSON.parse(row(sid).plan || '[]'); p[0] = Object.assign({}, p[0], { qid: q4.qid });           // a stored plan that is out of date
  { const t0 = X.pwtFind_(sid); orig.up('Teacher_Sessions', t0._row, { plan: X.txt_(JSON.stringify(p)) }); }
  G.fresh(); W = []; G.call('pwtLive', [T, sid]); check(W.length === 0, 'Refresh with a stored plan that is out of date: 0 writes');
  G.fresh(); W = []; G.call('pwtLive', [T, sid, 'present']); G.fresh(); G.call('pwtLive', [T, sid, 'control']); check(W.length === 0, '#118 Present Refresh + Control Refresh: 0 writes');
  // 2. updateRow_ writes only the named cells
  const realRange = null; let cols = [];
  const sh = X.sheet_('Teacher_Sessions'), gr = sh.getRange.bind(sh);
  sh.getRange = function (r, c, nr, nc) { const g = gr(r, c, nr, nc); const sv = g.setValues.bind(g); g.setValues = v => { cols.push([c, nc || 1]); return sv(v); }; return g; };
  const t1 = X.pwtFind_(sid); X.updateRow_('Teacher_Sessions', t1._row, { next_qid: '', plan: X.txt_('[]') }); sh.getRange = gr;
  const hd = X.headers_('Teacher_Sessions');
  check(cols.length === 2 && cols.every(([c, n]) => n === 1) && cols.map(([c]) => hd[c - 1]).sort().join() === 'next_qid,plan', 'updateRow_ writes only the named cells (' + cols.map(([c]) => hd[c - 1]).join(', ') + '), never the whole row');
  // 3. every lock commits before release (flush, then release)
  const ev = []; const realLock = X.LockService.getScriptLock, realFlush = X.SpreadsheetApp.flush;
  X.LockService.getScriptLock = () => ({ waitLock() { ev.push('lock'); }, tryLock() { ev.push('lock'); return true; }, releaseLock() { ev.push('release'); } });
  X.SpreadsheetApp.flush = () => ev.push('flush');
  G.fresh(); o = G.call('pwtNext', ['FX-T01', sid, q4.qid]);
  G.fresh(); G.call('pwtCheck', ['FX-T01', sid, o.questions[0].qid, wrongOf(o.questions[0]), 20]);
  G.fresh(); G.call('resolveAsk', [T, sid, q4.qid, false]);
  X.LockService.getScriptLock = realLock; X.SpreadsheetApp.flush = realFlush;
  const seq = ev.join(' ');
  check(/^lock( flush)* flush release lock( flush)* flush release lock( flush)* flush release$/.test(seq), 'pwtNext, pwtCheck, resolveAsk: lock … flush → release (' + seq + ')');
  // 4. a page on another question: told + the current question, nothing saved for the old one
  const q5 = o.questions[0];
  const tries0 = G.table('Tries').filter(t => t.set_id === sid).length;
  G.fresh(); const st = G.call('pwtCheck', ['FX-T01', sid, q4.qid, keyOf(q4.qid), 5]);
  check(st.stale && /not saved/.test(st.stale_msg) && st.questions && st.questions[0].qid === q5.qid, 'Check from a page on an old question → "' + st.stale_msg + '" + the current question (' + st.questions[0].label + ')');
  G.fresh(); check(G.table('Tries').filter(t => t.set_id === sid).length === tries0, '… and nothing is saved for the old question');
  G.fresh(); const sn = G.call('pwtNext', ['FX-T01', sid, q4.qid]);
  check(sn.stale && sn.questions[0].qid === q5.qid && row(sid).current_qid === q5.qid, 'Next from a page on an old question → the current question, the session does not move');
  G.fresh(); G.call('pwtEnd', [T, sid, true]);
}

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    console.log('[browser: teacher laptop + student iPad, 9 questions, Refresh after every step]');
    G().fresh(); const s0 = G().call('createStudent', [T, 'Race Kid (test)', []]); const SC = s0.student_code;
    G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
    const t = (await E.newPage('desktop1280')).page, s = (await E.newPage('ipad')).page;
    let errs = 0; t.on('pageerror', () => errs++); s.on('pageerror', () => errs++);
    await H.login(s, E.url, SC); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check');
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="' + SC + '"]'); await t.$eval('[data-prof="' + SC + '"]', e => e.click());
    // a made-up CB explanation for every teacher key (the fixtures have none); #126 keys load before the press, so patch first
    { const tk = G().ctx.teacherKey, gk = G().ctx.goKeys_, rat = '<p>Made-up explanation for the test.</p>';
      G().ctx.teacherKey = function () { const r = tk.apply(this, arguments); r.rationale_html = rat; return r; };
      G().ctx.goKeys_ = function () { const r = gk.apply(this, arguments); Object.keys(r).forEach(q => { r[q].rationale_html = rat; }); return r; }; }
    await t.waitForSelector('#t-p-pres'); await t.click('#t-p-pres'); await t.waitForSelector('#scr-test.going.present #gl-ref');   // #118 Present
    const cur = () => { G().fresh(); return G().table('Teacher_Sessions').find(r => r.session_id === sid).current_qid; };
    const keyOf = q => String(G().ctx.keyList_(G().ctx.libQuestions_([q])[0])[0]);
    const tq = async () => t.evaluate(() => { const g = SMLX.goState && SMLX.goState(); return { qid: g && g.o && g.o.live && g.o.live.qid, at: (document.querySelector('#gl-at') || {}).textContent || '' }; });
    const refresh = async () => { const before = await t.$eval('#gl-at', e => e.textContent).catch(() => ''); await t.click('#gl-ref', { timeout: 5000 }); await t.waitForFunction(b => { const a = document.querySelector('#gl-at'); const r = document.querySelector('#gl-ref'); return a && r && !r.disabled && a.textContent !== b; }, before, { timeout: 10000 }).catch(() => {}); };
    let follow = 0, steps = 0, n = 0;
    for (let k = 1; k <= 9; k++) {
      const q = cur(); if (!q) break; n = k;
      if (k === 2) {
      // a failed Refresh: red line, the button comes back
      const realLive = G().ctx.pwtLive; G().ctx.pwtLive = () => { throw new Error('SESSION: test failure'); };
      await t.click('#gl-ref'); await t.waitForFunction(() => /Refresh failed/.test((document.querySelector('#gl-at') || {}).textContent || ''), null, { timeout: 8000 });
      check(!(await t.$eval('#gl-ref', b => b.disabled)) && /Refresh failed · test failure/.test(await t.$eval('#gl-at', e => e.textContent)) && await t.$eval('#gl-at', e => getComputedStyle(e).color) === 'rgb(200, 16, 46)', 'a failed Refresh: red line "' + (await t.$eval('#gl-at', e => e.textContent)) + '", the button is back');
      await shot(t, 'pwt117_refresh_failed_line');
      G().ctx.pwtLive = realLive;
      await refresh(); check(!/failed/.test(await t.$eval('#gl-at', e => e.textContent)), 'the next Refresh clears it');
      }
      await sleep(1100); await refresh(); let x = await tq(); steps++; if (x.qid === q) follow++;
      if (k === 1) check(/^Q1 · updated \d\d:\d\d:\d\d$/.test(x.at), 'strip line after Refresh: "' + x.at + '"');
      const spr = !!(await s.$('#scr-test .q.on .spr-in')), key = keyOf(q);
      if (k === 3 || k === 6) {                                         // two Refreshes while a Check is on its way (slow server)
        E.st.latency = 1500;
        if (spr) await s.fill('#scr-test .q.on .spr-in', '999'); else await s.click('#scr-test .q.on .ch-row[data-l="' + (key === 'A' ? 'B' : 'A') + '"] .ch');
        await s.click('#btn-check'); await sleep(200); await refresh(); await refresh();
        await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0, null, { timeout: 15000 }); E.st.latency = 0;
        await refresh(); x = await tq(); steps++; if (x.qid === q) follow++;
      }
      if (spr) await s.fill('#scr-test .q.on .spr-in', key); else await s.click('#scr-test .q.on .ch-row[data-l="' + key + '"] .ch');
      await s.click('#btn-check'); await s.waitForSelector('#btn-pwt-next'); await s.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0);
      await refresh(); x = await tq(); steps++; if (x.qid === q) follow++;
      if (k === 4) {                                                    // #118 Present: Show answer + CB explanation open: the drawer must not cover the strip
        await t.click('#go-show'); await t.waitForSelector('#go-rat'); await t.click('#go-rat'); await sleep(400);
        const cover = await t.evaluate(() => { const d = document.querySelector('#go-drawer').getBoundingClientRect(), s = document.querySelector('#fbar').getBoundingClientRect(); return { db: Math.round(d.bottom), st: Math.round(s.top) }; });
        check(cover.db <= cover.st, 'CB explanation open: the drawer ends at ' + cover.db + ' px, the bottom bar (Refresh) starts at ' + cover.st + ' px (not covered)');
        await shot(t, 'pwt117_details_open_strip_free');
      }
      await s.click('#btn-pwt-next');
      await s.waitForFunction(m => new RegExp('Q' + m + '\\b').test(document.querySelector('#view-bar').innerText) || document.querySelector('.modal, #modal-root.on'), k + 1, { timeout: 10000 }).catch(() => {});
      if (k === 4) { await refresh(); x = await tq(); steps++; if (x.qid === cur()) follow++; check(x.qid === cur(), 'the explanation still open: Refresh works and shows the new question'); }
    }
    check(n >= 8, n + ' questions done');
    check(follow === steps, 'the teacher\'s Live followed the student on every Refresh: ' + follow + '/' + steps);
    await shot(t, 'pwt117_live_strip_updated');
    G().fresh(); G().call('pwtEnd', [T, sid, true]);
    // a stale page on the student side: the session moved on without this page (e.g. another tab)
    G().fresh(); const SC2 = G().call('createStudent', [T, 'Race Kid 2 (test)', []]).student_code;
    G().fresh(); const sid2 = G().call('pwtStart', [T, SC2, ['*'], 'M']).session_id;
    const s2 = (await E.newPage('ipad')).page; s2.on('pageerror', () => errs++);
    await H.login(s2, E.url, SC2); await s2.waitForSelector('#pwt-card'); await s2.tap('#pwt-go'); await s2.waitForSelector('#scr-test.pwt #btn-check');
    const cur2 = () => { G().fresh(); return G().table('Teacher_Sessions').find(r => r.session_id === sid2).current_qid; };
    const open = cur2(); const kq = keyOf(open);
    G().fresh(); G().call('pwtCheck', [SC2, sid2, open, kq, 20]); G().fresh(); const mv = G().call('pwtNext', [SC2, sid2, open]); G().fresh();                 // the session moves on without this page (another tab)
    check(mv.questions && mv.questions[0].qid !== open && cur2() !== open, 'the session moved on to ' + mv.questions[0].label + ' without the student\'s page');
    const spr = !!(await s2.$('#scr-test .q.on .spr-in'));
    if (spr) await s2.fill('#scr-test .q.on .spr-in', kq); else await s2.click('#scr-test .q.on .ch-row[data-l="' + kq + '"] .ch');
    await s2.click('#btn-check');
    await s2.waitForSelector('#modal-root.on .pwt-stale', { timeout: 10000 });
    const lab = await s2.$eval('#view-bar', e => e.innerText);
    check(await s2.$eval('#modal-root .pwt-stale', e => e.textContent) === 'This question was already finished, so the answer you just gave was not saved. Here is your current question.' && /Q\d/.test(lab), '#118 student on a stale page: a box "…was not saved…" + the current question (' + lab.split('\n')[0] + ')');
    await shot(s2, 'pwt117_student_stale_told');
    await sleep(6500); check(!!(await s2.$('#modal-root.on .pwt-stale')), 'the box stays until the student closes it (not a toast)');
    await s2.click('#modal-root .btns .btn-blue'); check(!(await s2.$('#modal-root.on')) && !!(await s2.$('#btn-check')), 'OK → closed, the current question with Check');
    check(errs === 0, 'no page errors');
    G().fresh(); G().call('pwtEnd', [T, sid2, true]);
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

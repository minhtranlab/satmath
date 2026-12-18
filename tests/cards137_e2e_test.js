// #137 in the browser: the teacher home = one card per student (laptop + iPad), hidden test students only with "Show test
// students" (home + the Assign picker), a card opens the student page; the student's ↻ on Home and My skills.
const H = require('./h'); const { check, sleep, shot } = H;
const T = 'TEACH-FX-9';
(async () => {
  const E = await H.setup();
  let errs = 0;
  try {
    const C = () => E.st.gas.ctx;
    C().withLock_(() => C().updateRow_('Students', C().readTable_('Students').rows.find(r => r.student_code === 'FX-T03')._row, { hidden: 'Yes' }));
    // a few more made-up students with work this week (cards with numbers for the screenshot)
    const ago = (d, h) => new Date(Date.now() - d * 86400000 - (h || 0) * 3600000).toISOString();
    C().readTable_('Batches').rows.forEach(b => { if (/^FX[1-5]$/.test(b.batch)) C().updateRow_('Batches', b._row, { live: 'Yes' }); });
    C().withLock_(() => {
      C().appendObjects_('Students', [{ student_code: 'FX-A1', name: 'Ann (test)', active: 'Yes', created_in: 'sheet' }, { student_code: 'FX-B2', name: 'Ben (test)', active: 'Yes', created_in: 'sheet' }, { student_code: 'FX-C3', name: 'Cleo (test)', active: 'Yes', created_in: 'sheet' }]);
      C().appendObjects_('Classes', [{ class_id: 'C-EV', name: 'Evening class', student_codes: 'FX-T01, FX-A1, FX-B2, FX-C3, FX-T03', active: 'Yes' }]);
      const resp = [], sets = [];
      const add = (code, sid, d, list) => { sets.push({ set_id: sid, student_code: code, kind: 'practice', n: list.length, status: 'submitted', submitted_at: ago(d), created_at: ago(d, 1) });
        list.forEach(([k, ok, ask, q], i) => resp.push({ set_id: sid, student_code: code, qid: q || 'FX1-00' + ((i % 8) + 1), order: i + 1, skill: k, difficulty: 'M', try1_answer: 'A', try1_correct: ok, best_correct: ok, time_answer_sec: 70, time_try1_sec: 75, profile: ok ? 'RIGHT' : 'WRONG', submitted_at: ago(d), asked: ask ? 1 : '', ask_status: ask ? 'open' : '' })); };
      add('FX-T01', 'S-E1', 1, [['H.B', 1], ['H.B', 1], ['P.C', 0], ['P.C', 0], ['P.C', 0], ['H.A', 1]]);
      const grp = {}; C().questionRows_().forEach(q => { if (String(q.version || 'A') !== 'B') (grp[q.skill + '|' + q.difficulty] = grp[q.skill + '|' + q.difficulty] || []).push(q); });
      const g6 = Object.values(grp).find(a => a.length >= 6).slice(0, 6);   // 6 right at one difficulty of one skill this week → blocks gained
      add('FX-A1', 'S-E2', 0, g6.map(q => [q.skill, 1, 0, q.qid]).concat([['H.B', 1], ['H.B', 1], ['Q.A', 1], ['Q.A', 0]]));
      add('FX-B2', 'S-E3', 2, [['Q.B', 1, 1], ['Q.B', 0, 1], ['H.C', 1], ['H.C', 1]]);
      C().appendObjects_('Sets', sets); C().appendObjects_('Responses', resp);
    });
    E.st.gas.fresh(); const g = C().createGoal(T, { target: 'st:FX-B2', goal: 5, freq: 1, mode: 'recommended' });
    E.st.gas.fresh(); const d0 = C().goalDayOf_(C().goalNowMs_()) - 2, gr = C().readTable_('Goals').rows.find(r => r.goal_id === g.goal_id), vs = JSON.parse(gr.versions); vs[0].from = d0;   // as if set 2 days ago
    C().withLock_(() => C().updateRow_('Goals', gr._row, { start: C().txt_(C().goalDayStr_(d0)), versions: C().txt_(JSON.stringify(vs)) }));
    for (const dev of ['desktop1280', 'ipad']) {
      const { page } = await E.newPage(dev); page.on('pageerror', e => { errs++; console.error(e.message); });
      await H.login(page, E.url, T); await page.waitForSelector('#t-students .t-scard');
      const names = await page.$$eval('#t-students .t-scard', a => a.map(x => x.getAttribute('data-prof')));
      check(names.includes('FX-T01') && names.includes('FX-A1') && !names.includes('FX-T03'), dev + ': one card per student; the hidden test student is not there (' + names.join(', ') + ')');
      const card = await page.$eval('#t-students [data-prof="FX-T01"]', e => e.innerText);
      check(/question(s)? this week/.test(card) && /Last active|Not started yet/.test(card), dev + ': card: last active · questions this week');
      check(/Classes/.test(await page.$eval('#t-body', e => e.innerText)) && !!(await page.$('[data-class="C-EV"]')) && !/Second \(test\)/.test(await page.$eval('[data-class="C-EV"]', e => e.innerText)), dev + ': the classes are still on the home (below the cards); the class card leaves the test student out');
      const t1 = await page.$eval('#t-students [data-prof="FX-T01"]', e => e.innerText), b2 = await page.$eval('#t-students [data-prof="FX-B2"]', e => e.innerText);
      const a1 = await page.$eval('#t-students [data-prof="FX-A1"]', e => e.innerText);
      check(/\+\d+ blocks?/.test(a1), dev + ': blocks gained this week (My skills): "' + (a1.match(/\+\d+ blocks?/) || [''])[0] + '"');
      check(/Needs help/.test(t1) && /3 wrong in a row/.test(t1) && /2 asked/.test(b2) && /Daily goal: \d+ owed/.test(b2), dev + ': Needs help (3 wrong in a row · a skill) · "2 asked" · "Daily goal: n owed"');
      await shot(page, 'card137_home_' + (dev === 'ipad' ? 'ipad' : 'laptop'));
      if (dev === 'desktop1280') {
        await page.click('#t-show-test'); await sleep(150);
        check(!!(await page.$('#t-students [data-prof="FX-T03"] .sc-chip.test')), '"Show test students" → the test student\'s card, marked Test');
        await page.click('#t-show-test'); await sleep(150);
        await page.$eval('#t-students [data-prof="FX-T01"]', e => e.click()); await page.waitForSelector('#t-p-asg');
        check(true, 'a card → the student page');
        await page.click('#t-p-asg'); await page.waitForSelector('#b-to');
        const opts = await page.$$eval('#b-to option', a => a.map(o => o.value));
        check(!opts.includes('st:FX-T03') && !!(await page.$('#b-show-test')), 'New assignment → To: no test student; "Show test students" is there');
        await page.click('#b-show-test'); await sleep(100);
        check((await page.$$eval('#b-to option', a => a.map(o => o.value))).includes('st:FX-T03') && await page.$eval('#b-to', e => e.value) === 'st:FX-T01', 'ticked → the test student is in the list (the choice stays)');
      }
    }
    // ---- student ↻
    const { page: s } = await E.newPage('phone'); s.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(s, E.url, 'FX-T01'); await s.waitForSelector('#home-rf');
    let n0 = E.st.rpcLog.length;
    await s.click('#home-rf'); await s.waitForFunction(() => !document.querySelector('#home-rf').disabled);
    const hc = E.st.rpcLog.slice(n0).filter(x => x.fn === 'homeData');
    check(hc.length === 1 && hc[0].args && hc[0].args[1] === true, 'Home ↻ → homeData read fresh (not the cached copy)');
    await shot(s, 'card137_student_home');
    await s.click('[data-top="skills"]'); await s.waitForSelector('#ms-rf');
    n0 = E.st.rpcLog.length;
    await s.click('#ms-rf'); await s.waitForFunction(() => { const b = document.querySelector('#ms-rf'); return b && !b.disabled; });
    check(E.st.rpcLog.slice(n0).some(x => x.fn === 'mySkills' && x.args && x.args[1] === true), 'My skills ↻ → mySkills read fresh');
    check(await s.evaluate(() => { try { return !!localStorage.getItem('sml_ms|FX-T01'); } catch (e) { return false; } }), 'My skills keeps its last copy on the device (shown at once next time)');
    check(errs === 0, 'no page errors');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

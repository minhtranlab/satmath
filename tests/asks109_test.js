// #109 Asked page (teacher): filter by Class (All classes + each class) and Student (All students + the class's students);
// only matching rows show, the top bar keeps the total open count, Resolve + Go over stay on each row, the choice is kept
// for the session. asksInbox rows carry the student's classes (a student in 2 classes shows under both).
const H = require('./h'); const { check, sleep, shot } = H;
const T = 'TEACH-FX-9';

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    console.log('[server: asksInbox carries classes + the lists for the filter]');
    const g = G();
    g.fresh(); const third = g.call('createStudent', [T, 'Third (test)', []]).student_code;
    g.fresh(); g.call('saveClass', [T, { name: 'Pair (test)', student_codes: ['FX-T01', 'FX-T03'] }]);
    g.fresh(); g.call('saveClass', [T, { name: 'Solo (test)', student_codes: ['FX-T01'] }]);
    const ask = (code, n, note) => {
      g.fresh(); const sp = g.call('startPractice', [code, 'H.B', 5]); g.fresh();
      const t = g.call('getSet', [code, sp.set_id, {}]); const ans = {}; t.questions.forEach(q => { ans[q.qid] = q.type === 'spr' ? '7' : 'A'; });
      const ev = [{ part: 'P', t_ms: 0, qid: null, type: 'part_start', value: 'P' }];
      t.questions.forEach((q, i) => ev.push({ part: 'P', t_ms: i * 40000 + 1000, qid: q.qid, type: 'q_enter', value: i + 1 }, { part: 'P', t_ms: i * 40000 + 30000, qid: q.qid, type: 'select', value: ans[q.qid] }, { part: 'P', t_ms: i * 40000 + 39000, qid: q.qid, type: 'q_leave', value: null }));
      g.fresh(); g.call('submit', [code, sp.set_id, { state: { v: 1, current_part: 'P', phase: 'review', part_starts: { P: Date.now() - 600000 }, ended: {}, parts: { P: { cur: 0, ans, elim: {}, mark: {}, ask: {}, hl: {} } } }, events: ev, ev_from: 0, copy: t.copy }]);
      for (let i = 0; i < n; i++) { g.fresh(); g.call('askTeacher', [code, sp.set_id, t.questions[i].qid, true, note + ' ' + (i + 1)]); }
    };
    ask('FX-T01', 2, 'first'); ask('FX-T03', 1, 'second'); ask(third, 1, 'third');
    g.fresh(); const ib = g.call('asksInbox', [T]);
    const cid = n => ib.classes.find(c => c.name === n).id, P2 = cid('Pair (test)'), S1 = cid('Solo (test)');
    check(ib.asks.length === 4, 'inbox: 4 open asks (2 + 1 + 1)');
    check(ib.asks.filter(a => a.student_code === 'FX-T01').every(a => a.classes.indexOf(P2) >= 0 && a.classes.indexOf(S1) >= 0), 'a student in 2 classes carries both (shows under both)');
    check(ib.asks.filter(a => a.student_code === 'FX-T03').every(a => a.classes.join() === P2) && ib.asks.filter(a => a.student_code === third).every(a => !a.classes.length), 'one class / no class');
    check(ib.classes.length === 2 && ib.students.some(s => s.code === third) && !ib.students.some(s => s.code === 'FX-T02'), 'lists for the filter: 2 classes; active students only');

    console.log('[teacher page: Asked with a filter]');
    const { page, ctx } = await E.newPage('desktop1280');
    await H.login(page, E.url, T); await page.waitForSelector('[data-prof="FX-T01"]');
    await page.click('[data-go="asks"]'); await page.waitForSelector('#t-askf-c');
    const rows = () => page.$$eval('#t-asks tr', t => t.length - 1).catch(() => 0);
    const topN = () => page.textContent('#t-asks-n');
    check(await rows() === 4 && (await topN()).trim() === '(4)', 'All classes / All students → 4 rows; top bar (4)');
    const opts = sel => page.$$eval(sel + ' option', o => o.map(x => x.textContent));
    check((await opts('#t-askf-c')).join('|') === 'All classes|Pair (test)|Solo (test)', 'Class dropdown: All classes + each class');
    check((await opts('#t-askf-s')).join('|') === 'All students|Second (test) (1)|Test Student (test) (2)|Third (test) (1)', 'Student dropdown (#111): All students + only students with open questions, with the count');
    await page.selectOption('#t-askf-c', P2); await sleep(100);
    check(await rows() === 3 && (await opts('#t-askf-s')).join('|') === 'All students|Second (test) (1)|Test Student (test) (2)', 'Class "Pair" → 3 rows (Test Student 2 + Second 1); Student list = the class\'s askers + counts');
    check((await topN()).trim() === '(4)' && /3 of 4/.test(await page.textContent('#t-askf-n')), 'the top bar keeps the total (4); "3 of 4"');
    await page.selectOption('#t-askf-s', 'FX-T03'); await sleep(100);
    const names = await page.$$eval('#t-asks tr td:nth-child(2)', t => t.map(x => x.textContent));
    check(names.length === 1 && names[0] === 'Second (test)', 'Student "Second" → only that row');
    check(await page.$$eval('#t-asks [data-res]', b => b.length) === 1 && await page.$$eval('#t-asks [data-open]', b => b.length) === 1, 'Resolve + Go over on the row');
    await shot(page, 'asks109_filter');
    await page.selectOption('#t-askf-c', S1); await sleep(100);
    check(await page.inputValue('#t-askf-s') === '' && await rows() === 2, 'Class "Solo" → the student choice resets (Second is not in it); 2 rows (Test Student, also in Pair)');
    // Resolve inside the filter: the row goes, the total drops, the filter stays
    await page.click('#t-asks [data-res]'); await sleep(400);
    check(await rows() === 2 && await page.$$eval('#t-asks tr.t-res', x => x.length) === 1 && (await topN()).trim() === '(3)' && await page.inputValue('#t-askf-c') === S1, '#111 Resolve → the row stays greyed ("Resolved · Undo"), top bar (3), filter kept');
    // the choice is kept while the page is open: Go over and back
    await page.click('#t-asks [data-open]'); await page.waitForSelector('#scr-test.going #go-show');
    await page.click('#btn-view-back'); await page.waitForSelector('#t-askf-c');
    check(await page.inputValue('#t-askf-c') === S1, 'back to Asked → the class filter is still chosen (this session)');
    check(await page.$$eval('#t-asks tr.t-res', x => x.length) === 1, 'back from Go over (same page) → the resolved row is still there with Undo');
    await page.click('#t-brand'); await page.waitForSelector('[data-prof="FX-T01"]');
    await page.click('[data-go="asks"]'); await page.waitForSelector('#t-askf-c');
    await page.selectOption('#t-askf-c', ''); await sleep(100);
    const rn = await rows(), rr = await page.$$eval('#t-asks tr.t-res', x => x.length);
    check(rn === 3 && rr === 0, 'left the page (Home) and came back → the 3 open rows; the resolved one is gone (' + rn + ' rows, ' + rr + ' resolved)');
    // a filter with nothing: Third is in no class → Pair + Third = none
    await page.selectOption('#t-askf-c', P2); await sleep(80);
    check(!(await opts('#t-askf-s')).includes('Third (test)'), 'a student in no class is only under All classes');
    await ctx.close();
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

// #136 Daily goal, in the browser (TEST students only): phone home card (ring 5 → answer 3 → the next day 7 "includes 2 owed"
// → 3 days skipped → 15 = the cap), Done ✓ · next set; the teacher builder (Daily goal kind, Recommended / Choose topics)
// creates a goal; the Assignment tab row (Pause / Edit / Stop); the student page + class screen line + strip, the partly-done
// day opens its Result. Server clock moved with the mock's Date (G.shift).
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9', ST = 'FX-T01', HR = 3600000, DAY = 86400000;
(async () => {
  const E = await H.setup();
  let errs = 0;
  try {
    const G = () => E.st.gas, C = () => E.st.gas.ctx;
    C().readTable_('Batches').rows.forEach(b => { if (/^FX[1-5]$/.test(b.batch)) C().updateRow_('Batches', b._row, { live: 'Yes' }); });
    const begin = async p => { await p.waitForSelector('#btn-begin, #qwrap .q.on', { state: 'visible' }); if (await p.$('#btn-begin:visible')) await p.click('#btn-begin'); await p.waitForSelector('#qwrap .q.on'); };
    const setClock = ms => G().shift(ms - C().goalNowMs_());
    const at = (d, hh) => d * DAY - 7 * HR + hh * HR;
    G().fresh(); const D0 = C().goalDayOf_(C().goalNowMs_()) + 1;
    setClock(at(D0, 9));                                                    // day 1, 09:00 Asia/Saigon
    // ---- the teacher builds it in the app
    const { page: t } = await E.newPage();
    t.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="' + ST + '"]');
    await t.$eval('[data-prof="' + ST + '"]', e => e.click()); await t.waitForSelector('#t-p-asg');
    await t.click('#t-p-asg'); await t.waitForSelector('#b-kind-goal');
    await t.click('#b-kind-goal'); await t.waitForSelector('#b-goalpub');
    check(await t.$eval('#b-title-l', e => getComputedStyle(e).display === 'none') && /Start/.test(await t.$eval('#b-from-t', e => e.textContent)) && /End/.test(await t.$eval('#b-due-t', e => e.textContent)), 'builder → Daily goal: no title box (always "Daily goal"), Start / End (optional)');
    await t.click('[data-gm="choose"]'); await t.waitForSelector('[data-gt]');
    const nTopics = await t.$$eval('[data-gt]', a => a.length);
    check(nTopics > 30, 'Choose topics: skills + sub-skills to tick (' + nTopics + ')');
    await t.$eval('[data-gt][value="H.B"]', e => e.click()); await t.$eval('[data-gt][value="S.D"]', e => e.click());
    await shot(t, 'goal136_teacher_builder');
    await t.click('[data-gm="recommended"]');
    check(!(await t.$('[data-gt]')), 'back to Recommended: the topic list goes away');
    await t.click('#b-goalpub');
    await t.waitForSelector('#t-gcur [data-gid]', { timeout: 15000 });
    const row = await t.$eval('#t-gcur', e => e.innerText);
    check(/Daily goal · 5\/day/.test(row) && /Recommended topics/.test(row) && /Pause/.test(row) && /Edit/.test(row) && /Stop/.test(row), 'Assignment tab → Current: "Daily goal · 5/day · Recommended topics" with Pause / Edit / Stop');
    await shot(t, 'goal136_teacher_current');
    G().fresh(); const GID = C().readTable_('Goals').rows[0].goal_id;
    // ---- the student on a phone
    const { page: s } = await E.newPage('phone');
    s.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(s, E.url, ST); await s.waitForSelector('#assigned.goal-card');
    const c1 = await s.$eval('#assigned', e => e.innerText);
    check(/Daily goal/.test(c1) && /\b5\b/.test(await s.$eval('#assigned .hz-ring', e => e.innerText)) && /Start/.test(c1), 'phone home: "Daily goal" focus card, ring 5, Start');
    await shot(s, 'goal136_phone_home');
    await s.click('#goal-go'); await begin(s); await waitMath(s);
    check(await s.$$eval('#qwrap .q', a => a.length) === 5, 'Start → a set of 5 (the normal test screen)');
    for (let i = 0; i < 5; i++) {
      const box = await s.$('#qwrap .q.on');
      if (i < 3) { const spr = await box.$('.spr-in'); if (spr) { await spr.fill('2'); await spr.press('Tab'); } else { const ch = await box.$$('.ch'); await ch[0].click(); } await sleep(150); }
      await s.click('#btn-next'); await sleep(150);
    }
    await s.waitForSelector('#v-review.on'); await s.click('#btn-save-later');
    await s.waitForSelector('#assigned.goal-card');
    check(/3\/5/.test(await s.$eval('#assigned .hz-ring', e => e.innerText)) && /Continue/.test(await s.$eval('#goal-go', e => e.textContent)), 'Save and continue later → card: 3/5 done, Continue');
    // ---- the next day: 2 owed
    setClock(at(D0 + 1, 7));
    await s.reload(); await s.waitForSelector('#assigned.goal-card');
    const c2 = await s.$eval('#assigned', e => e.innerText);
    check(/\b7\b/.test(await s.$eval('#assigned .hz-ring', e => e.innerText)) && /includes 2 owed/.test(c2), 'next day: ring 7, "includes 2 owed"');
    await shot(s, 'goal136_phone_owed');
    // ---- 3 days with nothing → 15 (cap)
    setClock(at(D0 + 4, 8));
    await s.reload(); await s.waitForSelector('#assigned.goal-card');
    check(/\b15\b/.test(await s.$eval('#assigned .hz-ring', e => e.innerText)) && /includes 15 owed/.test(await s.$eval('#assigned', e => e.innerText)), '3 days skipped → ring 15 = 3 × 5 (the cap)');
    // ---- do it all → Done ✓ · next set
    await s.click('#goal-go'); await begin(s); await waitMath(s);
    const n5 = await s.$$eval('#qwrap .q', a => a.length);
    for (let i = 0; i < n5; i++) {
      const box = await s.$('#qwrap .q.on'), spr = await box.$('.spr-in');
      if (spr) { await spr.fill('2'); await spr.press('Tab'); } else { const ch = await box.$$('.ch'); await ch[1 % ch.length].click(); }
      await sleep(80); await s.click('#btn-next'); await sleep(80);
    }
    await s.waitForSelector('#v-review.on'); await s.click('#btn-next'); await s.waitForSelector('#modal-root.on');
    await s.click('#modal-root .btns button:last-child'); await s.waitForSelector('#score-first');
    check(n5 === 15 && /\/15$/.test(await s.$eval('#score-first .v', e => e.textContent)), 'the set of 15 is submitted → the normal Result (First Try x/15)');
    await s.reload(); await s.waitForSelector('#assigned.goal-card');
    const c5 = await s.$eval('#assigned', e => e.innerText);
    check(/Done ✓ · next set/.test(c5) && /See result/.test(c5), 'card: "Done ✓ · next set ' + (c5.match(/next set (\w+ \d+\/\d+)/) || [])[1] + '", See result');
    await shot(s, 'goal136_phone_done');
    // ---- the teacher's student page: line + strip; the partly-done day → its Result
    await t.click('#t-brand'); await t.waitForSelector('[data-prof="' + ST + '"]');
    await t.$eval('[data-prof="' + ST + '"]', e => e.click()); await t.waitForSelector('#t-goals .t-gline');
    const ln = await t.$eval('#t-goals', e => e.innerText);
    check(/Daily goal 5\/day/.test(ln) && /owed 0/.test(ln) && /missed in total 7/.test(ln) && /last 7 days 1\/5 periods done/.test(ln), 'student page: "Daily goal 5/day · last 7 days 1/5 periods done · owed 0 · missed in total 7"');
    const strip = await t.$$eval('#t-goals .t-gp', a => a.map(x => x.className.replace('t-gp ', '')).join(','));
    check(strip === 'partial,missed,missed,missed,done' && await t.$eval('#t-goals .t-gp.done', e => e.textContent) === '✓', 'strip: ◐ · · · ✓ (partly, 3 missed, done)');
    await shot(t, 'goal136_teacher_strip');
    await t.$eval('#t-goals button.t-gp.partial', e => e.click());
    await t.waitForSelector('#score-first', { timeout: 15000 });
    check(/\/3$/.test(await t.$eval('#score-first .v', e => e.textContent)), 'tap ◐ → that day\'s Result (the 3 answered questions)');
    check(errs === 0, 'no page errors');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  E.st.gas.resetShift();
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

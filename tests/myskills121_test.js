// #121 My skills + the teacher's student page re-layout (Minh 02/12):
//  student home: "Focus now" under "Practise by skill" (≤ 3, name · "45% at Medium" · Practise 5), hidden when empty;
//  My skills: My progress (top, wide) → This week's gains → Why I miss questions → My mistakes = a pie (slice / legend →
//  panel: count + %, trend, Most in, See these questions) → Skill map; no Focus now there;
//  teacher's student page: My progress + the pie side by side at the top (stacked on a phone), no Focus now, sets last.
const H = require('./h'); const { check, sleep, waitMath } = H;
const path = require('path');
const T = 'TEACH-FX-9', DAY = 86400000;
const iso = d => new Date(Date.now() - d * DAY + 60000).toISOString();
const dm = n => { const x = new Date(Date.now() - n * DAY); return x.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][x.getMonth()]; };
let seq = 0;
let POOL = {};
const rows = (code, skill, sub, dif, d, oks, tags) => oks.map((ok, i) => ({ set_id: 'FXR-' + code + '-' + (++seq), student_code: code, qid: POOL[dif] ? POOL[dif][seq % POOL[dif].length] : 'FXR' + seq, order: 1, skill, subskill: sub,
  difficulty: dif, try1_correct: ok, best_correct: ok, profile: ok ? 'NORMAL_RIGHT' : 'NORMAL_WRONG', mistake_type: (tags && tags[i]) || '', submitted_at: iso(d) }));
const order = (p, root) => p.$$eval(root + ' .ms-card[id]', a => a.filter(e => !e.closest('.ms-tdet')).map(e => e.id));
const noSide = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const shot = (p, sel, name) => p.locator(sel).first().screenshot({ path: path.join(H.SHOTS, name + '.png') });

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    G().fresh(); G().ctx.livePool_().forEach(q => { const d = String(q.difficulty).toUpperCase(); (POOL[d] = POOL[d] || []).push(String(q.qid)); });
    G().fresh(); const SC = G().call('createStudent', [T, 'Mai Tran (test)', []]).student_code;
    G().ctx.appendObjects_('Responses', [].concat(
      rows(SC, 'H.B', 'H.B.1', 'E', 23, [1, 0, 1, 0], ['', 'Concept Gap', '', 'Misread A Detail']),
      rows(SC, 'H.B', 'H.B.2', 'M', 22, [0, 0, 1, 0], ['Concept Gap', 'Concept Gap', '', 'Careless Calculation']),
      rows(SC, 'H.B', 'H.B.1', 'E', 16, [1, 1, 0, 1], ['', '', 'Misread A Detail', '']),
      rows(SC, 'H.B', 'H.B.2', 'M', 15, [1, 0, 1, 0], ['', 'Concept Gap', '', "Didn't Understand The Question"]),
      rows(SC, 'H.B', 'H.B.2', 'M', 2, [1, 1, 0, 0, 1], ['', '', 'Concept Gap', 'Misread A Detail', '']),    // H.B Medium 50 % → Focus now
      rows(SC, 'P.C', 'P.C.1', 'E', 2, [1, 1, 1, 1, 1]),                                                         // P.C: +3 blocks this week
      rows(SC, 'H.A', 'H.A.2', 'H', 17, [0, 1, 0]), rows(SC, 'H.A', 'H.A.2', 'H', 1, [1, 0, 1, 1], ['', 'Careless Calculation', '', ''])));
    G().ctx.appendObjects_('Levels', [{ student_code: SC, skill: 'H.B', level: 'M', history: 'E→M ' + dm(3) }, { student_code: SC, skill: 'H.A', level: 'M', history: 'E→M ' + dm(12) }]);
    G().fresh();
    const hd = G().call('homeData', [SC]);
    check(hd.focus.length >= 1 && hd.focus.length <= 3 && hd.focus[0].k === 'H.B' && hd.focus[0].pct === 46 && hd.focus[0].d === 'M', 'homeData: Focus now (' + hd.focus.map(f => f.name + ' ' + f.pct + '% ' + f.d).join(', ') + ')');
    for (const dev of ['phone', 'desktop1280']) {
      const p = (await E.newPage(dev)).page; let errs = 0; p.on('pageerror', e => { errs++; console.error(e.message); });
      await H.login(p, E.url, SC); await p.waitForSelector('#home-focus');
      const hf = await p.evaluate(() => { const f = document.querySelector('#home-focus'), pk = document.querySelector('#home-list .sm-pick, #home-list .sm-box, #home-list [class*="sm-c1"]'); const kids = [...document.querySelectorAll('#home-list > *')]; return { txt: f.innerText, idx: kids.indexOf(f), prev: kids[kids.indexOf(f) - 1] && kids[kids.indexOf(f) - 1].className, n: f.querySelectorAll('.hm-frow').length, five: f.querySelectorAll('[data-ms-prac]').length }; });
      check(/Focus now/.test(hf.txt) && /46% at Medium/.test(hf.txt) && hf.n === hf.five && hf.n >= 1 && hf.n <= 3, dev + ': home "Focus now": ' + hf.n + ' row(s), name · "46% at Medium" · Practise 5');
      check(/sm-/.test(hf.prev || ''), dev + ': right under the "Practise by skill" box (' + hf.prev + ')');
      check(await noSide(p), dev + ': home, no sideways scroll');
      if (dev === 'phone') { await p.$eval('#home-focus', e => e.scrollIntoView({ block: 'center' })); await sleep(150); await shot(p, '#home-focus', 'ms121_home_focus_phone'); await p.screenshot({ path: path.join(H.SHOTS, 'ms121_home_phone.png') }); }
      else { await p.$eval('#home-focus', e => e.scrollIntoView({ block: 'center' })); await sleep(150); await p.screenshot({ path: path.join(H.SHOTS, 'ms121_home_desktop.png') }); }
      // My skills
      await p.click('#btn-myskills'); await p.waitForSelector('#scr-skills.on #ms-prog .ms-chart');
      const ord = await order(p, '#ms-main');
      check(ord.join() === 'ms-prog,ms-gains,ms-why,ms-mist,ms-map', dev + ': My skills order: ' + ord.join(' → ') + ' (no Focus now)');
      const g = await p.$eval('#ms-gains', e => e.innerText);
      check(/This week's gains/.test(g) && /\+3 blocks/.test(g) && /▲ Linear functions: Easy → Medium/.test(g), dev + ': gains: "' + g.replace(/\s+/g, ' ').slice(0, 120) + '"');
      check(!/▲ Linear functions: Easy → Medium/.test(await p.$eval('#ms-prog', e => e.innerText)) && /▲/.test(await p.$eval('#ms-prog', e => e.innerText)), dev + ': this week\'s level-up only in the gains (older ones stay under the chart)');
      const pw = await p.$eval('#ms-prog', e => e.getBoundingClientRect().width), mw = await p.$eval('#ms-map', e => e.getBoundingClientRect().width);
      check(Math.abs(pw - mw) < 2, dev + ': the chart is full width (' + Math.round(pw) + ' px)');
      // the pie
      const pie = await p.evaluate(() => ({ sl: document.querySelectorAll('#ms-mist .mm-sl').length, lr: [...document.querySelectorAll('#ms-mist .mm-lr')].map(e => e.innerText.replace(/\s+/g, ' ')), pan: !!document.querySelector('#mm-pan') }));
      check(pie.sl === pie.lr.length && pie.sl >= 4 && /Concept Gap 4\d%|Concept Gap \d+%/.test(pie.lr[0]) && !pie.pan, dev + ': pie: ' + pie.sl + ' slices + legend (' + pie.lr.join(' · ') + '), no panel yet');
      await p.click('#ms-mist .mm-lr[data-mm="0"]'); await p.waitForSelector('#mm-pan');
      const pan = await p.$eval('#mm-pan', e => e.innerText.replace(/\s+/g, ' '));
      check(/Concept Gap/.test(pan) && /Count \d+ · \d+%/.test(pan) && /last 4 weeks \(\d+ the 4 weeks before\)/.test(pan) && /Most in .+/.test(pan) && /See these questions \(\d+\) →/.test(pan), dev + ': legend row → panel: "' + pan.slice(0, 140) + '"');
      if (dev === 'phone') await shot(p, '#ms-mist', 'ms121_pie_panel_phone'); else await shot(p, '#ms-mist', 'ms121_pie_panel_desktop');
      await p.click('#ms-mist .mm-sl[data-mm="1"]'); await p.waitForFunction(() => document.querySelector('#mm-pan') && !/Concept Gap/.test(document.querySelector('#mm-pan .mm-ph').innerText));
      check(true, dev + ': a slice → its panel');
      await p.click('#mm-pan .mm-close'); check(!(await p.$('#mm-pan')), dev + ': × closes it');
      await p.click('#ms-mist .mm-lr[data-mm="0"]'); await p.waitForSelector('#mm-pan');
      const nSee = +(await p.$eval('#mm-pan .mm-see', e => e.textContent.match(/\((\d+)\)/)[1]));
      check(await noSide(p), dev + ': My skills, no sideways scroll');
      await p.evaluate(() => window.scrollTo(0, 0)); await sleep(150);
      await p.screenshot({ path: path.join(H.SHOTS, 'ms121_myskills_' + dev + '.png'), fullPage: true });
      await p.click('#mm-pan .mm-see'); await p.waitForSelector('#scr-mist.on .mm-q');
      check((await p.$$('#scr-mist .mm-q')).length === nSee && /Concept Gap/.test(await p.$eval('#mi-main h1', e => e.textContent)), dev + ': "See these questions (' + nSee + ') →" → the list of them');
      check(errs === 0, dev + ': no page errors');
    }
    // #122 Placement answers: not in the My progress weeks, not in the gains box (they still set levels / the map)
    { G().fresh(); const SP = G().call('createStudent', [T, 'Placement Kid (test)', []]).student_code;
      const plRows = (d, k) => { const sid = 'S-PL-' + SP + '-' + d; G().ctx.appendObjects_('Sets', [{ set_id: sid, student_code: SP, kind: 'placement', status: 'submitted', n: k, created_at: iso(d), submitted_at: iso(d) }]);
        return rows(SP, 'H.B', 'H.B.1', 'E', d, Array(k).fill(1)).map(r => Object.assign(r, { set_id: sid })); };
      G().ctx.appendObjects_('Responses', [].concat(plRows(16, 6), plRows(2, 6)));
      G().fresh(); const d1 = G().call('mySkills', [SP]);
      check(d1.weeks.every(w => w.E === null && w.n === 0), '#122 a student with only Placement answers: no weekly points (' + d1.weeks.map(w => w.n).join('/') + ')');
      check(d1.skills.every(k => !k.gw) && d1.skills.some(k => k.steps > 0), '#122 … no gains in the box, but the Placement answers still give Skill map blocks');
      G().ctx.appendObjects_('Responses', rows(SP, 'H.B', 'H.B.1', 'E', 1, [1, 1, 1, 0]));
      G().fresh(); const d2 = G().call('mySkills', [SP]);
      check(d2.weeks[3].E === 75 && d2.weeks[3].En === 4 && d2.weeks[1].E === null, '#122 practice this week → only those 4 answers in the chart (75 %), not the Placement ones');
      const p = (await E.newPage('phone')).page; await H.login(p, E.url, SP); await p.waitForSelector('#btn-myskills'); await p.click('#btn-myskills'); await p.waitForSelector('#scr-skills.on #ms-prog');
      check((await p.$$('#ms-prog .ms-chart circle')).length === 1, '#122 the chart shows 1 dot (this week\'s practice), none for the Placement weeks'); }
    // home without Focus now (no skill below 80 % with 5 answers): the box is not there
    G().fresh(); const S2 = G().call('createStudent', [T, 'New Kid (test)', []]).student_code;
    { const p = (await E.newPage('phone')).page; await H.login(p, E.url, S2); await p.waitForSelector('#btn-myskills'); check(!(await p.$('#home-focus')), 'no Focus now when empty'); }
    // the teacher's student page
    for (const dev of ['desktop1280', 'phone']) {
      const t = (await E.newPage(dev)).page; let errs = 0; t.on('pageerror', e => { errs++; console.error(e.message); });
      await H.login(t, E.url, T); await t.waitForSelector('[data-prof="' + SC + '"]'); await t.$eval('[data-prof="' + SC + '"]', e => e.click());
      await t.waitForSelector('#t-mytop #ms-prog .ms-chart');
      const lay = await t.evaluate(() => {
        const r = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; }, P = r('#t-mytop #ms-prog'), M = r('#t-mytop #ms-mist');
        const all = [...document.querySelectorAll('#t-body *')], ix = s => all.indexOf(document.querySelector(s));
        return { pTop: P.top, mTop: M.top, pL: P.left, mL: M.left, dots: document.querySelectorAll('#t-mytop .ms-chart circle').length, focus: !!document.querySelector('#t-body #ms-focus'), gains: (() => { const g = document.querySelector('#t-mytop #ms-gains'); return g ? { top: g.getBoundingClientRect().top, txt: g.innerText } : null; })(), rowBottom: Math.max(P.bottom, M.bottom),
          order: [ix('.t-stats'), ix('#t-mytop'), ix('#t-rec'), ix('#t-my'), all.indexOf([...document.querySelectorAll('#t-body h2.t-h2')].pop())], last: (() => { const kids = [...document.querySelector('#t-body').children]; return kids.slice(-2).map(e => e.id || e.className).join(); })() };
      });
      if (dev === 'desktop1280') check(Math.abs(lay.pTop - lay.mTop) < 2 && lay.mL > lay.pL + 100, dev + ': My progress + the pie side by side at the top');
      else check(lay.mTop > lay.pTop + 100 && Math.abs(lay.mL - lay.pL) < 2, dev + ': stacked on a phone');
      check(lay.dots > 0, dev + ': the progress chart draws on the teacher page (' + lay.dots + ' dots)');
      check(!lay.focus, dev + ': no Focus now on the teacher page');
      check(lay.gains && lay.gains.top >= lay.rowBottom - 1 && /This week's gains/.test(lay.gains.txt) && /\+\d+ blocks?/.test(lay.gains.txt), dev + ': #122 "This week\'s gains" on the teacher page, right under the progress | pie row');
      check(lay.order.every((x, i) => x > 0 && (!i || x > lay.order[i - 1])), dev + ': order: stats → progress + pie → Recommended → Why + skills → sets (last: ' + lay.last + ')');
      check(!!(await t.$('#t-my #ms-why')) && !!(await t.$('#t-my #ms-map')) && !!(await t.$('#t-p-go')) && !!(await t.$('#t-p-pwt')) && !!(await t.$('#t-p-ren')) && !!(await t.$('#t-p-asg')), dev + ': kept: Why I miss, the skills, What to go over, Practise with teacher, Rename, New assignment');
      await t.click('#t-mytop .mm-lr[data-mm="0"]'); await t.waitForSelector('#t-mytop #mm-pan');
      check(/See these questions/.test(await t.$eval('#t-mytop #mm-pan', e => e.innerText)), dev + ': teacher: the pie panel opens too');
      check(await noSide(t), dev + ': teacher page, no sideways scroll');
      await t.evaluate(() => window.scrollTo(0, 0)); await sleep(150);
      await t.screenshot({ path: path.join(H.SHOTS, 'ms121_teacher_' + dev + '.png'), fullPage: dev === 'phone' ? false : true });
      if (dev === 'desktop1280') { await t.click('#t-mytop #mm-pan .mm-see'); await t.waitForSelector('#scr-test.going', { timeout: 10000 }); check(true, 'teacher: "See these questions" → those questions in Go over'); }
      check(errs === 0, dev + ': no page errors');
    }
    // Focus now → Practise 5
    { const p = (await E.newPage('phone')).page; await H.login(p, E.url, SC); await p.waitForSelector('#home-focus [data-ms-prac]');
      await p.click('#home-focus [data-ms-prac]'); await p.waitForSelector('#scr-test.on #tb-title', { timeout: 15000 }); await sleep(500);
      G().fresh(); const st = G().table('Sets').filter(s => s.student_code === SC).slice(-1)[0];
      check(st && st.kind === 'practice' && String(st.skill) === 'H.B' && Number(st.n) === 5, 'home Focus now → Practise 5 → a 5-question practice set of that skill'); }
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

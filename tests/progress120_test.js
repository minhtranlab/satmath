// #120 My progress = a clear line chart: big dots (r 6.5, white ring), thin lines (1.5 px, any width), one line per level
// across the weeks that have a point — an empty week is skipped, not a break; a lone point stays a dot; grid, legend,
// labels, tooltips (value + n), "▲ level up" + "in Review →" kept; the teacher's view of the student = the same chart.
const H = require('./h'); const { check, sleep } = H;
const path = require('path');
const T = 'TEACH-FX-9', DAY = 86400000;
const iso = d => new Date(Date.now() - d * DAY + 60000).toISOString();
let seq = 0;
const rows = (code, skill, sub, dif, d, oks) => oks.map(ok => ({ set_id: 'FXP-' + code + '-' + (++seq), student_code: code, qid: 'FXP' + seq, order: 1, skill, subskill: sub,
  difficulty: dif, try1_correct: ok, best_correct: ok, profile: ok ? 'NORMAL_RIGHT' : 'NORMAL_WRONG', mistake_type: '', submitted_at: iso(d) }));

const chartOf = (page, root) => page.$eval(root + ' #ms-prog .ms-chart', svg => {
  const o = {}; ['e', 'm', 'h'].forEach(L => {
    const pl = svg.querySelectorAll('polyline.' + L), cs = svg.querySelectorAll('circle.' + L);
    o[L] = { lines: pl.length, pts: pl.length ? pl[0].getAttribute('points').trim().split(/\s+/).length : 0, dots: cs.length, tips: [...cs].map(c => c.textContent) };
  });
  const c = svg.querySelector('circle'), p = svg.querySelector('polyline'), tags = [...svg.children].map(e => e.tagName);
  o.r = c && +c.getAttribute('r'); o.ring = c && getComputedStyle(c).stroke; o.sw = p && getComputedStyle(p).strokeWidth; o.ve = p && getComputedStyle(p).vectorEffect;
  o.lastLine = tags.lastIndexOf('polyline'); o.firstDot = tags.indexOf('circle'); o.grid = svg.querySelectorAll('line.gl').length;
  o.labels = [...svg.querySelectorAll('text.ax')].map(t => t.textContent).join('|');
  return o;
});

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    G().fresh(); const SC = G().call('createStudent', [T, 'Progress Kid (test)', []]).student_code;
    // weeks (3 wk ago, 2 wk ago, 1 wk ago, this week): Easy every week; Medium none 1 wk ago (a gap); Hard only 2 wk ago + this week; one lone Easy-free level check
    G().ctx.appendObjects_('Responses', [].concat(
      rows(SC, 'H.B', 'H.B.1', 'E', 23, [1, 0, 1, 0]), rows(SC, 'H.B', 'H.B.1', 'E', 16, [1, 1, 0, 1]), rows(SC, 'H.B', 'H.B.1', 'E', 9, [1, 1, 1, 0]), rows(SC, 'H.B', 'H.B.1', 'E', 2, [1, 1, 1, 1]),
      rows(SC, 'H.B', 'H.B.2', 'M', 22, [0, 0, 1, 0]), rows(SC, 'H.B', 'H.B.2', 'M', 15, [1, 0, 1, 0]), rows(SC, 'H.B', 'H.B.2', 'M', 9, [1]), rows(SC, 'H.B', 'H.B.2', 'M', 1, [1, 1, 0, 1]),
      rows(SC, 'H.A', 'H.A.2', 'H', 17, [0, 1, 0]), rows(SC, 'H.A', 'H.A.2', 'H', 2, [1, 0, 1, 1])));
    G().ctx.appendObjects_('Levels', [{ student_code: SC, skill: 'H.B', level: 'M', history: 'E→M ' + new Date(Date.now() - 3 * DAY).getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][new Date(Date.now() - 3 * DAY).getMonth()] } /* #129: the real month (the test said "Nov" and failed in December) */]);
    G().fresh();
    const d = G().call('mySkills', [SC]);
    check(d.weeks[2].M === null && d.weeks[1].H !== null && d.weeks[2].H === null && d.weeks[0].H === null && d.weeks[3].H !== null, 'data: Medium has no point 1 wk ago, Hard only 2 wk ago + this week');
    for (const dev of ['phone', 'desktop1280']) {
      const page = (await E.newPage(dev)).page; let errs = 0; page.on('pageerror', () => errs++);
      await H.login(page, E.url, SC); await page.waitForSelector('#btn-myskills');
      await page.click('#scr-home .sm-nav [data-top="skills"]'); await page.waitForSelector('#scr-skills.on #ms-prog .ms-chart');
      const c = await chartOf(page, '#ms-main');
      check(c.m.lines === 1 && c.m.dots === 3 && c.m.pts === 3, dev + ': Medium: 3 points with an empty week between → ONE line through all 3 (not broken)');
      check(c.h.lines === 1 && c.h.pts === 2 && c.e.lines === 1 && c.e.pts === 4, dev + ': Hard 2 points (2 wk apart) joined; Easy 4 points, one line');
      check(c.r >= 6 && c.r <= 7 && c.ring === 'rgb(255, 255, 255)', dev + ': big dots (r ' + c.r + ') with a white ring');
      check(c.sw === '1.5px' && c.ve === 'non-scaling-stroke' && c.lastLine < c.firstDot, dev + ': thin lines (' + c.sw + ' on any width), dots drawn over the lines');
      check(c.grid === 3 && /0%\|.*50%.*\|100%/.test(c.labels) && /This week/.test(c.labels) && /3 wk ago/.test(c.labels) && c.m.tips.every(t => /^Medium: \d+% \(\d+\)$/.test(t)), dev + ': grid 0 / 50 / 100 %, week labels, tooltips "Medium: 50% (4)"');
      const tw = await page.$eval('#ms-main #ms-prog .ms-chart', svg => ['e', 'm', 'h'].map(L => { const cs = svg.querySelectorAll('circle.' + L); const c = cs[cs.length - 1]; return [+c.getAttribute('cx'), +c.getAttribute('cy')]; }));
      check(tw[1][1] === tw[2][1] && Math.abs(tw[1][0] - tw[2][0]) >= 12 && Math.max(tw[0][0], tw[1][0], tw[2][0]) <= 333, dev + ': this week Medium and Hard are both 75 % → side by side, both visible (x ' + tw[1][0] + ' / ' + tw[2][0] + ')');
      check(!!(await page.$('#ms-prog .ms-legend')) && /▲/.test(await page.$eval('#ms-main', e => e.querySelector('#ms-gains').innerText + e.querySelector('#ms-prog').innerText)), dev + ': legend kept; this week\'s "▲ level up" in the gains under the chart (#121)');
      if (dev === 'phone') check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'phone: no sideways scroll');
      await page.$eval('#ms-prog', e => e.scrollIntoView({ block: 'center' })); await sleep(200);
      await page.locator('#ms-prog').screenshot({ path: path.join(H.SHOTS, 'progress120_' + dev + '.png') });
      check(errs === 0, dev + ': no page errors');
    }
    // the teacher's view of the student = the same render
    const t = (await E.newPage('desktop1280')).page;
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="' + SC + '"]'); await t.$eval('[data-prof="' + SC + '"]', e => e.click());
    await t.waitForSelector('#t-mytop #ms-prog .ms-chart');
    const tc = await chartOf(t, '#t-mytop');
    check(tc.m.lines === 1 && tc.m.pts === 3 && tc.r >= 6 && tc.sw === '1.5px' && tc.ring === 'rgb(255, 255, 255)', 'teacher: the student\'s page shows the same chart (Medium one line through 3, big dots, thin lines)');
    await t.$eval('#t-mytop #ms-prog', e => e.scrollIntoView({ block: 'center' })); await sleep(200);
    await t.locator('#t-mytop #ms-prog').screenshot({ path: path.join(H.SHOTS, 'progress120_teacher.png') });
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

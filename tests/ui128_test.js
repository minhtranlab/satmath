// #128 (copied from Math Gym v0.24.0):
//  1. highlighter = one even stroke (Math App Engine "FIX FOR ALL APPS"): a stroke crossing itself / going back and forth keeps
//     one colour; a second stroke on top still darkens; ink stays on top;
//  3. Control in two columns when wide (≥ 900 px: laptop, iPad landscape): question box left (open), status / key / Up next /
//     buttons right; phone and iPad portrait stay one column (question box closed);
//  4. Snapshot also on the student's normal Practice and Fix screens — not on Review, timed modules or Placement.
const fs = require('fs'), path = require('path');
const { makeGas } = require('./server');
const { modLib } = require('./modlib');
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
const forms = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'placement_forms_fx4.json'), 'utf8'));

console.log('[server: which sets carry Snapshot]');
{
  const G = makeGas();
  G.ctx.appendObjects_('Placement_Forms', forms.map(r => ({ form: r[0], domain: r[1], slot: r[2], level: r[3], skill: r[4], code: r[5], qid: '' }))); G.fresh();
  const pr = G.call('startPractice', ['FX-T01', 'H.B', 5]); G.fresh();
  const mx = G.call('startMixed', ['FX-T03', 5]); G.fresh();
  const pub = G.call('publishAssignment', [T, { kind: 'placement', target: 'st:FX-T03', form: 'auto', title: '' }]); G.fresh();
  const pl = G.call('startAssignment', ['FX-T03', pub.assignment_id]); G.fresh();
  const sp = G.call('getSet', ['FX-T01', pr.set_id, {}]).profile, sm = G.call('getSet', ['FX-T03', mx.set_id, {}]).profile; G.fresh();
  const spl = G.call('getSet', ['FX-T03', pl.set_id, {}]).profile;
  check(sp.snap === true && sm.snap === true && spl.snap === false && spl.placement, 'Practice + Mixed: snap on; Placement: off');
  const M = makeGas({ libDir: modLib() }), MC = M.ctx;
  const fx6 = MC.readTable_('Batches').rows.find(x => x.batch === 'FX6'); MC.updateRow_('Batches', fx6._row, { live: 'Yes' }); MC._batchLive = null; M.fresh();
  const mp = M.call('publishAssignment', [T, { target: 'st:FX-T01', kind: 'module', form: 'M1', title: 'Module' }]); M.fresh();
  const ms = M.call('startAssignment', ['FX-T01', mp.assignment_id, { device: 't' }]); M.fresh();
  const smod = M.call('getSet', ['FX-T01', ms.set_id, {}]).profile;
  check(smod.snap === false && smod.parts[0].time_limit_sec > 0, 'timed real-test module: snap off');
}

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  let errs = 0; const watch = p => p.on('pageerror', e => { errs++; console.error(e.message); });
  try {
    // ---------- 1. highlighter: one even stroke ----------
    console.log('[1. highlighter = one even stroke]');
    {
      const { page } = await E.newPage('desktop1280'); watch(page);
      await H.login(page, E.url, T); await page.waitForSelector('[data-prof="FX-T01"]');
      await page.evaluate(() => SMLX.goOver(SMLX.call('goOverData', SMLX.A.code, ['FX1-003', 'FX1-004']), { sid: 'go', notesKey: 'h128', backLabel: 'Back' }));
      await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page); await sleep(300);
      await page.click('#tool-pen'); await sleep(150);
      const b = await (await page.$('#tmain canvas.pen-cv')).boundingBox();
      const px = (x, y) => page.$eval('#tmain canvas.pen-cv', (c, [x, y]) => { const r = window.devicePixelRatio || 1; return Array.from(c.getContext('2d').getImageData(Math.round(x * r), Math.round(y * r), 1, 1).data); }, [x, y]);
      await page.click('#pen-bar [data-pc="yellow"]');
      // one stroke: right, back left over itself, right again, then a loop crossing itself
      await page.mouse.move(b.x + 150, b.y + 300); await page.mouse.down();
      for (const [x, y] of [[450, 300], [150, 302], [450, 300], [500, 250], [480, 380], [420, 300], [350, 300]]) await page.mouse.move(b.x + x, b.y + y, { steps: 6 });
      await page.mouse.up(); await sleep(150);
      const once = await px(475, 275), many = await px(300, 300), cross = await px(440, 300);
      check(once[3] > 40 && once[3] < 140 && Math.abs(many[3] - once[3]) <= 2 && Math.abs(cross[3] - once[3]) <= 2,
        'one stroke going back and forth / crossing itself: one even colour (alpha ' + once[3] + ' / ' + many[3] + ' / ' + cross[3] + ')');
      await shot(page, 'ui128_highlighter_one_stroke');
      // a second stroke over it: darker where they overlap
      await page.mouse.move(b.x + 300, b.y + 220); await page.mouse.down(); await page.mouse.move(b.x + 300, b.y + 380, { steps: 8 }); await page.mouse.up(); await sleep(150);
      const two = await px(300, 300), side = await px(300, 230);
      check(two[3] > once[3] + 20 && Math.abs(side[3] - once[3]) <= 2, 'a second stroke on top still darkens (alpha ' + once[3] + ' → ' + two[3] + '); alone it is the same (' + side[3] + ')');
      const blends = await page.evaluate(() => { let n = 0; const P = CanvasRenderingContext2D.prototype, d0 = P.drawImage;
        P.drawImage = function (img) { if (img instanceof HTMLCanvasElement && this.globalAlpha < 0.5) n++; return d0.apply(this, arguments); };
        document.querySelector('#pen-bar [data-pc="yellow"]').click(); P.drawImage = d0; return n; });
      check(blends === 2, 'each highlighter stroke is drawn solid off-screen and blended ONCE with its alpha (' + blends + ' blends for 2 strokes) — the same on every browser (iPad Safari too)');
      // ink stays on top; Undo / Redo unchanged
      await page.click('#pen-bar [data-pc="black"]'); await page.mouse.move(b.x + 140, b.y + 300); await page.mouse.down(); await page.mouse.move(b.x + 520, b.y + 300, { steps: 10 }); await page.mouse.up(); await sleep(100);
      const ink = await px(250, 300);
      check(ink[3] === 255 && ink[0] < 60, 'black ink over the highlighter stays dark and solid (' + ink.join(',') + ')');
      await page.click('#pen-bar [data-pt="undo"]'); await sleep(100); await page.click('#pen-bar [data-pt="undo"]'); await sleep(100);
      const u = await px(300, 300);
      await page.click('#pen-bar [data-pt="redo"]'); await sleep(100);
      const rd = await px(300, 300);
      check(Math.abs(u[3] - once[3]) <= 2 && Math.abs(rd[3] - two[3]) <= 2, 'Undo ×2 → back to the one stroke (' + u[3] + '); Redo → the second stroke again (' + rd[3] + ')');
      await page.context().close();
    }
    // ---------- 3. Control in two columns ----------
    console.log('[3. Control two columns when wide]');
    {
      G().fresh(); const SC = G().call('createStudent', [T, 'Wide Kid (test)', []]).student_code;
      G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
      G().fresh(); G().call('pwtAssign', [T, sid, { code: 'M9103' }]);
      G().fresh(); G().call('pwtOpen', [SC, sid]);
      for (const dev of ['ipad', 'desktop1280', 'ipad-portrait', 'phone']) {
        const { page, ctx } = await E.newPage(dev); watch(page);
        await H.login(page, E.url, T); await page.waitForSelector('[data-prof="' + SC + '"]'); await page.$eval('[data-prof="' + SC + '"]', e => e.click());
        await page.waitForSelector('#t-p-ctl'); await page.click('#t-p-ctl'); await page.waitForSelector('#pc-stat'); await waitMath(page); await sleep(300);
        const L = await page.evaluate(() => {
          const m = document.querySelector('#pc-main'), qb = document.querySelector('#pc-qbox'), st = document.querySelector('#pc-stat'), up = document.querySelector('#gl-up'), end = document.querySelector('#pc-end');
          const r = e => e.getBoundingClientRect();
          return { two: m.classList.contains('pc-2col'), cols: getComputedStyle(m).gridTemplateColumns.split(' ').length, open: qb.open, qL: r(qb).left, qR: r(qb).right, sL: r(st).left,
                   uL: up ? r(up).left : -1, eL: end ? r(end).left : -1, mW: r(m).width, vw: innerWidth, wide: document.documentElement.scrollWidth - innerWidth };
        });
        if (dev === 'ipad' || dev === 'desktop1280') {
          check(L.two && L.cols === 2 && L.open && L.sL > L.qR && L.uL > L.qR && L.eL > L.qR && L.mW > L.vw * 0.85 && L.wide <= 0,
            dev + ' (' + L.vw + ' px): two columns — question box left (open), status / Up next / End right; full width (' + Math.round(L.mW) + ' px), no sideways scroll');
          if (dev === 'ipad') await shot(page, 'ui128_control_two_columns_ipad');
        } else {
          check(L.cols === 1 && !L.open && Math.abs(L.sL - L.qL) < 2 && L.wide <= 0, dev + ' (' + L.vw + ' px): one column, question box closed, no sideways scroll');
          if (dev === 'phone') await shot(page, 'ui128_control_phone');
        }
        await ctx.close();
      }
      G().fresh(); G().call('pwtEnd', [T, sid, true]);
    }
    // ---------- 4. Snapshot on normal Practice + Fix ----------
    console.log('[4. Snapshot on Practice and Fix]');
    {
      G().fresh(); const pr = G().call('startPractice', ['FX-T01', 'H.B', 5]);
      const { page } = await E.newPage('ipad'); watch(page);
      await H.login(page, E.url, 'FX-T01'); await page.waitForSelector('#scr-home.on, #scr-home'); await sleep(500);
      const vis = () => page.evaluate(() => { const b = document.querySelector('#tool-snap'); return !!b && getComputedStyle(b).display !== 'none' && b.offsetParent !== null; });
      check(!(await vis()), 'student home: no Snapshot');
      await page.evaluate(id => SMLX.openTest(id), pr.set_id);
      await page.waitForSelector('#scr-test.on .q.on, #scr-test .directions, #btn-begin', { timeout: 10000 }).catch(() => {});
      if (await page.$('#btn-begin:not([hidden])')) { await page.click('#btn-begin').catch(() => {}); }
      await page.waitForSelector('#scr-test .q.on', { timeout: 10000 }); await waitMath(page);
      check(await vis(), 'a normal Practice set: the Snapshot tool is in the top bar');
      await page.click('#tool-snap'); await page.waitForSelector('#snap.on', { timeout: 20000 });
      const png = await page.$eval('#snap-img', e => /^data:image\/png/.test(e.src));
      check(png, 'Practice: Snapshot → a PNG of the question');
      await shot(page, 'ui128_practice_snapshot');
      await page.click('#snap-close');
      // submit (server side) → Fix
      G().fresh(); const s1 = G().call('getSet', ['FX-T01', pr.set_id, {}]);
      G().fresh(); G().call('submit', ['FX-T01', pr.set_id, { state: { parts: { P1: { ans: {}, cur: 0 } } }, events: [], ev_from: 0, copy: s1.copy }]);
      await page.evaluate(id => SMLX.openFix(id), pr.set_id);
      await page.waitForSelector('#scr-test.viewing #btn-check', { timeout: 10000 }); await waitMath(page);
      check(await vis(), 'Fix wrong answers: Snapshot there too');
      await page.evaluate(() => { SMLX.A.result = null; });
      // Review (read only) and a timed module / Placement: none (the page follows the server's "snap")
      await page.evaluate(() => { const s = document.querySelector('#scr-test'); s.classList.remove('snap-ok', 'viewing'); s.classList.add('placement'); });
      check(!(await vis()), 'without the server\'s "snap" (Placement, timed module): no Snapshot');
    }
    check(errs === 0, 'no page errors');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

// #127 (copied from Math Gym) Snapshot: question + ink → PNG (Download / Share / press-and-hold), on the go-over, Present and the
// student's Practice with teacher; no key in it unless shown. Tap-to-zoom figures: tap → full screen (double-tap / pinch / wheel),
// × closes; with the pen on, the Pencil draws on the figure and the small zoom icon (above the pen layer) opens it.
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    G().fresh(); const SC = G().call('createStudent', [T, 'Snap Kid (test)', []]).student_code;
    G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
    G().fresh(); G().call('pwtAssign', [T, sid, { code: 'M9103' }]);                // FX1-003: a figure before the stem
    const s = (await E.newPage('ipad')).page; let errs = 0; s.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(s, E.url, SC); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s);
    await s.waitForFunction(() => { const i = document.querySelector('#scr-test .q.on .q-fig img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 });
    // ---------- figure zoom ----------
    const fz = await s.$eval('#scr-test .q.on .q-fig', e => ({ btn: !!e.querySelector('.fz-btn'), lab: (e.querySelector('.fz-btn') || {}).getAttribute ? e.querySelector('.fz-btn').getAttribute('aria-label') : '' }));
    check(fz.btn && fz.lab === 'Zoom the figure', 'each figure has a small zoom icon ("Zoom the figure")');
    await s.click('#scr-test .q.on .q-fig img');
    await s.waitForSelector('#figz.on', { timeout: 3000 });
    const fv = await s.$eval('#figz', e => ({ src: e.querySelector('img').getAttribute('src'), x: !!e.querySelector('#figz-x'), tip: e.querySelector('.figz-tip').textContent, w: Math.round(e.querySelector('img').getBoundingClientRect().width) }));
    const src0 = await s.$eval('#scr-test .q.on .q-fig img', e => e.getAttribute('src'));
    check(fv.src === src0 && fv.x && /Pinch or double-tap/.test(fv.tip) && fv.w > 400, 'tap the figure → full screen (' + fv.w + ' px wide), × to close, "Pinch or double-tap to zoom · drag to move"');
    await shot(s, 'snap127_figure_zoom');
    const box = await (await s.$('#figz-img')).boundingBox();
    await s.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await sleep(80); await s.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await sleep(150);
    check(/scale\(2\.5\)/.test(await s.$eval('#figz-img', e => e.style.transform)), 'double-tap → zoomed in (×2.5)');
    await s.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await s.mouse.wheel(0, -200); await sleep(100);
    check(/scale\(2\.8/.test(await s.$eval('#figz-img', e => e.style.transform)), 'wheel / pinch → more zoom');
    await s.click('#figz-x'); await sleep(150);
    check(!(await s.$('#figz.on')), '× closes it');
    // pen on: the Pencil draws on the figure; the icon opens it
    await s.click('#tool-pen'); await sleep(150);
    const ink = () => s.$eval('#tmain canvas.pen-cv', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
    const fb = await (await s.$('#scr-test .q.on .q-fig img')).boundingBox();
    await s.mouse.move(fb.x + 40, fb.y + 40); await s.mouse.down(); for (let i = 1; i <= 8; i++) await s.mouse.move(fb.x + 40 + i * 12, fb.y + 40 + i * 5); await s.mouse.up(); await sleep(150);
    check(await ink() > 30 && !(await s.$('#figz.on')), 'pen on: drawing on the figure draws (no zoom opens)');
    const top = await s.evaluate(() => { const b = document.querySelector('#scr-test .q.on .fz-btn').getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return e && (e.classList.contains('fz-btn') || !!e.closest('.fz-btn')); });
    check(top, 'pen on: the zoom icon sits above the pen layer');
    const i0 = await ink(); await s.click('#scr-test .q.on .fz-btn'); await s.waitForSelector('#figz.on', { timeout: 3000 });
    check(await ink() === i0, 'pen on: the zoom icon opens the figure and draws nothing');
    await s.click('#figz-x'); await sleep(100);
    // ---------- Snapshot (student, Practice with teacher) ----------
    check(await s.$eval('#tool-snap', e => getComputedStyle(e).display !== 'none' && e.getAttribute('title').startsWith('Snapshot')), 'the student\'s Practice with teacher screen has Snapshot (camera icon)');
    const snapOk = async (pg) => {
      await pg.click('#tool-snap'); await pg.waitForSelector('#snap.on', { timeout: 20000 });
      return pg.evaluate(() => new Promise(res => {
        const im = document.querySelector('#snap-img'), dl = document.querySelector('#snap-dl');
        const go = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data; let blue = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 80 && d[i + 1] > 70 && d[i + 1] < 130 && d[i + 2] > 180) blue++;
          res({ png: /^data:image\/png/.test(im.src), w: im.naturalWidth, h: im.naturalHeight, blue, dl: dl.getAttribute('download'), href: /^data:image\/png/.test(dl.getAttribute('href') || ''), tip: document.querySelector('.snap-tip').textContent }); };
        im.complete && im.naturalWidth ? go() : (im.onload = go);
      }));
    };
    const sn = await snapOk(s);
    check(sn.png && sn.w > 800 && sn.h > 400 && sn.href && /^question_\d{12}\.png$/.test(sn.dl) && /press and hold/.test(sn.tip), 'Snapshot → a PNG of the question (' + sn.w + '×' + sn.h + '), Download (' + sn.dl + '), "press and hold" tip');
    check(sn.blue > 50, 'the ink is in the picture (' + sn.blue + ' blue ink pixels)');
    await shot(s, 'snap127_student_snapshot');
    await s.click('#snap-close'); await sleep(100);
    check(!(await s.$('#snap.on')), 'Close closes it');
    // ---------- Present (teacher): Snapshot before Show answer has no key; zoom kept ----------
    const t = (await E.newPage('ipad')).page; t.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="' + SC + '"]'); await t.$eval('[data-prof="' + SC + '"]', e => e.click());
    await t.waitForSelector('#t-p-pres'); await t.click('#t-p-pres'); await t.waitForSelector('#scr-test.going.present #go-show'); await waitMath(t);
    await t.click('#pz-in'); await t.click('#pz-in'); await sleep(200);
    const keyIn = () => t.evaluate(() => !!document.querySelector('#tmain .rv-key'));
    check(!(await keyIn()), 'Present before Show answer: no key mark in the question area');
    const st = await snapOk(t);
    check(st.png && st.w > 800, 'Present: Snapshot works (' + st.w + '×' + st.h + ') — the question area only, no key in it before Show answer');
    await shot(t, 'snap127_present_snapshot');
    await t.click('#snap-close');
    check(await t.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--z').trim()) === '1.2', 'the Present zoom (120 %) is back after the snapshot');
    await t.click('#go-show'); await t.waitForSelector('.go-key');
    check(await keyIn(), 'after Show answer the key mark is on screen (so a snapshot then shows it, as on the screen)');
    // teacher go-over: Snapshot there too
    await t.evaluate(() => SMLX.goOver(SMLX.call('goOverData', SMLX.A.code, ['FX1-001', 'FX1-003']), { sid: 'go', notesKey: 't127', backLabel: 'Back', back: function () { SMLX.show('scr-teacher'); } }));
    await t.waitForSelector('#scr-test.going:not(.present) #go-show'); await waitMath(t);
    check(await t.$eval('#tool-snap', e => getComputedStyle(e).display !== 'none'), 'teacher Go over has Snapshot');
    // a normal practice screen (student): no Snapshot
    G().fresh(); G().call('pwtEnd', [T, sid, true]);
    const p = (await E.newPage('ipad')).page; p.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(p, E.url, 'FX-T01'); await p.waitForSelector('#scr-home.on, #scr-home');
    check(await p.evaluate(() => { const b = document.querySelector('#tool-snap'); return !b || getComputedStyle(b).display === 'none'; }), 'student home / normal sets: no Snapshot button');
    check(errs === 0, 'no page errors');
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

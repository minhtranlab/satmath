// #132 bench (not in CI): iPad emulation + CPU throttled 4×, a long page (~5000 px), N highlighter strokes + 40 pen strokes;
// the cost of ONE frame while drawing (pointer move handler + the repaint of that frame + the canvas raster it causes,
// forced by a 1-px read), median / p95 over MOVES moves (default 40).
//   node tests/bench/pen132_bench.js [label]
const H = require('../h'); const { sleep, waitMath } = H;
const T = 'TEACH-FX-9', MOVES = +(process.env.MOVES || 40);
(async () => {
  const E = await H.setup(); const out = [];
  try {
    const { page } = await E.newPage('ipad');
    await page.addInitScript(() => {
      const o = window.requestAnimationFrame.bind(window); window.__raf = 0;
      window.requestAnimationFrame = cb => o(t => { const s = performance.now(); try { cb(t); } finally { window.__raf += performance.now() - s; } });
    });
    const cdp = await page.context().newCDPSession(page);
    await H.login(page, E.url, T); await page.waitForSelector('[data-prof="FX-T01"]');
    await page.evaluate(() => SMLX.goOver(SMLX.call('goOverData', SMLX.A.code, ['FX1-001', 'FX1-002']), { sid: 'go', notesKey: 'b132', backLabel: 'Back' }));
    await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page);
    await page.evaluate(() => { document.querySelector('#tmain .q.on').style.paddingBottom = '4200px'; });
    await page.click('#tool-pen'); await sleep(300);
    const cv = async () => (await (await page.$('#tmain canvas.pen-cv')).boundingBox());
    const stroke = async (x, y, n) => { await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= n; i++) await page.mouse.move(x + i * 26, y + Math.sin(i / 2) * 14); await page.mouse.up(); };
    let nHL = 0, nPen = 0;
    const addStrokes = async (color, n, y0) => {
      await page.click('#pen-bar [data-pc="' + color + '"]');
      for (let k = 0; k < n; k++) { await stroke(60 + (k % 4) * 260, y0 + Math.floor(k / 4) * 34, 8); }
    };
    const measure = async (color) => {
      await page.click('#pen-bar [data-pc="' + color + '"]'); await sleep(200);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const r = await page.evaluate(async (N) => {
        const c = document.querySelector('#tmain canvas.pen-cv'), b = c.getBoundingClientRect();
        const ev = (type, x, y) => new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, clientX: b.left + x, clientY: b.top + y, bubbles: true, cancelable: true });
        const fr = () => new Promise(res => requestAnimationFrame(() => setTimeout(res, 0)));
        c.dispatchEvent(ev('pointerdown', 120, 400)); await fr();
        const ms = [];
        for (let i = 1; i <= N; i++) {
          const r0 = window.__raf, s = performance.now();
          c.dispatchEvent(ev('pointermove', 120 + i * 6, 400 + Math.sin(i / 3) * 30));
          const d = performance.now() - s; await fr();
          const f0 = performance.now(); c.getContext('2d').getImageData(0, 0, 1, 1); const fl = performance.now() - f0;   // force the canvas raster (the drawing work Chrome defers)
          ms.push(d + (window.__raf - r0) + fl);
        }
        c.dispatchEvent(ev('pointerup', 120 + N * 6, 400)); await fr();
        ms.sort((a, b) => a - b);
        return { med: ms[Math.floor(N / 2)], p95: ms[Math.floor(N * 0.95) - 1], max: ms[N - 1], px: [c.width, c.height] };
      }, MOVES);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await page.click('#pen-bar [data-pt="undo"]'); await sleep(200);     // the measured stroke out again
      return r;
    };
    await addStrokes('blue', 40, 80); nPen = 40;
    for (const want of [0, 10, 40]) {
      if (want > nHL) { await addStrokes('yellow', want - nHL, 520 + nHL / 4 * 34); nHL = want; }
      for (const tool of ['blue', 'yellow']) {
        const r = await measure(tool);
        const row = { hl: nHL, pen: nPen, drawing: tool === 'blue' ? 'pen' : 'highlighter', med: +r.med.toFixed(1), p95: +r.p95.toFixed(1), max: +r.max.toFixed(1), canvas: r.px.join('×') }; out.push(row); console.log('ROW ' + (process.argv[2] || '') + ' ' + JSON.stringify(row));
      }
    }
  } catch (e) { console.error(e); }
  console.log(JSON.stringify({ label: process.argv[2] || '', rows: out }));
  await E.close(); process.exit(0);
})();

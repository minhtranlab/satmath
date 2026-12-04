// #132 (URGENT) iPad pen lag after the #128 highlighter: pointer events only collect points, the screen is repainted at most
// once per animation frame, the finished strokes live in a cached base layer (not redrawn while a stroke is drawn; a pen
// stroke is added to it, a highlighter rebuilds it once), a live stroke repaints only the area it covers, the anchor is read
// once per repaint, canvases are capped under Safari's area limit. Visible behaviour unchanged (#124 / #126 / #128 / #129).
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
(async () => {
  const E = await H.setup();
  let errs = 0;
  try {
    const { page } = await E.newPage('ipad'); page.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(page, E.url, T); await page.waitForSelector('[data-prof="FX-T01"]');
    await page.evaluate(() => SMLX.goOver(SMLX.call('goOverData', SMLX.A.code, ['FX1-001', 'FX1-002']), { sid: 'go', notesKey: 'p132', backLabel: 'Back' }));
    await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page);
    await page.click('#tool-pen'); await sleep(200);
    const st = () => page.evaluate(() => SMLX.penStats());
    const bb = await (await page.$('#tmain canvas.pen-cv')).boundingBox();
    const stroke = async (x, y, n, dx) => { await page.mouse.move(bb.x + x, bb.y + y); await page.mouse.down(); for (let i = 1; i <= n; i++) await page.mouse.move(bb.x + x + i * (dx || 10), bb.y + y + Math.sin(i / 2) * 8); await page.mouse.up(); await sleep(120); };
    // a few finished strokes: pen + highlighter
    await page.click('#pen-bar [data-pc="blue"]'); for (let k = 0; k < 4; k++) await stroke(60, 20 + k * 30, 12);
    await page.click('#pen-bar [data-pc="yellow"]'); for (let k = 0; k < 3; k++) await stroke(80, 160 + k * 40, 12);
    // ---- many pointer moves in one task → ONE repaint at the next frame; the base is not rebuilt while drawing
    for (const col of ['blue', 'yellow']) {
      await page.click('#pen-bar [data-pc="' + col + '"]'); await sleep(150);
      const r = await page.evaluate(async () => {
        const c = document.querySelector('#tmain canvas.pen-cv'), b = c.getBoundingClientRect();
        const ev = (t, x, y) => new PointerEvent(t, { pointerId: 9, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, clientX: b.left + x, clientY: b.top + y, bubbles: true, cancelable: true });
        const fr = () => new Promise(res => requestAnimationFrame(() => setTimeout(res, 0)));
        c.dispatchEvent(ev('pointerdown', 100, 300)); await fr();
        const s0 = SMLX.penStats();
        for (let i = 1; i <= 30; i++) c.dispatchEvent(ev('pointermove', 100 + i * 8, 300 + (i % 5)));   // 30 moves, no frame between
        const s1 = SMLX.penStats(); await fr(); const s2 = SMLX.penStats();
        for (let k = 0; k < 5; k++) { for (let i = 1; i <= 4; i++) c.dispatchEvent(ev('pointermove', 340 + k * 20 + i * 4, 305)); await fr(); }
        const s3 = SMLX.penStats();
        c.dispatchEvent(ev('pointerup', 440, 305)); await fr(); const s4 = SMLX.penStats();
        return { syncPaints: s1.paints - s0.paints, frame: s2.frames - s1.frames, paints: s2.paints - s1.paints, parts: s2.parts - s1.parts, live5: s3.frames - s2.frames, rbLive: s3.rebuilds - s0.rebuilds, rbEnd: s4.rebuilds - s3.rebuilds };
      });
      const name = col === 'blue' ? 'pen' : 'highlighter';
      check(r.syncPaints === 0 && r.frame === 1 && r.paints === 1 && r.parts === 1, name + ': 30 pointer moves in one go → no repaint during the events, ONE repaint at the next frame (of the stroke\'s area only)');
      check(r.live5 === 5, name + ': 4 moves per frame × 5 frames → 5 repaints (≤ 1 per frame)');
      check(r.rbLive === 0, name + ': the base layer (finished strokes) is NOT redrawn while the stroke is drawn');
      check(name === 'pen' ? r.rbEnd === 0 : r.rbEnd === 1, name + ' stroke done: ' + (name === 'pen' ? 'added to the base as it is (no rebuild)' : 'the base rebuilt once (the highlighter goes under the ink)'));
    }
    // ---- the highlighter is still one even stroke; ink stays on top; pixels match the full repaint
    const px = (x, y) => page.$eval('#tmain canvas.pen-cv', (c, [x, y]) => { const r = c.width / c.getBoundingClientRect().width; return Array.from(c.getContext('2d').getImageData(Math.round(x * r), Math.round(y * r), 1, 1).data); }, [x, y]);
    await page.click('#pen-bar [data-pc="yellow"]');
    await page.mouse.move(bb.x + 150, bb.y + 440); await page.mouse.down();
    for (const [x, y] of [[450, 440], [150, 442], [450, 440], [500, 400], [480, 500], [420, 440], [350, 440]]) await page.mouse.move(bb.x + x, bb.y + y, { steps: 6 });
    await page.mouse.up(); await sleep(150);
    const a1 = await px(475, 420), a2 = await px(300, 440), a3 = await px(440, 440);
    check(a1[3] > 40 && Math.abs(a2[3] - a1[3]) <= 2 && Math.abs(a3[3] - a1[3]) <= 2, 'highlighter back and forth / crossing itself: one even colour (alpha ' + a1[3] + ' / ' + a2[3] + ' / ' + a3[3] + ')');
    const live = await page.evaluate(() => { const c = document.querySelector('#tmain canvas.pen-cv'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, v, i) => i % 4 === 3 ? a + v : a, 0); });
    await page.evaluate(() => { document.querySelector('#pen-bar [data-pc="blue"]').click(); });   // a full repaint (tool change)
    const full = await page.evaluate(() => { const c = document.querySelector('#tmain canvas.pen-cv'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, v, i) => i % 4 === 3 ? a + v : a, 0); });
    check(live === full, 'what the frame-by-frame drawing left on screen = a full repaint (pixel sum ' + live + ')');
    // ---- undo / redo / eraser / lasso still right
    const sum = () => page.evaluate(() => { const c = document.querySelector('#tmain canvas.pen-cv'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, v, i) => i % 4 === 3 ? a + v : a, 0); });
    const n0 = (await st()).strokes, s0 = await sum();
    await page.click('#pen-bar [data-pt="undo"]'); await sleep(100); const s1 = await sum();
    await page.click('#pen-bar [data-pt="redo"]'); await sleep(100); const s2 = await sum();
    check(s1 < s0 && s2 === s0 && (await st()).strokes === n0, 'Undo removes the last stroke, Redo puts it back (same pixels)');
    await page.click('#pen-bar [data-pt="eraser"]'); await sleep(100);
    await page.mouse.move(bb.x + 60, bb.y + 20); await page.mouse.down(); await page.mouse.move(bb.x + 120, bb.y + 20, { steps: 6 }); await page.mouse.up(); await sleep(150);
    check((await st()).strokes === n0 - 1 && (await sum()) < s0, 'Eraser: the stroke under it is gone (frame-by-frame, then a full repaint)');
    await page.click('#pen-bar [data-pt="select"]'); await sleep(100);
    await page.mouse.move(bb.x + 40, bb.y + 38); await page.mouse.down();
    for (const [x, y] of [[220, 38], [220, 125], [40, 125], [40, 40]]) await page.mouse.move(bb.x + x, bb.y + y, { steps: 4 });
    await page.mouse.up(); await sleep(150);
    const sel = await page.evaluate(() => !document.querySelector('#pen-del').hidden);
    const reg = (x0, y0, x1, y1) => page.$eval('#tmain canvas.pen-cv', (c, [x0, y0, x1, y1]) => { const r = c.width / c.getBoundingClientRect().width; return c.getContext('2d').getImageData(Math.round(x0 * r), Math.round(y0 * r), Math.round((x1 - x0) * r), Math.round((y1 - y0) * r)).data.reduce((a, v, i) => i % 4 === 3 ? a + v : a, 0); }, [x0, y0, x1, y1]);
    const before = await reg(40, 38, 220, 125), beforeR = await reg(640, 38, 820, 125);
    await page.mouse.move(bb.x + 120, bb.y + 80); await page.mouse.down(); await page.mouse.move(bb.x + 720, bb.y + 80, { steps: 8 }); await page.mouse.up(); await sleep(150);
    const after = await reg(40, 38, 220, 125), moved = await reg(640, 38, 820, 125);
    check(sel && before > 0 && beforeR === 0 && after === 0 && Math.abs(moved - before) / before < 0.05, 'Lasso selects 3 pen strokes, dragging moves them 600 px right (old place empty, new place inked)');
    await shot(page, 'pen132_strokes');
    // ---- the canvas cap: a very long page stays under 16 M device pixels
    await page.click('#pen-bar [data-pc="blue"]');
    await page.evaluate(() => { document.querySelector('#tmain .q.on').style.paddingBottom = '20000px'; }); await sleep(400);
    await page.mouse.move(bb.x + 60, bb.y + 520); await page.mouse.down(); await page.mouse.move(bb.x + 160, bb.y + 520, { steps: 4 }); await page.mouse.up(); await sleep(200);
    const cap = (await st()).px[0], cssH = await page.$eval('#tmain canvas.pen-cv', c => c.getBoundingClientRect().height);
    check(cap[0] * cap[1] <= 16000000 && cssH > 20000, 'a 20 000 px page: the canvas is capped at ' + cap.join(' × ') + ' device px (≤ 16 M, Safari\'s limit) and still covers the page (' + Math.round(cssH) + ' px tall)');
    check(errs === 0, 'no page errors');
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

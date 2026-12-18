// #124 Pen bar = icons (set A, Minh 02/12): one Pen button (on ⇄ off, the bar stays open), Eraser · Select · Delete · Undo ·
// Redo (new) · Clear drawing · Finger draws · Thin · Thick, colours on the right; each an icon with an English aria-label +
// tooltip; the active tool lit; a colour / width / Eraser / Select turns the pen on; Redo re-applies the last undone action
// (per question, cleared by a new stroke); the same bar in Go over, Present and the student's Practice with teacher.
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';
const ORDER = ['Pen', 'Eraser', 'Select', 'Delete', 'Undo', 'Redo', 'Clear drawing', 'Finger draws', 'Thin', 'Thick'];
(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    const page = (await E.newPage('ipad')).page; let errs = 0; page.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(page, E.url, T); await page.waitForSelector('[data-prof="FX-T01"]');
    await page.evaluate(() => SMLX.goOver(SMLX.call('goOverData', SMLX.A.code, ['FX1-001', 'FX1-003']), { sid: 'go', notesKey: 't124', backLabel: 'Back', back: function () { SMLX.show('scr-teacher'); } }));
    await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page); await sleep(300);
    await page.click('#tool-pen'); await sleep(150);
    const bar = () => page.$$eval('#pen-bar .pb-i', bs => bs.map(b => ({ label: b.getAttribute('aria-label'), title: b.title, svg: !!b.querySelector('svg'), text: b.textContent.trim(),
      on: b.classList.contains('on'), hidden: b.hidden, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) })));
    let b = await bar();
    check(JSON.stringify(b.map(x => x.label)) === JSON.stringify(ORDER), 'order: ' + b.map(x => x.label).join(' · '));
    check(b.every(x => x.svg && !x.text && x.label && x.title), 'every button = an icon (inline SVG, no text) with an English aria-label + tooltip');
    check(b.filter(x => !x.hidden).every(x => x.w >= 40 && x.h >= 40), 'touch size ≥ 40 px (iPad: ' + b[0].w + '×' + b[0].h + ')');
    check(b.filter(x => /^Pen/.test(x.label)).length === 1 && !(await page.$('#pen-bar [data-pt="off"]')) && !/Pen off/.test(await page.$eval('#pen-bar', e => e.innerText)), 'Pen on / off = ONE button, first in the bar (no separate "Pen off")');
    const colsRight = await page.evaluate(() => { const c = document.querySelector('#pen-bar .pb-colors').getBoundingClientRect(), t = document.querySelector('#pen-bar [data-pw="2"]').getBoundingClientRect(); return c.left > t.right; });
    check(colsRight, 'colours on the right of the tools');
    const tog = () => page.$eval('#pen-tog', e => ({ on: e.classList.contains('on'), pressed: e.getAttribute('aria-pressed'), title: e.title, icon: [...e.querySelectorAll('svg')].find(s => getComputedStyle(s).display !== 'none').getAttribute('class'),
      bar: !document.querySelector('#pen-bar').hidden, penOn: document.querySelector('#scr-test').classList.contains('pen-on') }));
    let t0 = await tog();
    check(t0.on && t0.pressed === 'true' && t0.icon === 'i-on' && t0.penOn && /tap to turn it off/.test(t0.title), 'Pen opened → the Pen button is on (pen icon, lit, "Pen on · tap to turn it off")');
    const bg = await page.$eval('#pen-tog', e => getComputedStyle(e).backgroundColor);
    check(bg === 'rgb(228, 233, 251)', 'active = light blue (' + bg + ')');
    await shot(page, 'pen124_go_pen_on');
    await page.click('#pen-tog'); await sleep(100);
    t0 = await tog();
    check(!t0.on && t0.pressed === 'false' && t0.icon === 'i-off' && !t0.penOn && t0.bar && /tap to turn it on/.test(t0.title), 'tap → off: the pen-with-a-slash icon, "Pen off · tap to turn it on", the bar stays open');
    await shot(page, 'pen124_go_pen_off');
    const ch = await page.$('#scr-test .q.on .ch'); if (ch) { await ch.click(); check(await ch.evaluate(e => e.classList.contains('sel')), 'pen off → clicks choose an answer again'); }
    await page.click('#pen-bar [data-pc="red"]'); await sleep(100); t0 = await tog();
    check(t0.on && t0.penOn && await page.$eval('#pen-bar [data-pc="red"]', e => e.classList.contains('on')), 'pen off + tap a colour → the pen turns ON with that colour (Minh)');
    await page.click('#pen-tog'); await page.click('#pen-bar [data-pt="eraser"]'); await sleep(100); t0 = await tog();
    check(t0.on && await page.$eval('#pen-bar [data-pt="eraser"]', e => e.classList.contains('on') && getComputedStyle(e).backgroundColor === 'rgb(228, 233, 251)'), 'pen off + Eraser → pen on, Eraser lit (active tool)');
    await page.click('#pen-tog'); check(!(await page.$eval('#pen-bar [data-pt="eraser"]', e => e.classList.contains('on'))), 'pen off → no tool lit');
    await page.click('#pen-bar [data-pw="2"]'); t0 = await tog(); check(t0.on && await page.$eval('#pen-bar [data-pw="2"]', e => e.classList.contains('on')), 'pen off + Thick → pen on, Thick lit');
    // draw · Undo · Redo
    await page.click('#pen-bar [data-pc="blue"]'); await page.click('#pen-bar [data-pw="1"]');
    const box = await (await page.$('#tmain canvas.pen-cv')).boundingBox();
    const draw = async y => { await page.mouse.move(box.x + 60, box.y + y); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 60 + i * 25, box.y + y + (i % 2) * 6); await page.mouse.up(); };
    const ink = () => page.$eval('#tmain canvas.pen-cv', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
    const dis = sel => page.$eval(sel, e => e.getAttribute('aria-disabled') === 'true');
    check(await dis('#pen-undo') && await dis('#pen-redo'), 'nothing drawn → Undo and Redo look off');
    await draw(80); const i1 = await ink(); await draw(140); const i2 = await ink();
    check(i1 > 50 && i2 > i1 && !(await dis('#pen-undo')) && await dis('#pen-redo'), '2 strokes → Undo on, Redo still off');
    await page.click('#pen-undo'); check(await ink() === i1 && !(await dis('#pen-redo')), 'Undo → the 2nd stroke goes; Redo on');
    await page.click('#pen-redo'); check(await ink() === i2 && await dis('#pen-redo'), 'Redo → the 2nd stroke is back; Redo off again');
    await page.click('#pen-undo'); await page.click('#pen-undo'); check(await ink() === 0, 'Undo twice → empty');
    await page.click('#pen-redo'); check(await ink() === i1, 'Redo → the 1st stroke back (one step at a time)');
    await draw(200); check(await dis('#pen-redo'), 'a new stroke → Redo cleared (nothing to redo)');
    const i3 = await ink(); await page.$eval('#pen-redo', e => e.click()); check(await ink() === i3, 'Redo now does nothing');
    await page.click('#pen-bar [data-pt="clear"]'); check(await ink() === 0, 'Clear drawing → empty');
    await page.click('#pen-undo'); check(await ink() === i3, 'Undo → the drawing is back (Clear keeps its undo)');
    await page.click('#pen-bar [data-pt="clear"]'); await page.click('#pen-undo'); await page.click('#pen-redo'); check(await ink() === 0, 'Redo after Undo of Clear → cleared again');
    // per question
    await page.click('#pen-undo'); await page.click('#pen-undo'); check(!(await dis('#pen-redo')), 'something to redo …');
    await page.click('#btn-next'); await sleep(400);
    check(await dis('#pen-redo') && await dis('#pen-undo') && await ink() === 0, '… next question → Undo / Redo start empty (per question)');
    // Select → Delete appears in its place
    await draw(100); await page.click('#pen-bar [data-pt="select"]');
    check(await page.$eval('#pen-bar [data-pt="select"]', e => e.classList.contains('on')), 'Select lit');
    await page.mouse.move(box.x + 30, box.y + 60); await page.mouse.down();
    for (const [x, y] of [[360, 60], [360, 140], [30, 140], [30, 60]]) await page.mouse.move(box.x + x, box.y + y, { steps: 4 }); await page.mouse.up();
    const order2 = (await bar()).filter(x => !x.hidden).map(x => x.label);
    check(order2.slice(0, 6).join(',') === 'Pen,Eraser,Select,Delete,Undo,Redo', 'a selection → Delete shows between Select and Undo');
    await shot(page, 'pen124_go_select_delete');
    // the top Pen tool closes it all
    await page.click('#tool-pen'); check(await page.$eval('#pen-bar', e => e.hidden) && !(await page.$eval('#scr-test', e => e.classList.contains('pen-on'))), 'the top Pen tool → bar closed, pen off');
    await page.click('#tool-pen'); t0 = await tog(); check(t0.bar && t0.on, 'the top Pen tool again → bar open, pen on');
    await page.click('#btn-view-back'); await page.waitForSelector('#scr-teacher.on');

    // the same bar for the student (Practice with teacher) and on Present
    G().fresh(); const SC = G().call('createStudent', [T, 'Pen Bar Kid (test)', []]).student_code;
    G().fresh(); const sid = G().call('pwtStart', [T, SC, ['*'], 'M']).session_id;
    G().fresh(); G().call('pwtAssign', [T, sid, { code: 'M9103' }]);
    const s = (await E.newPage('ipad')).page; s.on('pageerror', e => { errs++; console.error(e.message); });
    await H.login(s, E.url, SC); await s.waitForSelector('#pwt-card'); await s.tap('#pwt-go'); await s.waitForSelector('#scr-test.pwt #btn-check'); await waitMath(s);
    await s.click('#tool-pen'); await sleep(150);
    const sb = await s.$$eval('#pen-bar .pb-i', bs => bs.map(b => b.getAttribute('aria-label')));
    check(JSON.stringify(sb) === JSON.stringify(ORDER), 'student (Practice with teacher): the same icon bar');
    await s.click('#pen-tog'); await s.click('#pen-bar [data-pc="green"]');
    check(await s.$eval('#scr-test', e => e.classList.contains('pen-on')), 'student: pen off → a colour turns it on');
    await shot(s, 'pen124_student_pwt');
    const t = (await E.newPage('ipad')).page; t.on('pageerror', () => errs++);
    await H.login(t, E.url, T); await t.waitForSelector('[data-prof="' + SC + '"]'); await t.$eval('[data-prof="' + SC + '"]', e => e.click());
    await t.waitForSelector('#t-p-pres'); await t.click('#t-p-pres'); await t.waitForSelector('#scr-test.going.present #gl-ref'); await sleep(300);
    await t.click('#tool-pen'); await sleep(150);
    const pb = await t.$$eval('#pen-bar .pb-i', bs => bs.map(b => b.getAttribute('aria-label')));
    check(JSON.stringify(pb) === JSON.stringify(ORDER), 'Present: the same icon bar');
    await shot(t, 'pen124_present');
    check(errs === 0, 'no page errors');
    G().fresh(); G().call('pwtEnd', [T, sid, true]);
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();

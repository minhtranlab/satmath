// #111 go-over polish (Minh 30/11): 9 EMPTY level boxes (tooltip names them, checked = filled, save + Undo as before);
// "✋ Finger draws" OFF when nothing is saved; one screen of blank paper under each question in Go over only (the pen covers
// it); the student's Ask + Resolve in the go-over top bar ("Resolved · Undo"); the Asked page keeps a resolved row with Undo
// (server re-opens); the class list's folded "Gone over (n)" group (all wrong-on-try-1 tagged + no open Ask; back up on a new
// wrong answer / Ask; > 30 days only with All time or a code search; newest first).
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';

(async () => {
  const E = await H.setup(); const G = () => E.st.gas;
  try {
    const g = G();
    const doSet = (code, wrongIdx, askIdx, note) => {
      g.fresh(); const sp = g.call('startPractice', [code, 'H.B', 5]); g.fresh();
      const t = g.call('getSet', [code, sp.set_id, {}]); const keys = {};
      t.questions.forEach(q => { const qq = g.ctx.libQuestions_([q.qid])[0]; keys[q.qid] = g.ctx.keyList_(qq)[0]; });
      const ans = {}; t.questions.forEach((q, i) => { const k = String(keys[q.qid]); ans[q.qid] = wrongIdx.indexOf(i) >= 0 ? (q.type === 'spr' ? '999' : (k === 'A' ? 'B' : 'A')) : k; });
      const ev = [{ part: 'P', t_ms: 0, qid: null, type: 'part_start', value: 'P' }];
      t.questions.forEach((q, i) => ev.push({ part: 'P', t_ms: i * 40000 + 1000, qid: q.qid, type: 'q_enter', value: i + 1 }, { part: 'P', t_ms: i * 40000 + 30000, qid: q.qid, type: 'select', value: ans[q.qid] }, { part: 'P', t_ms: i * 40000 + 39000, qid: q.qid, type: 'q_leave', value: null }));
      g.fresh(); g.call('submit', [code, sp.set_id, { state: { v: 1, current_part: 'P', phase: 'review', part_starts: { P: Date.now() - 600000 }, ended: {}, parts: { P: { cur: 0, ans, elim: {}, mark: {}, ask: {}, hl: {} } } }, events: ev, ev_from: 0, copy: t.copy }]);
      askIdx.forEach(i => { g.fresh(); g.call('askTeacher', [code, sp.set_id, t.questions[i].qid, true, note]); });
      return { set_id: sp.set_id, qids: t.questions.map(q => q.qid) };
    };
    g.fresh(); const cls = g.call('saveClass', [T, { name: 'Go111 (test)', student_codes: ['FX-T01', 'FX-T03'] }]);
    const CID = (cls.class || cls).class_id || g.table('Classes').find(c => c.name === 'Go111 (test)').class_id;
    const a = doSet('FX-T01', [0, 1], [0], 'Why B?');
    const b = doSet('FX-T03', [], [], '');

    console.log('[Go over: level boxes, finger default, blank paper]');
    const { page, ctx } = await E.newPage('ipad');
    await H.login(page, E.url, T); await page.waitForSelector('[data-prof="FX-T01"]');
    await page.click('[data-go="asks"]'); await page.waitForSelector('#t-asks [data-open]');
    await page.click('#t-asks [data-open]'); await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page); await sleep(400);
    const boxes = await page.$$eval('.go-lv .go-box', l => l.map(b => ({ t: b.textContent.trim(), title: b.title, w: b.getBoundingClientRect().width, on: b.classList.contains('on'), bg: getComputedStyle(b).backgroundColor })));
    check(boxes.length === 9 && boxes.every(b => b.t === ''), '9 level boxes, no text inside');
    check(boxes.map(b => b.title).join('|') === 'Easy 1|Easy 2|Easy 3|Medium 1|Medium 2|Medium 3|Hard 1|Hard 2|Hard 3', 'tooltips Easy 1 … Hard 3');
    check((await page.$$('.go-lv .go-sep')).length === 2, '3 · 3 · 3 grouping kept');
    const on = boxes.filter(b => b.on);
    check(on.length === 1 && on[0].bg !== 'rgb(255, 255, 255)' && boxes.filter(b => !b.on).every(b => b.bg === 'rgb(255, 255, 255)'), 'the level of the question = a filled box (' + (on[0] || {}).bg + ')');
    const lvw = await page.$eval('.go-lv', e => e.getBoundingClientRect().width);
    check(lvw <= 270, 'narrow: the 9 boxes take ' + Math.round(lvw) + ' px (was ~420 px with labels)');
    // tick another box → saved, Undo
    const cur = await page.$eval('.go-box input:checked', e => e.getAttribute('data-lv')), to = cur === 'M3' ? 'E2' : 'M3';
    await page.$eval('.go-box input[data-lv="' + to + '"]', e => e.click());
    await page.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0); await sleep(150);
    check(await page.$eval('.go-box input[data-lv="' + to + '"]', e => e.checked && e.closest('.go-box').classList.contains('on')), 'tick → filled at once + saved');
    await page.$eval('#go-undo', e => e.click()); await page.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0); await sleep(150);
    check(await page.$eval('.go-box input[data-lv="' + cur + '"]', e => e.checked), 'Undo → back to ' + cur);
    // finger default
    await page.evaluate(() => { try { localStorage.removeItem('sml_finger_draws'); } catch (e) {} });
    await page.$eval('#tool-pen', e => e.click()); await sleep(150);
    check(await page.$eval('#pen-finger', e => e.getAttribute('aria-pressed')) === 'false' && await page.$eval('#scr-test', e => e.classList.contains('finger-scrolls')), '"✋ Finger draws" is OFF with nothing saved (no Pencil needed)');
    // blank paper
    const paper = await page.evaluate(() => { const q = document.querySelector('#scr-test .q.on'), host = q.classList.contains('split') ? q.querySelector('.q-side') : q; const a = getComputedStyle(host, '::after'); const tm = document.querySelector('#tmain'), sc = q.classList.contains('split') ? q.querySelector('.q-side') : tm, cv = document.querySelector('#tmain canvas.pen-cv, .q.on canvas.pen-cv');
      return { h: parseFloat(a.height), vh: sc.clientHeight, content: a.content, canvas: cv ? cv.getBoundingClientRect().height : 0, sh: (q.classList.contains('split') ? q.querySelector('.q-side') : tm).scrollHeight }; });
    check(paper.content !== 'none' && paper.h >= paper.vh * 0.95, 'Go over: one screen of blank paper under the question (' + Math.round(paper.h) + ' px; the question area is ' + paper.vh + ' px tall)');
    check(paper.canvas >= paper.sh - 2, 'the pen layer covers it (' + Math.round(paper.canvas) + ' / ' + paper.sh + ' px)');
    await page.$eval('#tmain', e => { e.scrollTop = e.scrollHeight; }); await sleep(200);
    const b0 = await (await page.$('#tmain canvas.pen-cv')).boundingBox();
    await page.click('#pen-finger'); await sleep(100);                        // draw there with the mouse-like tap path
    await page.mouse.move(b0.x + 100, b0.y + b0.height - 150); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(b0.x + 100 + i * 20, b0.y + b0.height - 150); await page.mouse.up();
    const inkLow = await page.$eval('#tmain canvas.pen-cv', c => { const r = window.devicePixelRatio || 1, d = c.getContext('2d').getImageData(0, Math.round((c.height / r - 200) * r), c.width, Math.round(100 * r)).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
    check(inkLow > 50, 'a stroke on the blank paper at the bottom (' + inkLow + ' px of ink)');
    await page.evaluate(() => { try { localStorage.removeItem('sml_finger_draws'); } catch (e) {} });
    await page.$eval('#tmain', e => { e.scrollTop = 0; });
    await shot(page, 'go111_bar');

    console.log('[Resolve inside the question]');
    const askTxt = await page.$eval('.go-ask', e => e.innerText).catch(() => '');
    check(/Asked: “Why B\?”/.test(askTxt) && await page.$('#go-ask-res') && /Resolve/.test(await page.$eval('#go-ask-res', e => e.textContent)), 'top bar: the student\'s note "Why B?" + Resolve');
    await page.$eval('#go-ask-res', e => e.click()); await page.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0); await sleep(200);
    G().fresh(); let rr = G().table('Responses').find(r => r.set_id === a.set_id && r.qid === a.qids[0]);
    check(/Resolved/.test(await page.$eval('.go-ask', e => e.innerText)) && await page.$('#go-ask-undo') && rr.ask_status === 'resolved', 'Resolve → "Resolved · Undo" in the same place; the Sheet says resolved');
    await shot(page, 'go111_resolved');
    await page.$eval('#go-ask-undo', e => e.click()); await page.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0); await sleep(200);
    G().fresh(); rr = G().table('Responses').find(r => r.set_id === a.set_id && r.qid === a.qids[0]);
    check(rr.ask_status === 'open' && await page.$('#go-ask-res'), 'Undo → the Ask is open again (screen + Sheet)');

    console.log('[Asked page: the row stays, Undo re-opens]');
    await page.click('#btn-view-back'); await page.waitForSelector('#t-asks [data-res]');
    await page.click('#t-asks [data-res]'); await page.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0); await sleep(200);
    G().fresh(); rr = G().table('Responses').find(r => r.set_id === a.set_id && r.qid === a.qids[0]);
    check(await page.$('#t-asks tr.t-res [data-unres]') && rr.ask_status === 'resolved', 'Resolve → the row stays greyed with "Resolved · Undo" (server resolved)');
    await shot(page, 'go111_asked_resolved');
    await page.click('#t-asks [data-unres]'); await page.waitForFunction(() => window.SMLX && SMLX.WQ.list.length === 0); await sleep(200);
    G().fresh(); rr = G().table('Responses').find(r => r.set_id === a.set_id && r.qid === a.qids[0]);
    check(rr.ask_status === 'open' && await page.$('#t-asks [data-res]') && !(await page.$('#t-asks tr.t-res')), 'Undo → open again (row back to normal, server open)');
    await ctx.close();

    console.log('[class list: Gone over]');
    const cv = scope => { G().fresh(); return G().call('classView', [T, CID, scope || '']).rows; };
    const q0 = a.qids[0], q1 = a.qids[1], row = (rows, q) => rows.find(r => r.qid === q);
    let rs = cv('d30');
    check(!row(rs, q0).gone && !row(rs, q1).gone, 'wrong + untagged (and asked) → not gone over');
    G().fresh(); G().call('tagMistake', [T, a.set_id, q1, 'Concept Gap', '']);
    rs = cv('d30');
    check(row(rs, q1).gone && row(rs, q1).gone_ms > 0, 'every wrong student tagged + no open Ask → gone over');
    G().fresh(); G().call('tagMistake', [T, a.set_id, q0, 'Concept Gap', '']);    // a tag also resolves the open Ask
    rs = cv('d30');
    check(row(rs, q0).gone, 'tag (the Ask resolves with it) → gone over');
    G().fresh(); G().call('resolveAsk', [T, a.set_id, q0, true]);              // an Ask open again → back up
    rs = cv('d30');
    check(!row(rs, q0).gone, 'an open Ask again → back up (not gone over)');
    G().fresh(); G().call('resolveAsk', [T, a.set_id, q0, false]);
    // a new wrong answer from another student → back up
    const c = doSet('FX-T03', [0, 1, 2, 3, 4], [], '');
    rs = cv('d30');
    const both = c.qids.filter(q => a.qids.indexOf(q) >= 0 && row(rs, q) && row(rs, q).students.filter(s => !s.right1).length >= 2);
    const back = both.filter(q => q === q0 || q === q1);
    check(back.length ? back.every(q => !row(rs, q).gone) : true, 'a new wrong answer (untagged) → back up (' + (back.join(', ') || 'no overlap in this draw') + ')');
    // 30-day rule: make q1's tag 40 days old
    const R = G().sheets.Responses.rows, h = R[0];
    R.filter(r => r[h.indexOf('qid')] === q1 && r[h.indexOf('mistake_type')]).forEach(r => { r[h.indexOf('tagged_at')] = new Date(Date.now() - 40 * 86400000).toISOString(); });
    R.filter(r => r[h.indexOf('qid')] === q1 && r[h.indexOf('student_code')] === 'FX-T03').forEach(r => { r[h.indexOf('mistake_type')] = 'Concept Gap'; r[h.indexOf('tagged_at')] = new Date(Date.now() - 40 * 86400000).toISOString(); r[h.indexOf('asked')] = ''; });
    rs = cv('d30');
    const r1 = row(rs, q1);
    check(r1 && r1.gone && r1.gone_old, 'gone over 40 days ago → marked old (hidden unless All time / search)');
    rs = cv('all');
    check(row(rs, q1).gone && !row(rs, q1).gone_old, 'All time → listed again');

    G().fresh(); G().call('tagMistake', [T, c.set_id, q0, 'Careless Calculation', '']);   // FX-T03's new wrong answer tagged → q0 gone over again
    rs = cv('d30'); check(row(rs, q0).gone && !row(rs, q0).gone_old, 'tag the new wrong answer → gone over again');
    console.log('[class list on the page]');
    const p2 = (await E.newPage('desktop1280')).page;
    await H.login(p2, E.url, T); await p2.waitForSelector('.t-card[data-class="' + CID + '"]');
    await p2.$eval('.t-card[data-class="' + CID + '"]', e => e.click()); await p2.waitForSelector('#t-tabbody');
    await p2.selectOption('#t-scope', 'd30'); await p2.waitForSelector('#t-tabbody .t-row');
    await sleep(300);
    const page1 = await p2.evaluate(q1 => ({ gone: document.querySelector('.t-gone') && document.querySelector('.t-gone summary').textContent, inGone: [...document.querySelectorAll('.t-gone .t-row')].map(r => r.getAttribute('data-q')), shown: !!document.querySelector('.t-row[data-q="' + q1 + '"]'), last: (() => { const d = [...document.querySelectorAll('#t-tabbody > *')]; return d[d.length - 1] && d[d.length - 1].className; })() }), q1);
    check(page1.gone && /^Gone over \(\d+\)$/.test(page1.gone) && /t-gone/.test(page1.last) && page1.inGone.indexOf(q0) >= 0, 'folded "Gone over (n)" group at the bottom with ' + q0 + ' (' + page1.gone + ')');
    check(!page1.shown, 'the 40-day-old gone-over question is not listed (Last 30 days)');
    await p2.fill('#t-search', (await (async () => { G().fresh(); return G().ctx.questionRows_().find(r => r.qid === q1).code; })())); await sleep(200);
    check(!!(await p2.$('.t-row[data-q="' + q1 + '"]')), 'the code search finds it');
    await p2.fill('#t-search', ''); await sleep(100);
    await p2.$eval('.t-gone', e => { e.open = true; }); await sleep(100);
    await shot(p2, 'go111_gone_over');
    // newest first inside Gone over
    const ms = await p2.$$eval('.t-gone .t-row', r => r.map(x => x.getAttribute('data-q')));
    const gm = cv('d30').filter(r => r.gone && !r.gone_old).sort((x, y) => y.gone_ms - x.gone_ms).map(r => r.qid);
    check(JSON.stringify(ms) === JSON.stringify(gm), 'newest first inside Gone over');
    console.log('[student test screen: no blank paper]');
    { const sp = (await E.newPage('ipad')).page;
      await H.login(sp, E.url, 'FX-T01'); await sp.waitForSelector('#picker .sm-it');
      await sp.click('#picker [data-k="H.B"]'); await sp.click('#picker [data-n="5"]'); await sp.click('#btn-start');
      await sp.waitForSelector('#btn-begin'); await sp.click('#btn-begin'); await sp.waitForSelector('#qwrap .q.on');
      const st = await sp.evaluate(() => { const q = document.querySelector('#scr-test .q.on'), host = q.classList.contains('split') ? q.querySelector('.q-side') : q; return getComputedStyle(host, '::after').content; });
      check(st === 'none' || st === 'normal', 'student test screen: no blank paper (::after ' + st + ')'); }
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

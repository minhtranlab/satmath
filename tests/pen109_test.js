// #109 pen colours (go-over): 4 pens (Black, Blue, Red, Green) + 3 highlighters (Yellow, Pink, Light green); the colours sit at
// the RIGHT end of the horizontal pen bar (pens · gap · highlighters), tools on the left; every button ≥ 32 px; highlighters are
// semi-transparent, wide and drawn under the ink; default colour = Blue. #107 / #108 behaviour is covered by their own tests.
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const T = 'TEACH-FX-9';

async function goOver(E, dev, key, qids) {
  const { page, ctx } = await E.newPage(dev);
  await H.login(page, E.url, T); await page.waitForSelector('[data-prof="FX-T01"]');
  await page.evaluate(([k, q]) => SMLX.goOver(SMLX.call('goOverData', SMLX.A.code, q), { sid: 'go', notesKey: k, backLabel: 'Back' }), [key, qids]);
  await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page); await sleep(300);
  return { page, ctx };
}
// colour of one canvas pixel (CSS px inside the canvas)
const px = (p, x, y) => p.$eval('#tmain canvas.pen-cv', (c, [x, y]) => { const r = window.devicePixelRatio || 1; return Array.from(c.getContext('2d').getImageData(Math.round(x * r), Math.round(y * r), 1, 1).data); }, [x, y]);
async function line(p, b, x0, y, x1) { await p.mouse.move(b.x + x0, b.y + y); await p.mouse.down(); for (let i = 1; i <= 10; i++) await p.mouse.move(b.x + x0 + (x1 - x0) * i / 10, b.y + y); await p.mouse.up(); }

(async () => {
  const E = await H.setup();
  try {
    for (const dev of ['desktop1280', 'ipad', 'ipad-portrait']) {
      console.log('[' + dev + ']');
      const { page, ctx } = await goOver(E, dev, 'p109' + dev, ['FX1-003', 'FX1-004']);
      await page.click('#tool-pen'); await sleep(150);
      const bar = await page.$eval('#pen-bar', bar => {
        const r = e => e.getBoundingClientRect(), b = r(bar), cs = getComputedStyle(bar);
        const cols = [...bar.querySelectorAll('[data-pc]')], tools = [...bar.querySelectorAll('button:not([data-pc])')].filter(x => x.offsetParent);
        const grp = r(bar.querySelector('.pb-colors'));
        return { order: cols.map(x => x.getAttribute('data-pc')), titles: cols.map(x => x.title), on: bar.querySelector('[data-pc].on') && bar.querySelector('[data-pc].on').getAttribute('data-pc'),
          right: Math.round(b.right - parseFloat(cs.paddingRight) - grp.right), toolsRight: Math.max(...tools.map(x => r(x).right)), toolsTop: Math.min(...tools.map(x => r(x).top)), grpLeft: grp.left, grpTop: grp.top,
          gap: r(cols[4]).left - r(cols[3]).right, step: r(cols[2]).left - r(cols[1]).right,
          minSide: Math.min(...[...bar.querySelectorAll('button')].filter(x => x.offsetParent).map(x => Math.min(r(x).width, r(x).height))),
          horiz: b.width > b.height, overflow: bar.scrollWidth > bar.clientWidth + 1 || b.right > innerWidth + 1 || [...bar.children].some(x => x.getBoundingClientRect().right > b.right + 1) };
      });
      if (dev === 'desktop1280') {
        check(bar.order.join() === 'black,blue,red,green,yellow,pink,lgreen' && bar.titles.slice(4).every(t => /highlighter/.test(t)), '7 colours: pens Black, Blue, Red, Green · highlighters Yellow, Pink, Light green');
        check(bar.on === 'blue', 'default colour = Blue');
      }
      check(bar.horiz && Math.abs(bar.right) <= 2, dev + ': horizontal bar at the top; the colours end at the right edge of the bar (' + bar.right + ' px)');
      check(bar.grpLeft > bar.toolsRight || bar.grpTop > bar.toolsTop, dev + ': tools on the left, colours after them on the right');
      check(bar.gap >= bar.step + 6, dev + ': a gap between pens and highlighters (' + Math.round(bar.gap) + ' px vs ' + Math.round(bar.step) + ' px)');
      check(bar.minSide >= 32, dev + ': every button ≥ 32 px (smallest ' + Math.round(bar.minSide) + ' px)');
      check(!bar.overflow, dev + ': the bar fits (no sideways scroll)');
      if (dev === 'ipad') await shot(page, 'pen109_bar_ipad');
      if (dev === 'desktop1280') {
        // pixels: a black line, then a yellow highlighter across it → the black stays on top; highlighter alpha < 1
        const b = await (await page.$('#tmain canvas.pen-cv')).boundingBox();
        await page.click('#pen-bar [data-pc="black"]'); await line(page, b, 200, 300, 420);
        const ink = await px(page, 300, 300);
        check(ink[3] === 255 && ink[0] < 60, 'black pen: solid dark ink (' + ink.join(',') + ')');
        for (const [c, y] of [['yellow', 360], ['pink', 420], ['lgreen', 480]]) {
          await page.click('#pen-bar [data-pc="' + c + '"]'); await line(page, b, 200, y, 420);
          const v = await px(page, 300, y);
          check(v[3] > 40 && v[3] < 140, c + ' highlighter: semi-transparent (alpha ' + v[3] + ' / 255), wide');
        }
        await page.click('#pen-bar [data-pc="pink"]'); await page.click('#pen-bar [data-pw="2"]');
        await page.mouse.move(b.x + 300, b.y + 250); await page.mouse.down(); await page.mouse.move(b.x + 300, b.y + 350, { steps: 8 }); await page.mouse.up();
        const cross = await px(page, 300, 300), side = await px(page, 300, 285);
        check(cross[3] === 255 && cross[0] < 60, 'a pink highlighter drawn over the black line stays UNDER it (crossing = ' + cross.slice(0, 3).join(',') + ')');
        check(side[3] > 40 && side[3] < 160 && side[0] > 150, 'the highlighter itself is pink and see-through (' + side.join(',') + ')');
        const w = await page.$eval('#tmain canvas.pen-cv', c => { const r = window.devicePixelRatio || 1, d = c.getContext('2d').getImageData(Math.round(220 * r), 0, 1, c.height).data; let n = 0; for (let y = Math.round(380 * r); y < Math.round(460 * r); y++) if (d[y * 4 + 3] > 20) n++; return n / r; });
        check(w >= 12, 'highlighter stroke is wide (pink thin ≈ ' + Math.round(w) + ' px tall)');
        await page.click('#pen-bar [data-pc="red"]');
        check(await page.$eval('#pen-bar [data-pc="red"]', e => e.classList.contains('on')) && await page.$$eval('#pen-bar [data-pc].on', x => x.length) === 1, 'one colour selected at a time');
        await shot(page, 'pen109_colours');
      }
      await ctx.close();
    }
    H.englishOnly(E);
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();

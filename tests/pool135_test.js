// #135 ?pool=1: the library check reads what Practice can serve as COUNTS only (skill × E/M/H, per batch served / B / hold /
// excluded) — same rule as livePool_ (status live, version A, batch live, the teacher's / QK level on top). Nothing in it
// names a question: no qid, code, text or key, so it is safe on the public URL.
const { makeGas } = require('./server');
let F = 0, P = 0; const check = (c, m) => { if (c) { P++; console.log('  ✓ ' + m); } else { F++; console.log('  ✗ FAIL: ' + m); } };
const G = makeGas(), C = G.ctx;
const pool = () => { G.cache.clear(); G.fresh(); C._qrows = null; C._batchLive = null; C._ovr = null; return JSON.parse(C.doGet({ parameter: { pool: '1' } }).getContent()); };
const bt = C.readTable_('Batches').rows.find(r => r.batch === 'FX1');
C.updateRow_('Batches', bt._row, { live: 'Yes' });
const p0 = pool(), lp = C.livePool_();
const sum = o => Object.values(o.skills).reduce((a, s) => a + s.E + s.M + s.H, 0);
check(p0.ok && sum(p0) === lp.length && p0.total.E + p0.total.M + p0.total.H === lp.length, 'counts = livePool_ (' + lp.length + ' served): ' + JSON.stringify(p0.total));
const sk = lp[0].skill, d = lp[0].difficulty, before = p0.skills[sk][d], fx = p0.batches.FX1;
check(fx && fx.live && fx.served === fx.E + fx.M + fx.H, 'per batch: served = E + M + H (FX1 ' + JSON.stringify(fx) + ')');
check(JSON.parse(C.doGet({ parameter: { pool: '1' } }).getContent()).ok === false, 'a second call within 10 s: "wait" (rate limit, like ?perf=1)');
// a question on hold (Minh: "review later") leaves the pool, counted as hold
C.updateRow_('Questions', C.readTable_('Questions').rows.find(r => r.qid === lp[0].qid)._row, { status: 'hold' });
const p1 = pool();
check(p1.skills[sk][d] === before - 1 && p1.batches.FX1.hold === fx.hold + 1 && p1.batches.FX1.served === fx.served - 1, 'status hold → out of the pool (' + sk + ' ' + d + ' ' + before + ' → ' + p1.skills[sk][d] + '), counted as hold');
// the teacher / QK level wins (Item_Overrides)
const q2 = C.livePool_()[0], d2 = q2.difficulty, to = d2 === 'H' ? 'E' : 'H';
C.appendObjects_('Item_Overrides', [{ qid: q2.qid, difficulty: to, level: 1, set_by: 'QK', set_at: '2026-12-06' }]);
const p2 = pool();
check(p2.skills[q2.skill][to] === (p1.skills[q2.skill][to] || 0) + 1 && p2.skills[q2.skill][d2] === p1.skills[q2.skill][d2] - 1, 'an Item_Overrides level moves the question to its new difficulty (' + d2 + ' → ' + to + ')');
// batch live = No → nothing served from it
C.updateRow_('Batches', bt._row, { live: 'No' });
const p3 = pool();
check(p3.batches.FX1.served === 0 && !p3.batches.FX1.live, 'batch live = No → 0 served from it');
const raw = C.doGet({ parameter: { pool: '1' } }).getContent() + JSON.stringify(p2);
check(!/FX1-\d|"(qid|code|key|accepted|stem_html)"/.test(raw), 'no qid, code, key or text in the answer');
console.log('\n' + P + ' passed, ' + F + ' failed'); process.exit(F ? 1 : 0);

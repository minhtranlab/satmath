// #139 (Math Gym #215 / #213, Brain decision) no two of one family in a set / session — family = twin_group + all versions (A / B)
// of one item (version_of). Every picker: practice, sub-skill practice, Mixed, Review, assignments (builder), Daily goal, modules,
// Practice with teacher (Up next). Made-up library (fixtures + FX6) with families injected: twin groups of 3 in every skill ×
// difficulty, and a version B for many A items. 1 000+ simulated sets → 0 pairs. Also: subskill2 counts in that sub-skill's pool.
const { makeGas } = require('./server');
const { modLib } = require('./modlib');
const H = require('./h'); const { check } = H;
const G = makeGas({ libDir: modLib() }), C = G.ctx, T = 'TEACH-FX-9';
const fx6 = C.readTable_('Batches').rows.find(x => x.batch === 'FX6'); C.updateRow_('Batches', fx6._row, { live: 'Yes' }); C._batchLive = null; G.fresh();

// ---- families: twin groups of 3 per skill × difficulty; a version B for every 4th A item ----
const pool = C.livePool_(), grp = {};
pool.forEach(r => { const k = String(r.skill).replace(/^'/, '') + '|' + r.difficulty; (grp[k] = grp[k] || []).push(r); });
let tg = 0; const rowsQ = () => C.readTable_('Questions').rows;
Object.values(grp).forEach(a => { for (let i = 0; i + 1 < a.length; i += 3) { tg++; a.slice(i, i + 3).forEach(r => { const row = rowsQ().find(x => x.qid === r.qid); C.updateRow_('Questions', row._row, { twin_group: 'TG' + tg }); }); } });
G.fresh();
const addB = []; C.livePool_().forEach((r, i) => { if (i % 4 === 0) addB.push({ qid: r.qid + 'B', batch: r.batch, version: 'B', version_of: r.qid, type: r.type, domain: r.domain, skill: r.skill, subskill: r.subskill, difficulty: r.difficulty, level: r.level, twin_group: '', key: r.key, status: 'live', code: '' }); });
C.appendObjects_('Questions', addB); G.fresh();
const Q = {}; C.readTable_('Questions').rows.forEach(r => { Q[String(r.qid)] = r; });
check(tg > 50 && addB.length > 50, 'families injected: ' + tg + ' twin groups, ' + addB.length + ' A/B pairs');

let sets = 0, pairs = 0, empty = 0; const per = {}, bad = [];
function see(kind, qids) {
  if (!qids || !qids.length) { empty++; return; }
  sets++; per[kind] = (per[kind] || 0) + 1;
  const seen = {}; let p = 0;
  qids.forEach(q => { C.famKeys_(Q[String(q)] || { qid: q }).forEach(k => { if (seen[k]) p++; seen[k] = 1; }); });
  if (p) { pairs += p; if (bad.length < 5) bad.push(kind + ': ' + qids.join(',')); }
}
const S1 = 'FX-T01', skills = [...new Set(C.livePool_().map(r => String(r.skill).replace(/^'/, '')))];

// practice (whole skill) + one sub-skill
for (let i = 0; i < 16; i++) skills.forEach(k => { G.fresh(); see('practice', C.pickForPractice_(S1, k, 10, 'p' + i + k).qids); });
const subs = [...new Set(C.livePool_().map(r => String(r.subskill).replace(/^'/, '')))].filter(Boolean);
for (let i = 0; i < 4; i++) subs.forEach(sb => { const k = sb.split('.').slice(0, 2).join('.'); G.fresh(); see('sub', C.pickForSub_(S1, k, sb, 8, 's' + i + sb).qids); });
// Mixed
for (let i = 0; i < 150; i++) { G.fresh(); see('mixed', C.pickMixed_(S1, 10, 'm' + i).qids); }
// Daily goal (Recommended + chosen topics)
for (let i = 0; i < 100; i++) { G.fresh(); const pk = C.goalPick_(S1, 10, { mode: i % 2 ? 'choose' : 'recommended', topics: i % 2 ? skills.slice(i % 5, i % 5 + 3) : [] }, 'g' + i); see('goal', (pk.qids || (pk.items || []).map(x => x.qid || x))); }
// assignments (the builder)
for (let i = 0; i < 100; i++) { G.fresh(); const pk = G.call('pickAssignment', [T, { target: 'st:' + S1, topics: [{ code: skills[i % skills.length], n: 12, diffs: 'E,M,H' }, { code: skills[(i + 3) % skills.length], n: 8, diffs: 'M' }] }]);
  see('assignment', pk.topics.reduce((a, t) => a.concat(t.picked.map(x => x.qid)), [])); }
// modules
for (let i = 0; i < 45; i++) { G.fresh(); see('module', C.modBuild_(S1, ['M1', 'M2H', 'M2E'][i % 3], 'mod' + i).qids); }
// Review: open rows with whole twin groups and A items that have a B
const S2 = G.call('createStudent', [T, 'Review Fam (test)', []]).student_code; G.fresh();
const twinA = Object.values(grp).filter(a => a.length >= 3).slice(0, 6).reduce((x, a) => x.concat(a.slice(0, 3).map(r => r.qid)), []);
C.appendObjects_('Review', twinA.concat(addB.slice(0, 10).map(b => b.version_of)).map(q => ({ student_code: S2, qid: q, reason: 'wrong', from_set: 'S-x', added_at: C.nowIso_(), status: 'open', n_served: 0 }))); G.fresh();
for (let i = 0; i < 120; i++) {
  G.fresh(); const r = C.startReviewCore_(S2); G.fresh();
  const s = C.readTable_('Sets').rows.find(x => x.set_id === r.set_id);
  see('review', String(s.qids).split(',').concat(String(s.slots).split(',')).filter((q, j, a) => a.indexOf(q) === j && !(Q[q] && Q[q].version === 'B' && a.indexOf(Q[q].version_of) >= 0)));
  C.updateRow_('Sets', s._row, { status: 'abandoned' }); G.fresh();
}
// Practice with teacher: the served questions + Up next of each session
for (let i = 0; i < 40; i++) {
  G.fresh(); const SP = G.call('createStudent', [T, 'Pwt Fam ' + i + ' (test)', []]).student_code;
  G.fresh(); const sid = G.call('pwtStart', [T, SP, i % 3 ? [skills[i % skills.length]] : ['*'], ['E', 'M', 'H'][i % 3]]).session_id;
  G.fresh(); let o = G.call('pwtOpen', [SP, sid]);
  for (let k = 0; k < 7 && o && o.questions; k++) {
    const q = o.questions[0].qid; G.fresh(); G.call('pwtCheck', [SP, sid, q, String(C.keyList_(C.libQuestions_([q])[0])[0]), 30]);
    G.fresh(); o = G.call('pwtNext', [SP, sid, q]);
  }
  G.fresh(); const t = C.pwtFind_(sid), s = C.findSet_(sid);
  see('with teacher', C.setQids_(s).concat(JSON.parse(t.plan || '[]').map(x => x.qid)));
}
console.log('  sets by picker: ' + JSON.stringify(per) + (empty ? ' · empty: ' + empty : ''));
check(sets >= 1000, sets + ' simulated sets / sessions (practice, sub-skill, Mixed, Daily goal, assignments, modules, Review, with teacher)');
check(pairs === 0, 'no two of one family in one set: ' + pairs + ' pairs' + (bad.length ? ' — ' + bad.join(' | ') : ''));

// ---- subskill2 counts in that sub-skill's pool, once ----
G.fresh();
const bySub = {}; C.livePool_().forEach(r => { const sb = String(r.subskill).replace(/^'/, ''); (bySub[sb] = bySub[sb] || []).push(r); });
const sk = Object.keys(bySub).find(sb => { const k = sb.split('.').slice(0, 2).join('.'); return Object.keys(bySub).some(o => o !== sb && o.indexOf(k + '.') === 0); });
const k0 = sk.split('.').slice(0, 2).join('.'), other = Object.keys(bySub).find(o => o !== sk && o.indexOf(k0 + '.') === 0);
const X = bySub[sk][0]; C.updateRow_('Questions', rowsQ().find(r => r.qid === X.qid)._row, { subskill2: other }); G.fresh();
let hit = 0, twice = 0;
for (let i = 0; i < 60; i++) { G.fresh(); const a = C.pickForSub_(S1, k0, other, 8, 'x' + i).qids; if (a.indexOf(X.qid) >= 0) hit++; if (a.filter(q => q === X.qid).length > 1) twice++; }
check(hit > 0 && twice === 0, 'an item with subskill2 = ' + other + ' is served in that sub-skill\'s practice (' + hit + ' of 60 sets), never twice in one set');
G.fresh(); const SN = G.call('createStudent', [T, 'Sub2 New (test)', []]).student_code; G.fresh();
const hd = G.call('homeData', [SN, true]);
let cnt = null; JSON.stringify(hd, (k, v) => { if (v && typeof v === 'object' && v.code === other && v.fresh !== undefined) cnt = cnt || v; return v; });
check(cnt && cnt.fresh === bySub[other].length + 1, 'Home: the sub-skill counts the subskill2 item once (' + (cnt ? cnt.fresh : 'n/a') + ' new = ' + bySub[other].length + ' + 1)');
process.exit(H.summary() ? 1 : 0);

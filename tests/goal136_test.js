// #136 Daily goal (server): periods in Asia/Saigon (midnight), owed = size − answered with the 3 × goal cap, a period with no
// visit owes its whole size, a half-done set closes at period end (answered graded, the rest released), the set size is fixed
// once opened, Pause / Edit apply from the next period, Stop; the picker: Recommended vs Choose topics, the ramp (one step
// below the level, then up; easy → hard), Skill_Profile (no Easy for S.D), version A only, no key in what the student gets.
const { makeGas } = require('./server');
let F = 0, P = 0; const check = (c, m) => { if (c) { P++; console.log('  ✓ ' + m); } else { F++; console.log('  ✗ FAIL: ' + m); } };
const G = makeGas(), C = G.ctx, T = 'TEACH-FX-9', ST = 'FX-T01';
const call = (fn, ...a) => { G.fresh(); return C[fn](...a); };
const H = 3600000, DAY = 86400000;
const setClock = ms => G.shift(ms - C.goalNowMs_());
const at = (d, hh, mm) => d * DAY - 7 * H + (hh || 0) * H + (mm || 0) * 60000;          // day d (Asia/Saigon) at hh:mm
// every fixture batch live (S.D, Q.E, Q.G … in FX5; H.B in FX2)
C.readTable_('Batches').rows.forEach(b => { if (/^FX[1-5]$/.test(b.batch)) C.updateRow_('Batches', b._row, { live: 'Yes' }); });
G.fresh();
const Dn = C.goalDayOf_(C.goalNowMs_()) + 1;                                              // tomorrow = day 1 of the goal
const home = () => call('homeData', ST);
const card = () => (home().assignments || []).filter(a => a.goal)[0] || null;
const sets = () => G.table('Sets');
const periods = () => G.table('Goal_Periods').filter(r => r.student_code === ST);
const answer = (sid, k) => {
  G.fresh(); const s = C.findSet_(sid), qs = C.libQuestions_(C.setQids_(s)), ans = {};
  qs.slice(0, k).forEach(q => { ans[q.qid] = (q.type || 'mcq') === 'mcq' ? 'A' : '1'; });
  return call('autosave', ST, sid, { state: { parts: { P: { ans, cur: k } } }, events: [] });
};

console.log('[periods: Asia/Saigon days]');
{
  const d = C.goalDayFromStr_('2026-12-18');
  check(C.goalDayOf_(at(d, 23, 59) + 59000) === d && C.goalDayOf_(at(d + 1, 0, 0)) === d + 1, '23:59:59 on 18/12 is still 18/12; 00:00 (Asia/Saigon) = 19/12 (UTC 17:00)');
  check(C.goalDayLabel_(d) === 'Fri 18/12' && C.goalDayStr_(d) === '2026-12-18', 'labels: Fri 18/12 · 2026-12-18');
  const sr = C.readTable_('Settings').rows.find(r => r.key === 'goal_start_hour');
  C.updateRow_('Settings', sr._row, { value: 4 }); G.fresh();
  check(C.goalDayOf_(at(d + 1, 3, 59)) === d && C.goalDayOf_(at(d + 1, 4, 0)) === d + 1, 'goal_start_hour 4: 03:59 still the day before, 04:00 the new day');
  C.updateRow_('Settings', sr._row, { value: 0 }); G.fresh();
}

console.log('[teacher: create a goal 5/day for one student, from tomorrow]');
const g1 = call('createGoal', T, { target: 'st:' + ST, goal: 5, freq: 1, mode: 'recommended', start: C.goalDayStr_(Dn) });
const GID = g1.goal_id;
check(/^G-\d{8}-1$/.test(GID) && g1.per === '5/day', 'createGoal → ' + GID + ' (' + g1.per + ', starts ' + g1.starts + ')');
setClock(at(Dn - 1, 20)); check(!card(), 'the day before the start: no card');

console.log('[day 1: open → 5, answer 3, the day ends]');
setClock(at(Dn, 9, 30));
let c1 = card();
check(c1 && c1.title === 'Daily goal' && c1.n === 5 && !c1.owed && !c1.set_id && !c1.done, 'home card: "Daily goal", ring 5, Start');
const r1 = call('startGoal', ST, GID);
const s1 = r1.set_id, row1 = sets().find(s => s.set_id === s1);
check(r1.n === 5 && row1.kind === 'assignment' && row1.assignment_id === GID && row1.status === 'in_progress', 'startGoal → a normal assignment set of 5 (kind assignment, assignment_id = goal id)');
check(call('startGoal', ST, GID).set_id === s1, 'opening again in the same period → the same set');
const view = call('getSet', ST, s1, {}), txt = JSON.stringify(view);
check(view.questions.length === 5 && !/"(key|accepted|version_of|tags|rationale_html)"\s*:/.test(txt), 'what the student gets: 5 questions, no key / accepted / tags');
check(C.setQids_(C.findSet_(s1)).every(q => { const r = C.questionRows_().find(x => x.qid === q); return r && String(r.version || 'A') !== 'B' && r.status === 'live'; }), 'only live version-A questions');
answer(s1, 3);
check(card().answered === 3 && card().set_id === s1, 'card: Continue, 3 answered');
setClock(at(Dn + 1, 0, 5));                                                              // past midnight
let c2 = card();
const s1b = sets().find(s => s.set_id === s1), resp1 = G.table('Responses').filter(r => r.set_id === s1);
check(s1b.status === 'submitted' && Number(s1b.n) === 3 && /Closed at the end of its period: 3 of 5/.test(s1b.progress), 'period end: the half-done set is closed (3 answered graded, progress says so)');
check(resp1.length === 3 && resp1.every(r => r.try1_answer !== ''), 'the 2 unanswered questions are released (no Responses rows → never marked seen)');
const p1 = periods().find(p => p.period_start === C.goalDayStr_(Dn));
check(p1 && p1.status === 'partial' && +p1.size === 5 && +p1.answered === 3 && +p1.owed_out === 2, 'Goal_Periods day 1: size 5 · answered 3 · owed 2 · partial');
check(c2 && c2.n === 7 && c2.owed === 2, 'day 2 card: 7 questions (5 + 2 owed)');

console.log('[day 2: open 7, the teacher changes the goal to 10 → applies tomorrow]');
const r2 = call('startGoal', ST, GID);
check(r2.n === 7, 'startGoal → 7 questions');
const e1 = call('editGoal', T, GID, { goal: 10 });
check(e1.from === C.goalDayLabel_(Dn + 2), 'edit (goal 10) starts with the next period (' + e1.from + ')');
check(card().n === 7 && Number(sets().find(s => s.set_id === r2.set_id).n) === 7, 'the open set stays 7 (size fixed once opened)');
call('editGoal', T, GID, { goal: 5 });                                                   // back to 5 (still the next period)

console.log('[skip 3 periods (days 2 – 4, nothing answered) → day 5: 15 = the cap; missed in total]');
setClock(at(Dn + 4, 18));
const c5 = card();
const s2b = sets().find(s => s.set_id === r2.set_id);
check(s2b.status === 'expired', 'day 2 set opened, nothing answered → expired');
// day 2: 7 owed 7 · day 3: min(12, 15) = 12 owed 12 · day 4: min(17, 15) = 15 (2 over the cap) owed 15 · day 5: min(20, 15) = 15 (5 over)
check(c5 && c5.n === 15 && c5.owed === 15, 'day 5 card: 15 (capped at 3 × 5; owed coming in 15)');
const ps = periods().sort((a, b) => a.period_start < b.period_start ? -1 : 1);
check(ps.length === 4 && ps.map(p => p.status).join(',') === 'partial,missed,missed,missed' && ps.map(p => +p.size).join(',') === '5,7,12,15', 'Goal_Periods: partial 5 · missed 7 · missed 12 (no visit) · missed 15');
const r5 = call('startGoal', ST, GID);
const lines = call('classView', T, 'st:' + ST, '', true).goals;
check(r5.n === 15 && lines.length === 1 && lines[0].missed === 7 && lines[0].owed === 15, 'teacher: owed 15 · missed in total 7 (2 + 5 above the cap)');
check(lines[0].strip.map(x => x.st).join(',') === 'partial,missed,missed,missed,open' && lines[0].strip[0].set_id === s1, 'teacher strip: ◐ · · · open, the partial day opens its Result');
check(lines[0].week.total === 4 && lines[0].week.done === 0, '"last 7 days 0/4 periods done"');
check(call('classView', T, 'st:' + ST, '', true).scopes.some(s => s.id === 'a:' + GID && /Daily goal · 5\/day/.test(s.label)), 'Look at: "Daily goal · 5/day" = every set of the goal');

console.log('[finish day 5 → Done ✓ · next set]');
answer(r5.set_id, 15);
G.fresh(); const sub = call('submit', ST, r5.set_id, { state: JSON.parse(C.findSet_(r5.set_id).state_json), events: [] });
check(sub && sub.ok !== false && sets().find(s => s.set_id === r5.set_id).status === 'submitted', 'submit like any assignment → result');
const c5d = card();
check(c5d.done && c5d.next === C.goalDayLabel_(Dn + 5) && !c5d.set_id && c5d.result_set === r5.set_id, 'card: Done ✓ · next set ' + c5d.next);
setClock(at(Dn + 5, 7));
check(card().n === 5 && card().owed === 0, 'day 6: back to 5 (nothing owed)');

console.log('[Pause / Resume / Stop: from the next period]');
const pa = call('goalAction', T, GID, 'pause');
check(pa.from === C.goalDayLabel_(Dn + 6) && card() && card().n === 5, 'Pause → from ' + pa.from + '; today\'s set is still there');
setClock(at(Dn + 6, 9));
check(!card(), 'paused day: no card');
const pd = periods().find(p => p.period_start === C.goalDayStr_(Dn + 5));
check(pd && pd.status === 'missed' && +pd.owed_out === 5, 'day 6 (no visit) owes 5');
call('goalAction', T, GID, 'resume');
setClock(at(Dn + 7, 9));
check(card() && card().n === 10 && card().owed === 5, 'resumed: the owed 5 waited through the pause → 10');
check(periods().find(p => p.period_start === C.goalDayStr_(Dn + 6)).status === 'paused', 'Goal_Periods: the paused day is logged as paused (owes nothing)');
const tg = call('teacherAssignments', T).goals.find(g => g.goal_id === GID);
check(tg && tg.per === '5/day' && tg.who && !tg.pending, 'Assignment tab: the goal in Current (' + tg.who + ' · ' + tg.per + ')');
call('goalAction', T, GID, 'stop');
const tg2 = call('teacherAssignments', T).goals.find(g => g.goal_id === GID);
check(tg2 && tg2.pending && tg2.pending.state === 'stopped', 'Stop waits for the next period ("stops from ' + (tg2 && tg2.pending && tg2.pending.from) + '")');
setClock(at(Dn + 8, 9));
check(!card() && call('teacherAssignments', T).goals_past.some(g => g.goal_id === GID), 'after Stop: no card; the goal is in Past');

console.log('[picker]');
{
  const lv = C.readTable_('Levels').rows.find(r => r.student_code === 'FX-T03' && r.skill === 'H.B');
  if (lv) C.updateRow_('Levels', lv._row, { level: 'H' }); else C.appendObjects_('Levels', [{ student_code: 'FX-T03', skill: 'H.B', level: 'H', good_streak: 0 }]);
  G.fresh();
  const pk = C.goalPick_('FX-T03', 10, { mode: 'choose', topics: ['H.B'] }, 'seed-1');
  const lad = pk.qids.map(q => C.goalLadder_(C.questionRows_().find(r => r.qid === q)));
  check(pk.qids.length === 10 && pk.qids.every(q => C.questionRows_().find(r => r.qid === q).skill === 'H.B'), 'Choose topics (H.B): 10 questions, all H.B');
  check(lad.every((x, i) => !i || x >= lad[i - 1]), 'the set goes easy → hard (' + pk.slots + ')');
  check(pk.slots.split(',')[0] === 'M3' && pk.slots.split(',').filter(x => x[0] === 'H').length >= 8, 'Hard student: starts one step below (M3), then Hard');
  const sd = C.goalPick_('FX-T03', 5, { mode: 'choose', topics: ['S.D'] }, 'seed-2');
  check(sd.qids.length === 5 && sd.qids.every(q => { const r = C.questionRows_().find(x => x.qid === q); return r.skill === 'S.D' && r.difficulty !== 'E'; }), 'S.D (no Easy on the SAT): no Easy question, even for an Easy-level student');
  const rec = C.goalPick_('FX-T02', 5, { mode: 'recommended' }, 'seed-3'), per = {};
  rec.qids.forEach(q => { const k = C.questionRows_().find(r => r.qid === q).skill; per[k] = (per[k] || 0) + 1; });
  check(rec.qids.length === 5 && Object.values(per).every(x => x <= 2) && Object.keys(per).length >= 3, 'Recommended: spread over skills, at most 2 per skill in 5 (' + JSON.stringify(per) + ')');
  let rare = 0, tot = 0;
  for (let i = 0; i < 12; i++) C.goalPick_('FX-T02', 5, { mode: 'recommended' }, 'seed-r' + i).qids.forEach(q => { tot++; if (/^Q\.[FG]$/.test(C.questionRows_().find(r => r.qid === q).skill)) rare++; });
  const qg = C.goalPick_('FX-T02', 5, { mode: 'choose', topics: ['Q.G'] }, 'seed-g');
  check(rare === 0 && qg.qids.length === 5 && qg.qids.every(q => C.questionRows_().find(r => r.qid === q).skill === 'Q.G'), 'Q.G (rare on the SAT): 0 of ' + tot + ' Recommended questions; 5 of 5 when the teacher ticks it');
  const sub2 = C.goalPick_('FX-T02', 6, { mode: 'choose', topics: ['H.B', 'S.D'] }, 'seed-4'), sk2 = {};
  sub2.qids.forEach(q => { const k = C.questionRows_().find(r => r.qid === q).skill; sk2[k] = (sk2[k] || 0) + 1; });
  check(sk2['H.B'] === 3 && sk2['S.D'] === 3, 'two chosen topics, 6 questions → 3 + 3 (spread evenly)');
  check(C.goalTarget_('M', 0) === 2 && C.goalTarget_('M', 1) === 3 && C.goalTarget_('E', 0) === 0 && C.goalTarget_('E', 2) === 2 && C.goalTarget_('H', 0) === 5 && C.goalTarget_('H', 4) === 7, 'ramp: Medium E3 → M1 …, Easy E1 → E2 → E3, Hard M3 → … → H2/H3');
}

console.log('[a class goal: each member has their own periods; validation]');
{
  C.appendObjects_('Classes', [{ class_id: 'C-GT', name: 'Goal class (test)', student_codes: 'FX-T01, FX-T03', active: 'Yes' }]); G.fresh();
  const gc = call('createGoal', T, { target: 'C-GT', goal: 5, freq: 7, mode: 'recommended' });
  const a2 = (call('homeData', 'FX-T01').assignments || []).filter(a => a.goal_id === gc.goal_id)[0];
  const o2 = call('startGoal', 'FX-T01', gc.goal_id);
  const gl = call('classView', T, 'C-GT', '', true).goals.filter(g => g.goal_id === gc.goal_id);
  check(a2 && a2.n === 5 && a2.per === '5/week' && o2.n === 5 && gl.length === 2 && gl.map(g => g.strip.slice(-1)[0].st).sort().join(',') === 'due,open', 'class goal 5/week: each student their own card and set; the class screen has one line per student (open · due)');
  let err = ''; try { call('createGoal', T, { target: 'st:' + ST, goal: 5, freq: 4 }); } catch (e) { err = e.message; }
  check(/every day, every 2 days/.test(err), 'frequency must be 1 / 2 / 3 / 7 days');
  err = ''; try { call('createGoal', T, { target: 'st:' + ST, goal: 5, freq: 1, mode: 'choose', topics: [] }); } catch (e) { err = e.message; }
  check(/Tick at least one topic/.test(err), 'Choose topics with none ticked → refused');
  const g2 = call('createGoal', T, { target: 'st:FX-T03', goal: 10, freq: 2, mode: 'choose', topics: ['S.D', 'Q.E'] });
  G.fresh(); const c3 = (call('homeData', 'FX-T03').assignments || []).filter(a => a.goal_id === g2.goal_id)[0];
  check(c3 && c3.n === 10 && c3.due && c3.per === '10 every 2 days', 'every 2 days: card 10, due ' + (c3 && c3.due));
  const o3 = call('startGoal', 'FX-T03', g2.goal_id);
  check(o3.n === 10 && C.setQids_(C.findSet_(o3.set_id)).every(q => ['S.D', 'Q.E'].includes(C.questionRows_().find(r => r.qid === q).skill)), 'chosen topics only (S.D + Q.E)');
}
console.log('\n' + P + ' passed, ' + F + ' failed'); G.resetShift(); process.exit(F ? 1 : 0);

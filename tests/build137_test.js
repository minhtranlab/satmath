// #137 (copied from Math Gym #97) the deploy check: ?build=1 names the build; ?update=1 / ?flush=1 name it near the start
// (tools/after_deploy.sh compares it with the commit it just deployed, so an answer from the OLD version is not taken).
const { makeGas } = require('./server');
let F = 0, P = 0; const check = (c, m) => { if (c) { P++; console.log('  ✓ ' + m); } else { F++; console.log('  ✗ FAIL: ' + m); } };
const g = makeGas(), C = g.ctx;
const get = p => { g.fresh(); return C.doGet({ parameter: p }).getContent(); };
C.APP_BUILD = 'abc1234';
const b = get({ build: '1' });
check(b === 'SAT Math Lib build: abc1234', '?build=1 → "' + b + '" (one short line, no data)');
const u1 = get({ update: '1' }), u2 = get({ update: '1' });
check(/^SAT Math Lib update: (done|done with notes)[^·]* · build abc1234 · v\d/.test(u1), '?update=1 → "' + u1.slice(0, 60) + '…" (the build comes first)');
check(/^SAT Math Lib update: already up to date · build abc1234 · v\d/.test(u2), 'again → "already up to date · build abc1234 …"');
const f = get({ flush: '1' });
check(/flushed · build abc1234$/.test(f), '?flush=1 → "' + f + '"');
// the script itself, against a fake web app that answers from the OLD build first
const http = require('http'), { execFile } = require('child_process');
let n = 0;
const srv = http.createServer((q, r) => { const u = q.url; n++; r.end(/build=1/.test(u) ? 'SAT Math Lib build: ' + (n < 3 ? 'old0000' : 'abc1234') : /update=1/.test(u) ? 'SAT Math Lib update: done · build abc1234 · v0.27.0' : 'SAT Math Lib cache: flushed · build abc1234'); });
srv.listen(0, () => {
  execFile('bash', [__dirname + '/../tools/after_deploy.sh'], { env: Object.assign({}, process.env, { BASE_URL: 'http://127.0.0.1:' + srv.address().port + '/exec', DEPLOY_ID: 'x', WANT: 'abc1234def', WAIT_MAX: '60', RETRY_SLEEP: '1', NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' }), encoding: 'utf8' }, (err, out) => {
    check(!err && /not yet: SAT Math Lib build: old0000/.test(out) && /update: done · build abc1234/.test(out) && /flushed · build abc1234/.test(out), 'after_deploy.sh waits while the old build answers, then ?update=1 + ?flush=1 on the new one');
    srv.close(); console.log('\n' + P + ' passed, ' + F + ' failed'); process.exit(F ? 1 : 0);
  });
});

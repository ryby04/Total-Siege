'use strict';
/* v7.1.5: sight cache still cheap on a late 5p highlands match; maps stay large. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
const Sim = require(path.join(ROOT, 'sim.js'));
let failed = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); failed++; } }

{
  const S = Sim.createGame({
    map: 'highlands', seed: 4,
    players: [
      { color: 'blue', team: 1, ai: false },
      { color: 'brown', team: 1, ai: true, diff: 'medium' },
      { color: 'red', team: 2, ai: true, diff: 'medium' },
      { color: 'yellow', team: 3, ai: true, diff: 'medium' },
      { color: 'green', team: 4, ai: true, diff: 'medium' }
    ]
  });
  assert(S.W >= 2800, 'map must stay >= 2800, got ' + S.W);
  for (let i = 0; i < 15; i++) Sim.step(S, []);
  const t0 = process.hrtime.bigint();
  const n = 1800;
  for (let i = 0; i < n; i++) Sim.step(S, []);
  const avg = Number(process.hrtime.bigint() - t0) / 1e6 / n;
  assert(avg < 2.5, '5p highlands steps should stay cheap, avg=' + avg.toFixed(3) + 'ms');
  console.log('v715 step budget 5p highlands avg', avg.toFixed(3), 'ms over', n, 'ticks (ents', S.ents.length + ', W', S.W + ')');
}
if (failed) { console.error('v715-test failed:', failed); process.exit(1); }
console.log('v715-test ok');

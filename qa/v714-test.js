'use strict';
/* v7.1.4: no shared ally vision; explore() skip; teams/colors/victory still work; step budget. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
const Sim = require(path.join(ROOT, 'sim.js'));
const Fog = require(path.join(ROOT, 'fog.js'));
let failed = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); failed++; } }

{
  const S = Sim.createGame({
    map: 'training', seed: 1, world: 1600,
    players: [
      { color: 'blue', team: 1, ai: false, name: 'You' },
      { color: 'brown', team: 1, ai: true, name: 'Ally', diff: 'easy' },
      { color: 'red', team: 2, ai: true, name: 'Foe', diff: 'easy' }
    ]
  });
  assert(Sim.allied(S, 0, 1) && !Sim.allied(S, 0, 2), 'teams still ally correctly');
  const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const ally = S.ents.find(e => e.owner === 1 && e.type === 'commander');
  for (let i = 0; i < 8; i++) Sim.step(S, []);
  const F = Fog.update(S, 0, null);
  const youI = Sim.tileAt(S, you.x, you.y), allyI = Sim.tileAt(S, ally.x, ally.y);
  assert(F.vis[youI], 'local vis includes your commander');
  assert(!F.vis[allyI], 'fog vis must not include the ally at their own start');
  const p0 = S.players[0].explored, p1 = S.players[1].explored;
  assert(p0 && p0[youI], 'your explored includes your start');
  assert(!(p0 && p0[allyI]), 'your explored must not include the ally start');
  assert(p1 && p1[allyI], 'ally CPU still explores for itself');
  // ALLY is still allied; moving them into your sight makes them visible
  const ox = ally.x, oy = ally.y;
  ally.x = you.x + 40; ally.y = you.y; ally.px = ally.x; ally.py = ally.y;
  const F2 = Fog.update(S, 0, F);
  const nearI = Sim.tileAt(S, ally.x, ally.y);
  assert(F2.vis[nearI], 'ally in your own sight should be visible');
  ally.x = ox; ally.y = oy; ally.px = ox; ally.py = oy;
  Sim.step(S, [{ t: 'attack', p: 0, ids: [you.id], target: ally.id }]);
  assert(!you.order || you.order.t !== 'attack' || you.order.id !== ally.id, 'allies still cannot attack each other');
}

{
  const S = Sim.createGame({
    map: 'highlands', seed: 4,
    players: [
      { color: 'blue', team: 1, ai: false },
      { color: 'brown', team: 1, ai: true, diff: 'easy' },
      { color: 'red', team: 2, ai: true, diff: 'easy' },
      { color: 'yellow', team: 3, ai: true, diff: 'easy' },
      { color: 'green', team: 4, ai: true, diff: 'easy' }
    ]
  });
  assert(S.W >= 2800, 'map must stay >= 2800, got ' + S.W);
  // first ticks pay for initial markSight
  for (let i = 0; i < 15; i++) Sim.step(S, []);
  const t0 = process.hrtime.bigint();
  const n = 900;
  for (let i = 0; i < n; i++) Sim.step(S, []);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const avg = ms / n;
  assert(avg < 2.5, '900 mid-start steps should stay cheap after sight cache, avg=' + avg.toFixed(3) + 'ms');
  console.log('step budget 5p highlands avg', avg.toFixed(3), 'ms over', n, 'ticks (ents', S.ents.length + ')');
}

{
  const a = Sim.createGame({ map: 'highlands', seed: 9, players: [
    { color: 'blue', team: 1, ai: false }, { color: 'brown', team: 1, ai: true }
  ] });
  const b = Sim.createGame({ map: 'highlands', seed: 9, players: [
    { color: 'blue', team: 1, ai: false }, { color: 'brown', team: 1, ai: true }
  ] });
  for (let i = 0; i < 120; i++) { Sim.step(a, []); Sim.step(b, []); }
  assert(Sim.hash(a) === Sim.hash(b), 'hash stays deterministic with sight cache');
}

if (failed) { console.error('v714-test failed:', failed); process.exit(1); }
console.log('v714-test ok');

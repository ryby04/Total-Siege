'use strict';
/* v7.1.3: feature caps, climbable classic maps, retired-map fallback, alliances, brown. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } };
const Maps = require('../maps.js');
const Sim = require('../sim.js');
const Fog = require('../fog.js');

const BROWN = '#5a3a1e';
assert(Sim.COLORS.find(c => c.id === 'brown').c === BROWN, 'brown must stay ' + BROWN);

const retired = ['ironworld', 'canyon', 'archipelago'];
for (const id of retired) {
  const m = Maps.genMap(id, 2, 7);
  assert(m.id === 'highlands', id + ' should fall back to highlands, got ' + m.id);
  const S = Sim.createGame({ map: id, seed: 7, players: 2 });
  assert(S.map.id === 'highlands' && S.cfg.map === 'highlands', id + ' createGame fallback');
}

function featCount(id, n) {
  return Maps.genMap(id, n, 7).feats.length;
}
for (const [id, n] of [['highlands', 2], ['highlands', 6], ['riveted', 2], ['riveted', 6], ['crowgate', 2], ['magma', 2], ['damascus', 2]]) {
  const nF = featCount(id, n);
  assert(nF <= 360, id + ' ' + n + 'p feats ' + nF + ' exceed cap 360');
  assert(nF >= 80, id + ' ' + n + 'p feats ' + nF + ' unexpectedly sparse');
}
assert(featCount('training', 2) <= 130, 'training feat cap');
assert(featCount('highlands', 2) <= 240, 'highlands 2p should be ~240');
assert(featCount('riveted', 6) <= 360, 'riveted 6p wreck/feature cap');

function vehBlocked(id, n) {
  const m = Maps.genMap(id, n, 7);
  const tw = m.tw, th = m.th;
  let veh = 0, edges = 0;
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const i = ty * tw + tx; if (m.type[i] !== 0) continue;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const nx = tx + dx, ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= tw || ny >= th) continue;
      const j = ny * tw + nx; if (m.type[j] !== 0) continue;
      edges++;
      if (Math.abs((m.height[i] || 0) - (m.height[j] || 0)) > 0.13) veh++;
    }
  }
  return { veh, edges };
}
for (const id of ['highlands', 'magma', 'arctic']) {
  const a = vehBlocked(id, 2), b = vehBlocked(id, 6);
  assert(a.veh === 0, id + ' 2p still has ' + a.veh + ' vehicle-blocked land edges');
  assert(b.veh === 0, id + ' 6p still has ' + b.veh + ' vehicle-blocked land edges');
}
assert(vehBlocked('crowgate', 2).veh > 0, 'Crowgate should keep designed steep approaches');
assert(vehBlocked('riveted', 2).veh > 0, 'Riveted Heights should keep designed ridges');

// path still exists between 2p highlands starts
{
  const S = Sim.createGame({ map: 'highlands', seed: 7, players: 2 });
  const a = S.players[0], b = S.players[1];
  const path = Sim.findPath(S, 'ground', a.sx, a.sy, b.sx, b.sy);
  assert(path && path.length > 2, 'vehicles should path across Greenmoor Highlands');
}

// unique colors when a duplicate is requested
{
  const S = Sim.createGame({
    map: 'highlands', seed: 1,
    players: [
      { color: 'blue', ai: false },
      { color: 'blue', ai: true },
      { color: 'red', ai: true }
    ]
  });
  const cols = S.players.map(p => p.colorId);
  assert(new Set(cols).size === 3, 'duplicate colors must be reassigned, got ' + cols);
  assert(cols[0] === 'blue', 'first player keeps blue');
}

// alliances: no targeting, no shared vision, team victory
{
  const S = Sim.createGame({
    map: 'training', seed: 1, world: 1600,
    players: [
      { color: 'blue', team: 1, ai: false, name: 'You' },
      { color: 'red', team: 1, ai: true, name: 'Ally', diff: 'easy' },
      { color: 'yellow', team: 2, ai: true, name: 'Foe', diff: 'easy' }
    ]
  });
  assert(Sim.allied(S, 0, 1) && !Sim.allied(S, 0, 2) && !Sim.allied(S, 1, 2), 'team 1 allied, team 2 is the enemy');
  const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const ally = S.ents.find(e => e.owner === 1 && e.type === 'commander');
  const foe = S.ents.find(e => e.owner === 2 && e.type === 'commander');
  // walk a few ticks so weapons can acquire
  for (let i = 0; i < 30; i++) Sim.step(S, []);
  const atkAlly = Sim.apply && false;
  // issue an attack on the ally — command should be rejected / not applied as a hostile order
  Sim.step(S, [{ t: 'attack', p: 0, ids: [you.id], target: ally.id }]);
  const o = you.order;
  assert(!o || o.t !== 'attack' || o.id !== ally.id, 'attack-ally command should be ignored, got ' + JSON.stringify(o));
  Sim.step(S, [{ t: 'attack', p: 0, ids: [you.id], target: foe.id }]);
  assert(you.order && you.order.t === 'attack' && you.order.id === foe.id, 'attack-enemy command should stick');

  // no shared vision: the ally's start is not in your current sight
  const F = Fog.update(S, 0, null);
  const allyI = Sim.tileAt(S, ally.x, ally.y);
  const youI = Sim.tileAt(S, you.x, you.y);
  assert(F.vis[youI], 'you should see your own commander');
  assert(!F.vis[allyI], 'allied commander should not share vision with you');
  assert(Fog.allied(S, 0, 1) && !Fog.allied(S, 0, 2), 'Fog.allied still matches Sim.allied (teams)');

  // team victory: kill the enemy commander, ally still up, you still up
  foe.hp = 0;
  Sim.step(S, []);
  assert(S.over, 'match should end when the only enemy team falls');
  assert(S.winner === 0 || S.winner === 1, 'winner should be a team-1 player, got ' + S.winner);
  assert(Sim.allied(S, 0, S.winner), 'you should count as winning with your team');
}

// team victory when the human falls but the allied CPU wins
{
  const S = Sim.createGame({
    map: 'training', seed: 2, world: 1600,
    players: [
      { color: 'blue', team: 1, ai: false, name: 'You' },
      { color: 'red', team: 1, ai: true, name: 'Ally', diff: 'easy' },
      { color: 'yellow', team: 2, ai: true, name: 'Foe', diff: 'easy' }
    ]
  });
  const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const foe = S.ents.find(e => e.owner === 2 && e.type === 'commander');
  you.hp = 0;
  Sim.step(S, []);
  assert(!S.over && S.players[0].alive === false && S.players[1].alive, 'allied CPU should keep the match going after you fall');
  foe.hp = 0;
  Sim.step(S, []);
  assert(S.over && Sim.allied(S, 0, S.winner), 'your team still wins after you fall');
}

// hash is deterministic and includes team
{
  const cfg = { map: 'highlands', seed: 9, players: [
    { color: 'blue', team: 1, ai: false },
    { color: 'red', team: 2, ai: true, diff: 'medium' }
  ] };
  const A = Sim.createGame(cfg), B = Sim.createGame(JSON.parse(JSON.stringify(cfg)));
  for (let i = 0; i < 90; i++) { Sim.step(A, []); Sim.step(B, []); }
  assert(Sim.hash(A) === Sim.hash(B), 'same team/color cfg must stay deterministic');
  const cfg2 = JSON.parse(JSON.stringify(cfg)); cfg2.players[1].team = 1;
  const C = Sim.createGame(cfg2);
  for (let i = 0; i < 90; i++) Sim.step(C, []);
  assert(C.players[0].team === 1 && C.players[1].team === 1, 'ally cfg applied');
}

// Damascus Trail theme is still temperate (colors not changed)
{
  const m = Maps.genMap('damascus', 2, 7);
  assert(m.id === 'damascus' && m.theme === 'temperate', 'Damascus Trail theme must stay temperate');
}

console.log('v713-test ok');

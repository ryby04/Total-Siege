'use strict';
/* v7.1.1: Damascus Trail map (logo-faithful D mesa, carved cross, lettered ridge). */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js'), Maps = require('../maps.js');

const ID = 'damascus';
const def = Maps.MAPS.find(m => m.id === ID);
assert(def, 'Damascus Trail is listed');
assert(def.name === 'Damascus Trail', 'name is Damascus Trail');
assert(def.theme === 'temperate' && def.layout === 'logo', 'temperate logo layout');
assert(def.desc && /D|cross|mesa|arc/i.test(def.desc), 'description mentions the shape');
assert(Maps.MAPS.length >= 10 && Maps.MAPS.some(m => m.id === 'damascus'), 'Damascus Trail still listed among public maps');
assert(Maps.worldSize(2) === 4200 && Maps.worldSize(6) === 7000, 'player-count scale is unchanged');

const sizes = { 2: 4200, 3: 4920, 4: 5600, 5: 6320, 6: 7000 };
for (const n of [2, 3, 4, 5, 6]) {
  const S = Sim.createGame({ map: ID, seed: 7, players: n });
  assert(S.W === sizes[n] && S.H === sizes[n], n + 'p is ' + sizes[n]);
  assert(S.W >= 2800, 'never below 2800');
  assert(S.players.length === n && S.map.starts.length === n, n + 'p has ' + n + ' starts');
  let mind = 1e9;
  for (let i = 0; i < n; i++) {
    const p = S.players[i];
    assert(p.sx > 160 && p.sy > 160 && p.sx < S.W - 160 && p.sy < S.H - 160, 'start in bounds');
    assert(S.map.type[Sim.tileAt(S, p.sx, p.sy)] === 0, 'start is land');
    const metal = S.spots.filter(s => Math.hypot(s.x - p.sx, s.y - p.sy) < 700).length;
    assert(metal >= 2, n + 'p start ' + i + ' has metal nearby (got ' + metal + ')');
    const vents = S.vents.filter(s => Math.hypot(s.x - p.sx, s.y - p.sy) < 1100).length;
    assert(vents >= 1, n + 'p start ' + i + ' has a geo vent nearby (got ' + vents + ')');
    for (let j = i + 1; j < n; j++) mind = Math.min(mind, Math.hypot(p.sx - S.players[j].sx, p.sy - S.players[j].sy));
  }
  assert(mind > 1200, n + 'p starts are spread (min ' + Math.round(mind) + ')');
  const water = [...S.map.type].filter(t => t === 1).length;
  assert(water === 0, 'Damascus Trail is dry land (cross is a canyon, not a river)');
  const hMin = Math.min(...S.map.height), hMax = Math.max(...S.map.height);
  assert(hMax - hMin > 0.35, 'real elevation range (' + hMin.toFixed(2) + '–' + hMax.toFixed(2) + ')');
  const regs = S.players.map(p => S.region[Sim.tileAt(S, p.sx, p.sy)]);
  assert(regs.every(r => r === regs[0] && r > 0), n + 'p starts share a land region');
  const path = Sim.findPath(S, 'ground', S.players[0].sx, S.players[0].sy, S.players[1].sx, S.players[1].sy, 'cmdr');
  assert(path && path.length, n + 'p ground path between starts');
  console.log('ok layout', n + 'p min', Math.round(mind));
}
assert(Maps.genMap('training', 2, 1).W === 1600, 'Training Yard stays 1600');

// Logo-space samples on the 2p map: D high, cross low in a plus, letters high, EST mid, lowlands low.
{
  const S = Sim.createGame({ map: ID, seed: 7, players: 2 });
  const W = S.W, sc = 0.56 * W / 360, ox = W / 2 - 250 * sc, oy = W / 2 - 258 * sc;
  const at = (lx, ly) => {
    const x = ox + lx * sc, y = oy + ly * sc, i = Sim.tileAt(S, x, y);
    return { h: S.map.height[i], t: S.map.type[i], x, y };
  };
  const bowl = at(300, 280), stem = at(200, 300), crossV = at(216, 280), crossH = at(230, 258);
  const crossN = at(216, 230), letter = at(250, 100), est = at(250, 410), low = at(80, 258);
  assert(bowl.h > 0.74 && bowl.t === 0, 'D bowl is a walkable plateau (h=' + bowl.h.toFixed(2) + ')');
  assert(stem.h > 0.74 && stem.t === 0, 'D stem is a walkable plateau (h=' + stem.h.toFixed(2) + ')');
  assert(crossV.h < 0.40 && crossV.t === 0, 'cross vertical is a carved land canyon');
  assert(crossH.h < 0.40 && crossH.t === 0, 'cross horizontal is a carved land canyon');
  assert(crossN.h < 0.40, 'north arm of the cross is also carved');
  assert(letter.h > 0.74 && letter.t === 2, 'lettering arc is a rock ridge');
  assert(est.h > 0.48 && est.h < 0.70 && est.t === 0, 'EST. 2025 is a mid-height walkable hill');
  assert(low.h < 0.45 && low.t === 0, 'outside the logo is lowland');
  // Plus shape: points just off the arms stay high (the D plateau around the cut)
  const offV = at(200, 280), offH = at(216, 300);
  assert(offV.h > 0.70 && offH.h < 0.40, 'cross reads as a plus (west of vertical is plateau, south of center is still the cut)');
  const bonus = Sim.elevBonus(S, { x: bowl.x, y: bowl.y, cls: 'ground', type: 'commander' });
  assert(bonus > 0.15 && bonus <= Sim.ELEV_MAX, 'D plateau is real high ground (bonus ' + bonus.toFixed(3) + ')');
  const curl = at(125, 205), mid = at(250, 275);
  const pC = Sim.findPath(S, 'ground', curl.x, curl.y, mid.x, mid.y, 'cmdr');
  const pV = Sim.findPath(S, 'ground', curl.x, curl.y, mid.x, mid.y, 'dart');
  assert(pC && pC.length && pV && pV.length, 'curl ramp lets a commander and a vehicle onto the mesa');
  // Word-gap passes: a ground unit can go around the north of the D without climbing the letters
  const west = at(80, 200), east = at(400, 200);
  const around = Sim.findPath(S, 'ground', west.x, west.y, east.x, east.y, 'cmdr');
  assert(around && around.length, 'lowland path exists around / through the lettering gaps');
  console.log('ok logo shape D/cross/letters/EST');
}

// Determinism + save/load
{
  const run = (seed, n, ticks) => {
    const S = Sim.createGame({ map: ID, seed, players: n });
    for (let i = 0; i < ticks; i++) Sim.step(S, i === 40 ? [{ t: 'move', p: 0, ids: [S.ents.find(e => e.owner === 0 && e.type === 'commander').id], x: S.players[0].sx + 120, y: S.players[0].sy + 40 }] : []);
    return Sim.hash(S);
  };
  assert(run(11, 2, 240) === run(11, 2, 240), 'Damascus Trail is deterministic');
  const S = Sim.createGame({ map: ID, seed: 5, players: 2 });
  const L = Sim.deserialize(Sim.serialize(S));
  assert(L.W === 4200 && L.cfg.map === ID, 'save keeps world and id');
  assert(Sim.hash(L) === Sim.hash(S), 'save/load hash matches');
}

// AI smokes
{
  function smoke(n, diff, ticks) {
    const players = [];
    for (let i = 0; i < n; i++) players.push({ color: Sim.COLORS[i].id, name: i ? 'AI ' + i : 'A', ai: i > 0, diff });
    const S = Sim.createGame({ map: ID, seed: 17 + n, players });
    const t0 = Date.now();
    for (let i = 0; i < ticks; i++) Sim.step(S, []);
    const ms = Date.now() - t0;
    const ai = S.players.filter(p => p.ai);
    const alive = ai.filter(p => p.alive).length;
    const buildings = S.ents.filter(e => !e.dead && e.kind === 'building' && e.owner > 0).length;
    const income = ai.reduce((s, p) => s + (p.im || 0), 0);
    const stuck = S.ents.filter(e => e.type === 'commander' && e.owner > 0 && e.stuck > 80).length;
    return { n, diff, ticks, ms, alive, buildings, income, stuck };
  }
  for (const diff of ['easy', 'medium', 'hard']) {
    const r = smoke(2, diff, 1500);
    assert(r.alive === 1, '2p ' + diff + ' AI stays alive');
    if (diff !== 'easy') assert(r.buildings > 0 || r.income > 1, '2p ' + diff + ' AI expands (bld ' + r.buildings + ', inc ' + r.income + ')');
    console.log('ok smoke 2p', diff, 'bld', r.buildings, 'inc', r.income.toFixed(2), 'stuck', r.stuck, r.ms + 'ms');
  }
  const r6 = smoke(6, 'medium', 900);
  assert(r6.alive >= 4, '6p medium: most AI alive (' + r6.alive + ')');
  assert(r6.buildings > 0 || r6.income > 1, '6p medium expands (bld ' + r6.buildings + ')');
  console.log('ok smoke 6p medium', 'bld', r6.buildings, 'inc', r6.income.toFixed(2), 'alive', r6.alive, 'stuck', r6.stuck, r6.ms + 'ms');
  const hard6 = smoke(6, 'hard', 1200);
  assert(hard6.alive >= 4, '6p Hard stays alive');
  console.log('ok smoke 6p hard', 'bld', hard6.buildings, 'inc', hard6.income.toFixed(2), 'stuck', hard6.stuck, hard6.ms + 'ms');
}

console.log('v7.1.1 sim tests passed');

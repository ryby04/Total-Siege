'use strict';
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js');
const Tut = require('../tutorial.js');
const D = Sim.DEFS;

const add = (S, t, o, x, y) => {
  const d = D[t];
  const e = { id: S.nextId++, type: t, owner: o, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0,
    cds: d.weapons.map(() => 0), order: null, path: null, done: true, prog: 1, nano: 0, dead: false };
  if (d.kind === 'building') { e.queue = []; e.qp = 0; }
  if (d.carry) e.cargo = 0;
  S.ents.push(e); S.byId.set(e.id, e);
  if (d.kind === 'building') {
    const ts = S.map.ts, fp = d.fp, tx0 = Math.round(x / ts - fp / 2), ty0 = Math.round(y / ts - fp / 2);
    for (let j = 0; j < fp; j++) for (let i = 0; i < fp; i++) {
      const tx = tx0 + i, ty = ty0 + j; if (tx < 0 || ty < 0 || tx >= S.map.tw || ty >= S.map.th) continue;
      S.occ[ty * S.map.tw + tx] = e.id;
    }
  }
  return e;
};

// ---- Ironworld ----
const M = Sim.Maps.genMap('riveted', 6, 1);
assert(M.id === 'riveted' && M.name === 'Riveted Heights' && M.theme === 'metal' && M.metalGround, 'Riveted Heights meta');
assert(M.starts.length === 6, '6 fair starts');
assert(M.tidal === 0, 'no tidal / no water needed');
const water = M.type.reduce((n, t) => n + (t === 1 ? 1 : 0), 0);
assert(water === 0, 'no water tiles (' + water + ')');
assert(M.spots.length >= 6, 'richer deposits present: ' + M.spots.length);
assert(M.vents.length >= 4, 'geothermal vents: ' + M.vents.length);
const wrecks = M.feats.filter(f => f.k === 'wreck').length, trees = M.feats.filter(f => f.k === 'tree').length;
assert(wrecks >= 80, 'lots of wrecks: ' + wrecks);
assert(trees === 0, 'no trees on metal world: ' + trees);
for (const n of [2, 3, 4, 5, 6]) {
  const m = Sim.Maps.genMap('riveted', n, 1);
  assert(m.starts.length === n, n + ' starts');
  const dmin = Math.min(...m.starts.flatMap((a, i) => m.starts.map((b, j) => i === j ? 1e9 : Math.hypot(a.x - b.x, a.y - b.y))));
  assert(dmin > 600, n + ' starts spaced (' + Math.round(dmin) + ')');
}

const S = Sim.createGame({ map: 'riveted', seed: 1, players: [{ color: 'blue' }, { color: 'red' }] });
S.players.forEach(p => p.ai = false);
const cm = S.ents.find(e => e.owner === 0 && e.type === 'commander');
// off-spot land near commander
let off = null;
for (let r = 80; r < 400 && !off; r += 40) for (let a = 0; a < 16; a++) {
  const s = Sim.siteFor(S, 'extractor', cm.x + Math.cos(a) * r, cm.y + Math.sin(a) * r);
  if (!s) continue;
  const onSpot = S.spots.some(p => p.x === s.x && p.y === s.y);
  if (!onSpot && Sim.canPlace(S, 'extractor', s.x, s.y)) { off = s; break; }
}
assert(off, 'siteFor finds off-spot extractor site');
assert(Sim.canPlace(S, 'extractor', off.x, off.y), 'can place extractor anywhere on Riveted Heights');
const rich = S.spots.filter(s => Sim.canPlace(S, 'extractor', s.x, s.y))[0];
assert(rich, 'can still place on a rich deposit');

const exG = add(S, 'extractor', 0, off.x, off.y);
const exR = add(S, 'extractor', 0, rich.x, rich.y);
Sim.step(S, []);
const im = S.players[0].im;
// commander +1, ground 1.0, deposit 2.0 => 4.0 plus maybe reclaim smoothing 0
assert(Math.abs(im - 4) < 0.15, 'yield 1.0 off-spot + 2.0 on deposit + commander 1 (im=' + im.toFixed(2) + ')');

// other maps unchanged: extractors still spot-only
const H = Sim.createGame({ map: 'highlands', seed: 3, players: [{ color: 'blue' }, { color: 'red' }] });
H.players.forEach(p => p.ai = false);
const hc = H.ents.find(e => e.owner === 0 && e.type === 'commander');
const hSpot = H.spots.slice().sort((a, b) => Math.hypot(a.x - hc.x, a.y - hc.y) - Math.hypot(b.x - hc.x, b.y - hc.y))[0];
assert(Sim.canPlace(H, 'extractor', hSpot.x, hSpot.y), 'highlands deposit still valid');
assert(!Sim.canPlace(H, 'extractor', hSpot.x + 40, hSpot.y), 'highlands still rejects off-spot extractor');

// AI builds extractors even when every rich deposit is taken
const A = Sim.createGame({ map: 'riveted', seed: 2, players: [{ color: 'blue', ai: false }, { color: 'red', ai: true }] });
A.players[0].ai = false; A.players[1].ai = true;
for (const s of A.spots) if (Sim.canPlace(A, 'extractor', s.x, s.y)) add(A, 'extractor', 0, s.x, s.y);
for (let i = 0; i < 2400; i++) Sim.step(A, []);
const aiEx = A.ents.filter(e => e.owner === 1 && e.type === 'extractor');
assert(aiEx.length >= 1, 'AI built extractors on metal world with spots full (' + aiEx.length + ')');
assert(aiEx.some(e => !A.spots.some(s => s.x === e.x && s.y === e.y)), 'AI placed at least one off-spot extractor');

// ---- Tutorial map + step checker ----
const Tr = Sim.Maps.genMap('training', 2, 1);
assert(Tr.id === 'training' && Tr.W === 1600 && Tr.starts.length === 2, 'training map size/starts');
assert(Tr.spots.length >= 2 && Tr.feats.some(f => f.k === 'wreck'), 'training has deposits and a wreck');
const P = Sim.createGame({ map: 'training', seed: 1, practice: 1, players: [{ color: 'blue' }, { color: 'red', ai: true, passive: true }] });
assert(P.practice && P.players[1].passive, 'practice + passive flags');
const p0 = P.players[0], c0 = P.ents.find(e => e.owner === 0 && e.type === 'commander');
assert(!Tut.check(0, { S: P, me: 0, sel: [c0.id] }), 'move step waits for a move');
c0.order = { t: 'move', x: p0.sx + 80, y: p0.sy };
assert(Tut.check(0, { S: P, me: 0, sel: [c0.id] }), 'move step detects move order');
assert(!Tut.check(1, { S: P, me: 0, sel: [c0.id] }), 'mex step starts incomplete');
const sp = P.spots.filter(s => Sim.canPlace(P, 'extractor', s.x, s.y)).sort((a, b) => Math.hypot(a.x - c0.x, a.y - c0.y) - Math.hypot(b.x - c0.x, b.y - c0.y))[0];
add(P, 'extractor', 0, sp.x, sp.y);
assert(Tut.check(1, { S: P, me: 0, sel: [c0.id] }), 'mex step completes');
add(P, 'solar', 0, c0.x + 120, c0.y);
assert(Tut.check(2, { S: P, me: 0, sel: [c0.id] }), 'energy step completes');
const fac = add(P, 'vehfac', 0, c0.x - 160, c0.y);
assert(Tut.check(3, { S: P, me: 0, sel: [c0.id] }), 'factory step completes');
fac.queue = ['dart', 'dart'];
c0.order = { t: 'build', id: fac.id, g: 1 };
assert(Tut.check(4, { S: P, me: 0, sel: [c0.id] }), 'queue+assist step completes');
const dart = add(P, 'dart', 0, c0.x, c0.y + 80);
dart.kind = 'unit'; dart.order = { t: 'move', x: 100, y: 100, am: 1 };
assert(Tut.check(5, { S: P, me: 0, sel: [dart.id] }), 'fight step completes');
c0.order = { t: 'reclaim', fid: 1 };
assert(Tut.check(6, { S: P, me: 0, sel: [c0.id] }), 'reclaim step completes');
assert(!Tut.check(7, { S: P, me: 0, sel: [c0.id] }), 'tips card is manual');

// practice does not end the game when the drone commander dies
const drone = P.ents.find(e => e.owner === 1 && e.type === 'commander');
drone.hp = 0;
for (let i = 0; i < 5; i++) Sim.step(P, []);
assert(!P.over, 'practice match stays open after drone falls');

// map picker lists Ironworld and not the hidden training map
assert(Sim.Maps.MAPS.some(m => m.id === 'riveted') && Sim.Maps.MAPS.length >= 6, 'public maps including Riveted Heights');
assert(!Sim.Maps.MAPS.some(m => m.id === 'training'), 'training map is hidden from the picker');


// ---- self-destruct, reclaim-own, vacate footprint ----
{
const SD = Sim.createGame({ map: 'highlands', seed: 3, players: [{ color: 'blue' }, { color: 'red' }] });
SD.players.forEach(p => p.ai = false);
const sdUnit = add(SD, 'dart', 0, SD.players[0].sx + 80, SD.players[0].sy);
const wrecks0 = SD.feats.filter(f => f.k === 'wreck').length;
Sim.step(SD, [{ t: 'sd', p: 0, ids: [sdUnit.id] }]);
assert(sdUnit.sd === SD.tick + 150, 'self-d starts a 5s countdown (sd=' + sdUnit.sd + ' tick=' + SD.tick + ')');
Sim.step(SD, [{ t: 'sd', p: 0, ids: [sdUnit.id] }]);
assert(!sdUnit.sd && !sdUnit.dead && sdUnit.hp > 0, 'press again cancels self-d');
Sim.step(SD, [{ t: 'sd', p: 0, ids: [sdUnit.id] }]);
const until = sdUnit.sd;
while (SD.tick < until) Sim.step(SD, []);
assert(sdUnit.dead || !SD.ents.includes(sdUnit), 'self-d detonates on schedule');
assert(SD.feats.filter(f => f.k === 'wreck').length > wrecks0, 'self-d leaves a wreck');

// ---- reclaim own building (refund, no wreck) ----
const RB = Sim.createGame({ map: 'highlands', seed: 3, players: [{ color: 'blue' }, { color: 'red' }] });
RB.players.forEach(p => p.ai = false);
const c0 = RB.ents.find(e => e.owner === 0 && e.type === 'commander');
let solarSite = null;
for (let r = 120; r < 400 && !solarSite; r += 40) for (let a = 0; a < 16; a++) {
  const s = Sim.siteFor(RB, 'solar', c0.x + Math.cos(a) * r, c0.y + Math.sin(a) * r);
  if (s && Sim.canPlace(RB, 'solar', s.x, s.y)) { solarSite = s; break; }
}
assert(solarSite, 'found a solar site');
const sol = add(RB, 'solar', 0, solarSite.x, solarSite.y);
RB.players[0].m = 200; const metalBefore = RB.players[0].m, wrecksB = RB.feats.filter(f => f.k === 'wreck').length;
Sim.step(RB, [{ t: 'reclaim', p: 0, ids: [c0.id], target: sol.id }]);
for (let i = 0; i < 400; i++) Sim.step(RB, []);
assert(!RB.ents.includes(sol) || sol.dead, 'own building was deconstructed');
assert(RB.players[0].m > metalBefore + 50, 'metal refunded (before ' + metalBefore.toFixed(0) + ' after ' + RB.players[0].m.toFixed(0) + ')');
assert(RB.feats.filter(f => f.k === 'wreck').length === wrecksB, 'deconstruct leaves no wreck');

// ---- builder is vacated from the footprint ----
const VF = Sim.createGame({ map: 'highlands', seed: 3, players: [{ color: 'blue' }, { color: 'red' }] });
VF.players.forEach(p => p.ai = false);
const cmdr = VF.ents.find(e => e.owner === 0 && e.type === 'commander');
// find a vehfac site; move commander onto that exact point, then order the build
let fac = null;
for (let r = 40; r < 500 && !fac; r += 40) for (let a = 0; a < 16; a++) {
  const s = Sim.siteFor(VF, 'vehfac', cmdr.x + Math.cos(a) * r, cmdr.y + Math.sin(a) * r);
  if (s && Sim.canPlace(VF, 'vehfac', s.x, s.y)) { fac = s; break; }
}
assert(fac, 'found a factory site');
cmdr.x = cmdr.px = fac.x; cmdr.y = cmdr.py = fac.y;
Sim.step(VF, [{ t: 'build', p: 0, id: cmdr.id, b: 'vehfac', x: fac.x, y: fac.y }]);
const factory = VF.ents.find(e => e.type === 'vehfac' && e.owner === 0);
assert(factory, 'factory was placed');
const onFoot = (() => {
  const tiles = [];
  const ts = VF.map.ts, fp = 4, tx0 = Math.round(factory.x / ts - fp / 2), ty0 = Math.round(factory.y / ts - fp / 2);
  for (let j = 0; j < fp; j++) for (let i = 0; i < fp; i++) tiles.push((ty0 + j) * VF.map.tw + (tx0 + i));
  const ti = Math.floor(cmdr.x / ts) + Math.floor(cmdr.y / ts) * VF.map.tw;
  return tiles.includes(ti);
})();
assert(!onFoot, 'commander was stepped off the factory footprint');
const ti = Math.floor(cmdr.x / VF.map.ts) + Math.floor(cmdr.y / VF.map.ts) * VF.map.tw;
assert(!VF.blk[ti], 'commander is not standing on a blocked tile');

}
console.log('v5-test all passed');

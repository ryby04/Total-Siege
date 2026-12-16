'use strict';
/* v9.0 unit movement: 50+ unit groups go where ordered and never get stuck (water, cliffs, buildings, other units). */
const Sim = require('../sim.js');
const D = Sim.DEFS;
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } };
const VERBOSE = process.argv.includes('-v');
const MAPS = process.argv.find(a => a.startsWith('--maps=')) ? process.argv.find(a => a.startsWith('--maps=')).slice(7).split(',') : ['highlands', 'spineshoals', 'switchback', 'crownmesa', 'riveted', 'silverrun'];
const MIX = { ground: ['grunt', 'bulwark', 'lancer', 'titan', 'dart', 'sentinel', 'flak', 'howler'], air: ['hawk', 'thunder', 'raptor'], hover: ['skimmer', 'riptide'], ship: ['corsair', 'eel'] };

function passableAt(S, cls, x, y) {
  const i = Sim.tileAt(S, x, y); if (i < 0) return false; if (cls === 'air') return true;
  const t = S.map.type[i], b = S.blk ? S.blk[i] : 0;
  if (cls === 'ground') return t === 0 && !(b & 1);
  if (cls === 'hover' || cls === 'amph') return (t === 0 || t === 1) && !(b & 1);
  return t === 1 && !(b & 2);
}
function spawnGroup(S, p, types, n, cx, cy) {
  const out = []; let k = 0;
  for (let ring = 0; out.length < n && ring < 40; ring++) {
    for (let a = 0; a < Math.max(1, ring * 6) && out.length < n; a++) {
      const ang = a / Math.max(1, ring * 6) * Math.PI * 2, r = ring * 30;
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
      const typ = types[k % types.length];
      if (x < 30 || y < 30 || x > S.W - 30 || y > S.H - 30) continue;
      if (!passableAt(S, D[typ].move, x, y)) continue;
      k++;
      out.push(Sim.addEnt(S, p, typ, x, y));
    }
  }
  return out;
}
function reach(S, cls, from, to) {
  if (cls === 'air') return true;
  const path = Sim.findPath(S, cls, from.x, from.y, to.x, to.y, cls === 'ground' ? 'veh' : cls);
  if (!path || !path.length) return false;
  const l = path[path.length - 1]; return Math.hypot(l.x - to.x, l.y - to.y) < 60;
}
function findOpen(S, cls, x0, y0, from) {
  for (let r = 0; r < 2000; r += 40) for (let a = 0; a < 16; a++) {
    const x = x0 + Math.cos(a / 16 * Math.PI * 2) * r, y = y0 + Math.sin(a / 16 * Math.PI * 2) * r;
    if (x < 60 || y < 60 || x > S.W - 60 || y > S.H - 60) continue;
    let ok = 0; for (let dy = -80; dy <= 80; dy += 40) for (let dx = -80; dx <= 80; dx += 40) if (passableAt(S, cls, x + dx, y + dy)) ok++;
    if (ok >= 22 && (!from || reach(S, cls, from, { x, y }))) return { x, y };
  }
  return null;
}
let total = 0, arrived = 0, worst = 0;
for (const map of MAPS) {
  const S = Sim.createGame({ map, seed: 11, players: [{ color: 'blue', ai: false, name: 'A' }, { color: 'red', ai: false, name: 'B', passive: true }] });
  S.players.forEach(pl => { pl.ai = false; });
  // clear enemy so no combat interferes
  for (const e of S.ents) if (e.owner === 1) e.dead = true;
  S.ents = S.ents.filter(e => !e.dead);
  const me = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  // a few buildings near the start as obstacles
  for (const [dx, dy, t] of [[160, 0, 'mstore'], [-160, 60, 'estore'], [60, 170, 'llt'], [0, -180, 'mstore']]) { const b = Sim.addEnt(S, 0, t, me.x + dx, me.y + dy); }
  const kinds = ['ground', 'air'];
  if (findOpen(S, 'ship', S.W / 2, S.H / 2)) kinds.push('ship');
  for (const kind of kinds) {
    const cls = kind === 'ship' ? 'ship' : kind === 'air' ? 'air' : 'ground';
    const st = findOpen(S, cls, me.x, me.y); if (!st) continue;
    const n = kind === 'ground' ? 60 : kind === 'air' ? 30 : 16;
    const us = spawnGroup(S, 0, MIX[kind], n, st.x, st.y);
    // three destinations: far corner, map centre, back home
    const dests = [findOpen(S, cls, S.W - me.x, S.H - me.y, st), findOpen(S, cls, S.W / 2, S.H / 2, st), st].filter(Boolean);
    for (const dst of dests) {
      Sim.step(S, [{ t: 'move', p: 0, ids: us.filter(u => !u.dead).map(u => u.id), x: dst.x, y: dst.y }]);
      const T = 30 * 150; let tk = 0;
      for (; tk < T; tk++) { Sim.step(S, []); if (tk % 30 === 0 && us.every(u => u.dead || !u.order)) break; }
      const alive = us.filter(u => !u.dead);
      const still = alive.filter(u => u.order);
      const spread = Math.sqrt(alive.length) * 60 + 260;
      const far = alive.filter(u => Math.hypot(u.x - dst.x, u.y - dst.y) > spread);
      const miss = alive.filter(u => u.order || Math.hypot(u.x - dst.x, u.y - dst.y) > spread).length;
      total += alive.length; arrived += alive.length - miss;
      worst = Math.max(worst, miss / Math.max(1, alive.length));
      if (VERBOSE || far.length + still.length) console.log(map, kind, 'n=' + alive.length, 'ticks=' + tk, 'stillOrdered=' + still.length, 'far=' + far.length, far.slice(0, 4).map(u => u.type + '@' + Math.round(u.x) + ',' + Math.round(u.y) + ' d=' + Math.round(Math.hypot(u.x - dst.x, u.y - dst.y))).join(' '));
    }
  }
}
// crossing traffic: two groups swap places head-on, then a third group drives straight through a parked blob
{
  const S = Sim.createGame({ map: 'highlands', seed: 5, players: [{ color: 'blue', ai: false, name: 'A' }, { color: 'red', ai: false, name: 'B' }] });
  S.players.forEach(pl => { pl.ai = false; });
  S.ents = S.ents.filter(e => e.owner === 0);
  const me = S.ents.find(e => e.type === 'commander');
  const a0 = findOpen(S, 'ground', me.x, me.y), b0 = findOpen(S, 'ground', me.x + 700, me.y, a0);
  const A = spawnGroup(S, 0, MIX.ground, 30, a0.x, a0.y), B = spawnGroup(S, 0, MIX.ground, 30, b0.x, b0.y);
  Sim.step(S, [{ t: 'move', p: 0, ids: A.map(u => u.id), x: b0.x, y: b0.y }, { t: 'move', p: 0, ids: B.map(u => u.id), x: a0.x, y: a0.y }]);
  let tk = 0; for (; tk < 30 * 120; tk++) { Sim.step(S, []); if (tk % 30 === 0 && A.concat(B).every(u => !u.order)) break; }
  const missA = A.filter(u => u.order || Math.hypot(u.x - b0.x, u.y - b0.y) > 600).length, missB = B.filter(u => u.order || Math.hypot(u.x - a0.x, u.y - a0.y) > 600).length;
  console.log('head-on swap ticks=' + tk, 'missA=' + missA, 'missB=' + missB, B.filter(u => u.order || Math.hypot(u.x - a0.x, u.y - a0.y) > 600).map(u => u.type + '@' + Math.round(u.x) + ',' + Math.round(u.y) + ' d=' + Math.round(Math.hypot(u.x - a0.x, u.y - a0.y)) + ' ord=' + JSON.stringify(u.order)).join(' '));
  total += 60; arrived += 60 - missA - missB; worst = Math.max(worst, (missA + missB) / 60);
  // group A is now parked around b0; send group B from a0 through b0 to the far side
  const c0 = findOpen(S, 'ground', b0.x + 700, b0.y, a0) || findOpen(S, 'ground', b0.x, b0.y + 700, a0);
  Sim.step(S, [{ t: 'move', p: 0, ids: B.map(u => u.id), x: c0.x, y: c0.y }]);
  tk = 0; for (; tk < 30 * 150; tk++) { Sim.step(S, []); if (tk % 30 === 0 && B.every(u => !u.order)) break; }
  const missC = B.filter(u => u.order || Math.hypot(u.x - c0.x, u.y - c0.y) > 600).length;
  console.log('through parked blob ticks=' + tk, 'miss=' + missC);
  total += 30; arrived += 30 - missC; worst = Math.max(worst, missC / 30);
}
const pct = arrived / Math.max(1, total);
console.log('arrived', arrived + '/' + total, (pct * 100).toFixed(1) + '%', 'worst group miss', (worst * 100).toFixed(1) + '%');
if (!process.argv.includes('--report')) {
  assert(pct >= 0.97, 'at least 97% of units reach their destination area, got ' + (pct * 100).toFixed(1) + '%');
  assert(worst <= 0.08, 'no group leaves more than 8% behind, got ' + (worst * 100).toFixed(1) + '%');
  console.log('v9.0 movement tests passed');
}

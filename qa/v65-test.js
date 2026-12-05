'use strict';
/* v6.5: assist/guard, deselect data (orders persist), bold team colors, old saves. */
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

const rich = S => { S.players.forEach(p => { p.ai = false; p.m = 20000; p.e = 20000; p.capM = 20000; p.capE = 20000; }); return S; };
const game = (seed) => rich(Sim.createGame({ map: 'highlands', seed: seed || 7, players: [{ color: 'blue', name: 'A' }, { color: 'red', name: 'B' }] }));

function sat(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}
function dist(a, b) {
  const n = h => { const v = parseInt(h.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
  const A = n(a), B = n(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

{
  const by = Object.fromEntries(Sim.COLORS.map(c => [c.id, c]));
  assert(Sim.COLORS.length === 6 && ['red', 'yellow', 'purple', 'blue', 'green', 'brown'].every(id => by[id]), 'six named team colors');
  const old = { red: '#c8392f', yellow: '#d9b12b', purple: '#8a52c4', blue: '#3a72d8', green: '#3f9e4a', brown: '#8a5a32' };
  for (const id of Object.keys(old)) {
    assert(sat(by[id].c) >= sat(old[id]) - 0.02, id + ' at least as saturated (' + sat(by[id].c).toFixed(2) + ' vs ' + sat(old[id]).toFixed(2) + ')');
    const n = parseInt(by[id].c.slice(1), 16), o = parseInt(old[id].slice(1), 16);
    const maxN = Math.max(n >> 16, (n >> 8) & 255, n & 255), maxO = Math.max(o >> 16, (o >> 8) & 255, o & 255);
    // v7.1.2: brown was darkened so it reads as brown, not orange, on iPhone. The other five stay at least as bright as v6.5.
    if (id === 'brown') continue;
    assert(maxN >= maxO, id + ' is at least as bright');
  }
  const red = by.red.c;
  assert(parseInt(red.slice(1, 3), 16) >= 0xe0 && parseInt(red.slice(3, 5), 16) <= 0x50, 'red is a bold scarlet, not a brick');
  for (let i = 0; i < Sim.COLORS.length; i++) for (let j = i + 1; j < Sim.COLORS.length; j++) {
    const d = dist(Sim.COLORS[i].c, Sim.COLORS[j].c);
    assert(d >= 80, Sim.COLORS[i].id + ' vs ' + Sim.COLORS[j].id + ' distinct (d=' + d.toFixed(0) + ')');
  }
  const grass = '#606842';
  assert(dist(by.green.c, grass) >= 70, 'green team is distinct from olive terrain');
  assert(dist(by.red.c, '#a86240') >= 80, 'red team is distinct from canyon dirt');
}

{
  const S = Sim.createGame({ map: 'highlands', seed: 3, players: [{ color: 'red' }, { color: 'blue' }] });
  assert(S.players[0].color === Sim.COLORS.find(c => c.id === 'red').c && S.players[0].colorId === 'red', 'createGame uses new red');
  const raw = JSON.parse(Sim.serialize(S));
  raw.players[0].color = '#c8392f';
  const L = Sim.deserialize(JSON.stringify(raw));
  assert(L.players[0].color === Sim.COLORS.find(c => c.id === 'red').c, 'old save remaps red to the new palette');
  assert(L.players[0].colorId === 'red', 'colorId preserved on load');
}

{
  const S = game(11);
  const cmdr = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const solar = add(S, 'botlab', 0, cmdr.x + 100, cmdr.y);
  solar.done = false; solar.prog = 0; solar.hp = 1;
  cmdr.order = { t: 'build', id: solar.id };
  const snap = Sim.serialize(S);
  const A = Sim.deserialize(snap);
  const B = Sim.deserialize(snap);
  const mason = add(B, 'mason', 0, solar.x + 30, solar.y);
  const cmB = B.ents.find(e => e.owner === 0 && e.type === 'commander');
  Sim.step(B, [{ t: 'assist', p: 0, ids: [mason.id], target: cmB.id }]);
  assert(mason.order && mason.order.t === 'assist' && mason.order.id === cmB.id, 'assist order is stored on the helper');
  for (let i = 0; i < 240; i++) { Sim.step(A, []); Sim.step(B, []); }
  const solA = A.byId.get(solar.id), solB = B.byId.get(solar.id);
  assert(solB.prog > solA.prog + 0.05, 'assist speeds construction (' + solA.prog.toFixed(3) + ' vs ' + solB.prog.toFixed(3) + ')');
}

{
  const S = game(13);
  const cmdr = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const a = add(S, 'solar', 0, cmdr.x + 70, cmdr.y);
  a.done = false; a.prog = 0.92; a.hp = a.maxhp * 0.92;
  const b = add(S, 'solar', 0, cmdr.x + 70, cmdr.y + 80);
  b.done = false; b.prog = 0; b.hp = 1;
  const mason = add(S, 'mason', 0, a.x + 24, a.y);
  cmdr.order = { t: 'build', id: a.id };
  Sim.step(S, [{ t: 'assist', p: 0, ids: [mason.id], target: cmdr.id }]);
  for (let i = 0; i < 400 && !a.done; i++) Sim.step(S, []);
  assert(a.done, 'first job finished so the commander can move on');
  Sim.step(S, [{ t: 'build', p: 0, id: cmdr.id, b: 'solar', x: b.x, y: b.y }]);
  // if canPlace fails because b occupies the site, just set the order on the existing frame
  if (!cmdr.order || cmdr.order.id !== b.id) cmdr.order = { t: 'build', id: b.id };
  const prog0 = b.prog;
  for (let i = 0; i < 180; i++) Sim.step(S, []);
  assert(b.prog > prog0 + 0.02, 'helper follows the builder onto the next job (prog ' + b.prog.toFixed(3) + ')');
  assert(mason.order && mason.order.t === 'assist' && mason.order.id === cmdr.id, 'assist order sticks after the first job');
}

{
  const S = game(17);
  const cmdr = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const fac = add(S, 'vehfac', 0, cmdr.x + 140, cmdr.y);
  fac.queue = ['dart']; fac.qp = 0;
  const lonely = game(17);
  const lCmdr = lonely.ents.find(e => e.owner === 0 && e.type === 'commander');
  const lFac = add(lonely, 'vehfac', 0, lCmdr.x + 140, lCmdr.y);
  lFac.queue = ['dart']; lFac.qp = 0;
  const mason = add(S, 'mason', 0, fac.x + 20, fac.y);
  Sim.step(S, [{ t: 'assist', p: 0, ids: [mason.id], target: fac.id }]);
  for (let i = 0; i < 200; i++) { Sim.step(S, []); Sim.step(lonely, []); }
  assert(fac.qp > lFac.qp + 0.05 || (fac.queue.length < lFac.queue.length), 'assist speeds factory production (qp ' + fac.qp.toFixed(3) + ' vs ' + lFac.qp.toFixed(3) + ')');
}

{
  const S = game(19);
  const cmdr = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const dart = add(S, 'dart', 0, cmdr.x - 40, cmdr.y);
  cmdr.order = { t: 'move', x: cmdr.x + 400, y: cmdr.y };
  Sim.step(S, [{ t: 'assist', p: 0, ids: [dart.id], target: cmdr.id }]);
  assert(dart.order && dart.order.t === 'assist', 'combat assist order stored');
  const x0 = dart.x;
  for (let i = 0; i < 90; i++) Sim.step(S, []);
  assert(dart.x > x0 + 20, 'combat unit follows the assisted friendly (moved ' + (dart.x - x0).toFixed(1) + ')');
}

{
  const run = () => {
    const S = game(23);
    const cmdr = S.ents.find(e => e.owner === 0 && e.type === 'commander');
    const mason = add(S, 'mason', 0, cmdr.x + 40, cmdr.y);
    const solar = add(S, 'solar', 0, cmdr.x + 90, cmdr.y);
    solar.done = false; solar.prog = 0; solar.hp = 1;
    cmdr.order = { t: 'build', id: solar.id };
    Sim.step(S, [{ t: 'assist', p: 0, ids: [mason.id], target: cmdr.id }]);
    for (let i = 0; i < 200; i++) Sim.step(S, []);
    return Sim.hash(S);
  };
  assert(run() === run(), 'assist is deterministic');
}

{
  // old { t:'build', id, g:1 } factory-guard still works after load
  const S = game(29);
  const cmdr = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const fac = add(S, 'vehfac', 0, cmdr.x + 120, cmdr.y);
  fac.queue = ['dart']; fac.qp = 0;
  cmdr.order = { t: 'build', id: fac.id, g: 1 };
  const L = Sim.deserialize(Sim.serialize(S));
  const lFac = L.ents.find(e => e.type === 'vehfac');
  const lCmdr = L.ents.find(e => e.type === 'commander' && e.owner === 0);
  assert(lCmdr.order && lCmdr.order.t === 'build' && lCmdr.order.g === 1, 'old factory-guard build order survives load');
  const qp0 = lFac.qp, darts0 = L.ents.filter(e => e.type === 'dart' && e.owner === 0).length;
  for (let i = 0; i < 200; i++) Sim.step(L, []);
  const darts = L.ents.filter(e => e.type === 'dart' && e.owner === 0).length;
  assert(lFac.qp > qp0 || darts > darts0, 'loaded guard-build still contributes to the factory (qp ' + lFac.qp + ' darts ' + darts + ')');
}

const helpRows = Tut.HELP.flatMap(s => Array.isArray(s[1]) ? s[1] : []);
assert(helpRows.some(r => /assist/i.test(r[0] + ' ' + r[1])), 'How to Play mentions Assist');
assert(helpRows.some(r => /deselect/i.test(r[0]) || /CLEAR/.test(r[1])), 'How to Play mentions Deselect');


{
  const S = game(31);
  const cmdr = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const fac = add(S, 'vehfac', 0, cmdr.x + 140, cmdr.y);
  fac.queue = ['dart', 'mason', 'dart']; fac.qp = 0.4;
  S.players[0].m = 4000; S.players[0].e = 4000;
  const cost = D.dart.cost, m0 = S.players[0].m, e0 = S.players[0].e;
  Sim.apply(S, { t: 'dequeue', p: 0, id: fac.id, u: 'dart' });
  assert(fac.queue.join() === 'dart,mason' && fac.qp === 0.4, 'dequeue of a later copy does not touch the unit in progress');
  assert(S.players[0].m === m0 && S.players[0].e === e0, 'no refund for a unit that has not started');
  Sim.apply(S, { t: 'dequeue', p: 0, id: fac.id, u: 'dart' });
  assert(fac.queue.join() === 'mason' && fac.qp === 0, 'dequeue of the head unit clears its progress');
  assert(Math.abs(S.players[0].m - (m0 + cost[0] * 0.4)) < 1e-6, 'metal spent on the cancelled unit is refunded');
  assert(Math.abs(S.players[0].e - (e0 + cost[1] * 0.4)) < 1e-6, 'energy spent on the cancelled unit is refunded');
  fac.queue = ['dart', 'mason', 'dart']; fac.qp = 0.25;
  const m1 = S.players[0].m, e1 = S.players[0].e;
  Sim.apply(S, { t: 'dequeue', p: 0, id: fac.id, u: 'dart', all: 1 });
  assert(fac.queue.join() === 'mason' && fac.qp === 0, 'clear-type leaves other units and resets the head');
  assert(Math.abs(S.players[0].m - (m1 + cost[0] * 0.25)) < 1e-6, 'clear-type refunds the unit in progress');
  assert(Math.abs(S.players[0].e - (e1 + cost[1] * 0.25)) < 1e-6, 'clear-type refunds energy too');
}

{
  const run = () => {
    const S = game(37);
    const cmdr = S.ents.find(e => e.owner === 0 && e.type === 'commander');
    const fac = add(S, 'vehfac', 0, cmdr.x + 140, cmdr.y);
    fac.queue = ['dart', 'dart', 'mason']; fac.qp = 0.3;
    Sim.step(S, [{ t: 'dequeue', p: 0, id: fac.id, u: 'dart', all: 1 }]);
    for (let i = 0; i < 30; i++) Sim.step(S, []);
    return Sim.hash(S);
  };
  assert(run() === run(), 'dequeue is deterministic');
}

const helpRows2 = Tut.HELP.flatMap(s => Array.isArray(s[1]) ? s[1] : []);
assert(helpRows2.some(r => /cancel a building/i.test(r[0])), 'How to Play mentions cancelling a building');
assert(helpRows2.some(r => /queue/i.test(r[0]) && /−|count|hold/i.test(r[1])), 'How to Play mentions removing from the factory queue');

console.log('v6.5 assist + color tests passed');

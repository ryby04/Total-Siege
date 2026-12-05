'use strict';
/* v6.6: Commander capture — transfer, range pause, no commander-capture, save/load, lockstep. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js');
const Tut = require('../tutorial.js');
const Codex = require('../codex.js');
const D = Sim.DEFS;

const add = (S, t, o, x, y) => {
  const d = D[t];
  const e = { id: S.nextId++, type: t, owner: o, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0,
    cds: d.weapons.map(() => 0), order: null, path: null, needPath: false, stuck: 0, done: true, prog: 1, nano: 0, dead: false };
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
const cmdrOf = (S, p) => S.ents.find(e => e.type === 'commander' && e.owner === p);
const ticksFor = typ => Math.ceil(Sim.captureWork(typ) / (Sim.CAP_W / Sim.TPS));

assert(typeof Sim.canCapture === 'function' && Sim.CAP_W === 300, 'capture constants are exported');
const dartTicks = ticksFor('dart'), titanTicks = ticksFor('titan'), facTicks = ticksFor('vehfac');
assert(dartTicks >= 90 && dartTicks <= 240, 'a cheap Dart takes a few seconds to capture (' + dartTicks + ' ticks, ' + (dartTicks / Sim.TPS).toFixed(1) + 's)');
assert(titanTicks > dartTicks * 3, 'a Titan takes much longer than a Dart (' + titanTicks + ' vs ' + dartTicks + ')');
assert(facTicks > dartTicks, 'a Vehicle Plant takes longer than a Dart (' + facTicks + ')');
console.log('ok timings: Dart ' + (dartTicks / Sim.TPS).toFixed(1) + 's, Titan ' + (titanTicks / Sim.TPS).toFixed(1) + 's, Vehicle Plant ' + (facTicks / Sim.TPS).toFixed(1) + 's, work rate 300 (same as Commander build power), energy 8/s + 20% of target energy cost');

{
  const S = game();
  const c = cmdrOf(S, 0);
  const u = add(S, 'dart', 1, c.x + 40, c.y);
  u.fire = Sim.FIRE_HOLD;
  const hp = u.hp = Math.round(u.maxhp * 0.7);
  Sim.apply(S, { t: 'capture', p: 0, ids: [c.id], target: u.id });
  assert(c.order && c.order.t === 'capture' && c.order.id === u.id, 'commander accepts a capture order');
  let n = 0;
  while (n++ < dartTicks + 80 && u.owner !== 0) Sim.step(S, []);
  assert(u.owner === 0, 'capture completes and transfers ownership after ' + n + ' ticks');
  assert(u.hp === hp, 'captured unit keeps its current HP');
  assert(!u.cap, 'capture state is cleared on success');
  assert(!c.order || c.order.t !== 'capture', 'commander leaves the capture order when it finishes');
}

{
  const S = game();
  const c = cmdrOf(S, 0);
  const fac = add(S, 'vehfac', 1, c.x + 80, c.y);
  fac.queue = ['dart', 'dart', 'mason']; fac.qp = 0.4;
  const hp = fac.hp = Math.round(fac.maxhp * 0.8);
  Sim.apply(S, { t: 'capture', p: 0, ids: [c.id], target: fac.id });
  let n = 0;
  while (n++ < facTicks + 80 && fac.owner !== 0) Sim.step(S, []);
  assert(fac.owner === 0, 'captured factory changes owner (' + n + ' ticks)');
  assert(fac.hp === hp, 'factory keeps current HP');
  assert(fac.queue.length === 0 && fac.qp === 0, 'in-progress factory queue is cleared');
}

{
  const S = game();
  const c = cmdrOf(S, 0);
  const u = add(S, 'grunt', 1, c.x + 30, c.y);
  Sim.apply(S, { t: 'capture', p: 0, ids: [c.id], target: u.id });
  for (let i = 0; i < 80; i++) Sim.step(S, []);
  const mid = u.cap && u.cap.v;
  assert(mid > 0.08 && mid < 0.95, 'capture is part-way after a short channel (v=' + mid + ')');
  const saved = u.cap.v;
  // target walks / is placed out of range; commander still on the order — progress pauses
  u.x = c.x + 800; u.y = c.y + 800; u.px = u.x; u.py = u.y;
  for (let i = 0; i < 30; i++) Sim.step(S, []);
  const paused = (u.cap && u.cap.v) || 0;
  assert(Math.abs(paused - saved) < 0.02, 'progress pauses while the target is out of range (was ' + saved.toFixed(3) + ', now ' + paused.toFixed(3) + ')');
  assert(u.owner === 1, 'ownership does not transfer while out of range');
  // order the commander away: progress decays
  Sim.apply(S, { t: 'move', p: 0, ids: [c.id], x: c.x - 40, y: c.y });
  for (let i = 0; i < 90; i++) Sim.step(S, []);
  const after = u.cap ? u.cap.v : 0;
  assert(after < paused - 0.04 || !u.cap, 'progress decays after the commander is ordered away (now ' + after + ')');
}

{
  const S = game();
  const c = cmdrOf(S, 0), foe = cmdrOf(S, 1);
  const before = foe.owner;
  Sim.apply(S, { t: 'capture', p: 0, ids: [c.id], target: foe.id });
  assert(!c.order || c.order.t !== 'capture', 'apply rejects capturing a commander');
  for (let i = 0; i < 40; i++) Sim.step(S, []);
  assert(foe.owner === before && !foe.cap, 'a commander cannot be captured');
  assert(!Sim.canCapture(foe), 'canCapture denies commanders');
}

{
  const S = game();
  const c = cmdrOf(S, 0);
  const u = add(S, 'bulwark', 1, c.x + 40, c.y);
  Sim.apply(S, { t: 'capture', p: 0, ids: [c.id], target: u.id });
  for (let i = 0; i < 100; i++) Sim.step(S, []);
  assert(u.cap && u.cap.v > 0 && u.cap.v < 1, 'mid-capture has progress to save (v=' + (u.cap && u.cap.v) + ')');
  const snap = Sim.serialize(S);
  const S2 = Sim.deserialize(snap);
  const u2 = S2.byId.get(u.id), c2 = S2.byId.get(c.id);
  assert(u2.cap && Math.abs(u2.cap.v - u.cap.v) < 1e-9 && u2.cap.p === 0, 'capture progress survives save/load');
  assert(c2.order && c2.order.t === 'capture' && c2.order.id === u.id, 'capture order survives save/load');
  let n = 0;
  while (n++ < ticksFor('bulwark') + 80 && u2.owner !== 0) Sim.step(S2, []);
  assert(u2.owner === 0, 'capture finishes after load');
}

{
  const run = () => {
    const S = game(21);
    const c = cmdrOf(S, 0);
    const u = add(S, 'dart', 1, c.x + 40, c.y);
    const cmds = [{ t: 'capture', p: 0, ids: [c.id], target: u.id }];
    for (let i = 0; i < dartTicks + 40; i++) Sim.step(S, i === 0 ? cmds : []);
    return { h: Sim.hash(S), owner: u.owner, x: +c.x.toFixed(3), y: +c.y.toFixed(3), e: +S.players[0].e.toFixed(3) };
  };
  const a = run(), b = run();
  assert(a.h === b.h && a.owner === b.owner && a.x === b.x && a.e === b.e, 'capture is deterministic / lockstep-safe (hash ' + a.h + ')');
}

{
  // assisting builders do not speed capture
  const play = (help) => {
    const S = game(9);
    const c = cmdrOf(S, 0);
    const u = add(S, 'dart', 1, c.x + 40, c.y);
    if (help) add(S, 'mason', 0, c.x + 20, c.y + 20);
    Sim.apply(S, { t: 'capture', p: 0, ids: [c.id], target: u.id });
    if (help) {
      const m = S.ents.find(e => e.type === 'mason');
      Sim.apply(S, { t: 'assist', p: 0, ids: [m.id], target: c.id });
    }
    let n = 0;
    while (n++ < dartTicks + 80 && u.owner !== 0) Sim.step(S, []);
    return n;
  };
  const alone = play(false), aided = play(true);
  assert(alone === aided, 'an assisting builder does not speed capture (' + alone + ' vs ' + aided + ')');
}

{
  const rows = [];
  for (const sec of Tut.HELP) for (const r of sec[1]) rows.push(r);
  assert(rows.some(r => /capture an enemy/i.test(r[0]) && /CAPTURE/.test(r[1]) && /cannot be captured/i.test(r[1])), 'How to Play covers commander capture');
  const entry = Codex.entry('commander');
  assert(/capture/i.test(entry.desc) && (entry.abilities || []).some(a => a.id === 'capture'), 'Field Guide commander entry covers capture');
}

console.log('v6.6 sim tests passed');

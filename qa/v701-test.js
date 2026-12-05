'use strict';
/* v7.0.1: AI uses the T2 tier, skirmish balance smoke, lockstep with speed/stance. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js');
const Tut = require('../tutorial.js');
const D = Sim.DEFS;

const add = (S, t, o, x, y) => {
  const d = D[t];
  const e = { id: S.nextId++, type: t, owner: o, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0,
    cds: (d.weapons || []).map(() => 0), order: null, path: null, needPath: false, stuck: 0, done: true, prog: 1, nano: 0, dead: false,
    fire: 2, stance: 1, xp: 0, rank: 0 };
  if (d.kind === 'building') { e.queue = []; e.qp = 0; e.rep = 0; }
  S.ents.push(e); S.byId.set(e.id, e);
  return e;
};
const rich = (S, extra) => {
  S.players.forEach(p => {
    p.m = 8000; p.e = 8000; p.capM = 20000; p.capE = 20000; p.im = 20; p.ie = 400;
    if (extra) Object.assign(p, extra);
  });
  return S;
};

// How to Play mentions the STANCE popover
{
  const rows = [];
  for (const [, r] of Tut.HELP) for (const x of r) rows.push(x);
  const has = re => rows.some(r => r.some(s => re.test(s)));
  assert(has(/STANCE/) && has(/Hold Fire/) && has(/Maneuver/) && has(/Wedge/), 'How to Play describes the STANCE popover');
}

// Advanced builder can still place T2 factories
{
  assert(Sim.canBuild({ type: 'foreman' }, 'vehfac2') && !Sim.canBuild({ type: 'commander' }, 'vehfac2'), 'only advanced builders place T2 factories');
}

// Hard AI with an advanced builder and mid-game economy starts a T2 factory
{
  const S = rich(Sim.createGame({ map: 'highlands', seed: 11, players: [{ color: 'blue', name: 'A' }, { color: 'red', name: 'B', ai: true, diff: 'hard' }] }));
  const c = S.ents.find(e => e.type === 'commander' && e.owner === 1);
  const occ = (e) => {
    const d = D[e.type]; if (d.kind !== 'building') return;
    const ts = S.map.ts, fp = d.fp, tx0 = Math.round(e.x / ts - fp / 2), ty0 = Math.round(e.y / ts - fp / 2);
    for (let j = 0; j < fp; j++) for (let i = 0; i < fp; i++) {
      const tx = tx0 + i, ty = ty0 + j; if (tx < 0 || ty < 0 || tx >= S.map.tw || ty >= S.map.th) continue;
      S.occ[ty * S.map.tw + tx] = e.id;
    }
  };
  const place = (typ, x, y) => { const e = add(S, typ, 1, x, y); e.done = true; e.prog = 1; occ(e); return e; };
  const mex = S.spots.filter(s => Sim.canPlace(S, 'extractor', s.x, s.y)).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
  mex.slice(0, 3).forEach(s => place('extractor', s.x, s.y));
  const ring = ['mstore', 'estore', 'solar', 'solar', 'vehfac'];
  ring.forEach((typ, i) => {
    for (let r = 80; r <= 520; r += 30) {
      const a = i * 1.1, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
      if (Sim.canPlace(S, typ, x, y)) { place(typ, x, y); return; }
    }
  });
  add(S, 'mason', 1, c.x + 60, c.y);
  S.players[1].m = 4000; S.players[1].e = 7000;
  S.tick = 12005;
  let built = null;
  for (let i = 0; i < 240; i++) {
    Sim.step(S, []);
    built = S.ents.find(e => e.owner === 1 && /2$/.test(e.type) && D[e.type].makes);
    if (built) break;
  }
  assert(built, 'Hard AI places an advanced factory when it has an advanced builder (got ' + (built && built.type) + ')');
  console.log('ok Hard AI T2 factory type', built.type);
}

// A finished T2 factory is queued by the AI
{
  const S = rich(Sim.createGame({ map: 'highlands', seed: 13, players: [{ color: 'blue' }, { color: 'red', ai: true, diff: 'medium' }] }));
  const c = S.ents.find(e => e.type === 'commander' && e.owner === 1);
  const f = add(S, 'vehfac2', 1, c.x + 100, c.y);
  f.done = true; f.prog = 1;
  for (let i = 0; i < 80; i++) Sim.step(S, []);
  const q = f.queue || [];
  const t2u = ['vanguard', 'longhorn', 'ward', 'ford', 'foreman'];
  assert(q.length > 0 && q.every(u => t2u.includes(u)), 'Medium AI queues the Advanced Vehicle Works roster (' + q.join(',') + ')');
}

// Short skirmish smokes at each difficulty: no throw, stays deterministic, T2 may appear on longer games
function play(diff, seed, ticks) {
  const S = Sim.createGame({ map: 'highlands', seed, players: [
    { color: 'blue', name: 'A', ai: true, diff },
    { color: 'red', name: 'B', ai: true, diff }
  ] });
  const B = Sim.deserialize(Sim.serialize(S));
  const t0 = Date.now();
  for (let i = 0; i < ticks; i++) { Sim.step(S, []); Sim.step(B, []); }
  const ms = Date.now() - t0;
  assert(Sim.hash(S) === Sim.hash(B), diff + ' skirmish stays lockstep after ' + ticks + ' ticks');
  const types = {};
  for (const e of S.ents) if (!e.dead) types[e.type] = (types[e.type] || 0) + 1;
  const t2 = Object.keys(types).filter(k => /2$/.test(k) || ['vanguard', 'sentinel', 'raptor', 'foreman', 'smith', 'osprey', 'longhorn', 'ward', 'ford', 'stormer', 'hailstorm', 'breaker', 'ironwake', 'nightfin'].includes(k));
  return { over: !!S.over, win: S.winner, tick: S.tick, ents: S.ents.filter(e => !e.dead).length, t2, types, ms, hash: Sim.hash(S) };
}

const easy = play('easy', 21, 12000);
const med = play('medium', 22, 14000);
const hard = play('hard', 23, 14000);
console.log('ok Easy 12k', JSON.stringify({ over: easy.over, win: easy.win, ents: easy.ents, t2: easy.t2, ms: easy.ms }));
console.log('ok Medium 14k', JSON.stringify({ over: med.over, win: med.win, ents: med.ents, t2: med.t2, ms: med.ms }));
console.log('ok Hard 14k', JSON.stringify({ over: hard.over, win: hard.win, ents: hard.ents, t2: hard.t2, ms: hard.ms }));
assert(easy.ents >= 2 && med.ents >= 2 && hard.ents >= 2, 'skirmish games still have units on the field');

{
  const S = Sim.createGame({ map: 'highlands', seed: 41, players: [{ color: 'blue', ai: true, diff: 'hard' }, { color: 'red', ai: true, diff: 'hard' }] });
  for (let i = 0; i < 20000; i++) Sim.step(S, []);
  const types = {};
  for (const e of S.ents) if (!e.dead) types[e.type] = (types[e.type] || 0) + 1;
  const storage = (types.mstore || 0) + (types.estore || 0);
  const t2 = (types.vehfac2 || 0) + (types.botlab2 || 0) + (types.airplant2 || 0) + (types.foreman || 0) + (types.vanguard || 0) + (types.sentinel || 0);
  console.log('ok Hard 20k tech', JSON.stringify({ over: !!S.over, tick: S.tick, mstore: types.mstore || 0, cap: S.players.map(p => p.capM), t2, types }));
  assert(storage >= 1 || t2 >= 1, 'Hard AI should expand storage or start T2 in a longer game (mstore=' + (types.mstore || 0) + ' t2=' + t2 + ')');
}

// Lockstep: speed, stance, fire, form, and a T2 unit
{
  const mk = () => {
    const S = Sim.createGame({ map: 'highlands', seed: 31, players: [{ color: 'blue' }, { color: 'red' }] });
    const c = S.ents.find(e => e.type === 'commander' && e.owner === 0);
    add(S, 'vanguard', 0, c.x + 40, c.y);
    add(S, 'grunt', 0, c.x + 70, c.y);
    return S;
  };
  const A = mk(), B = mk();
  const cA = A.ents.find(e => e.type === 'commander' && e.owner === 0);
  const ids = A.ents.filter(e => e.owner === 0 && e.kind === 'unit').map(e => e.id);
  const cmds = [
    { tick: 2, c: { t: 'speed', p: 0, v: 2 } },
    { tick: 4, c: { t: 'fire', p: 0, ids, v: 0 } },
    { tick: 6, c: { t: 'stance', p: 0, ids, v: 2 } },
    { tick: 8, c: { t: 'form', p: 0, v: 1 } },
    { tick: 10, c: { t: 'move', p: 0, ids, x: cA.x + 180, y: cA.y + 40 } }
  ];
  for (let i = 1; i <= 240; i++) {
    const batch = cmds.filter(x => x.tick === i).map(x => x.c);
    Sim.step(A, batch); Sim.step(B, batch);
  }
  assert(A.speed === 2 && B.speed === 2, 'speed command applied in lockstep');
  assert(Sim.hash(A) === Sim.hash(B), 'speed/stance/form/T2 move stays lockstep (hash ' + Sim.hash(A) + ')');
}

console.log('v7.0.1 sim tests passed');

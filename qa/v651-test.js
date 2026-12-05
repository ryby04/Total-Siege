'use strict';
/* v6.5.1: factory queue increments every tap, explored fog persists, every unit type can escort. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js');
const Fog = require('../fog.js');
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
const game = (map, seed) => rich(Sim.createGame({ map: map || 'highlands', seed: seed || 7, players: [{ color: 'blue', name: 'A' }, { color: 'red', name: 'B' }] }));
const cmdrOf = (S, p) => S.ents.find(e => e.type === 'commander' && e.owner === p);
const tile = (S, x, y) => Math.floor(y / S.map.ts) * S.map.tw + Math.floor(x / S.map.ts);
const waterPts = S => {
  const ts = S.map.ts, out = [];
  for (let i = 0; i < S.map.type.length; i++) if (S.map.type[i] === 1) out.push({ x: (i % S.map.tw + 0.5) * ts, y: (Math.floor(i / S.map.tw) + 0.5) * ts });
  return out;
};
const isNaval = t => { const d = D[t]; return d.move === 'ship' || d.cls === 'ship' || d.cls === 'sub'; };

// ---- factory queue: every apply adds one ----
{
  const S = game();
  const c = cmdrOf(S, 0);
  const fac = add(S, 'vehfac', 0, c.x + 140, c.y);
  for (let i = 0; i < 5; i++) Sim.apply(S, { t: 'queue', p: 0, id: fac.id, u: 'dart', n: 1 });
  assert(fac.queue.length === 5 && fac.queue.every(u => u === 'dart'), 'five queue commands add five darts, not toggle');
  const fac2 = add(S, 'vehfac', 0, c.x + 140, c.y + 140);
  for (let i = 0; i < 3; i++) {
    Sim.apply(S, { t: 'queue', p: 0, id: fac.id, u: 'mason', n: 1 });
    Sim.apply(S, { t: 'queue', p: 0, id: fac2.id, u: 'mason', n: 1 });
  }
  assert(fac.queue.filter(u => u === 'mason').length === 3 && fac2.queue.filter(u => u === 'mason').length === 3, 'queueing two selected factories adds to both');
  Sim.apply(S, { t: 'dequeue', p: 0, id: fac.id, u: 'dart' });
  assert(fac.queue.filter(u => u === 'dart').length === 4, 'explicit dequeue still removes one');
}

// ---- explored fog never returns to black; survives serialize (skirmish + MP host) ----
{
  const S = game();
  const c = cmdrOf(S, 0);
  // step once so sight is marked
  Sim.step(S, []);
  assert(S.players[0].explored && S.players[0].explored.length === S.map.tw * S.map.th, 'sim stores per-player explored after a step');
  const startI = tile(S, c.x, c.y);
  assert(S.players[0].explored[startI] === 1, 'spawn tile is explored');
  const scout = add(S, 'peregrine', 0, c.x, c.y);
  const destX = Math.min(S.W - 80, c.x + 700), destY = c.y;
  Sim.apply(S, { t: 'move', p: 0, ids: [scout.id], x: destX, y: destY });
  for (let i = 0; i < 220; i++) Sim.step(S, []);
  const farI = tile(S, scout.x, scout.y);
  assert(S.players[0].explored[farI] === 1, 'newly visited tile is explored');
  const farX = scout.x, farY = scout.y;
  // leave the area
  Sim.apply(S, { t: 'move', p: 0, ids: [scout.id], x: c.x, y: c.y });
  for (let i = 0; i < 220; i++) Sim.step(S, []);
  assert(S.players[0].explored[farI] === 1, 'explored tile stays explored after the unit leaves');
  const Fleave = Fog.update(S, 0, null);
  assert(Fleave.explored[farI] === 1, 'client fog merges sim explored (does not go black)');
  assert(Fog.alphaAt(Fleave, farI) !== 255, 'explored-out-of-sight is grey, not solid black');
  assert(Fog.alphaAt(Fleave, farI) === 0 || Fog.alphaAt(Fleave, farI) === 150 || Fog.alphaAt(Fleave, farI) === 110, 'alpha is vis, grey, or radar — never unexplored black if marked');

  const snap = Sim.serialize(S);
  assert(JSON.parse(snap).players[0].explored && typeof JSON.parse(snap).players[0].explored === 'string', 'serialize packs explored as a string (MP host save)');
  const S2 = Sim.deserialize(snap);
  assert(S2.players[0].explored instanceof Uint8Array, 'deserialize unpacks explored');
  assert(S2.players[0].explored[farI] === 1 && S2.players[0].explored[startI] === 1, 'explored survives sim save/load');
  const F2 = Fog.update(S2, 0, null);
  assert(F2.explored[farI] === 1, 'Fog.update after a fresh FOG still shows the saved explored tiles');

  // old save without explored must not invent a field (serialize identity)
  const fresh = game();
  const oldSnap = Sim.serialize(fresh);
  assert(JSON.parse(oldSnap).players[0].explored == null, 'unstepped / old saves have no explored field');
  const back = Sim.serialize(Sim.deserialize(oldSnap));
  assert(back === oldSnap, 'serialize(deserialize) identity for old saves without explored');

  // lockstep: two sims, same commands, same hash and same explored
  const A = game('highlands', 11), B = game('highlands', 11);
  const ca = cmdrOf(A, 0), cb = cmdrOf(B, 0);
  const ua = add(A, 'dart', 0, ca.x + 30, ca.y), ub = add(B, 'dart', 0, cb.x + 30, cb.y);
  for (let i = 0; i < 40; i++) {
    Sim.step(A, i === 0 ? [{ t: 'move', p: 0, ids: [ua.id], x: ca.x + 200, y: ca.y }] : []);
    Sim.step(B, i === 0 ? [{ t: 'move', p: 0, ids: [ub.id], x: cb.x + 200, y: cb.y }] : []);
  }
  assert(Sim.hash(A) === Sim.hash(B), 'explored marking is lockstep-safe (hash matches)');
  const ea = [...A.players[0].explored].join(''), eb = [...B.players[0].explored].join('');
  assert(ea === eb, 'explored bitmaps match across two lockstep sims');
  void farX; void farY;
}

// ---- ASSIST: every unit type attaches to the commander and follows ----
{
  const types = Object.keys(D).filter(k => D[k].kind === 'unit' && k !== 'commander');
  assert(types.length >= 20, 'DEFS has a full unit roster to loop (' + types.length + ')');
  const failed = [];
  for (const typ of types) {
    const naval = isNaval(typ);
    const S = game(naval ? 'archipelago' : 'highlands', 7);
    const c = cmdrOf(S, 0);
    let ux, uy, destX, destY;
    if (naval) {
      const w = waterPts(S);
      if (w.length < 8) { failed.push(typ + ' (no water)'); continue; }
      // start near a water tile close to the commander, then walk the commander along water
      w.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
      ux = w[0].x; uy = w[0].y;
      let far = w[0], best = 0;
      for (const p of w) { const d = Math.hypot(p.x - ux, p.y - uy); if (d > best && d < 420) { best = d; far = p; } }
      destX = far.x; destY = far.y;
      c.x = ux; c.y = uy; c.px = ux; c.py = uy;
    } else {
      ux = c.x + 36; uy = c.y;
      destX = Math.min(S.W - 80, c.x + 260); destY = c.y;
    }
    const u = add(S, typ, 0, ux, uy);
    Sim.apply(S, { t: 'assist', p: 0, ids: [u.id], target: c.id });
    if (!u.order || u.order.t !== 'assist' || u.order.id !== c.id) { failed.push(typ + ' (no assist order)'); continue; }
    const startX = u.x, startY = u.y;
    for (let i = 0; i < 200; i++) {
      const k = Math.min(1, (i + 1) / 160);
      c.x = ux + (destX - ux) * k;
      c.y = uy + (destY - uy) * k;
      Sim.step(S, []);
    }
    const follow = Math.hypot(u.x - c.x, u.y - c.y);
    const moved = Math.hypot(u.x - startX, u.y - startY);
    if (!(u.order && u.order.t === 'assist')) { failed.push(typ + ' (lost order)'); continue; }
    if (follow > 200 || moved < 40) failed.push(typ + ' (d=' + follow.toFixed(1) + ' moved=' + moved.toFixed(1) + ')');
  }
  assert(failed.length === 0, 'every unit type escorts a moving commander' + (failed.length ? ': ' + failed.join('; ') : ''));
}

// ---- hawk / thunder / pelican escort + engage ----
{
  const S = game();
  const c = cmdrOf(S, 0);
  const hawk = add(S, 'hawk', 0, c.x + 40, c.y);
  const bomb = add(S, 'thunder', 0, c.x + 40, c.y + 40);
  const tran = add(S, 'pelican', 0, c.x + 40, c.y - 40);
  Sim.apply(S, { t: 'assist', p: 0, ids: [hawk.id, bomb.id, tran.id], target: c.id });
  assert(hawk.order && hawk.order.t === 'assist' && bomb.order.t === 'assist' && tran.order.t === 'assist', 'fighter, bomber, and transport all accept assist');
  const destX = Math.min(S.W - 80, c.x + 240);
  for (let i = 0; i < 160; i++) {
    c.x = c.x + (destX - c.x) * 0.04 + 1.2;
    Sim.step(S, []);
  }
  assert(Math.hypot(hawk.x - c.x, hawk.y - c.y) < 180, 'fighter keeps up with the commander');
  assert(Math.hypot(bomb.x - c.x, bomb.y - c.y) < 180, 'bomber keeps up with the commander');
  assert(Math.hypot(tran.x - c.x, tran.y - c.y) < 180, 'transport keeps up with the commander');

  const enemyAir = add(S, 'hawk', 1, c.x + 80, c.y);
  const enemyGr = add(S, 'grunt', 1, c.x + 70, c.y + 20);
  const h0 = enemyAir.hp, g0 = enemyGr.hp, hx = hawk.x, hy = hawk.y, bx = bomb.x, by = bomb.y;
  for (let i = 0; i < 90; i++) Sim.step(S, []);
  const hawkEngaged = enemyAir.hp < h0 || Math.hypot(hawk.x - enemyAir.x, hawk.y - enemyAir.y) + 8 < Math.hypot(hx - enemyAir.x, hy - enemyAir.y);
  const bombEngaged = enemyGr.hp < g0 || Math.hypot(bomb.x - enemyGr.x, bomb.y - enemyGr.y) + 8 < Math.hypot(bx - enemyGr.x, by - enemyGr.y);
  assert(hawkEngaged, 'escorting fighter engages an enemy aircraft near the commander');
  assert(bombEngaged, 'escorting bomber engages a ground threat near the commander');
  assert(tran.order && tran.order.t === 'assist' && !D.pelican.weapons.length, 'transport stays on escort (no weapons, just follows)');
  assert(hawk.order && hawk.order.t === 'assist' && bomb.order && bomb.order.t === 'assist', 'combat escorts keep the assist order while engaging');

  // target death: idle near last position
  const deadAt = { x: c.x, y: c.y };
  c.hp = 0; c.dead = true;
  for (let i = 0; i < 80; i++) Sim.step(S, []);
  assert(!tran.order || tran.order.t !== 'assist' || (tran.order.lx != null), 'after the target dies, escorts clear or hold the last position');
  assert(Math.hypot(tran.x - deadAt.x, tran.y - deadAt.y) < 220, 'transport idles near where the commander died');
}

// ---- determinism of assist + docs ----
{
  const run = () => {
    const S = game('highlands', 21);
    const c = cmdrOf(S, 0);
    const u = add(S, 'pelican', 0, c.x + 40, c.y);
    Sim.step(S, [{ t: 'assist', p: 0, ids: [u.id], target: c.id }]);
    for (let i = 0; i < 50; i++) { c.x += 1.1; Sim.step(S, []); }
    return Sim.hash(S) + ':' + u.x.toFixed(3) + ',' + u.y.toFixed(3);
  };
  assert(run() === run(), 'assist escort is deterministic');
}

{
  const rows = [];
  for (const sec of Tut.HELP) for (const r of sec[1]) rows.push(r);
  assert(rows.some(r => /assist or escort/i.test(r[0]) && /every unit|any unit/i.test(r[1]) && /CMDR/i.test(r[1])), 'How to Play says any unit can escort, including the CMDR shortcut');
  assert(rows.some(r => r[0] === 'Escort' && /ASSIST/i.test(r[1])), 'Field Guide How-to mentions escort');
  const pel = Codex.entry('pelican');
  const desc = typeof pel === 'string' ? pel : (pel.describe || pel.desc || pel.blurb || pel.text || JSON.stringify(pel));
  assert(/escort/i.test(desc) || /ASSIST/i.test(desc), 'Field Guide entry for the transport mentions escort');
}

console.log('v6.5.1 sim tests passed');

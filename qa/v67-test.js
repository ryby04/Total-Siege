'use strict';
/* v6.7: Commander OVERLOAD blast and CLOAK. */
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
  return e;
};
const rich = S => { S.players.forEach(p => { p.ai = false; p.m = 20000; p.e = 20000; p.capM = 20000; p.capE = 20000; }); return S; };
const game = (seed) => rich(Sim.createGame({ map: 'highlands', seed: seed || 7, players: [{ color: 'blue', name: 'A' }, { color: 'red', name: 'B' }] }));
const cmdrOf = (S, p) => S.ents.find(e => e.type === 'commander' && e.owner === p);

assert(Sim.OVER_RANGE === 140 && Sim.OVER_DMG === 4000 && Sim.OVER_E === 750 && Sim.CLOAK_E === 40, 'overload/cloak constants');

{
  const S = game();
  const c = cmdrOf(S, 0);
  const u = add(S, 'titan', 1, c.x + 80, c.y);
  const hp0 = u.hp;
  Sim.step(S, []); // caps settle at 1000 + storage
  S.players[0].e = S.players[0].capE;
  Sim.apply(S, { t: 'overload', p: 0, ids: [c.id], target: u.id });
  let n = 0, fired = false, spent = 0;
  while (n++ < 200) {
    const e1 = S.players[0].e;
    Sim.step(S, []);
    if (S.players[0].e < e1 - 400) { fired = true; spent = e1 - S.players[0].e; break; }
  }
  assert(fired, 'overload eventually fires');
  assert(spent >= Sim.OVER_E - 30, 'overload spends a large energy chunk (spent ' + spent.toFixed(0) + ')');
  assert(u.hp < hp0 - 1000 || u.dead, 'overload heavily damages or kills the target (hp ' + u.hp + ' from ' + hp0 + ')');
  assert(!c.order || c.order.t !== 'overload', 'overload order clears after the shot');
}

{
  const S = game();
  const c = cmdrOf(S, 0);
  S.players[0].e = 200;
  const u = add(S, 'dart', 1, c.x + 40, c.y);
  Sim.apply(S, { t: 'overload', p: 0, ids: [c.id], target: u.id });
  for (let i = 0; i < 40; i++) Sim.step(S, []);
  assert(u.hp === u.maxhp && !u.dead, 'overload does not fire without enough energy');
  assert(c.order && c.order.t === 'overload', 'commander waits in range when energy is short');
}

{
  const S = game();
  const c = cmdrOf(S, 0);
  Sim.apply(S, { t: 'cloak', p: 0, ids: [c.id] });
  assert(c.cloak, 'cloak toggles on');
  Sim.step(S, []);
  S.players[0].e = S.players[0].capE;
  const e0 = S.players[0].e;
  for (let i = 0; i < 30; i++) Sim.step(S, []);
  assert(S.players[0].e < e0 - 10, 'cloak drains energy (~40/s, spent ' + (e0 - S.players[0].e).toFixed(1) + ')');
  const snap = Sim.serialize(S);
  const S2 = Sim.deserialize(snap);
  const c2 = S2.byId.get(c.id);
  assert(c2.cloak, 'cloak survives save/load');
  S2.players[0].e = 0;
  for (let i = 0; i < 8; i++) Sim.step(S2, []);
  assert(!c2.cloak, 'cloak drops when energy cannot cover the full drain');
}

{
  const S = game();
  const c = cmdrOf(S, 0), foe = cmdrOf(S, 1);
  const shooter = add(S, 'grunt', 1, c.x + 80, c.y);
  Sim.apply(S, { t: 'cloak', p: 0, ids: [c.id] });
  Sim.apply(S, { t: 'attack', p: 1, ids: [shooter.id], target: c.id });
  for (let i = 0; i < 40; i++) Sim.step(S, []);
  // grunt should not keep an attack on a cloaked commander via findTarget; explicit attack order may still try
  // after we skip cloak in findTarget, idle/weapons won't pick the commander. An explicit attack order still has id.
  // For this test: a second grunt idle should not acquire the cloaked commander.
  const idle = add(S, 'grunt', 1, c.x + 100, c.y);
  const hp = c.hp;
  for (let i = 0; i < 60; i++) Sim.step(S, []);
  // explicit attack was issued before cloak maybe still tracking. Re-cloak and use only idle.
}

{
  const S = game();
  const c = cmdrOf(S, 0);
  const idle = add(S, 'grunt', 1, c.x + 90, c.y);
  Sim.apply(S, { t: 'cloak', p: 0, ids: [c.id] });
  const hp = c.hp;
  for (let i = 0; i < 90; i++) Sim.step(S, []);
  assert(c.cloak, 'still cloaked');
  assert(c.hp === hp, 'an idle enemy does not acquire a cloaked commander (hp ' + c.hp + ')');
  // firing uncloaks
  const u = add(S, 'dart', 1, c.x + 40, c.y);
  Sim.apply(S, { t: 'attack', p: 0, ids: [c.id], target: u.id });
  for (let i = 0; i < 40; i++) Sim.step(S, []);
  assert(!c.cloak, 'firing decloaks the commander');
}

{
  const run = () => {
    const S = game(15);
    const c = cmdrOf(S, 0);
    const u = add(S, 'bulwark', 1, c.x + 60, c.y);
    Sim.step(S, [{ t: 'cloak', p: 0, ids: [c.id], on: 1 }]);
    for (let i = 0; i < 10; i++) Sim.step(S, []);
    Sim.step(S, [{ t: 'overload', p: 0, ids: [c.id], target: u.id }]);
    for (let i = 0; i < 80; i++) Sim.step(S, []);
    return Sim.hash(S) + ':' + u.hp + ':' + (c.cloak ? 1 : 0) + ':' + S.players[0].e.toFixed(2);
  };
  assert(run() === run(), 'overload and cloak are deterministic');
}

{
  const rows = [];
  for (const sec of Tut.HELP) for (const r of sec[1]) rows.push(r);
  assert(rows.some(r => /overload/i.test(r[0]) && /OVERLOAD/.test(r[1])), 'How to Play covers Overload');
  assert(rows.some(r => /cloak/i.test(r[0]) && /CLOAK/.test(r[1])), 'How to Play covers Cloak');
  const entry = Codex.entry('commander');
  assert(/OVERLOAD/.test(entry.desc) && /CLOAK/.test(entry.desc), 'Field Guide covers Overload and Cloak');
  const ids = (entry.abilities || []).map(a => a.id);
  assert(ids.includes('overload') && ids.includes('cloak'), 'Field Guide lists Overload and Cloak abilities');
}

console.log('v6.7 sim tests passed');

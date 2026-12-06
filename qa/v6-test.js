'use strict';
/* v6 checks: factory formation output + rally, save/load round-trip determinism, black shroud, How to Play data. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js'), Fog = require('../fog.js'), Tut = require('../tutorial.js');
const D = Sim.DEFS;
const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- 1) factory output in formation ----------
{
  const S = Sim.createGame({ map: 'highlands', seed: 7, players: [{ color: 'blue', name: 'A' }, { color: 'red', name: 'B', passive: true, ai: true }] });
  const p = S.players[0]; p.m = p.capM = 50000; p.e = p.capE = 50000;
  const com = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  // place a Bot Lab with the real build command, then let it finish
  let placed = false;
  for (let k = 0; k < 12 && !placed; k++) {
    const a = k * Math.PI / 6, x = Math.round(com.x + Math.cos(a) * 200), y = Math.round(com.y + Math.sin(a) * 200);
    const n0 = S.ents.length; Sim.step(S, [{ t: 'build', p: 0, id: com.id, b: 'botlab', x, y }]); for (let i = 0; i < 3; i++) Sim.step(S, []);
    placed = S.ents.some(e => e.owner === 0 && e.type === 'botlab'); if (!placed && S.ents.length === n0) continue;
  }
  assert(placed, 'bot lab placed');
  const f = S.ents.find(e => e.owner === 0 && e.type === 'botlab');
  for (let i = 0; i < 6000 && !f.done; i++) { p.m = p.e = 50000; Sim.step(S, []); }
  assert(f.done, 'bot lab finished');
  const fp = D.botlab.fp * S.map.ts / 2;
  const seen = new Map();
  Sim.step(S, [{ t: 'queue', p: 0, id: f.id, u: 'grunt', n: 10 }]);
  for (let i = 0; i < 9000 && seen.size < 10; i++) {
    p.m = p.e = 50000; Sim.step(S, []);
    for (const e of S.ents) if (e.owner === 0 && e.type === 'grunt' && !seen.has(e.id)) seen.set(e.id, { x: e.x, y: e.y, ox: e.order && e.order.x, oy: e.order && e.order.y });
  }
  assert(seen.size === 10, '10 grunts produced');
  const sp = [...seen.values()];
  assert(sp.every(s => Math.abs(s.x - f.x) > fp || Math.abs(s.y - f.y) > fp), 'every unit spawns outside the factory footprint');
  // exit side faces the map centre (no rally): all spawns on the same side
  const cx = S.W / 2 - f.x, cy = S.H / 2 - f.y, side = Math.abs(cx) >= Math.abs(cy) ? (s => Math.sign(s.x - f.x) === Math.sign(cx)) : (s => Math.sign(s.y - f.y) === Math.sign(cy));
  assert(sp.every(side), 'units exit on the side facing the map centre');
  const slots = sp.map(s => ({ x: s.ox, y: s.oy })); if (process.env.DBG) console.log(JSON.stringify(sp), f.x, f.y);
  let minD = 1e9; for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) minD = Math.min(minD, hyp(slots[i], slots[j]));
  assert(minD >= 30, 'formation slots are distinct (min gap ' + Math.round(minD) + 'px)');
  for (let i = 0; i < 900; i++) Sim.step(S, []);
  const grunts = S.ents.filter(e => e.owner === 0 && e.type === 'grunt');
  const tw = S.map.tw;
  assert(grunts.every(g => { const i = Sim.tileAt(S, g.x, g.y); return S.occ[i] === 0; }), 'no unit parked on a building tile');
  assert(grunts.every(g => Math.abs(g.x - f.x) > fp + 4 || Math.abs(g.y - f.y) > fp + 4), 'factory exit stays clear');
  const xs = new Set(grunts.map(g => Math.round(g.x / 19))), ys = new Set(grunts.map(g => Math.round(g.y / 19)));
  assert(xs.size >= 3 && ys.size >= 2, 'units line up in a grid (' + xs.size + ' cols x ' + ys.size + ' rows-ish)');
  // rally point: set it far to the west/east and check the next batch forms up there
  const rx = Math.max(200, Math.min(S.W - 200, f.x + (f.x > S.W / 2 ? -700 : 700))), ry = f.y;
  Sim.step(S, [{ t: 'rally', p: 0, id: f.id, x: rx, y: ry }]);
  assert(f.rally && f.rally.x === rx, 'rally command stored');
  const before = new Set(S.ents.map(e => e.id));
  Sim.step(S, [{ t: 'queue', p: 0, id: f.id, u: 'grunt', n: 6 }]);
  const fresh = new Map();
  for (let i = 0; i < 9000 && fresh.size < 6; i++) { p.m = p.e = 50000; Sim.step(S, []); for (const e of S.ents) if (!before.has(e.id) && e.type === 'grunt' && !fresh.has(e.id)) fresh.set(e.id, { x: e.x, y: e.y, ox: e.order.x, oy: e.order.y }); }
  const fr = [...fresh.values()];
  assert(fr.length === 6, '6 rally units produced');
  assert(fr.every(s => Math.sign(s.x - f.x) === Math.sign(rx - f.x)), 'units exit on the side facing the rally point');
  assert(fr.every(s => hyp({ x: s.ox, y: s.oy }, { x: rx, y: ry }) < 200), 'rally units head to slots around the rally point');
  let md2 = 1e9; for (let i = 0; i < fr.length; i++) for (let j = i + 1; j < fr.length; j++) md2 = Math.min(md2, hyp({ x: fr[i].ox, y: fr[i].oy }, { x: fr[j].ox, y: fr[j].oy }));
  assert(md2 >= 30, 'rally slots distinct (min gap ' + Math.round(md2) + 'px)');
  for (let i = 0; i < 2400; i++) Sim.step(S, []);
  const arrived = [...fresh.keys()].map(id => S.byId.get(id)).filter(Boolean);
  let md3 = 1e9; for (let i = 0; i < arrived.length; i++) for (let j = i + 1; j < arrived.length; j++) md3 = Math.min(md3, hyp(arrived[i], arrived[j]));
  assert(arrived.every(u => hyp(u, { x: rx, y: ry }) < 260) && md3 > 18, 'units arrive and stand in formation at the rally point (min gap ' + Math.round(md3) + ')');
  // lockstep: same commands, same result
  const run = () => { const T = Sim.createGame({ map: 'highlands', seed: 7, players: 3 }); for (let i = 0; i < 2400; i++) Sim.step(T, i === 600 ? [{ t: 'rally', p: 1, id: T.ents.find(e => e.owner === 1 && e.type === 'commander').id, x: 500, y: 500 }] : []); return Sim.hash(T); };
  assert(run() === run(), 'formation output is deterministic');
}

// ---------- 2) save / load round-trip ----------
{
  const S = Sim.createGame({ map: 'riveted', seed: 4242, players: 4 });
  for (let i = 0; i < 2400; i++) Sim.step(S, []);
  const str = Sim.serialize(S);
  const L = Sim.deserialize(str);
  assert(Sim.serialize(L) === str, 'serialize(deserialize(save)) is identical');
  assert(Sim.hash(L) === Sim.hash(S), 'hash matches right after load');
  for (let i = 0; i < 2400; i++) { Sim.step(S, []); Sim.step(L, []); if (i % 300 === 299) assert(Sim.hash(S) === Sim.hash(L), 'loaded game stays in lockstep at +' + (i + 1)); }
  assert(Sim.serialize(S) === Sim.serialize(L), 'full state identical after 2400 more ticks');
  const kb = Math.round(str.length / 1024);
  assert(kb < 1500, 'save size reasonable for localStorage (' + kb + ' KB)');
  // a second load from a mid-battle state with commands
  const H = Sim.createGame({ map: 'highlands', seed: 99, players: 2 });
  for (let i = 0; i < 6000; i++) Sim.step(H, []);
  const H2 = Sim.deserialize(Sim.serialize(H));
  const com = H.ents.find(e => e.type === 'commander' && e.owner === 0);
  const cmds = com ? [{ t: 'move', p: 0, ids: [com.id], x: 900, y: 900 }] : [];
  for (let i = 0; i < 900; i++) { Sim.step(H, i === 5 ? cmds : []); Sim.step(H2, i === 5 ? JSON.parse(JSON.stringify(cmds)) : []); }
  assert(Sim.hash(H) === Sim.hash(H2), 'mid-battle save resumes deterministically with new commands');
}

// ---------- 3) black shroud ----------
{
  const S = Sim.createGame({ map: 'highlands', seed: 3, players: [{ color: 'blue' }, { color: 'red', ai: true, passive: true }] });
  let F = Fog.update(S, 0, null);
  const nE = () => F.explored.reduce((a, b) => a + b, 0);
  const e0 = nE();
  assert(e0 > 50 && e0 < F.N / 4, 'only the area around the start is explored (' + e0 + ' tiles)');
  const com = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const home = Sim.tileAt(S, com.x, com.y);
  assert(Fog.alphaAt(F, home) === 0, 'tile under the Commander is clear');
  const far = Sim.tileAt(S, S.W - com.x, S.H - com.y);
  assert(F.explored[far] === 0 && Fog.alphaAt(F, far) === 255, 'unexplored tiles are solid black');
  const hx = com.x, hy = com.y;
  for (const e of S.ents) if (e.owner === 0) { e.x = Math.min(S.W - 60, e.x + 1200); e.y = Math.min(S.H - 60, e.y + 0); }
  F = Fog.update(S, 0, F);
  assert(F.explored[home] === 1 && F.vis[home] === 0, 'home stays explored after leaving');
  assert(Fog.alphaAt(F, home) === 0, 'explored but out of sight stays fully visible (not dimmed or black)');
  assert(nE() > e0, 'new area explored');
  const enemy = S.ents.find(e => e.owner === 1 && e.type === 'commander');
  const ei = Sim.tileAt(S, enemy.x, enemy.y);
  assert(!F.vis[ei], 'enemy base not in sight');
  const G = Fog.create(S); Fog.unpack(G, Fog.pack(F));
  assert(G.explored.every((v, i) => v === F.explored[i]), 'explored map survives pack/unpack (' + Fog.pack(F).length + ' chars)');
  S.players[0].team = 1; S.players[1].team = 1;
  const A = Fog.update(S, 0, null);
  assert(A.vis[ei] === 0, 'allies on the same team do not share vision');
  assert(Fog.allied(S, 0, 1), 'Fog.allied still reports the team');
  delete S.players[0].team; delete S.players[1].team;
  const B = Fog.update(S, 0, null);
  assert(B.vis[ei] === 0, 'no shared vision without a team');
}

// ---------- 4) How to Play + tutorial text ----------
{
  const cats = Tut.HELP.map(c => c[0]);
  for (const c of ['Camera & Moving', 'Selecting', 'Building', 'Economy', 'Combat Orders', 'Factories & Rally', 'Self-Destruct & Reclaim', 'Saving']) assert(cats.includes(c), 'How to Play has ' + c);
  assert(Tut.HELP.every(([, rows]) => rows.length >= 3 && rows.every(r => r.length === 3 && r.every(s => typeof s === 'string' && s.length > 1))), 'every line has a phone and laptop way');
  assert(/SELECT/.test(Tut.STEPS.find(s => s.id === 'fight').body), 'tutorial fight step mentions SELECT toggle');
  assert(/RALLY/.test(Tut.STEPS.find(s => s.id === 'tips').body), 'tutorial tips mention RALLY');
}
console.log('v6 tests passed');

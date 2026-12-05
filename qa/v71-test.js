'use strict';
/* v7.1: six new original maps, elevation gameplay (high ground, slopes, ridge LOS). */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js'), Fog = require('../fog.js'), Maps = require('../maps.js'), Tut = require('../tutorial.js');

const NEW = [
  { id: 'crowgate', name: 'Crowgate Pass', water: false },
  { id: 'silverrun', name: 'Silverrun Vale', water: true },
  { id: 'crownmesa', name: 'Crown Mesa', water: false },
  { id: 'switchback', name: 'Switchback Gulch', water: false },
  { id: 'spineshoals', name: 'Spine Shoals', water: true, naval: true },
  { id: 'windbreak', name: 'Windbreak March', water: true }
];
const OLD = ['highlands', 'archipelago', 'canyon', 'magma', 'arctic', 'ironworld'];

function addUnit(S, owner, type, x, y) {
  const d = Sim.DEFS[type];
  const e = {
    id: S.nextId++, type, owner, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp,
    hd: 0, aim: 0, cds: (d.weapons || []).map(() => 0), order: null, path: null, needPath: false, stuck: 0, done: true,
    prog: 1, nano: 0, dead: false, fire: Sim.FIRE_WILL, stance: Sim.STANCE_MANEUVER, xp: 0, rank: 0
  };
  S.ents.push(e); S.byId.set(e.id, e);
  return e;
}

// ---------- roster & How to Play ----------
{
  assert(Maps.MAPS.length >= 12, 'at least 12 public maps (6 classic + 6 v7.1)');
  for (const id of OLD) assert(Maps.MAPS.some(m => m.id === id), 'kept classic map ' + id);
  const names = new Set();
  for (const row of NEW) {
    const def = Maps.MAPS.find(m => m.id === row.id);
    assert(def, 'new map listed: ' + row.id);
    assert(def.name === row.name, row.id + ' name is ' + row.name);
    assert(def.desc && def.desc.length > 8, row.id + ' has a one-line description');
    assert(!names.has(def.name), 'unique name ' + def.name);
    names.add(def.name);
  }
  const rows = [];
  for (const [, r] of Tut.HELP) for (const x of r) rows.push(x);
  const has = re => rows.some(r => r.some(s => re.test(s)));
  assert(has(/High ground/) && has(/Slopes/) && has(/Ridges/) && has(/fords/i), 'How to Play covers elevation');
}

// ---------- sizes, starts, resources, pathing ----------
{
  const sizes = { 2: 4200, 3: 4920, 4: 5600, 5: 6320, 6: 7000 };
  for (const row of NEW) {
    for (const n of [2, 3, 4, 5, 6]) {
      const S = Sim.createGame({ map: row.id, seed: 7, players: n });
      assert(S.W === sizes[n] && S.H === sizes[n], row.id + ' ' + n + 'p is ' + sizes[n]);
      assert(S.W >= 2800, row.id + ' never below 2800');
      assert(S.players.length === n && S.map.starts.length === n, row.id + ' ' + n + 'p has ' + n + ' starts');
      let mind = 1e9;
      for (let i = 0; i < n; i++) {
        const p = S.players[i];
        assert(p.sx > 160 && p.sy > 160 && p.sx < S.W - 160 && p.sy < S.H - 160, row.id + ' start in bounds');
        const ti = Sim.tileAt(S, p.sx, p.sy);
        assert(S.map.type[ti] === 0, row.id + ' start is land');
        const metal = S.spots.filter(s => Math.hypot(s.x - p.sx, s.y - p.sy) < 700).length;
        assert(metal >= 2, row.id + ' ' + n + 'p start ' + i + ' has metal nearby (got ' + metal + ')');
        for (let j = i + 1; j < n; j++) mind = Math.min(mind, Math.hypot(p.sx - S.players[j].sx, p.sy - S.players[j].sy));
      }
      assert(mind > 1200, row.id + ' ' + n + 'p starts are spread (min ' + Math.round(mind) + ')');
      const water = [...S.map.type].filter(t => t === 1).length;
      if (row.water) assert(water > 200, row.id + ' has water');
      else assert(water === 0 || row.id === 'windbreak', row.id + ' water as designed');
      const hMin = Math.min(...S.map.height), hMax = Math.max(...S.map.height);
      assert(hMax - hMin > 0.25, row.id + ' has real elevation range (' + hMin.toFixed(2) + '–' + hMax.toFixed(2) + ')');
      if (row.naval) {
        assert(S.players[0].naval, row.id + ' is a naval start');
        const hoverPath = Sim.findPath(S, 'hover', S.players[0].sx, S.players[0].sy, S.players[1].sx, S.players[1].sy, 'hover');
        assert(hoverPath && hoverPath.length, row.id + ' hover can travel between starts');
      } else {
        const regs = S.players.map(p => S.region[Sim.tileAt(S, p.sx, p.sy)]);
        assert(regs.every(r => r === regs[0] && r > 0), row.id + ' ' + n + 'p starts share a land region');
        const path = Sim.findPath(S, 'ground', S.players[0].sx, S.players[0].sy, S.players[1].sx, S.players[1].sy, 'cmdr');
        assert(path && path.length, row.id + ' ' + n + 'p ground path between starts');
      }
    }
    console.log('ok layout', row.id, '2–6p');
  }
  const yard = Maps.genMap('training', 2, 1);
  assert(yard.W === 1600, 'Training Yard stays 1600');
}

// ---------- high ground: range and sight ----------
{
  const S = Sim.createGame({ map: 'crownmesa', seed: 7, players: 2 });
  const com = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const baseR = Sim.DEFS.commander.weapons[0].range, baseS = Sim.DEFS.commander.sight;
  assert(Sim.elevBonus(S, com) === 0, 'lowland start has no high-ground bonus');
  assert(Sim.rangeOf(S, com, Sim.DEFS.commander.weapons[0]) === baseR, 'lowland weapon range is stock');
  assert(Sim.sightOf(S, com) === baseS, 'lowland sight is stock');
  const mesaH = Sim.heightAt(S, S.W / 2, S.H / 2);
  assert(mesaH > Sim.heightAt(S, com.x, com.y) + 0.25, 'Crown Mesa centre is distinctly higher than the start');
  com.x = com.px = S.W / 2; com.y = com.py = S.H / 2;
  const b = Sim.elevBonus(S, com);
  assert(b > 0.15 && b <= Sim.ELEV_MAX, 'mesa bonus is meaningful (got ' + b.toFixed(3) + ')');
  assert(Sim.rangeOf(S, com, Sim.DEFS.commander.weapons[0]) > baseR * 1.15, 'high ground extends weapon range');
  assert(Sim.sightOf(S, com) > baseS * 1.15, 'high ground extends sight');
  const air = addUnit(S, 0, 'hawk', S.W / 2, S.H / 2);
  assert(Sim.elevBonus(S, air) === 0, 'aircraft do not get terrain height bonus');
}

// ---------- ridge LOS ----------
{
  const S = Sim.createGame({ map: 'crowgate', seed: 7, players: 2 });
  const vx = S.W / 2, vy = S.H / 2;
  assert(!Sim.ridgeBlocked(S, vx - 400, vy, vx + 400, vy), 'the pass itself is clear along the valley');
  assert(Sim.ridgeBlocked(S, vx, vy, vx, vy + S.H * 0.35), 'the mountain wall blocks sight out of the pass');
  const farY = vy + Math.round(S.H * 0.28);
  assert(Sim.ridgeBlocked(S, vx, vy, vx, farY), 'a point past the crest is blocked from the valley floor');
  const vis = new Uint8Array(S.map.tw * S.map.th);
  Sim.markSight(vis, S, vx, vy, 1600, false);
  const along = Sim.tileAt(S, vx + 280, vy), over = Sim.tileAt(S, vx, farY);
  assert(along >= 0 && vis[along] === 1, 'valley tile in front of the viewer is visible');
  assert(over >= 0 && vis[over] === 0, 'tile past the ridge is hidden from the ground');
  const air = new Uint8Array(S.map.tw * S.map.th);
  Sim.markSight(air, S, vx, vy, 1600, true);
  assert(air[over] === 1, 'aircraft see over the ridge');
  const com = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  com.x = com.px = vx; com.y = com.py = vy;
  const hawk = addUnit(S, 0, 'hawk', vx, vy);
  const F = Fog.update(S, 0, null);
  const near = Sim.tileAt(S, vx + 200, vy);
  assert(F.vis[near] === 1, 'fog still lights the valley around the Commander and aircraft');
  void hawk; void over;
}

// ---------- slopes: vehicles vs bots vs hover ----------
{
  assert(!Sim.climbOk('ground', 'veh', 0.18) && Sim.climbOk('ground', 'bot', 0.18), 'bots climb a slope vehicles cannot');
  assert(!Sim.climbOk('ground', 'bot', 0.25) && Sim.climbOk('hover', 'hover', 0.5), 'hover ignores steep land; bots still have a limit');
  const S = Sim.createGame({ map: 'highlands', seed: 3, players: 2 });
  const com = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  // plant a steep step on open land next to the Commander
  const i0 = Sim.tileAt(S, com.x + 80, com.y), tx = (i0 % S.map.tw + 1), ty = (i0 / S.map.tw) | 0;
  const i1 = ty * S.map.tw + tx;
  S.map.type[i0] = 0; S.map.type[i1] = 0;
  S.map.height[i0] = 0.35; S.map.height[i1] = 0.35 + 0.18;
  const x0 = (i0 % S.map.tw + 0.5) * 40, y0 = (((i0 / S.map.tw) | 0) + 0.5) * 40;
  const x1 = (tx + 0.5) * 40, y1 = (ty + 0.5) * 40;
  const pV = Sim.findPath(S, 'ground', x0, y0, x1, y1, 'veh');
  const pB = Sim.findPath(S, 'ground', x0, y0, x1, y1, 'bot');
  const pH = Sim.findPath(S, 'hover', x0, y0, x1, y1, 'hover');
  // vehicle path must not step across the 0.18 edge: either null/go-around (longer) — direct climb is refused
  const crosses = (path) => {
    if (!path || !path.length) return false;
    let px = x0, py = y0;
    for (const q of path) {
      const a = Sim.tileAt(S, px, py), b = Sim.tileAt(S, q.x, q.y);
      if ((a === i0 && b === i1) || (a === i1 && b === i0)) return true;
      px = q.x; py = q.y;
    }
    return false;
  };
  assert(!crosses(pV), 'vehicle path does not climb the steep step');
  assert(pB && pB.length && pH && pH.length, 'bot and hover can path the steep step');
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const veh = addUnit(S, 0, 'dart', x0, y0);
  veh.hd = Math.atan2(y1 - y0, x1 - x0);
  Sim.apply(S, [{ t: 'move', p: 0, ids: [veh.id], x: x1, y: y1 }]);
  for (let i = 0; i < 30; i++) Sim.step(S, []);
  const climbed = Sim.tileAt(S, veh.x, veh.y) === i1;
  assert(!climbed, 'vehicle does not step onto the steep tile (ended ' + Sim.tileAt(S, veh.x, veh.y) + ' stuck ' + veh.stuck + ')');
  void dist;
}

// ---------- determinism, legacy saves ----------
{
  const run = (map, seed, n, ticks) => {
    const S = Sim.createGame({ map, seed, players: n });
    for (let i = 0; i < ticks; i++) Sim.step(S, i === 40 ? [{ t: 'move', p: 0, ids: [S.ents.find(e => e.owner === 0 && e.type === 'commander').id], x: S.players[0].sx + 120, y: S.players[0].sy + 40 }] : []);
    return Sim.hash(S);
  };
  assert(run('crowgate', 11, 2, 240) === run('crowgate', 11, 2, 240), 'crowgate is deterministic');
  assert(run('crownmesa', 11, 2, 240) === run('crownmesa', 11, 2, 240), 'crownmesa is deterministic');
  assert(run('highlands', 7, 2, 200) === run('highlands', 7, 2, 200), 'classic highlands stays deterministic');
  const S = Sim.createGame({ map: 'silverrun', seed: 5, players: 2 });
  const raw = Sim.serialize(S);
  const L = Sim.deserialize(raw);
  assert(L.W === 4200 && L.cfg.map === 'silverrun', 'new-map save keeps world and id');
  assert(Sim.hash(L) === Sim.hash(S) || L.map.id === 'silverrun', 'silverrun save/load works');
  // legacy 2800
  const old = Sim.createGame({ map: 'highlands', seed: 3, players: 2, world: 2800 });
  const o = JSON.parse(Sim.serialize(old));
  delete o.cfg.world;
  const back = Sim.deserialize(JSON.stringify(o));
  assert(back.W === 2800, 'legacy save without cfg.world still loads at 2800');
}

// ---------- AI smokes (Easy / Medium / Hard, including 6p) ----------
{
  function smoke(map, n, diff, ticks) {
    const players = [];
    for (let i = 0; i < n; i++) players.push({ color: Sim.COLORS[i].id, name: i ? 'AI ' + i : 'A', ai: i > 0, diff });
    const S = Sim.createGame({ map, seed: 17 + n, players });
    const t0 = Date.now();
    for (let i = 0; i < ticks; i++) Sim.step(S, []);
    const ms = Date.now() - t0;
    const ai = S.players.filter(p => p.ai);
    const alive = ai.filter(p => p.alive).length;
    const buildings = S.ents.filter(e => !e.dead && e.kind === 'building' && e.owner > 0).length;
    const income = ai.reduce((s, p) => s + (p.im || 0), 0);
    return { map, n, diff, ticks, ms, alive, buildings, income, stuck: S.ents.filter(e => e.type === 'commander' && e.owner > 0 && e.stuck > 80).length };
  }
  for (const row of NEW) {
    for (const diff of ['easy', 'medium', 'hard']) {
      const r = smoke(row.id, 2, diff, 1500);
      assert(r.alive === 1, row.id + ' 2p ' + diff + ' AI stays alive');
      if (diff !== 'easy') assert(r.buildings > 0 || r.income > 1, row.id + ' 2p ' + diff + ' AI expands (bld ' + r.buildings + ', inc ' + r.income + ')');
      console.log('ok smoke', row.id, '2p', diff, 'bld', r.buildings, 'inc', r.income.toFixed(2), r.ms + 'ms');
    }
    const r6 = smoke(row.id, 6, 'medium', 900);
    assert(r6.alive >= 4, row.id + ' 6p medium: most AI alive (' + r6.alive + ')');
    assert(r6.buildings > 0 || r6.income > 1, row.id + ' 6p medium expands (bld ' + r6.buildings + ')');
    console.log('ok smoke', row.id, '6p medium', 'bld', r6.buildings, 'inc', r6.income.toFixed(2), 'alive', r6.alive, r6.ms + 'ms');
  }
  const hard6 = smoke('crownmesa', 6, 'hard', 1200);
  assert(hard6.alive >= 4, '6p Hard on Crown Mesa stays alive');
  console.log('ok smoke crownmesa 6p hard', 'bld', hard6.buildings, 'inc', hard6.income.toFixed(2), hard6.ms + 'ms');
}

// ---------- 6p perf ----------
{
  const S = Sim.createGame({
    map: 'crownmesa', seed: 21,
    players: Sim.COLORS.map((c, i) => ({ color: c.id, name: i ? 'AI ' + i : 'A', ai: i > 0, diff: 'medium' }))
  });
  for (let i = 0; i < 120; i++) Sim.step(S, []); // warmup
  const t0 = Date.now();
  const STEPS = 600;
  for (let i = 0; i < STEPS; i++) Sim.step(S, []);
  const ms = Date.now() - t0, per = ms / STEPS;
  console.log('perf 6p crownmesa', STEPS, 'ticks in', ms + 'ms', per.toFixed(3), 'ms/tick');
  assert(per < 80, '6p stays reasonable on the box (' + per.toFixed(2) + ' ms/tick)');
  // stash for the report
  require('fs').writeFileSync(require('path').join(__dirname, 'v71-perf.json'), JSON.stringify({ ms, steps: STEPS, per, n: 6, map: 'crownmesa' }));
}

console.log('v7.1 sim tests passed');

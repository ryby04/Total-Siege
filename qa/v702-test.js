'use strict';
/* v7.0.2: persistent clear fog, immediate / patrol / factory formations, player-count map sizes. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js'), Fog = require('../fog.js'), Maps = require('../maps.js'), Tut = require('../tutorial.js');
const hyp = (a, b) => Math.hypot((a.x || a[0]) - (b.x || b[0]), (a.y || a[1]) - (b.y || b[1]));

function buckets(vals, tol) {
  tol = tol || 8;
  const s = [...vals].sort((a, b) => a - b), g = [];
  for (const v of s) {
    if (!g.length || v - g[g.length - 1][g[g.length - 1].length - 1] > tol) g.push([v]);
    else g[g.length - 1].push(v);
  }
  return g;
}
function mean(a) { return a.reduce((s, v) => s + v, 0) / a.length; }
function evenGaps(groups, sp, slop) {
  if (groups.length < 2) return true;
  const mids = groups.map(mean);
  for (let i = 1; i < mids.length; i++) if (Math.abs((mids[i] - mids[i - 1]) - sp) > slop) return false;
  return true;
}


function addUnit(S, owner, type, x, y, extra) {
  const d = Sim.DEFS[type];
  const e = Object.assign({
    id: S.nextId++, type, owner, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp,
    hd: 0, aim: 0, cds: d.weapons.map(() => 0), order: null, path: null, needPath: false, stuck: 0, done: true, prog: 1,
    nano: 0, dead: false, fire: Sim.FIRE_WILL, stance: Sim.STANCE_MANEUVER, xp: 0, rank: 0
  }, extra || {});
  S.ents.push(e); S.byId.set(e.id, e);
  return e;
}
function addFactory(S, owner, type, x, y) {
  const d = Sim.DEFS[type];
  const e = {
    id: S.nextId++, type, owner, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp,
    hd: 0, aim: 0, cds: [], order: null, path: null, needPath: false, stuck: 0, done: true, prog: 1, nano: 0, dead: false,
    queue: [], qp: 0, rally: null, rep: 0, form: (S.players[owner] && S.players[owner].form) || 0
  };
  S.ents.push(e); S.byId.set(e.id, e);
  return e;
}

// ---------- 1) fog: explored stays fully visible ----------
{
  const S = Sim.createGame({ map: 'highlands', seed: 3, players: 2 });
  const com = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  for (let i = 0; i < 8; i++) Sim.step(S, []);
  let F = Fog.update(S, 0, null);
  const home = Sim.tileAt(S, com.x, com.y);
  assert(F.vis[home] && F.explored[home] && Fog.alphaAt(F, home) === 0, 'tile under the Commander is clear');
  const near = Sim.tileAt(S, com.x + 40, com.y);
  assert(F.explored[near] === 1 && Fog.alphaAt(F, near) === 0, 'nearby tile is explored and clear');
  const far = Sim.tileAt(S, S.W - com.x, S.H - com.y);
  assert(F.explored[far] === 0 && Fog.alphaAt(F, far) === 255, 'unexplored tiles are solid black');
  // leave the area
  const ox = com.x, oy = com.y;
  com.x = com.px = Math.min(S.W - 80, com.x + 1600);
  com.y = com.py = com.y;
  for (const e of S.ents) if (e.owner === 0 && e !== com) { e.x = e.px = com.x; e.y = e.py = com.y; }
  F = Fog.update(S, 0, F);
  const left = Sim.tileAt(S, ox, oy);
  assert(F.explored[left] === 1, 'departed tile stays marked explored');
  assert(F.vis[left] === 0, 'departed tile is out of sight');
  assert(Fog.alphaAt(F, left) === 0, 'explored-out-of-sight terrain stays fully visible (alpha 0, not grey)');
  assert(Fog.alphaAt(F, far) === 255, 'still-unexplored tiles stay black');
  const enCom = S.ents.find(e => e.owner === 1 && e.type === 'commander');
  const scout = addUnit(S, 1, 'dart', ox + 20, oy);
  const raw = Sim.serialize(S);
  const L = Sim.deserialize(raw);
  assert(L.W === S.W, 'save keeps world size');
  const F2 = Fog.update(L, 0, null);
  const left2 = Sim.tileAt(L, ox, oy);
  assert(F2.explored[left2] === 1 && Fog.alphaAt(F2, left2) === 0, 'explored tiles survive save/load and stay clear');
  assert(scout.type === 'dart', 'scout placed (fair-hide checked in UI)');
  void enCom;
}

// ---------- 2) formations: move, immediate re-form, patrol ----------
{
  const S = Sim.createGame({ map: 'highlands', seed: 4, players: 2, world: 4200 });
  const com = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const units = [];
  for (let i = 0; i < 8; i++) units.push(addUnit(S, 0, 'grunt', com.x + (i % 4) * 12, com.y + Math.floor(i / 4) * 12));
  const ids = units.map(u => u.id);
  // old bug: form only stored pl.form and issued no orders
  Sim.step(S, [{ t: 'form', p: 0, v: 1, ids }]);
  assert(S.players[0].form === 1, 'form command stores Line');
  assert(units.every(u => u.order && u.order.t === 'move'), 'changing formation immediately issues move orders (fails on old code)');
  const dests = units.map(u => ({ x: u.order.x, y: u.order.y }));
  let minD = 1e9; for (let i = 0; i < dests.length; i++) for (let j = i + 1; j < dests.length; j++) minD = Math.min(minD, hyp(dests[i], dests[j]));
  assert(minD >= 28, 're-form slots are distinct (min gap ' + Math.round(minD) + ')');
  const xs = dests.map(s => s.x), ys = dests.map(s => s.y);
  const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys);
  // default heading is +x (hd=0), so Line is vertical: tight in x, spread in y
  assert(dy > dx * 2 && dy > 100, 'Line re-form is a long line, not a clump (dx=' + dx.toFixed(1) + ' dy=' + dy.toFixed(1) + ')');

  for (let i = 0; i < 2400 && units.some(u => u.order && Math.hypot(u.x - u.order.x, u.y - u.order.y) > 14); i++) Sim.step(S, []);
  const ax = units.map(u => u.x), ay = units.map(u => u.y);
  assert(Math.max(...ay) - Math.min(...ay) > 100 && Math.max(...ax) - Math.min(...ax) < 40, 'units arrive in a Line');

  // Box then Wedge then Column, via immediate re-form — shapes must be obvious, not clumps
  function formDests() {
    return units.map(u => u.order && (u.order.t === 'move' || u.order.t === 'amove') ? { x: u.order.x, y: u.order.y } : { x: u.x, y: u.y });
  }
  function waitArrive() {
    for (let i = 0; i < 2000 && units.some(u => u.order && Math.hypot(u.x - u.order.x, u.y - u.order.y) > 8); i++) Sim.step(S, []);
    for (let i = 0; i < 45; i++) Sim.step(S, []); // settle; must stay on slots
  }

  for (const u of units) { u.hd = u.aim = 0; u.order = null; u.path = null; }
  Sim.step(S, [{ t: 'form', p: 0, v: 0, ids }]);
  {
    const ds = formDests();
    const gx = buckets(ds.map(s => s.x)), gy = buckets(ds.map(s => s.y));
    assert(gx.length === 3 && gy.length === 3, 'Box of 8 is a 3-deep × 3-wide grid (rows=' + gx.length + ' cols=' + gy.length + ')');
    assert(evenGaps(gx, 40, 6) && evenGaps(gy, 40, 6), 'Box grid spacing is even');
    assert(gx.map(g => g.length).sort().join(',') === '2,3,3', 'Box back row is the short centred row (counts ' + gx.map(g => g.length).join(',') + ')');
  }
  waitArrive();
  {
    const gx = buckets(units.map(u => u.x), 14), gy = buckets(units.map(u => u.y), 14);
    assert(gx.length === 3 && gy.length === 3, 'units arrive on the Box grid (rows=' + gx.length + ' cols=' + gy.length + ')');
    const frozen = units.map(u => ({ x: u.x, y: u.y }));
    for (let i = 0; i < 90; i++) Sim.step(S, []);
    const drift = Math.max(...units.map((u, i) => hyp(u, frozen[i])));
    assert(drift < 2, 'arrived Box units stay on their slots (drift ' + drift.toFixed(2) + 'px)');
  }

  for (const u of units) { u.hd = u.aim = 0; u.order = null; u.path = null; }
  Sim.step(S, [{ t: 'form', p: 0, v: 2, ids }]);
  {
    const ds = formDests();
    const front = Math.max(...ds.map(s => s.x));
    const tip = ds.filter(s => Math.abs(s.x - front) < 8);
    assert(tip.length === 1, 'Wedge has a single point unit at the front');
    const arms = ds.filter(s => s !== tip[0] && Math.abs(s.x - front) > 8);
    const left = arms.filter(s => s.y < tip[0].y - 4).length, right = arms.filter(s => s.y > tip[0].y + 4).length;
    assert(left >= 3 && right >= 3, 'Wedge has even arms trailing back (L' + left + ' R' + right + ')');
    const depths = buckets(ds.map(s => s.x));
    assert(depths.length >= 3, 'Wedge has at least 3 ranks');
    assert(depths[depths.length - 1].length === 1, 'front rank is the single tip');
  }
  waitArrive();
  {
    const front = Math.max(...units.map(u => u.x));
    const tip = units.filter(u => Math.abs(u.x - front) < 8);
    assert(tip.length === 1, 'units arrive in a Wedge with one point at the front');
    const frozen = units.map(u => ({ x: u.x, y: u.y }));
    for (let i = 0; i < 90; i++) Sim.step(S, []);
    const drift = Math.max(...units.map((u, i) => hyp(u, frozen[i])));
    assert(drift < 2, 'arrived Wedge units stay on their slots (drift ' + drift.toFixed(2) + 'px)');
  }

  for (const u of units) { u.hd = u.aim = 0; u.order = null; u.path = null; }
  Sim.step(S, [{ t: 'form', p: 0, v: 3, ids }]);
  {
    const ds = formDests();
    const dxx = Math.max(...ds.map(s => s.x)) - Math.min(...ds.map(s => s.x));
    const dyy = Math.max(...ds.map(s => s.y)) - Math.min(...ds.map(s => s.y));
    assert(dxx > 100 && dyy < 12, 'Column is a clean single file (dx=' + dxx.toFixed(1) + ' dy=' + dyy.toFixed(1) + ')');
    assert(evenGaps(buckets(ds.map(s => s.x)), 40, 6), 'Column spacing is even');
  }
  waitArrive();
  {
    const dyy = Math.max(...units.map(u => u.y)) - Math.min(...units.map(u => u.y));
    assert(dyy < 14, 'units arrive in a single-file Column');
    const frozen = units.map(u => ({ x: u.x, y: u.y }));
    for (let i = 0; i < 90; i++) Sim.step(S, []);
    const drift = Math.max(...units.map((u, i) => hyp(u, frozen[i])));
    assert(drift < 2, 'arrived Column units stay on their slots (drift ' + drift.toFixed(2) + 'px)');
  }

  // Offset the whole formation around a blocker (the Commander) — same shape, just shifted
  {
    const cx = units.reduce((s, u) => s + u.x, 0) / units.length, cy = units.reduce((s, u) => s + u.y, 0) / units.length;
    com.x = com.px = cx; com.y = com.py = cy; com.order = null; com.path = null; com.park = null;
    for (const u of units) { u.hd = u.aim = 0; u.order = null; u.path = null; }
    Sim.step(S, [{ t: 'form', p: 0, v: 0, ids }]);
    const ds = formDests();
    assert(ds.every(s => hyp(s, com) >= com.r + 24), 'Box is offset as a whole around the Commander, not scattered over him');
    const gx = buckets(ds.map(s => s.x)), gy = buckets(ds.map(s => s.y));
    assert(gx.length === 3 && gy.length === 3 && evenGaps(gx, 40, 6) && evenGaps(gy, 40, 6), 'offset Box keeps a clean grid');
    // move commander back out of the way for later tests
    com.x = com.px = cx - 400; com.y = com.py = cy;
  }

  // move uses the current formation (Column)
  for (const u of units) { u.hd = u.aim = 0; u.order = null; u.path = null; }
  Sim.step(S, [{ t: 'form', p: 0, v: 3, ids }]);
  waitArrive();
  const gcx = units.reduce((s, u) => s + u.x, 0) / units.length, gcy = units.reduce((s, u) => s + u.y, 0) / units.length;
  const tx = Math.min(S.W - 200, gcx + 500), ty = gcy;
  Sim.step(S, [{ t: 'move', p: 0, ids, x: tx, y: ty }]);
  const mds = units.map(u => ({ x: u.order.x, y: u.order.y }));
  const mdx = Math.max(...mds.map(s => s.x)) - Math.min(...mds.map(s => s.x));
  const mdy = Math.max(...mds.map(s => s.y)) - Math.min(...mds.map(s => s.y));
  assert(mdx > 80 && mdy < 80, 'move keeps Column facing the destination (dx=' + mdx.toFixed(1) + ' dy=' + mdy.toFixed(1) + ')');

  // fight/amove also uses slots
  Sim.step(S, [{ t: 'move', p: 0, ids, x: tx + 80, y: ty, am: 1 }]);
  assert(units.every(u => u.order && (u.order.t === 'amove' || u.order.t === 'move')), 'fight uses per-unit formation slots');
  const ads = units.map(u => ({ x: u.order.x, y: u.order.y }));
  let mdA = 1e9; for (let i = 0; i < ads.length; i++) for (let j = i + 1; j < ads.length; j++) mdA = Math.min(mdA, hyp(ads[i], ads[j]));
  assert(mdA >= 28, 'fight slots are distinct');

  // patrol uses per-unit slots (old code sent everyone to the same point)
  for (const u of units) { u.hd = u.aim = 0; }
  Sim.step(S, [{ t: 'form', p: 0, v: 1, ids }]); // Line
  const px = Math.min(S.W - 200, com.x + 500), py = units.reduce((s, u) => s + u.y, 0) / units.length;
  Sim.step(S, [{ t: 'patrol', p: 0, ids, x: px, y: py }]);
  assert(units.every(u => u.order && u.order.t === 'patrol'), 'patrol orders issued');
  const bxs = units.map(u => u.order.bx), bys = units.map(u => u.order.by);
  const pdx = Math.max(...bxs) - Math.min(...bxs), pdy = Math.max(...bys) - Math.min(...bys);
  assert(pdy > 80 && pdx < 80, 'patrol Line uses different slot destinations (old code clumped them) (dx=' + pdx.toFixed(1) + ' dy=' + pdy.toFixed(1) + ')');
}

// ---------- 3) factory formation at rally ----------
{
  const S = Sim.createGame({ map: 'highlands', seed: 5, players: 2 });
  const p0 = S.players[0]; p0.m = p0.e = p0.capM = p0.capE = 50000;
  const com = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const f = addFactory(S, 0, 'botlab', com.x + 160, com.y);
  const rx = Math.max(200, Math.min(S.W - 200, f.x + 500)), ry = f.y;
  Sim.step(S, [{ t: 'rally', p: 0, id: f.id, x: rx, y: ry }]);
  Sim.step(S, [{ t: 'form', p: 0, v: 1, ids: [f.id] }]);
  assert(f.form === 1 && p0.form === 1, 'factory stores the chosen formation (and player default updates)');
  Sim.step(S, [{ t: 'queue', p: 0, id: f.id, u: 'grunt', n: 6 }]);
  const fresh = [];
  const seen = new Set();
  for (let i = 0; i < 9000 && fresh.length < 6; i++) {
    p0.m = p0.e = 50000; Sim.step(S, []);
    for (const e of S.ents) if (e.owner === 0 && e.type === 'grunt' && !seen.has(e.id) && e.order) {
      seen.add(e.id); fresh.push({ e, x: e.order.x, y: e.order.y });
    }
  }
  assert(fresh.length === 6, '6 factory units produced');
  const slots = fresh.map(s => ({ x: s.x, y: s.y }));
  assert(slots.every(s => hyp(s, { x: rx, y: ry }) < 220), 'rally slots sit around the rally point');
  let md = 1e9; for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) md = Math.min(md, hyp(slots[i], slots[j]));
  assert(md >= 28, 'factory rally slots are distinct (min gap ' + Math.round(md) + ')');
  const sdx = Math.max(...slots.map(s => s.x)) - Math.min(...slots.map(s => s.x));
  const sdy = Math.max(...slots.map(s => s.y)) - Math.min(...slots.map(s => s.y));
  assert(sdy > sdx * 1.4 && sdy > 80, 'factory Line is a line at the rally (dx=' + sdx.toFixed(1) + ' dy=' + sdy.toFixed(1) + ')');
  const raw = Sim.serialize(S);
  const L = Sim.deserialize(raw);
  const lf = L.ents.find(e => e.type === 'botlab' && e.owner === 0);
  assert(lf && lf.form === 1, 'factory formation survives save/load');
}

// ---------- 4) map sizes scale with player count ----------
{
  const expect = { 2: 4200, 3: 4920, 4: 5600, 5: 6320, 6: 7000 };
  assert(Maps.worldSize(2) === 4200 && Maps.worldSize(6) === 7000, 'worldSize table');
  const spots = {}, dmin = {};
  for (const n of [2, 3, 4, 5, 6]) {
    const m = Maps.genMap('highlands', n, 11);
    assert(m.W === expect[n] && m.H === expect[n], n + 'p map is ' + expect[n] + ' (got ' + m.W + ')');
    assert(m.W % 40 === 0, n + 'p size is a tile multiple');
    assert(m.starts.length === n, n + 'p has ' + n + ' starts');
    let d = 1e9;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) d = Math.min(d, hyp(m.starts[i], m.starts[j]));
    dmin[n] = Math.round(d);
    assert(d > 1800, n + 'p starts are well spread (min ' + dmin[n] + ')');
    spots[n] = m.spots.length;
    assert(m.spots.length >= 14 * n || m.spots.length >= 30, n + 'p has scaled metal spots (' + m.spots.length + ')');
    assert(m.vents.length >= 4, n + 'p has geothermal vents (' + m.vents.length + ')');
    const water = m.type.reduce((c, t) => c + (t === 1), 0);
    assert(water > 0, n + 'p has water tiles');
  }
  assert(spots[6] > spots[2], '6p has more metal spots than 2p (' + spots[6] + ' vs ' + spots[2] + ')');
  const tr = Maps.genMap('training', 2, 1);
  assert(tr.W === 1600 && tr.H === 1600, 'Training Yard stays 1600');
  const S2 = Sim.createGame({ map: 'highlands', seed: 1, players: 2 });
  assert(S2.W === 4200 && S2.cfg.world === 4200, 'new 2p game is 4200 and stores cfg.world');
  const S6 = Sim.createGame({ map: 'highlands', seed: 1, players: 6 });
  assert(S6.W === 7000 && S6.cfg.world === 7000, 'new 6p game is 7000');
  // never smaller than the old 2800 default (except training)
  for (const n of [2, 3, 4, 5, 6]) assert(Maps.worldSize(n) >= 2800, n + 'p is not smaller than the old default');

  // legacy saves without cfg.world stay on 2800 so old entities line up
  const old = Sim.createGame({ map: 'highlands', seed: 1, players: 2, world: 2800 });
  assert(old.W === 2800, 'explicit world:2800 still works');
  const blob = JSON.parse(Sim.serialize(old));
  delete blob.cfg.world;
  const loaded = Sim.deserialize(JSON.stringify(blob));
  assert(loaded.W === 2800, 'old saves without cfg.world stay 2800 (not regenerated at 4200)');
  const com0 = old.ents.find(e => e.type === 'commander' && e.owner === 0);
  const comL = loaded.ents.find(e => e.type === 'commander' && e.owner === 0);
  assert(Math.abs(com0.x - comL.x) < 1 && Math.abs(com0.y - comL.y) < 1, 'legacy commander stays on the old map');

  // spots beyond the old 1600 AI radius exist, and the scaled radius can reach them
  const start = S6.players[0];
  const sc = S6.W / 2800;
  const beyond = S6.spots.filter(s => hyp(s, { x: start.sx, y: start.sy }) > 1600);
  const reach = beyond.filter(s => hyp(s, { x: start.sx, y: start.sy }) < 1600 * sc);
  assert(beyond.length > 0, '6p has metal beyond the old 1600 AI search');
  assert(reach.length > 0, 'scaled AI radius reaches metal the old 1600 cap would miss');

  // lockstep: same commands, same hash on a 4p (5600) map
  const run = () => {
    const T = Sim.createGame({ map: 'highlands', seed: 9, players: 4 });
    const ids = T.ents.filter(e => e.owner === 0 && e.kind === 'unit').map(e => e.id);
    for (let i = 0; i < 500; i++) Sim.step(T, i === 20 ? [{ t: 'form', p: 0, v: 2, ids }, { t: 'move', p: 0, ids, x: T.W / 2, y: T.H / 2 }] : []);
    return Sim.hash(T);
  };
  assert(run() === run(), '4p 5600 lockstep hash is deterministic');

  // perf smoke at the largest size
  const t0 = Date.now();
  const P = Sim.createGame({ map: 'highlands', seed: 2, players: 6 });
  const genMs = Date.now() - t0;
  const t1 = Date.now();
  for (let i = 0; i < 180; i++) Sim.step(P, []);
  const stepMs = Date.now() - t1;
  assert(genMs < 8000, '6p 7000 map generates in ' + genMs + 'ms');
  assert(stepMs < 12000, '6p 7000 180 ticks in ' + stepMs + 'ms');
  const a = P.players[0], tx = Math.min(P.W - 80, a.sx + 900), ty = a.sy;
  const path = Sim.findPath(P, 'ground', a.sx, a.sy, tx, ty);
  assert(path && path.length, 'pathfinding works on a 7000 map');
  console.log('ok 6p perf gen=' + genMs + 'ms step180=' + stepMs + 'ms path=' + path.length);
}

// ---------- 5) How to Play ----------
{
  const rows = [];
  for (const sec of Tut.HELP) for (const r of sec[1]) rows.push(r);
  const has = re => rows.some(r => re.test(r[0] + ' ' + r[1]));
  assert(has(/explored ground|stays fully visible/i), 'How to Play covers persistent explored terrain');
  assert(has(/form up right away|rally point/i), 'How to Play covers immediate re-form and factory formations');
  assert(Tut.HELP.every(([, r]) => r.length >= 3), 'every How to Play category still has at least 3 rows');
}

console.log('v7.0.2 sim tests passed');

'use strict';
/* v5 checks: Ironworld metal map, tutorial steps, self-destruct wreck, reclaim-own refund. */
const Sim = require('../sim.js');
const Tut = require('../tutorial.js');

function fail(msg) { console.error('FAIL', msg); process.exit(1); }
const ok = msg => console.log('ok', msg);
const humans = [
  { color: 'red', ai: false, name: 'A' },
  { color: 'blue', ai: false, name: 'B' }
];
function game(map, extra) {
  return Sim.createGame(Object.assign({ map, seed: 7, practice: true, players: humans }, extra || {}));
}
function cmdOf(S, p) { return S.ents.find(e => e.owner === p && e.type === 'commander' && !e.dead); }
function stepUntil(S, pred, max) {
  for (let i = 0; i < max; i++) { Sim.step(S, []); if (pred()) return S.tick; }
  return -1;
}

// ---- Ironworld ----
const def = Sim.Maps.MAPS.find(m => m.id === 'ironworld');
if (!def || def.theme !== 'metal') fail('Ironworld missing from map list');
const iron = game('ironworld');
if (!iron.map.metalGround || iron.map.groundMetal !== 1) fail('Ironworld ground metal');
if (iron.map.theme !== 'metal') fail('Ironworld theme');
let water = 0, cliff = 0;
for (let i = 0; i < iron.map.type.length; i++) { if (iron.map.type[i] === 1) water++; else if (iron.map.type[i] === 2) cliff++; }
if (water) fail('Ironworld has water ' + water);
if (iron.feats.some(f => f.k === 'tree')) fail('Ironworld has trees');
const wrecks = iron.feats.filter(f => f.k === 'wreck').length;
if (wrecks < 40) fail('Ironworld wrecks ' + wrecks);
ok('ironworld metal plating, no water/trees, wrecks ' + wrecks);

function offSpot(S) {
  const ts = S.map.ts;
  for (let y = ts * 3; y < S.H - ts * 3; y += ts) {
    for (let x = ts * 3; x < S.W - ts * 3; x += ts) {
      if (S.spots.some(s => Math.hypot(s.x - x, s.y - y) < 160)) continue;
      if (S.vents.some(s => Math.hypot(s.x - x, s.y - y) < 160)) continue;
      const site = Sim.siteFor(S, 'extractor', x, y);
      if (!site || S.spots.some(s => s.x === site.x && s.y === site.y)) continue;
      if (Sim.canPlace(S, 'extractor', site.x, site.y)) return site;
    }
  }
  return null;
}
const bare = offSpot(iron);
if (!bare) fail('no off-spot extractor site on Ironworld');
const spot = iron.spots.find(s => Sim.canPlace(iron, 'extractor', s.x, s.y));
if (!spot) fail('no deposit site');
const high = game('highlands');
if (Sim.canPlace(high, 'extractor', bare.x, bare.y)) fail('highlands allowed an off-spot extractor');
ok('extractors build off-spot only on Ironworld');

const c0 = cmdOf(iron, 0);
Sim.apply(iron, { t: 'build', p: 0, id: c0.id, b: 'extractor', x: bare.x, y: bare.y });
if (stepUntil(iron, () => iron.ents.some(e => e.type === 'extractor' && e.done && e.owner === 0 && e.x === bare.x && e.y === bare.y), 8000) < 0) fail('off-spot extractor never finished');
Sim.step(iron, []);
const incOff = iron.players[0].im;
if (Math.abs(incOff - 2) > 0.05) fail('off-spot metal income ' + incOff + ' (want commander 1 + ground 1)');
ok('off-spot extractor makes 1.0 metal');

const iron2 = game('ironworld', { seed: 11 });
const c1 = cmdOf(iron2, 0);
const dep = iron2.spots.find(s => Sim.canPlace(iron2, 'extractor', s.x, s.y));
Sim.apply(iron2, { t: 'build', p: 0, id: c1.id, b: 'extractor', x: dep.x, y: dep.y });
if (stepUntil(iron2, () => iron2.ents.some(e => e.type === 'extractor' && e.done && e.owner === 0), 8000) < 0) fail('deposit extractor never finished');
Sim.step(iron2, []);
const incOn = iron2.players[0].im;
if (Math.abs(incOn - 3) > 0.05) fail('deposit metal income ' + incOn + ' (want commander 1 + deposit 2)');
ok('deposit extractor makes 2.0 metal');

// AI falls back to bare metal once every deposit is blocked
const iron3 = game('ironworld', { seed: 5, players: [{ color: 'red', ai: true, name: 'AI' }, { color: 'blue', ai: false, name: 'B' }] });
for (const s of iron3.spots) {
  const ts = iron3.map.ts, fp = 2;
  const tx0 = Math.round(s.x / ts - fp / 2), ty0 = Math.round(s.y / ts - fp / 2);
  for (let j = 0; j < fp; j++) for (let i = 0; i < fp; i++) {
    const tx = tx0 + i, ty = ty0 + j;
    if (tx >= 0 && ty >= 0 && tx < iron3.map.tw && ty < iron3.map.th) iron3.occ[ty * iron3.map.tw + tx] = 1;
  }
}
if (stepUntil(iron3, () => iron3.ents.some(e => e.type === 'extractor' && e.owner === 0 && !iron3.spots.some(s => s.x === e.x && s.y === e.y)), 4000) < 0) fail('AI did not place an off-spot extractor');
ok('AI places a mex off-spot when deposits are taken');

// ---- tutorial ----
if (!Array.isArray(Tut.STEPS) || Tut.STEPS.length !== 8) fail('tutorial steps ' + (Tut.STEPS && Tut.STEPS.length));
const ids = Tut.STEPS.map(s => s.id).join(',');
if (ids !== 'move,mex,energy,factory,queue,fight,reclaim,tips') fail('tutorial ids ' + ids);
const yard = Sim.Maps.genMap('training', 2, 1);
if (yard.W !== 1600 || yard.id !== 'training') fail('training yard size');
if (!yard.feats.some(f => f.k === 'wreck')) fail('training yard has no wreck');
const tg = game('training');
const tc = cmdOf(tg, 0);
if (Tut.check(0, { S: tg, me: 0, sel: [tc.id] })) fail('move step passed before a move');
tc.order = { t: 'move', x: tc.x + 80, y: tc.y };
if (!Tut.check(0, { S: tg, me: 0, sel: [tc.id] })) fail('move step did not pass');
if (Tut.check(7, { S: tg, me: 0, sel: [tc.id] })) fail('tips step should not auto-complete');
ok('tutorial 8 steps + training yard');

// ---- self-destruct ----
const sd = game('highlands');
const sc = cmdOf(sd, 0);
const sx = sc.x, sy = sc.y;
Sim.apply(sd, { t: 'sd', p: 0, ids: [sc.id] });
if (sc.sd !== sd.tick + 150) fail('countdown ' + sc.sd);
Sim.apply(sd, { t: 'sd', p: 0, ids: [sc.id] });
if (sc.sd) fail('second SELF-D did not cancel');
Sim.apply(sd, { t: 'sd', p: 0, ids: [sc.id] });
const due = sc.sd;
Sim.step(sd, []);
if (sc.dead) fail('died on the first tick');
if (stepUntil(sd, () => sc.dead || !sd.byId.has(sc.id), 200) < 0) fail('self-destruct never fired');
if (sd.tick !== due) fail('blew at tick ' + sd.tick + ' expected ' + due);
if (!sd.feats.some(f => f.k === 'wreck' && Math.hypot(f.x - sx, f.y - sy) < 40)) fail('self-destruct left no wreck');
ok('self-destruct 5s countdown, cancel, wreck');

// ---- reclaim own building ----
const rc = game('highlands');
const rb = cmdOf(rc, 0);
const windSite = Sim.siteFor(rc, 'wind', rb.x + 80, rb.y);
if (!windSite || !Sim.canPlace(rc, 'wind', windSite.x, windSite.y)) fail('no wind site');
rb.x = rb.px = windSite.x; rb.y = rb.py = windSite.y;
Sim.apply(rc, { t: 'build', p: 0, id: rb.id, b: 'wind', x: windSite.x, y: windSite.y });
const wind = rc.ents.find(e => e.type === 'wind' && e.owner === 0);
if (!wind) fail('wind was not started');
const foot = Sim.tileAt(rc, rb.x, rb.y);
if (foot >= 0 && rc.occ[foot] === wind.id) fail('builder left standing inside the footprint');
if (stepUntil(rc, () => wind.done, 8000) < 0) fail('wind never finished');
wind.hp = wind.maxhp / 2;
const before = rc.players[0].m;
const wreckBefore = rc.feats.filter(f => f.t === 'wind').length;
Sim.apply(rc, { t: 'reclaim', p: 0, ids: [rb.id], target: wind.id });
if (!rb.order || rb.order.t !== 'reclaim' || rb.order.bid !== wind.id) fail('reclaim order');
if (stepUntil(rc, () => wind.dead || !rc.byId.has(wind.id), 8000) < 0) fail('reclaim never finished');
const refund = rc.players[0].m - before;
const cost = Sim.DEFS.wind.cost[0];
if (refund < cost * 0.35 || refund > cost * 0.75) fail('health-scaled refund ' + refund + ' for half of ' + cost);
if (rc.feats.filter(f => f.t === 'wind').length !== wreckBefore) fail('reclaiming own building left a wreck');
ok('reclaim own building refunded ' + refund.toFixed(1) + 'm and left no wreck');

console.log('v5-test pass');

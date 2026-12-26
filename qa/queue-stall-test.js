
'use strict';
/* Commander build queue: after finishing one queued building, the commander must not stall
   forever on the next queued site when that site is across water (shore sliding resets the
   old integer-position stall check). It should either build the reachable queued sites or
   skip an unreachable one and continue the queue. */
const Sim = require('../sim.js');

function scenario() {
  const S = Sim.createGame({ map: 'spineshoals', seed: 1, players: [{ color: Sim.COLORS[0].id }, { color: Sim.COLORS[1].id, ai: true, passive: true }] });
  const cm = S.ents.find(e => e.type === 'commander' && e.owner === 0);
  let rng = 1 * 224737 + 91;
  const rnd = () => { rng = (rng * 1103515245 + 12345) & 0x7fffffff; return rng / 0x7fffffff; };
  if (rnd() < 0.5) Sim.step(S, [{ t: 'move', p: 0, ids: [cm.id], x: cm.x + (rnd() - 0.5) * 500, y: cm.y + (rnd() - 0.5) * 500 }]);
  const D = Sim.DEFS;
  const types = ['extractor', 'solar', 'wind', 'mstore', 'radar', 'llt', 'vehfac', 'botlab', 'converter', 'estore', 'airplant'];
  let placed = 0, tries = 0;
  while (placed < 7 && tries < 120) {
    tries++;
    const b = rnd() < 0.55 ? 'extractor' : types[Math.floor(rnd() * types.length)];
    let x, y;
    if (D[b].spot === 'metal' && !S.map.metalGround && S.spots.length) { const s = S.spots[Math.floor(rnd() * S.spots.length)]; x = s.x; y = s.y; }
    else { x = cm.x + (rnd() - 0.5) * 2200; y = cm.y + (rnd() - 0.5) * 2200; }
    const s = Sim.siteFor(S, b, x, y);
    if (!s || !Sim.canPlace(S, b, s.x, s.y)) continue;
    Sim.step(S, [{ t: 'build', p: 0, id: cm.id, b, x, y, qd: 1 }]);
    placed++;
  }
  return { S, cm };
}

const { S, cm } = scenario();
let firstDoneTick = -1;
let stalled = null;
let anchor = null, still = 0;
for (let i = 0; i < 30 * 150; i++) {
  S.players[0].m = Math.max(S.players[0].m, 5000);
  S.players[0].e = Math.max(S.players[0].e, 5000);
  Sim.step(S, []);
  const done = S.ents.filter(e => e.owner === 0 && e.kind === 'building' && e.done).length;
  if (done >= 1 && firstDoneTick < 0) firstDoneTick = S.tick;
  const pending = ((cm.q && cm.q.length) || 0) + (cm.order && cm.order.t === 'site' ? 1 : 0);
  const building = cm.order && cm.order.t === 'build' && (() => { const b = S.byId.get(cm.order.id); return b && !b.done; })();
  if (firstDoneTick > 0 && pending > 0 && !building) {
    if (!anchor) anchor = { x: cm.x, y: cm.y, pending };
    if (Math.hypot(cm.x - anchor.x, cm.y - anchor.y) < 36 && pending >= anchor.pending) still++;
    else { still = 0; anchor = { x: cm.x, y: cm.y, pending }; }
    if (still > 30 * 35) {
      stalled = { tick: S.tick, order: cm.order, q: (cm.q || []).length, x: Math.round(cm.x), y: Math.round(cm.y), done };
      break;
    }
  } else { still = 0; anchor = null; }
  if (firstDoneTick > 0 && pending === 0 && !(cm.order && cm.order.t === 'build')) break;
}
if (stalled) {
  console.error('FAIL: commander stalled after finishing a queued building while later queued sites remained', JSON.stringify(stalled));
  process.exit(1);
}
const done = S.ents.filter(e => e.owner === 0 && e.kind === 'building' && e.done).length;
const pending = ((cm.q && cm.q.length) || 0) + (cm.order && cm.order.t === 'site' ? 1 : 0);
if (firstDoneTick < 0) { console.error('FAIL: first queued building never finished'); process.exit(1); }
if (pending > 0) { console.error('FAIL: queue still pending at end', pending, cm.order); process.exit(1); }
console.log('PASS queue continues after first build', { firstDoneTick, done, tick: S.tick, order: cm.order && cm.order.t });

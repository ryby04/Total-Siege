'use strict';
/* Plain names, stalled orders, elimination blast, shared resources, map sizes, cosmetics, IP scrub. */
const fs = require('fs');
const path = require('path');
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } };
const Sim = require('../sim.js');
const Fog = require('../fog.js');
const Maps = require('../maps.js');
const Cos = require('../cosmetics.js');
const D = Sim.DEFS;
const ROOT = path.join(__dirname, '..');

const codenames = ['Dart', 'Bulwark', 'Titan', 'Howler', 'Skyward', 'Mason', 'Grunt', 'Lancer', 'Rivet', 'Wader', 'Skimmer', 'Riptide', 'Hawk', 'Thunderhead', 'Pelican', 'Kestrel', 'Peregrine', 'Corsair', 'Eel', 'Tender', 'Fuse', 'Ford', 'Vanguard', 'Longhorn', 'Ward', 'Foreman', 'Sentinel', 'Stormer', 'Smith', 'Raptor', 'Hailstorm', 'Osprey', 'Breaker', 'Tidewright', 'Ironwake', 'Nightfin', 'Shipwright', 'Sentry Laser', 'Bastion Cannon', 'Flak Spire', 'Harpoon Battery', 'Longreach Cannon', 'Jammer Mast', 'Sunfall Silo', 'Umbrella Shield', 'Stakes'];
for (const d of Object.values(D)) assert(!codenames.includes(d.name), 'plain name required, still ' + d.name);
assert(D.grunt.name === 'Light Laser Bot' && D.bulwark.name === 'Medium Tank' && D.thunder.name === 'Bomber' && D.hawk.name === 'Fighter', 'role-based names');
assert(D.rivet.name === 'Construction Bot' && D.extractor.name === 'Metal Extractor' && D.botlab.name === 'Bot Factory', 'builder and factory names');
assert(D.llt.name === 'Light Laser Tower' && D.stakes.name === 'Barrier Posts' && D.nuke.name === 'Missile Silo', 'building names');
assert(Sim.isFighter('hawk') && Sim.isFighter('raptor') && !Sim.isFighter('thunder') && !Sim.isFighter('kestrel'), 'fighters are anti-air aircraft only');
assert(Sim.isBuilderUnit('mason') && !Sim.isArmyUnit('mason') && Sim.isArmyUnit('grunt') && !Sim.isArmyUnit('hawk') && !Sim.isArmyUnit('corsair'), 'army filter excludes builders, aircraft, and ships');

// stalled move queue: no progress, then the next order is taken
{
  const S = Sim.createGame({ map: 'highlands', seed: 3, world: 2800, players: [{ color: 'blue', ai: false, name: 'A' }, { color: 'red', ai: false, name: 'B' }] });
  S.players.forEach(p => { p.ai = false; });
  const g = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const sp = D.commander.speed;
  D.commander.speed = 0;
  const x2 = Math.min(S.W - 40, g.x + 180);
  Sim.step(S, [{ t: 'move', p: 0, ids: [g.id], x: g.x + 400, y: g.y }]);
  Sim.step(S, [{ t: 'move', p: 0, ids: [g.id], x: x2, y: g.y, qd: 1 }]);
  assert(g.order && g.q && g.q.length === 1, 'first move is active and the second is queued');
  for (let i = 0; i < 360; i++) Sim.step(S, []);
  D.commander.speed = sp;
  assert(g.order && Math.abs(g.order.x - x2) < 2, 'stalled order skipped to the queued move, got ' + JSON.stringify(g.order));
}

// a builder standing on the job is not treated as stalled
{
  const S = Sim.createGame({ map: 'highlands', seed: 4, world: 2800, players: [{ color: 'blue', ai: false }, { color: 'red', ai: false }] });
  const c = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const b = { id: 900, type: 'solar', owner: 0, kind: 'building', cls: 'bld', x: c.x + 20, y: c.y, px: c.x + 20, py: c.y, r: 37, hp: 20, maxhp: 620, hd: 0, aim: 0, cds: [], order: null, path: null, done: false, prog: 0.2, nano: 0, dead: false };
  S.ents.push(b); S.byId.set(b.id, b);
  c.order = { t: 'build', id: b.id };
  c.q = [{ t: 'move', x: c.x + 200, y: c.y }];
  S.players[0].m = 0; S.players[0].e = 0;
  const bt = D.solar.bt; D.solar.bt = 1e9;
  for (let i = 0; i < 400; i++) Sim.step(S, []);
  D.solar.bt = bt;
  assert(c.order && c.order.t === 'build' && c.order.id === b.id, 'in-range construction is not skipped while resources are stalled');
}

// commander death is a wide blast plus an elimination event; a distant unit survives in annihilation
{
  const S = Sim.createGame({ map: 'highlands', seed: 5, world: 2800, endMode: 'anni', players: [{ color: 'blue', ai: false, name: 'Blue' }, { color: 'red', ai: false, name: 'Red' }] });
  const c = S.ents.find(e => e.owner === 0 && e.type === 'commander');
  const near = { id: 901, type: 'grunt', owner: 1, kind: 'unit', cls: 'bot', x: c.x + 80, y: c.y, px: c.x + 80, py: c.y, r: 9, hp: 320, maxhp: 320, hd: 0, aim: 0, cds: [0], order: null, path: null, done: true, prog: 1, nano: 0, dead: false, fire: 2, stance: 1, xp: 0, rank: 0 };
  const far = { id: 902, type: 'grunt', owner: 0, kind: 'unit', cls: 'bot', x: c.x + 900, y: c.y, px: c.x + 900, py: c.y, r: 9, hp: 320, maxhp: 320, hd: 0, aim: 0, cds: [0], order: null, path: null, done: true, prog: 1, nano: 0, dead: false, fire: 2, stance: 1, xp: 0, rank: 0 };
  S.ents.push(near, far); S.byId.set(near.id, near); S.byId.set(far.id, far);
  c.hp = 0;
  Sim.step(S, []);
  assert(!S.byId.get(near.id), 'nearby enemy is wiped by the commander explosion');
  assert(S.byId.get(far.id) && S.byId.get(far.id).hp > 0, 'a distant unit survives the blast');
  assert(S.players[0].alive, 'annihilation does not eliminate a player who still has a unit');
  assert(S.fx.some(f => f.k === 'cmdnuke'), 'commander death emits the explosion event');
  far.hp = 0;
  Sim.step(S, []);
  assert(!S.players[0].alive && S.fx.some(f => f.k === 'elim' && f.o === 0), 'losing the last unit eliminates the player');
}

// metal and energy can be sent to a teammate, not to an enemy
{
  const S = Sim.createGame({ map: 'training', seed: 1, players: [
    { color: 'blue', team: 1, ai: false, name: 'A' },
    { color: 'red', team: 1, ai: false, name: 'B' },
    { color: 'yellow', team: 2, ai: false, name: 'C' }
  ] });
  S.players[0].m = 800; S.players[0].e = 3000; S.players[0].capM = 5000; S.players[0].capE = 8000;
  S.players[1].capM = 5000; S.players[1].capE = 8000;
  const before = S.players[1].m;
  Sim.apply(S, { t: 'share', p: 0, to: 1, m: 500, e: 1000 });
  assert(S.players[0].m === 300 && S.players[1].m === before + 500 && S.players[1].e >= 1000, 'teammate received metal and energy');
  const enemyM = S.players[2].m;
  Sim.apply(S, { t: 'share', p: 0, to: 2, m: 200, e: 0 });
  assert(S.players[2].m === enemyM && S.players[0].m === 300, 'enemy does not receive resources');
  const F = Fog.update(S, 0, null);
  const ally = S.ents.find(e => e.owner === 1 && e.type === 'commander');
  assert(F.vis[Sim.tileAt(S, ally.x, ally.y)], 'teammate sight is shared');
}

// map sizes
assert(Maps.worldSize(2) === 4200 && Maps.worldSize(6) === 7000, 'medium scale is unchanged');
assert(Maps.worldSize(4, 'large') > Maps.worldSize(4) && Maps.worldSize(6, 'huge') > Maps.worldSize(6, 'large'), 'large and huge add room');
{
  const S = Sim.createGame({ map: 'highlands', seed: 8, size: 'huge', players: [0, 1, 2, 3].map(i => ({ color: Sim.COLORS[i].id, ai: i > 0 })) });
  assert(S.W === Maps.worldSize(4, 'huge') && S.W % 40 === 0, 'huge 4p map is the huge size, got ' + S.W);
  const med = Maps.genMap('highlands', 4, 8, { size: 'medium' });
  const huge = Maps.genMap('highlands', 4, 8, { size: 'huge' });
  assert(huge.spots.length >= med.spots.length, 'larger maps keep at least as many metal deposits');
}

// cosmetics are not power, and the family code unlocks the catalog
{
  Cos.reset();
  const packs = Cos.packs();
  assert(packs.length >= 16 && packs.every(p => p.cosmetic && p.price >= 0.99 && p.price <= 1.99), 'catalog is cosmetic and priced in range');
  assert(!Cos.owns('paint-desert'), 'nothing is owned at the start');
  const bad = Cos.redeem('nope');
  assert(!bad.ok && !Cos.owns('paint-desert'), 'a wrong code does not unlock');
  const ok = Cos.redeem('TS-FAMILY-7K2');
  assert(ok.ok && packs.every(p => Cos.owns(p.id)), 'family code unlocks every cosmetic');
  assert(Cos.equip('paint-desert') && Cos.look().paint === 'desert', 'equipped paint is recorded');
  Cos.reset();
}

// third-party names are gone from the tree (needles are built so this file does not contain them)
{
  const words = [
    [84, 111, 116, 97, 108, 32, 65, 110, 110, 105, 104, 105, 108, 97, 116, 105, 111, 110],
    [67, 97, 118, 101, 100, 111, 103],
    [75, 98, 111, 116],
    [107, 98, 111, 116],
    [68, 45, 71, 117, 110],
    [72, 101, 97, 114, 116, 108, 97, 110, 100],
    [99, 111, 114, 101, 112, 114, 105, 109, 101]
  ].map(a => String.fromCharCode.apply(null, a));
  const singles = [[84, 65], [65, 82, 77], [67, 79, 82, 69]].map(a => String.fromCharCode.apply(null, a));
  const skip = new Set(['node_modules', '.git', 'qa']);
  const hits = [];
  function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      if (skip.has(name)) continue;
      const fp = path.join(dir, name);
      const st = fs.statSync(fp);
      if (st.isDirectory()) walk(fp);
      else if (/\.(js|md|html|json|css|txt|svg)$/.test(name)) {
        const text = fs.readFileSync(fp, 'utf8');
        for (const w of words) if (text.includes(w)) hits.push(path.relative(ROOT, fp) + ' ' + w);
        for (const w of singles) {
          const re = new RegExp('\\b' + w + '\\b');
          if (re.test(text)) hits.push(path.relative(ROOT, fp) + ' ' + w);
        }
      }
    }
  }
  walk(ROOT);
  // qa is skipped above; scan it except this file
  const qa = path.join(ROOT, 'qa');
  for (const name of fs.readdirSync(qa)) {
    if (name === 'v80-test.js') continue;
    if (!/\.(js|md|html|json)$/.test(name)) continue;
    const text = fs.readFileSync(path.join(qa, name), 'utf8');
    for (const w of words) if (text.includes(w)) hits.push('qa/' + name + ' ' + w);
    for (const w of singles) if (new RegExp('\\b' + w + '\\b').test(text)) hits.push('qa/' + name + ' ' + w);
  }
  assert(!hits.length, 'third-party names remain:\n' + hits.join('\n'));
}

console.log('v80-test ok');

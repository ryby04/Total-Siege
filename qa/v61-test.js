'use strict';
/* v6.1 Field Guide: every definition has an entry, and every listed stat matches Sim.DEFS. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js');
const Codex = require('../codex.js');
const Tut = require('../tutorial.js');
const D = Sim.DEFS;
const ids = Object.keys(D);
const entries = Codex.all();
const byId = Object.fromEntries(entries.map(e => [e.id, e]));

assert(ids.length >= 40, 'definitions present (' + ids.length + ')');
assert(entries.length === ids.length, 'one entry per definition (' + entries.length + ' vs ' + ids.length + ')');
for (const id of ids) {
  const d = D[id], e = byId[id];
  assert(!!e, 'entry exists for ' + id);
  assert(e.name === d.name, id + ' name matches');
  assert(e.kind === d.kind, id + ' kind matches');
  assert(e.costM === d.cost[0] && e.costE === d.cost[1], id + ' cost matches ' + d.cost);
  assert(e.bt === d.bt, id + ' build time matches ' + d.bt);
  assert(e.hp === d.hp, id + ' HP matches ' + d.hp);
  assert(e.sight === d.sight, id + ' sight matches');
  assert((e.speed || 0) === (d.speed || 0), id + ' speed matches');
  assert((e.radar || 0) === (d.radar || 0), id + ' radar matches');
  assert((e.sonar || 0) === (d.sonar || 0), id + ' sonar matches');
  assert((e.jam || 0) === (d.jam || 0), id + ' jam matches');
  assert((e.worker || 0) === (d.W || 0), id + ' build power matches');
  const dw = d.weapons || [], ew = e.weapons || [];
  assert(ew.length === dw.length, id + ' weapon count matches');
  dw.forEach((w, i) => {
    assert(ew[i].type === w.type && ew[i].dmg === w.dmg && ew[i].range === w.range && ew[i].rate === w.rate && (ew[i].aoe || 0) === (w.aoe || 0),
      id + ' weapon ' + i + ' matches');
  });
  if (d.makes) assert(e.makes.join() === d.makes.join(), id + ' factory roster matches');
  if (d.stock) {
    assert(e.stock && e.stock.costM === d.stock.cost[0] && e.stock.costE === d.stock.cost[1] && e.stock.bt === d.stock.bt && e.stock.max === d.stock.max,
      id + ' stock matches');
  }
  if (d.energy) assert(e.energy === d.energy, id + ' energy income matches');
  if (d.metal) assert(e.metal === d.metal, id + ' metal income matches');
  if (d.mstore) assert(e.mstore === d.mstore, id + ' metal storage matches');
  if (d.estore) assert(e.estore === d.estore, id + ' energy storage matches');
}

const units = entries.filter(e => e.group === 'units');
const blds = entries.filter(e => e.group === 'buildings');
assert(units.every(e => e.kind === 'unit') && blds.every(e => e.kind === 'building'), 'Units / Buildings split follows kind');
assert(units.length + blds.length === entries.length, 'every entry is a unit or a building');
const cats = [...new Set(entries.map(e => e.cat))].sort();
assert(cats.includes('factories') && cats.includes('economy') && cats.includes('defense') && cats.includes('builders') && cats.includes('land') && cats.includes('air') && cats.includes('sea') && cats.includes('commanders'),
  'expected categories present: ' + cats.join(', '));

// factories list every unit they train, and every trained unit points back
for (const e of entries.filter(e => e.makes.length)) {
  for (const id of e.makes) assert(byId[id] && byId[id].builtBy.list.some(f => f.id === e.id), e.id + ' trains ' + id + ', and ' + id + ' lists that factory');
}
assert(byId.commander.builtBy.list.length === 0, 'Commander is not trained at a factory');
assert(byId.fusion.builtBy.text.includes('advanced') && !byId.extractor.builtBy.text.includes('cannot build'), 'advanced vs basic builders distinguished');

// no made-up combat domains: vs lines only appear when weapons/specials justify them
const hawk = byId.hawk;
assert(hawk.vs.strong.some(s => /aircraft/i.test(s)) && hawk.vs.weak.some(s => /ground/i.test(s)), 'Hawk (AA only) is strong vs air and cannot hit ground');
const dart = byId.dart;
assert(dart.vs.weak.some(s => /aircraft/i.test(s)), 'Dart (ground weapon) cannot hit aircraft');

assert(Tut.HELP.some(([c]) => c === 'Field Guide'), 'How to Play mentions the Field Guide');
assert(/FIELD GUIDE/.test(Tut.STEPS.find(s => s.id === 'tips').body), 'tutorial tips mention the Field Guide');

const counts = {};
entries.forEach(e => { counts[e.catLabel] = (counts[e.catLabel] || 0) + 1; });
console.log('Field Guide coverage: ' + entries.length + ' entries — ' + units.length + ' units, ' + blds.length + ' buildings');
console.log('categories: ' + Object.entries(counts).map(([k, n]) => k + ' ' + n).join(', '));
console.log('v6.1 codex tests passed');

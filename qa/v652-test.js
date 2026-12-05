'use strict';
/* v6.5.2: SELECT categories are exclusive movement classes; no aircraft in Army. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js');
const Tut = require('../tutorial.js');
const D = Sim.DEFS;

const types = Object.keys(D).filter(k => D[k].kind === 'unit');
assert(types.length >= 21, 'audit all unit types (got ' + types.length + ')');

const CAT_LABEL = { air: 'AIR', bots: 'BOTS', vehicles: 'VEHICLES', hover: 'HOVER', naval: 'NAVAL', commander: 'COMMANDER' };
const EXPECT = {
  commander: 'commander',
  dart: 'vehicles', bulwark: 'vehicles', titan: 'vehicles', howler: 'vehicles', flak: 'vehicles', mason: 'vehicles',
  grunt: 'bots', lancer: 'bots', rivet: 'bots',
  wader: 'hover', skimmer: 'hover', riptide: 'hover',
  hawk: 'air', thunder: 'air', pelican: 'air', kestrel: 'air', peregrine: 'air',
  corsair: 'naval', eel: 'naval', tender: 'naval',
  fuse: 'bots', ford: 'vehicles', vanguard: 'vehicles', longhorn: 'vehicles', ward: 'vehicles', foreman: 'vehicles',
  sentinel: 'bots', stormer: 'bots', smith: 'bots',
  raptor: 'air', hailstorm: 'air', osprey: 'air',
  breaker: 'hover', tidewright: 'hover',
  ironwake: 'naval', nightfin: 'naval', shipwright: 'naval'
};

const seen = {};
const table = [];
const fail = [];
for (const typ of types) {
  const cat = Sim.selCategory(typ);
  if (!cat || !CAT_LABEL[cat]) fail.push(typ + ' unmapped (cls=' + D[typ].cls + ' move=' + D[typ].move + ')');
  else if (EXPECT[typ] !== cat) fail.push(typ + ' expected ' + EXPECT[typ] + ', got ' + cat);
  else if (seen[typ]) fail.push(typ + ' classified more than once');
  seen[typ] = cat;
  table.push(typ + ' → ' + CAT_LABEL[cat] + ' (cls=' + D[typ].cls + ', move=' + D[typ].move + ')');
}
assert(!fail.length && Object.keys(seen).length === types.length, 'each unit type maps to exactly one category' + (fail.length ? ': ' + fail.join('; ') : ''));

// no type in two categories (selCategory is a single value; also cross-check class sets are disjoint)
const sets = {};
for (const typ of types) {
  const c = Sim.selCategory(typ);
  (sets[c] || (sets[c] = [])).push(typ);
}
const cats = Object.keys(sets);
const overlaps = [];
for (let i = 0; i < cats.length; i++) for (let j = i + 1; j < cats.length; j++) {
  const overlap = sets[cats[i]].filter(t => sets[cats[j]].includes(t));
  if (overlap.length) overlaps.push(cats[i] + '/' + cats[j] + ': ' + overlap.join(','));
}
assert(!overlaps.length, 'categories are disjoint' + (overlaps.length ? ' — overlap ' + overlaps.join('; ') : ''));

for (const typ of sets.air) {
  assert(D[typ].cls === 'air' && D[typ].move === 'air', 'AIR must only hold aircraft: ' + typ);
  assert(!Sim.isArmyUnit(typ), typ + ' is aircraft and must not be in the ARMY / hold-SELECT set');
}
for (const typ of sets.vehicles) assert(D[typ].cls === 'veh' && (D[typ].move === 'ground' || D[typ].move === 'amph'), 'VEHICLES must only hold tracked/wheeled/amphibious vehicles: ' + typ);
for (const typ of sets.bots) assert(D[typ].cls === 'bot' && D[typ].move === 'ground', 'BOTS must only hold legged bots: ' + typ);
for (const typ of sets.hover) assert(D[typ].cls === 'hover' && D[typ].move === 'hover', 'HOVER must only hold hovercraft: ' + typ);
for (const typ of sets.naval) assert(D[typ].cls === 'ship' || D[typ].cls === 'sub' || D[typ].move === 'ship', 'NAVAL must only hold ships/subs: ' + typ);

const airSet = new Set(sets.air);
const groundish = types.filter(t => Sim.selCategory(t) === 'vehicles' || Sim.selCategory(t) === 'bots' || Sim.selCategory(t) === 'commander' || Sim.selCategory(t) === 'hover' || Sim.selCategory(t) === 'naval');
for (const typ of groundish) assert(!airSet.has(typ), typ + ' must not also be AIR');

const army = types.filter(t => Sim.isArmyUnit(t));
assert(army.length && army.every(t => Sim.selCategory(t) === 'vehicles' || Sim.selCategory(t) === 'bots'), 'ARMY is combat vehicles and bots only');
assert(!army.includes('hawk') && !army.includes('thunder') && !army.includes('pelican') && !army.includes('peregrine') && !army.includes('kestrel'), 'no aircraft in ARMY');
assert(!army.includes('mason') && !army.includes('rivet') && !army.includes('foreman') && !army.includes('smith'), 'builders stay out of the ARMY shortcut');
assert(army.includes('dart') && army.includes('grunt') && army.includes('bulwark') && army.includes('vanguard') && army.includes('sentinel') && army.includes('ford') && army.includes('fuse'), 'land combat vehicles and bots stay in ARMY');

const rows = [];
for (const sec of Tut.HELP) for (const r of sec[1]) rows.push(r);
assert(rows.some(r => /VEHICLES/i.test(r[1]) && /BOTS/i.test(r[1]) && /AIR/i.test(r[1]) && /not mixed|not aircraft|stay under AIR/i.test(r[1])), 'How to Play describes exclusive SELECT categories');
assert(/not aircraft/i.test(Tut.STEPS.find(s => s.id === 'fight').body), 'tutorial attack step says ARMY does not include aircraft');

console.log('category list:');
table.forEach(l => console.log('  ' + l));
console.log('v6.5.2 sim tests passed');

'use strict';
/* v9.0 (FRI-139): ground cannon buff, Armory unequip for every cosmetic slot, box-select rules. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } };
const Sim = require('../sim.js');
const Cos = require('../cosmetics.js');
const D = Sim.DEFS;

// ground cannon buff: damage and splash up, range / cost / build time unchanged
{
  const w = t => D[t].weapons[0];
  assert(w('heavy').dmg === 175 && w('heavy').aoe === 26 && w('heavy').range === 390 && w('heavy').rate === 35, 'Heavy Cannon 175 dmg, 26 splash, range 390');
  assert(w('artillery').dmg === 525 && w('artillery').range === 1750 && w('artillery').aoe === 110, 'Long Range Cannon 525 dmg, range 1750');
  assert(w('llt').dmg === 34 && w('llt').range === 310 && w('llt').rate === 12, 'Light Laser Tower 34 dmg, range 310');
  assert(D.llt.cost.join() === '262,2546' && D.heavy.cost.join() === '584,5398' && D.artillery.cost.join() === '4184,64680', 'tower costs unchanged');
  assert(D.llt.bt === 4662 && D.heavy.bt === 9575 && D.artillery.bt === 85185, 'tower build times unchanged');
}

// Armory: every owned cosmetic can be unequipped, and the slot goes back to the default
{
  Cos.reset();
  const packs = Cos.packs();
  Cos.grantAll();
  const blank = JSON.stringify(Cos.look());
  for (const p of packs) {
    assert(Cos.equip(p.id), 'equip ' + p.id);
    const lk = Cos.look();
    assert(lk[p.slot] === p.value, p.id + ' equipped in slot ' + p.slot);
    Cos.clearSlot(p.slot);
    assert(Cos.look()[p.slot] === '', p.id + ' unequipped (slot ' + p.slot + ' empty)');
    if (p.slot === 'skin') assert(Cos.look().emblem === '', 'skin unequip clears the emblem too');
  }
  assert(JSON.stringify(Cos.look()) === blank, 'look is back to default after unequipping everything');
  // unequipping one slot leaves the others alone
  const paint = packs.find(p => p.slot === 'paint'), trail = packs.find(p => p.slot === 'trail') || packs.find(p => p.slot !== 'paint');
  Cos.equip(paint.id); Cos.equip(trail.id);
  Cos.clearSlot(paint.slot);
  assert(Cos.look().paint === '' && Cos.look()[trail.slot] === trail.value, 'clearing one slot keeps the others');
  Cos.reset();
}

// box-select rule helper is exported for the client (combat units incl. air + naval)
assert(typeof Sim.isBuilderUnit === 'function', 'isBuilderUnit exported');
assert(!Sim.isBuilderUnit('hawk') && !Sim.isBuilderUnit('corsair') && Sim.isBuilderUnit('mason'), 'aircraft and ships are combat units, masons are builders');
console.log('v9.0 tests passed');

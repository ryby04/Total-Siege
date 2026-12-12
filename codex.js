'use strict';
/* Total Siege Field Guide — entries generated from Sim.DEFS (and related sim constants).
   No invented stats: every number is copied or derived from the live definitions. */
(function (root) {
  const Sim = (typeof module !== 'undefined' && module.exports) ? require('./sim.js') : root.Sim;
  const D = Sim.DEFS, WT = Sim.WT, BUILDS = Sim.BUILDS, TPS = Sim.TPS;
  const WPN = { laser: 'Laser', cannon: 'Cannon', rocket: 'Rocket', plasma: 'Plasma', aa: 'Anti-air', torp: 'Torpedo', depth: 'Depth charge', bomb: 'Bomb' };
  const CLS = { cmdr: 'Commander', veh: 'Vehicle', bot: 'Bot', hover: 'Hovercraft', air: 'Aircraft', ship: 'Ship', sub: 'Submarine', bld: 'Building' };
  const CATS = {
    commanders: { id: 'commanders', label: 'Commanders', group: 'units' },
    builders: { id: 'builders', label: 'Builders', group: 'units' },
    land: { id: 'land', label: 'Land', group: 'units' },
    air: { id: 'air', label: 'Air', group: 'units' },
    sea: { id: 'sea', label: 'Sea & Hover', group: 'units' },
    factories: { id: 'factories', label: 'Factories', group: 'buildings' },
    economy: { id: 'economy', label: 'Economy', group: 'buildings' },
    defense: { id: 'defense', label: 'Defense', group: 'buildings' }
  };
  function categoryOf(d) {
    if (d.kind === 'unit') {
      if (d.cls === 'cmdr') return CATS.commanders;
      if (d.W && d.builds) return CATS.builders;
      if (d.cls === 'air') return CATS.air;
      if (d.cls === 'hover' || d.cls === 'ship' || d.cls === 'sub') return CATS.sea;
      return CATS.land;
    }
    if (d.makes) return CATS.factories;
    if (d.metal || d.energy || d.windgen || d.tidalgen || d.convert || d.mstore || d.estore) return CATS.economy;
    return CATS.defense;
  }
  function factoriesFor(id) {
    return Object.keys(D).filter(k => D[k].makes && D[k].makes.includes(id)).map(k => ({ id: k, name: D[k].name }));
  }
  function buildersFor(id) {
    const who = [];
    for (const k of Object.keys(D)) {
      const d = D[k]; if (!d.builds || !BUILDS[d.builds]) continue;
      if (BUILDS[d.builds].includes(id)) who.push({ id: k, name: d.name, set: d.builds });
    }
    return who;
  }
  function builtBy(d) {
    if (d.cls === 'cmdr') return { text: 'You start the match with one. It cannot be trained.', list: [] };
    const fac = factoriesFor(d.id);
    if (fac.length) return { text: 'Trained at ' + fac.map(f => f.name).join(', ') + '.', list: fac };
    const b = buildersFor(d.id);
    if (!b.length) return { text: 'Not buildable from the menus.', list: [] };
    const advOnly = b.every(x => x.set === 'adv');
    const names = b.map(x => x.name);
    if (advOnly) return { text: 'Built by advanced construction units (' + names.join(', ') + '). The Commander cannot build this.', list: b };
    return { text: 'Built by the Commander and any construction unit (' + names.join(', ') + ').', list: b };
  }
  function abilities(d) {
    const a = [];
    if (d.cls === 'cmdr') a.push({ id: 'capture', label: 'Capture' }, { id: 'overload', label: 'Overload' }, { id: 'cloak', label: 'Cloak' });
    if (d.W && d.builds) a.push({ id: 'build', label: 'Build' });
    if (d.W) a.push({ id: 'reclaim', label: 'Reclaim' }, { id: 'repair', label: 'Repair & assist' });
    if (d.makes) a.push({ id: 'factory', label: 'Factory' }, { id: 'rally', label: 'Rally' }, { id: 'repeat', label: 'Repeat queue' });
    if (d.mine) a.push({ id: 'mine', label: 'Proximity mine' });
    if (d.repair && d.airpad) a.push({ id: 'airpad', label: 'Landing pad' });
    else if (d.repair) a.push({ id: 'repairbay', label: 'Repair bay' });
    if (d.id === 'stakes') a.push({ id: 'wall', label: 'Blocks ground movement' });
    if (d.kamikaze) a.push({ id: 'kamikaze', label: 'Explodes on contact' });
    if (d.move === 'amph') a.push({ id: 'amphib', label: 'Amphibious' });
    if (d.kind === 'unit') a.push({ id: 'veteran', label: 'Veterancy' });
    if (d.radar) a.push({ id: 'radar', label: 'Radar' });
    if (d.sonar) a.push({ id: 'sonar', label: 'Sonar' });
    if (d.jam) a.push({ id: 'jammer', label: 'Jams radar' });
    if (d.cls === 'sub') a.push({ id: 'stealth', label: 'Hidden from sight (sonar detects it)' });
    if ((d.weapons || []).some(w => w.type === 'aa')) a.push({ id: 'aa', label: 'Anti-air' });
    if ((d.weapons || []).some(w => w.type === 'plasma' || (w.aoe && w.range >= 500))) a.push({ id: 'artillery', label: 'Artillery' });
    if (d.carry) a.push({ id: 'transport', label: 'Transport' });
    if (d.stock && d.shield) a.push({ id: 'antinuke', label: 'Anti-nuke shield' });
    else if (d.stock && !d.shield) a.push({ id: 'nuke', label: 'Nuclear silo' });
    if (d.water) a.push({ id: 'water', label: 'Built on water' });
    if (d.spot === 'metal') a.push({ id: 'spot-metal', label: 'Metal deposit' });
    if (d.spot === 'vent') a.push({ id: 'spot-vent', label: 'Geothermal vent' });
    return a;
  }
  function weapons(d) {
    return (d.weapons || []).map(w => ({
      type: w.type, name: WPN[w.type] || w.type, dmg: w.dmg, range: w.range, rate: w.rate, aoe: w.aoe || 0,
      domain: (WT[w.type] && WT[w.type].dom) ? WT[w.type].dom.slice() : [],
      home: !!(WT[w.type] && WT[w.type].home),
      interval: w.rate / TPS
    }));
  }
  function vs(d, wps) {
    const strong = [], weak = [];
    if (!wps.length && !d.jam && d.cls !== 'sub' && !d.carry && !d.radar && !d.makes && !d.W) {
      return { strong, weak };
    }
    const doms = new Set(); wps.forEach(w => w.domain.forEach(x => doms.add(x)));
    const only = [...doms];
    if (only.length === 1 && only[0] === 'air') { strong.push('Aircraft'); weak.push('Ground units and ships (cannot attack them)'); }
    else if (only.length === 1 && only[0] === 'sub') { strong.push('Submarines'); weak.push('Anything that is not a submarine'); }
    else if (only.includes('naval') && only.includes('sub') && !only.includes('ground') && !only.includes('air')) {
      strong.push('Ships and submarines'); weak.push('Land units and aircraft (cannot attack them)');
    }
    else if (only.includes('ground') && only.includes('naval') && !only.includes('air')) {
      weak.push('Aircraft (cannot attack them — needs anti-air cover)');
      if (wps.some(w => w.range >= 500)) strong.push('Distant ground targets and ships');
    }
    if (d.cls === 'sub') { strong.push('Staying hidden until a sonar unit finds it'); weak.push('Destroyers and other sonar, once detected'); }
    if (d.cls === 'air' && !wps.some(w => w.type === 'aa') && wps.some(w => w.type === 'bomb')) {
      strong.push('Ground units and buildings, in a bombing run'); weak.push('Anti-air units and towers, and any fighter');
    }
    if (d.cls === 'air' && wps.some(w => w.type === 'aa') && wps.length === 1) strong.push('Enemy aircraft');
    if (d.kind === 'building' && wps.length && !wps.some(w => w.type === 'aa')) weak.push('Cannot fire at aircraft');
    if (d.jam) strong.push('Hiding your units from enemy radar');
    if (d.radar) strong.push('Spotting enemies beyond ordinary sight');
    if (d.carry) strong.push('Moving a land or hover unit quickly across the map');
    if (d.stock && d.shield) strong.push('Intercepting incoming nuclear missiles inside its shield radius');
    if (d.stock && !d.shield) { strong.push('Wiping a wide area (blast radius ' + Sim.NUKE_R + ', damage ' + Sim.NUKE_DMG + ')'); weak.push('The ' + (D.antinuke ? D.antinuke.name : 'anti-missile shield') + ', which can shoot the missile down'); }
    return { strong, weak };
  }
  function describe(d, wps, built) {
    const lines = [];
    if (d.cls === 'cmdr') {
      lines.push('Your starting commander. It builds the basic structures, fights with a short-range laser, and adds a steady 1 metal and 25 energy per second.');
      lines.push('It can capture an enemy unit or building: tap CAPTURE, then the target. The Commander channels a short-range beam; bigger or more expensive targets take longer and use energy. Captured units keep their current health and switch to your side (a factory’s build queue is cleared). Enemy commanders cannot be captured.');
      lines.push('OVERLOAD is a short-range, high-energy blast for tough targets. CLOAK hides the Commander from enemies while it has energy; firing, building, capturing, reclaiming, or running dry ends the cloak.');
      lines.push('If it is destroyed, you usually lose the match.');
      return lines.join(' ');
    }
    if (d.role) lines.push(d.role.replace(/\.$/, '') + '.');
    if (d.makes) lines.push('Trains ' + d.makes.map(id => D[id].name).join(', ') + '. New units leave on the open side and can be sent to a rally point. Turn on REPEAT to add each finished unit back to the end of the queue.');
    if (d.id === 'stakes') lines.push('A cheap post that blocks ground and hover movement. Line them up to fence a pass or a base.');
    if (d.mine) lines.push('A hidden proximity charge: it is not auto-targeted, and it detonates when an enemy unit walks into range (blast radius ' + d.mine.r + ', damage ' + d.mine.dmg + ').');
    if (d.repair && d.airpad) lines.push('Friendly aircraft that linger on the pad land and repair at ' + d.repair + ' health per second. A move or attack order sends them airborne again.');
    else if (d.repair) lines.push('Friendly land units in range repair at ' + d.repair + ' health per second.');
    if (d.kamikaze) lines.push('Has no conventional gun. On an attack or fight order it rushes in and explodes (blast radius ' + d.kamikaze.r + ', damage ' + d.kamikaze.dmg + ').');
    if (d.move === 'amph') lines.push('Amphibious: it can drive on land and swim across water (slower in the water).');
    if (d.metal) lines.push('Harvests ' + d.metal + ' metal per second on a deposit' + (d.spot === 'metal' ? '; on all-steel maps (Riveted Heights) it can also be placed off a deposit for 1 metal per second.' : '.'));
    if (d.energy) lines.push('Produces ' + d.energy + ' energy per second.');
    if (d.windgen) lines.push('Produces energy equal to the map’s current wind (which changes over time and differs by map).');
    if (d.tidalgen) lines.push('Produces energy equal to the map’s tide. Maps with no water, such as Riveted Heights, have no tidal income.');
    if (d.convert) lines.push('While energy is above 10% of storage, spends 60 energy per second to make 1 metal.');
    if (d.mstore) lines.push('Raises your metal storage by ' + d.mstore + '.');
    if (d.estore) lines.push('Raises your energy storage by ' + d.estore + '.');
    if (d.stock && d.shield) lines.push('Builds up to ' + d.stock.max + ' interceptor stock and stops enemy nuclear missiles that enter its shield radius of ' + d.shield + '.');
    if (d.stock && !d.shield) lines.push('Builds up to ' + d.stock.max + ' nuclear missiles, then launches them at a target you pick.');
    if (d.jam) lines.push('Clears enemy radar in a radius of ' + d.jam + '.');
    if (d.radar && d.kind === 'building') lines.push('Provides radar coverage in a radius of ' + d.radar + '.');
    if (d.carry) lines.push('Picks up one unit that is not an aircraft or a ship, flies it, and unloads it.');
    if (d.kind === 'unit') lines.push('Can escort any friendly unit or building: tap ASSIST, then the ally (or ASSIST then CMDR to guard your Commander). Escorts follow in formation; armed units defend the target, unarmed units stay close.');
    if (d.kind === 'unit') lines.push('Units earn Veteran ranks in battle from damage dealt and kills. Three ranks (Veteran I–III) each add ' + Math.round(Sim.VET_HP * 100) + '% health, ' + Math.round(Sim.VET_DMG * 100) + '% damage, and faster reloads, shown as a small gold badge.');
    if (d.cls === 'sub') lines.push('Stays hidden from ordinary sight and radar; only sonar can reveal it.');
    if (d.W && d.builds && d.kind === 'unit') {
      lines.push(d.builds === 'adv'
        ? 'An advanced builder: it can place every structure in the build menu, including the ones the Commander cannot.'
        : 'Can place the basic structures in the build menu, and can reclaim, repair, and assist.');
    }
    if (d.water && d.kind === 'building' && !d.makes) lines.push('Must be placed on water.');
    if (d.spot === 'vent') lines.push('Must be placed on a geothermal vent.');
    if (!lines.length) lines.push((CLS[d.cls] || d.kind) + '.');
    return lines.join(' ');
  }
  function entry(id) {
    const d = D[id]; if (!d) return null;
    const cat = categoryOf(d);
    const wps = weapons(d);
    const built = builtBy(d);
    const maxRange = wps.reduce((m, w) => Math.max(m, w.range), 0);
    return {
      id, name: d.name, kind: d.kind, cls: d.cls, group: cat.group,
      cat: cat.id, catLabel: cat.label, classLabel: CLS[d.cls] || d.kind,
      role: d.role || '', desc: describe(d, wps, built),
      abilities: abilities(d),
      costM: d.cost[0], costE: d.cost[1], bt: d.bt, hp: d.hp,
      speed: d.speed || 0, speedPerSec: d.speed ? d.speed * TPS : 0,
      sight: d.sight, radar: d.radar || 0, sonar: d.sonar || 0, jam: d.jam || 0,
      range: maxRange, weapons: wps, worker: d.W || 0, carry: d.carry || 0,
      fp: d.fp || 0, water: !!d.water, spot: d.spot || '',
      metal: d.metal || 0, energy: d.energy || 0, windgen: !!d.windgen, tidalgen: !!d.tidalgen,
      convert: !!d.convert, mstore: d.mstore || 0, estore: d.estore || 0,
      makes: (d.makes || []).slice(),
      stock: d.stock ? { costM: d.stock.cost[0], costE: d.stock.cost[1], bt: d.stock.bt, max: d.stock.max, shield: d.shield || 0 } : null,
      builtBy: built, vs: vs(d, wps)
    };
  }
  function all() { return Object.keys(D).map(entry); }
  const api = { all, entry, CATS, WPN, categoryOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Codex = api;
})(typeof self !== 'undefined' ? self : this);

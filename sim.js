'use strict';
/* Total Siege - deterministic simulation (v2). No DOM, no Math.random, no Date.
   step(S, cmds) is the only mutator: same cfg + same command stream => same game. */
(function (root) {
  const Maps = (typeof module !== 'undefined' && module.exports) ? require('./maps.js') : root.Maps;
  const TPS = 30;
  const COLORS = [
    { id: 'red', n: 'Red', c: '#ff2d22' }, { id: 'yellow', n: 'Yellow', c: '#ffc400' }, { id: 'purple', n: 'Purple', c: '#c24dff' },
    { id: 'blue', n: 'Blue', c: '#2b7bff' }, { id: 'green', n: 'Green', c: '#12c24e' }, { id: 'brown', n: 'Brown', c: '#5a3a1e' }
  ];
  const GN = ['ground', 'naval'];
  const WT = { laser: { spd: 0, dom: GN }, cannon: { spd: 11, dom: GN }, rocket: { spd: 7, dom: GN, home: 1 }, plasma: { spd: 7, dom: GN },
    aa: { spd: 13, dom: ['air'], home: 1 }, torp: { spd: 4.5, dom: ['naval', 'sub'], home: 1 }, depth: { spd: 4, dom: ['sub'], home: 1 }, bomb: { spd: 0, dom: GN } };
  const D = {};
  const w = (type, dmg, range, rate, aoe) => ({ type, dmg, range, rate, aoe: aoe || 0 });
  function U(id, o) { D[id] = Object.assign({ id, kind: 'unit', sight: 330, turn: 0.12, weapons: [] }, o); D[id].move = o.move || { cmdr: 'ground', veh: 'ground', bot: 'ground', hover: 'hover', air: 'air', ship: 'ship', sub: 'ship' }[o.cls]; }
  function B(id, o) { D[id] = Object.assign({ id, kind: 'building', cls: 'bld', sight: 280, turn: 0.1, weapons: [] }, o); D[id].r = o.fp * 20 * 0.92; }
  // ---- units (plain descriptive names; ids stay stable for saves) ----
  U('commander', { name: 'Commander', cls: 'cmdr', hp: 3000, speed: 1.15, r: 17, W: 300, sight: 420, cost: [2500, 25000], bt: 75000, weapons: [w('laser', 45, 230, 15)], builds: 'cmdr', turn: 0.15 });
  U('dart', { name: 'Light Scout Car', role: 'Fast scout car', cls: 'veh', hp: 260, speed: 3.0, r: 9, cost: [32, 350], bt: 900, weapons: [w('laser', 9, 170, 10)], sight: 450, turn: 0.2 });
  U('bulwark', { name: 'Medium Tank', role: 'Medium tank', cls: 'veh', hp: 950, speed: 1.6, r: 13, cost: [125, 1100], bt: 2600, weapons: [w('cannon', 62, 260, 45)] });
  U('titan', { name: 'Heavy Tank', role: 'Heavy assault tank', cls: 'veh', hp: 2500, speed: 1.0, r: 18, cost: [310, 3200], bt: 7000, weapons: [w('cannon', 150, 290, 60, 28)], turn: 0.07 });
  U('howler', { name: 'Artillery Vehicle', role: 'Mobile artillery', cls: 'veh', hp: 620, speed: 1.2, r: 13, cost: [160, 1600], bt: 3600, weapons: [w('plasma', 125, 620, 95, 60)] });
  U('flak', { name: 'Anti-Air Vehicle', role: 'Mobile anti-air', cls: 'veh', hp: 620, speed: 1.7, r: 12, cost: [135, 1400], bt: 3000, weapons: [w('aa', 60, 420, 30)] });
  U('mason', { name: 'Construction Vehicle', role: 'Construction vehicle', cls: 'veh', hp: 950, speed: 1.5, r: 13, W: 100, cost: [140, 1300], bt: 3800, builds: 'adv' });
  U('grunt', { name: 'Light Laser Bot', role: 'Light laser bot', cls: 'bot', hp: 320, speed: 1.9, r: 9, cost: [46, 650], bt: 1400, weapons: [w('laser', 13, 190, 12)], turn: 0.3 });
  U('lancer', { name: 'Rocket Bot', role: 'Rocket bot', cls: 'bot', hp: 560, speed: 1.4, r: 11, cost: [110, 1050], bt: 2300, weapons: [w('rocket', 95, 340, 70)], turn: 0.3 });
  U('rivet', { name: 'Construction Bot', role: 'Construction bot', cls: 'bot', hp: 520, speed: 1.4, r: 11, W: 80, cost: [110, 1200], bt: 3200, builds: 'adv', turn: 0.3 });
  U('wader', { name: 'Construction Hovercraft', role: 'Construction hovercraft', cls: 'hover', hp: 760, speed: 2.0, r: 13, W: 90, cost: [396, 4370], bt: 8000, builds: 'adv', turn: 0.1 });
  U('skimmer', { name: 'Hover Tank', role: 'Hover tank', cls: 'hover', hp: 820, speed: 2.2, r: 13, cost: [150, 1700], bt: 3600, weapons: [w('cannon', 46, 245, 35)], turn: 0.1 });
  U('riptide', { name: 'Hover Rocket', role: 'Hover rocket skiff', cls: 'hover', hp: 720, speed: 2.0, r: 14, cost: [200, 2400], bt: 4600, weapons: [w('rocket', 72, 330, 55)], turn: 0.1 });
  U('hawk', { name: 'Fighter', role: 'Fighter', cls: 'air', hp: 320, speed: 5.0, r: 12, cost: [78, 2600], bt: 4000, weapons: [w('aa', 42, 270, 25)], sight: 420, turn: 0.1 });
  U('thunder', { name: 'Bomber', role: 'Bomber', cls: 'air', hp: 950, speed: 3.4, r: 17, cost: [145, 5000], bt: 7000, weapons: [w('bomb', 260, 34, 40, 75)], turn: 0.06 });
  U('pelican', { name: 'Transport', role: 'Air transport', cls: 'air', hp: 720, speed: 3.5, r: 17, cost: [90, 2000], bt: 4500, carry: 1, turn: 0.08 });
  U('kestrel', { name: 'Construction Aircraft', role: 'Construction aircraft', cls: 'air', hp: 320, speed: 3.6, r: 13, W: 60, cost: [120, 2500], bt: 5000, builds: 'adv', turn: 0.12 });
  U('peregrine', { name: 'Scout Plane', role: 'Scout plane (radar)', cls: 'air', hp: 160, speed: 6.0, r: 12, cost: [32, 1200], bt: 1800, sight: 620, radar: 900, turn: 0.09 });
  U('corsair', { name: 'Destroyer', role: 'Destroyer (sonar)', cls: 'ship', hp: 3100, speed: 1.4, r: 22, cost: [900, 6000], bt: 12000, weapons: [w('cannon', 115, 390, 40), w('depth', 120, 270, 60)], sight: 420, sonar: 450, turn: 0.05 });
  U('eel', { name: 'Submarine', role: 'Submarine', cls: 'sub', hp: 1500, speed: 1.6, r: 17, cost: [700, 5000], bt: 10000, weapons: [w('torp', 400, 340, 90)], sonar: 380, turn: 0.06 });
  U('tender', { name: 'Construction Ship', role: 'Construction ship', cls: 'ship', hp: 1500, speed: 1.5, r: 18, W: 120, cost: [250, 1800], bt: 4500, builds: 'adv', turn: 0.06 });
  U('fuse', { name: 'Explosive Bot', role: 'Kamikaze bot', cls: 'bot', hp: 180, speed: 2.6, r: 8, cost: [70, 800], bt: 1600, kamikaze: { r: 72, dmg: 900 }, turn: 0.35 });
  U('ford', { name: 'Amphibious Vehicle', role: 'Amphibious assault vehicle', cls: 'veh', move: 'amph', hp: 1400, speed: 1.55, r: 14, cost: [280, 2600], bt: 6200, weapons: [w('cannon', 80, 270, 48)], turn: 0.09 });
  U('vanguard', { name: 'Advanced Heavy Tank', role: 'Advanced heavy tank', cls: 'veh', hp: 3800, speed: 0.95, r: 20, cost: [620, 4800], bt: 11000, weapons: [w('cannon', 210, 320, 55, 32)], turn: 0.06 });
  U('longhorn', { name: 'Heavy Artillery', role: 'Advanced mobile artillery', cls: 'veh', hp: 900, speed: 1.05, r: 15, cost: [420, 4200], bt: 9000, weapons: [w('plasma', 200, 780, 110, 80)] });
  U('ward', { name: 'Heavy Anti-Air', role: 'Advanced mobile anti-air', cls: 'veh', hp: 980, speed: 1.5, r: 13, cost: [280, 2800], bt: 5600, weapons: [w('aa', 95, 500, 22)] });
  U('foreman', { name: 'Heavy Construction Vehicle', role: 'Advanced construction vehicle', cls: 'veh', hp: 1400, speed: 1.45, r: 14, W: 140, cost: [280, 3200], bt: 7200, builds: 'adv' });
  U('sentinel', { name: 'Heavy Assault Bot', role: 'Advanced assault bot', cls: 'bot', hp: 1100, speed: 1.55, r: 12, cost: [240, 2200], bt: 4800, weapons: [w('laser', 42, 240, 10)], turn: 0.28 });
  U('stormer', { name: 'Heavy Rocket Bot', role: 'Advanced rocket bot', cls: 'bot', hp: 880, speed: 1.25, r: 12, cost: [260, 2400], bt: 5200, weapons: [w('rocket', 160, 420, 60)], turn: 0.26 });
  U('smith', { name: 'Heavy Construction Bot', role: 'Advanced construction bot', cls: 'bot', hp: 820, speed: 1.35, r: 12, W: 120, cost: [200, 2800], bt: 6400, builds: 'adv', turn: 0.28 });
  U('raptor', { name: 'Heavy Fighter', role: 'Advanced fighter', cls: 'air', hp: 620, speed: 5.4, r: 13, cost: [180, 4800], bt: 7000, weapons: [w('aa', 70, 310, 18)], sight: 480, turn: 0.1 });
  U('hailstorm', { name: 'Heavy Bomber', role: 'Advanced bomber', cls: 'air', hp: 1500, speed: 3.2, r: 19, cost: [280, 8200], bt: 9600, weapons: [w('bomb', 420, 40, 36, 95)], turn: 0.05 });
  U('osprey', { name: 'Heavy Construction Aircraft', role: 'Advanced construction aircraft', cls: 'air', hp: 520, speed: 3.5, r: 14, W: 90, cost: [200, 4000], bt: 6800, builds: 'adv', turn: 0.11 });
  U('breaker', { name: 'Heavy Hover Tank', role: 'Advanced hover tank', cls: 'hover', hp: 1600, speed: 2.0, r: 15, cost: [360, 3600], bt: 8200, weapons: [w('cannon', 90, 280, 32)], turn: 0.09 });
  U('tidewright', { name: 'Heavy Construction Hovercraft', role: 'Advanced construction hovercraft', cls: 'hover', hp: 1100, speed: 2.0, r: 14, W: 130, cost: [420, 4800], bt: 8600, builds: 'adv', turn: 0.1 });
  U('ironwake', { name: 'Battleship', role: 'Battleship', cls: 'ship', hp: 6200, speed: 1.15, r: 28, cost: [1800, 11000], bt: 20000, weapons: [w('cannon', 200, 520, 50, 36), w('aa', 50, 400, 28)], sight: 460, sonar: 360, turn: 0.04 });
  U('nightfin', { name: 'Heavy Submarine', role: 'Advanced submarine', cls: 'sub', hp: 2400, speed: 1.55, r: 19, cost: [1400, 8000], bt: 15000, weapons: [w('torp', 620, 400, 80)], sonar: 480, turn: 0.05 });
  U('shipwright', { name: 'Heavy Construction Ship', role: 'Advanced construction ship', cls: 'ship', hp: 2200, speed: 1.4, r: 20, W: 160, cost: [420, 3600], bt: 8000, builds: 'adv', turn: 0.05 });
  // ---- structures ----
  B('extractor', { name: 'Metal Extractor', fp: 2, hp: 420, cost: [50, 520], bt: 1800, spot: 'metal', metal: 2.0 });
  B('solar', { name: 'Solar Collector', fp: 2, hp: 620, cost: [145, 0], bt: 2800, energy: 20 });
  B('wind', { name: 'Wind Turbine', fp: 2, hp: 300, cost: [40, 175], bt: 1600, windgen: 1 });
  B('tidal', { name: 'Tidal Generator', fp: 2, hp: 420, cost: [80, 700], bt: 2200, water: 1, tidalgen: 1 });
  B('geo', { name: 'Geothermal Plant', fp: 2, hp: 1200, cost: [520, 1300], bt: 13000, spot: 'vent', energy: 250 });
  B('fusion', { name: 'Fusion Reactor', fp: 4, hp: 4200, cost: [3400, 20000], bt: 60000, energy: 1000 });
  B('converter', { name: 'Metal Converter', fp: 2, hp: 320, cost: [1, 1100], bt: 2600, convert: 1 });
  B('mstore', { name: 'Metal Storage', fp: 2, hp: 1000, cost: [300, 600], bt: 3000, mstore: 3000 });
  B('estore', { name: 'Energy Storage', fp: 2, hp: 1200, cost: [200, 1500], bt: 3500, estore: 6000 });
  B('vehfac', { name: 'Vehicle Factory', fp: 4, hp: 3000, cost: [650, 1250], bt: 7000, W: 100, makes: ['dart', 'bulwark', 'titan', 'howler', 'flak', 'mason'] });
  B('botlab', { name: 'Bot Factory', fp: 4, hp: 2600, cost: [600, 1100], bt: 6500, W: 100, makes: ['grunt', 'lancer', 'rivet', 'fuse'] });
  B('airplant', { name: 'Aircraft Plant', fp: 4, hp: 2400, cost: [800, 1500], bt: 8000, W: 100, makes: ['hawk', 'thunder', 'pelican', 'kestrel', 'peregrine'] });
  B('hoverplant', { name: 'Hover Plant', fp: 4, hp: 2800, cost: [700, 1400], bt: 8000, W: 100, makes: ['skimmer', 'riptide', 'wader'] });
  B('shipyard', { name: 'Shipyard', fp: 4, hp: 3000, cost: [600, 1200], bt: 7000, W: 100, water: 1, makes: ['corsair', 'eel', 'tender'] });
  B('llt', { name: 'Light Laser Tower', fp: 2, hp: 1050, cost: [85, 700], bt: 2500, weapons: [w('laser', 34, 310, 12)] });
  B('heavy', { name: 'Heavy Cannon', fp: 3, hp: 4200, cost: [420, 3600], bt: 9000, weapons: [w('cannon', 175, 390, 35, 26)] });
  B('aatower', { name: 'Anti-Air Tower', fp: 2, hp: 1250, cost: [250, 2000], bt: 5000, weapons: [w('aa', 72, 520, 25)] });
  B('torpedo', { name: 'Torpedo Battery', fp: 2, hp: 1500, cost: [200, 1500], bt: 4500, water: 1, weapons: [w('torp', 300, 390, 70)], sonar: 400 });
  B('artillery', { name: 'Long Range Cannon', fp: 3, hp: 5200, cost: [3500, 30000], bt: 60000, weapons: [w('plasma', 525, 1750, 150, 110)] });
  B('radar', { name: 'Radar Tower', fp: 1, hp: 220, cost: [60, 500], bt: 1200, radar: 1150, sight: 300 });
  B('jammer', { name: 'Radar Jammer', fp: 2, hp: 420, cost: [100, 1200], bt: 3000, jam: 430 });
  B('nuke', { name: 'Missile Silo', fp: 3, hp: 5000, cost: [5000, 60000], bt: 90000, stock: { cost: [800, 25000], bt: 30000, max: 2 } });
  B('antinuke', { name: 'Anti-Missile Shield', fp: 3, hp: 4200, cost: [1500, 25000], bt: 45000, stock: { cost: [300, 6000], bt: 12000, max: 2 }, shield: 1000 });
  B('stakes', { name: 'Barrier Posts', fp: 1, hp: 800, cost: [20, 40], bt: 400 });
  B('charge', { name: 'Proximity Charge', fp: 1, hp: 80, cost: [25, 120], bt: 500, mine: { r: 52, dmg: 480 } });
  B('repairbay', { name: 'Repair Bay', fp: 3, hp: 1800, cost: [280, 1200], bt: 4000, repair: 50 });
  B('airpad', { name: 'Landing Pad', fp: 3, hp: 1400, cost: [220, 1000], bt: 3600, repair: 55, airpad: 1 });
  B('vehfac2', { name: 'Advanced Vehicle Works', fp: 5, hp: 4500, cost: [1800, 4000], bt: 16000, W: 140, makes: ['vanguard', 'longhorn', 'ward', 'foreman', 'ford'] });
  B('botlab2', { name: 'Advanced Bot Lab', fp: 5, hp: 4000, cost: [1600, 3600], bt: 15000, W: 140, makes: ['sentinel', 'stormer', 'smith'] });
  B('airplant2', { name: 'Advanced Aircraft Plant', fp: 5, hp: 3800, cost: [2000, 4500], bt: 17000, W: 220, makes: ['raptor', 'hailstorm', 'osprey'] });
  B('hoverplant2', { name: 'Advanced Hover Plant', fp: 5, hp: 4000, cost: [1800, 4200], bt: 16000, W: 140, makes: ['breaker', 'tidewright'] });
  B('shipyard2', { name: 'Advanced Shipyard', fp: 5, hp: 4500, cost: [1700, 3800], bt: 16000, W: 140, water: 1, makes: ['ironwake', 'nightfin', 'shipwright'] });
  const BASIC = ['extractor', 'solar', 'wind', 'tidal', 'geo', 'mstore', 'estore', 'converter', 'vehfac', 'botlab', 'airplant', 'hoverplant', 'shipyard', 'llt', 'aatower', 'torpedo', 'radar', 'stakes', 'charge', 'repairbay', 'airpad'];
  const ADV_ONLY = ['fusion', 'heavy', 'artillery', 'jammer', 'nuke', 'antinuke', 'vehfac2', 'botlab2', 'airplant2', 'hoverplant2', 'shipyard2'];
  const BUILDS = { cmdr: BASIC, adv: BASIC.concat(ADV_ONLY) };
  const NUKE_R = 380, NUKE_DMG = 6000, STOCK_W = 150;
  // ---- v3 tuning: metal / energy / build time taken from the classic game's published unit data (research/ta-stats.json),
  // mapped by role onto our original units. Aircraft use 55% of the classic build time (Aircraft Plant W=200) for snappier air play.
  const TUNE = {
    dart: [37, 564, 1465], bulwark: [165, 1246, 2404], titan: [467, 2994, 8675], howler: [264, 2140, 4530], flak: [119, 1027, 1941], mason: [185, 2030, 4951],
    grunt: [53, 697, 1452], lancer: [117, 964, 1946], rivet: [120, 2410, 5597], skimmer: [272, 2856, 8115], riptide: [310, 3300, 9100],
    hawk: [99, 3234, 5050], thunder: [130, 5496, 5585], pelican: [107, 2479, 3025], kestrel: [105, 4320, 4864], peregrine: [40, 1475, 1420],
    corsair: [898, 4537, 13391], eel: [1151, 3724, 9894], tender: [255, 2130, 5121],
    extractor: [50, 521, 1800], solar: [145, 760, 2495], wind: [52, 509, 1603], tidal: [82, 768, 2188], geo: [520, 9568, 13078], fusion: [5130, 36058, 93768],
    converter: [1, 687, 2605], mstore: [305, 535, 2925], estore: [240, 2430, 6400], vehfac: [620, 1000, 6500], botlab: [705, 1130, 6760], airplant: [850, 1370, 7240],
    hoverplant: [1100, 3300, 11000], shipyard: [615, 775, 6050], llt: [262, 2546, 4662], heavy: [584, 5398, 9575], aatower: [180, 1900, 3600], torpedo: [400, 2658, 4120],
    artillery: [4184, 64680, 85185], radar: [49, 750, 1137], jammer: [110, 1800, 3200], nuke: [1010, 52134, 120000], antinuke: [1437, 60000, 70000],
    fuse: [70, 800, 1600], ford: [280, 2600, 6200], vanguard: [620, 4800, 11000], longhorn: [420, 4200, 9000], ward: [280, 2800, 5600], foreman: [280, 3200, 7200],
    sentinel: [240, 2200, 4800], stormer: [260, 2400, 5200], smith: [200, 2800, 6400],
    raptor: [180, 4800, 7000], hailstorm: [280, 8200, 9600], osprey: [200, 4000, 6800],
    breaker: [360, 3600, 8200], tidewright: [420, 4800, 8600],
    ironwake: [1800, 11000, 20000], nightfin: [1400, 8000, 15000], shipwright: [420, 3600, 8000],
    stakes: [20, 40, 400], charge: [25, 120, 500], repairbay: [280, 1200, 4000], airpad: [220, 1000, 3600],
    vehfac2: [1800, 4000, 16000], botlab2: [1600, 3600, 15000], airplant2: [2000, 4500, 17000], hoverplant2: [1800, 4200, 16000], shipyard2: [1700, 3800, 16000]
  };
  for (const k in TUNE) { D[k].cost = [TUNE[k][0], TUNE[k][1]]; D[k].bt = TUNE[k][2]; }
  // worker times (classic "true" values: con vehicle 90, con bot 60/80, con plane 60, con ship 120, commander 300, plants 100)
  D.mason.W = 90; D.rivet.W = 80; D.kestrel.W = 60; D.tender.W = 120; D.airplant.W = 200;
  D.foreman.W = 140; D.smith.W = 120; D.osprey.W = 90; D.tidewright.W = 130; D.shipwright.W = 160;
  D.vehfac2.W = 140; D.botlab2.W = 140; D.airplant2.W = 220; D.hoverplant2.W = 140; D.shipyard2.W = 140;
  D.nuke.stock = { cost: [1500, 50000], bt: 60000, max: 2 }; D.antinuke.stock = { cost: [500, 9000], bt: 18000, max: 2 };
  // reclaim value of a destroyed unit/structure (classic wrecks keep ~60% of the metal)
  const WRECK_K = 0.6;

  function rnd(S) { let t = (S.rng += 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const DIFFS = ['easy', 'medium', 'hard'];
  function normDiff(d) { d = String(d || 'medium').toLowerCase(); return d === 'easy' || d === 'hard' ? d : 'medium'; }
  function normTeam(v, i) { if (v == null || v === '') return (i | 0) + 1; const n = v | 0; return Math.max(1, Math.min(6, n)); }
  function allied(S, a, b) {
    if (a === b) return true;
    const pa = S.players[a], pb = S.players[b];
    return !!(pa && pb && pa.team != null && pb.team != null && pa.team === pb.team);
  }
  function uniqueColors(pl, n) {
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let id = pl[i].color;
      if (!COLORS.some(c => c.id === id) || used.has(id)) id = (COLORS.find(c => !used.has(c.id)) || COLORS[i % COLORS.length]).id;
      pl[i].color = id; used.add(id);
    }
  }
  const hyp = Math.hypot;
  function turnTo(a, b, k) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d) <= k ? b : a + Math.sign(d) * k; }
  function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); }

  // ---------------- game setup ----------------
  function createGame(cfg) {
    let pl = cfg.players;
    if (typeof pl === 'number') { const humans = cfg.humans || [0]; pl = []; for (let i = 0; i < cfg.players; i++) pl.push({ color: COLORS[(i + 3) % 6].id, ai: !humans.includes(i), name: '' }); }
    const n = Math.max(2, Math.min(6, pl.length));
    uniqueColors(pl, n);
    for (let i = 0; i < n; i++) pl[i].team = normTeam(pl[i].team, i);
    const size = Maps.normSize ? Maps.normSize(cfg.size) : 'medium';
    const map = Maps.genMap(cfg.map || 'highlands', n, cfg.seed || 1, { world: cfg.world, size });
    const endMode = (cfg.endMode === 'anni' || cfg.endMode === 'annihilation') ? 'anni' : 'commander';
    const S = { cfg: { map: map.id, seed: cfg.seed || 1, players: pl.slice(0, n), practice: cfg.practice ? 1 : 0, endMode, world: map.W, size: cfg.world > 0 ? (cfg.size || 'custom') : size, mapTheme: cfg.mapTheme || '' }, tick: 0, rng: (cfg.seed || 1) | 0, nextId: 1, ents: [], byId: new Map(), fx: [], proj: [], mapTheme: cfg.mapTheme || '',
      players: [], map, W: map.W, H: map.H, over: false, winner: -1, practice: !!cfg.practice, endMode, speed: 1, wind: (map.wind[0] + map.wind[1]) / 2, windT: map.wind[1], spots: map.spots, vents: map.vents };
    S.feats = []; S.fid = 1;
    for (const f of map.feats) addFeat(S, f.k, f.x, f.y, f.k === 'tree' ? 0 : f.k === 'rock' ? Math.round(6 + f.s * 18) : Math.round(40 + f.s * 90), f.k === 'tree' ? Math.round(12 + f.s * 30) : 0, { s: f.s, r: f.r });
    S.occ = new Int32Array(map.tw * map.th); S.blk = new Uint8Array(map.tw * map.th);
    S.region = labelRegions(map);
    for (let i = 0; i < n; i++) {
      const c = COLORS.find(k => k.id === pl[i].color) || COLORS[i];
      const st = map.starts[i];
      const diff = normDiff(pl[i].diff);
      const wave0 = diff === 'easy' ? 14 : diff === 'hard' ? 5 : 8;
      const look = pl[i].look && typeof pl[i].look === 'object' ? pl[i].look : null;
      S.players.push({ id: i, color: c.c, colorId: c.id, team: pl[i].team, name: pl[i].name || c.n, ai: !!pl[i].ai, passive: !!pl[i].passive, diff, alive: true, m: 1000, e: 1000, capM: 1000, capE: 1000,
        im: 0, ie: 0, sm: 0, se: 0, sx: st.x, sy: st.y, wave: wave0, aiT: 0, form: 0, kills: 0, built: 0, mined: 0, look });
    }
    for (const p of S.players) {
      const c = addEnt(S, p.id, 'commander', p.sx, p.sy);
      c.hd = c.aim = Math.atan2(S.H / 2 - p.sy, S.W / 2 - p.sx);
    }
    for (const p of S.players) { const r0 = regionAt(S, p.sx, p.sy); p.naval = S.players.every(q => q.id === p.id || regionAt(S, q.sx, q.sy) !== r0); }
    return S;
  }
  function labelRegions(map) {
    const N = map.tw * map.th, lab = new Int32Array(N); let L = 0; const st = [];
    for (let i = 0; i < N; i++) if (map.type[i] === 0 && !lab[i]) {
      L++; lab[i] = L; st.push(i);
      while (st.length) { const j = st.pop(), x = j % map.tw, y = (j / map.tw) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= map.tw || ny >= map.th) continue; const k = ny * map.tw + nx; if (!lab[k] && map.type[k] === 0) { lab[k] = L; st.push(k); } } }
    }
    return lab;
  }
  const tileAt = (S, x, y) => { const m = S.map; const tx = Math.floor(x / m.ts), ty = Math.floor(y / m.ts); if (tx < 0 || ty < 0 || tx >= m.tw || ty >= m.th) return -1; return ty * m.tw + tx; };
  const regionAt = (S, x, y) => { const i = tileAt(S, x, y); return i < 0 ? 0 : S.region[i]; };
  const isWater = (S, x, y) => { const i = tileAt(S, x, y); return i >= 0 && S.map.type[i] === 1; };

  // Elevation (deterministic, from map.height). Higher ground: extra weapon range and sight.
  // Steep climbs: vehicles struggle, bots climb better, hover/air/ships ignore slope.
  // Ridges block ground line of sight and direct fire; air sees and shoots over them.
  const CLIMB_VEH = 0.13, CLIMB_BOT = 0.22;
  const ELEV_REF = 0.45, ELEV_SCALE = 0.7, ELEV_MAX = 0.28, ELEV_EYE = 0.08, ELEV_SLACK = 0.03;
  function heightAt(S, x, y) { const i = tileAt(S, x, y); return i < 0 ? 0 : (S.map.height[i] || 0); }
  function climbMax(cls, typ) {
    if (cls === 'air' || cls === 'hover' || cls === 'amph' || cls === 'ship') return 99;
    if (typ === 'bot' || typ === 'cmdr') return CLIMB_BOT;
    return CLIMB_VEH;
  }
  function climbOk(cls, typ, dh) { return dh <= climbMax(cls, typ); }
  function slopeMul(cls, typ, dh) {
    if (climbMax(cls, typ) > 10) return 1;
    if (typ === 'bot' || typ === 'cmdr') return dh > 0.06 ? Math.max(0.55, 1 - (dh - 0.06) * 2.2) : 1;
    return dh > 0.04 ? Math.max(0.45, 1 - (dh - 0.04) * 3.2) : 1;
  }
  function elevBonus(S, e) {
    if (!S || !S.map || !S.map.height || !e) return 0;
    if (e.cls === 'air' || (D[e.type] && D[e.type].move === 'air')) return 0;
    const b = (heightAt(S, e.x, e.y) - ELEV_REF) * ELEV_SCALE;
    return b > 0 ? (b > ELEV_MAX ? ELEV_MAX : b) : 0;
  }
  function rangeOf(S, e, wp) { return ((wp && wp.range) || 0) * (1 + elevBonus(S, e)); }
  function sightOf(S, e) {
    const d = D[e.type];
    const base = e.kind === 'building' && !e.done ? 120 : d.sight;
    return base * (1 + elevBonus(S, e));
  }
  function ridgeBlocked(S, ax, ay, bx, by) {
    const m = S.map, ts = m.ts, tw = m.tw, th = m.th, H = m.height;
    if (!H) return false;
    const dx = bx - ax, dy = by - ay, dist = hyp(dx, dy);
    if (dist < ts) return false;
    const ia = tileAt(S, ax, ay), ib = tileAt(S, bx, by);
    const ha = (ia < 0 ? 0 : H[ia]) + ELEV_EYE, hb = (ib < 0 ? 0 : H[ib]) + ELEV_EYE;
    const n = dist / ts | 0;
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const tx = (ax + dx * t) / ts | 0, ty = (ay + dy * t) / ts | 0;
      if (tx < 0 || ty < 0 || tx >= tw || ty >= th) continue;
      if (H[ty * tw + tx] > ha + (hb - ha) * t + ELEV_SLACK) return true;
    }
    return false;
  }
  function canSee(S, e, t) {
    if (!e || !t) return false;
    const airA = e.cls === 'air' || (D[e.type] && D[e.type].move === 'air');
    const airB = t.cls === 'air' || (D[t.type] && D[t.type].move === 'air');
    if (airA || airB) return true;
    return !ridgeBlocked(S, e.x, e.y, t.x, t.y);
  }
  function markSight(arr, S, x, y, r, air) {
    const m = S.map, tw = m.tw, th = m.th, ts = m.ts;
    const R = r / ts, cx = x / ts, cy = y / ts;
    for (let ty = Math.max(0, Math.floor(cy - R)); ty <= Math.min(th - 1, Math.floor(cy + R)); ty++)
      for (let tx = Math.max(0, Math.floor(cx - R)); tx <= Math.min(tw - 1, Math.floor(cx + R)); tx++) {
        const dx = tx + .5 - cx, dy = ty + .5 - cy;
        if (dx * dx + dy * dy > R * R) continue;
        if (!air && ridgeBlocked(S, x, y, (tx + .5) * ts, (ty + .5) * ts)) continue;
        arr[ty * tw + tx] = 1;
      }
  }

  function addEnt(S, owner, type, x, y) {
    const d = D[type];
    const e = { id: S.nextId++, type, owner, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0,
      cds: d.weapons.map(() => 0), order: null, path: null, needPath: false, stuck: 0, done: true, prog: 1, nano: 0, dead: false,
      fire: FIRE_WILL, stance: d.kind === 'unit' ? STANCE_MANEUVER : STANCE_HOLD, xp: 0, rank: 0 };
    if (d.kind === 'building') { e.queue = []; e.qp = 0; e.rally = null; e.rep = 0; if (d.makes) e.form = (S.players[owner] && S.players[owner].form) || 0; if (d.stock) { e.stock = 0; e.sp = 0; } }
    if (d.carry) e.cargo = 0;
    S.ents.push(e); S.byId.set(e.id, e);
    if (d.kind === 'building') markOcc(S, e, e.id);
    return e;
  }
  // ---- reclaimable features (trees -> energy, rocks/wrecks -> metal) ----
  function addFeat(S, k, x, y, m, e, extra) {
    const f = Object.assign({ id: S.fid++, k, x: Math.round(x), y: Math.round(y), m, e, left: 1, rt: Math.max(45, Math.round(m * 14 + e * 2)) }, extra || {});
    S.feats.push(f); if (S.fmap) S.fmap.set(f.id, f); return f;
  }
  function getFeat(S, id) { if (!S.fmap) { S.fmap = new Map(); for (const f of S.feats) S.fmap.set(f.id, f); } return S.fmap.get(id); }
  function removeFeat(S, f) { const i = S.feats.indexOf(f); if (i >= 0) S.feats.splice(i, 1); if (S.fmap) S.fmap.delete(f.id); }
  function nearestFeat(S, x, y, R, skip, metalOnly) { let best = null, bd = R; for (const f of S.feats) { if (metalOnly && !f.m) continue; const d = Math.abs(f.x - x) + Math.abs(f.y - y); if (d < bd * 1.42 && hyp(f.x - x, f.y - y) < bd && !(skip && skip.includes(f.id))) { bd = hyp(f.x - x, f.y - y); best = f; } } return best; }
  function fpTiles(S, type, x, y) {
    const d = D[type], ts = S.map.ts, tx0 = Math.round(x / ts - d.fp / 2), ty0 = Math.round(y / ts - d.fp / 2), out = [];
    for (let j = 0; j < d.fp; j++) for (let i = 0; i < d.fp; i++) { const tx = tx0 + i, ty = ty0 + j; out.push(tx < 0 || ty < 0 || tx >= S.map.tw || ty >= S.map.th ? -1 : ty * S.map.tw + tx); }
    return out;
  }
  function markOcc(S, e, v) {
    const d = D[e.type];
    for (const i of fpTiles(S, e.type, e.x, e.y)) if (i >= 0) { S.occ[i] = v; S.blk[i] = v ? (e.type === 'shipyard' ? 0 : d.water ? 3 : 1) : 0; }
  }
  // nudge ground/hover units off a building's tiles so a builder is never trapped inside the footprint
  function vacateFootprint(S, b) {
    if (!b || b.kind !== 'building') return;
    const blocked = new Set(fpTiles(S, b.type, b.x, b.y).filter(i => i >= 0));
    for (const e of S.ents) {
      if (e === b || e.kind !== 'unit' || e.dead || e.carried) continue;
      const cls = D[e.type].move; if (cls === 'air') continue;
      const i = tileAt(S, e.x, e.y); if (i < 0 || !blocked.has(i)) continue;
      const n = nearestPassable(S, cls, i, 14); if (n < 0) continue;
      e.x = e.px = (n % S.map.tw + .5) * S.map.ts;
      e.y = e.py = (((n / S.map.tw) | 0) + .5) * S.map.ts;
      e.path = null; e.needPath = false; e.stuck = 0;
    }
  }
  function snapBuild(S, type, x, y) { const ts = S.map.ts, fp = D[type].fp; return { x: (Math.round(x / ts - fp / 2) + fp / 2) * ts, y: (Math.round(y / ts - fp / 2) + fp / 2) * ts }; }
  const metalWorld = S => !!(S.map && S.map.metalGround);
  function siteFor(S, type, x, y) {
    const d = D[type];
    if (d.spot === 'metal' && metalWorld(S)) {
      let best = null, bd = 90; for (const s of S.spots) { const dd = hyp(s.x - x, s.y - y); if (dd < bd) { bd = dd; best = s; } }
      return best ? { x: best.x, y: best.y } : snapBuild(S, type, x, y);
    }
    if (d.spot) { const list = d.spot === 'metal' ? S.spots : S.vents; let best = null, bd = 90; for (const s of list) { const dd = hyp(s.x - x, s.y - y); if (dd < bd) { bd = dd; best = s; } } return best ? { x: best.x, y: best.y } : null; }
    return snapBuild(S, type, x, y);
  }
  function canPlace(S, type, x, y) {
    const d = D[type]; if (!d || d.kind !== 'building') return false;
    for (const i of fpTiles(S, type, x, y)) { if (i < 0 || S.occ[i]) return false; const t = S.map.type[i]; if (d.water ? t !== 1 : t !== 0) return false; }
    if (d.spot === 'metal' && metalWorld(S)) {
      const rr = d.fp * 20 + 6; for (const s of S.vents) if (Math.abs(s.x - x) < rr && Math.abs(s.y - y) < rr) return false;
    } else if (d.spot) { const list = d.spot === 'metal' ? S.spots : S.vents; if (!list.some(s => s.x === x && s.y === y)) return false; }
    else { const rr = d.fp * 20 + 6; for (const s of S.spots) if (Math.abs(s.x - x) < rr && Math.abs(s.y - y) < rr) return false; for (const s of S.vents) if (Math.abs(s.x - x) < rr && Math.abs(s.y - y) < rr) return false; }
    return true;
  }
  const canBuild = (builder, type) => { const d = D[builder.type]; return !!(d.builds && BUILDS[d.builds].includes(type)); };

  // ---------------- pathfinding (A* on 40px tiles) ----------------
  let PF = null;
  function passable(S, cls, i) {
    if (i < 0) return false; if (cls === 'air') return true;
    const t = S.map.type[i], b = S.blk[i];
    if (cls === 'ground') return t === 0 && !(b & 1);
    if (cls === 'hover' || cls === 'amph') return (t === 0 || t === 1) && !(b & 1);
    return t === 1 && !(b & 2);
  }
  const terrainOk = (S, cls, x, y, typ, fromI) => {
    const i = tileAt(S, x, y); if (i < 0) return false; if (cls === 'air') return true;
    const tt = S.map.type[i];
    const okT = cls === 'ground' ? tt === 0 : (cls === 'hover' || cls === 'amph') ? tt <= 1 : tt === 1;
    if (!okT) return false;
    if (fromI >= 0 && typ && S.map.height) {
      const dh = Math.abs((S.map.height[i] || 0) - (S.map.height[fromI] || 0));
      if (!climbOk(cls, typ, dh)) return false;
    }
    return true;
  };
  function nearestPassable(S, cls, i, R) {
    const m = S.map, x0 = i % m.tw, y0 = (i / m.tw) | 0; if (passable(S, cls, i)) return i;
    for (let r = 1; r <= R; r++) { let best = -1, bd = 1e9; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = x0 + dx, y = y0 + dy; if (x < 0 || y < 0 || x >= m.tw || y >= m.th) continue; const k = y * m.tw + x; if (passable(S, cls, k)) { const dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = k; } } } if (best >= 0) return best; }
    return -1;
  }
  function los(S, cls, ax, ay, bx, by, typ) {
    const d = hyp(bx - ax, by - ay), n = Math.ceil(d / 8);
    let prev = tileAt(S, ax, ay);
    for (let k = 1; k < n; k++) {
      const i = tileAt(S, ax + (bx - ax) * k / n, ay + (by - ay) * k / n);
      if (!passable(S, cls, i)) return false;
      if (prev >= 0 && i >= 0 && S.map.height && !climbOk(cls, typ, Math.abs((S.map.height[i] || 0) - (S.map.height[prev] || 0)))) return false;
      prev = i;
    }
    return true;
  }
  // Line of sight with clearance: the centre line plus two parallel lines a unit-width apart, so a
  // string-pulled path never shaves a cliff corner or shoreline that the unit body would snag on.
  function losWide(S, cls, ax, ay, bx, by, typ, w) {
    if (!los(S, cls, ax, ay, bx, by, typ)) return false;
    const d = hyp(bx - ax, by - ay); if (d < 1) return true;
    const nx = -(by - ay) / d * w, ny = (bx - ax) / d * w;
    return los(S, cls, ax + nx, ay + ny, bx + nx, by + ny, typ) && los(S, cls, ax - nx, ay - ny, bx - nx, by - ny, typ);
  }
  function findPath(S, cls, sx, sy, tx, ty, typ) {
    typ = typ || (cls === 'ground' ? 'veh' : cls);
    const m = S.map, N = m.tw * m.th, tw = m.tw, ts = m.ts;
    if (!PF || PF.n !== N) PF = { n: N, g: new Float32Array(N), f: new Float32Array(N), par: new Int32Array(N), seen: new Uint32Array(N), closed: new Uint32Array(N), gen: 0, heap: [] };
    let start = tileAt(S, sx, sy), goal0 = tileAt(S, tx, ty); if (start < 0 || goal0 < 0) return null;
    const goal = nearestPassable(S, cls, goal0, 10); if (goal < 0) return null;
    if (!passable(S, cls, start)) { const s2 = nearestPassable(S, cls, start, 12); if (s2 < 0) return null; start = s2; }
    const fin = goal === goal0 ? { x: tx, y: ty } : { x: (goal % tw + .5) * ts, y: (((goal / tw) | 0) + .5) * ts };
    if (start === goal) return [fin];
    const P = PF; P.gen++; const gen = P.gen, heap = P.heap; heap.length = 0;
    const gx = goal % tw, gy = (goal / tw) | 0;
    const hf = i => { const dx = Math.abs(i % tw - gx), dy = Math.abs(((i / tw) | 0) - gy); return (dx + dy) + (1.4142 - 2) * Math.min(dx, dy); };
    const push = i => { heap.push(i); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (P.f[heap[p]] <= P.f[heap[k]]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let s = k; if (l < heap.length && P.f[heap[l]] < P.f[heap[s]]) s = l; if (r < heap.length && P.f[heap[r]] < P.f[heap[s]]) s = r; if (s === k) break; [heap[s], heap[k]] = [heap[k], heap[s]]; k = s; } } return top; };
    P.g[start] = 0; P.f[start] = hf(start); P.seen[start] = gen; P.par[start] = -1; push(start);
    let best = start, bh = hf(start), found = false, exp = 0;
    const expCap = Math.max(6000, Math.min(14000, Math.round(6000 * (N / 4900))));
    while (heap.length && exp < expCap) {
      const c = pop(); if (P.closed[c] === gen) continue; P.closed[c] = gen; exp++;
      if (c === goal) { found = true; break; }
      const h = hf(c); if (h < bh) { bh = h; best = c; }
      const cx = c % tw, cy = (c / tw) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= tw || ny >= m.th) continue;
        const k = ny * tw + nx; if (P.closed[k] === gen || !passable(S, cls, k)) continue;
        if (dx && dy) {
          // a diagonal step must not cut a corner through a tile that is impassable or a cliff away
          const n1 = cy * tw + nx, n2 = ny * tw + cx;
          if (!passable(S, cls, n1) || !passable(S, cls, n2)) continue;
          if (S.map.height) { const H = S.map.height, hc = H[c] || 0, hk = H[k] || 0, h1 = H[n1] || 0, h2 = H[n2] || 0;
            if (!climbOk(cls, typ, Math.abs(h1 - hc)) || !climbOk(cls, typ, Math.abs(h2 - hc)) || !climbOk(cls, typ, Math.abs(hk - h1)) || !climbOk(cls, typ, Math.abs(hk - h2))) continue; }
        }
        const dh = S.map.height ? Math.abs((S.map.height[k] || 0) - (S.map.height[c] || 0)) : 0;
        if (!climbOk(cls, typ, dh)) continue;
        const g = P.g[c] + (dx && dy ? 1.4142 : 1) * (1 + (climbMax(cls, typ) > 10 ? 0 : dh * 6));
        if (P.seen[k] !== gen || g < P.g[k]) { P.seen[k] = gen; P.g[k] = g; P.f[k] = g + hf(k); P.par[k] = c; push(k); }
      }
    }
    let end = found ? goal : best; const tiles = [];
    while (end !== -1 && end !== start) { tiles.push(end); end = P.par[end]; }
    tiles.reverse();
    const pts = tiles.map(i => ({ x: (i % tw + .5) * ts, y: (((i / tw) | 0) + .5) * ts }));
    if (found) pts[pts.length - 1] = fin;
    // string pulling
    const out = []; let ax = sx, ay = sy, i = 0;
    while (i < pts.length) { let j = Math.min(pts.length - 1, i + 14); while (j > i && !losWide(S, cls, ax, ay, pts[j].x, pts[j].y, typ, 11)) j--; out.push(pts[j]); ax = pts[j].x; ay = pts[j].y; i = j + 1; }
    return out;
  }

  // ---------------- spatial grid ----------------
  const GC = 160;
  function buildGrid(S) {
    const gw = Math.ceil(S.W / GC), n = gw * gw;
    if (!S.grid || S.grid.length !== n) S.grid = Array.from({ length: n }, () => []); else for (const c of S.grid) c.length = 0;
    S.gw = gw;
    for (const e of S.ents) { if (e.dead || e.carried) continue; const gx = Math.min(gw - 1, Math.max(0, (e.x / GC) | 0)), gy = Math.min(gw - 1, Math.max(0, (e.y / GC) | 0)); S.grid[gy * gw + gx].push(e); }
  }
  function query(S, x, y, r, fn) {
    const gw = S.gw, x0 = Math.max(0, ((x - r) / GC) | 0), x1 = Math.min(gw - 1, ((x + r) / GC) | 0), y0 = Math.max(0, ((y - r) / GC) | 0), y1 = Math.min(gw - 1, ((y + r) / GC) | 0);
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) for (const e of S.grid[gy * gw + gx]) fn(e);
  }
  function domainOf(S, e) {
    if (e.cls === 'air') return 'air'; if (e.cls === 'sub') return 'sub'; if (e.cls === 'ship') return 'naval';
    if (e.kind === 'building') return D[e.type].water ? 'naval' : 'ground';
    if ((e.cls === 'hover' || D[e.type].move === 'amph') && isWater(S, e.x, e.y)) return 'naval';
    return 'ground';
  }
  function findTarget(S, e, wp, range) {
    let best = null, bs = 1e9; const dom = (WT[wp.type] && WT[wp.type].dom) || ['ground', 'naval', 'air', 'sub'];
    query(S, e.x, e.y, range + 40, t => {
      if (allied(S, t.owner, e.owner) || t.dead || t.carried || t.cloak || (D[t.type] && D[t.type].mine)) return;
      const d = hyp(t.x - e.x, t.y - e.y) - t.r; if (d > range) return;
      if (!dom.includes(domainOf(S, t))) return;
      if (!canSee(S, e, t)) return;
      const pl = S.players[e.owner], df = (pl && pl.ai && !pl.passive) ? normDiff(pl.diff) : 'medium';
      let sc = d;
      if (df === 'easy') sc = d;
      else {
        sc = d - (t.kind === 'unit' ? 60 : 0) - (D[t.type].weapons.length ? 40 : 0);
        if (df === 'hard') sc -= (t.type === 'commander' ? 140 : 0) + (D[t.type].makes ? 50 : 0);
      }
      if (sc < bs) { bs = sc; best = t; }
    });
    return best;
  }
  const canHit = (S, wp, t) => ((WT[wp.type] && WT[wp.type].dom) || ['ground', 'naval', 'air', 'sub']).includes(domainOf(S, t));

  // ---------------- commands ----------------
  const PATHED = { move: 1, amove: 1, build: 1, load: 1, site: 1, reclaim: 1, patrol: 1, assist: 1, capture: 1, overload: 1 };
  const CAP_W = 300, CAP_PAD = 90, CAP_DECAY = 0.04;
  const OVER_RANGE = 140, OVER_DMG = 4000, OVER_AOE = 22, OVER_E = 750, OVER_CD = 45, CLOAK_E = 40;
  const FIRE_HOLD = 0, FIRE_RETURN = 1, FIRE_WILL = 2, FIRE_RETURN_T = 150;
  const STANCE_HOLD = 0, STANCE_MANEUVER = 1, STANCE_ROAM = 2;
  const VET_MAX = 3, VET_HP = 0.10, VET_DMG = 0.08, VET_RELOAD = 0.08;
  const fireMode = e => (e.fire == null ? FIRE_WILL : e.fire);
  const stanceOf = e => (e.stance == null ? STANCE_MANEUVER : e.stance);
  const vetCost = type => Math.max(80, (D[type] && D[type].cost[0]) || 80);
  const vetThresh = (type, rank) => { const c = vetCost(type); return rank <= 0 ? 0 : rank === 1 ? c : rank === 2 ? c * 3 : c * 7; };
  const vetDmg = (e, dmg) => dmg * (1 + VET_DMG * (e.rank || 0));
  const vetRate = (e, rate) => Math.max(4, Math.round(rate * (1 - VET_RELOAD * (e.rank || 0))));
  const vetAim = (e) => 0.3 * (1 - 0.12 * (e.rank || 0));
  function applyRank(S, e, r) {
    const base = D[e.type].hp, oldMax = e.maxhp;
    e.rank = r;
    e.maxhp = Math.round(base * (1 + VET_HP * r));
    if (e.maxhp > oldMax) e.hp += e.maxhp - oldMax;
    if (S && S.fx) S.fx.push({ k: 'rank', x: e.x, y: e.y, r, o: e.owner, t: S.tick, id: e.id });
  }
  function grantXp(S, e, amt) {
    if (!e || e.kind !== 'unit' || e.dead || !(amt > 0)) return;
    e.xp = (e.xp || 0) + amt;
    while ((e.rank || 0) < VET_MAX && e.xp >= vetThresh(e.type, (e.rank || 0) + 1)) applyRank(S, e, (e.rank || 0) + 1);
  }
  function canCapture(t) { return !!(t && !t.dead && !t.carried && t.type !== 'commander'); }
  function captureRange(t) { return (t.r || 16) + CAP_PAD; }
  function captureWork(type) { return Math.max(400, (D[type] && D[type].bt) || 400); }
  function finishCapture(S, t, p) {
    t.owner = p; t.cap = null; t.q = null; t.path = null; t.needPath = false; t.stuck = 0; t.sd = 0;
    if (t.order) t.order = null;
    if (t.queue) { t.queue = []; t.qp = 0; }
    if (t.cargo) {
      const c = S.byId.get(t.cargo);
      if (c && !c.dead) { c.owner = p; c.q = null; c.order = null; c.path = null; }
    }
    S.fx.push({ k: 'capture', x: t.x, y: t.y, o: p, t: S.tick, id: t.id });
    for (const e of S.ents) if (e.order && e.order.t === 'capture' && e.order.id === t.id) setOrder(e, null);
  }
  function setOrder(e, o) { if (!o && e.q && e.q.length) o = e.q.shift(); if (e.q && !e.q.length) e.q = null; if (o) e.park = null; e.order = o; e.path = null; e.needPath = !!(o && PATHED[o.t]) && e.cls !== 'air'; e.stuck = 0; e.stallN = 0; e.stallTry = 0; e.stallKey = 0; if (e.landed && o && (PATHED[o.t] || o.t === 'attack')) e.landed = 0; }
  // give an order now, or append it (shift-queue) when c.qd is set and the unit is busy
  function give(e, o, qd) { if (qd && (e.order || (e.q && e.q.length))) { if (!e.q) e.q = []; if (e.q.length < 24) e.q.push(o); } else { e.q = null; setOrder(e, o); } }
  function formSpacing(us) {
    let r = 12;
    for (const e of us) if (e && e.r > r) r = e.r;
    return Math.max(40, Math.round(r * 2.6));
  }
  function groupHeading(S, us, cx, cy) {
    let hx = 0, hy = 0;
    for (const e of us) { const a = e.hd || e.aim || 0; hx += Math.cos(a); hy += Math.sin(a); }
    if (Math.hypot(hx, hy) < 0.25) { hx = (S.W / 2) - cx; hy = (S.H / 2) - cy; }
    if (Math.hypot(hx, hy) < 0.25) { hx = 1; hy = 0; }
    return [hx, hy];
  }
  function clampSlot(S, s) {
    return { x: Math.max(20, Math.min(S.W - 20, s.x)), y: Math.max(20, Math.min(S.H - 20, s.y)) };
  }
  function formSlots(n, form, x, y, hx, hy, sp) {
    sp = sp || 40;
    const d0 = Math.hypot(hx, hy) || 1; hx /= d0; hy /= d0;
    const rx = -hy, ry = hx, out = [];
    if (form === 1) { for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2; out.push({ x: x + rx * k * sp, y: y + ry * k * sp }); } }
    else if (form === 2) {
      // Chevron: 1 tip at the front, then rows 2, 3, 4... A short last row spans the full
      // width of that rank so the arms stay on the V, not bunched in the middle.
      out.push({ x, y }); let i = 1, row = 1;
      while (i < n) {
        const full = row + 1, rowN = Math.min(full, n - i);
        for (let j = 0; j < rowN; j++, i++) {
          let k;
          if (rowN === 1) k = 0;
          else if (rowN === full) k = j - (full - 1) / 2;
          else k = (j / (rowN - 1) - 0.5) * (full - 1);
          out.push({ x: x - hx * row * sp + rx * k * sp, y: y - hy * row * sp + ry * k * sp });
        }
        row++;
      }
    } else if (form === 3) { for (let i = 0; i < n; i++) out.push({ x: x - hx * i * sp, y: y - hy * i * sp }); }
    else {
      // Square-ish lattice. Short back rows stay on the same column lines
      // (e.g. 8 units = 3x3 minus the back-centre), never half-step off the grid.
      const cols = Math.max(1, Math.ceil(Math.sqrt(n)));
      const rows = Math.ceil(n / cols);
      const rowIdx = (rowN) => {
        if (rowN >= cols) return Array.from({ length: cols }, (_, j) => j);
        if (rowN === cols - 1 && cols % 2 === 1) return Array.from({ length: cols }, (_, j) => j).filter(j => j !== (cols - 1) / 2);
        const start = Math.floor((cols - rowN) / 2);
        return Array.from({ length: rowN }, (_, j) => start + j);
      };
      let i = 0;
      for (let row = 0; row < rows; row++) {
        const rowN = row === rows - 1 ? n - i : cols;
        const idx = rowIdx(rowN);
        for (let j = 0; j < idx.length; j++, i++) {
          const cx = idx[j] - (cols - 1) / 2;
          out.push({ x: x + rx * cx * sp - hx * row * sp, y: y + ry * cx * sp - hy * row * sp });
        }
      }
    }
    return out;
  }
  // Shift every slot by the same offset so the shape stays intact while missing
  // non-selected units (Commander, etc.) and buildings.
  function offsetSlots(S, us, slots) {
    const n = slots.length; if (!n) return slots;
    const cx = slots.reduce((s, p) => s + p.x, 0) / n, cy = slots.reduce((s, p) => s + p.y, 0) / n;
    const span = slots.reduce((m, p) => Math.max(m, hyp(p.x - cx, p.y - cy)), 0);
    const pad = 28, ids = new Set(us.map(e => e.id));
    const blockers = [];
    for (const e of S.ents) {
      if (e.dead || e.carried || ids.has(e.id)) continue;
      if (hyp(e.x - cx, e.y - cy) < span + e.r + pad + 240) blockers.push(e);
    }
    const ok = (ox, oy) => {
      for (const s of slots) {
        const x = s.x + ox, y = s.y + oy;
        if (x < 28 || y < 28 || x > S.W - 28 || y > S.H - 28) return false;
        for (const b of blockers) if (hyp(x - b.x, y - b.y) < b.r + pad) return false;
      }
      return true;
    };
    if (ok(0, 0)) return slots;
    const step = 36;
    for (let r = 1; r <= 16; r++) {
      for (let k = 0; k < 12; k++) {
        const a = (k + ((r & 1) ? 0.5 : 0)) * (Math.PI / 6);
        const ox = Math.cos(a) * r * step, oy = Math.sin(a) * r * step;
        if (ok(ox, oy)) return slots.map(s => ({ x: s.x + ox, y: s.y + oy }));
      }
    }
    return slots;
  }
  function assignSlots(us, slots) {
    const used = new Uint8Array(slots.length), out = new Array(us.length);
    const order = us.map((e, i) => i).sort((a, b) => us[a].id - us[b].id);
    for (const ui of order) {
      let best = -1, bd = 1e15;
      for (let i = 0; i < slots.length; i++) if (!used[i]) {
        const d = hyp(us[ui].x - slots[i].x, us[ui].y - slots[i].y);
        if (d < bd) { bd = d; best = i; }
      }
      used[best] = 1; out[ui] = slots[best];
    }
    return out;
  }
  function layoutForm(S, us, form, x, y, hx, hy) {
    const raw = formSlots(us.length, form, x, y, hx, hy, formSpacing(us)).map(s => clampSlot(S, s));
    // Only shift a real formation; a single unit must be allowed to walk onto the clicked point
    // (builders and the Commander would otherwise get pushed off their build/rally target).
    if (us.length < 2) return raw;
    return assignSlots(us, offsetSlots(S, us, raw));
  }
  // Move every formation slot onto ground the unit can actually stand on (land units never get a slot
  // in the sea or on a cliff top they cannot climb to; ships never get one on land).
  function fitSlots(S, us, slots) {
    const m = S.map, taken = new Set();
    return slots.map((s, i) => {
      const e = us[i], cls = D[e.type].move; if (cls === 'air') return s;
      let k = tileAt(S, s.x, s.y); if (k < 0) return s;
      if (passable(S, cls, k) && !taken.has(k + ':' + cls)) { taken.add(k + ':' + cls); return s; }
      const x0 = k % m.tw, y0 = (k / m.tw) | 0;
      for (let r = 1; r <= 14; r++) {
        let best = -1, bd = 1e9;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = x0 + dx, y = y0 + dy; if (x < 0 || y < 0 || x >= m.tw || y >= m.th) continue;
          const j = y * m.tw + x; if (!passable(S, cls, j) || taken.has(j + ':' + cls)) continue;
          const dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = j; }
        }
        if (best >= 0) { taken.add(best + ':' + cls); return { x: (best % m.tw + .5) * m.ts, y: (((best / m.tw) | 0) + .5) * m.ts }; }
      }
      return s;
    });
  }
  function apply(S, c) {
    const pl = S.players[c.p]; if (!pl || !pl.alive) return;
    const own = id => { const e = S.byId.get(id); return e && !e.dead && e.owner === c.p ? e : null; };
    const units = () => (c.ids || []).map(own).filter(e => e && e.kind === 'unit' && !e.carried);
    switch (c.t) {
      case 'move': {
        const us = units(); const n = us.length; if (!n) return;
        const cx0 = us.reduce((s, e) => s + e.x, 0) / n, cy0 = us.reduce((s, e) => s + e.y, 0) / n;
        let hx = c.x - cx0, hy = c.y - cy0;
        if (Math.hypot(hx, hy) < 8) { const h = groupHeading(S, us, cx0, cy0); hx = h[0]; hy = h[1]; }
        const slots = fitSlots(S, us, layoutForm(S, us, pl.form || 0, c.x, c.y, hx, hy));
        const gr = Math.round(formSpacing(us) * Math.sqrt(n) * 0.8 + 40);
        us.forEach((e, i) => {
          give(e, { t: c.am ? 'amove' : 'move', x: slots[i].x, y: slots[i].y, form: 1, gr }, c.qd);
        });
        break;
      }
      case 'attack': { const t = S.byId.get(c.target); if (!t || t.dead || allied(S, t.owner, c.p)) return; for (const e of units()) if (D[e.type].weapons.length || D[e.type].kamikaze) give(e, { t: 'attack', id: t.id }, c.qd); break; }
      case 'build': {
        const e = own(c.id); if (!e || !canBuild(e, c.b)) return;
        const s = siteFor(S, c.b, c.x, c.y); if (!s || !canPlace(S, c.b, s.x, s.y)) return;
        if (c.qd && (e.order || (e.q && e.q.length))) { give(e, { t: 'site', b: c.b, x: s.x, y: s.y }, true); return; }
        e.q = null;
        const b = addEnt(S, c.p, c.b, s.x, s.y); b.done = false; b.prog = 0; b.hp = 1; vacateFootprint(S, b);
        setOrder(e, { t: 'build', id: b.id }); break;
      }
      case 'assist': {
        const b = own(c.target); if (!b) return;
        for (const e of units()) {
          if (e === b) continue;
          give(e, { t: 'assist', id: b.id, until: c.dur ? S.tick + c.dur : 0 }, c.qd);
        }
        break;
      }
      case 'capture': {
        const t = S.byId.get(c.target);
        if (!t || allied(S, t.owner, c.p) || !canCapture(t)) return;
        for (const e of units()) if (e.type === 'commander') give(e, { t: 'capture', id: t.id }, c.qd);
        break;
      }
      case 'overload': {
        const t = c.target ? S.byId.get(c.target) : null;
        if (t && (t.dead || allied(S, t.owner, c.p) || t.carried)) return;
        for (const e of units()) if (e.type === 'commander') give(e, t ? { t: 'overload', id: t.id } : { t: 'overload', x: c.x, y: c.y }, c.qd);
        break;
      }
      case 'cloak': {
        for (const e of units()) if (e.type === 'commander') e.cloak = c.on == null ? (e.cloak ? 0 : 1) : (c.on ? 1 : 0);
        break;
      }
      case 'reclaim': {
        const bld = c.target ? own(c.target) : null;
        if (bld && bld.kind === 'building') {
          for (const e of units()) if (D[e.type].W) give(e, { t: 'reclaim', bid: bld.id, x: bld.x, y: bld.y, fid: 0, ar: 0, skip: [], tt: 0, until: c.dur ? S.tick + c.dur : 0 }, c.qd);
          break;
        }
        const f = c.fid ? getFeat(S, c.fid) : null; if (!f && !c.ar) return;
        for (const e of units()) if (D[e.type].W) give(e, { t: 'reclaim', fid: f ? f.id : 0, x: f ? f.x : c.x, y: f ? f.y : c.y, ax: f ? f.x : c.x, ay: f ? f.y : c.y, ar: Math.min(400, c.ar || 0), mo: c.mo ? 1 : 0, skip: [], tt: 0, until: c.dur ? S.tick + c.dur : 0 }, c.qd);
        break;
      }
      case 'sd': {
        const list = (c.ids || []).map(own).filter(Boolean);
        if (!list.length) return;
        if (list.some(e => e.sd)) { for (const e of list) e.sd = 0; }
        else { for (const e of list) e.sd = S.tick + 150; }
        break;
      }
      case 'patrol': {
        const us = units(); const n = us.length; if (!n) return;
        const cx0 = us.reduce((s, e) => s + e.x, 0) / n, cy0 = us.reduce((s, e) => s + e.y, 0) / n;
        let hx = c.x - cx0, hy = c.y - cy0;
        if (Math.hypot(hx, hy) < 8) { const h = groupHeading(S, us, cx0, cy0); hx = h[0]; hy = h[1]; }
        const slots = layoutForm(S, us, pl.form || 0, c.x, c.y, hx, hy);
        us.forEach((e, i) => {
          const s = slots[i];
          give(e, { t: 'patrol', x: s.x, y: s.y, ax: e.x, ay: e.y, bx: s.x, by: s.y, sb: 0, sf: 0, form: 1 }, c.qd);
        });
        break;
      }
      case 'queue': { const f = own(c.id); if (!f || !D[f.type].makes || !D[f.type].makes.includes(c.u)) return; for (let k = 0; k < (c.n || 1) && f.queue.length < 30; k++) f.queue.push(c.u); break; }
      case 'dequeue': {
        const f = own(c.id); if (!f || !f.queue) return;
        const refundHead = () => {
          if (f.qp > 0 && f.queue[0]) {
            const u = D[f.queue[0]];
            if (u) {
              const pl = S.players[f.owner];
              pl.m = Math.min(pl.capM, pl.m + u.cost[0] * f.qp);
              pl.e = Math.min(pl.capE, pl.e + u.cost[1] * f.qp);
            }
          }
          f.qp = 0;
        };
        if (c.all) {
          for (let i = f.queue.length - 1; i >= 0; i--) if (f.queue[i] === c.u) {
            if (i === 0) refundHead();
            f.queue.splice(i, 1);
          }
        } else {
          const i = f.queue.lastIndexOf(c.u);
          if (i >= 0) {
            if (i === 0) refundHead();
            f.queue.splice(i, 1);
          }
        }
        break;
      }
      case 'rally': { const f = own(c.id); if (f && f.kind === 'building' && isFinite(c.x) && isFinite(c.y)) { f.rally = { x: Math.max(0, Math.min(S.W, Math.round(c.x))), y: Math.max(0, Math.min(S.H, Math.round(c.y))) }; f.outN = 0; } break; }
      case 'repeat': {
        const list = (c.ids || (c.id != null ? [c.id] : [])).map(own).filter(e => e && D[e.type].makes);
        for (const f of list) f.rep = c.on == null ? (f.rep ? 0 : 1) : (c.on ? 1 : 0);
        break;
      }
      case 'fire': {
        const v = Math.max(0, Math.min(2, c.v | 0));
        const list = (c.ids || []).map(own).filter(Boolean);
        for (const e of list) if (D[e.type].weapons.length) e.fire = v;
        break;
      }
      case 'stance': {
        const v = Math.max(0, Math.min(2, c.v | 0));
        for (const e of units()) e.stance = v;
        break;
      }
      case 'form': {
        const v = Math.max(0, Math.min(3, c.v | 0));
        pl.form = v;
        const facts = (c.ids || []).map(own).filter(e => e && e.kind === 'building' && D[e.type].makes);
        for (const f of facts) f.form = v;
        const us = units();
        if (us.length >= 2) {
          const n = us.length, cx0 = us.reduce((s, e) => s + e.x, 0) / n, cy0 = us.reduce((s, e) => s + e.y, 0) / n;
          const h = groupHeading(S, us, cx0, cy0);
          const slots = layoutForm(S, us, v, cx0, cy0, h[0], h[1]);
          us.forEach((e, i) => { give(e, { t: 'move', x: slots[i].x, y: slots[i].y, form: 1 }, c.qd); });
        }
        break;
      }
      case 'speed': { const v = c.v | 0; if (v === 1 || v === 2 || v === 4) S.speed = v; break; }
      case 'share': {
        const to = S.players[c.to | 0];
        if (!to || to.id === pl.id || !to.alive || !allied(S, pl.id, to.id)) break;
        const sendM = Math.max(0, Math.min(pl.m, Math.round(+c.m || 0)));
        const sendE = Math.max(0, Math.min(pl.e, Math.round(+c.e || 0)));
        if (sendM <= 0 && sendE <= 0) break;
        pl.m -= sendM; pl.e -= sendE;
        to.m = Math.min(to.capM, to.m + sendM);
        to.e = Math.min(to.capE, to.e + sendE);
        S.fx.push({ k: 'share', o: pl.id, to: to.id, m: sendM, e: sendE, t: S.tick });
        break;
      }
      case 'stop': for (const e of units()) { e.q = null; setOrder(e, null); } break;
      case 'load': { const t = own(c.target); if (!t || t.kind !== 'unit' || t.cls === 'air' || t.cls === 'ship' || t.cls === 'sub' || t.type === 'commander' && false) return; for (const e of units()) if (D[e.type].carry && !e.cargo) { setOrder(e, { t: 'load', id: t.id }); break; } break; }
      case 'unload': for (const e of units()) if (e.cargo) unload(S, e); break;
      case 'nuke': { const s = own(c.id); if (!s || s.type !== 'nuke' || !s.done || s.stock < 1) return; s.stock--; S.proj.push(takeProj({ k: 'nuke', x: s.x, y: s.y, sx: s.x, sy: s.y, tx: c.x, ty: c.y, spd: 5, o: c.p, t: 0 })); S.fx.push({ k: 'launch', x: s.x, y: s.y, o: c.p, t: S.tick }); break; }
    }
  }
  function unload(S, e) {
    const u = S.byId.get(e.cargo); e.cargo = 0; if (!u) return;
    const cls = D[u.type].move; let x = e.x, y = e.y;
    if (!terrainOk(S, cls, x, y)) { const i = nearestPassable(S, cls, tileAt(S, x, y), 4); if (i < 0) { e.cargo = u.id; return; } x = (i % S.map.tw + .5) * S.map.ts; y = (((i / S.map.tw) | 0) + .5) * S.map.ts; }
    u.carried = false; u.x = u.px = x; u.y = u.py = y; setOrder(u, null);
  }

  // ---------------- movement ----------------
  function moveStep(S, e, tx, ty, sp) {
    const d = D[e.type], cls = d.move, dx = tx - e.x, dy = ty - e.y, dist = hyp(dx, dy);
    if (e.landed) return dist;
    if (cls === 'amph' && isWater(S, e.x, e.y)) sp *= 0.65;
    if (dist < 0.01) return 0;
    const want = Math.atan2(dy, dx);
    if (cls === 'air') {
      e.hd = turnTo(e.hd, want, d.turn); const s = Math.min(sp, dist + (dist > 40 ? 0 : 0));
      e.x += Math.cos(e.hd) * s; e.y += Math.sin(e.hd) * s; e.x = Math.max(0, Math.min(S.W, e.x)); e.y = Math.max(0, Math.min(S.H, e.y));
      return hyp(tx - e.x, ty - e.y);
    }
    const fromI = tileAt(S, e.x, e.y);
    const look = Math.min(sp, dist);
    const lookI = tileAt(S, e.x + dx / dist * look, e.y + dy / dist * look);
    if (fromI >= 0 && lookI >= 0 && S.map.height) sp *= slopeMul(cls, e.cls, Math.abs((S.map.height[lookI] || 0) - (S.map.height[fromI] || 0)));
    e.hd = turnTo(e.hd, want, d.turn);
    const align = Math.cos(Math.min(Math.PI / 2, angDiff(e.hd, want)));
    const s = Math.min(sp * Math.max(0.15, align), dist), nx = e.x + dx / dist * s, ny = e.y + dy / dist * s;
    if (terrainOk(S, cls, nx, ny, e.cls, fromI)) { e.x = nx; e.y = ny; }
    else if (terrainOk(S, cls, nx, e.y, e.cls, fromI)) { e.x = nx; e.stuck++; }
    else if (terrainOk(S, cls, e.x, ny, e.cls, fromI)) { e.y = ny; e.stuck++; }
    else e.stuck += 2;
    return dist - s;
  }
  // follow path (if any) toward (tx,ty); returns remaining straight-line distance to final target
  function travel(S, e, tx, ty) {
    const d = D[e.type];
    if (e.stuck > 24 && d.move !== 'air') { e.needPath = true; e.stuck = 0; }
    if (e.path && e.path.length) {
      const p = e.path[0]; const rem = moveStep(S, e, p.x, p.y, d.speed);
      if (rem < 4 || (e.path.length > 1 && rem < 22 && los(S, d.move, e.x, e.y, e.path[1].x, e.path[1].y, e.cls))) e.path.shift();
      return hyp(tx - e.x, ty - e.y);
    }
    return moveStep(S, e, tx, ty, d.speed);
  }

  // ---------------- combat ----------------
  const projFree = [];
  function takeProj(o) {
    const p = projFree.pop();
    if (!p) return o;
    for (const k in p) delete p[k];
    return Object.assign(p, o);
  }
  function dropProj(p) { if (p && projFree.length < 480) projFree.push(p); }
  function fireWeapon(S, e, k, wp, t) {
    e.cds[k] = vetRate(e, wp.rate); e.cloak = 0;
    const spec = WT[wp.type], ang = Math.atan2(t.y - e.y, t.x - e.x), dmg = vetDmg(e, wp.dmg);
    const mx = e.x + Math.cos(ang) * e.r, my = e.y + Math.sin(ang) * e.r;
    S.fx.push({ k: 'shot', w: wp.type, x: mx, y: my, x2: t.x, y2: t.y, o: e.owner, t: S.tick, id: e.id });
    if (wp.type === 'laser') { damage(S, t, dmg, e.owner, e); S.fx.push({ k: 'hit', w: 'laser', x: t.x, y: t.y, t: S.tick }); return; }
    if (wp.type === 'bomb') { S.proj.push(takeProj({ k: 'bomb', x: e.x, y: e.y, tx: e.x + Math.cos(e.hd) * 30, ty: e.y + Math.sin(e.hd) * 30, spd: 0, ttl: 12, dmg, aoe: wp.aoe, o: e.owner, sid: e.id, t: 0, dom: spec.dom })); return; }
    S.proj.push(takeProj({ k: wp.type, x: mx, y: my, sx: mx, sy: my, tx: t.x, ty: t.y, tid: spec.home ? t.id : 0, spd: spec.spd, dmg, aoe: wp.aoe, o: e.owner, sid: e.id, t: 0, ttl: 260, dom: spec.dom }));
  }
  function damage(S, t, dmg, from, atk) {
    if (t.dead) return;
    const dealt = Math.min(Math.max(0, t.hp), dmg);
    t.hp -= dmg; t.lastHit = S.tick; t.lastFrom = from;
    if (atk) t.lastAtk = atk.id;
    if (atk && atk.kind === 'unit' && !allied(S, atk.owner, t.owner)) grantXp(S, atk, dealt);
  }
  function weapons(S, e, forced) {
    const d = D[e.type]; if (!d.weapons.length || e.carried) return;
    const fm = fireMode(e);
    const returning = fm === FIRE_RETURN && e.lastHit && (S.tick - e.lastHit) < FIRE_RETURN_T && e.lastFrom != null && e.lastFrom !== e.owner;
    const canAuto = fm === FIRE_WILL || returning;
    const canForced = canAuto || (e.order && e.order.t === 'attack');
    let aimed = false;
    for (let k = 0; k < d.weapons.length; k++) {
      const wp = d.weapons[k]; if (e.cds[k] > 0) e.cds[k]--;
      let t = null;
      const wr = rangeOf(S, e, wp);
      if (forced && canForced && !forced.dead && canHit(S, wp, forced) && canSee(S, e, forced) && hyp(forced.x - e.x, forced.y - e.y) - forced.r <= wr) t = forced;
      else if (canAuto && e.cds[k] <= 1) t = findTarget(S, e, wp, wr);
      if (!t) continue;
      const want = Math.atan2(t.y - e.y, t.x - e.x);
      if (k === 0) { e.aim = turnTo(e.aim, want, d.turn * 1.6); aimed = true; }
      if (e.cds[k] <= 0 && (k > 0 || angDiff(e.aim, want) < vetAim(e) || e.cls === 'air' || e.cls === 'bot')) fireWeapon(S, e, k, wp, t);
    }
    if (!aimed && e.kind === 'unit') e.aim = turnTo(e.aim, e.hd, d.turn);
  }
  function maxRangeVs(S, e, t) { let r = 0; for (const wp of D[e.type].weapons) if (canHit(S, wp, t)) r = Math.max(r, rangeOf(S, e, wp)); return r; }

  // builder works on b: construct a nanoframe, repair, or assist a factory's current unit. Returns false when there is nothing to do.
  function doBuild(S, e, b, reqs, guard) {
    const d = D[e.type];
    if (!b || b.dead || b.carried) return false;
    const fac = b.done && D[b.type].makes && b.owner === e.owner;
    const work = !b.done || b.hp < b.maxhp || (fac && b.queue.length > 0);
    if (!work && !(guard && fac)) return false;
    if (hyp(b.x - e.x, b.y - e.y) > b.r + 100) { travel(S, e, b.x, b.y); return true; }
    e.path = null; if (d.move === 'air') moveStep(S, e, b.x, b.y, d.speed * 0.4);
    if (!work) return true;
    e.hd = d.move === 'air' ? e.hd : turnTo(e.hd, Math.atan2(b.y - e.y, b.x - e.x), d.turn);
    e.nano = b.id;
    if (!b.done) { const frac = (d.W / TPS) / D[b.type].bt; reqs.push({ p: e.owner, m: D[b.type].cost[0] * frac, e: D[b.type].cost[1] * frac, b, frac }); }
    else if (b.hp < b.maxhp) { const frac = (d.W / TPS) / D[b.type].bt; b.hp = Math.min(b.maxhp, b.hp + b.maxhp * frac); }
    else { const u = D[b.queue[0]], frac = (d.W / TPS) / u.bt; reqs.push({ p: e.owner, m: u.cost[0] * frac, e: u.cost[1] * frac, fac: b, frac }); }
    return true;
  }
  // reclaim feature o.fid (or, for area reclaim, the next one within o.ar of o.ax,o.ay). Returns false when finished.
  function doDecon(S, e, b) {
    if (!b || b.dead || b.kind !== 'building' || b.owner !== e.owner) return false;
    const d = D[e.type], bd = D[b.type];
    if (hyp(b.x - e.x, b.y - e.y) > b.r + 100) { travel(S, e, b.x, b.y); return true; }
    e.path = null;
    if (d.move === 'air') moveStep(S, e, b.x, b.y, d.speed * 0.4);
    else e.hd = turnTo(e.hd, Math.atan2(b.y - e.y, b.x - e.x), d.turn);
    e.rcx = b.x; e.rcy = b.y;
    const frac = (d.W / TPS) / bd.bt, before = b.hp;
    b.hp = Math.max(0, b.hp - b.maxhp * frac);
    const refund = bd.cost[0] * (before - b.hp) / b.maxhp;
    const pl = S.players[e.owner];
    pl.m += refund; pl._rm = (pl._rm || 0) + refund;
    if (b.hp <= 1e-4) {
      const sliver = bd.cost[0] * (b.hp / b.maxhp);
      if (sliver > 0) { pl.m += sliver; pl._rm += sliver; }
      b.hp = 0; b.noWreck = 1;
      return false;
    }
    return true;
  }
  function doReclaim(S, e, o) {
    if (o.bid) { const b = S.byId.get(o.bid); return b && !b.dead ? doDecon(S, e, b) : false; }
    const d = D[e.type]; let f = o.fid ? getFeat(S, o.fid) : null;
    if (!f && o.ar) { f = nearestFeat(S, o.ax, o.ay, o.ar, o.skip, o.mo); if (f) { o.fid = f.id; o.x = f.x; o.y = f.y; o.tt = 0; e.path = null; if (d.move !== 'air' && hyp(f.x - e.x, f.y - e.y) > 240) e.needPath = true; } }
    if (!f) return false;
    const R = 14 + 90;
    if (hyp(f.x - e.x, f.y - e.y) > R) { travel(S, e, f.x, f.y); if (++o.tt > 450) { if (o.skip) { o.skip.push(f.id); if (o.skip.length > 12) o.skip.shift(); } o.fid = 0; return !!o.ar; } return true; }
    e.path = null; if (d.move === 'air') moveStep(S, e, f.x, f.y, d.speed * 0.4);
    else e.hd = turnTo(e.hd, Math.atan2(f.y - e.y, f.x - e.x), d.turn);
    e.rcx = f.x; e.rcy = f.y;
    const pl = S.players[e.owner], frac = Math.min(f.left, (d.W / TPS) / f.rt);
    pl.m += f.m * frac; pl.e += f.e * frac; pl._rm = (pl._rm || 0) + f.m * frac; pl._re = (pl._re || 0) + f.e * frac;
    f.left -= frac;
    if (f.left <= 1e-4) { removeFeat(S, f); o.fid = 0; return !!o.ar || false; }
    return true;
  }
  function assistJob(S, t, seen) {
    if (!t || t.dead || (seen && seen.has(t.id))) return null;
    if (!seen) seen = new Set();
    seen.add(t.id);
    if (t.kind === 'building') return t;
    if (t.nano) { const j = S.byId.get(t.nano); if (j && !j.dead) return j; }
    if (t.order && (t.order.t === 'build' || t.order.t === 'assist') && t.order.id) {
      const j = S.byId.get(t.order.id);
      if (j && j.kind === 'building' && !j.dead) return j;
      if (j && j.kind === 'unit') return assistJob(S, j, seen);
    }
    return null;
  }
  function escortSlot(S, e, t) {
    const ids = [];
    for (const u of S.ents) if (!u.dead && u.order && u.order.t === 'assist' && u.order.id === t.id) ids.push(u.id);
    ids.sort((a, b) => a - b);
    const i = ids.indexOf(e.id);
    return { i: i < 0 ? 0 : i, n: Math.max(1, ids.length) };
  }
  function escortFollow(S, e, t) {
    const d = D[e.type], air = d.move === 'air', slot = escortSlot(S, e, t);
    const rad = (t.r || 20) + (air ? 70 : 50);
    const ang = (slot.i / slot.n) * Math.PI * 2 + (air ? S.tick * 0.035 : 0);
    const tx = t.x + Math.cos(ang) * rad, ty = t.y + Math.sin(ang) * rad;
    const dist = hyp(tx - e.x, ty - e.y);
    if (dist <= (air ? 36 : 24)) {
      if (air) { const tang = ang + Math.PI / 2; moveStep(S, e, e.x + Math.cos(tang) * 50, e.y + Math.sin(tang) * 50, d.speed); }
      return;
    }
    const sp = Math.max(d.speed, (D[t.type] && D[t.type].speed) || 0);
    if (e.stuck > 45 && !air) { e.needPath = true; e.stuck = 0; }
    if (e.path && e.path.length) {
      const p = e.path[0]; const rem = moveStep(S, e, p.x, p.y, sp);
      if (rem < (e.path.length > 1 ? 22 : 4)) e.path.shift();
    } else moveStep(S, e, tx, ty, sp);
  }
  function escortThreat(S, e, t) {
    const d = D[e.type]; if (!d.weapons.length) return null;
    const types = d.weapons.map(w => w.type);
    const airFirst = types.includes('aa') && !types.includes('bomb');
    const groundFirst = types.includes('bomb');
    const reach = Math.max(300, ...d.weapons.map(w => w.range + 80));
    let best = null, bs = 1e9;
    query(S, t.x, t.y, reach, en => {
      if (allied(S, en.owner, e.owner) || en.dead || en.carried) return;
      if (!d.weapons.some(w => canHit(S, w, en))) return;
      const dd = hyp(en.x - t.x, en.y - t.y);
      if (dd > reach) return;
      let sc = dd;
      if (t.lastHit && S.tick - t.lastHit < 90 && t.lastFrom === en.owner) sc -= 400;
      const dom = domainOf(S, en);
      if (airFirst && dom === 'air') sc -= 220;
      if (airFirst && dom !== 'air') sc += 160;
      if (groundFirst && (dom === 'ground' || en.kind === 'building')) sc -= 220;
      if (sc < bs) { bs = sc; best = en; }
    });
    return best;
  }
  function packEx(arr) { let s = ''; for (let i = 0; i < arr.length; i++) s += arr[i] ? '1' : '0'; return s.replace(/(.)\1*/g, r => r.length + r[0] + ','); }
  function unpackEx(arr, str) { if (!str || !arr) return; let i = 0; for (const tok of str.split(',')) { if (!tok) continue; const n = parseInt(tok.slice(0, -1), 10), v = tok[tok.length - 1] === '1' ? 1 : 0; for (let k = 0; k < n && i < arr.length; k++) arr[i++] = v; } }
  function explore(S) {
    const m = S.map, N = m.tw * m.th, ts = m.ts;
    for (const p of S.players) {
      if (!p.explored || p.explored.length !== N) p.explored = new Uint8Array(N);
    }
    for (const e of S.ents) {
      if (e.dead || e.carried) continue;
      const owner = S.players[e.owner];
      if (!owner || !owner.alive) continue;
      const air = e.cls === 'air' || (D[e.type] && D[e.type].move === 'air');
      const sg = sightOf(S, e);
      const tx = (e.x / ts) | 0, ty = (e.y / ts) | 0, sr = (sg + 0.5) | 0;
      if (e._exTx === tx && e._exTy === ty && e._exR === sr && e._exAir === (air ? 1 : 0)) continue;
      e._exTx = tx; e._exTy = ty; e._exR = sr; e._exAir = air ? 1 : 0;
      for (const p of S.players) {
        if (!p.alive || !allied(S, p.id, e.owner)) continue;
        markSight(p.explored, S, e.x, e.y, sg, air);
      }
    }
  }
  // A queued order that makes no progress (position, build, or capture) is retried, then skipped.
  function orderWorking(S, e, o) {
    if (!o) return false;
    if (o.t === 'build' || o.t === 'capture' || o.t === 'reclaim' || o.t === 'assist') {
      const t = S.byId.get(o.id || o.bid);
      if (!t || t.dead) return false;
      return hyp(t.x - e.x, t.y - e.y) <= (t.r || 16) + 130;
    }
    if (o.t === 'overload') {
      const t = o.id ? S.byId.get(o.id) : null;
      const tx = t ? t.x : o.x, ty = t ? t.y : o.y;
      if (tx == null) return false;
      return hyp(tx - e.x, ty - e.y) <= OVER_RANGE + 24;
    }
    return false;
  }
  function watchOrder(S, e) {
    const queued = e.q && e.q.length;
    if (!e.order && queued) { setOrder(e, null); return; }
    const o = e.order;
    if (!o) { e.stallN = 0; e.stallTry = 0; e.stallAx = null; return; }
    // Travelling to a queued build site: sliding along a shore or obstacle barely changes
    // position, but the old check treated any 1px change as progress, so the commander
    // never skipped an unreachable next site and the rest of the queue sat forever.
    // Count progress only when the builder actually covers ground or gets closer.
    if ((o.t === 'site' || o.t === 'build') && D[e.type].move !== 'air') {
      let gx = o.x, gy = o.y, reach = 0, travelling = true;
      if (o.t === 'site') reach = (D[o.b] ? D[o.b].fp * 20 : 40) + 90;
      else {
        const b = S.byId.get(o.id);
        if (!b || b.dead) travelling = false;
        else {
          gx = b.x; gy = b.y; reach = (b.r || 16) + 100;
          if (b.done && b.hp >= b.maxhp) travelling = false;
        }
      }
      const dist = travelling ? hyp(gx - e.x, gy - e.y) : 0;
      if (travelling && dist > reach) {
        if (e.stallAx == null || e.stallOrd !== o) {
          e.stallOrd = o; e.stallAx = e.x; e.stallAy = e.y; e.stallAd = dist; e.stallAt = S.tick;
        }
        const moved = hyp(e.x - e.stallAx, e.y - e.stallAy);
        const closer = e.stallAd - dist;
        if (moved > 16 || closer > 16) {
          e.stallAx = e.x; e.stallAy = e.y; e.stallAd = dist; e.stallAt = S.tick; e.stallTry = 0;
          return;
        }
        if (S.tick - e.stallAt < 5 * TPS) return;
        e.stallAt = S.tick; e.stallAx = e.x; e.stallAy = e.y; e.stallAd = dist;
        e.stallTry = (e.stallTry || 0) + 1;
        if (e.stallTry <= 1) {
          e.path = null; e.stuck = 0;
          e.needPath = e.cls !== 'air';
          return;
        }
        e.stallTry = 0; e.stallAx = null;
        setOrder(e, null);
        return;
      }
    }
    let key = ((e.x | 0) * 131) ^ ((e.y | 0) * 17) ^ (o.t.charCodeAt(0) << 4);
    if (o.t === 'build') { const b = S.byId.get(o.id); if (b) key ^= Math.floor((b.prog || 0) * 200) ^ Math.floor(b.hp); }
    if (o.t === 'capture') { const t = S.byId.get(o.id); if (t && t.cap) key ^= Math.floor((t.cap.v || 0) * 500); }
    if (orderWorking(S, e, o)) key ^= S.tick;
    if (key !== e.stallKey) { e.stallKey = key; e.stallN = 0; if ((e.stallTry || 0) && key) e.stallTry = 0; return; }
    e.stallN = (e.stallN || 0) + 1;
    if (e.stallN < 5 * TPS) return;
    e.stallN = 0;
    e.stallTry = (e.stallTry || 0) + 1;
    if (e.stallTry <= 1) {
      e.path = null; e.stuck = 0;
      e.needPath = !!(PATHED[o.t]) && e.cls !== 'air';
      return;
    }
    e.stallTry = 0;
    setOrder(e, null);
  }
  function updateUnit(S, e, reqs) {
    const d = D[e.type]; const o = e.order; e.nano = 0; e.rcx = 0; e.capBeam = 0;
    if (e.cloak) {
      if (o && (o.t === 'build' || o.t === 'capture' || o.t === 'reclaim' || o.t === 'site' || o.t === 'overload')) e.cloak = 0;
      else reqs.push({ p: e.owner, m: 0, e: CLOAK_E / TPS, cloak: e, frac: 1 / TPS });
    }
    if (e.carried) { const tr = S.byId.get(e.carriedBy); if (tr) { e.x = tr.x; e.y = tr.y; } return; }
    let forced = null;
    if (o) {
      if (o.t === 'build') {
        if ((o.until && S.tick > o.until) || !doBuild(S, e, S.byId.get(o.id), reqs, !!o.g)) setOrder(e, null);
      } else if (o.t === 'assist') {
        const t = S.byId.get(o.id);
        if (o.until && S.tick > o.until) setOrder(e, null);
        else if (!t || t.dead || t.carried) {
          if (o.lx != null && hyp(o.lx - e.x, o.ly - e.y) > 28) travel(S, e, o.lx, o.ly);
          else setOrder(e, null);
        } else {
          o.lx = t.x; o.ly = t.y;
          if (d.W) {
            const job = assistJob(S, t);
            const guardFac = job && job.kind === 'building' && job.done && D[job.type].makes;
            if (job && job !== e && doBuild(S, e, job, reqs, !!guardFac)) { /* builders keep helping */ }
            else escortFollow(S, e, t);
          } else {
            const threat = escortThreat(S, e, t);
            if (threat) {
              forced = threat;
              const r = maxRangeVs(S, e, threat) || 80;
              if (canChase(e, o) && (hyp(threat.x - e.x, threat.y - e.y) - threat.r > r * 0.9 || d.move === 'air' || (d.weapons[0] && d.weapons[0].type === 'bomb'))) moveStep(S, e, threat.x, threat.y, d.speed);
            } else escortFollow(S, e, t);
          }
        }
      } else if (o.t === 'overload') {
        const t = o.id ? S.byId.get(o.id) : null;
        const tx = t ? t.x : o.x, ty = t ? t.y : o.y;
        if (tx == null || (t && (t.dead || t.carried || allied(S, t.owner, e.owner)))) setOrder(e, null);
        else if (hyp(tx - e.x, ty - e.y) > OVER_RANGE) travel(S, e, tx, ty);
        else {
          e.path = null;
          e.hd = turnTo(e.hd, Math.atan2(ty - e.y, tx - e.x), d.turn);
          const pl = S.players[e.owner];
          if ((e.ocd || 0) > S.tick) { /* cooling down */ }
          else if (pl.e < OVER_E) { /* wait for energy */ }
          else {
            pl.e -= OVER_E; pl._se = (pl._se || 0) + OVER_E; e.ocd = S.tick + OVER_CD; e.cloak = 0;
            query(S, tx, ty, OVER_AOE + 30, q => {
              if (q.dead || q.carried || allied(S, q.owner, e.owner)) return;
              const dd = hyp(q.x - tx, q.y - ty) - q.r * 0.5; if (dd > OVER_AOE) return;
              damage(S, q, vetDmg(e, OVER_DMG * Math.max(0.35, 1 - Math.max(0, dd) / OVER_AOE)), e.owner, e);
            });
            S.fx.push({ k: 'overload', x: e.x, y: e.y, x2: tx, y2: ty, o: e.owner, t: S.tick });
            setOrder(e, null);
          }
        }
      } else if (o.t === 'capture') {
        const t = S.byId.get(o.id);
        if (!t || allied(S, t.owner, e.owner) || !canCapture(t) || e.type !== 'commander') setOrder(e, null);
        else if (hyp(t.x - e.x, t.y - e.y) > captureRange(t)) {
          if (t.cap && t.cap.p === e.owner) t.cap.hot = S.tick;
          travel(S, e, t.x, t.y);
        }
        else {
          e.path = null;
          e.hd = turnTo(e.hd, Math.atan2(t.y - e.y, t.x - e.x), d.turn);
          e.capBeam = t.id;
          if (!t.cap || t.cap.p !== e.owner) t.cap = { p: e.owner, id: e.id, v: t.cap && t.cap.p === e.owner ? t.cap.v : 0 };
          t.cap.id = e.id; t.cap.hot = S.tick;
          const work = captureWork(t.type), rate = (CAP_W / TPS) / work;
          const eCost = 8 / TPS + (D[t.type].cost[1] || 0) * 0.2 * rate;
          reqs.push({ p: e.owner, m: 0, e: eCost, cap: t, frac: rate });
        }
      } else if (o.t === 'reclaim') {
        if ((o.until && S.tick > o.until) || !doReclaim(S, e, o)) setOrder(e, null);
      } else if (o.t === 'site') {
        if (hyp(o.x - e.x, o.y - e.y) > D[o.b].fp * 20 + 90) travel(S, e, o.x, o.y);
        else if (canBuild(e, o.b) && canPlace(S, o.b, o.x, o.y)) { const b = addEnt(S, e.owner, o.b, o.x, o.y); b.done = false; b.prog = 0; b.hp = 1; vacateFootprint(S, b); setOrder(e, { t: 'build', id: b.id }); }
        else setOrder(e, null);
      } else if (o.t === 'patrol') {
        let busy = false;
        if (d.W) {
          if (o.sb) { busy = doBuild(S, e, S.byId.get(o.sb), reqs, false); if (!busy) o.sb = 0; }
          else if (o.sf) { const ro = { fid: o.sf, ar: 0, skip: [], tt: o.tt || 0 }; busy = doReclaim(S, e, ro); o.tt = ro.tt; if (!busy) { o.sf = 0; o.tt = 0; } }
          if (!busy && (S.tick + e.id) % 15 === 0) {
            let best = null, bd = 380;
            query(S, e.x, e.y, 380, q => { if (q === e || q.dead || q.carried || q.owner !== e.owner) return; if (q.done && q.hp >= q.maxhp) return; const dd = hyp(q.x - e.x, q.y - e.y); if (dd < bd) { bd = dd; best = q; } });
            if (best) { o.sb = best.id; busy = true; }
            else { const f = nearestFeat(S, e.x, e.y, 320, null, S.players[e.owner].m < S.players[e.owner].capM * 0.95 ? false : true); if (f && (f.m || S.players[e.owner].e < S.players[e.owner].capE * 0.95)) { o.sf = f.id; o.tt = 0; busy = true; } }
            if (busy) { e.path = null; e.needPath = false; }
          }
        }
        if (!busy) {
          let engaged = false;
          if (d.weapons.length || d.kamikaze) { const wp = d.weapons[0] || { range: 80, type: '' }, t = findTarget(S, e, wp, (wp.range || 80) + (d.move === 'air' ? 200 : (stanceOf(e) === STANCE_ROAM ? 400 : 90))); if (t) { engaged = true; forced = t; if (tryKamikaze(S, e, t)) { } else if (canChase(e, o) && (hyp(t.x - e.x, t.y - e.y) - t.r > (wp.range || 80) * 0.9 || d.move === 'air' || wp.type === 'bomb' || d.kamikaze)) moveStep(S, e, t.x, t.y, d.speed); } }
          if (!engaged) {
            if (!e.path && !e.needPath && d.move !== 'air' && hyp(o.x - e.x, o.y - e.y) > 300 && S.tick % 30 === e.id % 30) e.needPath = true;
            const rem = travel(S, e, o.x, o.y);
            if (rem < (d.move === 'air' ? 40 : 24) || (rem < 90 && e.stuck > 20)) { const toB = o.x === o.ax && o.y === o.ay; o.x = toB ? o.bx : o.ax; o.y = toB ? o.by : o.ay; e.path = null; e.needPath = d.move !== 'air'; e.stuck = 0; }
          }
        }
      } else if (o.t === 'attack') {
        const t = S.byId.get(o.id);
        if (!t || t.dead || t.carried) setOrder(e, null);
        else if (tryKamikaze(S, e, t)) { /* detonated */ }
        else {
          forced = t; const r = maxRangeVs(S, e, t) || (d.kamikaze ? 40 : 0);
          if (d.weapons[0] && d.weapons[0].type === 'bomb') { const ov = hyp(t.x - e.x, t.y - e.y) < 70 ? 140 : 0; moveStep(S, e, t.x + Math.cos(e.hd) * ov, t.y + Math.sin(e.hd) * ov, d.speed); }
          else if (hyp(t.x - e.x, t.y - e.y) - t.r > r * 0.9) { if (!e.path && !e.needPath && hyp(t.x - e.x, t.y - e.y) > 500 && d.move !== 'air') { o.x = t.x; o.y = t.y; e.needPath = true; } travel(S, e, t.x, t.y); }
          else { e.path = null; if (d.move === 'air') moveStep(S, e, t.x + Math.cos(e.hd) * 120, t.y + Math.sin(e.hd) * 120, d.speed); }
        }
      } else if (o.t === 'move' || o.t === 'amove') {
        let engaged = false;
        if (o.t === 'amove' && (d.weapons.length || d.kamikaze)) {
          const wp = d.weapons[0] || { range: 80, type: '' }, t = findTarget(S, e, wp, (wp.range || 80) + (d.move === 'air' ? 200 : (stanceOf(e) === STANCE_ROAM ? 400 : 90)));
          if (t) { engaged = true; forced = t; if (tryKamikaze(S, e, t)) { } else if (canChase(e, o) && (hyp(t.x - e.x, t.y - e.y) - t.r > (wp.range || 80) * 0.9 || d.move === 'air' || wp.type === 'bomb' || d.kamikaze)) moveStep(S, e, t.x, t.y, d.speed); }
        }
        if (engaged) o.bt = S.tick;
        if (!engaged) {
          let rem = travel(S, e, o.x, o.y), settled = false;
          if (rem < 90) o.near = (o.near || 0) + 1;
          // Stuck-unit recovery: no real progress for 2.5 s -> re-path from here; inside the group's
          // footprint (or after a few tries) the unit simply settles where it is instead of jittering forever.
          // progress = closer to the goal, or real ground covered (a long detour around water still counts)
          if (o.bd == null || rem < o.bd - 6 || hyp(e.x - (o.cx || 0), e.y - (o.cy || 0)) > 48) { o.bd = Math.min(rem, o.bd == null ? rem : o.bd); o.bt = S.tick; o.cx = e.x; o.cy = e.y; }
          else if (S.tick - (o.bt || 0) > 75) {
            o.bt = S.tick; o.tries = (o.tries || 0) + 1; o.bd = rem;
            if ((rem < (o.gr || 60) && o.tries >= 2) || o.tries > 4) { if (e.cargo) unload(S, e); setOrder(e, null); if (o.form) e.park = { x: e.x, y: e.y }; settled = true; }
            else { e.path = null; e.needPath = d.move !== 'air'; e.stuck = 0; }
          }
          const tight = o.form && S.players[e.owner] && !S.players[e.owner].ai;
          const close = d.move === 'air' ? 30 : (tight ? 2 : 10);
          if (!settled && (rem < close || (rem < 70 && e.stuck > 20) || o.near > 60)) {
            if (e.cargo) unload(S, e);
            const reach = tight ? 24 : 4;
            if (o.form && rem < reach && rem > 0 && (d.move === 'air' || terrainOk(S, d.move, o.x, o.y, e.cls, tileAt(S, e.x, e.y)))) {
              let free = true;
              query(S, o.x, o.y, 40, q => { if (q !== e && !q.dead && !q.carried && q.kind === 'unit' && hyp(q.x - o.x, q.y - o.y) < (q.r + e.r) * 0.9) free = false; });
              if (free) { e.x = e.px = o.x; e.y = e.py = o.y; rem = 0; }
            }
            setOrder(e, null);
            if (o.form && rem < close) e.park = { x: e.x, y: e.y };
          }
        }
      } else if (o.t === 'load') {
        const t = S.byId.get(o.id);
        if (!t || t.dead || t.carried) setOrder(e, null);
        else if (hyp(t.x - e.x, t.y - e.y) > 24) moveStep(S, e, t.x, t.y, d.speed);
        else { e.cargo = t.id; t.carried = true; t.carriedBy = e.id; t.q = null; setOrder(t, null); setOrder(e, null); }
      }
    } else if (d.weapons.length || d.kamikaze) {
      const st = stanceOf(e);
      const wp = d.weapons[0] || { range: 80, type: '' };
      const acq = st === STANCE_ROAM ? (wp.range || 80) + 400 : (d.move === 'air' ? 0 : (wp.range || 80) + 30);
      if (acq) {
        const t = findTarget(S, e, wp, acq);
        if (t) {
          forced = t;
          if (tryKamikaze(S, e, t)) { }
          else if (st === STANCE_ROAM && (hyp(t.x - e.x, t.y - e.y) - t.r > (wp.range || 80) * 0.9 || d.move === 'air' || wp.type === 'bomb' || d.kamikaze)) moveStep(S, e, t.x, t.y, d.speed);
        }
      }
    }
    if (e.cloak && !(o && o.t === 'attack')) { /* stay hidden unless given an attack order */ }
    else if (!(o && (o.t === 'capture' || o.t === 'overload'))) weapons(S, e, forced);
    watchOrder(S, e);
  }

  function updateProj(S) {
    const keep = [];
    for (const p of S.proj) {
      p.t++;
      if (p.k === 'nuke') {
        let intercepted = false;
        for (const a of S.ents) if (a.type === 'antinuke' && a.done && !allied(S, a.owner, p.o) && a.stock >= 1 && hyp(p.tx - a.x, p.ty - a.y) < D.antinuke.shield && hyp(p.x - a.x, p.y - a.y) < D.antinuke.shield) {
          a.stock--; intercepted = true; S.fx.push({ k: 'intercept', x: p.x, y: p.y, x2: a.x, y2: a.y, t: S.tick }); break;
        }
        if (intercepted) continue;
        const dx = p.tx - p.x, dy = p.ty - p.y, dd = hyp(dx, dy);
        if (dd <= p.spd) { blast(S, p.tx, p.ty, NUKE_R, NUKE_DMG, p.o, true); S.fx.push({ k: 'nukeboom', x: p.tx, y: p.ty, t: S.tick }); continue; }
        p.x += dx / dd * p.spd; p.y += dy / dd * p.spd; keep.push(p); continue;
      }
      if (p.k === 'bomb') { if (p.t >= p.ttl) { blast(S, p.tx, p.ty, p.aoe, p.dmg, p.o, false, p.dom, p.sid); S.fx.push({ k: 'hit', w: 'bomb', x: p.tx, y: p.ty, aoe: p.aoe, t: S.tick }); } else { p.x += (p.tx - p.x) * 0.15; p.y += (p.ty - p.y) * 0.15; keep.push(p); } continue; }
      const t = p.tid ? S.byId.get(p.tid) : null;
      if (t && !t.dead && !t.carried) { p.tx = t.x; p.ty = t.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y, dd = hyp(dx, dy);
      if (dd <= p.spd + 2 || p.t > p.ttl) {
        if (p.aoe) blast(S, p.tx, p.ty, p.aoe, p.dmg, p.o, false, p.dom, p.sid);
        else {
          let hit = null;
          if (t && !t.dead && hyp(t.x - p.tx, t.y - p.ty) < t.r + 6) hit = t;
          else query(S, p.tx, p.ty, 30, q => { if (!hit && !allied(S, q.owner, p.o) && !q.dead && hyp(q.x - p.tx, q.y - p.ty) < q.r + 4 && p.dom.includes(domainOf(S, q))) hit = q; });
          if (hit) { const atk = p.sid ? S.byId.get(p.sid) : null; damage(S, hit, p.dmg, p.o, atk && !atk.dead ? atk : null); }
        }
        S.fx.push({ k: 'hit', w: p.k, x: p.tx, y: p.ty, aoe: p.aoe, t: S.tick, water: isWater(S, p.tx, p.ty) });
        continue;
      }
      p.x += dx / dd * p.spd; p.y += dy / dd * p.spd; keep.push(p);
    }
    const kept = new Set(keep);
    for (const p of S.proj) if (!kept.has(p)) dropProj(p);
    S.proj = keep;
  }
  function blast(S, x, y, R, dmg, from, all, dom, sid) {
    const atk = sid ? S.byId.get(sid) : null;
    query(S, x, y, R + 30, q => {
      if (q.dead || q.carried) return; const d = hyp(q.x - x, q.y - y) - q.r * 0.5; if (d > R) return;
      if (!all && dom && !dom.includes(domainOf(S, q))) return;
      damage(S, q, dmg * Math.max(0.25, 1 - Math.max(0, d) / R), from, atk && !atk.dead && atk !== q ? atk : null);
    });
  }
  function tryKamikaze(S, e, t) {
    const k = D[e.type].kamikaze; if (!k || !t || t.dead) return false;
    if (hyp(t.x - e.x, t.y - e.y) > e.r + t.r + 14) return false;
    blast(S, e.x, e.y, k.r, k.dmg, e.owner, false, null, e.id);
    e.hp = 0; e.noWreck = 1;
    return true;
  }
  function canChase(e, o) {
    if (o && o.t === 'attack') return true;
    return stanceOf(e) !== STANCE_HOLD;
  }

  // ---------------- AI ----------------
  function findSite(S, type, cx, cy, maxR, startK) {
    const d = D[type];
    if (d.spot === 'metal' && metalWorld(S)) {
      let best = null, bd = maxR; for (const s of S.spots) { const dd = hyp(s.x - cx, s.y - cy); if (dd < bd && canPlace(S, type, s.x, s.y)) { bd = dd; best = s; } }
      if (best) return best;
    } else if (d.spot) { const list = d.spot === 'metal' ? S.spots : S.vents; let best = null, bd = maxR; for (const s of list) { const dd = hyp(s.x - cx, s.y - cy); if (dd < bd && canPlace(S, type, s.x, s.y)) { bd = dd; best = s; } } return best; }
    const step = Math.max(9, maxR / 80);
    const kMax = Math.min(280, Math.ceil((maxR - 110) / step) + 2);
    for (let k = startK || 0; k < kMax; k++) {
      const a = k * 2.399, r = 110 + k * step; if (r > maxR) break;
      const s = snapBuild(S, type, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      if (canPlace(S, type, s.x, s.y)) return s;
    }
    return null;
  }
  function aiBuilderTask(S, pl, b, C) {
    const t = S.tick, adv = D[b.type].builds === 'adv', home = b.type === 'commander' || b.cls === 'ship';
    const cx = home ? pl.sx : b.x, cy = home ? pl.sy : b.y;
    const want = [];
    const facs = C.vehfac + C.botlab + C.airplant + C.hoverplant + C.shipyard;
    if (C.extractor < 2) want.push('extractor');
    const order = pl.naval ? ['hoverplant', 'airplant', 'shipyard', 'hoverplant', 'shipyard'] : ['vehfac', 'botlab', 'airplant', 'vehfac', C.shipyard_ok ? 'shipyard' : 'botlab'];
    if (facs === 0 && C.extractor >= 2) want.push(order[0]);
    if (facs > 0 && C.mstore < 1 && (pl.m >= pl.capM * 0.8 || (pl.im > 6 && t > 3600))) want.push('mstore');
    if (facs > 0 && C.estore < 1 && (pl.e >= pl.capE * 0.8 || (pl.ie > 80 && t > 3600))) want.push('estore');
    if (adv && C.extractor >= 2 && facs > 0) {
      const df = normDiff(pl.diff);
      const t2at = df === 'hard' ? 8000 : df === 'easy' ? 18000 : 11000;
      if (t > t2at && pl.im > 4 && pl.capM >= 2500) {
        const t2order = pl.naval ? ['hoverplant2', 'airplant2', 'shipyard2'] : ['vehfac2', 'botlab2', 'airplant2'];
        if (C.shipyard_ok && !t2order.includes('shipyard2')) t2order.push('shipyard2');
        const t2have = (C.vehfac2 || 0) + (C.botlab2 || 0) + (C.airplant2 || 0) + (C.hoverplant2 || 0) + (C.shipyard2 || 0);
        if (t2have < Math.min(3, 1 + Math.floor((t - t2at) / 8000))) want.push(t2order[Math.min(t2have, t2order.length - 1)]);
      }
    }
    if (pl.ie < pl.im * 22 + 40 || pl.e < pl.capE * 0.15) {
      if (adv && pl.im > 12 && C.fusion < 2 && pl.m > 1500 && pl.ie > 600) want.push('fusion');
      if (pl.ie > 150 && pl.e > 600) want.push('geo');
      if (S.map.tidal >= 16 && C.tidal < 8) want.push('tidal');
      want.push(S.map.wind[0] + S.map.wind[1] >= 26 ? 'wind' : 'solar'); want.push('tidal'); want.push('solar');
    }
    if (pl.m < pl.capM * 0.5) want.push('extractor');
    if (facs > 0 && facs < Math.min(5, 1 + Math.floor(t / 6000)) && (pl.m > 300 || pl.im > 14)) { let f = order[facs]; if (f === 'shipyard' && !C.shipyard_ok) f = 'hoverplant'; want.push(f); }
    if (C.llt < 1 + Math.floor(t / 4500) && C.llt < 6 && (pl.m > 120 || pl.im > 10)) want.push('llt');
    if (C.enemyAir > 2 && C.aatower < 1 + Math.floor(C.enemyAir / 4)) want.push('aatower');
    if (pl.naval && C.torpedo < 2 && t > 5400) want.push('torpedo');
    if (!C.radar && t > 2400) want.push('radar');
    if (pl.e > pl.capE * 0.85 && pl.ie - pl.se > 70 && C.converter < pl.ie / 150) want.push('converter');
    if (pl.m >= pl.capM * 0.95 && C.mstore < 3) want.push('mstore');
    if (pl.e >= pl.capE * 0.95 && C.estore < 2) want.push('estore');
    if (adv) {
      if (t > 9000 && C.heavy < 3 && pl.m > 500) want.push('heavy');
      if (C.enemyNuke && C.antinuke < 1) want.push('antinuke');
      if (t > 27000 && pl.im > 16 && C.nuke < 1) want.push('nuke');
      if (t > 22000 && pl.im > 14 && C.artillery < 1) want.push('artillery');
      if (t > 12000 && C.jammer < 1 && pl.m > 300) want.push('jammer');
    }
    for (const type of want) {
      if (!canBuild(b, type)) continue;
      const costH = normDiff(pl.diff) === 'easy' ? 40 : normDiff(pl.diff) === 'hard' ? 130 : 80;
      if (D[type].cost[0] > pl.m + pl.im * costH) continue;
      const sc = (S.W || 2800) / 2800;
      const maxR = (D[type].spot === 'metal' ? (home ? 950 : 1600) : D[type].spot ? 1400 : 650) * sc;
      let site = findSite(S, type, D[type].spot === 'metal' && !home ? b.x : cx, D[type].spot === 'metal' && !home ? b.y : cy, maxR, D[type].weapons.length ? 20 : 0);
      if (site) return { type, x: site.x, y: site.y };
    }
    return null;
  }
  const PICK = {
    vehfac: [['dart', 1], ['bulwark', 4], ['titan', 2], ['howler', 1.5], ['flak', 1]], botlab: [['grunt', 4], ['lancer', 3]],
    airplant: [['hawk', 3], ['thunder', 3], ['peregrine', 0.4]], hoverplant: [['skimmer', 3], ['riptide', 2]], shipyard: [['corsair', 3], ['eel', 2.5]],
    vehfac2: [['vanguard', 3], ['longhorn', 2], ['ward', 2], ['ford', 1]], botlab2: [['sentinel', 4], ['stormer', 3]],
    airplant2: [['raptor', 3], ['hailstorm', 2]], hoverplant2: [['breaker', 3]], shipyard2: [['ironwake', 2], ['nightfin', 2]]
  };
  const CONS = { vehfac: 'mason', botlab: 'rivet', airplant: 'kestrel', shipyard: 'tender', hoverplant: 'wader', vehfac2: 'foreman', botlab2: 'smith', airplant2: 'osprey', shipyard2: 'shipwright', hoverplant2: 'tidewright' };
  // ---------------- AI fog of war ----------------
  // Each AI team keeps its own current-vision / radar / sonar grids (same sight rules as the player's fog),
  // uses the team's explored grid, and remembers only enemies it actually saw (last-known positions),
  // plus places where its own units or buildings were recently hit. AI decisions read only this knowledge.
  function aiArr(v, N) {
    if (v instanceof Uint8Array && v.length === N) return v;
    const b = new Uint8Array(N);
    if (v && typeof v === 'object') for (let i = 0; i < N; i++) b[i] = v[i] ? 1 : 0;
    return b;
  }
  function aiMarkCircle(arr, S, x, y, r, v) {
    const m = S.map, tw = m.tw, th = m.th, ts = m.ts, R = r / ts, cx = x / ts, cy = y / ts;
    for (let ty = Math.max(0, Math.floor(cy - R)); ty <= Math.min(th - 1, Math.floor(cy + R)); ty++)
      for (let tx = Math.max(0, Math.floor(cx - R)); tx <= Math.min(tw - 1, Math.floor(cx + R)); tx++) {
        const dx = tx + .5 - cx, dy = ty + .5 - cy; if (dx * dx + dy * dy <= R * R) arr[ty * tw + tx] = v;
      }
  }
  function aiKnow(S, pl) {
    const N = S.map.tw * S.map.th;
    if (!S.aiKnow || typeof S.aiKnow !== 'object') S.aiKnow = {};
    const key = 't' + (pl.team != null ? pl.team : pl.id + 1);
    let K = S.aiKnow[key];
    if (!K) K = S.aiKnow[key] = { mem: [], threats: [], vt: -1 };
    K.vis = aiArr(K.vis, N); K.radar = aiArr(K.radar, N); K.sonar = aiArr(K.sonar, N);
    if (!Array.isArray(K.mem)) K.mem = [];
    if (!Array.isArray(K.threats)) K.threats = [];
    if (K.vt == null) K.vt = -1;
    return K;
  }
  function aiExploredAt(S, pl, x, y) {
    const i = tileAt(S, x, y); if (i < 0) return true;
    for (const p of S.players) if (allied(S, p.id, pl.id) && p.explored && p.explored[i]) return true;
    return false;
  }
  // Is enemy entity e currently detected by this AI team? Mirrors the player's fog rules.
  function aiSees(S, K, e) {
    if (!e || e.dead || e.carried) return false;
    const i = tileAt(S, e.x, e.y); if (i < 0) return false;
    if (e.cls === 'sub') return !!K.sonar[i];
    if (K.vis[i]) return !(e.cloak && e.kind !== 'building');
    return e.kind !== 'building' && !!K.radar[i]; // radar contact (blip)
  }
  function aiUpdateKnowledge(S, pl) {
    const K = aiKnow(S, pl);
    if (K.vt === S.tick) return K;
    if (K.vt >= 0 && S.tick > K.vt && S.tick - K.vt < 4) return K;
    K.vt = S.tick;
    K.vis.fill(0); K.radar.fill(0); K.sonar.fill(0);
    for (const e of S.ents) {
      if (e.dead || e.carried || !allied(S, e.owner, pl.id)) continue;
      const d = D[e.type]; if (!d) continue;
      const air = e.cls === 'air' || d.move === 'air';
      markSight(K.vis, S, e.x, e.y, sightOf(S, e), air);
      if (d.radar && e.done) aiMarkCircle(K.radar, S, e.x, e.y, d.radar, 1);
      if (d.sonar && e.done) aiMarkCircle(K.sonar, S, e.x, e.y, d.sonar, 1);
      if (d.sonar && e.kind === 'unit') aiMarkCircle(K.sonar, S, e.x, e.y, d.sonar, 1);
    }
    for (const e of S.ents) if (!e.dead && !allied(S, e.owner, pl.id) && e.type === 'jammer' && e.done) aiMarkCircle(K.radar, S, e.x, e.y, D.jammer.jam, 0);
    // record sightings
    const seen = new Set();
    for (const e of S.ents) {
      if (e.dead || e.carried || allied(S, e.owner, pl.id) || e.owner < 0) continue;
      if (!aiSees(S, K, e)) continue;
      seen.add(e.id);
      let m = K.mem.find(x => x.id === e.id);
      if (!m) { m = { id: e.id }; K.mem.push(m); }
      m.x = Math.round(e.x); m.y = Math.round(e.y); m.kind = e.kind; m.type = e.type; m.owner = e.owner; m.cls = e.cls; m.t = S.tick;
    }
    // clear stale sightings: the remembered spot is currently watched and the enemy is no longer there / is gone
    K.mem = K.mem.filter(m => {
      if (seen.has(m.id)) return true;
      const live = S.byId.get(m.id);
      if (live && !live.dead && allied(S, live.owner, pl.id)) return false; // captured by us
      const i = tileAt(S, m.x, m.y); if (i < 0) return false;
      const watched = m.cls === 'sub' ? K.sonar[i] : K.vis[i];
      if (!watched) return true;
      if (!live || live.dead) return false;
      if (m.kind === 'building') return false;
      // unit moved away from its last-known spot: if it is seen elsewhere it was updated above; otherwise forget the old spot
      return false;
    });
    // threats: places where our units/buildings were recently damaged by an enemy
    for (const e of S.ents) {
      if (e.dead || !allied(S, e.owner, pl.id)) continue;
      if (!e.lastHit || S.tick - e.lastHit > 300 || e.lastFrom == null || e.lastFrom < 0 || allied(S, e.lastFrom, pl.id)) continue;
      const atk = e.lastAtk ? S.byId.get(e.lastAtk) : null;
      const known = atk && seen.has(atk.id);
      let th = K.threats.find(t => hyp(t.x - e.x, t.y - e.y) < 350);
      if (!th) { th = { x: Math.round(e.x), y: Math.round(e.y) }; K.threats.push(th); }
      th.x = Math.round(e.x); th.y = Math.round(e.y); th.t = S.tick; th.from = e.lastFrom;
      if (known) { th.ax = Math.round(atk.x); th.ay = Math.round(atk.y); } else { delete th.ax; delete th.ay; }
    }
    K.threats = K.threats.filter(t => S.tick - t.t < 1800);
    return K;
  }
  // Pick a spot worth exploring: unexplored enemy start areas first, then unexplored metal spots, then unexplored map tiles.
  function aiExploreGoal(S, pl, K, from, avoid) {
    const busy = (x, y) => (avoid || []).some(a => hyp(a.x - x, a.y - y) < 300);
    const starts = [];
    for (const q of S.players) {
      if (q.id === pl.id || allied(S, q.id, pl.id)) continue;
      if (!aiExploredAt(S, pl, q.sx, q.sy) && !busy(q.sx, q.sy)) starts.push({ x: q.sx, y: q.sy });
    }
    if (starts.length) { starts.sort((a, b) => hyp(a.x - from.x, a.y - from.y) - hyp(b.x - from.x, b.y - from.y)); return starts[0]; }
    const spots = (S.spots || []).filter(s => !aiExploredAt(S, pl, s.x, s.y) && !busy(s.x, s.y));
    if (spots.length) { spots.sort((a, b) => hyp(a.x - from.x, a.y - from.y) - hyp(b.x - from.x, b.y - from.y)); const s = spots[Math.floor(rnd(S) * Math.min(3, spots.length))]; return { x: s.x, y: s.y }; }
    const m = S.map, N = m.tw * m.th; let best = null, bs = -1e18;
    for (let k = 0; k < 60; k++) {
      const i = Math.floor(rnd(S) * N); if (aiExploredAt(S, pl, (i % m.tw + .5) * m.ts, (((i / m.tw) | 0) + .5) * m.ts)) continue;
      const x = (i % m.tw + .5) * m.ts, y = (((i / m.tw) | 0) + .5) * m.ts;
      if (busy(x, y)) continue;
      const sc = -hyp(x - from.x, y - from.y) * 0.3 + rnd(S) * 400;
      if (sc > bs) { bs = sc; best = { x, y }; }
    }
    if (best) return best;
    // everything explored and nothing known: sweep enemy start areas and the middle of the map again
    const sweep = [];
    for (const q of S.players) if (q.id !== pl.id && !allied(S, q.id, pl.id) && !busy(q.sx, q.sy)) sweep.push({ x: q.sx, y: q.sy });
    sweep.push({ x: S.W / 2, y: S.H / 2 });
    return sweep[Math.floor(rnd(S) * sweep.length)];
  }
  // Best objective the AI legitimately knows about: visible enemies first, then last-known buildings/units, then recent threats.
  function aiObjective(S, pl, K, df) {
    let best = null, bs = 1e18;
    for (const e of S.ents) {
      if (e.dead || e.carried || allied(S, e.owner, pl.id) || e.owner < 0) continue;
      if (!aiSees(S, K, e)) continue;
      let sc = hyp(e.x - pl.sx, e.y - pl.sy);
      if (e.kind === 'building') sc -= 300;
      if (e.type === 'commander' && df === 'hard') sc -= 500;
      if (D[e.type] && D[e.type].weapons && D[e.type].weapons.length && e.kind === 'unit') sc -= 80;
      if (sc < bs) { bs = sc; best = { x: e.x, y: e.y, id: e.id, live: true, b: e.kind === 'building', owner: e.owner, src: 'seen' }; }
    }
    if (best) return best;
    for (const m of K.mem) {
      if (allied(S, m.owner, pl.id)) continue;
      let sc = hyp(m.x - pl.sx, m.y - pl.sy) + (m.kind === 'building' ? 0 : 600) + (S.tick - m.t) * 0.05;
      if (m.type === 'commander' && df === 'hard') sc -= 500;
      if (sc < bs) { bs = sc; best = { x: m.x, y: m.y, id: m.id, live: false, b: m.kind === 'building', owner: m.owner, src: 'memory' }; }
    }
    if (best) return best;
    let th = null;
    for (const t of K.threats) if (!th || t.t > th.t) th = t;
    if (th) return { x: th.ax != null ? th.ax : th.x, y: th.ay != null ? th.ay : th.y, live: false, b: false, owner: th.from, src: 'threat' };
    return null;
  }
  function aiCommands(S) {
    const out = [];
    for (const pl of S.players) {
      if (!pl.ai || pl.passive || !pl.alive) continue;
      const df = normDiff(pl.diff);
      const period = df === 'easy' ? 36 : df === 'hard' ? 12 : 20;
      if ((S.tick + pl.id * 7) % period !== 0) continue;
      const mine = S.ents.filter(e => e.owner === pl.id && !e.dead);
      const K = aiUpdateKnowledge(S, pl);
      const C = { enemyAir: 0, enemyNuke: false };
      for (const k of Object.keys(D)) { C[k] = 0; C[k + '_n'] = 0; }
      for (const e of mine) C[e.type]++;
      // count only enemy air / nukes this AI has seen (now or remembered), never the hidden global list
      for (const m of K.mem) if (!allied(S, m.owner, pl.id)) { if (m.cls === 'air' && D[m.type] && D[m.type].weapons.length) C.enemyAir++; if (m.type === 'nuke') C.enemyNuke = true; }
      const sc = (S.W || 2800) / 2800;
      C.shipyard_ok = !!findSite(S, 'shipyard', pl.sx, pl.sy, 650 * sc);
      const cons = mine.filter(e => e.kind === 'unit' && D[e.type].W);
      for (const b of cons) {
        if (b.order) continue;
        // help unfinished structures first
        const unf = mine.find(x => x.kind === 'building' && !x.done && hyp(x.x - b.x, x.y - b.y) < 900 * sc);
        if (unf && b.type !== 'commander' && (S.tick / 20 + b.id) % 3 < 1) { out.push({ t: 'assist', p: pl.id, ids: [b.id], target: unf.id }); continue; }
        const task = aiBuilderTask(S, pl, b, C);
        if (task) { out.push({ t: 'build', p: pl.id, id: b.id, b: task.type, x: task.x, y: task.y }); C[task.type]++; }
        else if (unf) out.push({ t: 'assist', p: pl.id, ids: [b.id], target: unf.id });
        else {
          const wf = pl.m < pl.capM * 0.35 ? nearestFeat(S, b.x, b.y, 650, null, true) : null;
          const fac = mine.find(x => x.kind === 'building' && x.done && D[x.type].makes && x.queue.length && hyp(x.x - b.x, x.y - b.y) < 900 * sc);
          if (wf) out.push({ t: 'reclaim', p: pl.id, ids: [b.id], x: wf.x, y: wf.y, ar: 220, mo: 1, dur: 900 });
          else if (fac) out.push({ t: 'assist', p: pl.id, ids: [b.id], target: fac.id, dur: 600 });
        }
      }
      const nCons = cons.length - 1;
      const qMax = df === 'easy' ? 1 : df === 'hard' ? 3 : 2;
      const consCap = (pl.naval ? (df === 'easy' ? 2 : df === 'hard' ? 4 : 3) : (df === 'easy' ? 1 : df === 'hard' ? 2 : 1));
      const consCap2 = consCap + (df === 'easy' ? 0 : 1) + Math.floor(S.tick / (df === 'hard' ? 5000 : 7000));
      for (const f of mine) if (f.kind === 'building' && f.done && D[f.type].makes && f.queue.length < qMax) {
        let u = null;
        if (CONS[f.type] && (nCons < consCap || (nCons < consCap2 && rnd(S) < (df === 'easy' ? 0.2 : df === 'hard' ? 0.5 : 0.35)))) u = CONS[f.type];
        else if (PICK[f.type]) { const list = PICK[f.type].filter(([k]) => k !== 'flak' || C.enemyAir > 0); let tot = 0; for (const [, wgt] of list) tot += wgt; let r = rnd(S) * tot; for (const [k, wgt] of list) { r -= wgt; if (r <= 0) { u = k; break; } } }
        if (u) out.push({ t: 'queue', p: pl.id, id: f.id, u });
      }
      // commander capture: modest, difficulty-scaled, only when the commander is idle
      const cm = mine.find(e => e.type === 'commander' && !e.dead);
      if (cm && !cm.order && pl.e > 180) {
        const busy = out.some(c => c.id === cm.id || (c.ids && c.ids.includes(cm.id)));
        const every = df === 'easy' ? 900 : df === 'hard' ? 240 : 480;
        if (!busy && (S.tick + pl.id * 17) % every < period) {
          const reach = df === 'easy' ? 360 : df === 'hard' ? 700 : 500;
          const maxBt = df === 'easy' ? 2500 : df === 'hard' ? 8000 : 4000;
          let best = null, bs = 1e9;
          for (const en of S.ents) {
            if (allied(S, en.owner, pl.id) || !canCapture(en)) continue;
            if (!aiSees(S, K, en)) continue;
            const bt = D[en.type].bt || 400; if (bt > maxBt) continue;
            const dd = hyp(en.x - cm.x, en.y - cm.y); if (dd > reach) continue;
            const sc = dd + bt * 0.05; if (sc < bs) { bs = sc; best = en; }
          }
          if (best) out.push({ t: 'capture', p: pl.id, ids: [cm.id], target: best.id });
        }
      }
      // nukes
      for (const s of mine) if (s.type === 'nuke' && s.stock >= 1) {
        // nukes only at enemy buildings this AI can currently see or remembers seeing
        let tg = null, bd = 1e9;
        for (const e of S.ents) if (!allied(S, e.owner, pl.id) && e.kind === 'building' && e.done && aiSees(S, K, e)) { const d = hyp(e.x - s.x, e.y - s.y); if (d < bd) { bd = d; tg = { x: e.x, y: e.y }; } }
        if (!tg) for (const m of K.mem) if (m.kind === 'building' && !allied(S, m.owner, pl.id)) { const d = hyp(m.x - s.x, m.y - s.y); if (d < bd) { bd = d; tg = { x: m.x, y: m.y }; } }
        if (tg) out.push({ t: 'nuke', p: pl.id, id: s.id, x: tg.x, y: tg.y });
      }
      // scouting: fast/cheap units (and scout planes) explore unexplored map areas and plausible enemy start areas
      const scoutCap = df === 'easy' ? 1 : df === 'hard' ? 3 : 2;
      const scoutGoals = [];
      const scouts = [];
      for (const u of mine) {
        if (u.kind !== 'unit' || D[u.type].W || D[u.type].carry) continue;
        if (u.aiScout && u.type !== 'commander') scouts.push(u);
      }
      const scoutRank = t => t === 'peregrine' ? 0 : (t === 'dart' || t === 'hawk' || t === 'skimmer' || t === 'grunt') ? 1 : 2;
      if (scouts.length < scoutCap && S.tick > 900) {
        const cands = mine.filter(u => u.kind === 'unit' && !u.aiScout && u.type !== 'commander' && !D[u.type].W && !D[u.type].carry && u.cls !== 'sub' && (!u.order || u.order.t === 'move'));
        cands.sort((a, b) => scoutRank(a.type) - scoutRank(b.type) || a.id - b.id);
        for (const u of cands) { if (scouts.length >= scoutCap) break; if (scoutRank(u.type) === 2 && scouts.length >= 1 && S.tick < 3600) continue; u.aiScout = 1; scouts.push(u); }
      }
      for (const u of mine) if (u.type === 'peregrine' && !u.aiScout) { u.aiScout = 1; scouts.push(u); }
      for (const sc of scouts) {
        if (sc.order && !sc.aiGoing) continue; // busy with something else (e.g. leaving the factory)
        if (sc.order && sc.aiGoing && hyp(sc.order.x - sc.x, sc.order.y - sc.y) > 80) { scoutGoals.push({ x: sc.aiGx, y: sc.aiGy }); continue; }
        const g = aiExploreGoal(S, pl, K, sc, scoutGoals);
        if (g) { scoutGoals.push(g); sc.aiGoing = 1; sc.aiGx = Math.round(g.x); sc.aiGy = Math.round(g.y); out.push({ t: 'move', p: pl.id, ids: [sc.id], x: sc.aiGx, y: sc.aiGy }); }
      }
      // defence: if our base or units were recently hit, send idle nearby fighters to the trouble spot
      const threat = K.threats.filter(t => S.tick - t.t < 600).sort((a, b) => b.t - a.t)[0];
      if (threat) {
        const defenders = mine.filter(e => e.kind === 'unit' && !e.aiScout && !D[e.type].W && !D[e.type].carry && e.type !== 'commander' && !e.order && D[e.type].weapons.length && hyp(e.x - threat.x, e.y - threat.y) < 1800 * ((S.W || 2800) / 2800));
        if (defenders.length) out.push({ t: 'move', p: pl.id, ids: defenders.map(e => e.id), x: threat.ax != null ? threat.ax : threat.x, y: threat.ay != null ? threat.ay : threat.y, am: df !== 'easy' ? 1 : 0 });
      }
      // attack waves
      const firstAtk = df === 'easy' ? 10800 : df === 'hard' ? 4200 : 6300;
      if (S.tick < firstAtk) continue;
      const army = mine.filter(e => e.kind === 'unit' && !e.aiScout && !D[e.type].W && !D[e.type].carry && e.type !== 'peregrine' && !e.order);
      if (army.length >= pl.wave) {
        const foes = S.players.filter(q => q.alive && !allied(S, q.id, pl.id));
        if (!foes.length) continue;
        const am = df !== 'easy';
        const obj = aiObjective(S, pl, K, df);
        let tx, ty, search = false;
        if (obj) { tx = obj.x; ty = obj.y; }
        else {
          // nothing known: search instead of marching on a hidden base
          const g = aiExploreGoal(S, pl, K, { x: pl.sx, y: pl.sy }, scoutGoals);
          if (!g) continue;
          tx = g.x; ty = g.y; search = true;
        }
        tx = Math.round(tx); ty = Math.round(ty);
        const myR = regionAt(S, pl.sx, pl.sy), sameLand = regionAt(S, tx, ty) === myR;
        const land = army.filter(e => e.cls !== 'air' && e.cls !== 'ship' && e.cls !== 'sub' && (sameLand || e.cls === 'hover'));
        const sea = army.filter(e => e.cls === 'ship' || e.cls === 'sub');
        const fighters = army.filter(e => e.type === 'hawk'), bombers = army.filter(e => e.type === 'thunder');
        if (search) {
          // send a search party (about half, at least a few) to look around; the rest stays home to defend
          const party = army.slice(0, Math.max(3, Math.ceil(army.length / 2)));
          out.push({ t: 'move', p: pl.id, ids: party.map(e => e.id), x: tx, y: ty, am });
        } else {
          if (land.length) out.push({ t: 'move', p: pl.id, ids: land.map(e => e.id), x: tx, y: ty, am });
          if (sea.length) out.push({ t: 'move', p: pl.id, ids: sea.map(e => e.id), x: tx, y: ty, am });
          if (fighters.length) out.push({ t: 'move', p: pl.id, ids: fighters.map(e => e.id), x: tx, y: ty, am });
          if (bombers.length) {
            let tb = null;
            if (obj && obj.live && obj.b) tb = obj.id;
            if (tb) out.push({ t: 'attack', p: pl.id, ids: bombers.map(e => e.id), target: tb });
            else out.push({ t: 'move', p: pl.id, ids: bombers.map(e => e.id), x: tx, y: ty, am: 1 });
          }
        }
        const cap = df === 'easy' ? 22 : df === 'hard' ? 44 : 34;
        const stepW = df === 'easy' ? 2 : df === 'hard' ? 5 : 3;
        pl.wave = Math.min(cap, pl.wave + stepW);
      }
    }
    return out;
  }

  // ---------------- main step ----------------
  function step(S, cmds) {
    if (S.over) return;
    S.tick++;
    for (const e of S.ents) { e.px = e.x; e.py = e.y; e.pa = e.hd; }
    if (S.tick % 300 === 0) S.windT = S.map.wind[0] + rnd(S) * (S.map.wind[1] - S.map.wind[0]);
    S.wind += (S.windT - S.wind) * 0.01;
    buildGrid(S);
    cmds = (cmds || []).concat(aiCommands(S));
    for (const c of cmds) apply(S, c);
    // path budget: a hard cap per tick so a large army cannot spend the whole frame on search
    let budget = S.ents.length > 280 ? 8 : S.ents.length > 140 ? 12 : 16;
    for (const e of S.ents) if (e.needPath && budget > 0) {
      budget--; e.needPath = false; const o = e.order; if (!o) continue;
      let tx = o.x, ty = o.y; if (o.id) { const t = S.byId.get(o.id); if (!t) continue; tx = t.x; ty = t.y; }
      e.path = findPath(S, D[e.type].move, e.x, e.y, tx, ty, D[e.type].cls) || null;
    }
    // ---- economy: income ----
    const reqs = [];
    for (const pl of S.players) { pl._im = 0; pl._ie = 0; pl._conv = 0; pl.capM = 1000; pl.capE = 1000; }
    for (const e of S.ents) {
      const pl = S.players[e.owner], d = D[e.type];
      if (e.type === 'commander') { pl._im += 1; pl._ie += 25; }
      if (e.kind !== 'building' || !e.done) continue;
      if (d.metal) { const got = metalOf(S, e); pl._im += got; pl.mined = (pl.mined || 0) + got / TPS; }
      if (d.energy) pl._ie += d.energy;
      if (d.windgen) pl._ie += S.wind;
      if (d.tidalgen) pl._ie += S.map.tidal;
      if (d.mstore) pl.capM += d.mstore; if (d.estore) pl.capE += d.estore;
      if (d.convert) pl._conv++;
    }
    for (const pl of S.players) {
      if (!pl.alive) continue;
      if (pl.ai && !pl.passive) {
        const df = normDiff(pl.diff);
        if (df === 'easy') { pl._im *= 0.7; pl._ie *= 0.75; }
        if (df === 'hard') { pl._im *= 1.15; pl._ie *= 1.15; }
      }
      let convE = 0, convM = 0;
      if (pl._conv && pl.e > pl.capE * 0.1) { convE = pl._conv * 60; convM = pl._conv * 1; }
      pl.m += (pl._im + convM) / TPS; pl.e += (pl._ie - convE) / TPS;
      pl.rim = (pl.rim || 0) * 0.95 + (pl._rm || 0) * TPS * 0.05; pl.rie = (pl.rie || 0) * 0.95 + (pl._re || 0) * TPS * 0.05; pl._rm = pl._re = 0;
      pl.im = pl._im + convM + pl.rim; pl.ie = pl._ie + pl.rie; pl._sm = 0; pl._se = convE / TPS;
    }
    // factories & stockpiles request resources
    for (const f of S.ents) {
      if (f.kind !== 'building' || !f.done) continue; const d = D[f.type];
      f.nano = 0;
      if (d.makes && f.queue.length) { const u = D[f.queue[0]], frac = (d.W / TPS) / u.bt; reqs.push({ p: f.owner, m: u.cost[0] * frac, e: u.cost[1] * frac, fac: f, frac }); f.nano = 1; }
      if (d.stock && f.stock < d.stock.max) { const frac = (STOCK_W / TPS) / d.stock.bt; reqs.push({ p: f.owner, m: d.stock.cost[0] * frac, e: d.stock.cost[1] * frac, stockOf: f, frac }); }
    }
    for (const e of S.ents) if (e.kind === 'unit' && !e.dead) updateUnit(S, e, reqs);
    for (const e of S.ents) if (e.kind === 'building' && e.done && D[e.type].weapons.length) weapons(S, e, null);
    // ---- resolve spending: every request is paid in proportion to what is in storage ----
    const dm = new Float64Array(S.players.length), de = new Float64Array(S.players.length);
    for (const r of reqs) { dm[r.p] += r.m; de[r.p] += r.e; }
    const ratio = S.players.map(pl => Math.max(0, Math.min(1, dm[pl.id] > 0 ? pl.m / dm[pl.id] : 1, de[pl.id] > 0 ? pl.e / de[pl.id] : 1)));
    for (const r of reqs) {
      const k = ratio[r.p], pl = S.players[r.p]; if (k <= 0) continue;
      pl.m -= r.m * k; pl.e -= r.e * k; pl._sm += r.m * k; pl._se += r.e * k;
      const f = r.frac * k;
      if (r.b) { if (r.b.dead || r.b.done) continue; r.b.prog += f; r.b.hp = Math.min(r.b.maxhp, r.b.hp + r.b.maxhp * f); if (r.b.prog >= 0.9999) { r.b.prog = 1; r.b.done = true; S.fx.push({ k: 'built', x: r.b.x, y: r.b.y, o: r.b.owner, t: S.tick }); } }
      else if (r.fac) { const fc = r.fac; if (!fc.queue.length || fc.dead) continue; fc.qp += f; if (fc.qp >= 0.9999) { const typ = fc.queue.shift(); fc.qp = 0; spawnUnit(S, fc, typ); if (fc.rep) fc.queue.push(typ); } }
      else if (r.stockOf) { const s = r.stockOf; s.sp += f; if (s.sp >= 1) { s.sp = 0; s.stock++; S.fx.push({ k: 'stock', x: s.x, y: s.y, o: s.owner, t: S.tick }); } }
      else if (r.cap) {
        const t = r.cap; if (t.dead || allied(S, t.owner, r.p) || !t.cap) continue;
        t.cap.v = Math.min(1, (t.cap.v || 0) + r.frac * k); t.cap.hot = S.tick;
        if (t.cap.v >= 1) finishCapture(S, t, r.p);
      }
      else if (r.cloak) { if (k < 1) r.cloak.cloak = 0; }
    }
    for (const e of S.ents) {
      if (!e.cap || e.dead) continue;
      if (e.cap.hot === S.tick) continue;
      e.cap.v -= CAP_DECAY / TPS;
      if (e.cap.v <= 0) e.cap = null;
    }
    for (const pl of S.players) {
      pl.m = Math.max(0, Math.min(pl.capM, pl.m)); pl.e = Math.max(0, Math.min(pl.capE, pl.e));
      pl.sm += (pl._sm * TPS - pl.sm) * 0.1; pl.se += (pl._se * TPS - pl.se) * 0.1;
    }
    updateProj(S);
    // ---- separation ----
    // Parked units (arrived on a formation slot) are not pushed by each other.
    // If nothing else is overlapping, they snap exactly back onto the slot.
    for (const a of S.ents) {
      if (a.kind !== 'unit' || a.carried) continue;
      const ma = D[a.type].move;
      let aPark = a.park && !a.order;
      query(S, a.x, a.y, 60, b => {
        if (b === a || b.carried || (b.id < a.id && b.kind === 'unit')) return;
        if (b.kind === 'building') {
          if (ma === 'air') return;
          const dx = a.x - b.x, dy = a.y - b.y, m = a.r + b.r - 4, dd = hyp(dx, dy);
          if (dd < m && dd > 0.01) { const k = m / dd; const nx = b.x + dx * k, ny = b.y + dy * k; if (terrainOk(S, ma, nx, ny, a.cls, tileAt(S, a.x, a.y))) { a.x = nx; a.y = ny; aPark = false; } }
          return;
        }
        const mb = D[b.type].move; if ((ma === 'air') !== (mb === 'air')) return;
        const bPark = b.park && !b.order;
        if (aPark && bPark) return;
        const dx = b.x - a.x, dy = b.y - a.y, m = (a.r + b.r) * (ma === 'air' ? 0.6 : 0.95), dd = hyp(dx, dy);
        if (dd >= m) return;
        // A moving unit pushes idle or parked friendlies out of its way (they yield most of the overlap),
        // and two moving units slide sideways past each other instead of locking head-on in a choke.
        const aIdle = !a.order, bIdle = !b.order;
        let ka = 0.25, kb = 0.25;
        if (aIdle !== bIdle && a.owner === b.owner) { if (aIdle) { ka = 0.5; kb = 0.06; } else { ka = 0.06; kb = 0.5; } }
        const f = dd < 0.01 ? 0 : (m - dd) / dd, ux = dd < 0.01 ? 1 : dx, uy = dd < 0.01 ? 0 : dy, fs = dd < 0.01 ? 0.5 : f;
        let lx = 0, ly = 0; if (!aIdle && !bIdle && dd > 0.01 && ma !== 'air') { lx = -uy * f * 0.1; ly = ux * f * 0.1; }
        const ax = ux * fs * ka + lx, ay = uy * fs * ka + ly, bx = ux * fs * kb + lx, by = uy * fs * kb + ly;
        if ((!aPark || !bIdle) && terrainOk(S, ma, a.x - ax, a.y - ay, a.cls, tileAt(S, a.x, a.y))) { a.x -= ax; a.y -= ay; }
        if ((!bPark || !aIdle) && terrainOk(S, mb, b.x + bx, b.y + by, b.cls, tileAt(S, b.x, b.y))) { b.x += bx; b.y += by; }
      });
      // a parked unit that was shoved aside by a passing friendly walks back onto its slot
      if (a.park && !a.order && ma !== 'air') {
        const px = a.park.x - a.x, py = a.park.y - a.y, pd = hyp(px, py);
        if (pd > 0.25) { const st = Math.min(pd, (D[a.type].speed || 1) * 0.5) / pd; const nx = a.x + px * st, ny = a.y + py * st; if (terrainOk(S, ma, nx, ny, a.cls, tileAt(S, a.x, a.y))) { a.x = nx; a.y = ny; } }
      }
      a.x = Math.max(a.r, Math.min(S.W - a.r, a.x)); a.y = Math.max(a.r, Math.min(S.H - a.r, a.y));
    }
    // ---- mines, repair bays, landing pads ----
    for (const e of S.ents) {
      if (e.dead || !e.done) continue;
      const d = D[e.type];
      if (d.mine) {
        let hit = false;
        query(S, e.x, e.y, d.mine.r + 30, q => {
          if (!hit && q !== e && !q.dead && !q.carried && !allied(S, q.owner, e.owner) && q.kind === 'unit' && hyp(q.x - e.x, q.y - e.y) < d.mine.r + q.r) hit = true;
        });
        if (hit) { blast(S, e.x, e.y, d.mine.r, d.mine.dmg, e.owner, false); e.hp = 0; e.noWreck = 1; }
      }
      if (d.repair && e.kind === 'building') {
        const airOnly = !!d.airpad;
        query(S, e.x, e.y, e.r + 70, q => {
          if (q.dead || q.carried || q.owner !== e.owner || q.kind !== 'unit' || q.hp >= q.maxhp) return;
          const isAir = D[q.type].move === 'air';
          if (airOnly !== isAir) return;
          q.hp = Math.min(q.maxhp, q.hp + d.repair / TPS);
          if (airOnly && hyp(q.x - e.x, q.y - e.y) < e.r + 18 && !(q.order && (PATHED[q.order.t] || q.order.t === 'attack'))) q.landed = 1;
        });
      }
    }
    // ---- deaths ----
    for (const e of S.ents) if (e.sd && S.tick >= e.sd && !e.dead) { e.hp = 0; e.sd = 0; }
    let died = false, cmdBoom = false;
    for (let pass = 0; pass < (cmdBoom ? 6 : 3); pass++) {
      let any = false;
      for (const e of S.ents) if (!e.dead && e.hp <= 0) {
        const d = D[e.type];
        const atk = e.lastAtk ? S.byId.get(e.lastAtk) : null;
        if (atk && !atk.dead && !allied(S, atk.owner, e.owner) && atk.kind === 'unit' && S.players[e.owner] && S.players[e.owner].alive && e.lastHit && S.tick - e.lastHit <= 120)
          grantXp(S, atk, Math.max(40, (d.cost && d.cost[0]) || 40));
        e.dead = true; died = any = true;
        if (e.kind === 'building') markOcc(S, e, 0);
        if (e.lastFrom != null && S.players[e.lastFrom] && !allied(S, e.lastFrom, e.owner)) S.players[e.lastFrom].kills = (S.players[e.lastFrom].kills || 0) + 1;
        if (e.noWreck) continue;
        S.fx.push({ k: 'boom', x: e.x, y: e.y, s: e.type === 'commander' ? 520 : e.kind === 'building' ? e.r * 2 : e.r * 2.4, t: S.tick, type: e.type, hd: e.hd, o: e.owner, cls: e.cls, water: isWater(S, e.x, e.y) });
        if (e.cls !== 'air' || !isWater(S, e.x, e.y)) { const m = Math.round(Math.min(1500, d.cost[0] * WRECK_K * (e.done ? 1 : e.prog))); if (m >= 5) addFeat(S, 'wreck', e.x, e.y, m, 0, { t: e.type, hd: e.kind === 'unit' ? e.hd : 0, w: isWater(S, e.x, e.y) ? 1 : 0 }); }
        if (e.cargo) { const c = S.byId.get(e.cargo); if (c) c.hp = 0; }
        if (e.type === 'commander') {
          cmdBoom = true;
          blast(S, e.x, e.y, 480, 8000, e.owner, true);
          S.fx.push({ k: 'cmdnuke', x: e.x, y: e.y, o: e.owner, t: S.tick, s: 480 });
          if (S.endMode !== 'anni') eliminate(S, e.owner, e.x, e.y);
        }
        else if (e.kind === 'building' && d.cost[0] > 1000) blast(S, e.x, e.y, e.r * 2.5, 900, e.owner, true);
      }
      if (!any) break;
    }
    if (died) {
      S.ents = S.ents.filter(e => { if (e.dead) S.byId.delete(e.id); return !e.dead; });
      if (!S.practice) {
        if (S.endMode === 'anni') {
          for (const p of S.players) if (p.alive && !S.ents.some(e => e.owner === p.id && !e.dead)) {
            const last = S.players[p.id];
            noteElim(S, p.id, last.elimX != null ? last.elimX : last.sx, last.elimY != null ? last.elimY : last.sy);
          }
        }
        const alive = S.players.filter(p => p.alive);
        const teamsAlive = new Set(alive.map(p => p.team));
        if (teamsAlive.size <= 1) {
          S.over = true;
          S.winner = alive.length ? alive[0].id : -1;
          S.winnerTeam = alive.length ? alive[0].team : -1;
        } else {
          const humanTeams = new Set(S.players.filter(p => !p.ai).map(p => p.team));
          if (humanTeams.size && ![...humanTeams].some(tm => teamsAlive.has(tm))) {
            S.over = true; S.winner = -1; S.winnerTeam = -1;
          }
        }
      }
    }
    if (S.tick % 15 === 0) S.fx = S.fx.filter(f => S.tick - f.t < 45);
    explore(S);
  }
  function noteElim(S, p, x, y) {
    const pl = S.players[p];
    if (!pl || pl.elimTick) return;
    pl.alive = false;
    pl.elimTick = S.tick;
    pl.elimX = x; pl.elimY = y;
    S.fx.push({ k: 'elim', x, y, o: p, name: pl.name || ('Player ' + (p + 1)), t: S.tick });
  }
  function eliminate(S, p, x, y) {
    const pl = S.players[p];
    if (!pl) return;
    noteElim(S, p, x != null ? x : pl.sx, y != null ? y : pl.sy);
    for (const e of S.ents) if (e.owner === p && !e.dead) e.hp = 0;
  }
  // ---- factory output: exit on the side facing the rally point (or map centre), then form up in a grid ----
  const tileXY = (S, i) => ({ x: (i % S.map.tw + .5) * S.map.ts, y: (((i / S.map.tw) | 0) + .5) * S.map.ts });
  const okAt = (S, cls, x, y) => cls === 'air' ? x > 10 && y > 10 && x < S.W - 10 && y < S.H - 10 : passable(S, cls, tileAt(S, x, y));
  function exitDirs(S, f) {
    const t = f.rally || { x: S.W / 2, y: S.H / 2 }, dx = t.x - f.x, dy = t.y - f.y;
    const a = Math.abs(dx) >= Math.abs(dy) ? [dx >= 0 ? 1 : -1, 0] : [0, dy >= 0 ? 1 : -1];
    const b = Math.abs(dx) >= Math.abs(dy) ? [0, dy >= 0 ? 1 : -1] : [dx >= 0 ? 1 : -1, 0];
    return [a, b, [-b[0], -b[1]], [-a[0], -a[1]]];
  }
  const FORM_COLS = 5, FORM_ROWS = 6, FORM_SP = 38;
  // k-th slot of a 5-wide grid whose front row is centred on (cx,cy) and whose rows stack away along dir
  function formSlot(S, cls, cx, cy, dir, k) {
    const col = k % FORM_COLS, row = Math.floor(k / FORM_COLS), off = (col - (FORM_COLS - 1) / 2) * FORM_SP;
    let x = Math.round(cx - dir[1] * off + dir[0] * row * FORM_SP), y = Math.round(cy + dir[0] * off + dir[1] * row * FORM_SP);
    x = Math.max(24, Math.min(S.W - 24, x)); y = Math.max(24, Math.min(S.H - 24, y));
    if (!okAt(S, cls, x, y)) { const i = nearestPassable(S, cls, tileAt(S, x, y), 6); if (i < 0) return null; const p = tileXY(S, i); x = p.x; y = p.y; }
    return { x, y };
  }
  // first formation slot near (cx,cy) that no friendly unit is standing on or heading to
  function freeSlot(S, f, cls, cx, cy, dir) {
    const mine = S.ents.filter(u => u.owner === f.owner && u.kind === 'unit' && !u.dead && hyp(u.x - cx, u.y - cy) < 420);
    const N = FORM_COLS * FORM_ROWS, k0 = f.outN || 0; let first = null;
    for (let j = 0; j < N; j++) {
      const k = (k0 + j) % N, s = formSlot(S, cls, cx, cy, dir, k); if (!s) continue; if (!first) first = s;
      if (!mine.some(u => hyp(u.x - s.x, u.y - s.y) < 26 || (u.order && u.order.t === 'move' && hyp(u.order.x - s.x, u.order.y - s.y) < 26))) { f.outN = (k + 1) % N; return s; }
    }
    f.outN = (k0 + 1) % N;
    return first || { x: cx, y: cy };
  }
  function freeFormSlot(S, f, cls, cx, cy, hx, hy) {
    const form = f.form != null ? f.form : ((S.players[f.owner] && S.players[f.owner].form) || 0);
    const sp = 40, N = 36;
    const slots = formSlots(N, form, cx, cy, hx || 1, hy || 0, sp).map((s, i) => ({ x: s.x, y: s.y, i }));
    slots.sort((a, b) => hyp(a.x - cx, a.y - cy) - hyp(b.x - cx, b.y - cy) || a.i - b.i);
    const mine = S.ents.filter(u => u.owner === f.owner && u.kind === 'unit' && !u.dead && hyp(u.x - cx, u.y - cy) < 420);
    const k0 = f.outN || 0;
    let first = null;
    for (let j = 0; j < N; j++) {
      const k = (k0 + j) % N, s0 = slots[k]; if (!s0) continue;
      let s = clampSlot(S, s0);
      if (!okAt(S, cls, s.x, s.y)) {
        const i = nearestPassable(S, cls, tileAt(S, s.x, s.y), 6);
        if (i < 0) continue;
        const p = tileXY(S, i); s = { x: p.x, y: p.y };
      }
      if (!first) first = s;
      if (!mine.some(u => hyp(u.x - s.x, u.y - s.y) < 26 || (u.order && (u.order.t === 'move' || u.order.t === 'amove') && hyp(u.order.x - s.x, u.order.y - s.y) < 26))) {
        f.outN = (k + 1) % N; return s;
      }
    }
    f.outN = (k0 + 1) % N;
    return first || { x: cx, y: cy };
  }
  function spawnUnit(S, f, type) {
    const d = D[type], cls = d.move; let x = f.x, y = f.y, dir = exitDirs(S, f)[0];
    if (cls !== 'air') {
      let found = false;
      for (const dd of exitDirs(S, f)) {
        const ex = f.x + dd[0] * (f.r + d.r + 10), ey = f.y + dd[1] * (f.r + d.r + 10);
        if (okAt(S, cls, ex, ey)) { x = ex; y = ey; dir = dd; found = true; break; }
      }
      if (!found) { const i = nearestPassable(S, cls, tileAt(S, f.x + dir[0] * (f.r + 20), f.y + dir[1] * (f.r + 20)), 12); if (i >= 0) { const p = tileXY(S, i); x = p.x; y = p.y; } }
    }
    const u = addEnt(S, f.owner, type, x, y);
    if (S.players[f.owner]) S.players[f.owner].built = (S.players[f.owner].built || 0) + 1;
    u.hd = u.aim = Math.atan2(dir[1], dir[0]);
    const g = f.rally || { x: f.x + dir[0] * (f.r + 110), y: f.y + dir[1] * (f.r + 110) };
    const fd = f.rally ? exitDirs(S, f)[0] : dir;
    const slot = freeFormSlot(S, f, cls, g.x, g.y, fd[0], fd[1]);
    setOrder(u, { t: 'move', x: slot.x, y: slot.y, form: 1 });
    S.fx.push({ k: 'unit', x, y, o: f.owner, t: S.tick, type });
  }

  // ---------------- snapshot / hash ----------------
  const SKIP = new Set(['fmap', 'byId', 'grid', 'map', 'fx', 'occ', 'blk', 'region', 'spots', 'vents', 'gw']);
  function serialize(S) {
    const o = {}; for (const k in S) if (!SKIP.has(k)) o[k] = S[k];
    if (S.aiKnow) { const ak = {}; for (const k of Object.keys(S.aiKnow)) { const K = S.aiKnow[k] || {}; ak[k] = { mem: K.mem || [], threats: K.threats || [] }; } o.aiKnow = ak; }
    o.players = S.players.map(p => {
      const q = {}; for (const k in p) if (k !== 'explored') q[k] = p[k];
      if (p.explored && p.explored.length) q.explored = packEx(p.explored);
      return q;
    });
    return JSON.stringify(o);
  }
  function deserialize(str) {
    const o = JSON.parse(str);
    if (o.cfg && o.cfg.world == null && o.cfg.map !== 'training') o.cfg.world = 2800;
    const S = createGame(o.cfg);
    for (const k in o) S[k] = o[k];
    S.byId = new Map(); S.occ.fill(0); S.blk.fill(0);
    for (const e of S.ents) {
      S.byId.set(e.id, e); if (e.kind === 'building') markOcc(S, e, e.id);
      if (e.kind === 'unit') {
        if (e.fire == null) e.fire = FIRE_WILL;
        if (e.stance == null) e.stance = STANCE_MANEUVER;
        e.xp = e.xp || 0; e.rank = e.rank || 0;
        if (e.rank) { const base = D[e.type].hp; e.maxhp = Math.round(base * (1 + VET_HP * e.rank)); if (e.hp > e.maxhp) e.hp = e.maxhp; }
      }
      if (D[e.type] && D[e.type].makes && e.rep == null) e.rep = 0;
      if (D[e.type] && D[e.type].makes && e.form == null) e.form = 0;
    }
    if (!S.speed) S.speed = 1;
    if (S.endMode !== 'anni') S.endMode = 'commander';
    S.fmap = null; S.fx = [];
    const N = S.map.tw * S.map.th;
    for (const p of S.players) {
      p.diff = normDiff(p.diff);
      const col = COLORS.find(k => k.id === p.colorId) || COLORS.find(k => k.id === p.color);
      if (col) { p.color = col.c; p.colorId = col.id; }
      if (p.team == null || p.team === '') p.team = normTeam(null, p.id);
      else p.team = normTeam(p.team, p.id);
      if (p.form == null) p.form = 0;
      if (typeof p.explored === 'string') { const buf = new Uint8Array(N); unpackEx(buf, p.explored); p.explored = buf; }
      else if (p.explored && !(p.explored instanceof Uint8Array)) { const buf = new Uint8Array(N); for (let i = 0; i < N; i++) buf[i] = p.explored[i] ? 1 : 0; p.explored = buf; }
    }
    return S;
  }
  function hash(S) {
    let h = 2166136261 >>> 0; const mix = v => { h = Math.imul(h ^ (Math.round(v * 16) | 0), 16777619) >>> 0; };
    mix(S.tick); mix(S.rng); mix(S.speed || 1); mix(S.endMode === 'anni' ? 2 : 1); mix(S.W || 0); for (const e of S.ents) { mix(e.id); mix(e.x); mix(e.y); mix(e.hp); mix(e.xp || 0); mix(e.rank || 0); mix(e.fire == null ? 2 : e.fire); mix(e.stance == null ? 1 : e.stance); mix(e.rep || 0); mix(e.form || 0); } for (const p of S.players) { mix(p.m); mix(p.e); mix(p.form || 0); mix(p.team || 0); mix(p.kills || 0); mix(Math.round((p.mined || 0) * 10)); mix(p.built || 0); }
    return h;
  }
  function metalOf(S, e) {
    if (e.type !== 'extractor') return D[e.type].metal || 0;
    if (S.spots.some(s => s.x === e.x && s.y === e.y)) return D.extractor.metal;
    return S.map.groundMetal || 0;
  }
  function income(S, p) { const pl = S.players[p]; return { m: pl.im, e: pl.ie, sm: pl.sm, se: pl.se }; }
  const afford = () => true; // costs drain across construction instead of being paid up front

  function selCategory(type) {
    const d = D[type]; if (!d || d.kind !== 'unit') return null;
    if (d.cls === 'air' || d.move === 'air') return 'air';
    if (d.cls === 'bot') return 'bots';
    if (d.cls === 'veh') return 'vehicles';
    if (d.cls === 'hover' || d.move === 'hover') return 'hover';
    if (d.cls === 'ship' || d.cls === 'sub' || d.move === 'ship') return 'naval';
    if (d.cls === 'cmdr') return 'commander';
    return null;
  }
  function isArmyUnit(type) {
    const c = selCategory(type), d = D[type];
    return !!d && (c === 'vehicles' || c === 'bots') && !d.W;
  }
  function isFighter(type) {
    const d = D[type];
    if (!d || d.kind !== 'unit' || d.cls !== 'air' || d.W) return false;
    const wps = d.weapons || [];
    return wps.length > 0 && wps.every(w => w.type === 'aa');
  }
  function isBuilderUnit(type) {
    const d = D[type];
    return !!(d && d.kind === 'unit' && d.W);
  }
  const api = { TPS, COLORS, DEFS: D, BUILDS, WT, NUKE_R, NUKE_DMG, STOCK_W, DIFFS, normDiff, normTeam, allied, CAP_W, CAP_PAD, CAP_DECAY, canCapture, captureRange, captureWork, OVER_RANGE, OVER_DMG, OVER_AOE, OVER_E, OVER_CD, CLOAK_E, FIRE_HOLD, FIRE_RETURN, FIRE_WILL, STANCE_HOLD, STANCE_MANEUVER, STANCE_ROAM, VET_MAX, VET_HP, VET_DMG, VET_RELOAD, vetThresh, vetCost, formSlots, addEnt, createGame, step, apply, canPlace, siteFor, canBuild, afford, income, hash, serialize, deserialize, tileAt, isWater, domainOf, findPath, Maps, selCategory, isArmyUnit, isFighter, isBuilderUnit, heightAt, elevBonus, rangeOf, sightOf, ridgeBlocked, canSee, climbOk, climbMax, CLIMB_VEH, CLIMB_BOT, ELEV_REF, ELEV_MAX, markSight };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sim = api;
})(typeof self !== 'undefined' ? self : this);

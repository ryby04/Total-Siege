'use strict';
/* v7.1.2: brown team color is a true dark brown, not orange. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js');

const BROWN = '#5a3a1e';
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const dist = (a, b) => { const A = rgb(a), B = rgb(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
function hsl(hex) {
  let [r, g, b] = rgb(hex); r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (mx === r) h = ((g - b) / d) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s, l };
}
function shade(hex, a) {
  const [r, g, b] = rgb(hex), f = a < 0 ? 0 : 255, t = Math.abs(a);
  return [Math.round((f - r) * t + r), Math.round((f - g) * t + g), Math.round((f - b) * t + b)];
}

const by = Object.fromEntries(Sim.COLORS.map(c => [c.id, c]));
assert(by.brown && by.brown.n === 'Brown', 'brown is a named team color');
assert(by.brown.c.toLowerCase() === BROWN, 'brown hex is ' + BROWN + ' (got ' + by.brown.c + ')');

const { h, s, l } = hsl(by.brown.c);
assert(h >= 18 && h <= 40, 'hue is in the brown band (got ' + h.toFixed(1) + '°)');
assert(l >= 0.16 && l <= 0.32, 'lightness is a dark brown, not orange or tan (L=' + l.toFixed(2) + ')');
assert(s >= 0.40 && s <= 0.75, 'saturation is clearly brown, not grey or neon (S=' + s.toFixed(2) + ')');
const [R, G, B] = rgb(by.brown.c);
assert(R >= 0x5a && R <= 0x6b && G >= 0x3a && G <= 0x44 && B >= 0x1e && B <= 0x23,
  'RGB sits in the #5a3a1e–#6b4423 range (got ' + by.brown.c + ')');
assert(R > G && G > B, 'channel order is red > green > blue (brown, not yellow-olive)');

// Not orange: the old swatch was #e07a22 (L≈0.51, max 224)
assert(l < 0.35 && Math.max(R, G, B) <= 0x6b, 'darker than orange/tan (max channel ' + Math.max(R, G, B) + ')');
assert(dist(by.brown.c, '#e07a22') >= 80, 'visibly different from the old orange-brown');

const red = by.red.c, yellow = by.yellow.c;
assert(dist(by.brown.c, red) >= 80, 'distinct from red (d=' + dist(by.brown.c, red).toFixed(0) + ')');
assert(dist(by.brown.c, yellow) >= 80, 'distinct from yellow (d=' + dist(by.brown.c, yellow).toFixed(0) + ')');
for (const id of ['purple', 'blue', 'green']) {
  const d = dist(by.brown.c, by[id].c);
  assert(d >= 80, 'distinct from ' + id + ' (d=' + d.toFixed(0) + ')');
}

// Temperate / Damascus Trail terrain (map palettes are unchanged; team color must still read)
const terrain = {
  'temperate low': '#4a5c34',
  'temperate mid': '#606842',
  'temperate high': '#7a745c',
  'temperate cliff': '#5c564c'
};
for (const [name, hex] of Object.entries(terrain)) {
  // Hue separation matters more than raw RGB here (green/khaki vs chocolate)
  const th = hsl(hex).h;
  const hueGap = Math.min(Math.abs(h - th), 360 - Math.abs(h - th));
  assert(hueGap >= 12 || dist(by.brown.c, hex) >= 45,
    'reads against ' + name + ' (hue gap ' + hueGap.toFixed(0) + '°, d=' + dist(by.brown.c, hex).toFixed(0) + ')');
}

// Derived highlight / shade stay dark brown, not orange or tan
const hi = shade(by.brown.c, 0.25), lo = shade(by.brown.c, -0.35);
const hiHex = '#' + hi.map(v => v.toString(16).padStart(2, '0')).join('');
const loHex = '#' + lo.map(v => v.toString(16).padStart(2, '0')).join('');
const hiH = hsl(hiHex), loH = hsl(loHex);
assert(hi[0] < 180 && hiH.l <= 0.55 && hiH.h >= 15 && hiH.h <= 45, 'highlight stays a dark brown, not tan/orange (' + hiHex + ', L=' + hiH.l.toFixed(2) + ')');
assert(lo[0] < R && loH.l < l && loH.h >= 15 && loH.h <= 45, 'shade is a darker brown (' + loHex + ')');

// Wired through createGame, and old orange saves remap
{
  const S = Sim.createGame({ map: 'highlands', seed: 3, players: [{ color: 'brown' }, { color: 'red' }] });
  assert(S.players[0].color === BROWN && S.players[0].colorId === 'brown', 'createGame uses the new brown');
  const raw = JSON.parse(Sim.serialize(S));
  raw.players[0].color = '#e07a22';
  const L = Sim.deserialize(JSON.stringify(raw));
  assert(L.players[0].color === BROWN && L.players[0].colorId === 'brown', 'old orange-brown saves remap to the new hex');
}

// Other team colors and map count untouched
assert(by.red.c === '#ff2d22' && by.yellow.c === '#ffc400', 'red and yellow are unchanged');
assert(Sim.COLORS.length === 6, 'still six team colors');
assert(require('../maps.js').MAPS.some(m => m.id === 'damascus'), 'Damascus Trail map is unchanged / still listed');


// ---------- Riveted Heights (all-steel elevation) ----------
{
  const Maps = require('../maps.js');
  const def = Maps.MAPS.find(m => m.id === 'riveted');
  assert(def, 'Riveted Heights is listed');
  assert(def.name === 'Riveted Heights' && def.theme === 'metal' && def.layout === 'steel', 'metal theme with steel layout');
  assert(/steel|plating|ridge|metal/i.test(def.desc), 'description mentions the steel hills');
  const sizes = { 2: 4200, 3: 4920, 4: 5600, 5: 6320, 6: 7000 };
  for (const n of [2, 3, 4, 5, 6]) {
    const S = Sim.createGame({ map: 'riveted', seed: 7, players: n });
    assert(S.W === sizes[n] && S.W >= 2800, n + 'p is ' + sizes[n]);
    assert(S.map.metalGround && S.map.groundMetal, n + 'p is an all-metal world');
    assert([...S.map.type].every(t => t !== 1), n + 'p has no water');
    const hMin = Math.min(...S.map.height), hMax = Math.max(...S.map.height);
    assert(hMax - hMin > 0.35, n + 'p has real elevation (' + hMin.toFixed(2) + '–' + hMax.toFixed(2) + ')');
    let mind = 1e9;
    for (let i = 0; i < n; i++) {
      const p = S.players[i];
      assert(p.sx > 160 && p.sy > 160 && p.sx < S.W - 160 && p.sy < S.H - 160, 'start in bounds');
      assert(S.map.type[Sim.tileAt(S, p.sx, p.sy)] === 0, 'start is land');
      assert(S.spots.filter(s => Math.hypot(s.x - p.sx, s.y - p.sy) < 700).length >= 2, n + 'p start ' + i + ' has metal nearby');
      for (let j = i + 1; j < n; j++) mind = Math.min(mind, Math.hypot(p.sx - S.players[j].sx, p.sy - S.players[j].sy));
    }
    assert(mind > 1200, n + 'p starts are spread (min ' + Math.round(mind) + ')');
    const regs = S.players.map(p => S.region[Sim.tileAt(S, p.sx, p.sy)]);
    assert(regs.every(r => r === regs[0] && r > 0), n + 'p starts share a land region');
    const path = Sim.findPath(S, 'ground', S.players[0].sx, S.players[0].sy, S.players[1].sx, S.players[1].sy, 'cmdr');
    const veh = Sim.findPath(S, 'ground', S.players[0].sx, S.players[0].sy, S.players[1].sx, S.players[1].sy, 'dart');
    assert(path && path.length && veh && veh.length, n + 'p commander and vehicle can path between starts');
    let hi = 0, hx = S.W / 2, hy = S.H / 2;
    for (let i = 0; i < S.map.height.length; i++) if (S.map.height[i] > hi && S.map.type[i] === 0) {
      hi = S.map.height[i]; hx = ((i % S.map.tw) + 0.5) * S.map.ts; hy = (Math.floor(i / S.map.tw) + 0.5) * S.map.ts;
    }
    const bonus = Sim.elevBonus(S, { x: hx, y: hy, cls: 'ground', type: 'commander' });
    assert(bonus > 0.12 && bonus <= Sim.ELEV_MAX, n + 'p steel crest is high ground (bonus ' + bonus.toFixed(3) + ')');
    console.log('ok riveted', n + 'p min', Math.round(mind), 'h', hMin.toFixed(2) + '–' + hMax.toFixed(2), 'bonus', bonus.toFixed(3));
  }
  const S = Sim.createGame({ map: 'riveted', seed: 1, players: [{ color: 'blue' }, { color: 'red' }] });
  let off = null;
  for (let x = 400; x < S.W - 400 && !off; x += 80) for (let y = 400; y < S.H - 400 && !off; y += 80) {
    if (S.map.type[Sim.tileAt(S, x, y)] !== 0) continue;
    if (S.spots.some(s => Math.hypot(s.x - x, s.y - y) < 140)) continue;
    if (Sim.canPlace(S, 'extractor', x, y)) off = { x, y };
  }
  assert(off && Sim.canPlace(S, 'extractor', off.x, off.y), 'extractors place off-spot on Riveted Heights');
}

// ---------- retired maps fall back safely ----------
{
  const Maps = require('../maps.js');
  const retired = ['ironworld', 'canyon', 'archipelago'];
  for (const id of retired) {
    assert(!Maps.MAPS.some(m => m.id === id), id + ' is no longer in the public list');
    const def = Maps.resolve(id);
    assert(def && def.id === 'highlands', id + ' resolves to Greenmoor Highlands (got ' + (def && def.id) + ')');
    const S = Sim.createGame({ map: id, seed: 3, players: 2 });
    assert(S && S.map && S.W === 4200 && S.players.length === 2, 'createGame(' + id + ') does not crash');
    assert(S.map.id === 'highlands' && S.cfg.map === 'highlands', 'new game on ' + id + ' falls back to highlands');
  }
  const raw = JSON.parse(Sim.serialize(Sim.createGame({ map: 'highlands', seed: 1, players: 2 })));
  raw.cfg.map = 'ironworld';
  const L = Sim.deserialize(JSON.stringify(raw));
  assert(L && L.W === 4200 && L.players.length === 2, 'save that names a deleted map still loads');
  for (const id of ['highlands', 'magma', 'arctic', 'crowgate', 'silverrun', 'crownmesa', 'switchback', 'spineshoals', 'windbreak', 'damascus', 'riveted']) {
    assert(Maps.MAPS.some(m => m.id === id), 'kept public map ' + id);
  }
  assert(Maps.resolve('training').id === 'training' && Maps.genMap('training', 2, 1).W === 1600, 'Training Yard is unchanged');
  assert(Maps.MAPS.length === 11, '11 public maps (3 retired, 1 added)');
}

// AI smoke on the steel map
{
  function smoke(n, diff, ticks) {
    const players = [];
    for (let i = 0; i < n; i++) players.push({ color: Sim.COLORS[i].id, name: i ? 'AI ' + i : 'A', ai: i > 0, diff });
    const S = Sim.createGame({ map: 'riveted', seed: 19 + n, players });
    const t0 = Date.now();
    for (let i = 0; i < ticks; i++) Sim.step(S, []);
    const ai = S.players.filter(p => p.ai);
    return { n, diff, ms: Date.now() - t0, alive: ai.filter(p => p.alive).length, buildings: S.ents.filter(e => !e.dead && e.kind === 'building' && e.owner > 0).length, income: ai.reduce((s, p) => s + (p.im || 0), 0) };
  }
  for (const diff of ['easy', 'medium', 'hard']) {
    const r = smoke(2, diff, 1500);
    assert(r.alive === 1, 'riveted 2p ' + diff + ' AI stays alive');
    if (diff !== 'easy') assert(r.buildings > 0 || r.income > 1, 'riveted 2p ' + diff + ' expands (bld ' + r.buildings + ')');
    console.log('ok smoke riveted 2p', diff, 'bld', r.buildings, 'inc', r.income.toFixed(2), r.ms + 'ms');
  }
  const r6 = smoke(6, 'medium', 900);
  assert(r6.alive >= 4, 'riveted 6p medium: most AI alive (' + r6.alive + ')');
  assert(r6.buildings > 0 || r6.income > 1, 'riveted 6p expands');
  console.log('ok smoke riveted 6p medium', 'bld', r6.buildings, 'inc', r6.income.toFixed(2), 'alive', r6.alive, r6.ms + 'ms');
}

console.log('v7.1.2 tests passed', BROWN, 'H' + h.toFixed(1), 'S' + s.toFixed(2), 'L' + l.toFixed(2));

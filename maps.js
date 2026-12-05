'use strict';
/* Total Siege - procedural original maps. Deterministic integer-hash noise (no Math.random).
   Tile types: 0 land, 1 water, 2 cliff/rock (blocks ground), 3 lava (blocks ground & hover).
   Public maps scale with player count (2p ~4200, 6p ~7000). Training Yard stays 1600. */
(function (root) {
  const TS = 40;
  const BASE = 2800;
  // 2..6 players. All values are multiples of the 40px tile size. Never smaller than BASE.
  const WORLD = [0, 0, 4200, 4920, 5600, 6320, 7000];
  function worldSize(n) {
    const k = Math.max(2, Math.min(6, n | 0));
    return WORLD[k];
  }
  const MAPS = [
    { id: 'highlands', name: 'Greenmoor Highlands', theme: 'temperate', desc: 'Rolling hills, lakes and forests', wind: [6, 20], tidal: 14 },
    { id: 'archipelago', name: 'Shattered Isles', theme: 'tropical', desc: 'Islands and open sea - naval war', wind: [8, 24], tidal: 20 },
    { id: 'canyon', name: 'Red Gorge', theme: 'canyon', desc: 'Cliff walls with narrow chokepoints', wind: [2, 12], tidal: 0 },
    { id: 'magma', name: 'Cinder Wastes', theme: 'lava', desc: 'Desert cut by lava rivers', wind: [0, 10], tidal: 0 },
    { id: 'arctic', name: 'Frostbite Shelf', theme: 'arctic', desc: 'Snowfields around a frozen sea', wind: [12, 28], tidal: 16 },
    { id: 'ironworld', name: 'Ironworld', theme: 'metal', desc: 'Solid metal plating — extractors work anywhere', wind: [4, 14], tidal: 0 }
  ];
  const HIDDEN = [
    { id: 'training', name: 'Training Yard', theme: 'temperate', desc: 'A small practice field', wind: [6, 16], tidal: 0, size: 1600, startR: 520 }
  ];
  function hash2(x, y, s) {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s, oct) { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, y * f, s + i * 17); n += a; a *= 0.5; f *= 2; } return t / n; }
  const TRIG = []; for (let i = 0; i < 360; i++) TRIG.push([Math.round(Math.cos(i * Math.PI / 180) * 1e6) / 1e6, Math.round(Math.sin(i * Math.PI / 180) * 1e6) / 1e6]);
  const cosd = d => TRIG[((Math.round(d) % 360) + 360) % 360][0], sind = d => TRIG[((Math.round(d) % 360) + 360) % 360][1];

  function genMap(id, n, seed, opt) {
    const def = MAPS.find(m => m.id === id) || HIDDEN.find(m => m.id === id) || MAPS[0];
    n = Math.max(2, Math.min(6, n | 0));
    let W, H;
    if (def.size) W = H = def.size;
    else if (opt && opt.world > 0) W = H = opt.world;
    else W = H = worldSize(n);
    W = Math.round(W / TS) * TS; H = W;
    const sc = def.size ? 1 : W / BASE;
    const px = v => Math.round(v * sc);
    const tw = W / TS, th = H / TS, N = tw * th, cx = W / 2, cy = H / 2;
    const height = new Float32Array(N), type = new Uint8Array(N);
    const s0 = (seed | 0) & 0xffff;
    const starts = [];
    const rad = def.startR || px(1040);
    for (let i = 0; i < n; i++) { const a = 90 + i * 360 / n; starts.push({ x: Math.round(cx + cosd(a) * rad), y: Math.round(cy + sind(a) * rad), a }); }
    const sea = { temperate: 0.30, tropical: 0.42, canyon: -1, lava: -1, arctic: 0.31, metal: -1 }[def.theme];
    for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
      const i = ty * tw + tx, x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
      let h = fbm(x / 520, y / 520, s0 + 3, 4);
      const dc = Math.hypot(x - cx, y - cy);
      if (def.theme === 'tropical') {
        let bump = 0;
        for (const st of starts) bump = Math.max(bump, 1 - Math.hypot(x - st.x, y - st.y) / px(470));
        bump = Math.max(bump, 1 - dc / px(420));
        for (let k = 0; k < n; k++) { const a = 90 + (k + 0.5) * 360 / n; bump = Math.max(bump, 0.9 - Math.hypot(x - (cx + cosd(a) * px(700)), y - (cy + sind(a) * px(700))) / px(260)); }
        h = 0.22 + 0.5 * Math.max(0, bump) + (h - 0.5) * 0.35;
      } else if (def.theme === 'arctic') {
        h = h - Math.max(0, 1 - dc / px(520)) * 0.35;
      } else if (def.theme === 'metal') {
        h = 0.50 + (h - 0.5) * 0.22;
      }
      height[i] = h;
      let t = 0;
      if (sea > 0 && h < sea) t = 1;
      else if (def.theme !== 'metal' && def.theme !== 'tropical' && h > (def.theme === 'temperate' || def.theme === 'arctic' ? 0.69 : 0.74)) t = 2;
      if (def.theme === 'metal' && fbm(x / 280, y / 280, s0 + 15, 3) > 0.84 && dc > px(380)) t = 2;
      if (def.theme === 'canyon') {
        let ang = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
        for (let k = 0; k < n; k++) {
          const b = 90 + (k + 0.5) * 360 / n; let dd = ((ang - b) % 360 + 540) % 360 - 180;
          const lateral = Math.abs(dd) * Math.PI / 180 * dc;
          if (lateral < px(60) + px(30) * vnoise(x / 90, y / 90, s0) && dc > px(230) && !(dc > px(640) && dc < px(800))) t = 2;
        }
        if (dc > px(1330)) t = 2;
        if (dc > px(330) && dc < px(380) && (Math.floor((ang + 360) / 30) % 3 === 0)) t = 2;
      }
      if (def.theme === 'lava') {
        const r = Math.abs(fbm(x / 700, y / 700, s0 + 9, 3) - 0.5);
        if (r < 0.03 || fbm(x / 300, y / 300, s0 + 21, 3) > 0.73) t = 3;
      }
      type[i] = t;
    }
    const setDisk = (x, y, r, t, onlyBlocked) => {
      for (let ty = Math.max(0, Math.floor((y - r) / TS)); ty <= Math.min(th - 1, Math.floor((y + r) / TS)); ty++)
        for (let tx = Math.max(0, Math.floor((x - r) / TS)); tx <= Math.min(tw - 1, Math.floor((x + r) / TS)); tx++) {
          const i = ty * tw + tx; if (Math.hypot((tx + .5) * TS - x, (ty + .5) * TS - y) > r) continue;
          if (onlyBlocked === 'blocked' && type[i] === 1) continue;
          if (onlyBlocked === 'any' || onlyBlocked === 'blocked' || type[i] !== 1) { type[i] = t; if (t === 0) height[i] = Math.min(Math.max(height[i], (sea > 0 ? sea : 0) + 0.06), 0.7); }
        }
    };
    const corridor = (a, b, w, mode) => { const d = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.ceil(d / 30); for (let k = 0; k <= steps; k++) setDisk(a.x + (b.x - a.x) * k / steps, a.y + (b.y - a.y) * k / steps, w, 0, mode); };
    if (def.theme !== 'tropical' && def.theme !== 'canyon') for (let k = 0; k < n; k++) corridor(starts[k], starts[(k + 1) % n], px(70), def.theme === 'temperate' ? 'any' : 'blocked');
    if (def.theme === 'lava') for (const st of starts) corridor(st, { x: cx, y: cy }, px(60), 'blocked');
    if (def.theme === 'arctic') for (const st of starts) corridor(st, { x: cx + (st.x - cx) * 0.45, y: cy + (st.y - cy) * 0.45 }, px(60), 'blocked');
    for (const st of starts) setDisk(st.x, st.y, px(300), 0, 'any');
    const spots = [], vents = [];
    const free = (x, y, list, d) => list.every(p => Math.hypot(p.x - x, p.y - y) >= d);
    const snap = v => Math.round(v / TS) * TS;
    const pad = px(120);
    const addRes = (list, x, y) => { x = snap(x); y = snap(y); if (x < pad || y < pad || x > W - pad || y > H - pad) return false; if (!free(x, y, spots.concat(vents), pad)) return false; setDisk(x, y, px(70), 0, 'any'); list.push({ x, y }); return true; };
    for (const st of starts) {
      const toC = Math.atan2(cy - st.y, cx - st.x) * 180 / Math.PI;
      const near = def.theme === 'metal' ? [[35, px(200)], [-35, px(200)]] : def.id === 'training' ? [[30, 180], [-40, 180], [0, 250]] : [[40, px(190)], [-40, px(190)], [0, px(260)], [180, px(200)]];
      for (const [da, d] of near) addRes(spots, st.x + cosd(toC + da) * d, st.y + sind(toC + da) * d);
      const vd = def.id === 'training' ? 260 : px(300);
      addRes(vents, st.x + cosd(toC + 100) * vd, st.y + sind(toC + 100) * vd);
    }
    let k = 0, tries = 0;
    const area = sc * sc;
    const spotTarget = def.theme === 'metal' ? n + 4 + Math.round((n + 4) * Math.max(0, area - 1)) : def.id === 'training' ? 2 : Math.round((4 * n + 6) * area);
    const tryMax = Math.round(4000 * Math.max(1, area));
    while (k < spotTarget && tries++ < tryMax) {
      const x = pad + 30 + hash2(tries, 1, s0) * (W - 2 * pad - 60), y = pad + 30 + hash2(tries, 2, s0) * (H - 2 * pad - 60);
      const t = type[Math.floor(y / TS) * tw + Math.floor(x / TS)];
      if (t !== 0 || !free(x, y, starts, px(380))) continue;
      if (addRes(spots, x, y)) k++;
    }
    k = 0; tries = 0;
    const ventTarget = def.id === 'training' ? 1 : Math.max(2 + Math.floor(n / 2), Math.round((2 + Math.floor(n / 2)) * area));
    while (k < ventTarget && tries++ < tryMax) {
      const x = px(200) + hash2(tries, 3, s0) * (W - px(400)), y = px(200) + hash2(tries, 4, s0) * (H - px(400));
      if (type[Math.floor(y / TS) * tw + Math.floor(x / TS)] !== 0 || !free(x, y, starts, px(450))) continue;
      if (addRes(vents, x, y)) k++;
    }
    const feats = [];
    const featMax = def.theme === 'metal' ? Math.round(700 * Math.max(1, area)) : def.id === 'training' ? 120 : Math.round(900 * Math.max(1, area));
    const startClear = def.id === 'training' ? 180 : px(260);
    const featTries = Math.round(3200 * Math.max(1, area));
    for (let j = 0; j < featTries && feats.length < featMax; j++) {
      const x = hash2(j, 7, s0) * W, y = hash2(j, 8, s0) * H, i = Math.floor(y / TS) * tw + Math.floor(x / TS);
      if (i < 0 || i >= N || type[i] !== 0 || !free(x, y, starts, startClear) || !free(x, y, spots.concat(vents), 60)) continue;
      const f = fbm(x / 300, y / 300, s0 + 40, 3), r = hash2(j, 9, s0);
      let knd = null;
      if (def.theme === 'metal') {
        if (f > 0.42 || r < 0.45) knd = r < 0.72 ? 'wreck' : 'rock';
      } else if (def.id === 'training') {
        if (r < 0.08) knd = 'wreck'; else if (r < 0.14) knd = 'rock'; else if (f > 0.62) knd = 'tree';
      } else if (f > 0.55 || r < 0.12) knd = r < 0.08 ? 'rock' : r < 0.1 ? 'wreck' : 'tree';
      if (knd) feats.push({ x, y, k: knd, s: 0.7 + hash2(j, 10, s0) * 0.6, r: hash2(j, 11, s0) * 6.28 });
    }
    if (def.id === 'training' && starts[0]) {
      const wx = snap(starts[0].x + 200), wy = snap(starts[0].y - 40);
      if (wx > 80 && wy > 80 && wx < W - 80 && wy < H - 80 && type[Math.floor(wy / TS) * tw + Math.floor(wx / TS)] === 0)
        feats.push({ x: wx, y: wy, k: 'wreck', s: 1.15, r: 0.6 });
    }
    return { id: def.id, name: def.name, theme: def.theme, wind: def.wind, tidal: sea > 0 ? def.tidal : 0, W, H, ts: TS, tw, th, height, type, starts, spots, vents, feats, metalGround: def.theme === 'metal' ? 1 : 0, groundMetal: def.theme === 'metal' ? 1 : 0 };
  }
  const api = { MAPS, genMap, worldSize, BASE, TS, hash2, fbm, vnoise };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Maps = api;
})(typeof self !== 'undefined' ? self : this);

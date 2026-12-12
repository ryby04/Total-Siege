'use strict';
/* Total Siege - procedural original maps. Deterministic integer-hash noise (no Math.random).
   Tile types: 0 land, 1 water, 2 cliff/rock (blocks ground), 3 lava (blocks ground & hover).
   Public maps scale with player count (2p ~4200, 6p ~7000). Training Yard stays 1600.
   Layout maps sculpt real elevation (hills, ridges, valleys, plateaus, passes). */
(function (root) {
  const TS = 40;
  const BASE = 2800;
  // 2..6 players. All values are multiples of the 40px tile size. Never smaller than BASE.
  // Medium keeps the previous player-count scale. Large and Huge add room for 4–6 player games.
  // Every value is a multiple of the 40px tile.
  const WORLD = {
    medium: [0, 0, 4200, 4920, 5600, 6320, 7000],
    large: [0, 0, 5880, 6920, 7840, 8840, 9800],
    huge: [0, 0, 7560, 8880, 10080, 11360, 12600]
  };
  function normSize(s) { return s === 'large' || s === 'huge' ? s : 'medium'; }
  function worldSize(n, size) {
    const k = Math.max(2, Math.min(6, n | 0));
    const table = WORLD[normSize(size)] || WORLD.medium;
    return table[k];
  }
  const MAPS = [
    { id: 'highlands', name: 'Greenmoor Highlands', theme: 'temperate', desc: 'Rolling hills, lakes and forests', wind: [6, 20], tidal: 14 },
    { id: 'magma', name: 'Cinder Wastes', theme: 'lava', desc: 'Desert cut by lava rivers', wind: [0, 10], tidal: 0 },
    { id: 'arctic', name: 'Frostbite Shelf', theme: 'arctic', desc: 'Snowfields around a frozen sea', wind: [12, 28], tidal: 16 },
    { id: 'crowgate', name: 'Crowgate Pass', theme: 'alpine', layout: 'pass', desc: 'A tight mountain pass between two ranges', wind: [8, 22], tidal: 0 },
    { id: 'silverrun', name: 'Silverrun Vale', theme: 'temperate', layout: 'vale', desc: 'A river valley with fords and hills on both banks', wind: [6, 18], tidal: 16 },
    { id: 'crownmesa', name: 'Crown Mesa', theme: 'canyon', layout: 'mesa', desc: 'A high central mesa — hold the crown', wind: [4, 16], tidal: 0 },
    { id: 'switchback', name: 'Switchback Gulch', theme: 'canyon', layout: 'gulch', desc: 'Switching canyons under a red rim', wind: [2, 12], tidal: 0 },
    { id: 'spineshoals', name: 'Spine Shoals', theme: 'tropical', layout: 'shoals', desc: 'Hilly islands along a rocky spine — naval war', wind: [8, 24], tidal: 20 },
    { id: 'windbreak', name: 'Windbreak March', theme: 'temperate', layout: 'march', desc: 'Highlands, a mid bench, and lowlands split by scarps', wind: [7, 20], tidal: 12 },
    { id: 'damascus', name: 'Damascus Trail', theme: 'temperate', layout: 'logo', desc: 'A D-shaped mesa with a cross pass under a lettered mountain arc', wind: [6, 18], tidal: 0 },
    { id: 'riveted', name: 'Riveted Heights', theme: 'metal', layout: 'steel', desc: 'All-steel industrial hills — plating, ridges and ramps, metal everywhere', wind: [4, 14], tidal: 0 }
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
  const smstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1))); return t * t * (3 - 2 * t); };

  /* Packed 250x250 class mask derived from the Damascus Trail Apparel logo
     (research/damascus-trail-logo.png): 0 empty, 1 D plateau, 2 lettering, 3 EST. 2025. */
  const DT_MW = 250, DT_MH = 250;
  const DT_RLE = '08ku.29.06f.25.05.2c.068.2a.04.2d.08.28.05m.2f.04.2e.07.29.05k.2g.05.2d.07.29.05k.2g.05.2e.06.29.05k.2c.01.23.05.26.01.27.06.29.07.24.059.2c.09.26.02.26.05.29.08.27.056.24.01.27.09.26.02.26.05.29.08.28.055.23.03.26.09.26.01.27.04.2a.08.28.05b.26.09.26.01.27.04.2a.08.28.05b.26.09.2e.04.2a.08.28.05b.27.08.2d.04.2b.07.27.06.25.052.27.08.2d.04.2b.07.27.06.26.049.23.0q.26.08.2c.04.2c.06.28.06.28.045.26.0p.26.08.2b.05.2c.06.27.06.29.044.27.0p.27.07.2b.05.2c.05.28.06.29.043.29.0o.27.07.2b.04.2d.05.27.06.2a.042.2b.0o.26.07.2c.03.2d.05.27.05.29.044.2b.0o.26.07.2c.02.2e.04.27.06.28.045.25.01.25.0o.27.06.2c.02.26.02.26.04.27.05.28.046.26.0t.27.06.2j.03.26.03.28.05.28.046.2a.0p.27.05.2k.03.26.03.27.05.28.03z.24.04.2g.0k.27.04.2k.02.27.02.28.04.28.03z.25.04.2h.0i.28.04.2k.01.28.02.27.05.28.03y.27.04.2h.0h.28.04.2k.01.28.02.27.04.28.03y.29.04.2h.0g.28.0l.23.01.2h.03.29.03y.2a.05.2g.0f.24.0u.2f.04.28.03z.2b.0b.29.01h.2b.03.28.03y.2e.0c.27.01k.28.02.29.03x.24.02.2a.0c.26.01m.2g.03x.25.03.2a.0b.26.01o.2d.03x.27.03.2a.0a.26.01s.2a.03v.29.03.2b.02.2c.01t.2a.03u.2a.03.2b.01.2c.01u.2d.03q.2b.03.2a.01.2b.01x.2b.0o.23.031.2a.04.2k.01y.2a.0o.24.031.2a.04.2h.022.27.0o.26.031.2b.03.28.01.26.0r.1c.011.26.0m.29.02s.24.05.2b.03.27.01.24.0k.1u.0u.23.0l.2b.02r.27.04.2b.03.26.0k.113.01c.2e.02q.28.04.2b.01.27.0f.11c.015.2h.02p.29.06.2h.0c.11i.010.2j.02o.2a.07.2g.09.11o.0v.2l.02o.27.0b.2e.08.11s.0r.2k.02q.27.0d.2d.06.11w.0l.2n.02r.26.0f.2b.05.120.0j.2n.02r.26.0d.2b.05.123.0i.2m.02s.26.0d.25.09.127.0g.2l.02t.27.0c.26.07.12a.0f.26.03.2a.02u.27.0c.26.06.12c.0f.24.03.2a.0a.24.02h.28.0b.26.05.12e.0e.24.02.2a.0a.25.02i.28.0b.25.03.12h.0g.2c.0a.27.02h.2a.08.26.03.12i.0f.2b.08.2a.02h.2c.05.27.02.12k.0e.2a.07.2c.02i.2m.02.12m.0d.29.05.2g.02i.2l.01.12o.0d.27.04.2i.02j.2j.01.12q.0d.25.03.2k.02k.2i.01.12r.0c.24.01.2n.029.25.08.2f.01.12t.0d.2i.01.27.029.28.07.2b.03.12u.0c.2q.028.29.04.26.0a.12v.0c.2q.028.29.02.2a.08.12w.0b.2p.029.2n.06.12x.0b.28.02.2e.029.25.02.2g.06.12x.0b.25.06.2c.02a.2o.04.12z.0b.23.08.29.02c.2o.04.12z.037.2f.02.27.04.130.0y.24.024.2d.06.25.04.130.0x.25.025.2b.07.25.04.131.0s.29.026.28.08.26.04.131.0n.2e.02j.29.04.131.0c.23.03.2k.02i.29.04.132.0b.2q.02i.28.06.131.0b.2q.02i.28.06.131.0b.2q.02k.26.06.132.0a.2i.02.26.01z.24.05.2h.08.131.0a.2q.01z.2q.08.131.0b.27.02.2g.01z.2q.09.130.0b.24.05.2f.020.2q.0a.130.0a.23.07.2e.020.2q.0b.12z.0l.2c.021.2q.0c.12y.0m.29.023.2i.04.24.0e.12w.02y.2i.0p.17.01.12l.02y.2p.0q.12l.0b.25.02n.2k.0q.12m.0a.29.02n.2g.0q.12m.0a.2e.02l.2d.0q.12m.0a.2j.03.24.02c.2a.0q.12m.0a.2q.02f.27.0r.12l.0a.2q.02i.24.0r.12l.0a.24.03.2j.02g.25.0t.12k.0h.2j.02a.2c.0t.12j.0a.24.02.2k.01w.23.04.2j.0t.12j.0a.2q.01w.2q.0v.12h.0a.2q.01w.2q.0w.12g.0a.2p.01x.2q.011.12b.0a.2k.02.23.01x.2q.011.12b.0a.2e.028.2i.019.12b.0a.28.02f.2l.015.12b.0a.24.02j.2m.014.12a.0a.25.02j.23.04.2f.014.12a.0a.28.02q.2c.014.12a.0a.2c.02n.2b.014.12a.0a.2g.02h.2b.03.23.010.12a.09.2l.02.23.027.2b.02.26.0z.12a.09.2q.025.2l.0z.129.0a.2q.020.2q.0z.129.0a.2q.020.2q.0z.129.0a.2q.020.2q.0z.129.09.2r.020.2q.0z.128.0a.2h.03.27.020.2r.0y.128.0a.2q.022.2f.07.25.0x.128.0a.28.03.2f.022.29.0b.27.0x.127.0a.24.08.2f.022.24.0f.29.0w.127.09.25.09.2d.023.23.0e.2b.0w.127.09.26.08.2c.02k.2c.0w.126.09.29.08.29.02k.2d.0w.126.09.2b.02x.2f.0w.125.09.2f.02t.2c.03.23.0u.125.09.2h.02p.2d.03.24.0u.124.09.2k.02m.2e.01.27.0t.124.09.2m.02i.2o.0t.123.0a.26.02.2g.02d.2s.0s.122.0a.26.05.2h.02a.2s.0s.122.0a.26.05.2h.02a.2s.0s.121.0b.26.04.2i.02a.2m.0y.120.0a.28.04.26.01.2b.02b.2h.012.11z.0a.24.01.24.04.26.04.27.02c.2d.06.2a.0r.11x.0a.26.08.26.05.26.02d.28.08.2e.0p.11w.0b.27.09.24.04.26.02e.25.0a.2g.0p.11v.0a.29.0f.27.02f.23.09.2j.0i.11z.0b.2c.0c.27.02r.2l.0e.121.0b.2e.0a.28.02r.2l.0d.121.0c.2f.09.27.02r.2b.03.29.0b.121.0c.2i.07.27.02q.2b.03.2a.0a.121.0c.27.01.2c.08.24.02r.29.04.2b.09.120.0e.27.03.2b.031.29.03.2d.09.11y.0g.26.05.2b.030.28.03.2b.0c.11x.0h.26.06.2c.02y.27.03.2b.0d.11v.0l.23.09.2b.02x.26.02.2c.0e.11t.010.2d.02u.26.01.2b.0g.11q.014.2c.02u.2h.0h.11n.018.2b.02u.2g.0i.11k.01d.28.02v.2e.0l.1o.08.1h.01k.27.02w.2c.0n.1l.02c.25.02x.2b.0p.1i.02e.24.02z.29.0s.1c.05m.26.06s.25.06u.24.0fp.33.07.33.08.33.02.3a.05w.37.03.38.03.3h.05w.38.01.3a.01.3i.04x.3o.0a.3k.01.3i.04x.3o.0a.3k.01.3i.04x.3o.0a.3e.02.3h.053.34.01.3j.0a.3d.03.3m.04y.34.04.36.03.34.0d.3d.03.3n.04x.37.01.37.02.34.0g.3a.04.34.03.3g.04w.37.01.37.02.34.0f.36.01.34.04.34.02.3h.04w.37.02.36.02.34.0f.36.01.34.04.34.01.36.01.35.01.35.04w.37.04.34.02.34.0e.36.02.34.04.34.01.36.02.34.02.34.04w.34.04.37.02.34.03.33.08.36.02.34.03.3b.02.36.01.34.04w.3f.02.34.02.34.07.36.03.35.02.3b.02.36.01.34.04w.3f.01.36.01.34.07.35.04.35.01.3b.03.3b.04w.3f.01.36.01.34.07.314.04w.38.01.34.03.36.02.33.07.39.01.3u.05u.39.01.39.01.3j.05v.39.02.37.02.3a.01.37.06tk';
  function dtDecode() {
    if (dtDecode.cache) return dtDecode.cache;
    const out = new Uint8Array(DT_MW * DT_MH);
    let i = 0;
    for (const part of DT_RLE.split('.')) {
      const v = part.charCodeAt(0) - 48, n = parseInt(part.slice(1), 36);
      out.fill(v, i, i + n); i += n;
    }
    return dtDecode.cache = out;
  }
  function dtClass(lx, ly) {
    if (lx < 0 || ly < 0 || lx >= 500 || ly >= 500) return 0;
    const m = dtDecode();
    return m[Math.min(DT_MH - 1, ly / 2 | 0) * DT_MW + Math.min(DT_MW - 1, lx / 2 | 0)];
  }
  function dtOnSeg(px, py, ax, ay, bx, by, r) {
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
    const dx = ax + t * vx - px, dy = ay + t * vy - py;
    return dx * dx + dy * dy <= r * r;
  }
  function dtCross(lx, ly, r) {
    return dtOnSeg(lx, ly, 216, 214, 216, 336, r) || dtOnSeg(lx, ly, 194, 258, 248, 258, r);
  }

  function layoutStarts(layout, n, W, cx, cy, px, rad) {
    const starts = [], push = (x, y, a) => starts.push({ x: Math.round(x), y: Math.round(y), a: a || 0 });
    if (layout === 'logo') {
      // Diagonals sit in the open south and the word-gap passes, not on TRAIL or EST.
      for (let i = 0; i < n; i++) { const a = 45 + i * 360 / n; push(cx + cosd(a) * rad, cy + sind(a) * rad, a); }
      return starts;
    }
    if (layout === 'pass') {
      const R = rad, o = Math.max(px(360), 520);
      const pts = {
        2: [[cx - R, cy], [cx + R, cy]],
        3: [[cx - R, cy], [cx + R, cy], [cx, cy + Math.max(o, px(420))]],
        4: [[cx - R, cy - o], [cx - R, cy + o], [cx + R, cy - o], [cx + R, cy + o]],
        5: [[cx - R, cy - o], [cx - R, cy + o], [cx + R, cy - o], [cx + R, cy + o], [cx, cy + Math.max(o, px(480))]],
        6: [[cx - R, cy - o], [cx - R * 0.55, cy], [cx - R, cy + o], [cx + R, cy - o], [cx + R * 0.55, cy], [cx + R, cy + o]]
      }[n] || [[cx - R, cy], [cx + R, cy]];
      for (const [x, y] of pts) push(x, y, Math.atan2(cy - y, cx - x) * 180 / Math.PI);
      return starts;
    }
    if (layout === 'vale') {
      const bank = px(480), span = rad * 1.02;
      for (let i = 0; i < n; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2;
        push(cx + side * bank, cy + t * span, side < 0 ? 0 : 180);
      }
      return starts;
    }
    if (layout === 'march') {
      const mid = 0.49 * W, spread = rad * 1.22;
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2;
        const zig = (i % 2 === 0 ? -1 : 1) * px(200);
        // stay on the bench: move along the NE–SW diagonal, with a slight zigzag across it
        push(mid + u * spread * 0.82 + zig * 0.7, mid - u * spread * 0.82 + zig * 0.7, 135);
      }
      return starts;
    }
    // mesa, gulch, shoals: fair ring around centre
    for (let i = 0; i < n; i++) { const a = 90 + i * 360 / n; push(cx + cosd(a) * rad, cy + sind(a) * rad, a); }
    return starts;
  }

  function resolve(id) {
    return MAPS.find(m => m.id === id) || HIDDEN.find(m => m.id === id) || MAPS[0];
  }
  function genMap(id, n, seed, opt) {
    const def = resolve(id);
    n = Math.max(2, Math.min(6, n | 0));
    let W, H;
    if (def.size) W = H = def.size;
    else if (opt && opt.world > 0) W = H = opt.world;
    else W = H = worldSize(n, opt && opt.size);
    W = Math.round(W / TS) * TS; H = W;
    const sc = def.size ? 1 : W / BASE;
    const px = v => Math.round(v * sc);
    const tw = W / TS, th = H / TS, N = tw * th, cx = W / 2, cy = H / 2;
    const height = new Float32Array(N), type = new Uint8Array(N);
    const s0 = (seed | 0) & 0xffff;
    const logoSide = 0.56 * W, logoSc = logoSide / 360, logoOx = cx - 250 * logoSc, logoOy = cy - 258 * logoSc;
    let rad = def.startR || px(1040);
    if (def.layout === 'logo') rad = Math.round(185 * logoSc + px(280));
    const starts = def.layout ? layoutStarts(def.layout, n, W, cx, cy, px, rad) : [];
    if (!def.layout) {
      for (let i = 0; i < n; i++) { const a = 90 + i * 360 / n; starts.push({ x: Math.round(cx + cosd(a) * rad), y: Math.round(cy + sind(a) * rad), a }); }
    }
    const seaTheme = { temperate: 0.30, tropical: 0.42, canyon: -1, lava: -1, arctic: 0.31, metal: -1, alpine: -1 };
    let sea = seaTheme[def.theme];
    if (def.layout === 'vale') sea = 0.30;
    if (def.layout === 'shoals') sea = 0.42;
    if (def.layout === 'march') sea = 0.30;
    if (def.layout === 'pass' || def.layout === 'mesa' || def.layout === 'gulch' || def.layout === 'logo') sea = -1;

    const idx = (tx, ty) => ty * tw + tx;
    const inB = (tx, ty) => tx >= 0 && ty >= 0 && tx < tw && ty < th;
    const setDisk = (x, y, r, t, onlyBlocked, hv) => {
      for (let ty = Math.max(0, Math.floor((y - r) / TS)); ty <= Math.min(th - 1, Math.floor((y + r) / TS)); ty++)
        for (let tx = Math.max(0, Math.floor((x - r) / TS)); tx <= Math.min(tw - 1, Math.floor((x + r) / TS)); tx++) {
          const i = ty * tw + tx; if (Math.hypot((tx + .5) * TS - x, (ty + .5) * TS - y) > r) continue;
          if (onlyBlocked === 'blocked' && type[i] === 1) continue;
          if (onlyBlocked === 'any' || onlyBlocked === 'blocked' || type[i] !== 1) {
            if (t != null) type[i] = t;
            if (hv != null) height[i] = hv;
            else if (t === 0) height[i] = Math.min(Math.max(height[i], (sea > 0 ? sea : 0) + 0.06), 0.7);
          }
        }
    };
    const corridor = (a, b, w, mode, hv) => { const d = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.ceil(d / 30); for (let k = 0; k <= steps; k++) setDisk(a.x + (b.x - a.x) * k / steps, a.y + (b.y - a.y) * k / steps, w, 0, mode, hv); };
    const ramp = (a, b, w, h0, h1) => {
      const d = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.max(1, Math.ceil(d / 20));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, hv = h0 + (h1 - h0) * t;
        setDisk(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, w, 0, 'any', hv);
      }
    };
    const windy = (a, b, w, hv, amp, degStep) => {
      const d = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.max(1, Math.ceil(d / 24));
      const px_ = (b.y - a.y) / (d || 1), py_ = (a.x - b.x) / (d || 1);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, off = sind(k * degStep) * amp;
        setDisk(a.x + (b.x - a.x) * t + px_ * off, a.y + (b.y - a.y) * t + py_ * off, w, 0, 'any', hv);
      }
    };

    if (!def.layout) {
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
    } else if (def.layout === 'pass') {
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        const i = idx(tx, ty), x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
        const nx = (x - cx) / W, ny = (y - cy) / W;
        const pinch = 0.055 + 0.08 * Math.abs(nx) * 2;
        const wall = smstep(pinch, pinch + 0.07, Math.abs(ny));
        let h = 0.33 + wall * 0.52 + (fbm(x / 480, y / 480, s0 + 3, 4) - 0.5) * 0.07;
        // a sharp crest / overlook just above the valley wall, so the ridge actually blocks sight
        const crest = smstep(pinch + 0.02, pinch + 0.05, Math.abs(ny)) * (1 - smstep(pinch + 0.05, pinch + 0.10, Math.abs(ny)));
        h += crest * 0.08;
        height[i] = h;
        type[i] = (wall > 0.88 || h > 0.82) ? 2 : 0;
        if (Math.abs(ny) < pinch * 0.9) { type[i] = 0; height[i] = Math.min(h, 0.40); }
      }
    } else if (def.layout === 'vale') {
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        const i = idx(tx, ty), x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
        const riverX = cx + sind(((y - cy) / px(420)) * 160) * px(250);
        const rd = Math.abs(x - riverX);
        const bank = smstep(px(80), px(360), rd);
        let h = 0.28 + bank * 0.50 + (fbm(x / 500, y / 500, s0 + 3, 4) - 0.5) * 0.10;
        height[i] = h;
        type[i] = rd < px(78) ? 1 : 0;
        if (type[i] === 1) height[i] = 0.22 + (1 - rd / px(78)) * 0.04;
        // keep valley hills climbable (high ground); only the sharpest peaks are cliff
        if (type[i] === 0 && h > 0.84) type[i] = 2;
      }
      // fords at regular intervals along the river
      const fordN = Math.max(3, 2 + n);
      for (let k = 0; k < fordN; k++) {
        const yy = (k + 1) / (fordN + 1) * H;
        const riverX = cx + sind(((yy - cy) / px(420)) * 160) * px(250);
        setDisk(riverX, yy, px(70), 0, 'any', 0.32);
      }
    } else if (def.layout === 'mesa') {
      const R = px(500), rim = px(90);
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        const i = idx(tx, ty), x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
        const d = Math.hypot(x - cx, y - cy);
        const roll = (fbm(x / 520, y / 520, s0 + 3, 4) - 0.5) * 0.08;
        let h, t = 0;
        if (d < R - rim) h = 0.82 + roll * 0.4;
        else if (d < R + rim) {
          const u = smstep(R - rim, R + rim, d);
          h = 0.82 + (0.36 - 0.82) * u + roll * 0.3;
          t = (u > 0.12 && u < 0.88) ? 2 : 0;
        } else h = 0.36 + roll * 1.1;
        height[i] = h;
        type[i] = t;
      }
      for (const st of starts) {
        const ang = Math.atan2(st.y - cy, st.x - cx);
        const inner = { x: cx + Math.cos(ang) * (R - rim - px(40)), y: cy + Math.sin(ang) * (R - rim - px(40)) };
        const outer = { x: cx + Math.cos(ang) * (R + rim + px(80)), y: cy + Math.sin(ang) * (R + rim + px(80)) };
        ramp(outer, inner, px(88), 0.38, 0.80);
      }
    } else if (def.layout === 'gulch') {
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        const i = idx(tx, ty), x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
        height[i] = 0.72 + (fbm(x / 480, y / 480, s0 + 3, 3) - 0.5) * 0.08;
        type[i] = 2;
      }
      const amp = px(90), midR = px(520);
      for (const st of starts) windy(st, { x: cx, y: cy }, px(128), 0.38, amp, 18);
      for (let k = 0; k < n; k++) windy(starts[k], starts[(k + 1) % n], px(100), 0.38, px(60), 22);
      // ring terrace (mid height) with ramps down
      for (let a = 0; a < 360; a += 4) setDisk(cx + cosd(a) * midR, cy + sind(a) * midR, px(70), 0, 'any', 0.56);
      for (let k = 0; k < n; k++) {
        const a = 90 + (k + 0.35) * 360 / n;
        const mid = { x: cx + cosd(a) * midR, y: cy + sind(a) * midR };
        ramp(mid, { x: cx + cosd(a) * px(200), y: cy + sind(a) * px(200) }, px(70), 0.56, 0.38);
      }
    } else if (def.layout === 'shoals') {
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        const i = idx(tx, ty), x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
        const spine = Math.max(0, 1 - Math.abs(x - cx) / px(180) - Math.max(0, Math.abs(y - cy) - px(380)) / px(220));
        let bump = spine * 0.95;
        for (const st of starts) bump = Math.max(bump, 1 - Math.hypot(x - st.x, y - st.y) / px(430));
        // a couple of mid islets
        for (let k = 0; k < n; k++) {
          const a = 90 + (k + 0.5) * 360 / n;
          bump = Math.max(bump, 0.85 - Math.hypot(x - (cx + cosd(a) * px(620)), y - (cy + sind(a) * px(620))) / px(200));
        }
        const hill = bump * bump;
        let h = 0.18 + 0.58 * Math.max(0, bump) + hill * 0.16 + (fbm(x / 520, y / 520, s0 + 3, 4) - 0.5) * 0.12;
        height[i] = h;
        type[i] = h < sea ? 1 : 0;
        if (type[i] === 0 && h > 0.80) type[i] = 2;
      }
    } else if (def.layout === 'march') {
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        const i = idx(tx, ty), x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
        const t = (x + y) / (2 * W);
        const roll = (fbm(x / 500, y / 500, s0 + 3, 4) - 0.5) * 0.07;
        let h, typ = 0;
        if (t < 0.35) h = 0.80 + roll;
        else if (t < 0.42) { const u = smstep(0.35, 0.42, t); h = 0.80 + (0.52 - 0.80) * u + roll; typ = (u > 0.12 && u < 0.88) ? 2 : 0; }
        else if (t < 0.58) h = 0.52 + roll * 0.8;
        else if (t < 0.65) { const u = smstep(0.58, 0.65, t); h = 0.52 + (0.30 - 0.52) * u + roll; typ = (u > 0.12 && u < 0.88) ? 2 : 0; }
        else h = 0.30 + roll * 1.1;
        // lowland lake in the far SE
        const lake = Math.hypot(x - W * 0.78, y - H * 0.78) / px(380);
        if (t > 0.66 && lake < 1) { typ = 1; h = 0.22 + (1 - lake) * 0.05; }
        height[i] = h;
        type[i] = typ;
      }
      // passes through both scarps, spaced along the bench
      const passN = Math.max(3, n);
      for (let k = 0; k < passN; k++) {
        const u = (k + 0.5) / passN - 0.5;
        const along = u * W * 0.7;
        // high scarp ~ t=0.385, low scarp ~ t=0.615; t=(x+y)/(2W)
        const mk = (tv) => {
          const mid = tv * 2 * W;
          const x = mid / 2 + along * 0.7, y = mid / 2 - along * 0.7;
          return { x, y };
        };
        ramp(mk(0.32), mk(0.46), px(86), 0.78, 0.52);
        ramp(mk(0.55), mk(0.69), px(86), 0.52, 0.32);
      }
    } else if (def.layout === 'logo') {
      const toL = (x, y) => [(x - logoOx) / logoSc, (y - logoOy) / logoSc];
      const toW = (lx, ly) => ({ x: logoOx + lx * logoSc, y: logoOy + ly * logoSc });
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        const i = idx(tx, ty), x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
        const [lx, ly] = toL(x, y);
        const c = dtClass(lx, ly);
        const roll = (fbm(x / 640, y / 640, s0 + 3, 3) - 0.5) * 0.05;
        let h = 0.36 + roll, typ = 0;
        if (c === 2) { h = 0.84 + roll * 0.3; typ = 2; }
        else if (c === 3) { h = 0.56 + roll; typ = 0; }
        else if (c === 1 || dtCross(lx, ly, 16)) {
          if (dtCross(lx, ly, 13)) { h = 0.32; typ = 0; }
          else if (c === 1) { h = 0.82 + roll * 0.2; typ = 0; }
        }
        height[i] = h; type[i] = typ;
      }
      // Curl of the D: the main ramp up from the north-west lowlands onto the mesa.
      ramp(toW(125, 205), toW(205, 210), px(92), 0.38, 0.82);
      // Extra ramps so every side can reach the plateau, and the cross can be entered.
      ramp(toW(240, 410), toW(250, 350), px(88), 0.38, 0.82);
      ramp(toW(390, 275), toW(330, 275), px(88), 0.38, 0.82);
      ramp(toW(175, 200), toW(200, 230), px(80), 0.38, 0.82);
      // Ramps down into the four arms of the cross
      ramp(toW(216, 195), toW(216, 230), px(70), 0.82, 0.32);
      ramp(toW(216, 355), toW(216, 318), px(70), 0.82, 0.32);
      ramp(toW(175, 258), toW(200, 258), px(70), 0.82, 0.32);
      ramp(toW(265, 258), toW(236, 258), px(70), 0.82, 0.32);
    } else if (def.layout === 'steel') {
      // Three undulating east–west steel ridges with valleys between, plus a few isolated plateaus.
      // All walkable land (no water); crests are high ground, not cliffs.
      const ridges = [0.27, 0.50, 0.73];
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        const i = idx(tx, ty), x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
        const nx = x / W, ny = y / H;
        const roll = (fbm(x / 640, y / 640, s0 + 3, 4) - 0.5);
        const wander = sind(nx * 220 + fbm(x / 900, y / 900, s0 + 8, 2) * 140) * 0.045;
        let ridgeH = 0;
        for (let r = 0; r < ridges.length; r++) {
          const d = Math.abs(ny - (ridges[r] + wander * (r === 1 ? -1 : 1)));
          const u = Math.max(0, 1 - d / 0.09);
          ridgeH = Math.max(ridgeH, u * u * (0.80 + roll * 0.05));
        }
        const hills = fbm(x / 360, y / 360, s0 + 12, 3);
        const hill = hills > 0.64 ? smstep(0.64, 0.92, hills) * 0.50 : 0;
        let h = 0.34 + roll * 0.07;
        h = Math.max(h, ridgeH, 0.34 + hill);
        if (h > 0.92) h = 0.92;
        height[i] = h;
        type[i] = 0;
      }
      // Staggered ramp-passes through each ridge so vehicles can cross the valleys.
      const passN = Math.max(3, n);
      for (let r = 0; r < ridges.length; r++) {
        for (let k = 0; k < passN; k++) {
          const u = (k + 0.35 * r + 0.5) / passN;
          const x = W * (0.10 + (u % 1) * 0.80);
          const y = H * ridges[r];
          ramp({ x, y: y - px(200) }, { x, y: y + px(200) }, px(100), 0.42, 0.42);
          // a gentler climb from the pass up onto the nearby crest
          ramp({ x, y }, { x: x + px(140), y: y - px(80) }, px(80), 0.42, 0.78);
        }
      }
    }

    if (!def.layout && def.theme !== 'tropical' && def.theme !== 'canyon') for (let k = 0; k < n; k++) corridor(starts[k], starts[(k + 1) % n], px(70), def.theme === 'temperate' ? 'any' : 'blocked');
    if (!def.layout && def.theme === 'lava') for (const st of starts) corridor(st, { x: cx, y: cy }, px(60), 'blocked');
    if (!def.layout && def.theme === 'arctic') for (const st of starts) corridor(st, { x: cx + (st.x - cx) * 0.45, y: cy + (st.y - cy) * 0.45 }, px(60), 'blocked');
    // start pads: flatten to a gentle local height so every spawn is fair and driveable
    for (const st of starts) {
      const si = Math.max(0, Math.min(N - 1, Math.floor(st.y / TS) * tw + Math.floor(st.x / TS)));
      let padH = height[si] || 0.4;
      if (def.layout === 'pass' || def.layout === 'vale' || def.layout === 'gulch') padH = 0.38;
      if (def.layout === 'mesa') padH = 0.38;
      if (def.layout === 'march') padH = 0.52;
      if (def.layout === 'shoals') padH = Math.max(0.50, padH);
      if (def.layout === 'logo') padH = 0.38;
      if (def.layout === 'steel') padH = 0.46;
      setDisk(st.x, st.y, def.layout === 'logo' ? px(220) : px(300), 0, 'any', padH);
    }
    // vale: gentle ramps from each start down toward the nearest ford line (already land)
    if (def.layout === 'pass') {
      for (const st of starts) {
        corridor(st, { x: st.x, y: cy }, px(90), 'any', 0.36);
        // open a pocket around off-axis starts so 3p/5p/6p bases sit in the valley, not the wall
        setDisk(st.x, st.y, px(260), 0, 'any', 0.38);
      }
      // a wider mid-pass floor so the pinch stays walkable
      corridor({ x: cx - px(400), y: cy }, { x: cx + px(400), y: cy }, px(100), 'any', 0.36);
    }
    if (def.layout === 'vale') {
      for (const st of starts) corridor(st, { x: cx + (st.x > cx ? px(120) : -px(120)), y: st.y }, px(70), 'any', 0.36);
    }
    if (def.layout === 'shoals') {
      for (const st of starts) {
        // peak the island centre behind each start (inland, toward a slight offset)
        const peak = { x: st.x + (st.x - cx) * 0.08, y: st.y + (st.y - cy) * 0.08 };
        setDisk(peak.x, peak.y, px(140), 0, 'any', 0.72);
        ramp(st, peak, px(80), 0.50, 0.72);
      }
      // spine ridge
      for (let y = cy - px(500); y <= cy + px(500); y += 30) setDisk(cx, y, px(70), 0, 'any', 0.70);
    }

    const spots = [], vents = [];
    const free = (x, y, list, d) => list.every(p => Math.hypot(p.x - x, p.y - y) >= d);
    const snap = v => Math.round(v / TS) * TS;
    const pad = px(120);
    const addRes = (list, x, y) => { x = snap(x); y = snap(y); if (x < pad || y < pad || x > W - pad || y > H - pad) return false; if (!free(x, y, spots.concat(vents), pad)) return false; const ti = Math.floor(y / TS) * tw + Math.floor(x / TS); if (ti < 0 || ti >= N) return false; const hv = height[ti] || 0.4; setDisk(x, y, px(70), 0, 'any', Math.max(hv, (sea > 0 ? sea : 0) + 0.06)); list.push({ x, y }); return true; };
    const addResNear = (list, x, y) => {
      if (addRes(list, x, y)) return true;
      for (let r = TS; r <= px(300); r += TS) {
        for (let a = 0; a < 360; a += 30) {
          if (addRes(list, x + cosd(a) * r, y + sind(a) * r)) return true;
        }
      }
      return false;
    };
    for (const st of starts) {
      const toC = Math.atan2(cy - st.y, cx - st.x) * 180 / Math.PI;
      const near = def.theme === 'metal' ? [[35, px(200)], [-35, px(200)]] : def.id === 'training' ? [[30, 180], [-40, 180], [0, 250]] : [[40, px(190)], [-40, px(190)], [0, px(260)], [180, px(200)]];
      for (const [da, d] of near) addResNear(spots, st.x + cosd(toC + da) * d, st.y + sind(toC + da) * d);
      const vd = def.id === 'training' ? 260 : px(300);
      addResNear(vents, st.x + cosd(toC + 100) * vd, st.y + sind(toC + 100) * vd);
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
    // Classic rolling maps weren't authored as cliff courses. Soften land-to-land
    // slopes vehicles cannot climb so units don't stutter or jitter on ordinary hills.
    if (!def.layout) {
      const maxDh = 0.12;
      for (let iter = 0; iter < 10; iter++) {
        for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
          const i = idx(tx, ty);
          if (type[i] !== 0) continue;
          for (const [dx, dy] of [[1, 0], [0, 1]]) {
            const nx = tx + dx, ny = ty + dy;
            if (!inB(nx, ny)) continue;
            const j = idx(nx, ny);
            if (type[j] !== 0) continue;
            const dh = height[i] - height[j];
            if (Math.abs(dh) <= maxDh) continue;
            const adj = (Math.abs(dh) - maxDh) * 0.5;
            if (dh > 0) { height[i] -= adj; height[j] += adj; }
            else { height[i] += adj; height[j] -= adj; }
          }
        }
      }
    }

    const feats = [];
    const featMax = def.id === 'training' ? 120 : Math.min(360, Math.round((def.theme === 'metal' ? 140 : 160) * Math.max(1, sc)));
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
    const tidal = sea > 0 ? def.tidal : 0;
    return { id: def.id, name: def.name, theme: def.theme, layout: def.layout || '', wind: def.wind, tidal, W, H, ts: TS, tw, th, height, type, starts, spots, vents, feats, metalGround: def.theme === 'metal' ? 1 : 0, groundMetal: def.theme === 'metal' ? 1 : 0 };
  }
  const api = { MAPS, HIDDEN, resolve, genMap, worldSize, normSize, BASE, TS, hash2, fbm, vnoise };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Maps = api;
})(typeof self !== 'undefined' ? self : this);

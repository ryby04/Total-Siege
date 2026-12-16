'use strict';
/* Total Siege - renderer: procedural terrain, gritty vector sprites (cached), effects, fog. All art is original/procedural. */
const Render = (() => {
  const SPR = 2, D = Sim.DEFS, UV = 1.35;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  function shade(hex, a) { const [r, g, b] = hexRgb(hex), f = a < 0 ? 0 : 255, t = Math.abs(a); return `rgb(${Math.round((f - r) * t + r)},${Math.round((f - g) * t + g)},${Math.round((f - b) * t + b)})`; }
  function mute(hex) {
    const [r, g, b] = hexRgb(hex), m = (r + g + b) / 3, k = 1.12;
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(m + (v - m) * k)))).map(v => v.toString(16).padStart(2, '0')).join('');
  }
  function addDarkOutline(c, pad) {
    const w = c.width, h = c.height, src = mk(w, h), sil = mk(w, h);
    src.getContext('2d').drawImage(c, 0, 0);
    const sg = sil.getContext('2d');
    sg.drawImage(src, 0, 0);
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = '#0a0a0a';
    sg.fillRect(0, 0, w, h);
    const g = c.getContext('2d');
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-over';
    const p2 = pad * pad + 1;
    for (let dy = -pad; dy <= pad; dy++) for (let dx = -pad; dx <= pad; dx++) {
      if (!dx && !dy) continue;
      if (dx * dx + dy * dy > p2) continue;
      g.drawImage(sil, dx, dy);
    }
    g.restore();
  }
  // ---------- drawing primitives (world units; facing +x; sun from top-left) ----------
  let seed = 1; const rr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function path(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
  function fillMetal(g, pts, c, x0, y0, x1, y1) {
    path(g, pts); const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, shade(c, .2)); gr.addColorStop(.55, c); gr.addColorStop(1, shade(c, -.35)); g.fillStyle = gr; g.fill();
    g.save(); path(g, pts); g.clip();
    for (let i = 0; i < 7; i++) { const x = x0 + rr() * (x1 - x0), y = y0 + rr() * (y1 - y0), r = 1 + rr() * Math.abs(x1 - x0) * 0.25; const gg = g.createRadialGradient(x, y, 0, x, y, r); gg.addColorStop(0, 'rgba(30,26,20,.22)'); gg.addColorStop(1, 'rgba(30,26,20,0)'); g.fillStyle = gg; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = .3; for (let i = 0; i < 4; i++) { const x = x0 + rr() * (x1 - x0), y = y0 + rr() * (y1 - y0); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rr() - .5) * 4, y + (rr() - .5) * 2); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = .5; path(g, pts); g.stroke();
  }
  const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const bevel = (x, y, w, h, b) => [[x + b, y], [x + w - b, y], [x + w, y + b], [x + w, y + h - b], [x + w - b, y + h], [x + b, y + h], [x, y + h - b], [x, y + b]];
  const ngon = (n, r, rot, sx) => { const p = []; for (let i = 0; i < n; i++) { const a = rot + i * 2 * Math.PI / n; p.push([Math.cos(a) * r * (sx || 1), Math.sin(a) * r]); } return p; };
  function plate(g, x, y, w, h, c, b) { fillMetal(g, bevel(x, y, w, h, b == null ? Math.min(w, h) * .2 : b), c, x, y, x + w, y + h); }
  function lines(g, x0, y0, x1, y1, n, vert, a) { g.strokeStyle = `rgba(0,0,0,${a || .3})`; g.lineWidth = .4; g.beginPath(); for (let i = 1; i < n; i++) { const t = i / n; if (vert) { const x = x0 + (x1 - x0) * t; g.moveTo(x, y0); g.lineTo(x, y1); } else { const y = y0 + (y1 - y0) * t; g.moveTo(x0, y); g.lineTo(x1, y); } } g.stroke(); }
  function stripe(g, x, y, w, h, team) { g.fillStyle = mute(team); g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + h * .7, w, h * .3); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y, w, h * .25); }
  function tracks(g, x, y, len, wid) { g.fillStyle = '#1d1e1b'; g.fillRect(x, y, len, wid); g.strokeStyle = '#3a3a34'; g.lineWidth = .5; g.beginPath(); for (let i = x + 1.2; i < x + len; i += 2.2) { g.moveTo(i, y); g.lineTo(i, y + wid); } g.stroke(); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x, y, len, wid * .25); }
  function wheel(g, x, y, rw, rh) { g.fillStyle = '#1a1b19'; g.beginPath(); g.ellipse(x, y, rw, rh, 0, 0, 7); g.fill(); g.strokeStyle = '#3d3d38'; g.lineWidth = .4; g.beginPath(); g.moveTo(x - rw * .7, y); g.lineTo(x + rw * .7, y); g.stroke(); }
  function barrel(g, x, y, len, wd, brake) { const gr = g.createLinearGradient(0, y - wd / 2, 0, y + wd / 2); gr.addColorStop(0, '#5a5c56'); gr.addColorStop(.35, '#9a9c94'); gr.addColorStop(1, '#2c2d2a'); g.fillStyle = gr; g.fillRect(x, y - wd / 2, len, wd); if (brake) { g.fillStyle = '#34352f'; g.fillRect(x + len - wd * 1.4, y - wd * .8, wd * 1.4, wd * 1.6); } }
  function circ(g, x, y, r, c) { const gr = g.createRadialGradient(x - r * .4, y - r * .4, r * .1, x, y, r); gr.addColorStop(0, shade(c, .25)); gr.addColorStop(1, shade(c, -.4)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = .4; g.stroke(); }
  function glow(g, x, y, r, c) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const MET = '#80837a', OLV = '#767a62', DRK = '#4a4d45', CON = '#8a887c', HULL = '#6a6f70';

  // ---------- per-type art: body(g,r,team), turret(g,r,team) ----------
  const ART = {
    commander: { legs: 1, body(g, r, t) { plate(g, -r, -.45 * r, .45 * r, .9 * r, DRK); circ(g, -.85 * r, -.22 * r, .12 * r, '#222'); circ(g, -.85 * r, .22 * r, .12 * r, '#222'); fillMetal(g, [[-.6 * r, -.7 * r], [.45 * r, -.55 * r], [.7 * r, 0], [.45 * r, .55 * r], [-.6 * r, .7 * r], [-.8 * r, 0]], MET, -r, -r, r, r); plate(g, -.45 * r, -1.05 * r, .9 * r, .42 * r, OLV); plate(g, -.45 * r, .63 * r, .9 * r, .42 * r, OLV); stripe(g, -.35 * r, -.98 * r, .7 * r, .12 * r, t); stripe(g, -.35 * r, .86 * r, .7 * r, .12 * r, t); lines(g, -.5 * r, -.5 * r, .4 * r, .5 * r, 3, true); },
      turret(g, r, t) { barrel(g, .1 * r, .62 * r, 1.05 * r, .22 * r, true); plate(g, .2 * r, -.78 * r, .45 * r, .3 * r, DRK); glow(g, .7 * r, -.63 * r, .16 * r, 'rgba(120,255,160,.9)'); fillMetal(g, ngon(6, .32 * r, 0), '#7a7c74', -.3 * r, -.3 * r, .3 * r, .3 * r); g.fillStyle = 'rgba(120,220,255,.85)'; g.fillRect(.12 * r, -.16 * r, .1 * r, .32 * r); } },
    dart: { body(g, r, t) { wheel(g, .6 * r, -.62 * r, .3 * r, .17 * r); wheel(g, .6 * r, .62 * r, .3 * r, .17 * r); wheel(g, -.6 * r, -.62 * r, .3 * r, .17 * r); wheel(g, -.6 * r, .62 * r, .3 * r, .17 * r); fillMetal(g, [[1.05 * r, 0], [.6 * r, -.42 * r], [-.9 * r, -.42 * r], [-.9 * r, .42 * r], [.6 * r, .42 * r]], OLV, -r, -r, r, r); g.strokeStyle = '#222'; g.lineWidth = .5; g.strokeRect(-.5 * r, -.3 * r, .7 * r, .6 * r); stripe(g, .45 * r, -.3 * r, .15 * r, .6 * r, t); },
      turret(g, r) { circ(g, 0, 0, .25 * r, MET); barrel(g, .1 * r, 0, .8 * r, .1 * r); glow(g, .9 * r, 0, .12 * r, 'rgba(255,80,60,.9)'); } },
    bulwark: { treads: 1, body(g, r, t) { tracks(g, -r, -.85 * r, 2 * r, .38 * r); tracks(g, -r, .47 * r, 2 * r, .38 * r); fillMetal(g, [[.95 * r, -.3 * r], [.7 * r, -.52 * r], [-.9 * r, -.52 * r], [-.9 * r, .52 * r], [.7 * r, .52 * r], [.95 * r, .3 * r]], OLV, -r, -r, r, r); lines(g, -.85 * r, -.35 * r, -.45 * r, .35 * r, 4, true, .45); stripe(g, -.4 * r, -.5 * r, .14 * r, r, t); },
      turret(g, r) { barrel(g, .2 * r, 0, 1.15 * r, .16 * r, true); fillMetal(g, ngon(8, .45 * r, Math.PI / 8, 1.15), MET, -.5 * r, -.45 * r, .5 * r, .45 * r); circ(g, -.12 * r, -.15 * r, .1 * r, DRK); } },
    titan: { treads: 1, body(g, r, t) { for (const y of [-.95, -.62, .34, .67]) tracks(g, -r, y * r, 2 * r, .28 * r); fillMetal(g, [[1.05 * r, -.2 * r], [.75 * r, -.45 * r], [-.95 * r, -.45 * r], [-1.02 * r, 0], [-.95 * r, .45 * r], [.75 * r, .45 * r], [1.05 * r, .2 * r]], '#5b5e55', -r, -r, r, r); plate(g, -.9 * r, -.62 * r, 1.6 * r, .12 * r, DRK, .02 * r); plate(g, -.9 * r, .5 * r, 1.6 * r, .12 * r, DRK, .02 * r); lines(g, -.9 * r, -.3 * r, -.5 * r, .3 * r, 5, true, .45); },
      turret(g, r, t) { barrel(g, .25 * r, -.14 * r, 1.25 * r, .12 * r, true); barrel(g, .25 * r, .14 * r, 1.25 * r, .12 * r, true); fillMetal(g, ngon(6, .5 * r, 0, 1.2), MET, -.6 * r, -.5 * r, .6 * r, .5 * r); stripe(g, -.55 * r, -.08 * r, .25 * r, .16 * r, t); circ(g, -.15 * r, .2 * r, .1 * r, DRK); } },
    howler: { body(g, r, t) { for (const x of [-.7, 0, .7]) { wheel(g, x * r, -.6 * r, .22 * r, .14 * r); wheel(g, x * r, .6 * r, .22 * r, .14 * r); } plate(g, -r, -.45 * r, 2 * r, .9 * r, OLV); plate(g, .45 * r, -.42 * r, .5 * r, .84 * r, DRK); g.fillStyle = 'rgba(150,190,200,.6)'; g.fillRect(.82 * r, -.3 * r, .07 * r, .6 * r); stripe(g, .3 * r, -.42 * r, .1 * r, .84 * r, t); },
      tx: -.25, turret(g, r) { barrel(g, .1 * r, 0, 1.55 * r, .2 * r, true); plate(g, -.35 * r, -.3 * r, .6 * r, .6 * r, MET); } },
    flak: { body(g, r, t) { for (const x of [-.55, .55]) { wheel(g, x * r, -.65 * r, .3 * r, .2 * r); wheel(g, x * r, .65 * r, .3 * r, .2 * r); } plate(g, -.85 * r, -.48 * r, 1.75 * r, .96 * r, OLV); stripe(g, .55 * r, -.45 * r, .12 * r, .9 * r, t); },
      turret(g, r) { plate(g, -.45 * r, -.45 * r, .8 * r, .9 * r, MET); g.fillStyle = '#151614'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(.22 * r, (-.28 + i * .28) * r, .09 * r, 0, 7); g.fill(); } plate(g, -.7 * r, -.2 * r, .2 * r, .4 * r, '#8a8c84'); } },
    mason: { treads: 1, body(g, r, t) { tracks(g, -.85 * r, -.85 * r, 1.7 * r, .4 * r); tracks(g, -.85 * r, .45 * r, 1.7 * r, .4 * r); plate(g, -.85 * r, -.5 * r, 1.7 * r, r, '#6e6a52'); g.save(); g.translate(-.6 * r, .3 * r); g.rotate(-.55); plate(g, 0, -.08 * r, 1.4 * r, .16 * r, '#8a7d4c', .02 * r); g.restore(); stripe(g, -.8 * r, -.48 * r, .12 * r, .96 * r, t); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#2a2a22' : '#9c8a3c'; g.fillRect((.5 + i * .08) * r, -.48 * r, .08 * r, .96 * r); } },
      turret(g, r) { circ(g, 0, 0, .28 * r, MET); barrel(g, .1 * r, 0, .5 * r, .14 * r); glow(g, .65 * r, 0, .2 * r, 'rgba(110,255,150,.95)'); } },
    grunt: { legs: 1, bot: 1, body(g, r, t) { fillMetal(g, [[.5 * r, -.35 * r], [.2 * r, -.6 * r], [-.5 * r, -.45 * r], [-.5 * r, .45 * r], [.2 * r, .6 * r], [.5 * r, .35 * r]], OLV, -r, -r, r, r); barrel(g, .2 * r, -.62 * r, .75 * r, .14 * r); barrel(g, .2 * r, .62 * r, .75 * r, .14 * r); circ(g, .05 * r, 0, .24 * r, MET); stripe(g, -.45 * r, -.3 * r, .12 * r, .6 * r, t); } },
    lancer: { legs: 1, bot: 1, body(g, r, t) { fillMetal(g, ngon(6, .55 * r, 0, 1.1), OLV, -r, -r, r, r); plate(g, -.45 * r, .3 * r, .85 * r, .55 * r, DRK); g.fillStyle = '#121311'; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.beginPath(); g.arc((.25) * r - i * .25 * r, (.45 + j * .22) * r, .07 * r, 0, 7); g.fill(); } barrel(g, .1 * r, -.55 * r, .6 * r, .14 * r); stripe(g, -.5 * r, -.25 * r, .12 * r, .5 * r, t); circ(g, .1 * r, -.1 * r, .2 * r, MET); } },
    rivet: { legs: 1, bot: 1, body(g, r, t) { circ(g, -.45 * r, 0, .38 * r, '#77705a'); fillMetal(g, ngon(5, .5 * r, 0), OLV, -r, -r, r, r); barrel(g, .1 * r, .45 * r, .6 * r, .12 * r); glow(g, .75 * r, .45 * r, .18 * r, 'rgba(110,255,150,.95)'); stripe(g, -.3 * r, -.45 * r, .45 * r, .1 * r, t); } },
    wader: { hover: 1, body(g, r, t) { g.fillStyle = '#20211f'; path(g, bevel(-r, -.75 * r, 2 * r, 1.5 * r, .5 * r)); g.fill(); fillMetal(g, [[.8 * r, -.2 * r], [.8 * r, .2 * r], [.4 * r, .55 * r], [-.8 * r, .55 * r], [-.8 * r, -.55 * r], [.4 * r, -.55 * r]], '#6e6a52', -r, -r, r, r); for (const y of [-.3, .3]) circ(g, -.62 * r, y * r, .18 * r, '#2a2b28'); g.save(); g.translate(-.3 * r, .25 * r); g.rotate(-.6); plate(g, 0, -.08 * r, 1.2 * r, .16 * r, '#8a7d4c', .02 * r); g.restore(); circ(g, .45 * r, -.2 * r, .14 * r, '#9fe39a'); stripe(g, .1 * r, -.52 * r, .1 * r, 1.04 * r, t); for (let i = 0; i < 3; i++) { g.fillStyle = i % 2 ? '#2a2a22' : '#9c8a3c'; g.fillRect((-.15 + i * .08) * r, -.52 * r, .08 * r, .3 * r); } } },
    skimmer: { hover: 1, body(g, r, t) { g.fillStyle = '#20211f'; path(g, bevel(-r, -.7 * r, 2 * r, 1.4 * r, .45 * r)); g.fill(); fillMetal(g, [[.95 * r, 0], [.5 * r, -.5 * r], [-.75 * r, -.5 * r], [-.75 * r, .5 * r], [.5 * r, .5 * r]], HULL, -r, -r, r, r); for (const y of [-.28, .28]) { circ(g, -.6 * r, y * r, .2 * r, '#2a2b28'); g.strokeStyle = '#555'; g.lineWidth = .4; g.beginPath(); g.moveTo(-.6 * r, (y - .18) * r); g.lineTo(-.6 * r, (y + .18) * r); g.stroke(); } stripe(g, .3 * r, -.48 * r, .12 * r, .96 * r, t); },
      turret(g, r) { barrel(g, .1 * r, 0, .85 * r, .12 * r, true); fillMetal(g, ngon(8, .3 * r, Math.PI / 8), MET, -.3 * r, -.3 * r, .3 * r, .3 * r); } },
    riptide: { hover: 1, body(g, r, t) { g.fillStyle = '#20211f'; path(g, bevel(-r, -.8 * r, 2 * r, 1.6 * r, .4 * r)); g.fill(); plate(g, -.85 * r, -.72 * r, 1.8 * r, .4 * r, HULL); plate(g, -.85 * r, .32 * r, 1.8 * r, .4 * r, HULL); stripe(g, .6 * r, -.7 * r, .12 * r, 1.4 * r, t); },
      turret(g, r) { plate(g, -.45 * r, -.3 * r, .9 * r, .6 * r, MET); g.fillStyle = '#151614'; for (let i = 0; i < 4; i++) g.fillRect(.3 * r, (-.24 + i * .14) * r, .2 * r, .08 * r); } },
    hawk: { air: 1, body(g, r, t) { fillMetal(g, [[1.15 * r, 0], [.2 * r, -.18 * r], [-.55 * r, -.95 * r], [-.8 * r, -.95 * r], [-.6 * r, -.2 * r], [-.95 * r, -.3 * r], [-.95 * r, .3 * r], [-.6 * r, .2 * r], [-.8 * r, .95 * r], [-.55 * r, .95 * r], [.2 * r, .18 * r]], '#73787a', -r, -r, r, r); g.fillStyle = 'rgba(40,60,70,.9)'; g.beginPath(); g.ellipse(.45 * r, 0, .25 * r, .09 * r, 0, 0, 7); g.fill(); stripe(g, -.7 * r, -.92 * r, .18 * r, .14 * r, t); stripe(g, -.7 * r, .78 * r, .18 * r, .14 * r, t); } },
    thunder: { air: 1, body(g, r, t) { fillMetal(g, rect(-.15 * r, -1.35 * r, .42 * r, 2.7 * r), '#666a62', -r, -r, r, r); for (const y of [-.95, -.5, .5, .95]) plate(g, .05 * r, y * r - .1 * r, .45 * r, .2 * r, DRK, .03 * r); fillMetal(g, [[1.1 * r, 0], [.8 * r, -.18 * r], [-1.05 * r, -.15 * r], [-1.05 * r, .15 * r], [.8 * r, .18 * r]], '#71756c', -r, -r, r, r); fillMetal(g, rect(-1.05 * r, -.5 * r, .25 * r, r), '#61655c', -r, -r, r, r); stripe(g, -1.02 * r, -.45 * r, .2 * r, .14 * r, t); } },
    pelican: { air: 1, rotors: [[0, -.7, .48], [0, .7, .48]], body(g, r, t) { plate(g, -.95 * r, -.25 * r, 1.9 * r, .5 * r, '#6a6e66'); for (const y of [-.7, .7]) { g.fillStyle = '#262724'; g.beginPath(); g.arc(0, y * r, .5 * r, 0, 7); g.fill(); g.strokeStyle = '#555850'; g.lineWidth = 1; g.stroke(); } plate(g, -.25 * r, -.75 * r, .5 * r, 1.5 * r, '#5c6058'); g.fillStyle = 'rgba(40,60,70,.9)'; g.fillRect(.7 * r, -.15 * r, .2 * r, .3 * r); stripe(g, -.9 * r, -.2 * r, .14 * r, .4 * r, t); } },
    kestrel: { air: 1, rotors: [[.05, 0, 1.15]], body(g, r, t) { plate(g, -1.4 * r, -.08 * r, 1 * r, .16 * r, '#5d6159'); plate(g, -1.5 * r, -.3 * r, .14 * r, .6 * r, DRK); fillMetal(g, [[.85 * r, 0], [.6 * r, -.35 * r], [-.45 * r, -.38 * r], [-.55 * r, 0], [-.45 * r, .38 * r], [.6 * r, .35 * r]], '#77725e', -r, -r, r, r); g.fillStyle = 'rgba(40,60,70,.9)'; g.beginPath(); g.ellipse(.55 * r, 0, .2 * r, .25 * r, 0, 0, 7); g.fill(); glow(g, .9 * r, 0, .18 * r, 'rgba(110,255,150,.9)'); stripe(g, -1.2 * r, -.08 * r, .2 * r, .16 * r, t); } },
    peregrine: { air: 1, body(g, r, t) { fillMetal(g, rect(-.1 * r, -1.45 * r, .3 * r, 2.9 * r), '#7a7e78', -r, -r, r, r); fillMetal(g, [[1 * r, 0], [.7 * r, -.1 * r], [-.9 * r, -.08 * r], [-.9 * r, .08 * r], [.7 * r, .1 * r]], '#80847c', -r, -r, r, r); plate(g, -.95 * r, -.4 * r, .15 * r, .8 * r, '#6a6e66'); circ(g, -.25 * r, 0, .32 * r, '#2b2d2a'); stripe(g, -.4 * r, -.05 * r, .3 * r, .1 * r, t); } },
    corsair: { ship: 1, body(g, r, t) { fillMetal(g, [[1.25 * r, 0], [.45 * r, -.42 * r], [-1.05 * r, -.38 * r], [-1.12 * r, 0], [-1.05 * r, .38 * r], [.45 * r, .42 * r]], '#5a5f62', -r, -r, r, r); fillMetal(g, [[1.05 * r, 0], [.45 * r, -.3 * r], [-.95 * r, -.28 * r], [-.95 * r, .28 * r], [.45 * r, .3 * r]], '#6c7173', -r, -r, r, r); plate(g, -.45 * r, -.22 * r, .6 * r, .44 * r, '#7e8282'); plate(g, -.25 * r, -.12 * r, .3 * r, .24 * r, '#8e9292'); g.strokeStyle = '#222'; g.lineWidth = .6; g.beginPath(); g.moveTo(-.1 * r, -.3 * r); g.lineTo(-.1 * r, .3 * r); g.stroke(); for (let i = 0; i < 3; i++) circ(g, (-.85 + i * .12) * r, .15 * r, .05 * r, '#333'); stripe(g, -.75 * r, -.26 * r, .18 * r, .52 * r, t); },
      tx: .6, turret(g, r) { barrel(g, .05 * r, -.05 * r, .65 * r, .07 * r); barrel(g, .05 * r, .05 * r, .65 * r, .07 * r); fillMetal(g, ngon(6, .2 * r, 0, 1.2), '#7a7e7e', -.2 * r, -.2 * r, .2 * r, .2 * r); } },
    eel: { ship: 1, sub: 1, body(g, r, t) { fillMetal(g, [[1.1 * r, 0], [.9 * r, -.22 * r], [-.7 * r, -.25 * r], [-1.1 * r, -.1 * r], [-1.1 * r, .1 * r], [-.7 * r, .25 * r], [.9 * r, .22 * r]], '#33393b', -r, -r, r, r); plate(g, -1.15 * r, -.45 * r, .2 * r, .9 * r, '#2b3032'); fillMetal(g, bevel(.05 * r, -.1 * r, .45 * r, .2 * r, .06 * r), '#444b4d', 0, -r, r, r); stripe(g, -.5 * r, -.06 * r, .2 * r, .12 * r, t); } },
    tender: { ship: 1, body(g, r, t) { fillMetal(g, [[1 * r, -.3 * r], [.8 * r, -.5 * r], [-1 * r, -.5 * r], [-1 * r, .5 * r], [.8 * r, .5 * r], [1 * r, .3 * r]], '#5d6260', -r, -r, r, r); for (let i = 0; i < 3; i++) plate(g, (-.8 + i * .32) * r, -.35 * r, .26 * r, .3 * r, i % 2 ? '#6b5f45' : '#55604f'); plate(g, -.4 * r, .1 * r, .9 * r, .3 * r, '#7c7356'); g.save(); g.translate(.2 * r, .25 * r); g.rotate(-.9); plate(g, 0, -.05 * r, .9 * r, .1 * r, '#8a7d4c', .02 * r); g.restore(); stripe(g, -.95 * r, -.45 * r, .1 * r, .9 * r, t); },
      tx: .6, turret(g, r) { circ(g, 0, 0, .14 * r, MET); glow(g, .3 * r, 0, .14 * r, 'rgba(110,255,150,.95)'); } },
    // ---- buildings (s = half footprint) ----
    extractor: { b: 1, body(g, s, t) { fillMetal(g, ngon(8, s * .95, Math.PI / 8), CON, -s, -s, s, s); g.fillStyle = '#1c1b18'; g.beginPath(); g.arc(0, 0, s * .55, 0, 7); g.fill(); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#26251f' : '#8f7d3a'; const a = i * Math.PI / 8; g.beginPath(); g.arc(0, 0, s * .7, a, a + Math.PI / 8); g.arc(0, 0, s * .6, a + Math.PI / 8, a, true); g.fill(); } stripe(g, -s * .5, s * .74, s, s * .12, t); },
      dyn(c, e, s, T) { c.save(); c.rotate(e.done ? T * .06 : 0); for (let i = 0; i < 3; i++) { c.rotate(2.094); c.fillStyle = '#8b8d85'; c.fillRect(0, -s * .07, s * .55, s * .14); } c.fillStyle = '#4a4b45'; c.beginPath(); c.arc(0, 0, s * .17, 0, 7); c.fill(); c.restore(); } },
    solar: { b: 1, body(g, s, t) { for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * Math.PI / 2); const gr = g.createLinearGradient(0, -s, s, 0); gr.addColorStop(0, '#2c3d52'); gr.addColorStop(1, '#141c27'); g.fillStyle = gr; g.fillRect(s * .18, -s * .36, s * .78, s * .72); g.strokeStyle = 'rgba(160,190,220,.25)'; g.lineWidth = .5; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(s * (.18 + i * .156), -s * .36); g.lineTo(s * (.18 + i * .156), s * .36); g.stroke(); } g.beginPath(); g.moveTo(s * .18, 0); g.lineTo(s * .96, 0); g.stroke(); g.restore(); } fillMetal(g, ngon(8, s * .3, Math.PI / 8), MET, -s * .3, -s * .3, s * .3, s * .3); stripe(g, -s * .15, -s * .05, s * .3, s * .1, t); } },
    wind: { b: 1, body(g, s, t) { fillMetal(g, ngon(6, s * .45, 0), CON, -s * .5, -s * .5, s * .5, s * .5); circ(g, 0, 0, s * .22, MET); stripe(g, -s * .3, s * .3, s * .6, s * .1, t); },
      dyn(c, e, s, T, S) { c.save(); c.rotate(T * (S ? S.wind : 10) * .006); for (let i = 0; i < 3; i++) { c.rotate(2.094); const gr = c.createLinearGradient(0, -3, 0, 3); gr.addColorStop(0, '#d8d8d0'); gr.addColorStop(1, '#8c8c84'); c.fillStyle = gr; c.beginPath(); c.moveTo(0, -s * .07); c.lineTo(s * 1.2, -s * .03); c.lineTo(s * 1.2, s * .03); c.lineTo(0, s * .09); c.fill(); } c.fillStyle = '#55564f'; c.beginPath(); c.arc(0, 0, s * .12, 0, 7); c.fill(); c.restore(); } },
    tidal: { b: 1, body(g, s, t) { fillMetal(g, ngon(8, s * .9, Math.PI / 8), '#5c6364', -s, -s, s, s); g.fillStyle = 'rgba(20,40,50,.85)'; g.beginPath(); g.arc(0, 0, s * .55, 0, 7); g.fill(); stripe(g, -s * .4, s * .66, s * .8, s * .12, t); },
      dyn(c, e, s, T) { c.save(); c.rotate(T * .05); c.fillStyle = 'rgba(160,170,165,.8)'; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.fillRect(0, -s * .06, s * .5, s * .12); } c.restore(); } },
    geo: { b: 1, body(g, s, t) { plate(g, -s * .95, -s * .95, s * 1.9, s * 1.9, CON); g.strokeStyle = '#3a3a34'; g.lineWidth = 2; g.beginPath(); g.moveTo(-s * .9, -s * .5); g.lineTo(0, -s * .5); g.moveTo(-s * .9, s * .55); g.lineTo(0, s * .3); g.stroke(); circ(g, s * .1, 0, s * .62, '#8b8a80'); g.fillStyle = '#1a1a17'; g.beginPath(); g.arc(s * .1, 0, s * .42, 0, 7); g.fill(); glow(g, s * .1, 0, s * .4, 'rgba(255,120,40,.35)'); stripe(g, -s * .9, s * .75, s * .6, s * .12, t); } },
    fusion: { b: 1, body(g, s, t) { fillMetal(g, bevel(-s * .95, -s * .95, s * 1.9, s * 1.9, s * .3), CON, -s, -s, s, s); for (const [x, y] of [[-.68, -.68], [.68, -.68], [-.68, .68], [.68, .68]]) { circ(g, x * s, y * s, s * .17, '#8e8d84'); g.fillStyle = '#222'; g.beginPath(); g.arc(x * s, y * s, s * .1, 0, 7); g.fill(); } circ(g, 0, 0, s * .55, '#80837c'); lines(g, -s * .5, -s * .5, s * .5, s * .5, 6, true, .2); stripe(g, -s * .5, -s * .92, s, s * .1, t); },
      dyn(c, e, s, T) { if (!e.done) return; const p = .6 + .4 * Math.sin(T / 8); c.strokeStyle = `rgba(120,220,255,${.6 * p})`; c.lineWidth = s * .08; c.beginPath(); c.arc(0, 0, s * .45, 0, 7); c.stroke(); glow(c, 0, 0, s * .3, `rgba(190,240,255,${.7 * p})`); } },
    converter: { b: 1, body(g, s, t) { plate(g, -s * .9, -s * .7, s * 1.8, s * 1.4, '#6a6558'); g.fillStyle = '#1b1a17'; for (let i = 0; i < 4; i++) g.fillRect(-s * .7 + i * s * .38, -s * .45, s * .2, s * .9); stripe(g, -s * .9, -s * .7, s * 1.8, s * .12, t); },
      dyn(c, e, s, T) { if (!e.done) return; c.fillStyle = `rgba(255,140,50,${.35 + .25 * Math.sin(T / 6 + e.id)})`; for (let i = 0; i < 4; i++) c.fillRect(-s * .7 + i * s * .38, -s * .45, s * .2, s * .9); } },
    mstore: { b: 1, body(g, s, t) { plate(g, -s * .95, -s * .95, s * 1.9, s * 1.9, CON); for (const [x, y] of [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]]) { circ(g, x * s, y * s, s * .4, '#8c8d86'); g.strokeStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.arc(x * s, y * s, s * .26, 0, 7); g.stroke(); } stripe(g, -s * .9, -s * .06, s * 1.8, s * .12, t); } },
    estore: { b: 1, body(g, s, t) { plate(g, -s * .95, -s * .8, s * 1.9, s * 1.6, '#5d6157'); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) plate(g, -s * .8 + i * s * .55, -s * .65 + j * s * .7, s * .45, s * .58, '#73776c'); stripe(g, -s * .95, s * .66, s * 1.9, s * .12, t); },
      dyn(c, e, s, T) { if (!e.done) return; c.fillStyle = `rgba(220,240,90,${.5 + .3 * Math.sin(T / 10)})`; c.fillRect(-s * .8, -s * .03, s * 1.6, s * .06); } },
    vehfac: { b: 1, fac: 1, body(g, s, t) { fillMetal(g, rect(-s * .98, -s * .8, s * 1.96, s * 1.6), '#62655c', -s, -s, s, s); lines(g, -s * .95, -s * .75, s * .95, s * .3, 14, true, .22); plate(g, -s * .7, -s * .6, s * .4, s * .3, '#41535a'); plate(g, s * .3, -s * .6, s * .4, s * .3, '#41535a'); g.fillStyle = '#121310'; g.fillRect(-s * .55, s * .4, s * 1.1, s * .42); g.save(); g.beginPath(); g.rect(-s * .55, s * .4, s * 1.1, s * .1); g.clip(); for (let i = -10; i < 10; i++) { g.fillStyle = i % 2 ? '#a08a35' : '#1b1b17'; g.beginPath(); g.moveTo(i * s * .1, s * .4); g.lineTo(i * s * .1 + s * .1, s * .4); g.lineTo(i * s * .1, s * .5); g.lineTo(i * s * .1 - s * .1, s * .5); g.fill(); } g.restore(); g.fillStyle = '#2b2c27'; g.fillRect(-s * .98, -s * .2, s * 1.96, s * .06); stripe(g, -s * .98, -s * .8, s * 1.96, s * .08, t); } },
    botlab: { b: 1, fac: 1, body(g, s, t) { fillMetal(g, bevel(-s * .95, -s * .95, s * 1.9, s * 1.9, s * .25), '#5f6258', -s, -s, s, s); fillMetal(g, ngon(6, s * .55, 0), '#4d5049', -s * .55, -s * .55, s * .55, s * .55); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s * .55, Math.sin(a) * s * .55); g.stroke(); } for (const [x, y] of [[-.75, -.75], [.75, -.75], [-.75, .75], [.75, .75]]) { plate(g, x * s - s * .12, y * s - s * .12, s * .24, s * .24, '#7a7c72'); glow(g, x * s, y * s, s * .08, 'rgba(255,190,80,.8)'); } stripe(g, -s * .5, -s * .93, s, s * .1, t); } },
    airplant: { b: 1, fac: 1, body(g, s, t) { plate(g, -s * .98, -s * .98, s * 1.96, s * 1.96, '#4f524c', s * .1); g.strokeStyle = 'rgba(230,220,160,.55)'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, s * .05, s * .55, 0, 7); g.stroke(); g.setLineDash([4, 4]); g.beginPath(); g.moveTo(-s * .85, s * .8); g.lineTo(s * .85, s * .8); g.stroke(); g.setLineDash([]); g.lineWidth = 2; g.beginPath(); g.moveTo(-s * .2, -s * .15); g.lineTo(-s * .2, s * .25); g.moveTo(s * .2, -s * .15); g.lineTo(s * .2, s * .25); g.moveTo(-s * .2, s * .05); g.lineTo(s * .2, s * .05); g.stroke(); plate(g, s * .55, -s * .95, s * .4, s * .4, '#6a6d64'); g.fillStyle = 'rgba(120,170,190,.6)'; g.fillRect(s * .6, -s * .9, s * .3, s * .08); stripe(g, -s * .95, -s * .95, s * 1.3, s * .08, t); } },
    hoverplant: { b: 1, fac: 1, body(g, s, t) { fillMetal(g, rect(-s * .95, -s * .95, s * 1.9, s * 1.3), '#5e625b', -s, -s, s, s); const gr = g.createLinearGradient(0, s * .35, 0, s * .98); gr.addColorStop(0, '#3b3d38'); gr.addColorStop(1, '#6f716a'); g.fillStyle = gr; g.beginPath(); g.moveTo(-s * .6, s * .35); g.lineTo(s * .6, s * .35); g.lineTo(s * .8, s * .98); g.lineTo(-s * .8, s * .98); g.fill(); for (const x of [-.5, .5]) { circ(g, x * s, -s * .35, s * .32, '#3a3c37'); g.strokeStyle = '#666'; g.lineWidth = 1; g.beginPath(); g.moveTo(x * s - s * .3, -s * .35); g.lineTo(x * s + s * .3, -s * .35); g.moveTo(x * s, -s * .65); g.lineTo(x * s, -s * .05); g.stroke(); } stripe(g, -s * .95, s * .2, s * 1.9, s * .1, t); } },
    shipyard: { b: 1, fac: 1, body(g, s, t) { plate(g, -s * .98, -s * .98, s * 1.96, s * .4, '#6b6b62'); plate(g, -s * .98, -s * .6, s * .35, s * 1.58, '#6b6b62'); plate(g, s * .63, -s * .6, s * .35, s * 1.58, '#6b6b62'); for (const x of [-.8, .8]) { plate(g, x * s - s * .08, -s * .4, s * .16, s * .9, '#8c7d45', s * .02); } stripe(g, -s * .98, -s * .98, s * 1.96, s * .08, t); } },
    llt: { b: 1, body(g, s, t) { fillMetal(g, bevel(-s * .75, -s * .75, s * 1.5, s * 1.5, s * .25), CON, -s, -s, s, s); stripe(g, -s * .6, s * .55, s * 1.2, s * .1, t); },
      turret(g, s) { barrel(g, s * .15, 0, s * .8, s * .1); glow(g, s * .98, 0, s * .12, 'rgba(255,70,50,.9)'); fillMetal(g, [[s * .35, -s * .18], [-s * .3, -s * .3], [-s * .3, s * .3], [s * .35, s * .18]], MET, -s * .3, -s * .3, s * .35, s * .3); } },
    heavy: { b: 1, body(g, s, t) { fillMetal(g, ngon(8, s * .95, Math.PI / 8), '#5c5f57', -s, -s, s, s); stripe(g, -s * .5, s * .78, s, s * .1, t); },
      turret(g, s) { barrel(g, s * .2, -s * .14, s * .95, s * .12, true); barrel(g, s * .2, s * .14, s * .95, s * .12, true); circ(g, 0, 0, s * .45, '#6e7168'); plate(g, -s * .35, -s * .1, s * .3, s * .2, DRK); } },
    aatower: { b: 1, body(g, s, t) { fillMetal(g, bevel(-s * .8, -s * .8, s * 1.6, s * 1.6, s * .3), CON, -s, -s, s, s); stripe(g, -s * .6, s * .6, s * 1.2, s * .1, t); },
      turret(g, s) { plate(g, -s * .35, -s * .45, s * .7, s * .9, MET); g.fillStyle = '#121311'; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(s * .15, (-.22 + j * .44) * s + (i ? 0 : 0), s * .12, 0, 7); g.fill(); } plate(g, -s * .6, -s * .25, s * .2, s * .5, '#8a8c84'); } },
    torpedo: { b: 1, body(g, s, t) { fillMetal(g, ngon(8, s * .85, Math.PI / 8), '#566062', -s, -s, s, s); stripe(g, -s * .5, s * .62, s, s * .12, t); },
      turret(g, s) { barrel(g, 0, -s * .14, s * .8, s * .16); barrel(g, 0, s * .14, s * .8, s * .16); circ(g, 0, 0, s * .3, '#6e7574'); } },
    artillery: { b: 1, body(g, s, t) { fillMetal(g, ngon(8, s * .98, Math.PI / 8), '#55584f', -s, -s, s, s); g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.arc(0, 0, s * .7, 0, 7); g.fill(); stripe(g, -s * .6, s * .82, s * 1.2, s * .1, t); },
      turret(g, s) { barrel(g, s * .2, 0, s * 2.2, s * .16, true); plate(g, -s * .55, -s * .4, s * .95, s * .8, '#6b6e65'); plate(g, -s * .7, -s * .25, s * .2, s * .5, DRK); } },
    radar: { b: 1, body(g, s, t) { g.strokeStyle = '#3e3f39'; g.lineWidth = 1.2; g.strokeRect(-s * .8, -s * .8, s * 1.6, s * 1.6); g.beginPath(); g.moveTo(-s * .8, -s * .8); g.lineTo(s * .8, s * .8); g.moveTo(s * .8, -s * .8); g.lineTo(-s * .8, s * .8); g.stroke(); stripe(g, -s * .5, s * .62, s, s * .16, t); },
      dyn(c, e, s, T) { c.save(); c.rotate(e.done ? T * .05 : 0); const gr = c.createLinearGradient(0, -s, 0, s); gr.addColorStop(0, '#aaa'); gr.addColorStop(1, '#55564f'); c.fillStyle = gr; c.fillRect(-s * .15, -s * 1.3, s * .3, s * 2.6); c.restore(); } },
    jammer: { b: 1, body(g, s, t) { fillMetal(g, bevel(-s * .7, -s * .7, s * 1.4, s * 1.4, s * .2), '#585a52', -s, -s, s, s); g.strokeStyle = '#9a9c94'; g.lineWidth = 1.2; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * s * .2, Math.sin(a) * s * .2); g.lineTo(Math.cos(a) * s * .95, Math.sin(a) * s * .95); g.stroke(); } circ(g, 0, 0, s * .22, '#4a4c46'); stripe(g, -s * .5, s * .5, s, s * .1, t); },
      dyn(c, e, s, T) { if (!e.done) return; c.strokeStyle = `rgba(200,120,255,${.35 * (1 - (T % 40) / 40)})`; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, s * (0.3 + (T % 40) / 40 * 1.2), 0, 7); c.stroke(); } },
    nuke: { b: 1, body(g, s, t) { plate(g, -s * .98, -s * .98, s * 1.96, s * 1.96, '#6f6d64', s * .15); plate(g, -s * .6, -s * .6, s * 1.2, s * 1.2, '#4a4943'); for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#26251f' : '#8f7d3a'; g.fillRect(-s * .98 + i * s * .163, s * .8, s * .163, s * .1); } stripe(g, -s * .98, -s * .98, s * 1.96, s * .1, t); },
      dyn(c, e, s, T) { const open = e.stock >= 1 ? s * .35 : 0; if (open) glow(c, 0, 0, s * .4, `rgba(255,60,40,${.5 + .3 * Math.sin(T / 5)})`); c.fillStyle = '#5c5b54'; c.fillRect(-s * .58 - open, -s * .58, s * .58, s * 1.16); c.fillRect(open, -s * .58, s * .58, s * 1.16); c.strokeStyle = 'rgba(0,0,0,.4)'; c.strokeRect(-s * .58 - open, -s * .58, s * .58, s * 1.16); c.strokeRect(open, -s * .58, s * .58, s * 1.16); } },
    antinuke: { b: 1, body(g, s, t) { fillMetal(g, ngon(12, s * .95, 0), '#696b63', -s, -s, s, s); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; circ(g, Math.cos(a) * s * .7, Math.sin(a) * s * .7, s * .1, '#33342f'); } circ(g, 0, 0, s * .45, '#8c8f88'); stripe(g, -s * .4, -s * .05, s * .8, s * .1, t); },
      dyn(c, e, s, T) { for (let i = 0; i < 2; i++) { c.fillStyle = e.stock > i ? 'rgba(90,255,140,.9)' : 'rgba(60,60,60,.8)'; c.beginPath(); c.arc(-s * .15 + i * s * .3, s * .3, s * .07, 0, 7); c.fill(); } } },
    stakes: { body(g, r, t) { plate(g, -r * .28, -r, .56 * r, 2 * r, '#5a5346', .08); plate(g, -r * .18, -1.05 * r, .36 * r, .35 * r, '#3d382e', .04); stripe(g, -r * .12, -r * .2, .24 * r, .5 * r, t); } },
    charge: { body(g, r, t) { circ(g, 0, 0, r * .95, '#3a3228'); circ(g, 0, 0, r * .55, '#6a3a28'); glow(g, 0, 0, r * .3, t ? 'rgba(255,120,40,.7)' : 'rgba(200,80,30,.5)'); } },
    repairbay: { body(g, r, t) { plate(g, -r, -r, 2 * r, 2 * r, '#4a5248'); plate(g, -r * .7, -r * .7, 1.4 * r, 1.4 * r, '#2a2e28'); lines(g, -r * .6, -r * .6, r * .6, r * .6, 4, true); stripe(g, -r * .8, -r * .9, 1.6 * r, .18 * r, t); } },
    airpad: { body(g, r, t) { plate(g, -r, -r, 2 * r, 2 * r, '#4a4e58'); circ(g, 0, 0, r * .7, '#2a2e36'); g.strokeStyle = t || '#b9a35a'; g.lineWidth = r * .08; g.beginPath(); g.moveTo(-r * .45, 0); g.lineTo(r * .45, 0); g.moveTo(0, -r * .45); g.lineTo(0, r * .45); g.stroke(); } },
    fuse: { legs: 1, body(g, r, t) { fillMetal(g, ngon(6, r * .9, 0), '#6a4030', -r, -r, r, r); circ(g, 0, 0, r * .28, '#c44'); glow(g, 0, 0, r * .2, 'rgba(255,80,40,.8)'); stripe(g, -r * .2, -r * .15, .4 * r, .3 * r, t); } }
  };
  // ---------- sprite cache ----------
  const cache = new Map();
  function artOf(type) {
    if (ART[type]) return ART[type];
    const d = D[type] || {};
    if (type === 'vehfac2' || type === 'botlab2' || type === 'airplant2' || type === 'hoverplant2') return ART.vehfac;
    if (type === 'shipyard2') return ART.shipyard;
    if (d.makes) return ART.vehfac;
    if (d.kind === 'building') return ART.llt;
    if (d.cls === 'air') return ART.hawk;
    if (d.cls === 'bot') return ART.grunt;
    if (d.cls === 'hover') return ART.skimmer;
    if (d.cls === 'ship') return ART.corsair;
    if (d.cls === 'sub') return ART.eel;
    return ART.bulwark;
  }
  function sprite(type, team, part, wreck) {
    const key = type + '|' + team + '|' + part + (wreck ? '|w' : ''); let c = cache.get(key); if (c) return c;
    const d = D[type], art = artOf(type), isB = d.kind === 'building', s = isB ? d.fp * 20 : d.r * UV, ext = isB ? (type === 'artillery' ? 2.6 : 1.4) : (art.air ? 1.6 : 1.8);
    const size = s * ext * 2 * SPR; c = mk(size, size); const g = c.getContext('2d');
    g.translate(size / 2, size / 2); g.scale(SPR, SPR);
    seed = 7 + type.length * 131 + (part === 'turret' ? 17 : 0);
    if (part === 'shadow') { const b = sprite(type, '#555555', 'body'); g.globalAlpha = 1; g.drawImage(b, -b.width / 2 / SPR, -b.height / 2 / SPR, b.width / SPR, b.height / SPR); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(-size, -size, size * 2, size * 2); }
    else if (art[part]) {
      art[part](g, s, team);
      if (part === 'body' || part === 'turret') addDarkOutline(c, 3);
    }
    if (wreck) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(20,16,12,.7)'; g.fillRect(-size, -size, size * 2, size * 2); }
    c.s = s; cache.set(key, c); return c;
  }
  function blit(ctx, spr, x, y, rot, alpha) { const w = spr.width / SPR, h = spr.height / SPR; if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); if (alpha != null) ctx.globalAlpha = alpha; ctx.drawImage(spr, -w / 2, -h / 2, w, h); ctx.restore(); } else { if (alpha != null) ctx.globalAlpha = alpha; ctx.drawImage(spr, x - w / 2, y - h / 2, w, h); } if (alpha != null) ctx.globalAlpha = 1; }
  function icon(type, team) {
    const d = D[type], c = mk(96, 96), g = c.getContext('2d'), s = d.kind === 'building' ? d.fp * 20 : d.r;
    g.fillStyle = '#20231f'; g.fillRect(0, 0, 96, 96); const gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, 'rgba(255,255,255,.06)'); gr.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
    g.translate(48, 50); const s2 = d.kind === 'building' ? s : s * UV; const k = (d.kind === 'building' ? 34 : 30) / s2; g.scale(k, k);
    if (artOf(type).legs) drawLegs(g, d.r * UV, 0.4);
    const b = sprite(type, team, 'body'); g.rotate(d.kind === 'building' ? 0 : -Math.PI / 2 + 0.5); g.drawImage(b, -b.width / 2 / SPR, -b.height / 2 / SPR, b.width / SPR, b.height / SPR);
    if (artOf(type).turret) { const tu = sprite(type, team, 'turret'); g.drawImage(tu, -tu.width / 2 / SPR + (artOf(type).tx || 0) * s2, -tu.height / 2 / SPR, tu.width / SPR, tu.height / SPR); }
    if (artOf(type).dyn) artOf(type).dyn(g, { done: true, stock: 1, id: 1 }, s, 10, null);
    return c.toDataURL();
  }
  function drawLegs(c, r, ph) { const o = Math.sin(ph) * r * .45; c.fillStyle = '#2a2b27'; c.fillRect(o - r * .3, -r * .62, r * .6, r * .26); c.fillRect(-o - r * .3, r * .36, r * .6, r * .26); c.fillStyle = '#4a4b45'; c.fillRect(o - r * .1, -r * .5, r * .2, r * .2); c.fillRect(-o - r * .1, r * .42, r * .2, r * .2); }

  // ---------- terrain ----------
  const THEMES = {
    temperate: { low: [74, 92, 52], mid: [96, 104, 66], high: [122, 116, 92], cliff: [92, 86, 76], shore: [150, 140, 104], deep: [22, 46, 58], shallow: [52, 92, 96] },
    tropical: { low: [86, 112, 58], mid: [108, 122, 70], high: [130, 126, 90], cliff: [100, 96, 80], shore: [196, 182, 136], deep: [14, 52, 80], shallow: [40, 120, 132] },
    canyon: { low: [150, 98, 64], mid: [168, 116, 76], high: [184, 134, 92], cliff: [104, 58, 38], shore: [170, 130, 90], deep: [30, 50, 60], shallow: [60, 90, 90] },
    lava: { low: [150, 128, 96], mid: [168, 146, 108], high: [120, 104, 84], cliff: [70, 60, 52], shore: [60, 40, 30], deep: [30, 50, 60], shallow: [60, 90, 90] },
    arctic: { low: [204, 212, 218], mid: [224, 230, 234], high: [196, 202, 210], cliff: [104, 110, 118], shore: [170, 186, 196], deep: [20, 40, 58], shallow: [64, 100, 120] },
    metal: { low: [56, 64, 74], mid: [118, 126, 136], high: [176, 182, 190], cliff: [48, 52, 60], shore: [92, 86, 80], deep: [36, 32, 28], shallow: [70, 58, 48] },
    alpine: { low: [62, 88, 56], mid: [124, 126, 108], high: [188, 188, 182], cliff: [128, 124, 118], shore: [140, 150, 140], deep: [22, 46, 58], shallow: [52, 92, 96] }
  };
  let terrain = null, tctx = null, terrainBase = null, TSC = 0.5, noiseTex = null, curMap = null, lavaMask = null;
  const bakedIds = new Set();
  const TSC_CAP = 1600;
  function noise256() { if (noiseTex) return noiseTex; noiseTex = new Float32Array(256 * 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { let v = 0, a = .5, f = 1 / 32, n = 0; for (let o = 0; o < 4; o++) { const fx = x * f, fy = y * f, p = 256 * f; v += a * Sim.Maps.vnoise(fx % p, fy % p, 99 + o); n += a; a *= .5; f *= 2; } noiseTex[y * 256 + x] = v / n; } return noiseTex; }

  // World-space grain so close zoom does not show the old 256/3 pixel wrap as a grid.
  function nWorld(wx, wy, salt) {
    let n = Math.imul((wx * 8) | 0, 374761 + salt) ^ Math.imul((wy * 8) | 0, 668265 + salt * 13);
    n = Math.imul(n ^ (n >>> 15), 2246822519);
    return (n >>> 0) / 4294967296;
  }  const TSC_HI = 0.5, TILE_WORLD = 512, HI_MAX = 16;
  let hiBudget = 0;
  let hiTiles = new Map(), hiOrder = [], paintW = null, paintH = null, paintType = null, paintTheme = null, paintSea = 0;
  function releaseTerrain() {
    const drop = c => { if (!c) return; try { c.width = 0; c.height = 0; } catch (e) {} };
    drop(terrain); drop(terrainBase); drop(lavaMask);
    for (const t of hiTiles.values()) drop(t.c);
    terrain = tctx = terrainBase = lavaMask = curMap = null; bakedIds.clear();
    hiTiles.clear(); hiOrder = []; hiJob = null; paintW = paintH = paintType = paintTheme = null;
  }
  function buildTerrain(S) {
    const m = S.map; curMap = m; const th = THEMES[m.theme] || THEMES.temperate, W = m.W, H = m.H;
    TSC = Math.min(0.5, TSC_CAP / Math.max(W, H, 1));
    const cw = Math.round(W * TSC), ch = Math.round(H * TSC);
    releaseTerrain(); curMap = m;
    terrain = mk(cw, ch); tctx = terrain.getContext('2d');
    const img = tctx.createImageData(cw, ch), px = img.data, nz = noise256(), tw = m.tw, thh = m.th, ts = m.ts;
    const sea = { temperate: .30, tropical: .42, arctic: .31 }[m.theme] || 0;
    const wt = new Float32Array(tw * thh), ct = new Float32Array(tw * thh), lt = new Float32Array(tw * thh);
    for (let i = 0; i < tw * thh; i++) { wt[i] = m.type[i] === 1 ? 1 : 0; ct[i] = m.type[i] === 2 ? 1 : 0; lt[i] = m.type[i] === 3 ? 1 : 0; }
    const bil = (arr, fx, fy) => { fx = Math.max(0, Math.min(tw - 1.001, fx)); fy = Math.max(0, Math.min(thh - 1.001, fy)); const x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, i = y0 * tw + x0; return arr[i] * (1 - u) * (1 - v) + arr[i + 1] * u * (1 - v) + arr[i + tw] * (1 - u) * v + arr[i + tw + 1] * u * v; };
    lavaMask = mk(cw / 2, ch / 2); const lm = lavaMask.getContext('2d'), limg = lm.createImageData(lavaMask.width, lavaMask.height);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const wx = x / TSC, wy = y / TSC, fx = wx / ts - .5, fy = wy / ts - .5;
      const n1 = nz[(((wy)|0)&255)*256+(((wx)|0)&255)], n2 = nz[(((wy*0.5+41)|0)&255)*256+(((wx*0.5+19)|0)&255)], n3 = nz[(((wy*2+3)|0)&255)*256+(((wx*2+7)|0)&255)];
      let h = bil(m.height, fx, fy) + (n2 - .5) * .08 + (n1 - .5) * .03;
      const hx = bil(m.height, fx + .25, fy) - bil(m.height, fx - .25, fy), hy = bil(m.height, fx, fy + .25) - bil(m.height, fx, fy - .25);
      const cw_ = bil(ct, fx, fy), wtv = bil(wt, fx, fy), lv = bil(lt, fx, fy);
      let light = 1 - (hx + hy) * 10 - cw_ * 0.0; // sun from top-left; stronger relief so hills read on a phone
      let col;
      const t = Math.max(0, Math.min(1, (h - .2) / .6));
      const a = t < .5 ? th.low : th.mid, b = t < .5 ? th.mid : th.high, k = t < .5 ? t * 2 : (t - .5) * 2;
      col = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      const det = (n1 - .5) * 34 + (n3 - .5) * 20; col = col.map(v => v + det);
      if (m.theme === 'metal') {
        const ps = 16, px_ = x % ps, py_ = y % ps, ix = (x / ps) | 0, iy = (y / ps) | 0;
        const pv = nz[((ix * 13 + iy * 29) & 255) * 256 + ((ix * 7 + iy * 3) & 255)];
        const rust = Math.max(0, n2 - .68) * 2.2, grime = Math.max(0, .46 - h) * 1.6;
        col = [
          col[0] + (pv - .5) * 16 + rust * 48 - grime * 18,
          col[1] + (pv - .5) * 14 + rust * 16 - grime * 16,
          col[2] + (pv - .5) * 12 - rust * 8 - grime * 14
        ];
        if (px_ < 1 || py_ < 1) col = col.map(v => v * .52);
        else if (px_ === 1 || py_ === 1) col = col.map(v => v * 1.16);
        if ((px_ === 3 || px_ === ps - 3) && (py_ === 3 || py_ === ps - 3)) col = col.map(v => v * .62);
        if (n3 > .82) { const streak = (x + y * 3) % 47 < 3; if (streak) col = [col[0] * .85 + 40, col[1] * .8 + 12, col[2] * .7]; }
      }
      const slp = Math.abs(hx) + Math.abs(hy);
      if (slp > 0.03 && cw_ < 0.25 && wtv < 0.25) {
        if (hx + hy < -0.02) col = col.map(v => v + Math.min(40, slp * 240));
        else if (hx + hy > 0.02) col = col.map(v => v * Math.max(0.58, 1 - slp * 3.0));
      }
      if (m.theme !== 'metal' && m.theme !== 'lava' && wtv < 0.25 && cw_ < 0.25 && slp > 0.012 && slp < 0.14) {
        const band = Math.abs((h * 11) % 1 - 0.5);
        if (band < 0.05) col = col.map(v => v * 0.76);
      }
      const cedge = cw_ + (n3 - .5) * .5; if (cedge > 0.3) { const cc = Math.max(0, Math.min(1, (cedge - .35) / .2)), rock = th.cliff.map(v => v + (n3 - .5) * 50 + (n1 - .5) * 30); col = col.map((v, i) => v + (rock[i] - v) * cc); light += (n3 - .5) * 0.9 * cc - cc * .1; }
      const wedge = wtv + (n2 - .5) * .45 + (n1 - .5) * .12;
      if (wedge > 0.3) {
        const depth = Math.min(1, Math.max(0, (sea - h) * 7 + wtv * .4));
        const wc = [0, 1, 2].map(i => th.shallow[i] + (th.deep[i] - th.shallow[i]) * depth + (n2 - .5) * 14);
        const ww = Math.max(0, Math.min(1, (wedge - .44) / .07));
        const sh = Math.max(0, 1 - Math.abs(wedge - .47) / .05);
        col = col.map((v, i) => v + (wc[i] - v) * ww);
        if (ww < 1) col = col.map((v, i) => v + (th.shore[i] - v) * (1 - ww) * Math.min(1, (wedge - .3) / .14) * .75);
        if (sh > 0) col = col.map(v => v + (235 - v) * sh * .35 * (0.6 + n1 * .8));
        light = light * (1 - ww) + ww * (1 + (n3 - .5) * .15);
      }
      const ledge = lv + (n2 - .5) * .4; if (ledge > 0.35) {
        const lk = Math.max(0, Math.min(1, (ledge - .4) / .1)), crust = n1 > .55 ? (n1 - .55) * 3 : 0;
        const lc = [255 - crust * 160, 90 + n3 * 70 - crust * 70, 20 + n2 * 20 - crust * 10];
        col = col.map((v, i) => v + (lc[i] - v) * lk); light = light * (1 - lk) + lk * 1.05;
        if ((x & 1) === 0 && (y & 1) === 0) { const j = ((y >> 1) * lavaMask.width + (x >> 1)) * 4; limg.data[j] = 255; limg.data[j + 1] = 140; limg.data[j + 2] = 40; limg.data[j + 3] = Math.min(255, lk * 255 * (1 - crust)); }
        else if (lv > .3 && m.theme === 'lava') { }
      }
      if (m.theme === 'lava' && lv < 0.05) { const ash = Math.max(0, n2 - .62) * 2; col = col.map(v => v * (1 - ash * .5)); }
      const L = Math.max(m.theme === 'alpine' || m.theme === 'metal' ? .52 : .36, Math.min(1.55, light));
      const o = (y * cw + x) * 4; px[o] = col[0] * L; px[o + 1] = col[1] * L; px[o + 2] = col[2] * L; px[o + 3] = 255;
    }
    tctx.putImageData(img, 0, 0); lm.putImageData(limg, 0, 0);
    tctx.save(); tctx.scale(TSC, TSC);
    // vents & metal deposits
    for (const v of S.vents) { const g = tctx; const gr = g.createRadialGradient(v.x, v.y, 0, v.x, v.y, 46); gr.addColorStop(0, 'rgba(20,14,10,.95)'); gr.addColorStop(.45, 'rgba(60,40,28,.7)'); gr.addColorStop(1, 'rgba(60,40,28,0)'); g.fillStyle = gr; g.beginPath(); g.arc(v.x, v.y, 46, 0, 7); g.fill(); glow(g, v.x, v.y, 18, 'rgba(255,110,40,.55)'); }
    for (const s of S.spots) drawDeposit(tctx, s.x, s.y);
    tctx.restore();
    terrainBase = mk(cw, ch);
    terrainBase.getContext('2d').drawImage(terrain, 0, 0);
    bakeStaticFeats(S);
    paintW = wt; paintH = m.height; paintType = { wt, ct, lt }; paintTheme = th; paintSea = sea;
    const starts = (S.players && S.players.map(p => ({ x: p.sx, y: p.sy }))) || (S.map && S.map.starts) || [];
    hiBudget = 4;
    if (starts[0]) prefetchHi(S, starts[0].x, starts[0].y, 0);
  }
  function rasterPatch(img, tsc, ox, oy, cw, ch, limg, y0, y1) {
    const m = curMap, th = paintTheme || THEMES[(m && m.theme) || 'temperate'], sea = paintSea;
    const px = img.data, nz = noise256(), tw = m.tw, thh = m.th, ts = m.ts;
    const wt = paintType.wt, ct = paintType.ct, lt = paintType.lt;
    const bil = (arr, fx, fy) => { fx = Math.max(0, Math.min(tw - 1.001, fx)); fy = Math.max(0, Math.min(thh - 1.001, fy)); const x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, i = y0 * tw + x0; return arr[i] * (1 - u) * (1 - v) + arr[i + 1] * u * (1 - v) + arr[i + tw] * (1 - u) * v + arr[i + tw + 1] * u * v; };
    const yStart = y0 == null ? 0 : y0, yEnd = y1 == null ? ch : y1;
    for (let y = yStart; y < yEnd; y++) for (let x = 0; x < cw; x++) {
      const wx = (ox + x) / tsc, wy = (oy + y) / tsc, fx = wx / ts - .5, fy = wy / ts - .5;
      const n1 = nz[(((wy)|0)&255)*256+(((wx)|0)&255)], n2 = nz[(((wy*0.5+41)|0)&255)*256+(((wx*0.5+19)|0)&255)], n3 = nz[(((wy*2+3)|0)&255)*256+(((wx*2+7)|0)&255)];
      let h = bil(m.height, fx, fy) + (n2 - .5) * .08 + (n1 - .5) * .03;
      const hx = bil(m.height, fx + .25, fy) - bil(m.height, fx - .25, fy), hy = bil(m.height, fx, fy + .25) - bil(m.height, fx, fy - .25);
      const cw_ = bil(ct, fx, fy), wtv = bil(wt, fx, fy), lv = bil(lt, fx, fy);
      let light = 1 - (hx + hy) * 10 - cw_ * 0.0;
      let col;
      const tt = Math.max(0, Math.min(1, (h - .2) / .6));
      const a = tt < .5 ? th.low : th.mid, b = tt < .5 ? th.mid : th.high, k = tt < .5 ? tt * 2 : (tt - .5) * 2;
      col = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      const det = (n1 - .5) * 34 + (n3 - .5) * 20; col = col.map(v => v + det);
      if (m.theme === 'metal') {
        const ps = 16, px_ = (ox + x) % ps, py_ = (oy + y) % ps, ix = ((ox + x) / ps) | 0, iy = ((oy + y) / ps) | 0;
        const pv = nz[((ix * 13 + iy * 29) & 255) * 256 + ((ix * 7 + iy * 3) & 255)];
        const rust = Math.max(0, n2 - .68) * 2.2, grime = Math.max(0, .46 - h) * 1.6;
        col = [
          col[0] + (pv - .5) * 16 + rust * 48 - grime * 18,
          col[1] + (pv - .5) * 14 + rust * 16 - grime * 16,
          col[2] + (pv - .5) * 12 - rust * 8 - grime * 14
        ];
        if (px_ < 1 || py_ < 1) col = col.map(v => v * .52);
        else if (px_ === 1 || py_ === 1) col = col.map(v => v * 1.16);
        if ((px_ === 3 || px_ === ps - 3) && (py_ === 3 || py_ === ps - 3)) col = col.map(v => v * .62);
        if (n3 > .82) { const streak = ((ox + x) + (oy + y) * 3) % 47 < 3; if (streak) col = [col[0] * .85 + 40, col[1] * .8 + 12, col[2] * .7]; }
      }
      const slp = Math.abs(hx) + Math.abs(hy);
      if (slp > 0.03 && cw_ < 0.25 && wtv < 0.25) {
        if (hx + hy < -0.02) col = col.map(v => v + Math.min(40, slp * 240));
        else if (hx + hy > 0.02) col = col.map(v => v * Math.max(0.58, 1 - slp * 3.0));
      }
      if (m.theme !== 'metal' && m.theme !== 'lava' && wtv < 0.25 && cw_ < 0.25 && slp > 0.012 && slp < 0.14) {
        const band = Math.abs((h * 11) % 1 - 0.5);
        if (band < 0.05) col = col.map(v => v * 0.76);
      }
      const cedge = cw_ + (n3 - .5) * .5; if (cedge > 0.3) { const cc = Math.max(0, Math.min(1, (cedge - .35) / .2)), rock = th.cliff.map(v => v + (n3 - .5) * 50 + (n1 - .5) * 30); col = col.map((v, i) => v + (rock[i] - v) * cc); light += (n3 - .5) * 0.9 * cc - cc * .1; }
      const wedge = wtv + (n2 - .5) * .45 + (n1 - .5) * .12;
      if (wedge > 0.3) {
        const depth = Math.min(1, Math.max(0, (sea - h) * 7 + wtv * .4));
        const wc = [0, 1, 2].map(i => th.shallow[i] + (th.deep[i] - th.shallow[i]) * depth + (n2 - .5) * 14);
        const ww = Math.max(0, Math.min(1, (wedge - .44) / .07));
        const sh = Math.max(0, 1 - Math.abs(wedge - .47) / .05);
        col = col.map((v, i) => v + (wc[i] - v) * ww);
        if (ww < 1) col = col.map((v, i) => v + (th.shore[i] - v) * (1 - ww) * Math.min(1, (wedge - .3) / .14) * .75);
        if (sh > 0) col = col.map(v => v + (235 - v) * sh * .35 * (0.6 + n1 * .8));
        light = light * (1 - ww) + ww * (1 + (n3 - .5) * .15);
      }
      const ledge = lv + (n2 - .5) * .4; if (ledge > 0.35) {
        const lk = Math.max(0, Math.min(1, (ledge - .4) / .1)), crust = n1 > .55 ? (n1 - .55) * 3 : 0;
        const lc = [255 - crust * 160, 90 + n3 * 70 - crust * 70, 20 + n2 * 20 - crust * 10];
        col = col.map((v, i) => v + (lc[i] - v) * lk); light = light * (1 - lk) + lk * 1.05;
        if (limg && ((ox + x) & 1) === 0 && ((oy + y) & 1) === 0) { const j = ((((oy + y) >> 1) * (limg.width || 1) + ((ox + x) >> 1))) * 4; if (j >= 0 && j < limg.data.length) { limg.data[j] = 255; limg.data[j + 1] = 140; limg.data[j + 2] = 40; limg.data[j + 3] = Math.min(255, lk * 255 * (1 - crust)); } }
      }
      if (m.theme === 'lava' && lv < 0.05) { const ash = Math.max(0, n2 - .62) * 2; col = col.map(v => v * (1 - ash * .5)); }
      const L = Math.max(m.theme === 'alpine' || m.theme === 'metal' ? .52 : .36, Math.min(1.55, light));
      const o = (y * cw + x) * 4; px[o] = col[0] * L; px[o + 1] = col[1] * L; px[o + 2] = col[2] * L; px[o + 3] = 255;
    }
  }
  function evictHi() {
    while (hiTiles.size > HI_MAX && hiOrder.length) {
      const k = hiOrder.shift();
      const t = hiTiles.get(k); if (t) { try { t.c.width = 0; t.c.height = 0; } catch (e) {} hiTiles.delete(k); }
    }
  }
  let hiJob = null;
  function stampHiFeats(g, S, wx, wy) {
    if (!S || !S.feats) return;
    const theme = S.map.theme;
    for (const f of S.feats) {
      if (f.t && D[f.t]) continue;
      if ((f.left != null && f.left < 0.999) || (f.id && !bakedIds.has(f.id) && bakedIds.size)) continue;
      if (f.x < wx - 40 || f.x > wx + TILE_WORLD + 40 || f.y < wy - 40 || f.y > wy + TILE_WORLD + 40) continue;
      const sp = featSprite(f, theme); g.drawImage(sp, f.x - 40, f.y - 40, 80, 80);
    }
  }
  function commitHiJob(job) {
    const { g, img, wx, wy, S, key, tx, ty, c } = job;
    g.putImageData(img, 0, 0);
    g.save(); g.scale(TSC_HI, TSC_HI); g.translate(-wx, -wy);
    stampHiFeats(g, S, wx, wy);
    g.restore();
    hiTiles.set(key, { c, tx, ty, wx, wy }); hiOrder.push(key); evictHi();
    hiJob = null;
  }
  function continueHiJob(job, deadline) {
    const { img, px, wx, wy } = job;
    const ox = Math.round(wx * TSC_HI), oy = Math.round(wy * TSC_HI);
    while (job.row < px) {
      const y1 = Math.min(px, job.row + 8);
      rasterPatch(img, TSC_HI, ox, oy, px, px, null, job.row, y1);
      job.row = y1;
      if (performance.now() >= deadline) break;
    }
    if (job.row >= px) { commitHiJob(job); return true; }
    return false;
  }
  function bakeHiTile(S, tx, ty) {
    const key = tx + ',' + ty;
    if (hiTiles.has(key) || !curMap || !paintType) return hiTiles.get(key);
    if (hiBudget <= 0) return null;
    hiBudget--;
    const px = Math.round(TILE_WORLD * TSC_HI), wx = tx * TILE_WORLD, wy = ty * TILE_WORLD;
    const c = mk(px, px), g = c.getContext('2d');
    const img = g.createImageData(px, px);
    rasterPatch(img, TSC_HI, Math.round(wx * TSC_HI), Math.round(wy * TSC_HI), px, px, null);
    g.putImageData(img, 0, 0);
    g.save(); g.scale(TSC_HI, TSC_HI); g.translate(-wx, -wy);
    stampHiFeats(g, S, wx, wy);
    g.restore();
    const tile = { c, tx, ty, wx, wy };
    hiTiles.set(key, tile); hiOrder.push(key); evictHi();
    return tile;
  }
  function prefetchHi(S, x, y, ring) {
    const r = ring == null ? 1 : ring;
    const tx = Math.floor(x / TILE_WORLD), ty = Math.floor(y / TILE_WORLD);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) bakeHiTile(S, tx + dx, ty + dy);
  }
  function ensureHiTiles(S, x0, y0, x1, y1) {
    if (!curMap || !paintType) return;
    const tx0 = Math.floor(x0 / TILE_WORLD), ty0 = Math.floor(y0 / TILE_WORLD);
    const tx1 = Math.floor(x1 / TILE_WORLD), ty1 = Math.floor(y1 / TILE_WORLD);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) bakeHiTile(S, tx, ty);
  }
  function bakeStaticFeats(S) {
    bakedIds.clear();
    if (!tctx || !S || !S.feats) return;
    tctx.save(); tctx.scale(TSC, TSC);
    const theme = S.map.theme;
    for (const f of S.feats) {
      if (f.t && D[f.t]) continue;
      if ((f.left != null && f.left < 0.999)) continue;
      const sp = featSprite(f, theme);
      tctx.drawImage(sp, f.x - 40, f.y - 40, 80, 80);
      bakedIds.add(f.id);
    }
    tctx.restore();
  }
  function unbakeFeat(f, S) {
    if (!tctx || !terrainBase || !f) return;
    const r = 42, tw = terrain.width, th = terrain.height;
    const sx = Math.max(0, Math.floor((f.x - r) * TSC));
    const sy = Math.max(0, Math.floor((f.y - r) * TSC));
    const sw = Math.min(tw - sx, Math.ceil(2 * r * TSC) + 1);
    const sh = Math.min(th - sy, Math.ceil(2 * r * TSC) + 1);
    if (sw <= 0 || sh <= 0) return;
    tctx.drawImage(terrainBase, sx, sy, sw, sh, sx, sy, sw, sh);
    bakedIds.delete(f.id);
    tctx.save(); tctx.scale(TSC, TSC);
    const theme = (S && S.map && S.map.theme) || (curMap && curMap.theme) || 'temperate';
    const list = (S && S.feats) || [];
    for (const g of list) {
      if (!bakedIds.has(g.id) || g === f) continue;
      if (Math.abs(g.x - f.x) > 80 || Math.abs(g.y - f.y) > 80) continue;
      const sp = featSprite(g, theme);
      tctx.drawImage(sp, g.x - 40, g.y - 40, 80, 80);
    }
    tctx.restore();
  }
  function drawDeposit(g, x, y) {
    const gr = g.createRadialGradient(x, y, 0, x, y, 40); gr.addColorStop(0, 'rgba(25,24,22,.85)'); gr.addColorStop(.6, 'rgba(40,38,34,.5)'); gr.addColorStop(1, 'rgba(40,38,34,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 40, 0, 7); g.fill();
    let sd = Math.abs(x * 7 + y * 13) | 0; const r = () => (sd = (sd * 16807 + 11) % 2147483647) / 2147483647;
    for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = r() * 22, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, s = 2 + r() * 4; g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(px + 1.5, py + 1.5, s, s * .7, a, 0, 7); g.fill(); const c = 120 + r() * 70; g.fillStyle = `rgb(${c},${c * .95},${c * .85})`; g.beginPath(); g.moveTo(px, py - s); g.lineTo(px + s * .8, py); g.lineTo(px, py + s * .7); g.lineTo(px - s * .8, py); g.fill(); g.fillStyle = 'rgba(255,255,240,.35)'; g.fillRect(px - s * .3, py - s * .6, s * .3, s * .3); }
  }
  function drawFeature(g, f, theme) {
    const s = f.s;
    if (f.k === 'rock') { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(f.x + 6 * s, f.y + 7 * s, 13 * s, 9 * s, f.r, 0, 7); g.fill(); const gr = g.createLinearGradient(f.x - 12 * s, f.y - 12 * s, f.x + 12 * s, f.y + 12 * s); gr.addColorStop(0, theme === 'arctic' ? '#c9cfd4' : '#8e8a7c'); gr.addColorStop(1, '#3d3b35'); g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 7; i++) { const a = f.r + i * .9, rr2 = (9 + (i * 37 % 5)) * s; g.lineTo(f.x + Math.cos(a) * rr2, f.y + Math.sin(a) * rr2 * .8); } g.fill(); return; }
    if (f.k === 'wreck') { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(f.x + 4, f.y + 5, 18 * s, 10 * s, f.r, 0, 7); g.fill(); g.save(); g.translate(f.x, f.y); g.rotate(f.r); g.fillStyle = '#3b352d'; g.fillRect(-16 * s, -8 * s, 30 * s, 16 * s); g.fillStyle = '#5a4434'; g.fillRect(-10 * s, -5 * s, 14 * s, 10 * s); g.fillStyle = '#2a2622'; g.fillRect(4 * s, -2 * s, 18 * s, 4 * s); g.restore(); return; }
    // trees by theme
    const R = 11 * s;
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(f.x + R * .7, f.y + R * .8, R, R * .7, .6, 0, 7); g.fill();
    if (theme === 'lava' || theme === 'canyon') { g.strokeStyle = theme === 'lava' ? '#2a221c' : '#5a4630'; g.lineWidth = 1.6 * s; for (let i = 0; i < 5; i++) { const a = f.r + i * 1.25; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x + Math.cos(a) * R, f.y + Math.sin(a) * R); g.stroke(); } if (theme === 'canyon') { g.fillStyle = 'rgba(90,104,60,.8)'; g.beginPath(); g.arc(f.x, f.y, R * .45, 0, 7); g.fill(); } return; }
    const base = theme === 'arctic' ? [44, 70, 58] : theme === 'tropical' ? [52, 96, 44] : [40, 70, 36];
    for (let k = 0; k < 3; k++) { const rr2 = R * (1 - k * .28), off = -k * R * .12; const gr = g.createRadialGradient(f.x + off - rr2 * .3, f.y + off - rr2 * .3, rr2 * .1, f.x + off, f.y + off, rr2); gr.addColorStop(0, `rgb(${base[0] + 40},${base[1] + 45},${base[2] + 25})`); gr.addColorStop(1, `rgb(${base[0] * .6},${base[1] * .6},${base[2] * .6})`); g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 9; i++) { const a = f.r + i * .7, q = rr2 * (.8 + ((i * 7) % 3) * .1); g.lineTo(f.x + off + Math.cos(a) * q, f.y + off + Math.sin(a) * q); } g.fill(); }
    if (theme === 'arctic') { g.fillStyle = 'rgba(240,246,250,.75)'; g.beginPath(); g.arc(f.x - R * .25, f.y - R * .25, R * .4, 0, 7); g.fill(); }
  }
  // reclaimable features are drawn live (they shrink while reclaimed and vanish when done)
  const fcache = new Map();
  function featSprite(f, theme) {
    const si = Math.round((f.s || 1) * 4), ri = Math.round(((f.r || 0) % 6.283) / 6.283 * 8) % 8, key = theme + f.k + si + '|' + ri;
    let cv = fcache.get(key); if (cv) return cv;
    cv = mk(80 * SPR, 80 * SPR); const g = cv.getContext('2d'); g.scale(SPR, SPR); g.translate(40, 40);
    drawFeature(g, { k: f.k, x: 0, y: 0, s: si / 4, r: ri / 8 * 6.283 }, theme); fcache.set(key, cv); return cv;
  }
  function drawFeats(c, S, inView, zoom) {
    const theme = S.map.theme;
    for (const f of S.feats) {
      if (bakedIds.has(f.id) && (f.left == null || f.left >= 0.999) && zoom < 0.35) continue;
      if (bakedIds.has(f.id) && f.left != null && f.left < 0.999) unbakeFeat(f, S);
      if (!inView(f.x, f.y)) continue; const k = 0.55 + 0.45 * Math.sqrt(f.left);
      if (f.t && D[f.t]) { const d = D[f.t], a = f.w ? .55 : .95; c.save(); c.translate(f.x, f.y); c.scale(k, k); blit(c, sprite(f.t, '#444444', 'body', true), 0, 0, d.kind === 'building' ? 0 : f.hd, a); if (artOf(f.t).turret) blit(c, sprite(f.t, '#444444', 'turret', true), 3, -2, f.hd + .7, a * .9); c.restore(); continue; }
      if (zoom < 0.4 && f.k === 'rock') continue;
      const sp = featSprite(f, theme); c.drawImage(sp, f.x - 40 * k, f.y - 40 * k, 80 * k, 80 * k);
    }
  }
  // baked decals (scorch, wrecks, tread marks)
  function withTerrain(fn) {
    const run = (ctx, tsc, ox, oy) => { if (!ctx) return; ctx.save(); ctx.scale(tsc, tsc); if (ox || oy) ctx.translate(-(ox || 0), -(oy || 0)); fn(ctx); ctx.restore(); };
    run(tctx, TSC, 0, 0);
    if (terrainBase) run(terrainBase.getContext('2d'), TSC, 0, 0);
    for (const t of hiTiles.values()) run(t.c.getContext('2d'), TSC_HI, t.wx, t.wy);
  }
  function bakeScorch(x, y, r) { if (!tctx) return; withTerrain(g => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(12,10,8,.55)'); gr.addColorStop(.6, 'rgba(20,16,12,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); }
  function bakeWreck(type, x, y, hd) { if (!tctx || !D[type]) return; withTerrain(g => { blit(g, sprite(type, '#444444', 'body', true), x, y, D[type].kind === 'building' ? 0 : hd, .9); if (artOf(type).turret) blit(g, sprite(type, '#444444', 'turret', true), x + 3, y - 2, hd + 0.7, .85); }); }
  function bakeTread(x, y, hd, w) { if (!tctx) return; withTerrain(g => { g.translate(x, y); g.rotate(hd); g.fillStyle = curMap && curMap.theme === 'arctic' ? 'rgba(90,100,110,.10)' : curMap && curMap.theme === 'metal' ? 'rgba(8,8,8,.16)' : 'rgba(20,16,10,.09)'; g.fillRect(-2, -w, 4, w * .45); g.fillRect(-2, w * .55, 4, w * .45); }); }

  // ---------- particles ----------
  const P = []; const puffs = {};
  function puff(kind) { if (puffs[kind]) return puffs[kind]; const c = mk(64, 64), g = c.getContext('2d'); const cols = { smoke: ['rgba(70,66,60,.55)', 'rgba(70,66,60,0)'], dark: ['rgba(25,22,20,.7)', 'rgba(25,22,20,0)'], fire: ['rgba(255,220,140,1)', 'rgba(255,90,20,0)'], steam: ['rgba(235,235,230,.5)', 'rgba(235,235,230,0)'], spark: ['rgba(255,255,220,1)', 'rgba(255,160,40,0)'], nano: ['rgba(140,255,170,1)', 'rgba(60,255,120,0)'], water: ['rgba(230,245,255,.8)', 'rgba(230,245,255,0)'] }[kind]; const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, cols[0]); gr.addColorStop(1, cols[1]); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return puffs[kind] = c; }
  function emit(kind, x, y, o) { if (P.length > 900) P.shift(); P.push(Object.assign({ kind, x, y, vx: 0, vy: 0, life: 0, max: 30, size: 8, grow: 0.3, a: 1, add: kind === 'fire' || kind === 'spark' || kind === 'nano' }, o)); }
  const PAINTS = { desert: ['#c4a15a', '#8d7042'], arctic: ['#e7eef3', '#b9c6ce'], stealth: ['#141414', '#c6a15a'], woodland: ['#3e5c34', '#6d7d3c'] };
  function paintWash(c, x, y, r, id) {
    const cols = PAINTS[id]; if (!cols || !(r > 0)) return;
    c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.globalAlpha = 0.42;
    c.fillStyle = cols[0]; c.fillRect(x - r, y - r, r * 2, r * 0.5);
    c.fillStyle = cols[1]; c.fillRect(x - r, y, r * 2, r * 0.38);
    c.restore();
  }
  function skinRing(c, x, y, r, skin) {
    if (skin === 'chrome') c.strokeStyle = '#e7eef4';
    else if (skin === 'gold') c.strokeStyle = '#e6c35c';
    else if (skin === 'scarred') c.strokeStyle = '#5a4030';
    else return;
    c.lineWidth = skin === 'scarred' ? 1.6 : 2.2; c.setLineDash(skin === 'scarred' ? [3, 2] : []);
    c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.setLineDash([]);
  }
  function crest(c, x, y, id) {
    if (!id) return;
    c.fillStyle = id === 'gold' ? '#e6c35c' : id === 'chrome' ? '#d5dde6' : '#8d5a38';
    c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 6, y); c.lineTo(x, y + 7); c.lineTo(x - 6, y); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineWidth = 1; c.stroke();
  }

  // ---------- premium cosmetics: full-surface army paints and commander skins ----------
  // The same sprites feed the battlefield and the Armory previews, so what you buy is what you see.
  const PAINTSTY = { desert: 1, arctic: 1, stealth: 1, woodland: 1 }, SKINSTY = { chrome: 1, gold: 1, scarred: 1 };
  function rng(sv) { let s = (sv >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  function cosRgb(h) { h = String(h || '#888888'); if (h[0] !== '#') { const m = h.match(/\d+(\.\d+)?/g) || [136, 136, 136]; return [+m[0], +m[1], +m[2]]; } if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; const n = parseInt(h.slice(1, 7), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function blob(g, x, y, r, R, n) { g.beginPath(); n = n || 9; for (let i = 0; i < n; i++) { const a = i / n * 6.283, rr = r * (.62 + R() * .55); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * (.7 + R() * .5); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.fill(); }
  function splinter(g, x, y, r, R, ang) { g.beginPath(); const n = 3 + (R() * 3 | 0); for (let i = 0; i < n; i++) { const a = ang + (i / n) * 6.283 + (R() - .5) * .6, rr = r * (i % 2 ? .35 + R() * .3 : .8 + R() * .7); const px = x + Math.cos(a) * rr * 1.6, py = y + Math.sin(a) * rr * .7; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.fill(); }
  function crack(g, x, y, len, R, ang) { g.beginPath(); g.moveTo(x, y); let px = x, py = y; const n = 5; for (let i = 0; i < n; i++) { ang += (R() - .5) * 1.4; px += Math.cos(ang) * len / n; py += Math.sin(ang) * len / n; g.lineTo(px, py); if (R() < .35) { const b = ang + (R() > .5 ? 1 : -1) * (0.8 + R() * .6); g.moveTo(px, py); g.lineTo(px + Math.cos(b) * len * .22, py + Math.sin(b) * len * .22); g.moveTo(px, py); } } g.stroke(); }
  function metalGrad(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); return gr; }
  // base pattern (shaded by the sprite's own panel lighting)
  function styleBase(g, w, h, st, R, fac) {
    const u = Math.min(w, h);
    if (st === 'paint-desert') {
      g.fillStyle = '#dfc088'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) { g.fillStyle = i % 3 === 2 ? '#7c5830' : '#b5864c'; blob(g, R() * w, R() * h, u * (.03 + R() * .045), R); }
      g.fillStyle = 'rgba(255,240,205,.6)'; for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(R() * w, R() * h, u * (.005 + R() * .008), 0, 7); g.fill(); }
    } else if (st === 'paint-arctic') {
      g.fillStyle = '#f0f6fc'; g.fillRect(0, 0, w, h);
      const ang = -.5;
      for (let i = 0; i < 70; i++) { g.fillStyle = i % 2 ? '#5c7388' : '#9cb8d0'; splinter(g, R() * w, R() * h, u * (.024 + R() * .03), R, ang); }
    } else if (st === 'paint-stealth') {
      g.fillStyle = '#14161c'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 22; i++) { g.fillStyle = i % 2 ? '#232733' : '#08090c'; g.beginPath(); const x = R() * w, y = R() * h, r = u * (.05 + R() * .07); g.moveTo(x - r, y); g.lineTo(x, y - r * .6); g.lineTo(x + r, y); g.lineTo(x, y + r * .6); g.closePath(); g.fill(); }
    } else if (st === 'paint-woodland') {
      g.fillStyle = '#4b7236'; g.fillRect(0, 0, w, h);
      const cols = ['#27421c', '#789c4f', '#5a4228', '#27421c'];
      for (let i = 0; i < 50; i++) { g.fillStyle = cols[i % 4]; blob(g, R() * w, R() * h, u * (.028 + R() * .04), R, 11); }
    } else if (st.endsWith('chrome')) {
      g.fillStyle = '#cbd5e1'; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.rotate(-.75); { const cols = ['#ffffff', '#94a3b8', '#e2e8f0', '#64748b', '#f8fafc', '#a3b1c4']; const bw = u * .065; let i = 0; for (let x = -u; x < u; x += bw) { const gr = g.createLinearGradient(x, 0, x + bw, 0); gr.addColorStop(0, cols[i % 6]); gr.addColorStop(1, cols[(i + 1) % 6]); g.fillStyle = gr; g.fillRect(x, -u, bw + 1, u * 2); i++; } } g.restore();
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; for (let y = 0; y < h; y += 3) { g.beginPath(); g.moveTo(0, y + R()); g.lineTo(w, y + R()); g.stroke(); }
    } else if (st.endsWith('gold')) {
      g.fillStyle = '#1e232b'; g.fillRect(0, 0, w, h);
      const gold = metalGrad(g, 0, 0, w, h, ['#fff1a8', '#ffd452', '#c98f1a', '#ffd452', '#8a5d0c']);
      g.fillStyle = gold;
      if (fac) { const b = u * .09; g.fillRect(w * .14, h * .14, w * .72, b); g.fillRect(w * .14, h * .86 - b, w * .72, b); g.fillRect(w * .14, h * .14, b, h * .72); g.fillRect(w * .86 - b, h * .14, b, h * .72); g.fillRect(w * .3, h * .45, w * .4, b * .7); }
      else { g.beginPath(); g.moveTo(w * .62, h * .3); g.lineTo(w * .86, h * .5); g.lineTo(w * .62, h * .7); g.lineTo(w * .7, h * .5); g.closePath(); g.fill(); g.fillRect(w * .26, h * .22, w * .38, h * .08); g.fillRect(w * .26, h * .7, w * .38, h * .08); g.fillRect(w * .18, h * .4, w * .06, h * .2); }
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, 0, w, h * .5);
    } else if (st.endsWith('scarred')) {
      g.fillStyle = '#363330'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#262422' : '#4a453f'; g.fillRect(R() * w, R() * h, u * (.04 + R() * .08), u * (.03 + R() * .05)); }
      for (let i = 0; i < 6; i++) { const x = R() * w, y = R() * h, r = u * (.08 + R() * .1); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
      g.strokeStyle = 'rgba(214,206,192,.85)'; g.lineWidth = Math.max(1, u * .008); for (let i = 0; i < 14; i++) { const x = R() * w, y = R() * h, a = R() * 6.28, l = u * (.06 + R() * .12); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      if (fac) { const y0 = h * .74, bh = h * .1; g.save(); g.beginPath(); g.rect(0, y0, w, bh); g.clip(); g.fillStyle = '#f0c020'; g.fillRect(0, y0, w, bh); g.fillStyle = '#16140f'; for (let x = -bh; x < w + bh; x += bh) { g.beginPath(); g.moveTo(x, y0 + bh); g.lineTo(x + bh * .5, y0 + bh); g.lineTo(x + bh, y0); g.lineTo(x + bh * .5, y0); g.closePath(); g.fill(); } g.restore(); }
    }
  }
  // unshaded glow layer (metal glints, gold reactor, heat cracks, stealth chevrons)
  function styleEmissive(g, w, h, st, R, fac) {
    const u = Math.min(w, h);
    if (st === 'paint-stealth') {
      g.lineJoin = 'miter'; g.lineCap = 'butt';
      for (const fx of [.34, .52, .7]) { g.strokeStyle = '#d49b27'; g.lineWidth = u * .075; g.beginPath(); g.moveTo(w * (fx - .1), h * .28); g.lineTo(w * fx, h * .5); g.lineTo(w * (fx - .1), h * .72); g.stroke(); g.strokeStyle = '#f2c14e'; g.lineWidth = u * .04; g.stroke(); }
    } else if (st.endsWith('chrome')) {
      g.save(); g.translate(w / 2, h / 2); g.rotate(-.75);
      const gl = g.createLinearGradient(-u * .12, 0, u * .12, 0); gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(.5, 'rgba(255,255,255,.95)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.fillRect(-u * .14 - u * .1, -h, u * .28, h * 2);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(u * .2, -h, u * .05, h * 2);
      g.restore();
      if (fac) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(w * .2, h * .2, w * .6, h * .04); }
    } else if (st.endsWith('gold')) {
      const cx = w / 2, cy = h / 2, r = u * (fac ? .12 : .15);
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r * 1.9); gr.addColorStop(0, 'rgba(255,240,170,.95)'); gr.addColorStop(.45, 'rgba(255,200,60,.7)'); gr.addColorStop(1, 'rgba(255,190,40,0)');
      g.fillStyle = gr; g.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
      g.strokeStyle = '#ffd452'; g.lineWidth = u * .035; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
      g.strokeStyle = '#fff6c8'; g.lineWidth = u * .012; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
    } else if (st.endsWith('scarred')) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      const cr = [];
      for (let i = 0; i < (fac ? 6 : 5); i++) cr.push([R() * w * .7 + w * .15, R() * h * .7 + h * .15, u * (.18 + R() * .16), R() * 6.28, R() * 1e6 | 0]);
      for (const [x, y, l, a, s] of cr) { g.strokeStyle = 'rgba(255,100,20,.35)'; g.lineWidth = u * .05; crack(g, x, y, l, rng(s), a); g.strokeStyle = '#ff7a1a'; g.lineWidth = u * .022; crack(g, x, y, l, rng(s), a); g.strokeStyle = '#ffd08a'; g.lineWidth = u * .008; crack(g, x, y, l, rng(s), a); }
      g.fillStyle = '#ff9a3a'; for (let i = 0; i < 10; i++) { const x = w * .2 + i * w * .06, y = h * .32; g.fillRect(x, y, u * .025, u * .012); }
    }
  }
  function styleSprite(src, team, st, part) {
    const w = src.width, h = src.height; if (!w || !h) return src;
    const fac = st.startsWith('fac-');
    const RF = { willReadFrequently: true };
    const out = mk(w, h), g = out.getContext('2d', RF);
    const sc = mk(w, h), scg = sc.getContext('2d', RF); scg.drawImage(src, 0, 0);
    const R = rng(w * 131 + h * 7 + st.length * 977 + (part === 'turret' ? 55 : 0));
    styleBase(g, w, h, st, R, fac);
    const em = mk(w, h), ge = em.getContext('2d', RF);
    if (part !== 'turret' || st === 'paint-stealth' || st.endsWith('chrome')) styleEmissive(ge, w, h, st, rng(w * 17 + st.length * 3), fac);
    const sd = scg.getImageData(0, 0, w, h).data;
    const od = g.getImageData(0, 0, w, h), o = od.data, ed = ge.getImageData(0, 0, w, h).data;
    const N = w * h, dist = new Uint8Array(N);
    for (let i = 0; i < N; i++) dist[i] = sd[i * 4 + 3] > 40 ? 250 : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!dist[i]) continue; const a = x > 0 ? dist[i - 1] : 0, b = y > 0 ? dist[i - w] : 0, c2 = (x > 0 && y > 0) ? dist[i - w - 1] : 0, d2 = (x < w - 1 && y > 0) ? dist[i - w + 1] : 0; dist[i] = Math.min(dist[i], a + 1, b + 1, c2 + 1, d2 + 1); }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!dist[i]) continue; const a = x < w - 1 ? dist[i + 1] : 0, b = y < h - 1 ? dist[i + w] : 0, c2 = (x < w - 1 && y < h - 1) ? dist[i + w + 1] : 0, d2 = (x > 0 && y < h - 1) ? dist[i + w - 1] : 0; dist[i] = Math.min(dist[i], a + 1, b + 1, c2 + 1, d2 + 1); }
    let ls = 0, ln = 0, maxX = 0;
    for (let i = 0; i < N; i++) if (dist[i] > 3) { const p = i * 4; ls += (sd[p] * .3 + sd[p + 1] * .59 + sd[p + 2] * .11) / 255; ln++; const x = i % w; if (x > maxX) maxX = x; }
    const lav = ln ? ls / ln : .5, T = cosRgb(team), stealth = st === 'paint-stealth';
    const GOLD = [242, 193, 78], rimA = 4, rimB = part === 'turret' ? 5 : 6;
    for (let i = 0; i < N; i++) {
      const p = i * 4, dd = dist[i];
      if (!dd) { o[p + 3] = 0; continue; }
      o[p + 3] = sd[p + 3];
      if (dd <= 3) { o[p] = sd[p]; o[p + 1] = sd[p + 1]; o[p + 2] = sd[p + 2]; continue; }
      if (dd <= rimB) { const sh = dd === rimA ? 1.18 : 1; o[p] = Math.min(255, T[0] * sh + 10); o[p + 1] = Math.min(255, T[1] * sh + 10); o[p + 2] = Math.min(255, T[2] * sh + 10); continue; }
      const L = (sd[p] * .3 + sd[p + 1] * .59 + sd[p + 2] * .11) / 255;
      let f = 1 + 1.6 * (L - lav); f = f < .38 ? .38 : f > 1.55 ? 1.55 : f;
      let r = o[p] * f, gg = o[p + 1] * f, b = o[p + 2] * f;
      if (stealth && (dd <= rimB + 2 || (i % w) > maxX - w * .07)) { r = GOLD[0] * Math.max(.8, f); gg = GOLD[1] * Math.max(.8, f); b = GOLD[2] * Math.max(.8, f); }
      const ea = ed[p + 3] / 255;
      if (ea) { r = r * (1 - ea) + ed[p] * ea; gg = gg * (1 - ea) + ed[p + 1] * ea; b = b * (1 - ea) + ed[p + 2] * ea; }
      o[p] = r > 255 ? 255 : r; o[p + 1] = gg > 255 ? 255 : gg; o[p + 2] = b > 255 ? 255 : b;
    }
    g.putImageData(od, 0, 0);
    return out;
  }
  function lookStyle(type, lk) {
    if (!lk) return '';
    const d = D[type]; if (!d) return '';
    if (type === 'commander' && SKINSTY[lk.skin]) return 'skin-' + lk.skin;
    if (d.kind === 'building' && d.makes && SKINSTY[lk.skin || lk.emblem]) return 'fac-' + (lk.skin || lk.emblem);
    if (PAINTSTY[lk.paint]) return 'paint-' + lk.paint;
    return '';
  }
  function lookSprite(type, team, part, lk) {
    const base = sprite(type, team, part);
    const st = lookStyle(type, lk); if (!st || part === 'shadow') return base;
    const key = type + '|' + team + '|' + part + '|' + st; let c = cache.get(key); if (c) return c;
    try { c = styleSprite(base, team, st, part); } catch (e) { c = base; }
    c.s = base.s; cache.set(key, c); return c;
  }
  // factory emblem: big, beveled, skin-coloured
  function crestFx(c, x, y, id, s) {
    if (!SKINSTY[id]) return;
    const r = Math.max(7, (s || 30) * .2);
    const cols = id === 'gold' ? ['#fff3b0', '#ffd452', '#a8700f'] : id === 'chrome' ? ['#ffffff', '#cbd5e1', '#64748b'] : ['#9a6a48', '#5a3c28', '#2a1c12'];
    c.save(); c.translate(x, y);
    if (id !== 'scarred') { const gl = c.createRadialGradient(0, 0, 0, 0, 0, r * 2); gl.addColorStop(0, id === 'gold' ? 'rgba(255,212,82,.55)' : 'rgba(255,255,255,.45)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gl; c.fillRect(-r * 2, -r * 2, r * 4, r * 4); }
    c.beginPath(); c.moveTo(0, -r); c.lineTo(r * .85, 0); c.lineTo(0, r); c.lineTo(-r * .85, 0); c.closePath();
    c.fillStyle = metalGrad(c, -r, -r, r, r, cols); c.fill();
    c.lineWidth = Math.max(1.2, r * .16); c.strokeStyle = '#0a0a0a'; c.stroke();
    c.beginPath(); c.moveTo(0, -r * .55); c.lineTo(r * .45, 0); c.lineTo(0, r * .55); c.lineTo(-r * .45, 0); c.closePath();
    c.lineWidth = Math.max(1, r * .1); c.strokeStyle = id === 'scarred' ? '#ff7a1a' : 'rgba(255,255,255,.85)'; c.stroke();
    if (id === 'scarred') { c.strokeStyle = '#ff7a1a'; c.lineWidth = Math.max(1, r * .1); c.beginPath(); c.moveTo(-r * .3, -r * .7); c.lineTo(r * .05, -r * .1); c.lineTo(-r * .1, r * .3); c.lineTo(r * .25, r * .75); c.stroke(); }
    else { c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.moveTo(-r * .15, -r * .75); c.lineTo(r * .2, -r * .3); c.lineTo(-r * .1, -r * .25); c.closePath(); c.fill(); }
    c.restore();
  }
  // weapon trails: bloom + mid + white-hot core, with skin-specific silhouettes
  const TRAILC = { crimson: { glow: 'rgba(255,24,40,1)', mid: 'rgba(255,70,80,1)', core: '#fff2f2' }, electric: { glow: 'rgba(40,140,255,1)', mid: 'rgba(120,205,255,1)', core: '#f4fbff' }, emerald: { glow: 'rgba(10,220,110,1)', mid: 'rgba(80,255,170,1)', core: '#f2fff8' } };
  function beamFx(c, x1, y1, x2, y2, id, a, sv, sc) {
    const col = TRAILC[id]; if (!col) return; sc = sc || 1; a = a == null ? 1 : a;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    const R0 = sv || 7;
    const path = (off) => { c.beginPath(); c.moveTo(x1 + nx * off, y1 + ny * off); if (id === 'electric') { const R = rng(R0); const n = Math.max(5, Math.round(len / (9 * sc))); for (let i = 1; i < n; i++) { const t = i / n, o = (R() - .5) * Math.min(16 * sc, len * .14); c.lineTo(x1 + (x2 - x1) * t + nx * o, y1 + (y2 - y1) * t + ny * o); } } c.lineTo(x2 + nx * off, y2 + ny * off); };
    const W = (id === 'emerald' ? 1.45 : 1) * sc;
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    const offs = id === 'crimson' ? [-2.2 * sc, 2.2 * sc] : [0];
    for (const off of offs) {
      c.globalAlpha = a * .3; c.strokeStyle = col.glow; c.lineWidth = 12 * W; path(off); c.stroke();
      c.globalAlpha = a * .75; c.strokeStyle = col.mid; c.lineWidth = 4.5 * W; path(off); c.stroke();
      c.globalAlpha = a; c.strokeStyle = col.core; c.lineWidth = 1.7 * W; path(off); c.stroke();
    }
    if (id === 'emerald') { c.fillStyle = col.mid; for (let i = 1; i < 6; i++) { const t = i / 6; c.globalAlpha = a * .8; c.beginPath(); c.arc(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 3.2 * W, 0, 7); c.fill(); } }
    const fl = (x, y, r) => { const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col.core); gr.addColorStop(.35, col.mid); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = a; c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2); };
    fl(x2, y2, 11 * W); fl(x1, y1, 6 * W);
    c.restore();
  }
  // explosion packs: illustration used by the Armory (the battlefield uses the same palette as particles)
  const NUKEC = { plasma: { core: '#f0f8ff', a: '120,190,255', b: '40,90,255' }, emp: { core: '#f2fff4', a: '110,255,150', b: '20,200,90' }, classic: { core: '#fff6c8', a: '255,170,50', b: '230,70,20' } };
  function nukePreview(c, x, y, R, id) {
    const p = NUKEC[id] || NUKEC.classic, rr = rng(R * 13 + id.length);
    c.save(); c.globalCompositeOperation = 'lighter';
    const gl = c.createRadialGradient(x, y, 0, x, y, R * 1.6); gl.addColorStop(0, 'rgba(' + p.a + ',.9)'); gl.addColorStop(.4, 'rgba(' + p.b + ',.45)'); gl.addColorStop(1, 'rgba(' + p.b + ',0)'); c.fillStyle = gl; c.fillRect(x - R * 1.6, y - R * 1.6, R * 3.2, R * 3.2);
    for (let i = 0; i < 4; i++) { c.globalAlpha = .9 - i * .18; c.strokeStyle = 'rgba(' + (i % 2 ? p.b : p.a) + ',1)'; c.lineWidth = R * (.09 - i * .015); c.beginPath(); c.ellipse(x, y, R * (.45 + i * .3), R * (.3 + i * .2), 0, 0, 7); c.stroke(); }
    c.globalAlpha = 1;
    if (id === 'emp' || id === 'plasma') { c.strokeStyle = id === 'emp' ? 'rgba(190,255,210,.95)' : 'rgba(190,225,255,.95)'; c.lineWidth = Math.max(1.2, R * .035); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + rr(); let px = x, py = y; c.beginPath(); c.moveTo(px, py); for (let j = 1; j <= 4; j++) { px = x + Math.cos(a + (rr() - .5) * .5) * R * j * .32; py = y + Math.sin(a + (rr() - .5) * .5) * R * j * .21; c.lineTo(px, py); } c.stroke(); } }
    const core = c.createRadialGradient(x, y, 0, x, y, R * .42); core.addColorStop(0, '#ffffff'); core.addColorStop(.4, p.core); core.addColorStop(1, 'rgba(' + p.a + ',0)'); c.fillStyle = core; c.beginPath(); c.arc(x, y, R * .42, 0, 7); c.fill();
    c.restore();
    if (id === 'classic') { c.save(); const st = c.createLinearGradient(0, y - R * 1.1, 0, y); st.addColorStop(0, '#ffb347'); st.addColorStop(1, '#7a2d10'); c.fillStyle = st; c.fillRect(x - R * .12, y - R * 1.0, R * .24, R * 1.0); const cap = c.createRadialGradient(x, y - R * 1.05, 0, x, y - R * 1.05, R * .7); cap.addColorStop(0, '#fff3b0'); cap.addColorStop(.35, '#ffa030'); cap.addColorStop(.75, '#c2401a'); cap.addColorStop(1, 'rgba(60,20,10,0)'); c.fillStyle = cap; c.beginPath(); c.ellipse(x, y - R * 1.05, R * .75, R * .42, 0, 0, 7); c.fill(); c.restore(); }
    c.fillStyle = 'rgba(' + p.a + ',.95)'; for (let i = 0; i < 14; i++) { const a = rr() * 6.283, d = R * (.9 + rr() * .5); c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * .66, Math.max(1.5, R * .05), Math.max(1.5, R * .05)); }
  }
  // map themes: a full atmosphere layer (tint, terrain detail, contours), drawn over the battlefield and in the Armory
  const themeCache = {};
  function themeLayer(id) {
    if (themeCache[id] !== undefined) return themeCache[id];
    if (!({ tundra: 1, volcanic: 1, canyon: 1, night: 1 })[id]) return (themeCache[id] = null);
    const S2 = 512, cv = mk(S2, S2), g = cv.getContext('2d'), R = rng(id.length * 7919 + 3);
    if (id === 'tundra') {
      g.fillStyle = 'rgba(185,215,245,.34)'; g.fillRect(0, 0, S2, S2);
      for (let i = 0; i < 70; i++) { const x = R() * S2, y = R() * S2, r = 14 + R() * 46; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(250,253,255,.55)'); gr.addColorStop(1, 'rgba(250,253,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
      g.strokeStyle = 'rgba(225,242,255,.55)'; g.lineWidth = 1.2; for (let i = 0; i < 26; i++) crack(g, R() * S2, R() * S2, 30 + R() * 50, R, R() * 6.28);
    } else if (id === 'volcanic') {
      g.fillStyle = 'rgba(70,18,8,.40)'; g.fillRect(0, 0, S2, S2);
      for (let i = 0; i < 60; i++) { const x = R() * S2, y = R() * S2, r = 12 + R() * 40; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(22,18,16,.55)'); gr.addColorStop(1, 'rgba(22,18,16,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
      g.lineCap = 'round'; for (let i = 0; i < 22; i++) { const x = R() * S2, y = R() * S2, l = 30 + R() * 60, a = R() * 6.28, s = R() * 1e6 | 0; g.strokeStyle = 'rgba(255,90,20,.35)'; g.lineWidth = 5; crack(g, x, y, l, rng(s), a); g.strokeStyle = 'rgba(255,160,60,.85)'; g.lineWidth = 1.6; crack(g, x, y, l, rng(s), a); }
    } else if (id === 'canyon') {
      g.fillStyle = 'rgba(160,64,24,.30)'; g.fillRect(0, 0, S2, S2);
      for (let k = 0; k < 22; k++) { const y0 = k * S2 / 22, ph = R() * 6.28, amp = 6 + R() * 12; g.strokeStyle = k % 2 ? 'rgba(95,30,10,.38)' : 'rgba(255,190,130,.22)'; g.lineWidth = k % 3 ? 1.4 : 3; g.beginPath(); for (let x = 0; x <= S2; x += 8) { const y = y0 + Math.sin(x / 50 + ph) * amp + Math.sin(x / 17 + ph * 2) * 2; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(120,40,16,.30)'; blob(g, R() * S2, R() * S2, 20 + R() * 30, R, 7); }
    } else if (id === 'night') {
      g.fillStyle = 'rgba(2,6,24,.58)'; g.fillRect(0, 0, S2, S2);
      for (let i = 0; i < 26; i++) { const x = R() * S2, y = R() * S2, r = 30 + R() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(70,110,200,.16)'); gr.addColorStop(1, 'rgba(70,110,200,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    }
    return (themeCache[id] = cv);
  }
  function explosion(x, y, s, water) {
    if (water) { for (let i = 0; i < 10; i++) emit('water', x, y, { vx: (Math.random() - .5) * 2, vy: (Math.random() - .5) * 2, max: 30, size: s * .3, grow: .5 }); P.push({ kind: 'ring', x, y, life: 0, max: 30, size: s * .3, grow: s * .04, a: .8 }); return; }
    emit('fire', x, y, { max: 14, size: s * .6, grow: s * .03 });
    for (let i = 0; i < Math.min(14, 4 + s / 6); i++) { const a = Math.random() * 6.28, v = Math.random() * s * .06; emit('fire', x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: 12 + Math.random() * 10, size: s * .25, grow: .4 }); }
    for (let i = 0; i < Math.min(16, 3 + s / 5); i++) { const a = Math.random() * 6.28, v = Math.random() * s * .03; emit('smoke', x, y, { vx: Math.cos(a) * v + .3, vy: Math.sin(a) * v - .3, max: 60 + Math.random() * 60, size: s * .25, grow: .35, a: .9, delay: 6 }); }
    for (let i = 0; i < Math.min(12, s / 4); i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * s * .08; P.push({ kind: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 20 + Math.random() * 20, size: 1 + Math.random() * 2, a: 1 }); }
    P.push({ kind: 'ring', x, y, life: 0, max: 14, size: s * .2, grow: s * .06, a: .5 });
  }
  function stepParticles() {
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; if (p.delay > 0) { p.delay--; continue; } p.life++; p.x += p.vx || 0; p.y += p.vy || 0; if (p.kind === 'smoke' || p.kind === 'dark' || p.kind === 'steam') { p.vx *= .97; p.vy = (p.vy || 0) * .97 - .02; p.x += .15; } if (p.kind === 'debris') { p.vx *= .93; p.vy *= .93; } p.size += p.grow || 0; if (p.life >= p.max) P.splice(i, 1); }
  }
  function drawParticles(c) {
    for (const p of P) {
      if (p.delay > 0) continue; const k = p.life / p.max;
      if (p.kind === 'ring') { c.strokeStyle = p.col || `rgba(255,240,210,${p.a * (1 - k)})`; if (p.col) c.globalAlpha = p.a * (1 - k); c.lineWidth = p.col ? 4 : 2; c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.stroke(); c.globalAlpha = 1; continue; }
      if (p.kind === 'debris') { c.fillStyle = `rgba(40,30,20,${1 - k})`; c.fillRect(p.x, p.y, p.size, p.size); continue; }
      if (p.kind === 'beam' && p.trail) { beamFx(c, p.x, p.y, p.x2, p.y2, p.trail, 1 - k, p.seed, 1); continue; }
      if (p.kind === 'flare') { const al = Math.max(0, p.a * (1 - k)), sz = Math.max(1, p.size); c.globalCompositeOperation = 'lighter'; const gr = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, sz); gr.addColorStop(0, 'rgba(255,255,255,' + al + ')'); gr.addColorStop(.3, 'rgba(' + p.col + ',' + al * .85 + ')'); gr.addColorStop(1, 'rgba(' + p.col + ',0)'); c.fillStyle = gr; c.fillRect(p.x - sz, p.y - sz, sz * 2, sz * 2); c.globalCompositeOperation = 'source-over'; continue; }
      if (p.kind === 'beam') { c.globalCompositeOperation = 'lighter'; c.strokeStyle = p.col; c.globalAlpha = 1 - k; c.lineWidth = p.size; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x2, p.y2); c.stroke(); c.lineWidth = p.size * .35; c.strokeStyle = '#fff'; c.stroke(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; continue; }
      if (p.add) c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.max(0, p.a * (p.add ? 1 - k : (k < .15 ? k / .15 : 1 - (k - .15) / .85)));
      const img = puff(p.kind); c.drawImage(img, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      c.globalAlpha = 1; if (p.add) c.globalCompositeOperation = 'source-over';
    }
  }
  const BEAMC = { laser: 'rgba(255,70,60,.9)' };
  const TRAIL = { crimson: 'rgba(255,42,48,.95)', electric: 'rgba(70,170,255,.95)', emerald: 'rgba(40,230,140,.95)' };
  function lookOf(S, o) { const p = S && S.players && S.players[o]; return (p && p.look) || null; }
  function trailCol(S, o, fallback) { const id = lookOf(S, o) && lookOf(S, o).trail; return TRAIL[id] || fallback; }
  function nukeStyle(S, o) { const id = lookOf(S, o) && lookOf(S, o).nuke; return id === 'plasma' || id === 'emp' || id === 'classic' ? id : 'classic'; }
  let lastFx = 0, flash = 0;
  function processFx(S, me, vis, audio, cam) {
    for (const f of S.fx) {
      if (f.t <= lastFx) continue;
      const seen = !vis || vis(f.x, f.y);
      if (f.k === 'shot') {
        if (!seen) continue;
        if (f.w === 'laser') { const tr = lookOf(S, f.o) && lookOf(S, f.o).trail; if (TRAILC[tr]) P.push({ kind: 'beam', x: f.x, y: f.y, x2: f.x2, y2: f.y2, life: 0, max: 9, size: 2.2, trail: tr, seed: (Math.random() * 1e6) | 0 }); else P.push({ kind: 'beam', x: f.x, y: f.y, x2: f.x2, y2: f.y2, life: 0, max: 5, size: 2.2, col: trailCol(S, f.o, f.o === me ? 'rgba(90,200,255,.9)' : 'rgba(255,80,60,.9)') }); }
        else if (f.w === 'cannon' || f.w === 'plasma') { emit('spark', f.x, f.y, { max: 5, size: f.w === 'plasma' ? 14 : 9, grow: -1 }); emit('smoke', f.x, f.y, { max: 30, size: 4, grow: .3, a: .5 }); }
        else if (f.w === 'rocket' || f.w === 'aa') emit('smoke', f.x, f.y, { max: 25, size: 5, grow: .3, a: .6 });
        audio && audio.weapon(f.w, f.x, f.y);
      } else if (f.k === 'hit') {
        if (seen) { if (f.water && f.w !== 'laser') explosion(f.x, f.y, (f.aoe || 14) * 1.2, true); else if (f.w === 'laser') emit('spark', f.x, f.y, { max: 6, size: 6, grow: -.5 }); else { explosion(f.x, f.y, Math.max(16, (f.aoe || 0) * 1.5)); if (f.aoe > 20) bakeScorch(f.x, f.y, f.aoe * 1.1); } }
        if (seen && f.w !== 'laser') audio && audio.boom(f.aoe > 40 ? 1 : 0, f.x, f.y);
      } else if (f.k === 'boom') {
        explosion(f.x, f.y, f.s, f.water);
        if (!f.water && f.cls !== 'air') { bakeScorch(f.x, f.y, f.s * .7); }
        else if (f.cls === 'air' && !f.water) bakeScorch(f.x, f.y, f.s * .5);
        for (let i = 0; i < 3; i++) emit('dark', f.x + (Math.random() - .5) * f.s * .3, f.y, { vx: .2, vy: -.4, max: 120 + Math.random() * 80, size: f.s * .2, grow: .25, a: .8, delay: 10 + i * 8 });
        audio && audio.boom(f.type === 'commander' ? 3 : f.s > 60 ? 2 : 1, f.x, f.y);
      } else if (f.k === 'nukeboom' || f.k === 'cmdnuke') {
        const st = nukeStyle(S, f.o), big = f.k === 'cmdnuke';
        const ring = st === 'plasma' ? 'rgba(90,170,255,.9)' : st === 'emp' ? 'rgba(90,255,140,.9)' : 'rgba(255,150,40,.9)';
        flash = st === 'emp' ? 0.45 : 1;
        explosion(f.x, f.y, big ? 520 : 600);
        bakeScorch(f.x, f.y, big ? 400 : 460);
        for (let i = 0; i < (big ? 5 : 4); i++) P.push({ kind: 'ring', x: f.x, y: f.y, life: 0, max: 28 + i * 6, size: 40 + i * 30, grow: big ? 18 : 14, a: 0.85, col: ring, delay: i * 3 });
        { const pc = NUKEC[st] || NUKEC.classic;
          P.push({ kind: 'flare', x: f.x, y: f.y, life: 0, max: 46, size: big ? 260 : 300, grow: 5, a: 1, col: pc.a });
          P.push({ kind: 'flare', x: f.x, y: f.y, life: 0, max: 20, size: 110, grow: 8, a: 1, col: '255,255,255' });
          for (let i = 0; i < 3; i++) P.push({ kind: 'ring', x: f.x, y: f.y, life: 0, max: 34 + i * 8, size: 30 + i * 20, grow: 20 + i * 3, a: 0.9, col: 'rgba(' + (i % 2 ? pc.b : pc.a) + ',.95)', delay: 2 + i * 4 });
          if (st !== 'classic') for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + Math.random() * .4, L = 180 + Math.random() * 180; P.push({ kind: 'beam', x: f.x, y: f.y, x2: f.x + Math.cos(a) * L, y2: f.y + Math.sin(a) * L, life: 0, max: 16, size: 3.2, col: 'rgba(' + pc.a + ',.95)', delay: i % 4 }); }
          for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283, v = 3 + Math.random() * 6; P.push({ kind: 'flare', x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 30 + Math.random() * 20, size: 16, grow: -.25, a: 1, col: pc.a }); }
        }
        if (st === 'classic') { for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28; emit('fire', f.x, f.y, { vx: Math.cos(a) * 1.2, vy: Math.sin(a) * 1.2 - 1.4, max: 50, size: 80, grow: 1.2 }); } }
        audio && audio.boom(4, f.x, f.y);
      }
      else if (f.k === 'intercept') { explosion(f.x, f.y, 120); P.push({ kind: 'beam', x: f.x2, y: f.y2, x2: f.x, y2: f.y, life: 0, max: 12, size: 3, col: 'rgba(120,255,160,.9)' }); audio && audio.boom(2, f.x, f.y); }
      else if (f.k === 'overload') { P.push({ kind: 'beam', x: f.x, y: f.y, x2: f.x2, y2: f.y2, life: 0, max: 8, size: 5, col: 'rgba(255,230,140,1)' }); explosion(f.x2, f.y2, 36); emit('spark', f.x2, f.y2, { max: 10, size: 16, grow: -1 }); audio && audio.boom(2, f.x2, f.y2); }
      else if (f.k === 'built' && f.o === me) audio && audio.ui('built');
      else if (f.k === 'unit' && f.o === me) audio && audio.ui('unit');
      else if (f.k === 'launch') audio && audio.alert('launch');
    }
    lastFx = S.tick;
  }
  function resetFx() { lastFx = 0; P.length = 0; }

  // ---------- world ----------
  const _drawL = { b: [], g: [], s: [], a: [] };
  function draw(c, S, cam, vw, vh, alpha, opt) {
    const T = S.tick + alpha, me = opt.me;
    const ox = opt.ox != null ? opt.ox : vw / 2, oy = opt.oy != null ? opt.oy : vh / 2;
    c.save(); c.translate(ox, oy); c.scale(cam.z, cam.z); c.translate(-cam.x, -cam.y);
    const x0 = cam.x - ox / cam.z - 120, x1 = cam.x + (vw - ox) / cam.z + 120, y0 = cam.y - oy / cam.z - 120, y1 = cam.y + (vh - oy) / cam.z + 120;
    c.imageSmoothingEnabled = true;
    if (terrain) c.drawImage(terrain, 0, 0, S.W, S.H);
    if (cam.z > Math.max(0.55, TSC * 1.35) && paintType) {
      c.imageSmoothingEnabled = cam.z < 0.95;
      for (const t of hiTiles.values()) {
        if (t.wx > x1 || t.wy > y1 || t.wx + TILE_WORLD < x0 || t.wy + TILE_WORLD < y0) continue;
        c.drawImage(t.c, t.wx - 0.5, t.wy - 0.5, TILE_WORLD + 1, TILE_WORLD + 1);
      }
      c.imageSmoothingEnabled = true;
    }
    if (lavaMask && S.map.theme === 'lava') { c.globalCompositeOperation = 'lighter'; c.globalAlpha = .25 + .15 * Math.sin(T / 20); c.drawImage(lavaMask, 0, 0, S.W, S.H); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    const theme = opt.theme || S.mapTheme || '';
    { const tl = themeLayer(theme); if (tl) c.drawImage(tl, 0, 0, S.W, S.H); }
    const inView = (x, y) => x > x0 && x < x1 && y > y0 && y < y1;
    const strategic = cam.z < 0.3;
    // Strategic (zoomed-out) markers: a clear shape per unit class at a fixed minimum on-screen size,
    // so units never shrink to unreadable specks. Commander = big diamond, air = arrow, ships = hull,
    // vehicles = rounded square, bots = circle, buildings = squares sized by footprint.
    const zz = Math.max(0.05, cam.z);
    const dotR = (r, minPx) => Math.max(r, (minPx || 7) / zz);
    const mark = (x, y, r, team, shape, hd) => {
      const rad = dotR(r, shape === 'diamond' ? 12 : shape === 'sq' ? 6 : r >= 17 ? 9 : 7.5);
      c.beginPath();
      if (shape === 'diamond') { c.moveTo(x, y - rad); c.lineTo(x + rad * 0.85, y); c.lineTo(x, y + rad); c.lineTo(x - rad * 0.85, y); c.closePath(); }
      else if (shape === 'sq') { c.rect(x - rad, y - rad, rad * 2, rad * 2); }
      else if (shape === 'air') { const a = hd || 0, ca = Math.cos(a), sa = Math.sin(a); const P = (fx, fy) => c.lineTo(x + (fx * ca - fy * sa) * rad, y + (fx * sa + fy * ca) * rad); c.moveTo(x + ca * rad * 1.25, y + sa * rad * 1.25); P(-0.8, 0.95); P(-0.35, 0); P(-0.8, -0.95); c.closePath(); }
      else if (shape === 'ship') { const a = hd || 0, ca = Math.cos(a), sa = Math.sin(a); const P = (fx, fy, m) => c[m || 'lineTo'](x + (fx * ca - fy * sa) * rad, y + (fx * sa + fy * ca) * rad); P(1.35, 0, 'moveTo'); P(0.5, 0.7); P(-1.1, 0.7); P(-1.1, -0.7); P(0.5, -0.7); c.closePath(); }
      else if (shape === 'veh') { const q = rad * 0.9; c.rect(x - q, y - q, q * 2, q * 2); }
      else c.arc(x, y, rad, 0, 7);
      c.fillStyle = team; c.fill();
      c.lineWidth = Math.max(1.25, 1.8 / zz); c.strokeStyle = 'rgba(0,0,0,.9)'; c.stroke();
      if (shape === 'veh' || shape === 'circ') { const a = hd || 0; c.lineWidth = Math.max(1, 2 / zz); c.strokeStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * rad * 0.95, y + Math.sin(a) * rad * 0.95); c.stroke(); }
      if (theme === 'night') { c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,214,140,.45)'; c.beginPath(); c.arc(x, y, rad * 1.7, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; }
    };
    const pos = e => [e.px + (e.x - e.px) * alpha, e.py + (e.y - e.py) * alpha];
    drawFeats(c, S, inView, cam.z);
    if (cam.z < 0.72 && S.spots) {
      const rad = Math.max(8, 7 / Math.max(0.08, cam.z));
      for (const s of S.spots) {
        if (!inView(s.x, s.y)) continue;
        c.beginPath(); c.arc(s.x, s.y, rad, 0, 7); c.fillStyle = '#e6c85a'; c.fill();
        c.lineWidth = Math.max(1.2, 1.6 / cam.z); c.strokeStyle = '#1c1408'; c.stroke();
      }
    }
    const L = _drawL; L.b.length = 0; L.g.length = 0; L.s.length = 0; L.a.length = 0;
    for (const e of S.ents) {
      if (e.carried) continue; const [x, y] = pos(e); if (!inView(x, y)) continue;
      const v = opt.visible(e); if (!v) continue; if (v === 'blip') { L.a.push([e, x, y, 'blip']); continue; }
      (e.kind === 'building' ? L.b : e.cls === 'air' ? L.a : e.cls === 'sub' ? L.s : L.g).push([e, x, y]);
    }
    // vents steam
    if (!strategic && !opt.loQual && Math.random() < .3) for (const v of S.vents) if (inView(v.x, v.y) && Math.random() < .08) emit('steam', v.x, v.y, { vx: .2, vy: -.3, max: 80, size: 8, grow: .3, a: .6 });
    // subs (under water)
    for (const [e, x, y] of L.s) {
      const team = opt.color(e.owner);
      if (strategic) { mark(x, y, D[e.type].r, team, 'ship', e.hd); continue; }
      blit(c, sprite(e.type, team, 'body'), x, y, e.hd, .45);
    }
    // buildings
    for (const [e, x, y] of L.b) {
      const d = D[e.type], art = artOf(e.type), s = d.fp * 20, team = opt.color(e.owner);
      const lk = lookOf(S, e.owner);
      if (strategic) { mark(x, y, Math.max(8, s * 0.35), team, 'sq'); continue; }
      if (e.done) blit(c, sprite(e.type, team, 'shadow'), x + 5, y + 7, 0, .35);
      if (!e.done) {
        c.globalAlpha = .25 + .55 * e.prog; blit(c, sprite(e.type, team, 'body'), x, y, 0); c.globalAlpha = 1;
        c.strokeStyle = 'rgba(110,255,150,.5)'; c.lineWidth = 1; const n = d.fp * 2; c.beginPath(); for (let i = 0; i <= n; i++) { c.moveTo(x - s + i * s * 2 / n, y - s); c.lineTo(x - s + i * s * 2 / n, y + s); c.moveTo(x - s, y - s + i * s * 2 / n); c.lineTo(x + s, y - s + i * s * 2 / n); } c.stroke();
        c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x - s * .8, y + s + 3, s * 1.6, 4); c.fillStyle = '#7dff9a'; c.fillRect(x - s * .8, y + s + 3, s * 1.6 * e.prog, 4);
        continue;
      }
      blit(c, lookSprite(e.type, team, 'body', lk), x, y, 0);
      if (lk && d.makes) crestFx(c, x, y - s * 0.15, lk.emblem || lk.skin, s);
      if (art.dyn) { c.save(); c.translate(x, y); art.dyn(c, e, s, T, S); c.restore(); }
      if (art.turret) blit(c, lookSprite(e.type, team, 'turret', lk), x, y, e.aim);
      if (art.fac && e.queue && e.queue.length && Math.random() < .5) { const a = Math.random() * 6.28; emit('nano', x + Math.cos(a) * s * .3, y + s * .3 + Math.sin(a) * s * .2, { max: 10, size: 3, grow: -.1 }); }
      if (e.type === 'geo' && Math.random() < .12) emit('steam', x + s * .1, y, { vx: .2, vy: -.4, max: 90, size: 10, grow: .35, a: .55 });
      if (e.hp < e.maxhp * .4 && Math.random() < .15) emit('dark', x + (Math.random() - .5) * s, y, { vx: .2, vy: -.4, max: 90, size: 8, grow: .3, a: .6 });
    }
    // ground units
    const dist = opt.walk;
    for (const [e, x, y] of L.g.sort((a, b) => a[2] - b[2])) {
      const d = D[e.type], art = artOf(e.type), team = opt.color(e.owner), hd = e.hd;
      const lk = lookOf(S, e.owner);
      if (strategic) { mark(x, y, d.r, team, e.type === 'commander' ? 'diamond' : (d.cls === 'ship' || d.cls === 'sub') ? 'ship' : d.cls === 'veh' || d.cls === 'hover' ? 'veh' : 'circ', art.bot ? e.aim : hd); continue; }
      // mid zoom: small units are drawn a little larger so they stay readable (never below ~14 px across)
      const usc = Math.min(2.4, Math.max(1, 7 / (d.r * zz)));
      if (usc > 1.01) { c.save(); c.translate(x, y); c.scale(usc, usc); c.translate(-x, -y); }
      const moved = Math.hypot(e.x - e.px, e.y - e.py) > .2;
      blit(c, sprite(e.type, team, 'shadow'), x + 3, y + 4, hd, .35);
      if (art.legs) { c.save(); c.translate(x, y); c.rotate(hd); drawLegs(c, d.r * UV, (dist[e.id] = (dist[e.id] || 0) + (moved ? .25 : 0))); c.restore(); }
      if (art.hover && Math.random() < .3 && moved) emit(Sim.isWater(S, x, y) ? 'water' : 'smoke', x - Math.cos(hd) * d.r, y - Math.sin(hd) * d.r, { max: 20, size: d.r * .4, grow: .3, a: .4 });
      if (moved && (art.treads || (!art.legs && !art.hover && !art.ship && e.type !== 'commander')) && S.tick % 3 === 0) bakeTread(x, y, hd, d.r * .8);
      if (art.ship && moved && Math.random() < .5) emit('water', x - Math.cos(hd) * d.r, y - Math.sin(hd) * d.r, { max: 30, size: d.r * .25, grow: .25, a: .5 });
      blit(c, lookSprite(e.type, team, 'body', lk), x, y, art.bot ? e.aim : hd);
      if (e.type === 'commander' && lk && lk.skin) skinRing(c, x, y, d.r + 4, lk.skin);
      if (theme === 'night') { c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,220,150,.22)'; c.beginPath(); c.arc(x, y, d.r * 1.6, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; }
      if (cam.z < .7) {
        const rr = d.r * UV + 3;
        c.lineWidth = 3 / cam.z; c.strokeStyle = 'rgba(0,0,0,.85)'; c.beginPath(); c.arc(x, y, rr, 0, 7); c.stroke();
        c.lineWidth = 2 / cam.z; c.strokeStyle = team; c.globalAlpha = .95; c.beginPath(); c.arc(x, y, rr, 0, 7); c.stroke(); c.globalAlpha = 1;
      }
      if (art.turret) { const tx = (art.tx || 0) * d.r * UV; blit(c, lookSprite(e.type, team, 'turret', lk), x + Math.cos(hd) * tx, y + Math.sin(hd) * tx, e.aim); }
      if (usc > 1.01) c.restore();
    }
    // reclaim streams (nanolathe running in reverse: particles flow back into the builder)
    if (!strategic) for (const e of S.ents) if (e.rcx && opt.visible(e) === true) {
      const [x, y] = pos(e); if (!inView(x, y)) continue;
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) { const tx = e.rcx + (Math.random() - .5) * 18, ty = e.rcy + (Math.random() - .5) * 18; const gr = c.createLinearGradient(tx, ty, x, y); gr.addColorStop(0, 'rgba(255,200,90,.7)'); gr.addColorStop(1, 'rgba(255,160,60,0)'); c.strokeStyle = gr; c.lineWidth = 2.2; c.beginPath(); c.moveTo(tx, ty); c.lineTo(x, y); c.stroke(); }
      c.globalCompositeOperation = 'source-over';
      if (Math.random() < .4) emit('spark', e.rcx + (Math.random() - .5) * 16, e.rcy + (Math.random() - .5) * 16, { vx: (x - e.rcx) * .03, vy: (y - e.rcy) * .03, max: 14, size: 3, grow: -.1 });
    }
    // nanolathe streams
    for (const e of S.ents) if (e.nano && opt.visible(e) === true) {
      const t = S.byId.get(e.nano); if (!t) continue; const [x, y] = pos(e); if (!inView(x, y)) continue;
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const tx = t.x + (Math.random() - .5) * t.r, ty = t.y + (Math.random() - .5) * t.r; const gr = c.createLinearGradient(x, y, tx, ty); gr.addColorStop(0, 'rgba(120,255,160,.7)'); gr.addColorStop(1, 'rgba(60,255,120,0)'); c.strokeStyle = gr; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x + Math.cos(e.aim) * e.r, y + Math.sin(e.aim) * e.r); c.lineTo(tx, ty); c.stroke(); }
      c.globalCompositeOperation = 'source-over';
      if (Math.random() < .5) emit('nano', t.x + (Math.random() - .5) * t.r, t.y + (Math.random() - .5) * t.r, { max: 12, size: 4, grow: -.2 });
    }
    // capture beam (gold, distinct from the green nanolathe)
    for (const e of S.ents) if (e.capBeam && opt.visible(e) === true) {
      const t = S.byId.get(e.capBeam); if (!t) continue; const [x, y] = pos(e); if (!inView(x, y)) continue;
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const tx = t.x + (Math.random() - .5) * t.r, ty = t.y + (Math.random() - .5) * t.r; const gr = c.createLinearGradient(x, y, tx, ty); gr.addColorStop(0, 'rgba(255,210,90,.85)'); gr.addColorStop(1, 'rgba(255,140,40,0)'); c.strokeStyle = gr; c.lineWidth = 2.8; c.beginPath(); c.moveTo(x + Math.cos(e.hd) * e.r, y + Math.sin(e.hd) * e.r); c.lineTo(tx, ty); c.stroke(); }
      c.globalCompositeOperation = 'source-over';
    }
    // projectiles
    for (const p of S.proj) {
      if (!inView(p.x, p.y)) continue;
      if (p.k === 'cannon') { c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(p.x, p.y, 2.2, 0, 7); c.fill(); }
      else if (p.k === 'plasma') { c.globalCompositeOperation = 'lighter'; glow(c, p.x, p.y, 10, 'rgba(120,180,255,.9)'); glow(c, p.x, p.y, 4, 'rgba(255,255,255,1)'); c.globalCompositeOperation = 'source-over'; if (Math.random() < .5) emit('fire', p.x, p.y, { max: 8, size: 5, grow: -.3 }); }
      else if (p.k === 'rocket' || p.k === 'aa') { const a = Math.atan2(p.ty - p.y, p.tx - p.x); c.save(); c.translate(p.x, p.y); c.rotate(a); c.fillStyle = p.k === 'aa' ? '#ddd' : '#9a9a8c'; c.fillRect(-5, -1.3, 10, 2.6); c.restore(); emit('fire', p.x - Math.cos(a) * 5, p.y - Math.sin(a) * 5, { max: 4, size: 4, grow: -.5 }); emit('smoke', p.x, p.y, { max: 35, size: 3, grow: .25, a: .45 }); }
      else if (p.k === 'torp' || p.k === 'depth') { c.fillStyle = 'rgba(20,30,30,.7)'; c.beginPath(); c.arc(p.x, p.y, 2.5, 0, 7); c.fill(); if (Math.random() < .5) emit('water', p.x, p.y, { max: 20, size: 3, grow: .1, a: .5 }); }
      else if (p.k === 'bomb') { c.fillStyle = '#222'; c.beginPath(); c.arc(p.x, p.y, 3 + p.t * .1, 0, 7); c.fill(); }
      else if (p.k === 'nuke') { const a = Math.atan2(p.ty - p.y, p.tx - p.x); c.save(); c.translate(p.x, p.y); c.rotate(a); c.fillStyle = '#ccc'; c.fillRect(-12, -3, 24, 6); c.fillStyle = '#c33'; c.fillRect(8, -3, 4, 6); c.restore(); emit('fire', p.x, p.y, { max: 10, size: 10, grow: -.3 }); emit('smoke', p.x, p.y, { max: 90, size: 8, grow: .3, a: .7 }); }
    }
    // air
    for (const [e, x, y, blip] of L.a) {
      if (blip) continue; // radar blips are drawn above the shroud
      const d = D[e.type], art = artOf(e.type), team = opt.color(e.owner), hd = e.hd;
      const lk = lookOf(S, e.owner);
      if (strategic) { mark(x, y, d.r, team, 'air', hd); continue; }
      const asc = Math.min(2.4, Math.max(1, 7 / (d.r * zz)));
      if (asc > 1.01) { c.save(); c.translate(x, y); c.scale(asc, asc); c.translate(-x, -y); }
      blit(c, sprite(e.type, team, 'shadow'), x + 18, y + 26, hd, .28);
      blit(c, lookSprite(e.type, team, 'body', lk), x, y, hd);
      if (theme === 'night') { c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,220,150,.28)'; c.beginPath(); c.arc(x, y, d.r * 1.8, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; }
      if (art.rotors) { c.save(); c.translate(x, y); c.rotate(hd); for (const [rx, ry, rl] of art.rotors) { c.save(); const R0 = d.r * UV; c.translate(rx * R0, ry * R0); c.fillStyle = 'rgba(30,30,28,.18)'; c.beginPath(); c.arc(0, 0, rl * R0, 0, 7); c.fill(); c.rotate(T * .9); c.fillStyle = 'rgba(40,40,36,.75)'; c.fillRect(-rl * R0, -.8, rl * R0 * 2, 1.6); c.rotate(1.57); c.fillRect(-rl * R0, -.8, rl * R0 * 2, 1.6); c.restore(); } c.restore(); }
      else if (Math.random() < .5) emit('fire', x - Math.cos(hd) * d.r, y - Math.sin(hd) * d.r, { max: 4, size: 3, grow: -.4 });
      if (e.cargo) { const u = S.byId.get(e.cargo); if (u) blit(c, sprite(u.type, team, 'body'), x, y + 4, hd, .9); }
      if (asc > 1.01) c.restore();
    }
    stepParticles(); drawParticles(c);
    // overlays: selection, health
    for (const arr of [L.b, L.g, L.a, L.s]) for (const [e, x, y, blip] of arr) {
      if (blip) continue; const sel = opt.sel.has(e.id);
      if (sel) { c.strokeStyle = 'rgba(160,255,190,.9)'; c.lineWidth = 1.4 / cam.z + .4; const r = Math.max(e.r + 5, (e.kind === 'unit' ? 11 : 9) / Math.max(0.05, cam.z)); c.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; c.moveTo(x + Math.cos(a - .3) * r, y + Math.sin(a - .3) * r); c.arc(x, y, r, a - .3, a + .3); } c.stroke(); }
      if ((sel || e.hp < e.maxhp * .98) && (e.done || e.kind === 'unit')) { const w = Math.max(24, e.r * 2), f = Math.max(0, e.hp / e.maxhp), yy = y - e.r - 11; c.fillStyle = 'rgba(0,0,0,.85)'; c.fillRect(x - w / 2 - 1.5, yy - 1.5, w + 3, 8); c.fillStyle = f > .5 ? '#5ee86a' : f > .25 ? '#f0c020' : '#ff3b30'; c.fillRect(x - w / 2, yy, w * f, 5); }
      if (e.kind === 'unit' && e.rank > 0 && cam.z >= 0.2) {
        const n = Math.min(3, e.rank | 0), bar = (sel || e.hp < e.maxhp * .98), yy = y - e.r - (bar ? 20 : 8);
        for (let i = 0; i < n; i++) {
          const bx = x - (n - 1) * 3.5 + i * 7;
          c.beginPath(); c.moveTo(bx, yy - 6); c.lineTo(bx + 4.2, yy); c.lineTo(bx, yy - 2); c.lineTo(bx - 4.2, yy); c.closePath();
          c.fillStyle = '#ffd36a'; c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineWidth = 0.8; c.fill(); c.stroke();
        }
      }
      if (e.cap && e.cap.v > 0) {
        const w = Math.max(24, e.r * 2), yy = y - e.r - 20, f = Math.max(0, Math.min(1, e.cap.v));
        c.fillStyle = 'rgba(0,0,0,.85)'; c.fillRect(x - w / 2 - 1.5, yy - 1.5, w + 3, 6);
        c.fillStyle = '#ffc44a'; c.fillRect(x - w / 2, yy, w * f, 3);
        if (cam.z >= 0.28) {
          c.font = '700 ' + (9 / Math.max(0.45, cam.z)) + 'px -apple-system,BlinkMacSystemFont,sans-serif';
          c.textAlign = 'center'; c.textBaseline = 'bottom';
          c.fillStyle = 'rgba(0,0,0,.7)'; c.fillText('CAPTURING', x + 1, yy - 1);
          c.fillStyle = '#ffe7a8'; c.fillText('CAPTURING', x, yy - 2);
        }
      }
      if (opt.allied && e.owner !== me && opt.allied(e.owner) && cam.z >= 0.2) {
        const rr = e.r + 6, allyY = y - e.r - ((sel || e.hp < e.maxhp * .98) ? 24 : 12);
        c.lineWidth = 2.2 / cam.z; c.strokeStyle = 'rgba(0,0,0,.8)'; c.beginPath(); c.arc(x, y, rr, 0, 7); c.stroke();
        c.lineWidth = 1.6 / cam.z; c.strokeStyle = '#b8ecff'; c.beginPath(); c.arc(x, y, rr, 0, 7); c.stroke();
        if (cam.z >= 0.28 && (e.type === 'commander' || e.kind === 'building' || sel)) {
          const fs = 9 / Math.max(0.4, cam.z);
          c.font = '700 ' + fs + 'px -apple-system,BlinkMacSystemFont,sans-serif';
          c.textAlign = 'center'; c.textBaseline = 'bottom';
          c.fillStyle = 'rgba(0,0,0,.75)'; c.fillText('ALLY', x + 1, allyY + 1);
          c.fillStyle = '#d7f4ff'; c.fillText('ALLY', x, allyY);
        }
      }
    }
    if (opt.fog) { c.imageSmoothingEnabled = true; c.drawImage(opt.fog, 0, 0, S.W, S.H); }
    for (const [e, x, y, blip] of L.a) if (blip) { c.fillStyle = opt.color(e.owner); c.globalAlpha = .7 + .3 * Math.sin(T / 6); c.fillRect(x - 4, y - 4, 8, 8); c.globalAlpha = 1; c.strokeStyle = 'rgba(0,0,0,.6)'; c.strokeRect(x - 4, y - 4, 8, 8); }
    if (opt.after) opt.after(c, T);
    c.restore();
    if (flash > 0) { c.fillStyle = `rgba(255,250,235,${flash})`; c.fillRect(0, 0, vw, vh); flash = Math.max(0, flash - .02); }
  }
  function miniBase(S, size) { const c = mk(size, size), g = c.getContext('2d'); g.drawImage(terrain, 0, 0, size, size); return c; }
  function pumpHiTiles(S, x0, y0, x1, y1, opts) {
    if (!S || !paintType || !curMap) return 0;
    opts = opts || {};
    if (opts.skip) return 0;
    const budget = opts.budgetMs == null ? 5 : opts.budgetMs;
    const deadline = performance.now() + Math.max(1, budget);
    if (hiJob) {
      if (hiTiles.has(hiJob.key)) { hiJob = null; }
      else return continueHiJob(hiJob, deadline) ? 1 : 0;
    }
    const tx0 = Math.floor(x0 / TILE_WORLD), ty0 = Math.floor(y0 / TILE_WORLD);
    const tx1 = Math.floor(x1 / TILE_WORLD), ty1 = Math.floor(y1 / TILE_WORLD);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const key = tx + ',' + ty;
      if (hiTiles.has(key)) continue;
      const px = Math.round(TILE_WORLD * TSC_HI), wx = tx * TILE_WORLD, wy = ty * TILE_WORLD;
      const c = mk(px, px), g = c.getContext('2d');
      hiJob = { key, tx, ty, wx, wy, c, g, img: g.createImageData(px, px), row: 0, px, S };
      return continueHiJob(hiJob, deadline) ? 1 : 0;
    }
    return 0;
  }
  function needHiTiles(z) { return z > Math.max(0.55, TSC * 1.35); }
  function cacheStats() { return { sprites: cache.size, feats: fcache.size, terrainW: terrain ? terrain.width : 0, terrainH: terrain ? terrain.height : 0, baked: bakedIds.size, tsc: TSC, tscHi: TSC_HI, hiTiles: hiTiles.size }; }
  return { buildTerrain, releaseTerrain, draw, processFx, resetFx, icon, sprite, blit, ART, lookSprite, lookStyle, crestFx, beamFx, nukePreview, themeLayer, TRAILC, NUKEC, miniBase, get terrain() { return terrain; }, mute, cacheStats, pumpHiTiles, needHiTiles };
})();

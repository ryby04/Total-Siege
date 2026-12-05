'use strict';
/* v7.1.2 UI: dark brown swatch + units, Riveted Heights, updated map list. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8111, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = (p, name) => p.screenshot({ path: path.join(ROOT, 'qa', 'v712-' + name + '.png') });
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };
const BROWN = '#5a3a1e';
const RETIRED = ['ironworld', 'canyon', 'archipelago'];
const KEPT = ['highlands', 'magma', 'arctic', 'crowgate', 'silverrun', 'crownmesa', 'switchback', 'spineshoals', 'windbreak', 'damascus', 'riveted'];

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(800);
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/index.html?v=712&insets=59,0,34,0');
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(400);
  await p.evaluate(() => { const b = document.querySelector('[data-go="sSolo"]'); if (b) b.click(); });
  await p.waitForTimeout(600);

  const lobby = await p.evaluate(() => {
    const cards = [...document.querySelectorAll('#soloMaps .mapc')].map(el => ({
      id: el.dataset.m,
      name: (el.querySelector('b') || {}).textContent,
      desc: (el.querySelector('small') || {}).textContent
    }));
    const sw = [...document.querySelectorAll('#soloCol [data-c]')].map(el => {
      const cs = getComputedStyle(el);
      return { id: el.dataset.c, bg: cs.backgroundColor, on: el.classList.contains('on') };
    });
    return { n: cards.length, cards, sw };
  });
  if (lobby.n !== 11) fail('skirmish lobby should list 11 maps, got ' + lobby.n, srv);
  for (const id of RETIRED) if (lobby.cards.some(c => c.id === id)) fail('retired map still in the list: ' + id, srv);
  for (const id of KEPT) {
    const c = lobby.cards.find(x => x.id === id);
    if (!c) fail('missing lobby card ' + id, srv);
  }
  const steel = lobby.cards.find(c => c.id === 'riveted');
  if (!steel || steel.name !== 'Riveted Heights' || !steel.desc) fail('Riveted Heights card is incomplete: ' + JSON.stringify(steel), srv);

  // Map-list screenshot: scroll so Riveted Heights (last card) is in view, with several others
  await p.evaluate(() => {
    const el = document.querySelector('#soloMaps .mapc[data-m="riveted"]');
    const sc = document.getElementById('sSolo');
    if (el && sc) {
      const r = el.getBoundingClientRect(), s = sc.getBoundingClientRect();
      sc.scrollTop += (r.top - s.top) - 200;
    }
  });
  await p.waitForTimeout(250);
  await shot(p, 'maplist');
  console.log('ok lobby list', lobby.cards.map(c => c.id).join(','));

  // Select brown and screenshot the swatch row
  await p.evaluate(() => { __ts.setSolo({ color: 'brown', n: 3, map: 'highlands' }); });
  await p.waitForTimeout(200);
  await p.evaluate(() => {
    const sw = document.querySelector('#soloCol');
    const sc = document.getElementById('sSolo');
    if (sw && sc) {
      const r = sw.getBoundingClientRect(), s = sc.getBoundingClientRect();
      sc.scrollTop += (r.top - s.top) - 120;
    }
  });
  await p.waitForTimeout(250);
  const brown = await p.evaluate(() => {
    const el = document.querySelector('#soloCol [data-c="brown"]');
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { bg: cs.backgroundColor, on: el.classList.contains('on') };
  });
  if (!brown || !brown.on) fail('brown swatch missing or not selected', srv);
  const m = String(brown.bg).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) fail('could not read brown swatch color: ' + JSON.stringify(brown), srv);
  const [r, g, bch] = [+m[1], +m[2], +m[3]];
  if (r < 0x50 || r > 0x75 || g < 0x30 || g > 0x50 || bch < 0x14 || bch > 0x30) fail('lobby brown swatch is not the dark brown (css ' + brown.bg + ')', srv);
  await shot(p, 'lobby');
  console.log('ok lobby brown swatch', brown.bg);

  async function lineup(mapId, shotName) {
    await p.evaluate((map) => { __ts.setSolo({ color: 'brown', n: 3, map }); document.getElementById('soloGo').click(); }, mapId);
    await p.waitForTimeout(2400);
    const started = await p.evaluate(() => !!(window.__ts && __ts.state()));
    if (!started) fail(mapId + ' skirmish did not start', srv);
    await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
    const info = await p.evaluate(() => {
      const S = __ts.state();
      const N = S.map.tw * S.map.th;
      for (const pl of S.players) {
        if (!pl.explored || pl.explored.length !== N) pl.explored = new Uint8Array(N);
        pl.explored.fill(1);
      }
      const F = __ts.fog();
      if (F && F.explored) { F.explored.fill(1); if (F.vis) F.vis.fill(1); }
      const midX = S.W / 2, midY = S.H / 2;
      const cmdrs = S.players.map((pl, i) => S.ents.find(e => e.owner === i && e.type === 'commander' && !e.dead));
      cmdrs.forEach((c, i) => {
        if (!c) return;
        c.x = c.px = midX + (i - 1) * 100;
        c.y = c.py = midY;
        c.hd = Math.PI / 2;
        c.fire = 0; c.order = null; c.path = null;
      });
      S.ents.forEach(e => { e.fire = 0; e.order = null; e.path = null; });
      S.players.forEach(pl => { pl.ai = false; pl.passive = true; });
      const proto = S.ents.find(e => e.type === 'dart') || {
        type: 'dart', kind: 'unit', cls: 'veh', r: 9, hp: 260, maxhp: 260, hd: Math.PI / 2, aim: 0,
        cds: [0], order: null, path: null, needPath: false, stuck: 0, done: true, prog: 1, nano: 0,
        dead: false, fire: 0, stance: 1, xp: 0, rank: 0
      };
      S.players.forEach((pl, i) => {
        const x = midX + (i - 1) * 100, y = midY + 60;
        const e = Object.assign({}, proto, { id: S.nextId++, owner: i, x, y, px: x, py: y, hd: Math.PI / 2, dead: false, carried: false, fire: 0, order: null, path: null });
        S.ents.push(e);
        if (S.byId && S.byId.set) S.byId.set(e.id, e);
      });
      if (S.proj) S.proj.length = 0;
      if (S.fx) S.fx.length = 0;
      const cam = __ts.cam();
      cam.x = midX; cam.y = midY + 20; cam.z = 1.18;
      const com = cmdrs[0];
      if (com) __ts.sel([com.id]);
      return { ids: S.players.map(pl => pl.colorId), hex: S.players.map(pl => pl.color), id: S.map.id, W: S.W };
    });
    if (info.ids[0] !== 'brown' || info.hex[0].toLowerCase() !== BROWN) fail(mapId + ' player 0 is not the new brown: ' + JSON.stringify(info), srv);
    await p.waitForTimeout(500);
    await p.evaluate(() => {
      const S = __ts.state(), N = S.map.tw * S.map.th;
      for (const pl of S.players) { if (!pl.explored || pl.explored.length !== N) pl.explored = new Uint8Array(N); pl.explored.fill(1); }
      const F = __ts.fog(); if (F && F.explored) { F.explored.fill(1); if (F.vis) F.vis.fill(1); }
      const b = document.querySelector('#bot [data-a="pause"]'); if (b && !(__ts.paused && __ts.paused())) b.click();
    });
    await p.waitForTimeout(400);
    await shot(p, shotName);
    console.log('ok units', shotName, info);
    return info;
  }

  await lineup('highlands', 'units');

  // Riveted Heights overview (zoomed out) + hill close-up
  await p.evaluate(() => { __ts.setSolo({ color: 'brown', n: 2, map: 'riveted' }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(2400);
  if (!(await p.evaluate(() => !!(window.__ts && __ts.state() && __ts.state().map.id === 'riveted')))) fail('Riveted Heights skirmish did not start', srv);
  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  const ov = await p.evaluate(() => {
    const S = __ts.state();
    const N = S.map.tw * S.map.th;
    for (const pl of S.players) {
      if (!pl.explored || pl.explored.length !== N) pl.explored = new Uint8Array(N);
      pl.explored.fill(1);
    }
    const F = __ts.fog();
    if (F && F.explored) { F.explored.fill(1); if (F.vis) F.vis.fill(1); }
    const cam = __ts.cam();
    cam.x = S.W / 2; cam.y = S.H / 2; cam.z = __ts.zMin();
    return { W: S.W, id: S.map.id, hMin: Math.min(...S.map.height), hMax: Math.max(...S.map.height), metal: !!S.map.metalGround };
  });
  if (ov.W !== 4200 || ov.id !== 'riveted' || !ov.metal) fail('Riveted Heights 2p overview unexpected: ' + JSON.stringify(ov), srv);
  if (ov.hMax - ov.hMin < 0.35) fail('overview has no real elevation: ' + JSON.stringify(ov), srv);
  await p.waitForTimeout(400);
  await shot(p, 'riveted');
  console.log('ok riveted overview', ov);

  await p.evaluate(() => {
    const S = __ts.state();
    // Centre on a high ridge tile so the close-up shows plated hills, not a start pad
    let hi = 0, hx = S.W / 2, hy = S.H * 0.27;
    for (let i = 0; i < S.map.height.length; i++) {
      if (S.map.height[i] > hi && S.map.type[i] === 0) {
        const x = ((i % S.map.tw) + 0.5) * S.map.ts, y = (Math.floor(i / S.map.tw) + 0.5) * S.map.ts;
        // prefer a crest away from start pads
        if (S.map.starts.every(st => Math.hypot(st.x - x, st.y - y) > 400) && S.map.height[i] > hi) {
          hi = S.map.height[i]; hx = x; hy = y;
        }
      }
    }
    const cam = __ts.cam();
    cam.x = hx; cam.y = hy; cam.z = Math.max(__ts.zMin() * 2.2, 0.42);
    return { hx, hy, hi };
  });
  await p.waitForTimeout(350);
  await shot(p, 'riveted-close');
  console.log('ok riveted close-up');

  await lineup('riveted', 'units-riveted');

  await ctx.close();
  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v7.1.2 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

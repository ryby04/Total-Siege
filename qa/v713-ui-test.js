'use strict';
/* v7.1.3 UI: skirmish color/team setup, allied CPU match, soak rematch, phone-viewport perf. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8113, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = (p, name) => p.screenshot({ path: path.join(ROOT, 'qa', 'v713-' + name + '.png') });
async function parkMouse(p) {
  const pos = await p.evaluate(() => {
    const r = __ts.play();
    return { x: Math.round(r.cx), y: Math.round(r.cy) };
  });
  await p.mouse.move(pos.x, pos.y);
}
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(800);
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e.message)));
  await p.goto('http://127.0.0.1:' + PORT + '/index.html?v=713b&insets=59,0,34,0');
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(400);
  await p.evaluate(() => { const b = document.querySelector('[data-go="sSolo"]'); if (b) b.click(); });
  await p.waitForTimeout(600);

  await p.evaluate(() => {
    __ts.setSolo({
      n: 3, map: 'highlands', color: 'blue',
      colors: ['blue', 'brown', 'red'],
      teams: [1, 1, 2],
      diffs: ['easy', 'medium', 'medium', 'medium', 'medium']
    });
  });
  await p.waitForTimeout(200);
  const setup = await p.evaluate(() => {
    const youTeam = [...document.querySelectorAll('#soloTeam [data-team]')].map(el => ({ t: el.dataset.team, on: el.classList.contains('on') }));
    const aiRows = [...document.querySelectorAll('#soloDiff .airow')].map(row => ({
      text: row.querySelector('b') && row.querySelector('b').textContent,
      colors: [...row.querySelectorAll('[data-c]')].map(el => ({ id: el.dataset.c, on: el.classList.contains('on') })),
      teams: [...row.querySelectorAll('[data-team]')].map(el => ({ t: el.dataset.team, on: el.classList.contains('on') })),
      diffs: [...row.querySelectorAll('[data-diff]')].map(el => ({ d: el.dataset.diff, on: el.classList.contains('on') }))
    }));
    const youCol = [...document.querySelectorAll('#soloCol [data-c]')].map(el => ({ id: el.dataset.c, on: el.classList.contains('on') }));
    return { youTeam, youCol, aiRows, solo: __ts.getSolo() };
  });
  if (setup.aiRows.length !== 2) fail('expected 2 AI rows for a 3-player setup, got ' + setup.aiRows.length, srv);
  if (!setup.youCol.find(c => c.id === 'blue' && c.on)) fail('your color should be blue', srv);
  if (!setup.youTeam.find(t => t.t === '1' && t.on)) fail('your team should be T1', srv);
  const ai1 = setup.aiRows[0];
  if (!ai1.colors.find(c => c.id === 'brown' && c.on)) fail('AI 1 color should be brown', srv);
  if (!ai1.teams.find(t => t.t === '1' && t.on)) fail('AI 1 should be on team 1', srv);
  const ai2 = setup.aiRows[1];
  if (!ai2.colors.find(c => c.id === 'red' && c.on)) fail('AI 2 color should be red', srv);
  if (!ai2.teams.find(t => t.t === '2' && t.on)) fail('AI 2 should be on team 2', srv);
  await shot(p, 'setup');
  await p.evaluate(() => { const el = document.getElementById('soloDiff'); if (el) el.scrollIntoView({ block: 'start' }); });
  await p.waitForTimeout(200);
  await shot(p, 'setup-slots');

  await p.evaluate(() => {
    const btn = document.querySelector('#soloDiff .airow [data-slot="1"][data-c="blue"]');
    if (btn) btn.click();
  });
  await p.waitForTimeout(150);
  const swapped = await p.evaluate(() => __ts.getSolo());
  if (swapped.colors[0] !== 'brown' || swapped.colors[1] !== 'blue') fail('picking a taken color should swap, got ' + JSON.stringify(swapped.colors), srv);
  await p.evaluate(() => {
    const btn = document.querySelector('#soloDiff .airow [data-slot="1"][data-c="brown"]');
    if (btn) btn.click();
  });
  await p.waitForTimeout(100);
  await p.evaluate(() => { const el = document.getElementById('soloDiff'); if (el) el.scrollIntoView({ block: 'start' }); });
  await p.waitForTimeout(150);
  await shot(p, 'setup-colors');

  const terrainSample = () => p.evaluate(() => {
    const t = Render.terrain;
    if (!t || t.width < 8) return { ok: false, why: 'no terrain canvas', w: t && t.width };
    const g = t.getContext('2d');
    const d = g.getImageData((t.width * 0.35) | 0, (t.height * 0.35) | 0, 12, 12).data;
    let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 8) { sum += d[i] + d[i + 1] + d[i + 2]; n++; } }
    return { ok: n > 0 && sum / n > 40, avg: n ? sum / n : 0, w: t.width, h: t.height, n, cache: __ts.cacheStats && __ts.cacheStats() };
  });
  const playfieldSample = () => p.evaluate(() => {
    const cv = document.getElementById('c');
    if (!cv) return { ok: false, why: 'no game canvas' };
    const S = __ts.state(), cam = __ts.cam(), play = __ts.play();
    const wx = cam.x, wy = cam.y;
    const sx = (wx - cam.x) * cam.z + play.cx;
    const sy = (wy - cam.y) * cam.z + play.cy;
    const scaleX = cv.width / (cv.clientWidth || vw || cv.width);
    const scaleY = cv.height / (cv.clientHeight || vh || cv.height);
    const x = Math.round(sx * scaleX), y = Math.round(sy * scaleY);
    const g = cv.getContext('2d');
    const x0 = Math.max(0, x - 8), y0 = Math.max(0, y - 8);
    const d = g.getImageData(x0, y0, 16, 16).data;
    let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { sum += d[i] + d[i + 1] + d[i + 2]; n++; }
    return { ok: n > 0 && sum / n > 25, avg: n ? +(sum / n).toFixed(1) : 0, x, y, sx: +sx.toFixed(1), sy: +sy.toFixed(1) };
  });

  async function startMatch(map, n, teams, colors) {
    await p.evaluate(({ map, n, teams, colors }) => {
      if (__ts.state()) __ts.endSession();
      __ts.show('sSolo');
      __ts.setSolo({
        n, map, color: (colors && colors[0]) || 'blue',
        colors: colors || ['blue', 'brown', 'red', 'yellow', 'green', 'purple'],
        teams: teams || [1, 2, 3, 4, 5, 6],
        diffs: ['easy', 'easy', 'easy', 'easy', 'easy']
      });
      document.getElementById('soloGo').click();
    }, { map, n, teams, colors });
    await p.waitForTimeout(250);
    const ok = await p.evaluate(() => !!(window.__ts && __ts.state()));
    if (!ok) fail(map + ' ' + n + 'p did not start', srv);
  }

  // Allied CPU match on highlands, unpaused, a few seconds in
  await startMatch('highlands', 2, [1, 1], ['blue', 'brown']);
  const started = await p.evaluate(() => {
    const S = __ts.state();
    return {
      map: S.map.id, n: S.players.length,
      teams: S.players.map(pl => pl.team),
      colors: S.players.map(pl => pl.colorId),
      allied: Sim.allied(S, 0, 1),
      feats: S.feats.length, W: S.W,
      cache: __ts.cacheStats && __ts.cacheStats()
    };
  });
  if (started.map !== 'highlands') fail('expected highlands, got ' + started.map, srv);
  if (!started.allied || started.teams.join(',') !== '1,1') fail('teams not applied: ' + started.teams, srv);
  if (started.feats > 360) fail('live feature count too high: ' + started.feats, srv);
  if (started.cache && started.cache.terrainW > 1600) fail('low-res terrain bake too large: ' + started.cache.terrainW, srv);
  if (started.cache && started.cache.baked < started.feats * 0.7) fail('static features should be baked, baked=' + (started.cache && started.cache.baked) + ' feats=' + started.feats, srv);
  const bake0 = await terrainSample();
  if (!bake0.ok) fail('highlands 2/3p terrain bake is empty/black: ' + JSON.stringify(bake0), srv);

  // Walk our commander toward nearby trees so the zoom shot can show them in vision.
  await p.evaluate(() => {
    const S = __ts.state();
    const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
    const tree = you && S.feats.filter(f => f.k === 'tree').sort((a, b) => Math.hypot(a.x - you.x, a.y - you.y) - Math.hypot(b.x - you.x, b.y - you.y))[0];
    if (you && tree && __ts.send) __ts.send({ t: 'move', ids: [you.id], x: tree.x, y: tree.y });
  });
  // Confirm the ally's own start is not in your sight (no shared vision).
  await p.evaluate(() => { if (__ts.syncFog) __ts.syncFog(); });
  const noShare = await p.evaluate(() => {
    const S = __ts.state();
    const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
    const ally = S.ents.find(e => e.owner === 1 && e.type === 'commander');
    const F = __ts.fog();
    return {
      allied: Sim.allied(S, 0, 1),
      youVis: !!(F && you && F.vis[Sim.tileAt(S, you.x, you.y)]),
      allyVis: !!(F && ally && F.vis[Sim.tileAt(S, ally.x, ally.y)])
    };
  });
  if (!noShare.allied || !noShare.youVis) fail('expected to be allied and see yourself: ' + JSON.stringify(noShare), srv);
  if (noShare.allyVis) fail('allied CPU should not share vision at their own start', srv);

  // let the match run a few seconds, then walk the ally into YOUR sight so the ALLY tag is visible
  await p.waitForTimeout(2800);
  await parkMouse(p);
  await p.evaluate(() => {
    const S = __ts.state();
    const cam = __ts.cam();
    __ts.sel([]);
    const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
    const ally = S.ents.find(e => e.owner === 1 && e.type === 'commander');
    const tree = you && S.feats.filter(f => f.k === 'tree').sort((a, b) => Math.hypot(a.x - you.x, a.y - you.y) - Math.hypot(b.x - you.x, b.y - you.y))[0];
    if (you && ally) {
      ally.x = you.x + 80; ally.y = you.y - 50; ally.px = ally.x; ally.py = ally.y;
    }
    if (you) {
      cam.x = you.x + 30; cam.y = you.y - 10; cam.z = 0.7;
    }
    if (__ts.clampCam) __ts.clampCam();
    if (__ts.syncFog) __ts.syncFog();
  });
  await p.waitForTimeout(250);
  const vis = await p.evaluate(() => {
    const S = __ts.state();
    const ally = S.ents.find(e => e.owner === 1 && e.type === 'commander');
    const F = __ts.fog();
    const i = Sim.tileAt(S, ally.x, ally.y);
    return { vis: !!(F && F.vis && F.vis[i]), allied: Sim.allied(S, 0, 1), z: __ts.cam().z };
  });
  if (!vis.allied || !vis.vis) fail('ally walked into your sight should be visible, got ' + JSON.stringify(vis), srv);
  const field0 = await playfieldSample();
  if (!field0.ok) fail('allied highlands playfield looks black (avg ' + field0.avg + ')', srv);
  await shot(p, 'allied');

  // Zoomed-in shot: your commander and a nearby tree, hi-res terrain, live feats
  await parkMouse(p);
  await p.evaluate(() => {
    const S = __ts.state();
    const cam = __ts.cam();
    __ts.sel([]);
    const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
    const tree = you && S.feats.filter(f => f.k === 'tree').sort((a, b) => Math.hypot(a.x - you.x, a.y - you.y) - Math.hypot(b.x - you.x, b.y - you.y))[0];
    if (you && tree) {
      const d = Math.hypot(tree.x - you.x, tree.y - you.y) || 1;
      const k = Math.min(90, d * 0.28);
      cam.x = you.x + (tree.x - you.x) / d * k;
      cam.y = you.y + (tree.y - you.y) / d * k;
      const pr = __ts.play();
      cam.z = Math.min(1.05, Math.max(0.8, Math.min((pr.w - 20) / 280, (pr.h - 20) / 360)));
    } else if (you) { cam.x = you.x; cam.y = you.y + 20; cam.z = 1.05; }
    if (__ts.clampCam) __ts.clampCam();
    if (__ts.syncFog) __ts.syncFog();
  });
  await p.waitForTimeout(400);
  const fieldZoom = await playfieldSample();
  if (!fieldZoom.ok) fail('zoomed highlands playfield looks black (avg ' + fieldZoom.avg + ')', srv);
  await shot(p, 'allied-zoom');

  // Rematch: leave and start again, confirm terrain still paints
  await startMatch('highlands', 2, [1, 2], ['blue', 'red']);
  await p.waitForTimeout(400);
  const rematchBake = await terrainSample();
  if (!rematchBake.ok) fail('terrain bake went black after rematch: ' + JSON.stringify(rematchBake), srv);
  await p.evaluate(() => {
    const S = __ts.state();
    const cam = __ts.cam();
    const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
    if (you) { cam.x = you.x; cam.y = you.y; cam.z = Math.max(__ts.defaultZoom(), 0.4); }
    if (__ts.clampCam) __ts.clampCam();
    if (__ts.syncFog) __ts.syncFog();
  });
  await parkMouse(p);
  await p.waitForTimeout(200);
  const rematchField = await playfieldSample();
  if (!rematchField.ok) fail('playfield black after rematch (avg ' + rematchField.avg + ')', srv);

  // Riveted 6p bake + a framed start
  await startMatch('riveted', 6, [1, 2, 3, 4, 5, 6], ['blue', 'red', 'yellow', 'green', 'purple', 'brown']);
  await p.waitForTimeout(300);
  const rivBake = await terrainSample();
  if (!rivBake.ok) fail('Riveted 6p terrain bake is empty/black: ' + JSON.stringify(rivBake), srv);
  await p.evaluate(() => {
    const S = __ts.state();
    const cam = __ts.cam();
    const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
    if (you) { cam.x = you.x; cam.y = you.y; cam.z = 0.9; }
    if (__ts.clampCam) __ts.clampCam();
    if (__ts.syncFog) __ts.syncFog();
  });
  await parkMouse(p);
  await p.waitForTimeout(250);
  const rivField = await playfieldSample();
  if (!rivField.ok) fail('Riveted 6p playfield looks black (avg ' + rivField.avg + ')', srv);

  // Soak: 5 rematches on highlands, watch rAF rate, terrain size
  await p.evaluate(() => {
    window.__v713 = { raf: 0 };
    const orig = window.requestAnimationFrame;
    window.requestAnimationFrame = function (cb) {
      window.__v713.raf++;
      return orig.call(this, cb);
    };
  });
  const soak = [];
  for (let i = 0; i < 5; i++) {
    await p.evaluate(() => {
      if (__ts.state()) __ts.endSession();
      __ts.show('sSolo');
      __ts.setSolo({
        n: 2, map: 'highlands', color: 'blue',
        colors: ['blue', 'red', 'yellow', 'green', 'purple', 'brown'],
        teams: [1, 2, 3, 4, 5, 6]
      });
    });
    await p.waitForTimeout(120);
    const info = await p.evaluate(() => {
      window.__v713.raf = 0;
      const tStart = performance.now();
      document.getElementById('soloGo').click();
      const startMs = performance.now() - tStart;
      const S = __ts.state();
      return {
        startMs, map: S && S.map.id, feats: S && S.feats.length,
        cache: __ts.cacheStats && __ts.cacheStats(),
        loopOn: __ts.loopOn && __ts.loopOn(),
        heap: performance.memory ? performance.memory.usedJSHeapSize : null
      };
    });
    await p.waitForTimeout(1100);
    const raf = await p.evaluate(() => window.__v713.raf);
    soak.push({ i, raf, ...info });
    if (!info.map) fail('soak rematch ' + i + ' failed to start', srv);
    if (info.cache && info.cache.terrainW > 1600) fail('soak rematch ' + i + ' terrain too large: ' + info.cache.terrainW, srv);
    if (raf > 140) fail('soak rematch ' + i + ' rAF rate too high (' + raf + '/s) — a second game loop may be running', srv);
  }
  const rafs = soak.map(s => s.raf);
  if (rafs[rafs.length - 1] > rafs[0] * 1.8 + 20) fail('rAF callbacks grew across rematches: ' + rafs, srv);
  const heaps = soak.map(s => s.heap).filter(v => v != null);
  if (heaps.length >= 2 && heaps[heaps.length - 1] - heaps[0] > 90 * 1024 * 1024) {
    fail('JS heap grew by more than 90MB across rematches: ' + heaps, srv);
  }

  async function measure(map, n) {
    await p.evaluate(({ map, n }) => {
      if (__ts.state()) __ts.endSession();
      __ts.show('sSolo');
      __ts.setSolo({ n, map, color: 'blue' });
      document.getElementById('soloGo').click();
    }, { map, n });
    await p.waitForTimeout(200);
    return p.evaluate(async () => {
      const S = __ts.state();
      if (!S) return { err: 'no state' };
      const b = document.querySelector('#bot [data-a="pause"]');
      if (b && !(__ts.paused && __ts.paused())) b.click();
      const draws = [], frames = [];
      const od = Render.draw;
      Render.draw = function () { const t = performance.now(); const r = od.apply(this, arguments); draws.push(performance.now() - t); return r; };
      await new Promise(res => {
        let n = 0, last = performance.now();
        function tick() {
          const now = performance.now(); frames.push(now - last); last = now;
          if (++n >= 70) return res();
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
      Render.draw = od;
      const fr = frames.slice(8), dr = draws.slice(2);
      const a = arr => arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : 0;
      const m = arr => arr.length ? Math.max(...arr) : 0;
      return { map: S.map.id, n: S.players.length, feats: S.feats.length, cache: __ts.cacheStats(), avgFrame: a(fr), maxFrame: m(fr), avgDraw: a(dr), maxDraw: m(dr) };
    });
  }
  const hi = await measure('highlands', 2);
  const rv = await measure('riveted', 6);
  if (hi.err || rv.err) fail('perf measure failed: ' + (hi.err || rv.err), srv);
  if (hi.avgDraw > 16) fail('highlands 2p avg draw ' + hi.avgDraw.toFixed(2) + 'ms over 16ms budget', srv);
  if (rv.avgDraw > 22) fail('riveted 6p avg draw ' + rv.avgDraw.toFixed(2) + 'ms over 22ms budget', srv);
  if (hi.avgFrame > 50) fail('highlands 2p avg frame ' + hi.avgFrame.toFixed(2) + 'ms over 50ms budget', srv);
  if (rv.avgFrame > 55) fail('riveted 6p avg frame ' + rv.avgFrame.toFixed(2) + 'ms over 55ms budget', srv);

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);

  await b.close();
  srv.kill();
  console.log('v713-ui-test ok');
  console.log('terrain', JSON.stringify({ highlands: bake0, rematch: rematchBake, riveted6: rivBake, field: { allied: field0, zoom: fieldZoom, rematch: rematchField, riveted: rivField } }));
  console.log('soak', JSON.stringify(soak.map(s => ({ i: s.i, raf: s.raf, startMs: +s.startMs.toFixed(1), terrainW: s.cache && s.cache.terrainW, hi: s.cache && s.cache.hiTiles, heapMB: s.heap && +(s.heap / 1048576).toFixed(1) }))));
  console.log('perf', JSON.stringify({
    highlands2: { avgFrame: +hi.avgFrame.toFixed(2), avgDraw: +hi.avgDraw.toFixed(2), maxDraw: +hi.maxDraw.toFixed(2), feats: hi.feats, terrainW: hi.cache && hi.cache.terrainW, baked: hi.cache && hi.cache.baked, hiTiles: hi.cache && hi.cache.hiTiles },
    riveted6: { avgFrame: +rv.avgFrame.toFixed(2), avgDraw: +rv.avgDraw.toFixed(2), maxDraw: +rv.maxDraw.toFixed(2), feats: rv.feats, terrainW: rv.cache && rv.cache.terrainW, baked: rv.cache && rv.cache.baked, hiTiles: rv.cache && rv.cache.hiTiles }
  }));
})().catch(e => { console.error(e); process.exit(1); });

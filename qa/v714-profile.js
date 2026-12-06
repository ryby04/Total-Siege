'use strict';
/* Headless perf profile for v7.1.3/7.1.4: phone viewport, CPU throttle, allied skirmish. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = process.env.PROFILE_PORT || 8114;
const ROOT = process.env.PROFILE_ROOT || path.join(__dirname, '..');
const RATE = +(process.env.CPU_THROTTLE || 6);
const TAG = process.env.PROFILE_TAG || 'current';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function avg(a) { return a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0; }
function pct(a, p) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; }

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await p.goto('http://127.0.0.1:' + PORT + '/index.html?v=prof&insets=59,0,34,0');
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(400);
  const started = await p.evaluate(() => {
    if (!window.__ts) return { ok: false };
    const n = 5, teams = [1, 1, 2, 3, 4], colors = ['blue', 'brown', 'red', 'yellow', 'green'];
    __ts.setSolo({ n, map: 'highlands', color: 'blue', colors, teams, diffs: ['easy', 'easy', 'easy', 'easy', 'easy'] });
    document.getElementById('soloGo').click();
    return { ok: !!(__ts.state && __ts.state()) };
  });
  if (!started.ok) { console.error('FAIL start'); srv.kill(); process.exit(1); }
  await p.waitForTimeout(800);

  await p.evaluate(() => {
    const hook = (obj, name, bag, key) => {
      const orig = obj[name];
      if (typeof orig !== 'function' || orig.__prof) return;
      const w = function () {
        const t0 = performance.now();
        const r = orig.apply(this, arguments);
        const dt = performance.now() - t0;
        const b = bag[key] || (bag[key] = []);
        b.push(dt);
        if (b.length > 4000) b.splice(0, b.length - 2000);
        return r;
      };
      w.__prof = true;
      obj[name] = w;
    };
    window.__prof = { draw: [], step: [], fog: [] };
    hook(Render, 'draw', window.__prof, 'draw');
    hook(Sim, 'step', window.__prof, 'step');
    hook(Fog, 'update', window.__prof, 'fog');
    window.__profSnap = function (label) {
      const S = __ts.state();
      const take = (k) => {
        const a = (window.__prof[k] || []).slice();
        window.__prof[k].length = 0;
        const n = a.length, sum = a.reduce((s, v) => s + v, 0);
        const srt = a.slice().sort((x, y) => x - y);
        return {
          n, avg: n ? +(sum / n).toFixed(3) : 0,
          p95: n ? +srt[Math.min(n - 1, Math.floor(n * 0.95))].toFixed(3) : 0,
          max: n ? +srt[n - 1].toFixed(3) : 0
        };
      };
      return {
        label, tick: S && S.tick, ents: S && S.ents.length, feats: S && S.feats.length,
        W: S && S.W, players: S && S.players.length,
        cache: __ts.cacheStats && __ts.cacheStats(),
        draw: take('draw'), step: take('step'), fog: take('fog')
      };
    };
  });

  // Live throttled window (~12s game time at 1x, frames under 6x CPU)
  await p.evaluate(() => { const cam = __ts.cam(); if (cam) { /* default zoom */ } });
  await p.waitForTimeout(12000);
  const live0 = await p.evaluate(() => window.__profSnap('live-start-12s'));

  // Fast-forward 5 game minutes (9000 ticks) unthrottled, then restore throttle
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const mid = await p.evaluate(() => {
    const S = __ts.state();
    const samples = [];
    const t0 = performance.now();
    const goal = S.tick + 9000;
    let n = 0;
    while (S.tick < goal) {
      const a = performance.now();
      Sim.step(S, []);
      const dt = performance.now() - a;
      n++;
      if (S.tick % 1800 === 0) {
        const c = document.getElementById('c');
        const ctx = c.getContext('2d');
        const d0 = performance.now();
        Render.draw(ctx, S, __ts.cam(), 393, 852, 0, {
          me: __ts.me(), color: o => S.players[o].color, visible: () => true,
          allied: o => Sim.allied(S, __ts.me(), o), sel: new Set(), walk: {}, fog: null, ox: 196, oy: 400
        });
        const drawMs = performance.now() - d0;
        const f0 = performance.now();
        Fog.update(S, __ts.me(), __ts.fog && __ts.fog());
        const fogMs = performance.now() - f0;
        samples.push({ tick: S.tick, ents: S.ents.length, stepMs: +dt.toFixed(3), drawMs: +drawMs.toFixed(3), fogMs: +fogMs.toFixed(3) });
      }
      if (n > 12000) break;
    }
    const steps = window.__prof.step.slice();
    window.__prof.step.length = 0; window.__prof.draw.length = 0; window.__prof.fog.length = 0;
    const sum = steps.reduce((s, v) => s + v, 0);
    const srt = steps.slice().sort((x, y) => x - y);
    const nS = steps.length;
    return {
      wallMs: +(performance.now() - t0).toFixed(1), ticks: n, endTick: S.tick, ents: S.ents.length, samples,
      step: { n: nS, avg: nS ? +(sum / nS).toFixed(3) : 0, p95: nS ? +srt[Math.min(nS - 1, Math.floor(nS * 0.95))].toFixed(3) : 0, max: nS ? +srt[nS - 1].toFixed(3) : 0 }
    };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });

  // After 5 min, live frames another 8s at default zoom and at close zoom
  await p.evaluate(() => { window.__profSnap('discard'); });
  await p.waitForTimeout(8000);
  const live5 = await p.evaluate(() => window.__profSnap('live-after-5min'));

  await p.evaluate(() => {
    const S = __ts.state(), cam = __ts.cam();
    const you = S.ents.find(e => e.owner === 0 && e.type === 'commander');
    if (you) { cam.x = you.x; cam.y = you.y; cam.z = 1.05; }
    if (__ts.clampCam) __ts.clampCam();
  });
  await p.waitForTimeout(6000);
  const liveZ = await p.evaluate(() => window.__profSnap('live-after-5min-zoom'));

  const out = { tag: TAG, throttle: RATE, viewport: '393x852@3', live0, mid, live5, liveZ };
  console.log(JSON.stringify(out, null, 2));
  await b.close();
  srv.kill();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

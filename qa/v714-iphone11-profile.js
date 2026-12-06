'use strict';
/* iPhone 11 perf profile for v7.1.4.
   Assumption: the earlier 15 Pro profile used 6x Chromium CPU throttle to
   approximate an A17 Pro vs this box. Apple A17 Pro is about 2x faster than
   the A13 (iPhone 11) in single-core, so this run uses 12x throttle. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');

const PORT = +(process.env.PROFILE_PORT || 8117);
const ROOT = process.env.PROFILE_ROOT || path.join(__dirname, '..');
const RATE = +(process.env.CPU_THROTTLE || 12);
const VW = 414, VH = 896, DPR = 2;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1';
const FF_TICKS = 10800; // 6 game minutes at 30 TPS
const sleep = ms => new Promise(r => setTimeout(r, ms));

function stats(a) {
  if (!a || !a.length) return { n: 0, avg: 0, p95: 0, max: 0 };
  const s = a.slice().sort((x, y) => x - y);
  const sum = a.reduce((x, y) => x + y, 0);
  return {
    n: a.length,
    avg: +(sum / a.length).toFixed(2),
    p95: +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(2),
    max: +s[s.length - 1].toFixed(2)
  };
}
function fpsFrom(ms) { return ms > 0 ? +(1000 / ms).toFixed(1) : 0; }
function hitches(work, raf) {
  const over = (arr, lim) => (arr || []).filter(v => v > lim).length;
  return {
    workOver20: over(work, 20), workOver33: over(work, 33),
    rafOver20: over(raf, 20), rafOver33: over(raf, 33),
    n: (work && work.length) || 0
  };
}
function summarize(label, bag, extra) {
  const work = stats(bag.work), raf = stats(bag.raf), draw = stats(bag.draw), step = stats(bag.step), fog = stats(bag.fog), pump = stats(bag.pump);
  const workBudget = Math.max(16.67, work.p95);
  return Object.assign({
    label,
    work, raf, draw, step, fog, pump,
    hitch: hitches(bag.work, bag.raf),
    estFps: {
      fromRafAvg: fpsFrom(Math.max(16.67, raf.avg)),
      fromRafP95: fpsFrom(Math.max(16.67, raf.p95)),
      fromWorkP95: fpsFrom(workBudget),
      fromWorkAvg: fpsFrom(Math.max(16.67, work.avg))
    }
  }, extra || {});
}

const SCENARIOS = [
  {
    name: '1v1-highlands',
    map: 'highlands', n: 2,
    teams: [1, 2],
    colors: ['blue', 'red'],
    diffs: ['medium']
  },
  {
    name: '5p-highlands-ally',
    map: 'highlands', n: 5,
    teams: [1, 1, 2, 3, 4],
    colors: ['blue', 'brown', 'red', 'yellow', 'green'],
    diffs: ['medium', 'medium', 'medium', 'medium']
  },
  {
    name: '6p-riveted',
    map: 'riveted', n: 6,
    teams: [1, 2, 3, 4, 5, 6],
    colors: ['blue', 'brown', 'red', 'yellow', 'green', 'purple'],
    diffs: ['medium', 'medium', 'medium', 'medium', 'medium']
  }
];

(async () => {
  const srv = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { PORT, QUIET: '1' }),
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await sleep(800);
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: VW, height: VH },
    deviceScaleFactor: DPR,
    hasTouch: true,
    isMobile: true,
    userAgent: UA,
    isMobile: true
  });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await p.goto('http://127.0.0.1:' + PORT + '/index.html?v=ip11&insets=44,0,34,0');
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(500);

  await p.evaluate(() => {
    window.__ip11 = { raf: [], work: [], draw: [], step: [], fog: [], pump: [] };
    const hook = (obj, name, key) => {
      if (!obj || typeof obj[name] !== 'function' || obj[name].__ip11) return;
      const orig = obj[name];
      const w = function () {
        const t0 = performance.now();
        const r = orig.apply(this, arguments);
        const bag = window.__ip11[key];
        if (bag) {
          bag.push(performance.now() - t0);
          if (bag.length > 6000) bag.splice(0, bag.length - 3000);
        }
        return r;
      };
      w.__ip11 = true;
      obj[name] = w;
    };
    hook(Render, 'draw', 'draw');
    hook(Sim, 'step', 'step');
    hook(Fog, 'update', 'fog');
    if (Render.pumpHiTiles) hook(Render, 'pumpHiTiles', 'pump');
    const _raf = window.requestAnimationFrame.bind(window);
    let last = 0;
    window.requestAnimationFrame = function (cb) {
      return _raf(function (t) {
        if (last) {
          const interval = t - last;
          if (interval > 0 && interval < 1000) window.__ip11.raf.push(interval);
        }
        last = t;
        const t0 = performance.now();
        cb(t);
        window.__ip11.work.push(performance.now() - t0);
        const w = window.__ip11.work, r = window.__ip11.raf;
        if (w.length > 6000) w.splice(0, w.length - 3000);
        if (r.length > 6000) r.splice(0, r.length - 3000);
      });
    };
    window.__ip11Take = function () {
      const out = {};
      for (const k of ['raf', 'work', 'draw', 'step', 'fog', 'pump']) {
        out[k] = (window.__ip11[k] || []).slice();
        window.__ip11[k].length = 0;
      }
      return out;
    };
    window.__ip11Clear = function () { window.__ip11Take(); };
  });

  async function parkMouse() {
    const pos = await p.evaluate(() => {
      const r = __ts.play ? __ts.play() : { cx: 200, cy: 400 };
      return { x: Math.round(r.cx), y: Math.round(r.cy) };
    });
    await p.mouse.move(pos.x, pos.y);
  }

  async function startMatch(sc) {
    const ok = await p.evaluate((sc) => {
      if (__ts.state && __ts.state()) { try { __ts.endSession(); } catch (e) {} }
      __ts.show('sSolo');
      const diffs = (sc.diffs || []).slice();
      while (diffs.length < 5) diffs.push('medium');
      __ts.setSolo({
        n: sc.n, map: sc.map, color: sc.colors[0],
        colors: sc.colors, teams: sc.teams, diffs
      });
      document.getElementById('soloGo').click();
      return !!(__ts.state && __ts.state());
    }, sc);
    if (!ok) throw new Error('failed to start ' + sc.name);
    await p.waitForTimeout(600);
    await parkMouse();
  }

  async function meta() {
    return p.evaluate(() => {
      const S = __ts.state();
      if (!S) return null;
      const types = {};
      for (const e of S.ents) types[e.type] = (types[e.type] || 0) + 1;
      return {
        tick: S.tick, ents: S.ents.length, feats: S.feats.length, W: S.W,
        map: S.map && S.map.id, players: S.players.length,
        cache: __ts.cacheStats && __ts.cacheStats(),
        types, camZ: __ts.cam() && +__ts.cam().z.toFixed(3)
      };
    });
  }

  const results = [];
  for (const sc of SCENARIOS) {
    const rec = { name: sc.name, map: sc.map, n: sc.n, teams: sc.teams, throttle: RATE, viewport: VW + 'x' + VH, dpr: DPR };
    await startMatch(sc);
    rec.start = await meta();

    // Early live window at 12x, default zoom
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    await p.evaluate(() => window.__ip11Clear());
    await p.waitForTimeout(8000);
    rec.early = summarize('early-8s', await p.evaluate(() => window.__ip11Take()), { game: await meta() });

    // Fast-forward 6 game minutes unthrottled
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    rec.ff = await p.evaluate((goalTicks) => {
      const S = __ts.state();
      const t0 = performance.now();
      const start = S.tick;
      let n = 0;
      const slices = [];
      let mark = performance.now(), markTick = S.tick, markEnts = S.ents.length;
      const goal = S.tick + goalTicks;
      while (S.tick < goal) {
        Sim.step(S, []);
        n++;
        if ((S.tick - start) % 1800 === 0) {
          slices.push({
            tick: S.tick, ents: S.ents.length,
            sliceMs: +(performance.now() - mark).toFixed(1),
            dEnts: S.ents.length - markEnts
          });
          mark = performance.now(); markTick = S.tick; markEnts = S.ents.length;
        }
        if (n > goalTicks + 100) break;
      }
      return { wallMs: +(performance.now() - t0).toFixed(1), ticks: n, endTick: S.tick, ents: S.ents.length, slices };
    }, FF_TICKS);
    await p.evaluate(() => { if (__ts.syncFog) __ts.syncFog(); if (__ts.clampCam) __ts.clampCam(); });
    rec.lateGame = await meta();

    // Late live window at 12x, default phone zoom
    await parkMouse();
    await p.evaluate(() => {
      const S = __ts.state(), cam = __ts.cam();
      const you = S.ents.find(e => e.owner === 0 && e.type === 'commander') || S.ents.find(e => e.owner === 0);
      if (you) { cam.x = you.x; cam.y = you.y; cam.z = __ts.defaultZoom(); }
      if (__ts.clampCam) __ts.clampCam();
      window.__ip11Clear();
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    await p.waitForTimeout(10000);
    rec.late = summarize('late-10s-default-zoom', await p.evaluate(() => window.__ip11Take()), { game: await meta() });

    // Close zoom + pan at 12x
    await p.evaluate(() => {
      const S = __ts.state(), cam = __ts.cam();
      const you = S.ents.find(e => e.owner === 0 && e.type === 'commander') || S.ents.find(e => e.owner === 0);
      if (you) { cam.x = you.x; cam.y = you.y; cam.z = 1.05; }
      if (__ts.clampCam) __ts.clampCam();
      window.__ip11Clear();
    });
    await parkMouse();
    for (let i = 0; i < 40; i++) {
      await p.evaluate(() => {
        const cam = __ts.cam(), S = __ts.state();
        if (!cam || !S) return;
        cam.x = Math.max(80, Math.min(S.W - 80, cam.x + 55));
        cam.y = Math.max(80, Math.min(S.H - 80, cam.y + 20));
        if (__ts.clampCam) __ts.clampCam();
      });
      await p.waitForTimeout(150);
    }
    rec.zoomPan = summarize('late-close-zoom-pan-6s', await p.evaluate(() => window.__ip11Take()), { game: await meta() });

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    results.push(rec);
    console.error('done', sc.name, 'ents', rec.lateGame && rec.lateGame.ents, 'late fps', rec.late.estFps, 'zoom fps', rec.zoomPan.estFps);
  }

  const out = {
    tag: 'iphone11',
    assumption: '15 Pro profile used 6x Chromium CPU throttle vs this box. A17 Pro is about 2x faster than A13 single-core, so iPhone 11 uses 12x. Viewport 414x896, DPR 2, iPhone Safari UA. Wall-clock frame times under 12x are the estimated iPhone 11 frame times.',
    throttle: RATE, viewport: VW + 'x' + VH, dpr: DPR, ua: UA,
    ffTicks: FF_TICKS, scenarios: results
  };
  console.log(JSON.stringify(out, null, 2));
  await b.close();
  srv.kill();
  process.exit(0);
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });

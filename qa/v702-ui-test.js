'use strict';
/* v7.0.2 UI: persistent fog, formations, factory form, 2p/6p map + minimap, 48px two-row bar. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8107, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = (p, name) => p.screenshot({ path: path.join(ROOT, 'qa', 'v702-' + name + '.png') });
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(800);
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/index.html?v=702&insets=59,0,34,0');
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(400);

  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 2, map: 'highlands' }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(2000);
  if (!(await p.evaluate(() => !!(window.__ts && __ts.state())))) fail('2p skirmish did not start', srv);
  const world2 = await p.evaluate(() => ({ W: __ts.state().W, H: __ts.state().H }));
  if (world2.W !== 4200 || world2.H !== 4200) fail('2p world should be 4200, got ' + JSON.stringify(world2), srv);
  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  await p.waitForTimeout(200);

  // bar still two 48px rows
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    __ts.sel([com.id]);
  });
  await p.waitForTimeout(200);
  const bar = await p.evaluate(() => {
    const bot = document.getElementById('bot');
    const btns = [...bot.querySelectorAll('.ob')].map(b => {
      const r = b.getBoundingClientRect();
      return { top: Math.round(r.top), h: Math.round(r.height) };
    }).filter(b => b.h > 0);
    return { rows: [...new Set(btns.map(b => b.top))].length, hMin: Math.min(...btns.map(b => b.h)) };
  });
  if (bar.hMin < 48) fail('bottom buttons shorter than 48px: ' + JSON.stringify(bar), srv);
  if (bar.rows > 2) fail('bottom bar must stay two rows, got ' + bar.rows, srv);
  console.log('ok commander bar', bar);

  // ---- fog: stay on start, screenshot, walk the commander off, screenshot again ----
  const fogHome = await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const cam = __ts.cam();
    cam.x = com.x; cam.y = com.y;
    for (let i = 0; i < 12; i++) Sim.step(S, []);
    return { x: com.x, y: com.y, id: com.id };
  });
  await p.waitForTimeout(500);
  const fogBefore = await p.evaluate(({ x, y }) => {
    const F = __ts.fog();
    const i = Sim.tileAt(__ts.state(), x, y);
    return { vis: F && F.vis[i], explored: F && F.explored[i], alpha: F ? Fog.alphaAt(F, i) : null, i };
  }, fogHome);
  if (!fogBefore.explored || fogBefore.alpha !== 0) fail('home tile should be explored and clear before leaving: ' + JSON.stringify(fogBefore), srv);
  await shot(p, 'fog-before');
  console.log('ok fog before', fogBefore);

  await p.evaluate(({ id }) => {
    const S = __ts.state();
    const com = S.byId.get(id);
    const ox = com.x, oy = com.y;
    window.__qaFog = { x: ox, y: oy };
    com.x = com.px = Math.min(S.W - 120, com.x + 1800);
    com.y = com.py = com.y;
    com.order = null; com.path = null;
    // keep the camera on the abandoned ground
    const cam = __ts.cam();
    cam.x = ox; cam.y = oy;
    for (let i = 0; i < 16; i++) Sim.step(S, []);
  }, fogHome);
  await p.waitForTimeout(600);
  const fogAfter = await p.evaluate(() => {
    const S = __ts.state(), F = __ts.fog(), mark = window.__qaFog;
    const i = Sim.tileAt(S, mark.x, mark.y);
    const play = document.getElementById('c');
    const cam = __ts.cam();
    const rect = play.getBoundingClientRect();
    const prCx = rect.left + rect.width / 2, prCy = rect.top + rect.height / 2;
    // play() uses the playable area; approximate with canvas box
    const sx = (mark.x - cam.x) * cam.z + prCx;
    const sy = (mark.y - cam.y) * cam.z + prCy;
    const ctx = play.getContext('2d');
    const px = Math.round((sx - rect.left) * (play.width / rect.width));
    const py = Math.round((sy - rect.top) * (play.height / rect.height));
    const pix = (px >= 0 && py >= 0 && px < play.width && py < play.height) ? [...ctx.getImageData(px, py, 1, 1).data] : null;
    return { vis: F.vis[i], explored: F.explored[i], alpha: Fog.alphaAt(F, i), pix, px, py };
  });
  if (fogAfter.explored !== 1) fail('left tile should stay explored: ' + JSON.stringify(fogAfter), srv);
  if (fogAfter.vis) fail('left tile should be out of sight once the scout leaves: ' + JSON.stringify(fogAfter), srv);
  if (fogAfter.alpha !== 0) fail('left tile must stay fully visible (alpha 0, not grey): ' + JSON.stringify(fogAfter), srv);
  if (fogAfter.pix) {
    const [r, g, b, a] = fogAfter.pix;
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    if (a > 10 && lum < 28) fail('left terrain rendered near-black, should stay fully visible: ' + JSON.stringify(fogAfter), srv);
  }
  await shot(p, 'fog-after');
  console.log('ok fog after', fogAfter);

  // ---- formations: spawn a group clear of the Commander, pick each shape, screenshot after they stop ----
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const ox = S.players[me].sx, oy = S.players[me].sy;
    // Keep the Commander well away so the shot is just the eight Grunts
    com.x = com.px = Math.max(80, ox - 500); com.y = com.py = oy;
    com.hd = com.aim = 0; com.order = null; com.path = null; com.park = null;
    const ids = [];
    const gx = ox + 80, gy = oy + 40;
    for (let i = 0; i < 8; i++) {
      const d = D.grunt, x = gx + (i % 4) * 10, y = gy + Math.floor(i / 4) * 10;
      const e = { id: S.nextId++, type: 'grunt', owner: me, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: d.weapons.map(() => 0), order: null, path: null, needPath: false, stuck: 0, done: true, prog: 1, nano: 0, dead: false, fire: Sim.FIRE_WILL, stance: Sim.STANCE_MANEUVER, xp: 0, rank: 0 };
      S.ents.push(e); S.byId.set(e.id, e); ids.push(e.id);
    }
    window.__qaUnits = ids;
    const cam = __ts.cam(); cam.x = gx; cam.y = gy; cam.z = 0.8;
    __ts.sel(ids);
    const pause = document.querySelector('#bot [data-a=pause]');
    if (pause && !__ts.paused()) pause.click();
  });
  await p.waitForTimeout(250);
  await p.evaluate(() => document.querySelector('#sel [data-a=stancepop]').click());
  await p.waitForTimeout(200);
  const formBtns = await p.evaluate(() => [...document.querySelectorAll('#stancePop [data-a=form]')].map(b => b.dataset.v));
  if (formBtns.join(',') !== '0,1,2,3') fail('STANCE should list Box/Line/Wedge/Column: ' + formBtns, srv);

  const names = ['box', 'line', 'wedge', 'column'];
  for (let v = 0; v < 4; v++) {
    const ready = await p.evaluate(v => {
      const S = __ts.state(), ids = window.__qaUnits;
      for (const id of ids) { const u = S.byId.get(id); if (u) { u.hd = u.aim = 0; u.order = null; u.path = null; u.needPath = false; } }
      __ts.sel(ids);
      const open = document.querySelector('#sel [data-a=stancepop]'); if (open) open.click();
      const b = document.querySelector('#stancePop [data-a=form][data-v="' + v + '"]');
      if (b) b.click();
      __ts.send({ t: 'form', v, ids });
      Sim.step(S, [{ t: 'form', p: __ts.me(), v, ids }]);
      const us = ids.map(id => S.byId.get(id)).filter(Boolean);
      const dests = us.map(u => u.order && u.order.t === 'move' ? { x: u.order.x, y: u.order.y } : { x: u.x, y: u.y });
      // Walk them in, then extra ticks so they fully stop and park on the slot
      for (let i = 0; i < 1600 && us.some(u => u.order && Math.hypot(u.x - u.order.x, u.y - u.order.y) > 6); i++) Sim.step(S, []);
      for (let i = 0; i < 60; i++) Sim.step(S, []);
      const moving = us.filter(u => u.order && (u.order.t === 'move' || u.order.t === 'amove')).length;
      const buckets = (vals, tol) => {
        const s = [...vals].sort((a, b) => a - b), g = [];
        for (const val of s) {
          if (!g.length || val - g[g.length - 1][g[g.length - 1].length - 1] > (tol || 8)) g.push([val]);
          else g[g.length - 1].push(val);
        }
        return g;
      };
      const xs = us.map(u => u.x), ys = us.map(u => u.y);
      const gx = buckets(xs), gy = buckets(ys);
      const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys);
      const front = Math.max(...xs);
      const tip = us.filter(u => Math.abs(u.x - front) < 8).length;
      const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cy = us.reduce((s, u) => s + u.y, 0) / us.length;
      const cam = __ts.cam(); cam.x = cx; cam.y = cy; cam.z = v === 3 || v === 1 ? 0.7 : 0.85;
      const close = document.querySelector('#stancePop [data-a=stanceclose]'); if (close) close.click();
      const pop = document.getElementById('stancePop'); if (pop) pop.classList.remove('show');
      const pause = document.querySelector('#bot [data-a=pause]');
      if (pause && !__ts.paused()) pause.click();
      return { n: us.length, form: (S.players[__ts.me()] || {}).form, moving, dx, dy, rows: gx.length, cols: gy.length, tip, parked: us.filter(u => u.park).length, stopped: us.every(u => !u.order) };
    }, v);
    if (ready.n !== 8 || ready.form !== v) fail('formation ' + names[v] + ' should apply: ' + JSON.stringify(ready), srv);
    if (ready.moving !== 0 || !ready.stopped) fail('screenshot must be after units fully stop: ' + JSON.stringify(ready), srv);
    if (v === 0 && !(ready.rows === 3 && ready.cols === 3)) fail('Box should be a 3x3-ish grid: ' + JSON.stringify(ready), srv);
    if (v === 1 && !(ready.dy > ready.dx * 2 && ready.rows === 1)) fail('Line should be a single rank: ' + JSON.stringify(ready), srv);
    if (v === 2 && ready.tip !== 1) fail('Wedge should have one point at the front: ' + JSON.stringify(ready), srv);
    if (v === 3 && !(ready.dx > ready.dy * 2 && ready.cols === 1)) fail('Column should be a single file: ' + JSON.stringify(ready), srv);
    await p.waitForTimeout(200);
    if (v === 0) await shot(p, 'form-reform');
    await shot(p, 'form-' + names[v]);
    console.log('ok form', names[v], ready);
  }
  await p.evaluate(() => { const b = document.querySelector('#stancePop [data-a=stanceclose]'); if (b) b.click(); });
  await p.waitForTimeout(100);

  // ---- factory STANCE formation + rally lineup ----
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS, com = S.ents.find(e => e.owner === me && e.type === 'commander');
    for (const id of (window.__qaUnits || [])) {
      const e = S.byId.get(id); if (!e) continue;
      e.dead = true; S.byId.delete(id);
    }
    S.ents = S.ents.filter(e => !e.dead);
    const t = 'botlab', d = D[t];
    const f = { id: S.nextId++, type: t, owner: me, kind: d.kind, cls: d.cls, x: com.x + 180, y: com.y, px: com.x + 180, py: com.y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: [], order: null, path: null, done: true, prog: 1, nano: 0, dead: false, queue: [], qp: 0, rally: { x: Math.min(S.W - 200, com.x + 700), y: com.y }, rep: 0, form: 0 };
    S.ents.push(f); S.byId.set(f.id, f);
    if (typeof Sim.canPlace === 'function') { /* already done */ }
    window.__qaFac = f.id;
    __ts.sel([f.id]);
  });
  await p.waitForTimeout(250);
  const facStance = await p.evaluate(() => !!document.querySelector('#sel [data-a=stancepop]'));
  if (!facStance) fail('factory should show STANCE so you can pick a formation', srv);
  await p.evaluate(() => document.querySelector('#sel [data-a=stancepop]').click());
  await p.waitForTimeout(200);
  const facPop = await p.evaluate(() => {
    const labs = [...document.querySelectorAll('#stancePop [data-a]')].map(b => b.dataset.a);
    return { form: labs.includes('form'), fire: labs.includes('fire'), move: labs.includes('stance') };
  });
  if (!facPop.form) fail('factory STANCE should include Formation: ' + JSON.stringify(facPop), srv);
  await p.evaluate(() => {
    document.querySelector('#stancePop [data-a=form][data-v="1"]').click();
    const S = __ts.state();
    Sim.step(S, [{ t: 'form', p: __ts.me(), v: 1, ids: [window.__qaFac] }]);
  });
  await p.waitForTimeout(150);
  const facForm = await p.evaluate(() => {
    const f = __ts.state().byId.get(window.__qaFac);
    return f && f.form;
  });
  if (facForm !== 1) fail('picking Line on a factory should set f.form=1, got ' + facForm, srv);
  await p.evaluate(() => { const b = document.querySelector('#stancePop [data-a=stanceclose]'); if (b) b.click(); });

  await p.evaluate(() => {
    const S = __ts.state(), f = S.byId.get(window.__qaFac), p0 = S.players[__ts.me()];
    p0.m = p0.e = p0.capM = p0.capE = 50000;
    Sim.step(S, [{ t: 'queue', p: __ts.me(), id: f.id, u: 'grunt', n: 6 }]);
    const born = [], slots = [];
    for (let i = 0; i < 9000 && born.length < 6; i++) {
      p0.m = p0.e = 50000; Sim.step(S, []);
      for (const e of S.ents) if (e.owner === __ts.me() && e.type === 'grunt' && !born.includes(e.id) && !(window.__qaUnits || []).includes(e.id)) {
        born.push(e.id);
        if (e.order) slots.push({ id: e.id, x: e.order.x, y: e.order.y });
      }
    }
    window.__qaBorn = born;
    const us0 = () => born.map(id => S.byId.get(id)).filter(Boolean);
    for (let i = 0; i < 2400 && us0().some(u => u.order && Math.hypot(u.x - u.order.x, u.y - u.order.y) > 6); i++) Sim.step(S, []);
    for (let i = 0; i < 60; i++) Sim.step(S, []);
    const us = us0();
    const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cy = us.reduce((s, u) => s + u.y, 0) / us.length;
    const cam = __ts.cam(); cam.x = cx; cam.y = cy; cam.z = 0.85;
    const pause = document.querySelector('#bot [data-a=pause]');
    if (pause && !__ts.paused()) pause.click();
  });
  await p.waitForTimeout(300);
  const rallyForm = await p.evaluate(() => {
    const S = __ts.state(), us = (window.__qaBorn || []).map(id => S.byId.get(id)).filter(Boolean);
    if (us.length < 6) return { n: us.length };
    const xs = us.map(u => u.x), ys = us.map(u => u.y);
    return { n: us.length, dx: Math.max(...xs) - Math.min(...xs), dy: Math.max(...ys) - Math.min(...ys) };
  });
  if (rallyForm.n !== 6) fail('factory should have built 6 units: ' + JSON.stringify(rallyForm), srv);
  if (!(rallyForm.dy > rallyForm.dx * 1.1 && rallyForm.dy > 60)) fail('factory Line should line units up at the rally: ' + JSON.stringify(rallyForm), srv);
  await shot(p, 'factory-form');
  console.log('ok factory form', rallyForm);

  // ---- 2p map + minimap (zoomed out, explored so the full world is visible) ----
  const mini2 = await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    if (com) __ts.sel([com.id]);
    const F = __ts.fog();
    if (F) { F.explored.fill(1); }
    for (const pl of S.players) if (pl.explored && pl.explored.fill) pl.explored.fill(1);
    const cam = __ts.cam();
    cam.x = S.W / 2; cam.y = S.H / 2; cam.z = __ts.zMin();
    const mini = document.getElementById('mini');
    const r = mini.getBoundingClientRect();
    return { W: S.W, H: S.H, z: cam.z, mini: { w: Math.round(r.width), h: Math.round(r.height), l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }, vw: innerWidth, vh: innerHeight };
  });
  if (mini2.W !== 4200) fail('2p zoom-out still 4200', srv);
  if (mini2.mini.w < 80 || mini2.mini.h < 80) fail('minimap too small: ' + JSON.stringify(mini2.mini), srv);
  if (mini2.mini.r > mini2.vw + 2 || mini2.mini.b > mini2.vh + 2 || mini2.mini.l < -2 || mini2.mini.t < -2) fail('minimap does not fit the phone: ' + JSON.stringify(mini2), srv);
  await p.waitForTimeout(400);
  await shot(p, 'map-2p');
  console.log('ok 2p map', mini2);

  // ---- 6p map + minimap ----
  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 6, map: 'highlands' }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(4000);
  const world6 = await p.evaluate(() => __ts.state() && ({ W: __ts.state().W, H: __ts.state().H, n: __ts.state().players.length }));
  if (!world6 || world6.W !== 7000 || world6.n !== 6) fail('6p game should be 7000 with 6 players: ' + JSON.stringify(world6), srv);
  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  const mini6 = await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    if (com) __ts.sel([com.id]);
    const F = __ts.fog();
    if (F) { F.explored.fill(1); }
    for (const pl of S.players) if (pl.explored && pl.explored.fill) pl.explored.fill(1);
    const cam = __ts.cam();
    cam.x = S.W / 2; cam.y = S.H / 2; cam.z = __ts.zMin();
    const mini = document.getElementById('mini');
    const r = mini.getBoundingClientRect();
    return { W: S.W, z: cam.z, mini: { w: Math.round(r.width), h: Math.round(r.height), l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }, vw: innerWidth, vh: innerHeight, botH: Math.round((document.getElementById('bot') || {}).getBoundingClientRect ? document.getElementById('bot').getBoundingClientRect().height : 0) };
  });
  if (mini6.mini.r > mini6.vw + 2 || mini6.mini.b > mini6.vh + 2 || mini6.mini.l < -2) fail('6p minimap does not fit: ' + JSON.stringify(mini6), srv);
  await p.waitForTimeout(500);
  await shot(p, 'map-6p');
  console.log('ok 6p map', mini6);

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v7.0.2 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

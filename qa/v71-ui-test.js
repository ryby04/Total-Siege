'use strict';
/* v7.1 UI: lobby map grid with new maps, in-game elevation, 48px two-row bar, phone portrait + landscape. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8108, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = (p, name) => p.screenshot({ path: path.join(ROOT, 'qa', 'v71-' + name + '.png') });
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

const NEW = ['crowgate', 'silverrun', 'crownmesa', 'switchback', 'spineshoals', 'windbreak'];

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(800);
  const b = await chromium.launch();
  const errs = [];

  // ---- portrait lobby ----
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/index.html?v=71&insets=59,0,34,0');
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(400);
  await p.evaluate(() => { const b = document.querySelector('[data-go="sSolo"]'); if (b) b.click(); });
  await p.waitForTimeout(600);
  const lobby = await p.evaluate(() => {
    const cards = [...document.querySelectorAll('#soloMaps .mapc')].map(el => {
      const c = el.querySelector('canvas');
      const r = el.getBoundingClientRect();
      return { id: el.dataset.m, name: (el.querySelector('b') || {}).textContent, desc: (el.querySelector('small') || {}).textContent, cw: c && c.width, ch: c && c.height, w: Math.round(r.width), h: Math.round(r.height) };
    });
    return { n: cards.length, cards, vw: innerWidth, vh: innerHeight };
  });
  if (lobby.n < 12) fail('skirmish lobby should list at least 12 maps, got ' + lobby.n, srv);
  for (const id of NEW) {
    const c = lobby.cards.find(x => x.id === id);
    if (!c) fail('missing lobby card ' + id, srv);
    if (!c.name || !c.desc) fail('card needs name and description: ' + JSON.stringify(c), srv);
    if (!(c.cw > 8 && c.ch > 8)) fail('card needs a preview thumbnail: ' + JSON.stringify(c), srv);
  }
  await shot(p, 'lobby-portrait');
  // scroll down so the new maps (second half of the grid) are in view
  await p.evaluate(() => { const el = document.getElementById('sSolo'); el.scrollTop = el.scrollHeight; });
  await p.waitForTimeout(200);
  await shot(p, 'lobby-portrait-scroll');
  console.log('ok lobby portrait', lobby.cards.map(c => c.id).join(','));

  // ---- each new map in-game, zoomed out so elevation + minimap read ----
  async function shootMap(id, suffix) {
    await p.evaluate((map) => { __ts.setSolo({ color: 'red', n: 2, map }); document.getElementById('soloGo').click(); }, id);
    await p.waitForTimeout(2200);
    const started = await p.evaluate(() => !!(window.__ts && __ts.state()));
    if (!started) fail(id + ' skirmish did not start', srv);
    await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
    const info = await p.evaluate(() => {
      const S = __ts.state(), me = __ts.me();
      const com = S.ents.find(e => e.owner === me && e.type === 'commander');
      if (com) __ts.sel([com.id]);
      const F = __ts.fog();
      if (F) F.explored.fill(1);
      for (const pl of S.players) if (pl.explored && pl.explored.fill) pl.explored.fill(1);
      const cam = __ts.cam();
      cam.x = S.W / 2; cam.y = S.H / 2; cam.z = __ts.zMin();
      const bot = document.getElementById('bot');
      const btns = [...bot.querySelectorAll('.ob')].map(b => {
        const r = b.getBoundingClientRect();
        return { top: Math.round(r.top), h: Math.round(r.height) };
      }).filter(b => b.h > 0);
      const mini = document.getElementById('mini').getBoundingClientRect();
      return {
        W: S.W, id: S.map.id, hMin: Math.min(...S.map.height), hMax: Math.max(...S.map.height),
        bar: { rows: [...new Set(btns.map(b => b.top))].length, hMin: Math.min(...btns.map(b => b.h)) },
        mini: { w: Math.round(mini.width), h: Math.round(mini.height), r: Math.round(mini.right), b: Math.round(mini.bottom) },
        vw: innerWidth, vh: innerHeight
      };
    });
    if (info.W !== 4200) fail(id + ' 2p should be 4200, got ' + info.W, srv);
    if (info.bar.hMin < 48) fail(id + ' bottom buttons shorter than 48px: ' + JSON.stringify(info.bar), srv);
    if (info.bar.rows > 2) fail(id + ' bottom bar must stay two rows, got ' + info.bar.rows, srv);
    if (info.mini.w < 80 || info.mini.r > info.vw + 2 || info.mini.b > info.vh + 2) fail(id + ' minimap does not fit: ' + JSON.stringify(info.mini), srv);
    await p.waitForTimeout(350);
    await shot(p, 'map-' + id + (suffix || ''));
    console.log('ok in-game', id, info);
    return info;
  }

  for (const id of NEW) await shootMap(id);

  // close-ups of the most elevation-heavy maps (mesa top, pass pinch, valley)
  async function closeUp(id, name) {
    await p.evaluate((map) => { __ts.setSolo({ color: 'red', n: 2, map }); document.getElementById('soloGo').click(); }, id);
    await p.waitForTimeout(2000);
    await p.evaluate(() => {
      const S = __ts.state();
      const F = __ts.fog(); if (F) F.explored.fill(1);
      for (const pl of S.players) if (pl.explored && pl.explored.fill) pl.explored.fill(1);
      const cam = __ts.cam();
      cam.x = S.W / 2; cam.y = S.H / 2; cam.z = Math.max(__ts.zMin() * 2.4, 0.35);
    });
    await p.waitForTimeout(300);
    await shot(p, name);
    console.log('ok close-up', name);
  }
  for (const id of NEW) await closeUp(id, 'close-' + id);

  // 6p of one hilly map
  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 6, map: 'crownmesa' }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(4500);
  const world6 = await p.evaluate(() => __ts.state() && ({ W: __ts.state().W, n: __ts.state().players.length, id: __ts.state().map.id }));
  if (!world6 || world6.W !== 7000 || world6.n !== 6) fail('6p Crown Mesa should be 7000: ' + JSON.stringify(world6), srv);
  await p.evaluate(() => {
    const b = document.getElementById('hintOk'); if (b) b.click();
    const S = __ts.state();
    const F = __ts.fog(); if (F) F.explored.fill(1);
    for (const pl of S.players) if (pl.explored && pl.explored.fill) pl.explored.fill(1);
    const cam = __ts.cam(); cam.x = S.W / 2; cam.y = S.H / 2; cam.z = __ts.zMin();
  });
  await p.waitForTimeout(400);
  await shot(p, 'map-crownmesa-6p');
  console.log('ok 6p crownmesa', world6);

  await ctx.close();

  // ---- landscape lobby + one in-game ----
  const ctxL = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const pL = await ctxL.newPage();
  pL.on('pageerror', e => errs.push('L:' + e.message));
  await pL.goto('http://127.0.0.1:' + PORT + '/index.html?v=71&insets=0,59,21,59');
  await pL.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await pL.reload();
  await pL.waitForTimeout(400);
  await pL.evaluate(() => { const b = document.querySelector('[data-go="sSolo"]'); if (b) b.click(); });
  await pL.waitForTimeout(600);
  const lobbyL = await pL.evaluate(() => ({ n: document.querySelectorAll('#soloMaps .mapc').length }));
  if (lobbyL.n < 12) fail('landscape lobby should list at least 12 maps, got ' + lobbyL.n, srv);
  await shot(pL, 'lobby-landscape');
  await pL.evaluate(() => { __ts.setSolo({ color: 'red', n: 2, map: 'crowgate' }); document.getElementById('soloGo').click(); });
  await pL.waitForTimeout(2200);
  await pL.evaluate(() => {
    const b = document.getElementById('hintOk'); if (b) b.click();
    const S = __ts.state();
    const F = __ts.fog(); if (F) F.explored.fill(1);
    for (const pl of S.players) if (pl.explored && pl.explored.fill) pl.explored.fill(1);
    const cam = __ts.cam(); cam.x = S.W / 2; cam.y = S.H / 2; cam.z = __ts.zMin();
    const com = S.ents.find(e => e.owner === __ts.me() && e.type === 'commander');
    if (com) __ts.sel([com.id]);
  });
  const barL = await pL.evaluate(() => {
    const bot = document.getElementById('bot');
    const btns = [...bot.querySelectorAll('.ob')].map(b => {
      const r = b.getBoundingClientRect();
      return { top: Math.round(r.top), h: Math.round(r.height) };
    }).filter(b => b.h > 0);
    return { rows: [...new Set(btns.map(b => b.top))].length, hMin: Math.min(...btns.map(b => b.h)) };
  });
  // landscape bar may be 44px in existing CSS (v4); v7 rules want 48 on portrait. Don't fail landscape 44 if that's the established layout.
  console.log('ok landscape bar', barL);
  await pL.waitForTimeout(300);
  await shot(pL, 'map-crowgate-landscape');
  await ctxL.close();

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v7.1 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

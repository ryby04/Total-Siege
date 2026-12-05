'use strict';
/* v7.1.1 UI: Damascus Trail lobby thumb, full map + minimap, D/cross close-up. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8110, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = (p, name) => p.screenshot({ path: path.join(ROOT, 'qa', 'v711-' + name + '.png') });
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(800);
  const b = await chromium.launch();
  const errs = [];

  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/index.html?v=711&insets=59,0,34,0');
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
    return { n: cards.length, cards };
  });
  if (lobby.n < 10) fail('skirmish lobby should still list Damascus Trail and the v7.1 maps, got ' + lobby.n, srv);
  const card = lobby.cards.find(x => x.id === 'damascus');
  if (!card) fail('missing lobby card damascus', srv);
  if (card.name !== 'Damascus Trail' || !card.desc) fail('card needs name and description: ' + JSON.stringify(card), srv);
  if (!(card.cw > 8 && card.ch > 8)) fail('card needs a preview thumbnail', srv);
  // Scroll the Damascus Trail card into view for the lobby screenshot
  await p.evaluate(() => {
    const el = document.querySelector('#soloMaps .mapc[data-m="damascus"]');
    const sc = document.getElementById('sSolo');
    if (el && sc) {
      const r = el.getBoundingClientRect(), s = sc.getBoundingClientRect();
      sc.scrollTop += (r.top - s.top) - 80;
    }
  });
  await p.waitForTimeout(250);
  await shot(p, 'lobby');
  console.log('ok lobby', card);

  // Full map + minimap, zoomed out, fog cleared
  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 2, map: 'damascus' }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(2200);
  const started = await p.evaluate(() => !!(window.__ts && __ts.state()));
  if (!started) fail('Damascus Trail skirmish did not start', srv);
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
  if (info.W !== 4200) fail('2p should be 4200, got ' + info.W, srv);
  if (info.id !== 'damascus') fail('wrong map: ' + info.id, srv);
  if (info.bar.hMin < 48) fail('bottom buttons shorter than 48px: ' + JSON.stringify(info.bar), srv);
  if (info.bar.rows > 2) fail('bottom bar must stay two rows, got ' + info.bar.rows, srv);
  if (info.mini.w < 80 || info.mini.r > info.vw + 2 || info.mini.b > info.vh + 2) fail('minimap does not fit: ' + JSON.stringify(info.mini), srv);
  await p.waitForTimeout(350);
  await shot(p, 'map');
  console.log('ok full map', info);

  // Close-up of the D mesa and carved cross
  await p.evaluate(() => {
    const S = __ts.state();
    const cam = __ts.cam();
    const sc = 0.56 * S.W / 360;
    // Centre on the D (logo 250, 270) at a zoom that keeps the whole letter and the carved cross in frame
    cam.x = S.W / 2; cam.y = S.H / 2 + (270 - 258) * sc;
    cam.z = Math.max(__ts.zMin() * 1.8, 0.28);
  });
  await p.waitForTimeout(300);
  await shot(p, 'close');
  console.log('ok close-up');

  // 6p zoomed-out as a secondary view
  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 6, map: 'damascus' }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(4500);
  const world6 = await p.evaluate(() => __ts.state() && ({ W: __ts.state().W, n: __ts.state().players.length, id: __ts.state().map.id }));
  if (!world6 || world6.W !== 7000 || world6.n !== 6 || world6.id !== 'damascus') fail('6p should be 7000: ' + JSON.stringify(world6), srv);
  await p.evaluate(() => {
    const b = document.getElementById('hintOk'); if (b) b.click();
    const S = __ts.state();
    const F = __ts.fog(); if (F) F.explored.fill(1);
    for (const pl of S.players) if (pl.explored && pl.explored.fill) pl.explored.fill(1);
    const cam = __ts.cam(); cam.x = S.W / 2; cam.y = S.H / 2; cam.z = __ts.zMin();
  });
  await p.waitForTimeout(400);
  await shot(p, 'map-6p');
  console.log('ok 6p', world6);

  await ctx.close();

  // Landscape lobby (card visible) + in-game
  const ctxL = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const pL = await ctxL.newPage();
  pL.on('pageerror', e => errs.push('L:' + e.message));
  await pL.goto('http://127.0.0.1:' + PORT + '/index.html?v=711&insets=0,59,21,59');
  await pL.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await pL.reload();
  await pL.waitForTimeout(400);
  await pL.evaluate(() => { const b = document.querySelector('[data-go="sSolo"]'); if (b) b.click(); });
  await pL.waitForTimeout(600);
  const lobbyL = await pL.evaluate(() => ({ n: document.querySelectorAll('#soloMaps .mapc').length }));
  if (lobbyL.n < 10) fail('landscape lobby should still list the kept maps, got ' + lobbyL.n, srv);
  await pL.evaluate(() => {
    const el = document.querySelector('#soloMaps .mapc[data-m="damascus"]');
    const sc = document.getElementById('sSolo') || document.getElementById('sLobby') || document.body;
    if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (sc && sc.scrollWidth > sc.clientWidth) sc.scrollLeft = sc.scrollWidth;
  });
  await pL.waitForTimeout(250);
  await shot(pL, 'lobby-landscape');
  await pL.evaluate(() => { __ts.setSolo({ color: 'red', n: 2, map: 'damascus' }); document.getElementById('soloGo').click(); });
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
  await pL.waitForTimeout(300);
  await shot(pL, 'map-landscape');
  await ctxL.close();

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v7.1.1 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

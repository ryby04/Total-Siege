'use strict';
/* v6.2 HUD / screen fit: simulated iPhone insets. Does not change map size. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8096, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const errs = [];
  const track = p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };
  const url = (ins) => 'http://127.0.0.1:' + PORT + '/index.html?v=62' + (ins ? '&insets=' + ins : '');

  const measure = () => {
    const vw = innerWidth, vh = innerHeight;
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const overflowX = [];
    for (const el of document.querySelectorAll('#top, #bot, #side, #sideTab, #toast, #tut, #sdAsk, .scr.show, #sGuide .ghead, #gBack, #gCats, #gList, #sMenu, #sLoad, #sHelp, #sLobby, #over')) {
      if (!el || (el.offsetParent === null && !el.classList.contains('show') && el.id !== 'sideTab')) continue;
      const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 && r.height < 1) continue;
      if (r.left < -1 || r.right > vw + 1) overflowX.push({ id: el.id || el.className, l: Math.round(r.left), r: Math.round(r.right), vw });
    }
    // chips fully visible
    const chips = [...document.querySelectorAll('#gCats .ob')].map(c => { const r = c.getBoundingClientRect(); return { t: c.textContent, l: r.left, r: r.right, visible: r.right <= vw + 1 && r.left >= -1 && r.width > 8 }; });
    const back = document.getElementById('gBack');
    const backB = back && getComputedStyle(document.getElementById('sGuide')).display !== 'none' ? box(back) : null;
    const cs = getComputedStyle(document.documentElement);
    const sat = parseFloat(cs.getPropertyValue('--sat')) || 0;
    const sab = parseFloat(cs.getPropertyValue('--sab')) || 0;
    const play = (window.__ts && __ts.play) ? __ts.play() : null;
    const top = box(document.getElementById('top'));
    const bot = box(document.getElementById('bot'));
    const side = document.getElementById('side');
    const sideHidden = side && side.classList.contains('hide');
    const sideB = sideHidden ? null : box(side);
    let overlap = [];
    if (play && top && bot) {
      if (play.t < top.b - 2) overlap.push('play.t ' + play.t + ' under top ' + top.b);
      if (play.b > bot.t + 2) overlap.push('play.b ' + play.b + ' under bot ' + bot.t);
      if (sideB && play.l < sideB.r - 2) overlap.push('play.l ' + play.l + ' under side ' + sideB.r);
    }
    const botGap = bot ? Math.abs(vh - bot.b) : null;
    const botAboveInset = bot ? (vh - sab) - bot.b : null;
    const cam = (window.__ts && __ts.cam) ? __ts.cam() : null;
    const zMin = (window.__ts && __ts.zMin) ? __ts.zMin() : null;
    const mapW = (window.__ts && __ts.state()) ? __ts.state().W : 0;
    return { vw, vh, sat, sab, overflowX, chips, back: backB, play, top, bot, sideHidden, overlap, botGap, botAboveInset, z: cam && cam.z, zMin, mapW, canFitMap: play && mapW ? play.w / zMin + 1 >= mapW : null };
  };

  async function startSolo(p) {
    await p.waitForTimeout(350);
    await p.evaluate(() => { document.querySelector('[data-go=sSolo]').click(); });
    await p.waitForTimeout(250);
    await p.evaluate(() => document.getElementById('soloGo').click());
    await p.waitForTimeout(1400);
    if (!(await p.evaluate(() => !!(window.__ts && __ts.state())))) fail('skirmish did not start', srv);
  }

  const layouts = [
    { name: 'game-portrait', w: 393, h: 852, ins: '59,0,34,0', touch: true, shot: 'game-portrait.png' },
    { name: 'game-portrait-small', w: 375, h: 667, ins: '20,0,0,0', touch: true, shot: 'game-portrait-small.png' },
    { name: 'game-landscape', w: 852, h: 393, ins: '0,59,21,59', touch: true, shot: 'game-landscape.png' }
  ];

  for (const L of layouts) {
    const opts = { viewport: { width: L.w, height: L.h }, deviceScaleFactor: L.touch ? 2 : 1, hasTouch: !!L.touch, isMobile: !!L.touch };
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage(); track(p);
    await p.goto(url(L.ins));
    await startSolo(p);
    await p.waitForTimeout(300);
    const m = await p.evaluate(measure);
    if (m.overflowX.length) fail(L.name + ' HUD overflow: ' + JSON.stringify(m.overflowX), srv);
    if (m.overlap.length) fail(L.name + ' play rect overlaps HUD: ' + m.overlap.join('; '), srv);
    if (m.botGap > 2) fail(L.name + ' bottom bar not at screen bottom (gap ' + m.botGap + ')', srv);
    if (m.bot && m.bot.b < m.vh - m.sab - 8) fail(L.name + ' bottom bar sits too high above the inset (edge ' + m.bot.b + ', inset at ' + (m.vh - m.sab) + ')', srv);
    if (L.touch && Math.min(m.vw, m.vh) < 500 && m.z >= 0.85) fail(L.name + ' phone default zoom still too tight: z=' + m.z, srv);
    if (m.canFitMap !== true) fail(L.name + ' min zoom cannot fit map width (zMin=' + m.zMin + ' play.w=' + (m.play && m.play.w) + ' mapW=' + m.mapW + ')', srv);
    await p.screenshot({ path: path.join(ROOT, 'qa', L.shot) });
    console.log('ok', L.name, JSON.stringify({ z: Math.round(m.z * 1000) / 1000, zMin: Math.round(m.zMin * 1000) / 1000, play: m.play && { l: Math.round(m.play.l), t: Math.round(m.play.t), b: Math.round(m.play.b), w: Math.round(m.play.w), h: Math.round(m.play.h) }, bot: m.bot && { t: Math.round(m.bot.t), b: Math.round(m.bot.b), h: Math.round(m.bot.h) }, topH: m.top && Math.round(m.top.h), sab: m.sab }));

    if (L.name === 'game-portrait') {
      // Field Guide
      await p.evaluate(() => document.getElementById('menuB').click());
      await p.waitForTimeout(250);
      await p.screenshot({ path: path.join(ROOT, 'qa/menu-portrait.png') });
      const menu = await p.evaluate(measure);
      if (menu.overflowX.length) fail('menu-portrait overflow: ' + JSON.stringify(menu.overflowX), srv);
      const menuHead = await p.evaluate(() => {
        const s = document.getElementById('sMenu');
        const r = s.getBoundingClientRect();
        const first = s.querySelector('h2').getBoundingClientRect();
        const cs = getComputedStyle(document.documentElement);
        return { sat: parseFloat(cs.getPropertyValue('--sat')) || 0, firstTop: first.top, shown: s.classList.contains('show') };
      });
      if (!menuHead.shown) fail('menu not shown', srv);
      if (menuHead.firstTop < menuHead.sat - 1) fail('menu title under the notch: top ' + menuHead.firstTop + ' sat ' + menuHead.sat, srv);
      console.log('ok menu-portrait, title below inset', Math.round(menuHead.firstTop));

      await p.evaluate(() => document.getElementById('mGuide').click());
      await p.waitForTimeout(400);
      const g = await p.evaluate(measure);
      if (!g.back) fail('Field Guide Back missing', srv);
      if (g.back.t < g.sat) fail('Field Guide Back under the top inset: top ' + g.back.t + ' sat ' + g.sat, srv);
      const vis = await p.evaluate(() => {
        const b = document.getElementById('gBack');
        const st = getComputedStyle(b);
        return { opacity: parseFloat(st.opacity), display: st.display, bg: st.backgroundColor, h: b.getBoundingClientRect().height };
      });
      if (!(vis.opacity > 0.9) || vis.h < 30) fail('Field Guide Back not clearly visible: ' + JSON.stringify(vis), srv);
      const missed = (g.chips || []).filter(c => !c.visible);
      if (missed.length) fail('category chips not reachable: ' + JSON.stringify(missed), srv);
      if (!(g.chips && g.chips.length >= 5)) fail('expected category chips, got ' + JSON.stringify(g.chips), srv);
      if (g.overflowX.length) fail('guide overflow: ' + JSON.stringify(g.overflowX), srv);
      await p.screenshot({ path: path.join(ROOT, 'qa/guide-portrait.png') });
      console.log('ok guide-portrait, Back top', Math.round(g.back.t), 'sat', g.sat, 'chips', g.chips.map(c => c.t).join(', '));
    }
    await ctx.close();
  }

  // laptop: default zoom unchanged, play rect still clears the HUD
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    const p = await ctx.newPage(); track(p);
    await p.goto(url(null));
    await startSolo(p);
    const m = await p.evaluate(measure);
    if (Math.abs(m.z - 1.1) > 0.05) fail('laptop default zoom changed: z=' + m.z, srv);
    if (m.overlap.length) fail('laptop play rect overlaps HUD: ' + m.overlap.join('; '), srv);
    if (m.overflowX.length) fail('laptop HUD overflow: ' + JSON.stringify(m.overflowX), srv);
    console.log('ok laptop fit, z=' + m.z);
    await ctx.close();
  }

  await b.close();
  if (errs.length) fail('page errors: ' + JSON.stringify(errs), srv);
  console.log('ok no page errors');
  console.log('v6.2 hud-fit tests passed');
  srv.kill();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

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
  const url = (ins) => 'http://127.0.0.1:' + PORT + '/index.html?v=63' + (ins ? '&insets=' + ins : '');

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
    const playBotGap = (play && bot) ? (bot.t - play.b) : null;
    const row = document.querySelector('#top .rb .row');
    const tbtn = document.querySelector('#top .tbtn');
    const lum = (rgb) => {
      const m = String(rgb || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/);
      if (!m) return 0;
      const a = m[4] === undefined ? 1 : +m[4];
      const to = v => { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return (0.2126 * to(+m[1]) + 0.7152 * to(+m[2]) + 0.0722 * to(+m[3])) * a;
    };
    const contrast = { opacity: 1, topOpacity: 1, fontSize: 0, ratio: 0, bgAlpha: 1, btnBorder: '' };
    if (row && top) {
      const rs = getComputedStyle(row), ts = getComputedStyle(document.getElementById('top'));
      contrast.opacity = parseFloat(rs.opacity);
      contrast.topOpacity = parseFloat(ts.opacity);
      contrast.fontSize = parseFloat(rs.fontSize);
      const bg = ts.backgroundColor, fg = rs.color;
      const L1 = lum(fg), L2 = lum(bg);
      contrast.ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const bm = String(ts.backgroundColor).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/);
      contrast.bgAlpha = bm && bm[4] !== undefined ? +bm[4] : 1;
      if (tbtn) contrast.btnBorder = getComputedStyle(tbtn).borderTopColor;
    }
    const handles = [];
    for (const el of document.querySelectorAll('body *')) {
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 6 || r.height < 20 || r.width > 40 || r.height > 90) continue;
      if (r.left > 6 || r.right < 8) continue;
      if (r.top < (top ? top.b + 8 : 80) || r.bottom > (bot ? bot.t - 8 : vh - 40)) continue;
      handles.push({ id: el.id || el.className, t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
    }
    const sidePeek = (() => {
      if (!side || !side.classList.contains('hide')) return false;
      const st = getComputedStyle(side);
      if (st.visibility === 'hidden' || st.display === 'none') return false;
      const r = side.getBoundingClientRect();
      return r.right > 2 && r.width > 2;
    })();
    const vhVar = parseFloat(cs.getPropertyValue('--vh')) || 0;
    return { vw, vh, sat, sab, overflowX, chips, back: backB, play, top, bot, sideHidden, overlap, botGap, botAboveInset, playBotGap, z: cam && cam.z, zMin, mapW, canFitMap: play && mapW ? play.w / zMin + 1 >= mapW : null, contrast, handles, sidePeek, vhVar };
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
    if (m.top && m.top.t < m.sat - 1) fail(L.name + ' top bar under the inset: top ' + m.top.t + ' sat ' + m.sat, srv);
    if (m.playBotGap != null && m.playBotGap > 8) fail(L.name + ' gap between play-rect and bottom bar is ' + m.playBotGap, srv);
    if (m.contrast.topOpacity < 0.99 || m.contrast.opacity < 0.99) fail(L.name + ' top bar text/bar not fully opaque: ' + JSON.stringify(m.contrast), srv);
    if (m.contrast.bgAlpha < 0.99) fail(L.name + ' top bar background not opaque: ' + JSON.stringify(m.contrast), srv);
    if (m.contrast.ratio < 3) fail(L.name + ' top bar text contrast too low: ' + JSON.stringify(m.contrast), srv);
    if (Math.abs(m.vhVar - m.vh) > 2) fail(L.name + ' --vh ' + m.vhVar + ' != innerHeight ' + m.vh, srv);
    if (L.touch && Math.min(m.vw, m.vh) < 500 && m.z >= 0.85) fail(L.name + ' phone default zoom still too tight: z=' + m.z, srv);
    if (m.canFitMap !== true) fail(L.name + ' min zoom cannot fit map width (zMin=' + m.zMin + ' play.w=' + (m.play && m.play.w) + ' mapW=' + m.mapW + ')', srv);
    await p.screenshot({ path: path.join(ROOT, 'qa', L.shot) });
    console.log('ok', L.name, JSON.stringify({ z: Math.round(m.z * 1000) / 1000, zMin: Math.round(m.zMin * 1000) / 1000, play: m.play && { l: Math.round(m.play.l), t: Math.round(m.play.t), b: Math.round(m.play.b), w: Math.round(m.play.w), h: Math.round(m.play.h) }, bot: m.bot && { t: Math.round(m.bot.t), b: Math.round(m.bot.b), h: Math.round(m.bot.h) }, topH: m.top && Math.round(m.top.h), sab: m.sab }));

    if (L.name === 'game-portrait') {
      if (m.contrast.fontSize > 11.5) fail('portrait top bar font should stay compact (v6.3 size), got ' + m.contrast.fontSize, srv);
      // exactly one left-edge handle when the side panel is collapsed
      const handles = await p.evaluate(() => {
        document.getElementById('side').classList.add('hide');
        if (window.__ts) { __ts.syncViewport && __ts.syncViewport(); }
        const vw = innerWidth, vh = innerHeight;
        const top = document.getElementById('top').getBoundingClientRect();
        const bot = document.getElementById('bot').getBoundingClientRect();
        const list = [];
        for (const el of document.querySelectorAll('body *')) {
          const st = getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 6 || r.height < 20 || r.width > 40 || r.height > 90) continue;
          if (r.left > 6 || r.right < 8) continue;
          if (r.top < top.bottom + 4 || r.bottom > bot.top - 4) continue;
          list.push({ id: el.id || el.className, t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
        }
        const side = document.getElementById('side');
        const ss = getComputedStyle(side), sr = side.getBoundingClientRect();
        const peek = !(ss.visibility === 'hidden' || ss.display === 'none' || sr.right <= 2 || sr.width < 2);
        const tab = document.getElementById('sideTab');
        const tr = tab.getBoundingClientRect(), tst = getComputedStyle(tab);
        return { list, peek, tabShown: tst.display !== 'none' && tst.visibility !== 'hidden' && tr.width > 8, tabId: tab.id };
      });
      if (handles.peek) fail('old side panel still peeks when hidden', srv);
      if (!handles.tabShown) fail('side handle missing when panel is hidden', srv);
      if (handles.list.length !== 1) fail('expected exactly one left-edge handle, got ' + JSON.stringify(handles.list), srv);
      if (handles.list[0].id !== 'sideTab') fail('left-edge handle should be #sideTab, got ' + JSON.stringify(handles.list), srv);
      console.log('ok one left-edge handle', JSON.stringify(handles.list));
      await p.evaluate(() => document.getElementById('side').classList.remove('hide'));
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

  // PWA quirk: env() insets reported as 0 on standalone-like phone viewports (fallback must still inset)
  for (const L of [
    { name: 'game-portrait-real', w: 393, h: 852, ins: '0,0,0,0', touch: true, shot: 'game-portrait-real.png', expectSat: 59, expectSab: 34 },
    { name: 'game-portrait-430', w: 430, h: 932, ins: '0,0,0,0', touch: true, shot: 'game-portrait-430.png', expectSat: 59, expectSab: 34 }
  ]) {
    const ctx = await b.newContext({ viewport: { width: L.w, height: L.h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage(); track(p);
    await p.goto(url(L.ins));
    await startSolo(p);
    const m = await p.evaluate(measure);
    if (Math.abs(m.sat - L.expectSat) > 0.5) fail(L.name + ' fallback sat expected ' + L.expectSat + ' got ' + m.sat, srv);
    if (Math.abs(m.sab - L.expectSab) > 0.5) fail(L.name + ' fallback sab expected ' + L.expectSab + ' got ' + m.sab, srv);
    if (m.top.t < m.sat - 1) fail(L.name + ' top bar under inset: ' + m.top.t + ' sat ' + m.sat, srv);
    if (m.overflowX.length) fail(L.name + ' HUD overflow: ' + JSON.stringify(m.overflowX), srv);
    if (m.overlap.length) fail(L.name + ' play overlaps HUD: ' + m.overlap.join('; '), srv);
    if (m.playBotGap != null && m.playBotGap > 8) fail(L.name + ' play/bar gap ' + m.playBotGap, srv);
    if (m.botGap > 2) fail(L.name + ' bar not at window bottom (gap ' + m.botGap + ')', srv);
    if (m.bot.b < m.vh - m.sab - 8) fail(L.name + ' bar too high above inset', srv);
    if (m.contrast.opacity < 0.99 || m.contrast.topOpacity < 0.99 || m.contrast.ratio < 3) fail(L.name + ' top contrast ' + JSON.stringify(m.contrast), srv);
    if (m.z >= 0.85) fail(L.name + ' phone zoom too tight: z=' + m.z, srv);
    await p.screenshot({ path: path.join(ROOT, 'qa', L.shot) });
    console.log('ok', L.name, JSON.stringify({ sat: m.sat, sab: m.sab, topT: Math.round(m.top.t), bot: { t: Math.round(m.bot.t), b: Math.round(m.bot.b) }, z: Math.round(m.z * 1000) / 1000, contrast: Math.round(m.contrast.ratio * 10) / 10, font: m.contrast.fontSize }));
    await ctx.close();
  }

  // innerHeight differs from 100vh: layout must follow innerHeight, not the shorter 100vh box
  {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage(); track(p);
    await p.goto(url('59,0,34,0'));
    await startSolo(p);
    const m = await p.evaluate(async () => {
      document.documentElement.style.setProperty('height', (innerHeight - 80) + 'px');
      document.body.style.height = (innerHeight - 80) + 'px';
      if (window.__ts && __ts.syncViewport) __ts.syncViewport();
      await new Promise(r => setTimeout(r, 50));
      const vh = innerHeight;
      const bot = document.getElementById('bot').getBoundingClientRect();
      const top = document.getElementById('top').getBoundingClientRect();
      const play = __ts.play();
      const vhVar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vh')) || 0;
      const bodyH = document.body.getBoundingClientRect().height;
      return { vh, vhVar, bodyH, botB: bot.bottom, botT: bot.top, playB: play.b, sat: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0, topT: top.top };
    });
    if (Math.abs(m.vhVar - m.vh) > 2) fail('syncViewport --vh ' + m.vhVar + ' != innerHeight ' + m.vh, srv);
    if (Math.abs(m.bodyH - m.vh) > 2) fail('body height followed 100vh/spoof (' + m.bodyH + ') not innerHeight ' + m.vh, srv);
    if (Math.abs(m.botB - m.vh) > 2) fail('bottom bar not at innerHeight after 100vh spoof (bot.b=' + m.botB + ' vh=' + m.vh + ')', srv);
    if (m.botT - m.playB > 8) fail('play/bar gap after 100vh spoof: ' + (m.botT - m.playB), srv);
    if (m.topT < m.sat - 1) fail('top bar under inset after 100vh spoof', srv);
    await p.screenshot({ path: path.join(ROOT, 'qa/game-portrait-vh.png') });
    console.log('ok innerHeight vs 100vh spoof', JSON.stringify(m));
    await ctx.close();
  }

  // resumed save: old zoomed-in camera must clamp down to the phone default (position kept)
  {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage(); track(p);
    await p.goto(url('59,0,34,0'));
    await startSolo(p);
    const z = await p.evaluate(() => {
      const before = Object.assign({}, __ts.cam());
      const defZ = __ts.defaultZoom();
      const sv = __ts.saveData();
      sv.cam = { x: before.x, y: before.y, z: 1.2 };
      __ts.loadSolo(sv);
      const after = Object.assign({}, __ts.cam());
      return { beforeZ: before.z, defZ, afterZ: after.z, xOk: Math.abs(after.x - before.x) < 1, yOk: Math.abs(after.y - before.y) < 80 };
    });
    if (z.afterZ > z.defZ + 0.02) fail('saved zoom not clamped to phone default: ' + JSON.stringify(z), srv);
    if (z.afterZ >= 0.95) fail('loaded camera still zoomed in: ' + JSON.stringify(z), srv);
    if (!z.xOk) fail('load zoom clamp moved camera x: ' + JSON.stringify(z), srv);
    console.log('ok save zoom clamp', z);
    await ctx.close();
  }

  await b.close();
  if (errs.length) fail('page errors: ' + JSON.stringify(errs), srv);
  console.log('ok no page errors');
  console.log('v6.2 hud-fit tests passed');
  srv.kill();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

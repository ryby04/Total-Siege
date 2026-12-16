'use strict';
/* v6.4 UI: bigger bottom buttons, AI difficulty setup, Select panel, phone controls. */
const { spawn } = require('child_process');
const path = require('path');
const Sim = require('../sim.js');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8097, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const errs = [];
  const url = 'http://127.0.0.1:' + PORT + '/index.html?v=64&insets=59,0,34,0';
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '0'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(400);

  // --- skirmish setup: Easy / Medium / Hard per AI ---
  await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
  await p.waitForTimeout(300);
  const setup = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('#soloDiff .airow')].map(r => ({
      label: r.querySelector('b') && r.querySelector('b').textContent,
      diffs: [...r.querySelectorAll('[data-diff]')].map(b => ({ t: b.textContent.trim(), on: b.classList.contains('on'), h: b.getBoundingClientRect().height }))
    }));
    return { rows, shown: document.getElementById('sSolo').classList.contains('show') };
  });
  if (!setup.shown) fail('skirmish setup not shown', srv);
  if (setup.rows.length < 3) fail('expected a difficulty row per AI, got ' + JSON.stringify(setup.rows), srv);
  if (!setup.rows.every(r => r.diffs.map(d => d.t).join() === 'Easy,Medium,Hard')) fail('each AI needs Easy/Medium/Hard: ' + JSON.stringify(setup.rows), srv);
  if (!setup.rows.every(r => r.diffs.every(d => d.h >= 44))) fail('difficulty buttons too small: ' + JSON.stringify(setup.rows), srv);
  await p.screenshot({ path: path.join(ROOT, 'qa/v64-solo-setup.png') });
  console.log('ok skirmish difficulty UI', setup.rows.length, 'AI rows');

  // set first AI to easy (visible choice) then deploy
  await p.evaluate(() => {
    const b = document.querySelector('#soloDiff [data-ai="0"][data-diff="easy"]');
    if (b) b.click();
  });
  await p.waitForTimeout(150);
  await p.evaluate(() => document.getElementById('soloGo').click());
  await p.waitForTimeout(1600);
  if (!(await p.evaluate(() => !!(window.__ts && __ts.state())))) fail('skirmish did not start', srv);
  const world = await p.evaluate(() => ({ W: __ts.state().W, H: __ts.state().H, diffs: __ts.state().players.map(p => p.diff) }));
  if (world.W < 4200 || world.H < 4200) fail('2p world should be at least 4200, got ' + JSON.stringify(world), srv);
  if (world.diffs[1] !== 'easy') fail('first AI should be easy, got ' + JSON.stringify(world.diffs), srv);
  console.log('ok world size unchanged, AI diffs', world.diffs);

  // dismiss first hint if present, after a hint screenshot
  const hintOn = await p.evaluate(() => document.getElementById('hint').classList.contains('show'));
  if (hintOn) await p.screenshot({ path: path.join(ROOT, 'qa/v64-hints.png') });
  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  await p.waitForTimeout(200);

  // --- bigger bottom buttons ---
  const bot = await p.evaluate(() => {
    const btns = [...document.querySelectorAll('#bot .ob')].map(b => {
      const r = b.getBoundingClientRect();
      return { t: b.textContent.trim(), h: Math.round(r.height), w: Math.round(r.width) };
    });
    const bar = document.getElementById('bot').getBoundingClientRect();
    return { btns, barH: Math.round(bar.height), labels: btns.map(b => b.t), select: btns.find(b => b.t === 'SELECT') };
  });
  if (!bot.select) fail('SELECT is not in the bottom bar: ' + bot.labels.join(', '), srv);
  if (bot.btns.some(b => b.h < 48)) fail('bottom buttons shorter than 48px: ' + JSON.stringify(bot.btns), srv);
  console.log('ok bottom buttons', bot.labels.join(', '), 'h', bot.btns[0].h);

  await p.screenshot({ path: path.join(ROOT, 'qa/v64-game-portrait.png') });

  // --- Select panel: docked above the bar, not over the centre, no pause ---
  await p.evaluate(() => { const S = __ts.state(), me = __ts.me(), c = S.ents.find(e => e.owner === me && e.type === 'commander'); for (const [t, dx] of [['dart', 90], ['dart', 120], ['grunt', 150], ['grunt', 180], ['hawk', 210]]) Sim.addEnt(S, me, t, c.x + dx, c.y + 60); });
  await p.waitForTimeout(100);
  await p.evaluate(() => __ts.toggleSelPick());
  await p.waitForTimeout(200);
  const panel = await p.evaluate(() => {
    const el = document.getElementById('selPick'), bot = document.getElementById('bot');
    const r = el.getBoundingClientRect(), b = bot.getBoundingClientRect();
    const cats = [...el.querySelectorAll('.sp-cats .chip')].map(x => (x.childNodes[0].textContent || '').trim().toUpperCase());
    const types = [...el.querySelectorAll('[data-type]')].map(x => ({ t: x.dataset.type, n: x.textContent.trim(), h: x.getBoundingClientRect().height }));
    return {
      shown: el.classList.contains('show'),
      paused: __ts.paused(),
      top: r.top, bottom: r.bottom, height: r.height, vw: innerWidth, vh: innerHeight,
      botTop: b.top, gap: Math.abs(b.top - r.bottom),
      cats, types, mid: innerHeight / 2
    };
  });
  if (!panel.shown) fail('Select panel did not open', srv);
  if (panel.paused) fail('Select panel paused the game', srv);
  if (panel.top < panel.vh * 0.45) fail('Select panel covers the map centre (top ' + panel.top + ' mid ' + panel.mid + ')', srv);
  if (panel.gap > 8) fail('Select panel not docked to the bottom bar (gap ' + panel.gap + ')', srv);
  const need = ['ARMY', 'VEHICLES', 'BOTS', 'AIR'];
  if (panel.cats.includes('COMMANDERS')) fail('Commanders chip shows with only one commander', srv);
  if (new Set(panel.cats).size !== panel.cats.length) fail('duplicate chips: ' + panel.cats, srv);
  if (!need.every(c => panel.cats.includes(c))) fail('missing category buttons: ' + JSON.stringify(panel.cats), srv);
  if (panel.types.some(t => t.t === 'commander')) fail('Commander should not repeat in the type row (CMDR selects it): ' + JSON.stringify(panel.types), srv);
  const firstType = panel.types[0].t;
  if (panel.types.some(t => t.h < 44)) fail('type buttons too small: ' + JSON.stringify(panel.types), srv);
  await p.screenshot({ path: path.join(ROOT, 'qa/v64-select-panel.png') });
  console.log('ok select panel', JSON.stringify({ cats: panel.cats, types: panel.types, top: Math.round(panel.top), gap: panel.gap }));

  // one tap selects and closes — types are map-wide
  await p.evaluate(t => document.querySelector('#selPick [data-type="' + t + '"]').click(), firstType);
  await p.waitForTimeout(200);
  const after = await p.evaluate(() => ({
    open: document.getElementById('selPick').classList.contains('show'),
    sel: __ts.selected(),
    type: __ts.selected().map(id => { const e = __ts.state().ents.find(x => x.id === id); return e && e.type; })
  }));
  if (after.open) fail('panel stayed open after a type tap', srv);
  if (!after.type.length || after.type.some(t => t !== firstType)) fail('expected ' + firstType + ' selected map-wide: ' + JSON.stringify(after), srv);
  console.log('ok one-tap type select closes panel', after);

  // category: Vehicles selects only vehicles
  await p.evaluate(() => __ts.toggleSelPick());
  await p.waitForTimeout(150);
  await p.evaluate(() => document.querySelector('#selPick [data-cat=vehicles]').click());
  await p.waitForTimeout(150);
  const bld = await p.evaluate(() => ({
    open: document.getElementById('selPick').classList.contains('show'),
    types: __ts.selected().map(id => { const e = __ts.state().ents.find(x => x.id === id); return e && e.type; })
  }));
  if (bld.open) fail('panel stayed open after a category tap', srv);
  if (!bld.types.length || bld.types.some(typ => Sim.selCategory(typ) !== 'vehicles')) fail('Vehicles should select only vehicles: ' + JSON.stringify(bld), srv);
  console.log('ok category select', bld);

  // default: one-finger drag pans (selMode off)
  const pan = await p.evaluate(async () => {
    const before = Object.assign({}, __ts.cam());
    const ev = (type, x, y) => {
      const c = document.getElementById('c');
      c.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    };
    ev('pointerdown', 240, 400);
    ev('pointermove', 200, 360);
    ev('pointermove', 160, 320);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const mid = Object.assign({}, __ts.cam());
    ev('pointerup', 160, 320);
    return { before, mid, moved: Math.hypot(mid.x - before.x, mid.y - before.y) };
  });
  if (pan.moved < 8) fail('one-finger drag should pan by default, camera moved ' + pan.moved, srv);
  console.log('ok one-finger drag pans', Math.round(pan.moved));

  await b.close();
  if (errs.length) fail('page errors: ' + JSON.stringify(errs), srv);
  console.log('ok no page errors');
  console.log('v6.4 UI tests passed');
  srv.kill();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

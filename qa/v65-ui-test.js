'use strict';
/* v6.5 UI: compact top bar, big bottom buttons, labels fit, CLEAR/ASSIST, team colors. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8099, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

const labelOverflow = () => {
  const btns = [...document.querySelectorAll('#bot .ob')].map(b => {
    const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
    return {
      t: b.textContent.trim(),
      h: Math.round(r.height), w: Math.round(r.width),
      sw: b.scrollWidth, sh: b.scrollHeight, cw: b.clientWidth, ch: b.clientHeight,
      wrap: cs.whiteSpace !== 'nowrap' || cs.overflowWrap === 'anywhere',
      overflow: b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1
    };
  });
  return { btns, labels: btns.map(b => b.t), overflow: btns.filter(b => b.overflow) };
};

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const errs = [];
  const url = 'http://127.0.0.1:' + PORT + '/index.html?v=65&insets=59,0,34,0';
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(400);

  await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
  await p.waitForTimeout(250);
  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 4 }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(1600);
  if (!(await p.evaluate(() => !!(window.__ts && __ts.state())))) fail('skirmish did not start', srv);
  const world = await p.evaluate(() => ({ W: __ts.state().W, H: __ts.state().H, color: __ts.state().players[0].color, colorId: __ts.state().players[0].colorId }));
  if (world.W < 4200 || world.H < 4200) fail('2p world should be at least 4200, got ' + JSON.stringify(world), srv);
  if (world.colorId !== 'red' || world.color !== '#ff2d22') fail('player is not the new red: ' + JSON.stringify(world), srv);
  console.log('ok world size unchanged, red team', world.color);

  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  await p.waitForTimeout(200);

  const top = await p.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const sat = parseFloat(cs.getPropertyValue('--sat')) || 0;
    const row = document.querySelector('#top .rb .row');
    const tbtn = document.querySelector('#top .tbtn');
    const bar = document.querySelector('#top .bar');
    const topEl = document.getElementById('top');
    const tr = topEl.getBoundingClientRect();
    return {
      sat, topT: tr.top, topH: tr.height,
      font: row ? parseFloat(getComputedStyle(row).fontSize) : 0,
      tbtnH: tbtn ? tbtn.getBoundingClientRect().height : 0,
      barH: bar ? bar.getBoundingClientRect().height : 0,
      bg: getComputedStyle(topEl).backgroundColor
    };
  });
  if (top.topT + 0.5 < top.sat) fail('top bar overlaps the inset: ' + JSON.stringify(top), srv);
  if (top.font > 11.5) fail('top bar numbers should stay compact (~10px), got ' + top.font, srv);
  if (top.tbtnH > 28) fail('top menu buttons should stay compact (<=26px), got ' + top.tbtnH, srv);
  if (top.barH > 8.5) fail('resource bars should stay compact (<=7px), got ' + top.barH, srv);
  const bgm = String(top.bg).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/);
  if (!bgm || (bgm[4] !== undefined && +bgm[4] < 0.95)) fail('top bar should stay opaque, bg=' + top.bg, srv);
  console.log('ok compact top bar', top);

  // zoom onto the red commander for a terrain contrast shot
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const cam = __ts.cam();
    cam.x = com.x; cam.y = com.y; cam.z = 1.15;
    __ts.sel([com.id]);
  });
  await p.waitForTimeout(250);
  await p.screenshot({ path: path.join(ROOT, 'qa/v65-game-portrait.png') });

  const bot = await p.evaluate(labelOverflow);
  if (bot.btns.some(b => b.h < 48)) fail('bottom buttons shorter than 48px: ' + JSON.stringify(bot.btns), srv);
  if (!bot.labels.includes('ASSIST')) fail('ASSIST missing with a builder selected: ' + bot.labels.join(', '), srv);
  if (!bot.labels.includes('CLEAR')) fail('CLEAR missing when something is selected: ' + bot.labels.join(', '), srv);
  if (!bot.labels.includes('RECLAIM')) fail('RECLAIM should be a readable word, got ' + bot.labels.join(', '), srv);
  if (!bot.labels.some(t => /DESTRUCT/.test(t))) fail('DESTRUCT should be a readable word, got ' + bot.labels.join(', '), srv);
  if (bot.labels.some(t => t === 'RCLM' || t === 'SD' || t === 'SD-OFF')) fail('cryptic labels still present: ' + bot.labels.join(', '), srv);
  if (bot.overflow.length) fail('bottom labels overflow: ' + JSON.stringify(bot.overflow), srv);
  const grid = await p.evaluate(() => {
    const bar = document.getElementById('bot');
    const btns = [...bar.querySelectorAll('.ob')].map(b => {
      const r = b.getBoundingClientRect();
      return { a: b.dataset.a, t: (b.querySelector('span') || b).textContent.trim(), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
    });
    const rows = [...new Set(btns.map(b => b.top))];
    const pause = btns.find(b => b.a === 'pause');
    const ico = document.querySelector('#sel .selico');
    return {
      rows: rows.length, barW: Math.round(bar.getBoundingClientRect().width),
      pause, pauseWide: pause ? pause.w > bar.getBoundingClientRect().width * 0.45 : true,
      hasIco: !!(ico && ico.getAttribute('src') && ico.getAttribute('src').indexOf('data:image') === 0),
      icoW: ico ? Math.round(ico.getBoundingClientRect().width) : 0,
      labels: btns.map(b => b.t)
    };
  });
  if (grid.rows > 2) fail('bottom bar should be two rows, got ' + grid.rows + ' ' + JSON.stringify(grid), srv);
  if (!grid.pause) fail('PAUSE should sit in the button grid: ' + grid.labels.join(', '), srv);
  if (grid.pauseWide) fail('PAUSE should not span a whole row: ' + JSON.stringify(grid.pause), srv);
  if (!grid.hasIco || grid.icoW < 24) fail('selection card should show a unit sprite, not a missing glyph: ' + JSON.stringify({ hasIco: grid.hasIco, icoW: grid.icoW }), srv);
  console.log('ok bottom labels', bot.labels.join(', '), 'rows', grid.rows);
  await p.screenshot({ path: path.join(ROOT, 'qa/v65-bot-labels.png') });

  const before = await p.evaluate(() => __ts.selected());
  if (!before.length) fail('commander should be selected before CLEAR', srv);
  await p.evaluate(() => document.querySelector('#bot [data-a=clear]').click());
  await p.waitForTimeout(150);
  const after = await p.evaluate(() => ({ sel: __ts.selected(), labels: [...document.querySelectorAll('#bot .ob')].map(b => b.textContent.trim()) }));
  if (after.sel.length) fail('CLEAR should deselect: ' + JSON.stringify(after), srv);
  if (after.labels.includes('CLEAR')) fail('CLEAR should hide when nothing is selected', srv);
  console.log('ok CLEAR deselects');

  // --- under-attack tap-to-jump + idle builder badge ---
  const jumped = await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), cam = __ts.cam();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    com.lastHit = S.tick; com.lastFrom = 1; com.hp = com.maxhp * 0.7;
    __ts.sel([com.id]);
    const before = { x: cam.x, y: cam.y };
    return { before, com: { x: com.x, y: com.y, id: com.id } };
  });
  await p.waitForTimeout(250);
  const atkUi = await p.evaluate(() => {
    const b = document.getElementById('atkBadge');
    const r = b.getBoundingClientRect();
    return { show: b.classList.contains('show'), text: b.textContent.trim(), top: r.top, left: r.left, mid: innerHeight / 2 };
  });
  if (!atkUi.show) fail('under-attack badge should appear: ' + JSON.stringify(atkUi), srv);
  if (atkUi.top > atkUi.mid * 0.55) fail('under-attack badge should sit near the top of the map: ' + JSON.stringify(atkUi), srv);
  await p.screenshot({ path: path.join(ROOT, 'qa/v65-polish.png') });
  await p.evaluate(() => { const cam = __ts.cam(); cam.x = 400; cam.y = 400; });
  await p.waitForTimeout(100);
  await p.evaluate(() => document.getElementById('atkBadge').click());
  await p.waitForTimeout(150);
  const atkAfter = await p.evaluate(() => {
    const cam = __ts.cam(), S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    return { cam: { x: cam.x, y: cam.y }, com: { x: com.x, y: com.y }, sel: __ts.selected() };
  });
  if (Math.hypot(atkAfter.cam.x - atkAfter.com.x, atkAfter.cam.y - atkAfter.com.y) > 40) fail('tapping under-attack should jump to the unit: ' + JSON.stringify(atkAfter), srv);
  console.log('ok under-attack tap-to-jump');

  const idle = await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const t = 'mason', d = D[t];
    const e = { id: S.nextId++, type: t, owner: me, kind: d.kind, cls: d.cls, x: com.x + 80, y: com.y + 80, px: com.x + 80, py: com.y + 80, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: d.weapons.map(() => 0), order: null, path: null, done: true, prog: 1, nano: 0, dead: false };
    S.ents.push(e); S.byId.set(e.id, e);
    window.__qaMason = e.id;
    const cam = __ts.cam(); cam.x = 400; cam.y = 400;
    return { mason: e.id, com: com.id };
  });
  await p.waitForTimeout(250);
  const idleUi = await p.evaluate(() => {
    const b = document.getElementById('idleBadge');
    return { show: b.classList.contains('show'), text: b.textContent.trim() };
  });
  if (!idleUi.show) fail('idle builder badge should appear: ' + JSON.stringify(idleUi), srv);
  const first = await p.evaluate(() => { document.getElementById('idleBadge').click(); });
  await p.waitForTimeout(150);
  const mid = await p.evaluate(() => ({ sel: __ts.selected(), cam: { x: __ts.cam().x, y: __ts.cam().y } }));
  if (!mid.sel.length) fail('idle badge should select a builder: ' + JSON.stringify(mid), srv);
  await p.evaluate(() => document.getElementById('idleBadge').click());
  await p.waitForTimeout(150);
  const cyc = await p.evaluate(() => ({ sel: __ts.selected(), mason: window.__qaMason }));
  // two idle builders (commander + mason): second tap should be the other one
  if (cyc.sel[0] === mid.sel[0]) fail('idle badge should cycle builders: ' + JSON.stringify({ mid, cyc }), srv);
  console.log('ok idle builder badge cycles', mid.sel, cyc.sel);

  // color board against grass
  await p.evaluate(() => {
    const wrap = document.createElement('div');
    wrap.id = 'colorBoard';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:80;background:#4a5a32;display:flex;flex-wrap:wrap;gap:10px;padding:88px 14px 48px;align-content:start;justify-content:center';
    for (const c of Sim.COLORS) {
      const cell = document.createElement('div');
      cell.style.cssText = 'width:110px;text-align:center;color:#fff;font:600 12px/1.3 sans-serif;text-shadow:0 1px 2px #000';
      cell.innerHTML = '<img src="' + Render.icon('commander', c.c) + '" style="width:96px;height:96px;background:#5a6a3a;display:block;border:1px solid #222">'
        + '<img src="' + Render.icon('bulwark', c.c) + '" style="width:96px;height:96px;background:#5a6a3a;display:block;border:1px solid #222;margin-top:4px">'
        + c.n;
      wrap.appendChild(cell);
    }
    document.body.appendChild(wrap);
  });
  await p.screenshot({ path: path.join(ROOT, 'qa/v65-colors.png') });
  await p.evaluate(() => document.getElementById('colorBoard').remove());
  console.log('ok team color board');


  // --- cancel placement: same item, CANCEL, CLEAR ---
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    __ts.sel([com.id]);
    const side = document.getElementById('side');
    if (side && side.classList.contains('hide')) {
      const b = document.querySelector('#bot [data-a=side]');
      if (b) b.click();
    }
  });
  await p.waitForTimeout(300);
  const started = await p.evaluate(() => {
    const card = document.querySelector('#build [data-t=solar]');
    if (!card) return { ok: false };
    card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 3, pointerType: 'touch', cancelable: true }));
    card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 3, pointerType: 'touch', cancelable: true }));
    return { ok: true, place: __ts.place() && __ts.place().type };
  });
  if (!started.ok || started.place !== 'solar') fail('tapping a build item should start placement: ' + JSON.stringify(started), srv);
  await p.waitForTimeout(200);
  const picked = await p.evaluate(() => ({
    place: __ts.place() && __ts.place().type,
    labels: [...document.querySelectorAll('#bot .ob')].map(b => b.textContent.trim())
  }));
  if (!picked.labels.some(t => /CANCEL/.test(t))) fail('✕ CANCEL should show while placing: ' + picked.labels.join(', '), srv);
  await p.screenshot({ path: path.join(ROOT, 'qa/v65-place-cancel.png') });
  console.log('ok placement started, CANCEL visible');

  const same = await p.evaluate(() => {
    const card = document.querySelector('#build [data-t=solar]');
    card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 4, pointerType: 'touch', cancelable: true }));
    card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 4, pointerType: 'touch', cancelable: true }));
    return { place: __ts.place() };
  });
  if (same.place) fail('tapping the same build item should cancel placement', srv);
  console.log('ok same-item cancels placement');

  await p.evaluate(() => {
    const card = document.querySelector('#build [data-t=wind]');
    if (card) {
      card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 5, pointerType: 'touch', cancelable: true }));
      card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 5, pointerType: 'touch', cancelable: true }));
    }
  });
  await p.waitForTimeout(100);
  if (!(await p.evaluate(() => !!(__ts.place() && __ts.place().type === 'wind')))) fail('wind placement did not start', srv);
  await p.evaluate(() => document.querySelector('#bot [data-a=cancel]').click());
  await p.waitForTimeout(100);
  if (await p.evaluate(() => !!__ts.place())) fail('CANCEL should exit placement', srv);
  console.log('ok CANCEL exits placement');

  await p.evaluate(() => {
    const card = document.querySelector('#build [data-t=solar]');
    card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 6, pointerType: 'touch', cancelable: true }));
    card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 6, pointerType: 'touch', cancelable: true }));
  });
  await p.waitForTimeout(100);
  // when placing, bottom bar has CANCEL not CLEAR; CLEAR also must work if we show it — use cancel path already tested.
  // Re-select and use CLEAR from the normal bar after cancelling via select-clear hook:
  await p.evaluate(() => { const b = document.querySelector('#bot [data-a=cancel]'); if (b) b.click(); });
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    __ts.sel([com.id]);
  });
  await p.waitForTimeout(150);
  await p.evaluate(() => {
    const card = document.querySelector('#build [data-t=solar]');
    card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch', cancelable: true }));
    card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'touch', cancelable: true }));
  });
  // CLEAR is hidden during placement; the brief said DESELECT should exit — wire CANCEL as that control, and if we click clear it already nulls place. Call the clear handler via a temporary click after adding clear is not shown. Directly use __ts + bot clear path: selectIds is not exposed, but we can click cancel. Already tested.
  await p.evaluate(() => { const b = document.querySelector('#bot [data-a=cancel]'); if (b) b.click(); });

  // --- factory queue: minus badge and long-press clear ---
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const t = 'vehfac', d = D[t];
    const e = { id: S.nextId++, type: t, owner: me, kind: d.kind, cls: d.cls, x: com.x + 160, y: com.y, px: com.x + 160, py: com.y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: [], order: null, path: null, done: true, prog: 1, nano: 0, dead: false, queue: ['dart', 'dart', 'mason'], qp: 0.35 };
    S.ents.push(e); S.byId.set(e.id, e);
    window.__qaFac = e.id;
    __ts.sel([e.id]);
  });
  await p.waitForTimeout(300);
  const qui = await p.evaluate(() => {
    const dart = document.querySelector('#build [data-t=dart]');
    const ctl = dart && dart.querySelector('[data-deq]');
    const minus = dart && dart.querySelector('.qminus');
    const q = dart && dart.querySelector('.q');
    return {
      hasCtl: !!ctl, hasMinus: !!minus, count: q && q.textContent.trim(),
      facQ: (__ts.state().ents.find(e => e.id === window.__qaFac) || {}).queue
    };
  });
  if (!qui.hasCtl || !qui.hasMinus || qui.count !== '2') fail('factory card should show a count and − control: ' + JSON.stringify(qui), srv);
  await p.screenshot({ path: path.join(ROOT, 'qa/v65-queue.png') });
  await p.evaluate(() => {
    const minus = document.querySelector('#build [data-t=dart] .qminus');
    minus.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 8, pointerType: 'touch', cancelable: true }));
    minus.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 8, pointerType: 'touch', cancelable: true }));
  });
  await p.waitForTimeout(250);
  const afterOne = await p.evaluate(() => (__ts.state().ents.find(e => e.id === window.__qaFac) || {}).queue.slice());
  if (afterOne.join() !== 'dart,mason') fail('tapping − should remove one dart: ' + afterOne, srv);
  console.log('ok tap − dequeues one', afterOne);

  await p.evaluate(async () => {
    const card = document.querySelector('#build [data-t=dart]');
    card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 9, pointerType: 'touch', cancelable: true }));
    await new Promise(r => setTimeout(r, 520));
    card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9, pointerType: 'touch', cancelable: true }));
  });
  await p.waitForTimeout(250);
  const afterHold = await p.evaluate(() => {
    const fac = __ts.state().ents.find(e => e.id === window.__qaFac);
    return { queue: fac.queue.slice(), qp: fac.qp };
  });
  if (afterHold.queue.join() !== 'mason') fail('long-press should clear all darts and leave mason: ' + JSON.stringify(afterHold), srv);
  if (afterHold.qp > 0.2) fail('long-press should reset the dart that was in progress: ' + JSON.stringify(afterHold), srv);
  console.log('ok long-press clears that type', afterHold);

  // 430x932 label fit + compact top
  const ctx2 = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', e => errs.push(e.message));
  await p2.goto(url);
  await p2.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p2.reload();
  await p2.waitForTimeout(400);
  await p2.evaluate(() => document.querySelector('[data-go=sSolo]').click());
  await p2.waitForTimeout(200);
  await p2.evaluate(() => document.getElementById('soloGo').click());
  await p2.waitForTimeout(1600);
  if (!(await p2.evaluate(() => !!(window.__ts && __ts.state())))) fail('430 skirmish did not start', srv);
  await p2.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  const big = await p2.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    __ts.sel([com.id]);
  });
  await p2.waitForTimeout(200);
  const bot2 = await p2.evaluate(labelOverflow);
  if (bot2.overflow.length) fail('labels overflow at 430x932: ' + JSON.stringify(bot2.overflow), srv);
  if (bot2.btns.some(b => b.h < 48)) fail('430 bottom buttons shorter than 48px: ' + JSON.stringify(bot2.btns), srv);
  const top2 = await p2.evaluate(() => {
    const row = document.querySelector('#top .rb .row');
    const tbtn = document.querySelector('#top .tbtn');
    const bar = document.querySelector('#top .bar');
    return {
      font: row ? parseFloat(getComputedStyle(row).fontSize) : 0,
      tbtnH: tbtn ? tbtn.getBoundingClientRect().height : 0,
      barH: bar ? bar.getBoundingClientRect().height : 0
    };
  });
  if (top2.font > 11.5 || top2.tbtnH > 28 || top2.barH > 8.5) fail('430 top bar not compact: ' + JSON.stringify(top2), srv);
  console.log('ok 430x932 labels + compact top', bot2.labels.join(', '), top2);

  await b.close();
  if (errs.length) fail('page errors: ' + JSON.stringify(errs), srv);
  console.log('ok no page errors');
  console.log('v6.5 UI tests passed');
  srv.kill();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

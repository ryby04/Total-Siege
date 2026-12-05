'use strict';
/* v6.5.1 UI: factory card adds one unit per tap; placement still toggles; ASSIST on every unit. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8101, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const errs = [];
  const url = 'http://127.0.0.1:' + PORT + '/index.html?v=651&insets=59,0,34,0';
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
  const world = await p.evaluate(() => ({ W: __ts.state().W, H: __ts.state().H }));
  if (world.W < 4200 || world.H < 4200) fail('2p world should be at least 4200, got ' + JSON.stringify(world), srv);
  console.log('ok world size unchanged');

  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  await p.waitForTimeout(200);

  // --- placement still toggles on repeated taps of the same building item ---
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    __ts.sel([com.id]);
  });
  await p.waitForTimeout(200);
  const tapBuild = typ => p.evaluate((typ) => {
    const card = document.querySelector('#build [data-t="' + typ + '"]');
    if (!card) return { ok: false };
    const target = card.querySelector('span') || card;
    card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 11, pointerType: 'touch', cancelable: true }));
    target.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 11, pointerType: 'touch', cancelable: true }));
    return { ok: true, place: __ts.place() && __ts.place().type };
  }, typ);

  const p1 = await tapBuild('solar');
  await p.waitForTimeout(80);
  const placed = await p.evaluate(() => __ts.place() && __ts.place().type);
  if (p1.place !== 'solar' && placed !== 'solar') fail('first tap on a building item should start placement: ' + JSON.stringify({ p1, placed }), srv);
  const p2 = await tapBuild('solar');
  await p.waitForTimeout(80);
  const afterToggle = await p.evaluate(() => __ts.place());
  if (afterToggle) fail('second tap on the same building item should still cancel placement, got ' + JSON.stringify(p2), srv);
  const p3 = await tapBuild('solar');
  await p.waitForTimeout(80);
  const again = await p.evaluate(() => __ts.place() && __ts.place().type);
  if (again !== 'solar') fail('third tap should start placement again', srv);
  await p.evaluate(() => { const b = document.querySelector('#bot [data-a=cancel]'); if (b) b.click(); });
  console.log('ok building item still toggles placement');

  // --- factory: five rapid taps add five, badge goes up; count badge also adds; − still removes ---
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const t = 'vehfac', d = D[t];
    const mk = (dx) => {
      const e = { id: S.nextId++, type: t, owner: me, kind: d.kind, cls: d.cls, x: com.x + dx, y: com.y, px: com.x + dx, py: com.y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: [], order: null, path: null, done: true, prog: 1, nano: 0, dead: false, queue: [], qp: 0 };
      S.ents.push(e); S.byId.set(e.id, e);
      return e.id;
    };
    window.__qaFac = mk(160);
    window.__qaFac2 = mk(260);
    __ts.sel([window.__qaFac]);
  });
  await p.waitForTimeout(250);

  const tapDart = async (on) => {
    await p.evaluate((on) => {
      const card = document.querySelector('#build [data-t=dart]');
      if (!card) return;
      const target = on === 'badge' ? (card.querySelector('.q') || card) : (card.querySelector('img') || card.querySelector('span') || card);
      card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 12, pointerType: 'touch', cancelable: true }));
      target.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 12, pointerType: 'touch', cancelable: true }));
    }, on);
  };

  for (let i = 0; i < 5; i++) await tapDart('card');
  await p.waitForTimeout(400);
  const after5 = await p.evaluate(() => {
    const fac = __ts.state().ents.find(e => e.id === window.__qaFac);
    const q = document.querySelector('#build [data-t=dart] .q');
    return { n: fac.queue.filter(u => u === 'dart').length, badge: q && q.textContent.trim(), queue: fac.queue.slice() };
  });
  if (after5.n !== 5) fail('five rapid taps on the unit card should queue five, got ' + JSON.stringify(after5), srv);
  if (after5.badge !== '5') fail('count badge should read 5 after five taps: ' + JSON.stringify(after5), srv);
  console.log('ok five taps queue five', after5);

  await tapDart('badge');
  await p.waitForTimeout(300);
  const afterBadge = await p.evaluate(() => {
    const fac = __ts.state().ents.find(e => e.id === window.__qaFac);
    const q = document.querySelector('#build [data-t=dart] .q');
    return { n: fac.queue.filter(u => u === 'dart').length, badge: q && q.textContent.trim() };
  });
  if (afterBadge.n !== 6) fail('tapping the count badge should add one more, not dequeue: ' + JSON.stringify(afterBadge), srv);
  console.log('ok count badge adds, does not toggle', afterBadge);

  await p.evaluate(() => {
    const minus = document.querySelector('#build [data-t=dart] .qminus');
    minus.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 13, pointerType: 'touch', cancelable: true }));
    minus.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 13, pointerType: 'touch', cancelable: true }));
  });
  await p.waitForTimeout(300);
  const afterMinus = await p.evaluate(() => (__ts.state().ents.find(e => e.id === window.__qaFac).queue.filter(u => u === 'dart').length));
  if (afterMinus !== 5) fail('tapping − should dequeue one, got ' + afterMinus, srv);
  console.log('ok − still dequeues one');

  // two selected factories: each tap adds one to both
  await p.evaluate(() => __ts.sel([window.__qaFac, window.__qaFac2]));
  await p.waitForTimeout(200);
  await tapDart('card');
  await p.waitForTimeout(300);
  const multi = await p.evaluate(() => {
    const a = __ts.state().ents.find(e => e.id === window.__qaFac);
    const b = __ts.state().ents.find(e => e.id === window.__qaFac2);
    const q = document.querySelector('#build [data-t=dart] .q');
    return { a: a.queue.filter(u => u === 'dart').length, b: b.queue.filter(u => u === 'dart').length, badge: q && q.textContent.trim() };
  });
  if (multi.a !== 6 || multi.b !== 1) fail('tap should add to every selected factory: ' + JSON.stringify(multi), srv);
  if (multi.badge !== '7') fail('badge should sum selected factory queues: ' + JSON.stringify(multi), srv);
  console.log('ok multi-factory queue', multi);

  // ASSIST is available for an unarmed transport
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const t = 'pelican', d = D[t];
    const e = { id: S.nextId++, type: t, owner: me, kind: d.kind, cls: d.cls, x: com.x + 80, y: com.y, px: com.x + 80, py: com.y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: [], order: null, path: null, done: true, prog: 1, nano: 0, dead: false, cargo: 0 };
    S.ents.push(e); S.byId.set(e.id, e);
    window.__qaPel = e.id;
    __ts.sel([e.id]);
  });
  await p.waitForTimeout(250);
  const assist = await p.evaluate(() => {
    const btn = document.querySelector('#bot [data-a=assist]');
    return { has: !!btn, label: btn && btn.textContent.trim() };
  });
  if (!assist.has) fail('ASSIST should show for an unarmed transport: ' + JSON.stringify(assist), srv);
  await p.evaluate(() => document.querySelector('#bot [data-a=assist]').click());
  await p.waitForTimeout(80);
  await p.evaluate(() => document.querySelector('#bot [data-a=cmdr]').click());
  await p.waitForTimeout(350);
  const escort = await p.evaluate(() => {
    const pel = __ts.state().ents.find(e => e.id === window.__qaPel);
    const sel = document.getElementById('sel');
    return { order: pel && pel.order, text: sel && sel.textContent };
  });
  if (!(escort.order && escort.order.t === 'assist')) fail('ASSIST then CMDR should attach the transport to the commander: ' + JSON.stringify(escort), srv);
  if (!/escorting/i.test(escort.text || '')) fail('selection should show an escorting indicator: ' + JSON.stringify(escort), srv);
  console.log('ok ASSIST+CMDR escorts a transport', escort.order);

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v6.5.1 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

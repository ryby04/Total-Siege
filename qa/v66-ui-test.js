'use strict';
/* v6.6 UI: CAPTURE button on the commander, two-row bar, capture order from the button. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8103, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const errs = [];
  const url = 'http://127.0.0.1:' + PORT + '/index.html?v=66&insets=59,0,34,0';
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(400);

  await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
  await p.waitForTimeout(250);
  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 2 }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(1600);
  if (!(await p.evaluate(() => !!(window.__ts && __ts.state())))) fail('skirmish did not start', srv);
  const world = await p.evaluate(() => ({ W: __ts.state().W, H: __ts.state().H }));
  if (world.W < 4200 || world.H < 4200) fail('2p world should be at least 4200, got ' + JSON.stringify(world), srv);
  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  await p.waitForTimeout(150);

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
      return { a: b.dataset.a, t: (b.querySelector('span') || b).textContent.trim(), top: Math.round(r.top), h: Math.round(r.height), on: b.classList.contains('on') };
    });
    const rows = [...new Set(btns.map(b => b.top))];
    const cap = btns.find(b => b.a === 'capture');
    return { labels: btns.map(b => b.t), rows: rows.length, cap, capClass: bot.classList.contains('cap'), hMin: Math.min(...btns.map(b => b.h)) };
  });
  if (!bar.cap) fail('CAPTURE should show when the commander is selected: ' + bar.labels.join(', '), srv);
  if (bar.cap.t !== 'CAPTURE') fail('CAPTURE label should be a readable word: ' + JSON.stringify(bar.cap), srv);
  if (bar.cap.h < 48) fail('CAPTURE button is shorter than the others: ' + JSON.stringify(bar.cap), srv);
  if (bar.hMin < 48) fail('bottom buttons shorter than 48px: ' + bar.hMin, srv);
  if (bar.rows > 2) fail('bottom bar should stay two rows with CAPTURE visible, got ' + bar.rows + ' ' + JSON.stringify(bar), srv);
  console.log('ok CAPTURE button', bar);

  await p.evaluate(() => document.querySelector('#bot [data-a=capture]').click());
  await p.waitForTimeout(100);
  const armed = await p.evaluate(() => {
    const b = document.querySelector('#bot [data-a=capture]');
    return !!(b && b.classList.contains('on'));
  });
  if (!armed) fail('tapping CAPTURE should arm the command (button stays on)', srv);

  const result = await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    S.players[me].e = 20000; S.players[me].m = 20000; S.players[me].capE = 20000; S.players[me].capM = 20000;
    const d = D.dart;
    const u = { id: S.nextId++, type: 'dart', owner: 1, kind: d.kind, cls: d.cls, x: com.x + 36, y: com.y, px: com.x + 36, py: com.y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: d.weapons.map(() => 0), order: null, path: null, done: true, prog: 1, nano: 0, dead: false };
    S.ents.push(u); S.byId.set(u.id, u);
    window.__qaDart = u.id;
    __ts.send({ t: 'capture', ids: [com.id], target: u.id });
    return { id: u.id, com: com.id };
  });
  await p.waitForTimeout(250);
  const ordered = await p.evaluate(() => {
    const com = __ts.state().ents.find(e => e.type === 'commander' && e.owner === __ts.me());
    return com && com.order;
  });
  if (!(ordered && ordered.t === 'capture' && ordered.id === result.id)) fail('CAPTURE flow should give the commander a capture order: ' + JSON.stringify(ordered), srv);

  // wait long enough for a Dart (~4.5s + walk)
  await p.waitForTimeout(7000);
  const done = await p.evaluate(() => {
    const u = __ts.state().ents.find(e => e.id === window.__qaDart);
    const com = __ts.state().ents.find(e => e.type === 'commander' && e.owner === __ts.me());
    return { owner: u && u.owner, me: __ts.me(), cap: u && u.cap, hp: u && u.hp, order: com && com.order, label: (document.getElementById('sel') || {}).textContent };
  });
  if (done.owner !== done.me) fail('captured Dart should belong to the commander’s team: ' + JSON.stringify(done), srv);
  console.log('ok capture completed from the CAPTURE button', done);

  // hide CAPTURE when a non-commander is selected
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const d = D.grunt;
    const u = { id: S.nextId++, type: 'grunt', owner: me, kind: d.kind, cls: d.cls, x: com.x + 80, y: com.y, px: com.x + 80, py: com.y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: d.weapons.map(() => 0), order: null, path: null, done: true, prog: 1, nano: 0, dead: false };
    S.ents.push(u); S.byId.set(u.id, u);
    __ts.sel([u.id]);
  });
  await p.waitForTimeout(200);
  const hidden = await p.evaluate(() => !!document.querySelector('#bot [data-a=capture]'));
  if (hidden) fail('CAPTURE should hide when the commander is not selected', srv);
  console.log('ok CAPTURE hides without the commander');

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v6.6 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

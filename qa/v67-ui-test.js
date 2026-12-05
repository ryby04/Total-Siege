'use strict';
/* v6.7 UI: OVERLOAD and CLOAK on the commander, two-row 48px bar. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8104, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const errs = [];
  const url = 'http://127.0.0.1:' + PORT + '/index.html?v=67&insets=59,0,34,0';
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
      return { a: b.dataset.a, t: (b.querySelector('span') || b).textContent.trim(), top: Math.round(r.top), h: Math.round(r.height) };
    });
    const rows = [...new Set(btns.map(b => b.top))];
    return {
      labels: btns.map(b => b.t), rows: rows.length, hMin: Math.min(...btns.map(b => b.h)),
      capture: !!btns.find(b => b.a === 'capture'),
      overload: !!btns.find(b => b.a === 'overload'),
      cloak: !!btns.find(b => b.a === 'cloak')
    };
  });
  if (!bar.capture || !bar.overload || !bar.cloak) fail('CAPTURE, OVERLOAD and CLOAK should all show: ' + bar.labels.join(', '), srv);
  if (bar.hMin < 48) fail('bottom buttons shorter than 48px: ' + JSON.stringify(bar), srv);
  if (bar.rows > 2) fail('bottom bar must stay two rows with commander tools, got ' + bar.rows + ' ' + JSON.stringify(bar), srv);
  console.log('ok commander buttons', bar);

  await p.evaluate(() => document.querySelector('#bot [data-a=cloak]').click());
  await p.waitForTimeout(300);
  const cloaked = await p.evaluate(() => {
    const com = __ts.state().ents.find(e => e.type === 'commander' && e.owner === __ts.me());
    const btn = document.querySelector('#bot [data-a=cloak]');
    return { on: !!(com && com.cloak), btnOn: !!(btn && btn.classList.contains('on')), text: (document.getElementById('sel') || {}).textContent };
  });
  if (!cloaked.on) fail('tapping CLOAK should cloak the commander: ' + JSON.stringify(cloaked), srv);
  if (!cloaked.btnOn) fail('CLOAK button should stay on while cloaked', srv);
  console.log('ok CLOAK toggles on', cloaked);

  await p.evaluate(() => document.querySelector('#bot [data-a=overload]').click());
  await p.waitForTimeout(100);
  const armed = await p.evaluate(() => {
    const b = document.querySelector('#bot [data-a=overload]');
    return !!(b && b.classList.contains('on'));
  });
  if (!armed) fail('tapping OVERLOAD should arm the command', srv);

  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    S.players[me].e = 20000; S.players[me].capE = 20000;
    const d = D.titan;
    const u = { id: S.nextId++, type: 'titan', owner: 1, kind: d.kind, cls: d.cls, x: com.x + 50, y: com.y, px: com.x + 50, py: com.y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: d.weapons.map(() => 0), order: null, path: null, done: true, prog: 1, nano: 0, dead: false };
    S.ents.push(u); S.byId.set(u.id, u);
    window.__qaTitan = u.id;
    __ts.send({ t: 'overload', ids: [com.id], target: u.id });
  });
  await p.waitForTimeout(3500);
  const shot = await p.evaluate(() => {
    const S = __ts.state();
    const u = S.ents.find(e => e.id === window.__qaTitan);
    const com = S.ents.find(e => e.type === 'commander' && e.owner === __ts.me());
    const wreckNear = !!com && S.ents.some(e => e.kind === 'wreck' && Math.hypot((e.x || 0) - com.x, (e.y || 0) - com.y) < 80);
    return { hp: u && u.hp, max: u && u.maxhp, dead: !u || !!(u && u.dead), gone: !u, wreckNear, cloak: !!(com && com.cloak), order: com && com.order };
  });
  if (!(shot.dead || shot.gone || shot.wreckNear || (shot.hp != null && shot.hp < shot.max - 1000))) fail('OVERLOAD should wreck or heavily damage the Titan: ' + JSON.stringify(shot), srv);
  if (shot.cloak) fail('firing Overload should decloak the commander', srv);
  console.log('ok OVERLOAD fired', shot);

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v6.7 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

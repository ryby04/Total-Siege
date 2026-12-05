'use strict';
/* v7.0 UI: repeat, stance/form, speed, two-row 48px bar, world size unchanged. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8105, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const errs = [];
  const url = 'http://127.0.0.1:' + PORT + '/index.html?v=70&insets=59,0,34,0';
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(400);

  // skirmish screen has Annihilation
  await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
  await p.waitForTimeout(250);
  const endBtns = await p.evaluate(() => [...document.querySelectorAll('#soloEnd [data-end]')].map(b => b.dataset.end));
  if (!endBtns.includes('commander') || !endBtns.includes('anni')) fail('skirmish should offer Commander and Annihilation: ' + endBtns.join(','), srv);

  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 2 }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(1600);
  if (!(await p.evaluate(() => !!(window.__ts && __ts.state())))) fail('skirmish did not start', srv);
  const world = await p.evaluate(() => ({ W: __ts.state().W, H: __ts.state().H }));
  if (world.W !== 2800 || world.H !== 2800) fail('world size changed: ' + JSON.stringify(world), srv);
  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  await p.waitForTimeout(150);

  // commander bar: still two rows, 48px, SPEED present
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    __ts.sel([com.id]);
  });
  await p.waitForTimeout(250);
  const bar = await p.evaluate(() => {
    const bot = document.getElementById('bot');
    const btns = [...bot.querySelectorAll('.ob')].map(b => {
      const r = b.getBoundingClientRect();
      return { a: b.dataset.a, t: (b.querySelector('span') || b).textContent.replace(/\s+/g, ' ').trim(), top: Math.round(r.top), h: Math.round(r.height) };
    });
    const rows = [...new Set(btns.map(b => b.top))];
    return { labels: btns.map(b => b.t), acts: btns.map(b => b.a), rows: rows.length, hMin: Math.min(...btns.map(b => b.h)) };
  });
  if (bar.hMin < 48) fail('bottom buttons shorter than 48px: ' + JSON.stringify(bar), srv);
  if (bar.rows > 2) fail('bottom bar must stay two rows, got ' + bar.rows + ' ' + JSON.stringify(bar), srv);
  if (!bar.acts.includes('speed')) fail('SPEED should be on the bar: ' + bar.labels.join(', '), srv);
  console.log('ok commander bar', bar);

  // fire / move / form in the selection panel
  const stance = await p.evaluate(() => {
    const fire = document.querySelector('#sel [data-a=fire]');
    const move = document.querySelector('#sel [data-a=stance]');
    const form = document.querySelector('#sel [data-a=form]');
    return { fire: fire && fire.textContent.trim(), move: move && move.textContent.trim(), form: form && form.textContent.trim() };
  });
  if (!stance.fire || !stance.move || !stance.form) fail('selection panel should show FIRE, MOVE and FORM: ' + JSON.stringify(stance), srv);
  await p.evaluate(() => document.querySelector('#sel [data-a=fire]').click());
  await p.waitForTimeout(200);
  const fire2 = await p.evaluate(() => {
    const com = __ts.state().ents.find(e => e.type === 'commander' && e.owner === __ts.me());
    const lab = (document.querySelector('#sel [data-a=fire]') || {}).textContent;
    return { fire: com && com.fire, lab };
  });
  if (fire2.fire !== 0) fail('tapping FIRE should cycle to Hold Fire: ' + JSON.stringify(fire2), srv);
  console.log('ok fire cycle', fire2);

  await p.evaluate(() => document.querySelector('#sel [data-a=form]').click());
  await p.waitForTimeout(150);
  const form2 = await p.evaluate(() => (__ts.state().players[__ts.me()] || {}).form);
  if (form2 !== 1) fail('tapping FORM should cycle to Line, got ' + form2, srv);
  console.log('ok form cycle', form2);

  // SPEED
  const sp0 = await p.evaluate(() => __ts.state().speed || 1);
  await p.evaluate(() => document.querySelector('#bot [data-a=speed]').click());
  await p.waitForTimeout(200);
  const sp1 = await p.evaluate(() => __ts.state().speed);
  if (sp1 !== 2 && sp1 !== 4) fail('SPEED should cycle up from ' + sp0 + ' to 2 or 4, got ' + sp1, srv);
  console.log('ok speed', sp0, '->', sp1);

  // factory REPEAT
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const t = 'vehfac', d = D[t];
    const f = { id: S.nextId++, type: t, owner: me, kind: d.kind, cls: d.cls, x: com.x + 80, y: com.y, px: com.x + 80, py: com.y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: [], order: null, path: null, done: true, prog: 1, nano: 0, dead: false, queue: [], qp: 0, rally: null, rep: 0 };
    S.ents.push(f); S.byId.set(f.id, f);
    window.__qaFac = f.id;
    __ts.sel([f.id]);
  });
  await p.waitForTimeout(250);
  const hasRep = await p.evaluate(() => !!document.querySelector('#bot [data-a=repeat]'));
  if (!hasRep) fail('REPEAT should show when a factory is selected', srv);
  await p.evaluate(() => document.querySelector('#bot [data-a=repeat]').click());
  await p.waitForTimeout(200);
  const rep = await p.evaluate(() => {
    const f = __ts.state().ents.find(e => e.id === window.__qaFac);
    return !!(f && f.rep);
  });
  if (!rep) fail('tapping REPEAT should turn it on', srv);
  console.log('ok REPEAT on');

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v7.0 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

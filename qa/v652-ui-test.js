'use strict';
/* v6.5.2 UI: SELECT groups by movement class; AIR never selects ground, and the reverse. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8102, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const errs = [];
  const url = 'http://127.0.0.1:' + PORT + '/index.html?v=652&insets=59,0,34,0';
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
  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  await p.waitForTimeout(150);

  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const add = (t, dx, dy, n) => {
      const d = D[t];
      for (let i = 0; i < n; i++) {
        const x = com.x + dx + i * 24, y = com.y + dy;
        const e = { id: S.nextId++, type: t, owner: me, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: d.weapons.map(() => 0), order: null, path: null, done: true, prog: 1, nano: 0, dead: false };
        if (d.carry) e.cargo = 0;
        S.ents.push(e); S.byId.set(e.id, e);
      }
    };
    add('dart', 80, 0, 2);
    add('grunt', 80, 40, 2);
    add('hawk', 80, -80, 2);
    add('thunder', 160, -80, 1);
    add('pelican', 200, -80, 1);
    add('skimmer', 80, 80, 1);
  });

  await p.evaluate(() => __ts.toggleSelPick());
  await p.waitForTimeout(200);
  const panel = await p.evaluate(() => {
    const el = document.getElementById('selPick');
    const cats = [...el.querySelectorAll('[data-cat]')].map(x => ({ id: x.dataset.cat, label: x.textContent.replace(/\s+\d+$/, '').trim(), n: (x.textContent.match(/(\d+)\s*$/) || [])[1] || '0' }));
    const groups = {};
    let cur = null;
    for (const node of el.children) {
      if (node.classList.contains('sp-lab')) { cur = node.textContent.trim(); groups[cur] = []; }
      else if (node.classList.contains('sp-types') && cur) {
        groups[cur] = [...node.querySelectorAll('[data-type]')].map(x => x.dataset.type);
      }
    }
    const typeH = [...el.querySelectorAll('[data-type]')].map(x => x.getBoundingClientRect().height);
    const catBtn = el.querySelector('[data-cat]');
    return { cats, groups, typeH, catH: catBtn && catBtn.getBoundingClientRect().height };
  });

  const catIds = panel.cats.map(c => c.id);
  const catLabs = panel.cats.map(c => c.label);
  if (!['vehicles', 'bots', 'air'].every(id => catIds.includes(id))) fail('missing core categories: ' + JSON.stringify(panel.cats), srv);
  if (!catLabs.includes('VEHICLES') || !catLabs.includes('BOTS') || !catLabs.includes('AIR')) fail('categories must be labelled VEHICLES, BOTS, AIR: ' + JSON.stringify(catLabs), srv);
  if (!catIds.includes('hover') || !catLabs.includes('HOVER')) fail('HOVER should appear once a hover unit exists: ' + JSON.stringify(panel.cats), srv);
  if (catIds.includes('naval') || catLabs.includes('NAVAL') || catLabs.includes('SEA')) fail('NAVAL/SEA should not appear without ships: ' + JSON.stringify(panel.cats), srv);
  if (catIds.includes('army') || catIds.includes('all') || catIds.includes('builders') || catIds.includes('sea')) fail('category buttons must be exclusive movement classes, no Army/All/Builders/Sea mix-in: ' + JSON.stringify(panel.cats), srv);

  const g = panel.groups;
  if (!(g.AIR && g.AIR.slice().sort().join() === 'hawk,pelican,thunder')) fail('AIR type list should be only aircraft: ' + JSON.stringify(g), srv);
  if (!(g.BOTS && g.BOTS.join() === 'grunt')) fail('BOTS type list should be only bots: ' + JSON.stringify(g), srv);
  if (!(g.VEHICLES && g.VEHICLES.join() === 'dart')) fail('VEHICLES type list should be only vehicles: ' + JSON.stringify(g), srv);
  if (!(g.HOVER && g.HOVER.join() === 'skimmer')) fail('HOVER type list should be only hovercraft: ' + JSON.stringify(g), srv);
  if (g.AIR.some(t => ['dart', 'grunt', 'skimmer', 'commander'].includes(t))) fail('a ground unit was listed under AIR', srv);
  if ((g.VEHICLES || []).concat(g.BOTS || [], g.HOVER || []).some(t => ['hawk', 'thunder', 'pelican', 'kestrel', 'peregrine'].includes(t))) fail('an aircraft was listed under a ground category: ' + JSON.stringify(g), srv);
  if (panel.typeH.some(h => h < 44)) fail('type buttons too small (do not shrink the layout): ' + JSON.stringify(panel.typeH), srv);
  if (panel.catH < 48) fail('category buttons shorter than 48px: ' + panel.catH, srv);
  console.log('ok SELECT groups', JSON.stringify({ cats: panel.cats, groups: panel.groups }));

  const typesOf = () => p.evaluate(() => __ts.selected().map(id => { const e = __ts.state().ents.find(x => x.id === id); return e && e.type; }));

  await p.evaluate(() => document.querySelector('#selPick [data-cat=air]').click());
  await p.waitForTimeout(200);
  const airSel = await typesOf();
  if (!airSel.length || airSel.some(t => t !== 'hawk' && t !== 'thunder' && t !== 'pelican')) fail('AIR must not select ground units: ' + JSON.stringify(airSel), srv);
  if (!airSel.includes('hawk') || !airSel.includes('thunder') || !airSel.includes('pelican')) fail('AIR should select every aircraft: ' + JSON.stringify(airSel), srv);
  console.log('ok AIR selects only aircraft', airSel);

  await p.evaluate(() => __ts.toggleSelPick());
  await p.waitForTimeout(150);
  await p.evaluate(() => document.querySelector('#selPick [data-cat=vehicles]').click());
  await p.waitForTimeout(200);
  const vehSel = await typesOf();
  if (!vehSel.length || vehSel.some(t => t !== 'dart')) fail('VEHICLES must not select aircraft or bots: ' + JSON.stringify(vehSel), srv);
  console.log('ok VEHICLES selects only vehicles', vehSel);

  await p.evaluate(() => __ts.toggleSelPick());
  await p.waitForTimeout(150);
  await p.evaluate(() => document.querySelector('#selPick [data-cat=bots]').click());
  await p.waitForTimeout(200);
  const botSel = await typesOf();
  if (!botSel.length || botSel.some(t => t !== 'grunt')) fail('BOTS must not select aircraft or vehicles: ' + JSON.stringify(botSel), srv);
  console.log('ok BOTS selects only bots', botSel);

  await p.evaluate(() => __ts.toggleSelPick());
  await p.waitForTimeout(150);
  await p.evaluate(() => document.querySelector('#selPick [data-type=hawk]').click());
  await p.waitForTimeout(200);
  const hawkSel = await typesOf();
  if (!hawkSel.length || hawkSel.some(t => t !== 'hawk') || hawkSel.length !== 2) fail('tapping Hawk should select only that type: ' + JSON.stringify(hawkSel), srv);
  console.log('ok type button selects only that type', hawkSel);

  await p.evaluate(() => document.querySelector('#bot [data-a=army]').click());
  await p.waitForTimeout(200);
  const armySel = await typesOf();
  if (armySel.some(t => ['hawk', 'thunder', 'pelican', 'skimmer', 'commander'].includes(t))) fail('ARMY button must not select aircraft (or hover/commander): ' + JSON.stringify(armySel), srv);
  if (!armySel.includes('dart') || !armySel.includes('grunt')) fail('ARMY should still grab land combat units: ' + JSON.stringify(armySel), srv);
  console.log('ok ARMY excludes aircraft', armySel);

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v6.5.2 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

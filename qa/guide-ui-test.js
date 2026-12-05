'use strict';
/* Opens the in-game Field Guide in phone portrait, phone landscape and laptop layouts. Fails on any page error.
   Also writes the v6.1 QA screenshots. The title screen must not gain a Field Guide button. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8098, ROOT = path.join(__dirname, '..'), U = 'http://127.0.0.1:' + PORT + '/index.html?v=61';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(700);
  const b = await chromium.launch();
  const errs = [];
  const track = p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };

  async function startSolo(p) {
    await p.waitForTimeout(400);
    await p.evaluate(() => { document.querySelector('[data-go=sSolo]').click(); });
    await p.waitForTimeout(300);
    await p.evaluate(() => document.getElementById('soloGo').click());
    await p.waitForTimeout(1200);
    const ok = await p.evaluate(() => !!(window.__ts && __ts.state()));
    if (!ok) fail('skirmish did not start', srv);
  }
  async function openGuide(p) {
    await p.evaluate(() => document.getElementById('menuB').click());
    await p.waitForTimeout(250);
    await p.evaluate(() => document.getElementById('mGuide').click());
    await p.waitForTimeout(400);
    return p.evaluate(() => {
      const s = document.getElementById('sGuide');
      const cards = document.querySelectorAll('#gList .gcard');
      return { shown: s.classList.contains('show'), title: s.querySelector('h2') && s.querySelector('h2').textContent, n: cards.length, groups: [...document.querySelectorAll('#gGroups .ob')].map(b => b.textContent), cats: [...document.querySelectorAll('#gCats .ob')].map(b => b.textContent), scrollH: s.scrollHeight, clientH: s.clientHeight, paused: __ts.paused() };
    });
  }

  // title screen must stay as v6 (no Field Guide button)
  {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 } });
    const p = await ctx.newPage(); track(p);
    await p.goto(U + '&insets=59,0,34,0'); await p.waitForTimeout(400);
    const title = await p.evaluate(() => {
      const main = document.getElementById('sMain');
      return { shown: main.classList.contains('show'), labels: [...main.querySelectorAll('button')].map(b => b.textContent.trim()), hasGuide: !!document.getElementById('mGuide') && !main.contains(document.getElementById('mGuide')) };
    });
    if (!title.shown) fail('title not shown', srv);
    if (title.labels.some(l => /field guide|units/i.test(l) && !/TUTORIAL|HOW TO PLAY|SKIRMISH|MULTIPLAYER|CONTINUE/.test(l))) fail('title gained a guide button: ' + title.labels.join(', '), srv);
    if (!title.labels.includes('TUTORIAL') || !title.labels.includes('HOW TO PLAY') || !title.labels.includes('SKIRMISH')) fail('v6 title buttons missing: ' + title.labels.join(', '), srv);
    if (!title.hasGuide) fail('FIELD GUIDE button should exist in the in-game menu, not be missing from the document', srv);
    console.log('ok title screen unchanged', title.labels.join(' | '));
    await ctx.close();
  }

  const shots = [
    { name: 'units-portrait', w: 393, h: 852, ins: '59,0,34,0', touch: true },
    { name: 'units-landscape', w: 852, h: 393, ins: '0,59,21,59', touch: true },
    { name: 'units-laptop', w: 1280, h: 800, ins: null, touch: false }
  ];
  let firstN = 0;
  for (const sh of shots) {
    const opts = { viewport: { width: sh.w, height: sh.h }, deviceScaleFactor: sh.touch ? 2 : 1 };
    if (sh.touch) { opts.hasTouch = true; opts.isMobile = true; }
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage(); track(p);
    await p.goto(U + (sh.ins ? '&insets=' + sh.ins : ''));
    await startSolo(p);
    const info = await openGuide(p);
    if (!info.shown) fail(sh.name + ' guide not shown', srv);
    if (info.n < 15) fail(sh.name + ' too few unit entries: ' + info.n, srv);
    if (!info.groups.includes('Units') || !info.groups.includes('Buildings')) fail(sh.name + ' missing Units/Buildings tabs', srv);
    if (info.paused !== true) fail(sh.name + ' skirmish should pause while the guide is open', srv);
    if (firstN && info.n !== firstN) fail(sh.name + ' entry count changed: ' + info.n + ' vs ' + firstN, srv);
    firstN = info.n;
    await p.screenshot({ path: path.join(ROOT, 'qa', sh.name + '.png') });
    console.log('ok', sh.name, JSON.stringify({ n: info.n, cats: info.cats, scroll: [info.scrollH, info.clientH], paused: info.paused }));

    if (sh.name === 'units-laptop') {
      // expand a card, then switch to Buildings and expand a factory
      await p.evaluate(() => document.querySelector('.gcard[data-id=howler]').click());
      await p.waitForTimeout(250);
      const det = await p.evaluate(() => {
        const c = document.querySelector('.gcard[data-id=howler]');
        return { on: c.classList.contains('on'), text: c.innerText, hasWeapon: /Weapon/.test(c.innerText), hasCost: /264/.test(c.innerText) };
      });
      if (!det.on || !det.hasWeapon || !det.hasCost) fail('howler detail missing stats: ' + JSON.stringify(det), srv);
      await p.screenshot({ path: path.join(ROOT, 'qa/units-detail.png') });
      console.log('ok units-detail howler expanded');
      await p.evaluate(() => document.querySelector('#gGroups [data-g=buildings]').click());
      await p.waitForTimeout(200);
      const bn = await p.evaluate(() => document.querySelectorAll('#gList .gcard').length);
      if (bn < 15) fail('buildings tab too few entries: ' + bn, srv);
      console.log('ok buildings tab', bn, 'entries');
    }
    // (i) button on a single selected type
    if (sh.name === 'units-portrait') {
      await p.evaluate(() => document.getElementById('gBack').click());
      await p.waitForTimeout(200);
      await p.evaluate(() => { const S = __ts.state(), me = __ts.me(); const c = S.ents.find(e => e.owner === me && e.type === 'commander'); __ts.sel([c.id]); __ts.show(null); });
      await p.waitForTimeout(300);
      const hasI = await p.evaluate(() => !!document.querySelector('#sel [data-a=guide]'));
      if (!hasI) fail('missing (i) button on selected Commander', srv);
      await p.evaluate(() => document.querySelector('#sel [data-a=guide]').click());
      await p.waitForTimeout(300);
      const opened = await p.evaluate(() => ({ shown: document.getElementById('sGuide').classList.contains('show'), open: document.querySelector('.gcard.on') && document.querySelector('.gcard.on').dataset.id }));
      if (!opened.shown || opened.open !== 'commander') fail('(i) did not open the Commander entry: ' + JSON.stringify(opened), srv);
      console.log('ok (i) button opens the Commander entry');
    }
    await ctx.close();
  }

  await b.close();
  if (errs.length) fail('page errors: ' + JSON.stringify(errs), srv);
  console.log('ok no page errors in any layout');
  console.log('v6.1 guide UI tests passed');
  srv.kill();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

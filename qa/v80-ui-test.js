'use strict';
/* Responsive HUD: laptop, iPad landscape, iPad portrait. No console errors. Build list and command bar stay inside the viewport. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8120, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

const views = [
  { name: 'laptop-1280', w: 1280, h: 800 },
  { name: 'laptop-1440', w: 1440, h: 900 },
  { name: 'ipad-1024', w: 1024, h: 768 },
  { name: 'ipad-1180', w: 1180, h: 820 },
  { name: 'ipad-portrait-768', w: 768, h: 1024 },
  { name: 'ipad-portrait-820', w: 820, h: 1180 }
];

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(500);
  const b = await chromium.launch();
  const url = 'http://127.0.0.1:' + PORT + '/index.html?v=80';
  for (const v of views) {
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', msg => { if (msg.type() === 'error') errs.push(msg.text()); });
    await p.goto(url);
    await p.waitForTimeout(300);
    await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
    await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
    await p.waitForTimeout(200);
    const setup = await p.evaluate(() => ({
      sizes: [...document.querySelectorAll('#soloSize [data-size]')].map(b => b.dataset.size),
      presets: [...document.querySelectorAll('#soloPreset [data-pre]')].map(b => b.dataset.pre)
    }));
    if (setup.sizes.join(',') !== 'medium,large,huge') fail(v.name + ' map sizes missing: ' + setup.sizes, srv);
    if (setup.presets.join(',') !== 'ffa,2v2,3v3') fail(v.name + ' team presets missing: ' + setup.presets, srv);
    await p.evaluate(() => { __ts.setSolo({ n: 2, size: 'medium', go: false }); document.getElementById('soloGo').click(); });
    await p.waitForTimeout(900);
    const fit = await p.evaluate(() => {
      const build = document.getElementById('build');
      const bot = document.getElementById('bot');
      const side = document.getElementById('side');
      const br = build.getBoundingClientRect();
      const bb = bot.getBoundingClientRect();
      const sr = side.getBoundingClientRect();
      const vh = innerHeight, vw = innerWidth;
      const labels = [...bot.querySelectorAll('.ob')].map(el => ({
        t: (el.querySelector('span') || el).innerText.replace(/\s+/g, ' ').trim(),
        overflow: el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 3,
        bottom: el.getBoundingClientRect().bottom
      }));
      return {
        vh, vw,
        buildInside: br.top >= 0 && br.bottom <= vh + 1 && br.height > 40,
        botInside: bb.top >= 0 && bb.bottom <= vh + 1 && bb.right <= vw + 1,
        sideInside: sr.bottom <= vh + 1,
        scrollable: build.scrollHeight <= build.clientHeight + 2 || getComputedStyle(build).overflowY === 'auto' || getComputedStyle(build).overflowY === 'scroll',
        labels,
        groups: [...document.querySelectorAll('#groupBar button')].filter(el => el.offsetParent).map(el => (el.childNodes[0].textContent || '').trim().toUpperCase() + ':' + ((el.querySelector('b') || {}).textContent || '')),
        world: __ts.state() && __ts.state().W
      };
    });
    if (errs.length) fail(v.name + ' console errors: ' + errs.join(' | '), srv);
    if (!fit.buildInside) fail(v.name + ' build menu is outside the viewport ' + JSON.stringify(fit), srv);
    if (!fit.botInside) fail(v.name + ' command bar is outside the viewport ' + JSON.stringify(fit), srv);
    if (!fit.sideInside) fail(v.name + ' side panel extends past the viewport', srv);
    if (!fit.scrollable) fail(v.name + ' build list cannot scroll', srv);
    const clipped = fit.labels.filter(l => l.overflow || l.bottom > fit.vh + 1);
    if (clipped.length) fail(v.name + ' clipped command labels: ' + JSON.stringify(clipped), srv);
    if (fit.groups.some(l => !/^(FIGHTERS|AIR|BUILDERS):[1-9]\d*$/.test(l))) fail(v.name + ' group buttons (shown only with a count): ' + fit.groups, srv);
    if (!(fit.world >= 2800)) fail(v.name + ' world too small ' + fit.world, srv);
    console.log('ok', v.name, fit.vw + 'x' + fit.vh, 'buttons', fit.labels.length);
    await ctx.close();
  }
  await b.close();
  srv.kill();
  console.log('v80-ui-test ok');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
/* v7.0.1 UI: STANCE popover, iPhone 15 Pro portrait + landscape, screenshots, fit checks. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8106, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = (p, name) => p.screenshot({ path: path.join(ROOT, 'qa', 'v701-' + name + '.png') });
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

const measure = () => {
  const vw = innerWidth, vh = innerHeight;
  const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0;
  const sab = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0;
  const sal = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sal')) || 0;
  const sar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sar')) || 0;
  const issues = [];
  const box = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const overflowOf = el => {
    const cs = getComputedStyle(el);
    if (cs.overflow === 'hidden' || cs.overflowX === 'hidden' || (cs.whiteSpace === 'nowrap' && cs.textOverflow === 'ellipsis')) return false;
    return el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2;
  };
  for (const el of document.querySelectorAll('button, .ob, .bigb, #sel b, #top, h1, h2, h3')) {
    if (!el.offsetParent && getComputedStyle(el).display === 'none') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.right > vw + 2 || r.left < -2) issues.push('overflow-x ' + (el.id || el.className || el.tagName) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
    if (el.matches('button.ob, button.bigb, #bot .ob, #stancePop .ob, #selPick .ob, #soloDiff .ob, #soloEnd .ob, #lbEnd .ob') && r.height + 0.5 < 44 && r.width > 0 && getComputedStyle(el).display !== 'none' && r.bottom > 0 && r.top < vh) {
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (el.closest('#top') || el.classList.contains('ginfo') || el.classList.contains('tbtn') || el.id === 'sideTab') continue;
      issues.push('small-target ' + txt + ' h=' + Math.round(r.height));
    }
  }
  const bot = document.getElementById('bot');
  let botRows = 0, botHmin = 99;
  if (bot && getComputedStyle(bot).display !== 'none') {
    const btns = [...bot.querySelectorAll('.ob')].map(b => box(b)).filter(r => r.h > 0);
    const tops = [...new Set(btns.map(b => Math.round(b.t)))];
    botRows = tops.length;
    botHmin = btns.reduce((m, b) => Math.min(m, b.h), 99);
  }
  const world = (window.__ts && __ts.state && __ts.state()) ? { W: __ts.state().W, H: __ts.state().H } : null;
  return { vw, vh, sat, sab, sal, sar, issues, botRows, botHmin, world, bodyW: document.body.scrollWidth };
};

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(800);
  const b = await chromium.launch();
  const errs = [];

  async function open(w, h, insets, dpr) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://127.0.0.1:' + PORT + '/index.html?v=701&insets=' + insets);
    await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
    await p.reload();
    await p.waitForTimeout(400);
    return { ctx, p };
  }

  // ---- Portrait title / setup / help / lobby ----
  let { ctx, p } = await open(393, 852, '59,0,34,0', 3);
  await shot(p, 'title-portrait');
  await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
  await p.waitForTimeout(300);
  const soloOk = await p.evaluate(() => {
    const diffs = [...document.querySelectorAll('#soloDiff [data-diff]')].map(b => b.dataset.diff);
    const ends = [...document.querySelectorAll('#soloEnd [data-end]')].map(b => b.dataset.end);
    return { diffs: [...new Set(diffs)], ends };
  });
  if (!soloOk.diffs.includes('easy') || !soloOk.diffs.includes('medium') || !soloOk.diffs.includes('hard')) fail('skirmish should offer Easy, Medium, Hard: ' + JSON.stringify(soloOk), srv);
  if (!soloOk.ends.includes('commander') || !soloOk.ends.includes('anni')) fail('skirmish should offer Commander and Annihilation: ' + JSON.stringify(soloOk), srv);
  await shot(p, 'skirmish-portrait');
  console.log('ok skirmish setup', soloOk);

  await p.evaluate(() => document.querySelector('[data-go=sHelp]') ? document.querySelector('[data-go=sHelp]').click() : document.querySelector('[data-go=sMain]').click());
  await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('[data-go=sMain]') && document.querySelector('[data-go=sMain]').click());
  await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('[data-go=sHelp]').click());
  await p.waitForTimeout(350);
  await shot(p, 'howto-portrait');
  await p.evaluate(() => document.querySelector('#sHelp [data-go=sMain], #sHelp .ob').click());
  await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('[data-go=sMp]').click());
  await p.waitForTimeout(250);
  await shot(p, 'mp-portrait');
  await p.fill('#mpName', 'Ryan');
  await p.click('#mpCreate');
  await p.waitForTimeout(700);
  const lobby = await p.evaluate(() => ({ code: (document.getElementById('lbCode') || {}).textContent, end: [...document.querySelectorAll('#lbEnd [data-end]')].map(b => b.dataset.end) }));
  if (lobby.end.length && !(lobby.end.includes('commander') && lobby.end.includes('anni'))) fail('lobby should offer end modes: ' + JSON.stringify(lobby), srv);
  await shot(p, 'lobby-portrait');
  console.log('ok lobby', lobby);
  await ctx.close();

  // ---- In-game portrait ----
  ({ ctx, p } = await open(393, 852, '59,0,34,0', 3));
  await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
  await p.waitForTimeout(250);
  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 2, diffs: ['easy', 'easy', 'easy', 'easy', 'easy'], endMode: 'commander' }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(1600);
  if (!(await p.evaluate(() => !!(window.__ts && __ts.state())))) fail('skirmish did not start', srv);
  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  await p.waitForTimeout(200);
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    __ts.sel([com.id]);
  });
  await p.waitForTimeout(300);
  await shot(p, 'game-portrait');
  let m = await p.evaluate(measure);
  if (m.world && (m.world.W < 4200 || m.world.H < 4200)) fail('2p world should be at least 4200: ' + JSON.stringify(m.world), srv);
  if (m.botRows > 2) fail('bottom bar must stay two rows, got ' + m.botRows, srv);
  if (m.botHmin < 48) fail('bottom buttons shorter than 48px: ' + m.botHmin, srv);
  const smallMain = (m.issues || []).filter(i => i.startsWith('small-target') && !/i$|Field Guide|DONE/i.test(i));
  // STANCE button itself must be 44+
  const stH = await p.evaluate(() => {
    const b = document.querySelector('#sel [data-a=stancepop]');
    return b ? Math.round(b.getBoundingClientRect().height) : 0;
  });
  if (stH < 44) fail('STANCE button should be at least 44px, got ' + stH, srv);
  console.log('ok portrait game', { botRows: m.botRows, botHmin: m.botHmin, stH, issues: m.issues });

  await p.evaluate(() => document.querySelector('#sel [data-a=stancepop]').click());
  await p.waitForTimeout(250);
  await shot(p, 'stance-portrait');
  const pop = await p.evaluate(() => {
    const el = document.getElementById('stancePop');
    const r = el.getBoundingClientRect();
    const btns = [...el.querySelectorAll('.ob')].map(b => ({ t: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width) }));
    const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0;
    const sab = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0;
    return { show: el.classList.contains('show'), t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height), btns, vh: innerHeight, sat, sab, underNotch: r.top < sat - 1, underHome: r.bottom > innerHeight - sab + 8 };
  });
  if (!pop.show) fail('STANCE popover did not open', srv);
  if (pop.btns.some(b => b.h < 44)) fail('STANCE options under 44px: ' + JSON.stringify(pop.btns), srv);
  if (pop.underNotch) fail('STANCE popover sits under the notch: ' + JSON.stringify(pop), srv);
  console.log('ok stance popover layout', pop);
  await p.evaluate(() => document.querySelector('#stancePop [data-a=fire][data-v="0"]').click());
  await p.waitForTimeout(150);
  const fireSet = await p.evaluate(() => (__ts.state().ents.find(e => e.type === 'commander' && e.owner === __ts.me()) || {}).fire);
  if (fireSet !== 0) fail('Hold Fire was not applied, fire=' + fireSet, srv);
  await p.evaluate(() => document.querySelector('#stancePop [data-a=stanceclose]').click());
  await p.waitForTimeout(150);
  const closed = await p.evaluate(() => !document.getElementById('stancePop').classList.contains('show'));
  if (!closed) fail('Done should close the STANCE popover', srv);

  // SPEED
  await p.evaluate(() => document.querySelector('#bot [data-a=speed]').click());
  await p.waitForTimeout(200);
  const sp = await p.evaluate(() => __ts.state().speed);
  if (sp !== 2) fail('SPEED should cycle to 2, got ' + sp, srv);

  // Factory T1 + REPEAT, then T2 roster
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me(), D = Sim.DEFS;
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    const mk = (t, dx) => {
      const d = D[t];
      const f = { id: S.nextId++, type: t, owner: me, kind: d.kind, cls: d.cls, x: com.x + dx, y: com.y, px: com.x + dx, py: com.y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0, cds: [], order: null, path: null, done: true, prog: 1, nano: 0, dead: false, queue: [], qp: 0, rally: null, rep: 0 };
      S.ents.push(f); S.byId.set(f.id, f); return f;
    };
    window.__qaFac = mk('vehfac', 80).id;
    window.__qaFac2 = mk('vehfac2', 180).id;
    __ts.sel([window.__qaFac]);
  });
  await p.waitForTimeout(300);
  await shot(p, 'factory-portrait');
  const fac = await p.evaluate(() => ({
    repeat: !!document.querySelector('#bot [data-a=repeat]'),
    names: [...document.querySelectorAll('#build .ic span')].map(s => s.childNodes[0] && s.childNodes[0].textContent)
  }));
  if (!fac.repeat) fail('REPEAT should show when a factory is selected', srv);
  await p.evaluate(() => document.querySelector('#bot [data-a=repeat]').click());
  await p.waitForTimeout(200);
  await p.evaluate(() => __ts.sel([window.__qaFac2]));
  await p.waitForTimeout(300);
  await shot(p, 'factory-t2-portrait');
  const t2 = await p.evaluate(() => [...document.querySelectorAll('#build .ic span')].map(s => (s.childNodes[0] && s.childNodes[0].textContent) || '').filter(Boolean));
  if (!t2.includes('Advanced Heavy Tank') || !t2.includes('Heavy Construction Vehicle') || !t2.includes('Amphibious Vehicle')) fail('T2 factory should list Advanced Heavy Tank, Heavy Construction Vehicle, Amphibious Vehicle: ' + t2.join(', '), srv);
  console.log('ok T2 factory panel', t2);

  // SELECT groups
  await p.evaluate(() => document.querySelector('#bot [data-a=select]').click());
  await p.waitForTimeout(250);
  await shot(p, 'select-portrait');
  await p.evaluate(() => { if (window.__ts && __ts.closeSelPick) __ts.closeSelPick(); });
  await p.waitForTimeout(150);

  // Build options: stakes, charge, pads on commander
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    __ts.sel([com.id]);
  });
  await p.waitForTimeout(300);
  await shot(p, 'build-portrait');
  const basic = await p.evaluate(() => [...document.querySelectorAll('#build .ic span')].map(s => (s.childNodes[0] && s.childNodes[0].textContent) || '').filter(Boolean));
  if (!basic.includes('Barrier Posts') || !basic.includes('Proximity Charge') || !basic.includes('Repair Bay') || !basic.includes('Landing Pad')) fail('Commander should be able to build Barrier Posts, Proximity Charge, Repair Bay, Landing Pad: ' + basic.join(', '), srv);

  // Field Guide
  await p.evaluate(() => { const b = document.querySelector('#sel [data-a=guide]'); if (b) b.click(); });
  await p.waitForTimeout(400);
  await shot(p, 'guide-portrait');
  await p.evaluate(() => { const b = document.getElementById('gBack'); if (b) b.click(); });
  await p.waitForTimeout(200);

  // Menu
  await p.click('#menuB');
  await p.waitForTimeout(250);
  await shot(p, 'menu-portrait');
  await p.evaluate(() => { const b = document.getElementById('mBack') || document.querySelector('#menu .ob'); if (b && b.id !== 'mGuide') { /* leave open or close */ } const cl = document.getElementById('mResume') || document.getElementById('menuBack'); if (cl) cl.click(); });
  await p.waitForTimeout(200);

  const portraitIssues = await p.evaluate(measure);
  console.log('ok portrait issues', portraitIssues.issues);
  await ctx.close();

  // ---- Landscape game + stance ----
  ({ ctx, p } = await open(852, 393, '0,59,21,59', 3));
  await shot(p, 'title-landscape');
  await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
  await p.waitForTimeout(300);
  await shot(p, 'skirmish-landscape');
  await p.evaluate(() => { __ts.setSolo({ color: 'red', n: 2 }); document.getElementById('soloGo').click(); });
  await p.waitForTimeout(1600);
  await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
  await p.waitForTimeout(200);
  await p.evaluate(() => {
    const S = __ts.state(), me = __ts.me();
    const com = S.ents.find(e => e.owner === me && e.type === 'commander');
    __ts.sel([com.id]);
  });
  await p.waitForTimeout(300);
  await shot(p, 'game-landscape');
  const land = await p.evaluate(measure);
  if (land.world && (land.world.W < 4200 || land.world.H < 4200)) fail('landscape 2p world should be at least 4200', srv);
  await p.evaluate(() => document.querySelector('#sel [data-a=stancepop]').click());
  await p.waitForTimeout(250);
  await shot(p, 'stance-landscape');
  const landPop = await p.evaluate(() => {
    const el = document.getElementById('stancePop');
    const r = el.getBoundingClientRect();
    const btns = [...el.querySelectorAll('.ob')].map(b => Math.round(b.getBoundingClientRect().height));
    const sal = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sal')) || 0;
    const sar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sar')) || 0;
    const bot = document.getElementById('bot').getBoundingClientRect();
    return { show: el.classList.contains('show'), l: Math.round(r.left), rgt: Math.round(r.right), minH: Math.min(...btns), vw: innerWidth, sal, sar, underLeft: r.left < sal - 2, underRight: r.right > innerWidth - sar + 2, botTop: Math.round(bot.top), popB: Math.round(r.bottom), overlapBot: r.bottom > bot.top + 3 };
  });
  if (!landPop.show) fail('landscape STANCE popover did not open', srv);
  if (landPop.minH < 44) fail('landscape STANCE options under 44px: ' + JSON.stringify(landPop), srv);
  if (landPop.overlapBot) fail('landscape STANCE popover overlaps the bottom bar: ' + JSON.stringify(landPop), srv);
  console.log('ok landscape stance', landPop);
  await p.evaluate(() => document.querySelector('#sHelp, [data-go=sHelp]') || true);
  await p.evaluate(() => document.querySelector('#stancePop [data-a=stanceclose]') && document.querySelector('#stancePop [data-a=stanceclose]').click());
  await p.click('#menuB');
  await p.waitForTimeout(250);
  const hasGuide = await p.evaluate(() => !!document.getElementById('mGuide'));
  if (hasGuide) {
    await p.click('#mGuide');
    await p.waitForTimeout(400);
    await shot(p, 'guide-landscape');
    await p.evaluate(() => { const b = document.getElementById('gBack'); if (b) b.click(); });
  }
  await ctx.close();

  if (errs.length) fail('page errors: ' + errs.join(' | '), srv);
  await b.close();
  srv.kill();
  console.log('v7.0.1 UI tests passed');
})().catch(e => { console.error(e); process.exit(1); });

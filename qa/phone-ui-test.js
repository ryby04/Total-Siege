'use strict';
/* Phone UI: iPhone 15 Pro and iPhone SE, portrait and landscape.
   Title, skirmish, lobby, HUD, attack banner, resource sharing, armory checkout, scoreboard. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8136, ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (m, srv) => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };

const views = [
  { name: 'iphone15-portrait', w: 393, h: 852, ins: '59,0,34,0', land: false },
  { name: 'iphone15-landscape', w: 852, h: 393, ins: '0,59,21,59', land: true },
  { name: 'iphonese-portrait', w: 375, h: 667, ins: '20,0,0,0', land: false },
  { name: 'iphonese-landscape', w: 667, h: 375, ins: '0,0,0,0', land: true }
];

const installAudit = () => {
  window.__phoneAudit = () => {
  const vw = innerWidth, vh = innerHeight;
  const cs = getComputedStyle(document.documentElement);
  const num = k => parseFloat(cs.getPropertyValue(k)) || 0;
  const sat = num('--sat'), sab = num('--sab'), sal = num('--sal'), sar = num('--sar'), vhVar = num('--vh');
  const issues = [];
  const shown = document.querySelector('.scr.show');
  const inGame = document.body.classList.contains('in-game');
  const vis = el => {
    if (!el) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    if (el.closest('[hidden]')) return false;
    return true;
  };
  const box = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  if (shown) {
    if (shown.scrollWidth > shown.clientWidth + 2) issues.push(shown.id + ' scrolls sideways');
    const pad = getComputedStyle(shown);
    if ((parseFloat(pad.paddingTop) || 0) + 1 < sat && shown.id !== 'sGuide') issues.push(shown.id + ' padding-top under notch');
    if ((parseFloat(pad.paddingBottom) || 0) + 1 < sab) issues.push(shown.id + ' padding-bottom under home indicator');
    if ((parseFloat(pad.paddingLeft) || 0) + 1 < sal) issues.push(shown.id + ' padding-left under inset');
    if ((parseFloat(pad.paddingRight) || 0) + 1 < sar) issues.push(shown.id + ' padding-right under inset');
  }
  const reach = (el, minH, minW) => {
    if (!vis(el)) return;
    const label = (el.innerText || el.getAttribute('aria-label') || el.id || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const sc = el.closest('.scr');
    if (sc) el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    if (r.left < -1 || r.right > vw + 1) issues.push('offscreen ' + label);
    if (r.top < -1 || r.bottom > vh + 1) issues.push('unreachable ' + label);
    if (minH && r.height + 0.5 < minH) issues.push('short ' + label + ' h=' + Math.round(r.height));
    if (minW && r.width + 0.5 < minW) issues.push('narrow ' + label + ' w=' + Math.round(r.width));
    if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 3) issues.push('clipped ' + label);
    const cx = Math.min(vw - 2, Math.max(2, r.left + r.width / 2));
    const cy = Math.min(vh - 2, Math.max(2, r.top + Math.min(r.height / 2, 18)));
    const hit = document.elementFromPoint(cx, cy);
    if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) issues.push('covered ' + label + ' by ' + (hit.id || hit.className || hit.tagName));
  };
  return { vw, vh, sat, sab, sal, sar, vhVar, issues, shown: shown && shown.id, inGame, vis, box, reach };
  };
};

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT: String(PORT), QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(500);
  const b = await chromium.launch();
  for (const v of views) {
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', msg => { if (msg.type() === 'error') errs.push(msg.text()); });
    await p.addInitScript(installAudit);
    await p.goto('http://127.0.0.1:' + PORT + '/index.html?v=phone&insets=' + v.ins);
    await p.evaluate(() => { try { localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
    await p.reload();
    await p.waitForTimeout(350);
    const bad = () => errs.length ? errs.join(' | ') : '';

    const title = await p.evaluate(() => {
      const a = __phoneAudit();
      for (const el of document.querySelectorAll('#sMain .bigb, #sMain .legal a')) a.reach(el, 44, 44);
      const h = document.querySelector('#sMain h1');
      h.scrollIntoView({ block: 'start' });
      const r = h.getBoundingClientRect();
      if (r.left < -1 || r.right > innerWidth + 1) a.issues.push('title offscreen');
      if (r.top < a.sat - 1) a.issues.push('title under notch');
      return a.issues;
    });
    if (bad()) fail(v.name + ' console: ' + bad(), srv);
    if (title.length) fail(v.name + ' title: ' + title.join(' ;; '), srv);

    await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
    await p.waitForTimeout(250);
    await p.evaluate(() => __ts.setSolo({ n: 6, size: 'huge' }));
    await p.waitForTimeout(200);
    const sk = await p.evaluate(() => {
      const a = __phoneAudit();
      const sizes = [...document.querySelectorAll('#soloSize [data-size]')].map(b => b.dataset.size);
      const presets = [...document.querySelectorAll('#soloPreset [data-pre]')].map(b => b.dataset.pre);
      if (sizes.join(',') !== 'medium,large,huge') a.issues.push('sizes ' + sizes);
      if (presets.join(',') !== 'ffa,2v2,3v3') a.issues.push('teams ' + presets);
      for (const el of document.querySelectorAll('#soloSize .ob, #soloPreset .ob, #soloN .ob, #soloEnd .ob, #soloTeam .ob, #soloDiff [data-team], #soloGo')) a.reach(el, 44, 40);
      for (const el of document.querySelectorAll('#sSolo .sw')) a.reach(el, 40, 40);
      for (const el of document.querySelectorAll('#soloMaps .mapc b')) {
        if (el.scrollWidth > el.clientWidth + 2) a.issues.push('map name clipped ' + el.textContent.trim());
      }
      a.reach(document.querySelector('#sSolo [data-go=sMain]'), 40, 40);
      return a.issues;
    });
    if (sk.length) fail(v.name + ' skirmish: ' + sk.join(' ;; '), srv);

    await p.evaluate(() => document.querySelector('#sSolo [data-go=sMain]').click());
    await p.waitForTimeout(150);
    await p.evaluate(() => document.querySelector('[data-go=sArmory]').click());
    await p.waitForTimeout(200);
    await p.evaluate(() => { const b = document.querySelector('#armList [data-sku]'); if (b) b.click(); });
    await p.waitForTimeout(200);
    const arm = await p.evaluate(() => {
      const a = __phoneAudit();
      const list = document.getElementById('armList');
      const check = document.getElementById('armCheck');
      if (!list.hidden && getComputedStyle(list).display !== 'none') a.issues.push('store list still visible at checkout');
      if (check.hidden || getComputedStyle(check).display === 'none') a.issues.push('checkout hidden');
      a.reach(document.getElementById('armBuy'), 44, 44);
      a.reach(document.getElementById('armBackItem'), 44, 44);
      a.reach(document.getElementById('armCode'), 44, 44);
      const r = document.getElementById('armCheck').getBoundingClientRect();
      if (r.left < a.sal - 2 || r.right > innerWidth - a.sar + 2) a.issues.push('checkout outside safe area');
      return a.issues;
    });
    if (arm.length) fail(v.name + ' armory: ' + arm.join(' ;; '), srv);

    await p.evaluate(() => document.getElementById('armBack').click());
    await p.waitForTimeout(120);
    await p.evaluate(() => document.querySelector('[data-go=sMp]').click());
    await p.waitForTimeout(100);
    await p.fill('#mpName', 'Ryan');
    await p.click('#mpCreate');
    await p.waitForTimeout(700);
    const lobby = await p.evaluate(() => {
      const a = __phoneAudit();
      if (document.querySelector('.scr.show')?.id !== 'sLobby') a.issues.push('lobby did not open');
      const sizes = [...document.querySelectorAll('#lbSize [data-size]')].map(b => b.dataset.size);
      const presets = [...document.querySelectorAll('#lbPreset [data-pre]')].map(b => b.dataset.pre);
      if (sizes.join(',') !== 'medium,large,huge') a.issues.push('lobby sizes ' + sizes);
      if (presets.join(',') !== 'ffa,2v2,3v3') a.issues.push('lobby teams ' + presets);
      for (const el of document.querySelectorAll('#lbSlots [data-team], #lbSize .ob, #lbPreset .ob, #lbCol .sw, #lbStart')) a.reach(el, 40, 40);
      return a.issues;
    });
    if (bad()) fail(v.name + ' console: ' + bad(), srv);
    if (lobby.length) fail(v.name + ' lobby: ' + lobby.join(' ;; '), srv);
    await p.evaluate(() => document.getElementById('lbLeave').click());
    await p.waitForTimeout(200);

    await p.evaluate(() => document.querySelector('[data-go=sMain]').click());
    await p.waitForTimeout(100);
    await p.evaluate(() => document.querySelector('[data-go=sSolo]').click());
    await p.waitForTimeout(150);
    await p.evaluate(() => { __ts.setSolo({ n: 4, size: 'medium', go: false }); document.querySelector('#soloPreset [data-pre="2v2"]').click(); document.getElementById('soloGo').click(); });
    await p.waitForTimeout(1100);
    await p.evaluate(() => { const b = document.getElementById('hintOk'); if (b) b.click(); });
    await p.waitForTimeout(150);

    const cv0 = await p.evaluate(() => {
      const c = document.getElementById('c');
      return { w: c.width, h: c.height, sw: c.style.width, sh: c.style.height };
    });
    await p.waitForTimeout(400);
    const hud = await p.evaluate((land) => {
      const a = __phoneAudit();
      if (Math.abs(a.vhVar - a.vh) > 2) a.issues.push('--vh ' + a.vhVar + ' != ' + a.vh);
      const top = document.getElementById('top').getBoundingClientRect();
      const bot = document.getElementById('bot').getBoundingClientRect();
      const side = document.getElementById('side').getBoundingClientRect();
      if (top.top + 0.5 < a.sat - 1) a.issues.push('top bar under notch');
      if (Math.abs(a.vh - bot.bottom) > 2) a.issues.push('command bar gap ' + (a.vh - bot.bottom));
      if (bot.right > a.vw + 1 || bot.left < -1) a.issues.push('command bar offscreen');
      const botEl = document.getElementById('bot');
      if (botEl.scrollWidth > botEl.clientWidth + 4) a.issues.push('command bar scrolls sideways');
      const minH = land ? 44 : 48;
      for (const el of botEl.querySelectorAll('.ob')) a.reach(el, minH, land ? 44 : 36);
      // v9.0: group chips show counts and hide when empty
      const groups = [...document.querySelectorAll('#groupBar button')].filter(g => g.offsetParent);
      const gl = groups.map(g => (g.childNodes[0].textContent || '').trim().toUpperCase() + ':' + ((g.querySelector('b') || {}).textContent || ''));
      if (gl.some(l => !/^(FIGHTERS|AIR|BUILDERS):[1-9]\d*$/.test(l))) a.issues.push('groups ' + gl);
      const gb = document.getElementById('groupBar').getBoundingClientRect();
      if (gb.bottom > bot.top + 1 && gb.top < bot.bottom) a.issues.push('group bar overlaps command bar');
      if (gb.right > a.vw - a.sar + 2) a.issues.push('group bar under right inset');
      if (gb.left < Math.max(side.right, a.sal) - 8 && gb.left < side.right - 2 && gb.bottom > side.top) a.issues.push('group bar covers build list');
      for (const el of groups) a.reach(el, 44, 64);
      const build = document.getElementById('build');
      const bst = getComputedStyle(build);
      if (bst.overflowY !== 'auto' && bst.overflowY !== 'scroll') a.issues.push('build list overflow ' + bst.overflowY);
      if (build.scrollHeight > build.clientHeight + 8) {
        build.scrollTop = build.scrollHeight;
        if (build.scrollTop < 8) a.issues.push('build list does not scroll');
      }
      const last = build.lastElementChild;
      if (last) {
        const lr = last.getBoundingClientRect();
        const br = build.getBoundingClientRect();
        if (lr.bottom > br.bottom + 2 || lr.top < br.top - 2) a.issues.push('last build card not fully in the list');
        if (lr.right > br.right + 2 || lr.left < br.left - 2) a.issues.push('build card sticks out of the list');
        if (lr.left < bot.right && lr.right > bot.left && lr.bottom > bot.top + 2) a.issues.push('build card sits under the command bar');
        if (lr.bottom > a.vh - a.sab + 2) a.issues.push('build card under the home indicator');
      }
      for (const sp of build.querySelectorAll('.ic span')) {
        const sr = sp.getBoundingClientRect();
        const card = sp.closest('.ic').getBoundingClientRect();
        const text = sp.innerText.replace(/\s+/g, ' ').trim().slice(0, 40);
        if (sr.height < 14 || sr.width < 8) a.issues.push('build label missing ' + text);
        if (sr.bottom > card.bottom + 2 || sr.top < card.top - 1) a.issues.push('build label outside card ' + text);
        if (sp.scrollWidth > sp.clientWidth + 3) a.issues.push('build label clipped ' + text);
      }
      const play = __ts.play();
      const needH = land ? 150 : 300;
      if (play.h < needH) a.issues.push('play height ' + Math.round(play.h));
      if (play.w < 180) a.issues.push('play width ' + Math.round(play.w));
      if (play.t < top.bottom - 2) a.issues.push('battlefield under the top bar');
      if (play.b > bot.top + 2) a.issues.push('battlefield under the command bar');
      if (play.l < side.right - 2) a.issues.push('battlefield under the side panel');
      const c = document.getElementById('c');
      return { issues: a.issues, cv: { w: c.width, h: c.height, sw: c.style.width, sh: c.style.height }, play: { w: Math.round(play.w), h: Math.round(play.h) } };
    }, v.land);
    if (hud.cv.w !== cv0.w || hud.cv.h !== cv0.h || hud.cv.sw !== cv0.sw || hud.cv.sh !== cv0.sh) fail(v.name + ' canvas resized during play ' + JSON.stringify({ cv0, cv: hud.cv }), srv);
    if (hud.issues.length) fail(v.name + ' hud: ' + hud.issues.join(' ;; '), srv);

    const pan = await p.evaluate(async () => {
      const cv = document.getElementById('c');
      const pr = __ts.play();
      const x = pr.l + pr.w * 0.62, y = pr.t + pr.h * 0.5;
      const before = { x: __ts.cam().x, y: __ts.cam().y, z: __ts.cam().z };
      const ptr = (type, id, px, py) => cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: px, clientY: py, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
      ptr('pointerdown', 1, x, y);
      ptr('pointermove', 1, x - 40, y - 16);
      ptr('pointermove', 1, x - 110, y - 50);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      ptr('pointerup', 1, x - 110, y - 50);
      await new Promise(r => setTimeout(r, 80));
      const after = { x: __ts.cam().x, y: __ts.cam().y, z: __ts.cam().z };
      const moved = Math.hypot(after.x - before.x, after.y - before.y);
      const z0 = after.z;
      const x2 = pr.l + pr.w * 0.55, y2 = pr.t + pr.h * 0.45;
      ptr('pointerdown', 1, x2 - 30, y2);
      ptr('pointerdown', 2, x2 + 30, y2);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      ptr('pointermove', 1, x2 - 70, y2);
      ptr('pointermove', 2, x2 + 70, y2);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const z1 = __ts.cam().z;
      ptr('pointerup', 1, x2 - 70, y2);
      ptr('pointerup', 2, x2 + 70, y2);
      return { moved, z0, z1 };
    });
    if (pan.moved < 8) fail(v.name + ' pan did not move the camera ' + JSON.stringify(pan), srv);
    if (!(pan.z1 > pan.z0 * 1.05)) fail(v.name + ' pinch did not zoom ' + JSON.stringify(pan), srv);

    await p.evaluate(() => {
      const S = __ts.state(), me = __ts.me();
      const e = S.ents.find(x => x.owner === me && x.type === 'commander');
      e.lastHit = S.tick; e.lastFrom = (me + 1) % S.players.length;
    });
    await p.waitForTimeout(700);
    const atk = await p.evaluate(() => {
      const a = __phoneAudit();
      const ban = document.getElementById('alertBanner');
      if (!ban.classList.contains('show')) a.issues.push('attack banner hidden');
      else {
        const r = ban.getBoundingClientRect();
        if (r.left < a.sal - 2 || r.right > innerWidth - a.sar + 2) a.issues.push('banner outside safe area');
        if (r.top < a.sat - 2 || r.bottom > innerHeight - 2) a.issues.push('banner offscreen');
        if (ban.scrollWidth > ban.clientWidth + 2) a.issues.push('banner text clipped');
        a.reach(ban, 36, 40);
      }
      const badge = document.getElementById('atkBadge');
      if (badge.classList.contains('show')) a.reach(badge, 44, 44);
      return a.issues;
    });
    if (atk.length) fail(v.name + ' attack: ' + atk.join(' ;; '), srv);

    const share = await p.evaluate(() => {
      const b = [...document.querySelectorAll('#bot .ob')].find(el => /SEND/.test(el.innerText));
      if (b) b.click();
      return !!b;
    });
    if (!share) fail(v.name + ' SEND missing for a teammate', srv);
    await p.waitForTimeout(200);
    const shareFit = await p.evaluate(() => {
      const a = __phoneAudit();
      const pop = document.getElementById('sharePop');
      if (!pop.classList.contains('show')) a.issues.push('share panel hidden');
      for (const el of pop.querySelectorAll('button')) a.reach(el, 44, 44);
      const gb = getComputedStyle(document.getElementById('groupBar')).display;
      if (gb !== 'none') a.issues.push('group bar still shown over the share panel');
      return a.issues;
    });
    if (shareFit.length) fail(v.name + ' share: ' + shareFit.join(' ;; '), srv);

    await p.evaluate(() => {
      const S = __ts.state();
      S.over = true; S.winner = __ts.me(); S.winnerTeam = S.players[__ts.me()].team;
    });
    await p.waitForTimeout(500);
    const score = await p.evaluate(() => {
      const a = __phoneAudit();
      const over = document.getElementById('over');
      if (!over.classList.contains('show')) a.issues.push('scoreboard hidden');
      const bg = getComputedStyle(over).backgroundColor;
      const m = String(bg).match(/rgba?\([^)]+,\s*([0-9.]+)\)/);
      if (m && +m[1] < 0.98) a.issues.push('scoreboard is translucent ' + bg);
      for (const cell of document.querySelectorAll('.scorerow.head b, .scorerow.head span')) {
        const r = cell.getBoundingClientRect();
        const p = cell.parentElement.getBoundingClientRect();
        if (r.right > p.right + 2 || r.left < p.left - 2) a.issues.push('score header overflows ' + cell.textContent.trim());
      }
      a.reach(document.getElementById('rematch'), 44, 44);
      a.reach(document.getElementById('again'), 44, 44);
      const rows = document.querySelectorAll('#score .scorerow:not(.head)').length;
      if (rows < 2) a.issues.push('score rows ' + rows);
      return a.issues;
    });
    if (bad()) fail(v.name + ' console: ' + bad(), srv);
    if (score.length) fail(v.name + ' scoreboard: ' + score.join(' ;; '), srv);
    console.log('ok', v.name, hud.play.w + 'x' + hud.play.h, 'pan', Math.round(pan.moved), 'zoom', pan.z0.toFixed(2), '->', pan.z1.toFixed(2));
    await ctx.close();
  }
  await b.close();
  srv.kill();
  console.log('phone-ui-test ok');
})().catch(e => { console.error(e); process.exit(1); });

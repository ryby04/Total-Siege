const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const U = 'http://127.0.0.1:8094/index.html?v=6';
(async () => {
  const b = await chromium.launch();
  const errs = [];
  async function phone(w, h, ins) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(w + 'x' + h + ' ' + e.message));
    await p.goto(U + '&insets=' + ins); await p.waitForTimeout(400);
    return p;
  }
  async function startSolo(p, map) {
    await p.evaluate(m => { document.querySelector('[data-go=sSolo]').click(); }, map);
    await p.waitForTimeout(300);
    await p.evaluate(m => { const c = document.querySelector('.mapc[data-m=' + m + ']'); if (c) c.click(); document.getElementById('soloGo').click(); }, map);
    await p.waitForTimeout(1500);
  }
  const rect = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }, sel);
  const which = process.argv[2] || 'all';
  if (which === 'all' || which === 'top') {
    // 1) top bar, iPhone 15 Pro portrait (top inset 59, bottom 34)
    let p = await phone(393, 852, '59,0,34,0'); await startSolo(p, 'highlands');
    const kids = await p.evaluate(() => [...document.querySelectorAll('#top > *')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }));
    console.log('portrait top', JSON.stringify(await rect(p, '#top')), 'children', JSON.stringify(kids));
    await p.screenshot({ path: 'qa/topbar-portrait.png' });
    // 2) landscape (left/right insets 59, bottom 21)
    p = await phone(852, 393, '0,59,21,59'); await startSolo(p, 'highlands');
    const kids2 = await p.evaluate(() => [...document.querySelectorAll('#top > *')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }));
    console.log('landscape top', JSON.stringify(await rect(p, '#top')), 'children', JSON.stringify(kids2), 'mini', JSON.stringify(await rect(p, '#mini')), 'bot', JSON.stringify(await rect(p, '#bot')));
    await p.screenshot({ path: 'qa/topbar-landscape.png' });
  }
  if (which === 'all' || which === 'game') {
    const p = await phone(852, 393, '0,59,21,59'); await startSolo(p, 'highlands');
    // shroud: zoom out over the start so black, dimmed and clear areas all show
    await p.evaluate(() => { const S = __ts.state(), me = __ts.me(); const c = __ts.cam(); c.z = 0.32; const com = S.ents.find(e => e.owner === me && e.type === 'commander'); c.x = com.x + 500; c.y = com.y - 100;
      // walk a scout path so there is an explored-but-out-of-sight trail
      com.x += 0; });
    await p.evaluate(() => { const S = __ts.state(), me = __ts.me(); const com = S.ents.find(e => e.owner === me && e.type === 'commander'); __ts.send({ t: 'move', ids: [com.id], x: com.x + 700, y: com.y - 300 }); });
    for (let i = 0; i < 40; i++) await p.waitForTimeout(250);
    await p.evaluate(() => { const S = __ts.state(), me = __ts.me(); const com = S.ents.find(e => e.owner === me && e.type === 'commander'); __ts.send({ t: 'move', ids: [com.id], x: S.players[me].sx, y: S.players[me].sy }); });
    for (let i = 0; i < 30; i++) await p.waitForTimeout(250);
    await p.screenshot({ path: 'qa/shroud.png' });
    const fogInfo = await p.evaluate(() => { const F = __ts.fog(); let ex = 0, v = 0; for (let i = 0; i < F.N; i++) { ex += F.explored[i]; v += F.vis[i]; } return { N: F.N, explored: ex, visible: v }; });
    console.log('shroud', JSON.stringify(fogInfo));
    // formation + rally: build a bot lab, queue grunts
    await p.evaluate(() => { const S = __ts.state(), me = __ts.me(), P = S.players[me]; P.m = P.capM = 50000; P.e = P.capE = 50000; window.__k = 0; });
    let placed = false;
    for (let k = 0; k < 12 && !placed; k++) {
      await p.evaluate(k => { const S = __ts.state(), me = __ts.me(); const com = S.ents.find(e => e.owner === me && e.type === 'commander'); const a = k * Math.PI / 6; __ts.send({ t: 'build', id: com.id, b: 'botlab', x: Math.round(S.players[me].sx + Math.cos(a) * 220), y: Math.round(S.players[me].sy + Math.sin(a) * 220) }); }, k);
      await p.waitForTimeout(200);
      placed = await p.evaluate(() => __ts.state().ents.some(e => e.owner === __ts.me() && e.type === 'botlab'));
    }
    for (let i = 0; i < 200; i++) { await p.waitForTimeout(150); const ok = await p.evaluate(() => { const S = __ts.state(), P = S.players[__ts.me()]; P.m = P.e = 50000; const f = S.ents.find(e => e.owner === __ts.me() && e.type === 'botlab'); return f && f.done; }); if (ok) break; }
    await p.evaluate(() => { const S = __ts.state(), me = __ts.me(); const f = S.ents.find(e => e.owner === me && e.type === 'botlab'); window.__f = f.id; __ts.send({ t: 'queue', id: f.id, u: 'grunt', n: 10 }); });
    for (let i = 0; i < 240; i++) { await p.waitForTimeout(250); const n = await p.evaluate(() => { const S = __ts.state(), P = S.players[__ts.me()]; P.m = P.e = 50000; return S.ents.filter(e => e.owner === __ts.me() && e.type === 'grunt').length; }); if (n >= 10) break; }
    await p.waitForTimeout(4000);
    await p.evaluate(() => { const S = __ts.state(); const f = S.ents.find(e => e.id === window.__f); const c = __ts.cam(); c.z = 0.8; c.x = f.x + 80; c.y = f.y; __ts.sel([f.id]); });
    await p.waitForTimeout(600);
    const rallyBtn = await p.evaluate(() => [...document.querySelectorAll('#bot .ob')].map(b => b.textContent));
    console.log('bottom bar with factory', JSON.stringify(rallyBtn));
    await p.screenshot({ path: 'qa/formation.png' });
    // rally via the RALLY button + tap
    await p.evaluate(() => [...document.querySelectorAll('#bot .ob')].find(b => /RALLY/.test(b.textContent)).click());
    const vp = p.viewportSize();
    await p.touchscreen.tap(Math.round(vp.width * 0.42), Math.round(vp.height * 0.3));
    await p.waitForTimeout(300);
    const rally = await p.evaluate(() => { const f = __ts.state().ents.find(e => e.id === window.__f); return f.rally; });
    console.log('rally set by tap', JSON.stringify(rally));
    await p.evaluate(() => { const S = __ts.state(); __ts.send({ t: 'queue', id: window.__f, u: 'grunt', n: 5 }); });
    for (let i = 0; i < 160; i++) { await p.waitForTimeout(250); await p.evaluate(() => { const P = __ts.state().players[__ts.me()]; P.m = P.e = 50000; }); }
    await p.evaluate(() => { const f = __ts.state().ents.find(e => e.id === window.__f); const c = __ts.cam(); c.z = 0.7; c.x = (f.x + f.rally.x) / 2; c.y = (f.y + f.rally.y) / 2; __ts.sel([f.id]); });
    await p.waitForTimeout(500);
    await p.screenshot({ path: 'qa/rally.png' });
    // select toggle + one-finger box drag (CDP touch events)
    await p.evaluate(() => [...document.querySelectorAll('#bot .ob')].find(b => /SELECT/.test(b.textContent)).click());
    await p.waitForTimeout(200);
    await p.evaluate(() => { const S = __ts.state(); const gs = S.ents.filter(e => e.owner === __ts.me() && e.type === 'grunt'); let x = 0, y = 0; for (const g of gs) { x += g.x; y += g.y; } const c = __ts.cam(); c.z = 0.8; c.x = x / gs.length; c.y = y / gs.length; __ts.sel([]); });
    await p.waitForTimeout(300);
    const cdp = await p.context().newCDPSession(p);
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const cam0 = await p.evaluate(() => Object.assign({}, __ts.cam()));
    await T('touchStart', 230, 60);
    for (let i = 1; i <= 12; i++) await T('touchMove', 230 + i * 45, 60 + i * 23);
    await p.waitForTimeout(150);
    const btnTxt = await p.evaluate(() => [...document.querySelectorAll('#bot .ob')].map(b => b.textContent).find(t => /SELECT/.test(t)));
    await p.screenshot({ path: 'qa/select-box.png' });
    await T('touchEnd'); await p.waitForTimeout(300);
    const after = await p.evaluate(() => ({ sel: __ts.state() && document.querySelector('#sel').textContent.slice(0, 60), cam: Object.assign({}, __ts.cam()) }));
    console.log('select toggle', btnTxt, 'selection after drag:', after.sel, 'camera moved:', Math.round(Math.hypot(after.cam.x - cam0.x, after.cam.y - cam0.y)));
    // toggle off -> one finger pans again
    await p.evaluate(() => [...document.querySelectorAll('#bot .ob')].find(b => /SELECT/.test(b.textContent)).click());
    await T('touchStart', 400, 200); for (let i = 1; i <= 6; i++) await T('touchMove', 400 - i * 20, 200); await T('touchEnd'); await p.waitForTimeout(200);
    const cam2 = await p.evaluate(() => Object.assign({}, __ts.cam()));
    console.log('pan after SELECT off moved camera by', Math.round(Math.hypot(cam2.x - after.cam.x, cam2.y - after.cam.y)));
    // menu with SAVE & EXIT, then save to slot 1, then load screen
    await p.evaluate(() => document.getElementById('menuB').click()); await p.waitForTimeout(250);
    await p.screenshot({ path: 'qa/menu-save.png' });
    await p.evaluate(() => document.getElementById('mSave').click()); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector('[data-save="0"]').click()); await p.waitForTimeout(300);
    const tick0 = await p.evaluate(() => JSON.parse(localStorage.getItem('ts_save_0')).tick);
    await p.evaluate(() => document.getElementById('loadGo').click()); await p.waitForTimeout(300);
    await p.screenshot({ path: 'qa/load.png' });
    await p.evaluate(() => document.querySelector('[data-load="0"]').click()); await p.waitForTimeout(600);
    const loaded = await p.evaluate(() => ({ tick: __ts.state().tick, grunts: __ts.state().ents.filter(e => e.type === 'grunt').length, explored: (() => { const F = __ts.fog(); let n = 0; for (let i = 0; i < F.N; i++) n += F.explored[i]; return n; })() }));
    console.log('save tick', tick0, 'loaded', JSON.stringify(loaded));
  }
  if (which === 'all' || which === 'help') {
    for (const [w, h, ins, name] of [[393, 852, '59,0,34,0', 'howto-portrait'], [852, 393, '0,59,21,59', 'howto-landscape']]) {
      const p = await phone(w, h, ins);
      await p.screenshot({ path: 'qa/title-' + name.split('-')[1] + '.png' });
      await p.evaluate(() => document.querySelector('[data-go=sHelp]').click()); await p.waitForTimeout(300);
      const info = await p.evaluate(() => { const s = document.getElementById('sHelp'); return { scrollH: s.scrollHeight, clientH: s.clientHeight, cats: document.querySelectorAll('.hcat').length, rows: document.querySelectorAll('.hrow').length }; });
      console.log(name, JSON.stringify(info));
      await p.screenshot({ path: 'qa/' + name + '.png' });
      await p.evaluate(() => { const s = document.getElementById('sHelp'); s.scrollTop = s.scrollHeight; }); await p.waitForTimeout(150);
      await p.screenshot({ path: 'qa/' + name + '-end.png' });
    }
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage(); p.on('pageerror', e => errs.push('desk ' + e.message));
    await p.goto(U); await p.waitForTimeout(300); await p.click('[data-go=sHelp]'); await p.waitForTimeout(300); await p.screenshot({ path: 'qa/howto-laptop.png' });
  }
  console.log('errors', JSON.stringify(errs));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });

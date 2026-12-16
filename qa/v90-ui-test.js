'use strict';
/* v9.0 (FRI-139) UI: phone portrait first, then phone landscape, iPad and laptop.
   Camera zoom fits the whole map, zoom buttons, keys, wheel, arrows; minimap jump / hold-to-send / right-click
   orders; box select grabs aircraft; compact SELECT sheet; SELF-DESTRUCT last and bottom-right; Settings from
   home and the pause menu; "?" opens Controls; Armory unequip persists; the code row fits with a 16px input.
   Set SHOTS=<dir> to save screenshots. */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const PORT = 8141, ROOT = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let srv = null;
const fail = m => { console.error('FAIL:', m); try { srv && srv.kill(); } catch (e) {} process.exit(1); };
const ok = (c, m) => { if (!c) fail(m); };

const views = [
  { name: 'iphone15-portrait', w: 393, h: 852, ins: '59,0,34,0', touch: true, mobile: true },
  { name: 'iphone15-landscape', w: 852, h: 393, ins: '0,59,21,59', touch: true, mobile: true },
  { name: 'ipad-1180', w: 1180, h: 820, ins: '24,0,20,0', touch: true, mobile: false },
  { name: 'mac-1440', w: 1440, h: 900, ins: '0,0,0,0', touch: false, mobile: false }
];

// synthetic pointer gestures (pointerType touch or mouse) on an element
async function gesture(p, sel, pts, opt) {
  await p.evaluate(({ sel, pts, opt }) => {
    const el = document.querySelector(sel);
    const base = { bubbles: true, cancelable: true, pointerId: opt.id || 7, pointerType: opt.type, isPrimary: true, button: opt.button || 0, buttons: 1, ctrlKey: !!opt.ctrl };
    const fire = (t, x, y) => el.dispatchEvent(new PointerEvent(t, Object.assign({}, base, { clientX: x, clientY: y })));
    fire('pointerdown', pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) fire('pointermove', pts[i][0], pts[i][1]);
    if (!opt.hold) fire('pointerup', pts[pts.length - 1][0], pts[pts.length - 1][1]);
  }, { sel, pts, opt });
}
const up = (p, sel, x, y, opt) => p.evaluate(({ sel, x, y, opt }) => document.querySelector(sel).dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: opt.id || 7, pointerType: opt.type, button: opt.button || 0, clientX: x, clientY: y })), { sel, x, y, opt });

(async () => {
  srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT: String(PORT), QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await sleep(600);
  const b = await chromium.launch();
  for (const v of views) {
    const errs = [];
    const ptype = v.touch ? 'touch' : 'mouse';
    const ctx = await b.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 1, hasTouch: v.touch, isMobile: v.mobile });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const url = 'http://127.0.0.1:' + PORT + '/index.html?v=90&insets=' + v.ins;
    await p.goto(url);
    await p.evaluate(() => { try { localStorage.clear(); localStorage.setItem('ts_hints_v64', '99'); } catch (e) {} });
    await p.reload(); await p.waitForTimeout(400);
    const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'v90-' + v.name + '-' + n + '.png') }); };

    // ---- home: SETTINGS, no standalone Controls button, Controls list for this device
    const home = await p.evaluate(() => ({
      setGo: !!document.querySelector('#sMain #setGo'),
      ctlBtn: [...document.querySelectorAll('#sMain button')].some(b => /^\s*controls\s*$/i.test(b.textContent))
    }));
    ok(home.setGo && !home.ctlBtn, v.name + ': home has SETTINGS and no standalone Controls button');
    await p.click('#setGo'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.querySelector('.scr.show').id === 'sSettings'), v.name + ': SETTINGS opens from home');
    await p.click('#sSettings [data-st=controls]'); await p.waitForTimeout(150);
    const ctl = await p.evaluate(() => document.getElementById('ctlList').innerText);
    if (v.touch) ok(/pinch/i.test(ctl) && /hold/i.test(ctl), v.name + ': touch controls list shows pinch and hold');
    else ok(/wheel/i.test(ctl) && /arrow/i.test(ctl) && /right-click/i.test(ctl) && !/\bWASD\b/.test(ctl), v.name + ': laptop controls list shows wheel, arrows, right-click');
    await shot('controls');
    await p.click('#setBack'); await p.waitForTimeout(150);
    ok(await p.evaluate(() => document.querySelector('.scr.show').id === 'sMain'), v.name + ': BACK returns home');

    // ---- Armory: unequip persists; code row fits with a 16px input
    await p.evaluate(() => { Cosmetics.reset(); document.querySelector('[data-go="sArmory"]').click(); });
    await p.waitForTimeout(200);
    const sku = await p.evaluate(() => { const pk = Cosmetics.packs().find(x => x.slot === 'paint'); return pk.id; });
    await p.evaluate(s => document.querySelector('#armList [data-sku="' + s + '"]').click(), sku); await p.waitForTimeout(250);
    ok(await p.evaluate(() => !document.getElementById('armCheck').hidden), v.name + ': unowned item opens checkout');
    await p.click('#armCodeToggle'); await p.waitForTimeout(450);
    const code = await p.evaluate(() => {
      const row = document.getElementById('armCodeRow'), inp = document.getElementById('armCode'), ap = document.getElementById('armApply');
      const r = row.getBoundingClientRect(), ri = inp.getBoundingClientRect(), ra = ap.getBoundingClientRect();
      return { fs: parseFloat(getComputedStyle(inp).fontSize), l: r.left, r: r.right, t: r.top, b: r.bottom, iw: ri.width, ih: ri.height, ar: ra.right, ab: ra.bottom, vw: innerWidth, vh: innerHeight, hidden: row.hidden };
    });
    ok(!code.hidden && code.fs >= 16, v.name + ': code input font >= 16px (got ' + code.fs + ')');
    ok(code.l >= 0 && code.r <= code.vw + 1 && code.ar <= code.vw + 1 && code.b <= code.vh + 1 && code.t >= 0, v.name + ': code row fully on screen ' + JSON.stringify(code));
    ok(code.iw >= 120 && code.ih >= 40, v.name + ': code input is a usable size');
    await shot('armory-code');
    if (v.touch) { // keyboard open: the visible height shrinks; the row must still be reachable
      await p.setViewportSize({ width: v.w, height: Math.round(v.h * (v.w < v.h ? 0.56 : 0.5)) });
      await p.evaluate(() => document.getElementById('armCode').blur());
      await p.focus('#armCode'); await p.waitForTimeout(600);
      const kb = await p.evaluate(() => { const r = document.getElementById('armCodeRow').getBoundingClientRect(); return { t: r.top, b: r.bottom, vh: innerHeight }; });
      ok(kb.t >= 0 && kb.b <= kb.vh + 1, v.name + ': code row visible with the keyboard open ' + JSON.stringify(kb));
      await shot('armory-code-keyboard');
      await p.setViewportSize({ width: v.w, height: v.h }); await p.waitForTimeout(200);
    }
    await p.click('#armBackItem'); await p.waitForTimeout(150);
    await p.evaluate(() => Cosmetics.grantAll());
    await p.evaluate(() => document.querySelector('[data-go="sArmory"]') && 0);
    await p.evaluate(s => { document.getElementById('armBack').click(); document.querySelector('[data-go="sArmory"]').click(); document.querySelector('#armList [data-sku="' + s + '"]').click(); }, sku);
    await p.waitForTimeout(200);
    const eq1 = await p.evaluate(s => ({ look: Cosmetics.look().paint, lab: document.querySelector('#armList [data-sku="' + s + '"]').innerText }), sku);
    ok(eq1.look && /UNEQUIP/.test(eq1.lab), v.name + ': owned item equips and shows UNEQUIP');
    await p.reload(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !!Cosmetics.look().paint), v.name + ': equip persists across reload');
    await p.evaluate(s => { document.querySelector('[data-go="sArmory"]').click(); document.querySelector('#armList [data-sku="' + s + '"]').click(); }, sku);
    await p.waitForTimeout(150);
    const un = await p.evaluate(s => ({ look: Cosmetics.look().paint, toast: document.getElementById('toast').textContent, lab: document.querySelector('#armList [data-sku="' + s + '"]').innerText }), sku);
    ok(un.look === '' && /Unequipped/.test(un.toast) && /EQUIP/.test(un.lab) && !/UNEQUIP/.test(un.lab), v.name + ': UNEQUIP clears the slot with a toast ' + JSON.stringify(un));
    await p.reload(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => Cosmetics.look().paint === ''), v.name + ': unequip persists across reload');
    await p.evaluate(() => Cosmetics.reset());

    // ---- game
    await p.evaluate(() => __ts.solo({ n: 2 })); await p.waitForTimeout(1300);
    await p.evaluate(() => { const S = __ts.state(), me = __ts.me(); const c = S.ents.find(e => e.owner === me && e.type === 'commander');
      const types = ['grunt', 'bulwark', 'lancer', 'hawk', 'thunder', 'flak', 'mason'];
      for (let i = 0; i < 28; i++) Sim.addEnt(S, me, types[i % types.length], c.x + 140 + (i % 7) * 30, c.y + 90 + Math.floor(i / 7) * 30);
      __ts.sel([]); });
    await p.waitForTimeout(300);

    // camera: zoom-out fits the whole map; overview button; zoom in/out buttons
    const fit = await p.evaluate(() => { const S = __ts.state(), pl = __ts.play(), z = __ts.zMin(); return { okW: S.W * z <= pl.w + 1, okH: S.H * z <= pl.h + 1, z }; });
    ok(fit.okW && fit.okH, v.name + ': minimum zoom shows the entire map');
    await p.click('#zoomCtl [data-z=fit]'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => Math.abs(__ts.cam().z - __ts.zMin()) < 0.02), v.name + ': fit button zooms to the whole map');
    await shot('overview');
    const z0 = await p.evaluate(() => __ts.cam().z);
    await p.click('#zoomCtl [data-z=in]'); await p.waitForTimeout(500);
    const z1 = await p.evaluate(() => __ts.cam().z);
    ok(z1 > z0 * 1.1, v.name + ': + button zooms in');
    await p.click('#zoomCtl [data-z=out]'); await p.waitForTimeout(500);
    ok(await p.evaluate(z => __ts.cam().z < z, z1), v.name + ': − button zooms out');
    if (v.name === 'iphone15-portrait') {
      const mr = await p.evaluate(() => { const r = document.getElementById('mini').getBoundingClientRect(); return { w: r.width, r: r.right, t: r.top, vw: innerWidth }; });
      ok(mr.w > 60 && mr.w <= 130 && mr.r >= mr.vw - 20, v.name + ': compact corner minimap ' + JSON.stringify(mr));
      await p.click('#zoomCtl [data-z=mini]'); await p.waitForTimeout(150);
      ok(await p.evaluate(() => getComputedStyle(document.getElementById('mini')).display === 'none' || document.getElementById('mini').getBoundingClientRect().width < 2), v.name + ': minimap toggles off');
      await p.click('#zoomCtl [data-z=mini]'); await p.waitForTimeout(150);
      ok(await p.evaluate(() => document.getElementById('mini').getBoundingClientRect().width > 60), v.name + ': minimap toggles back on');
    }
    if (!v.touch) {
      await p.evaluate(() => { const c = __ts.cam(); c.z = 0.8; __ts.clampCam(); });
      const pl = await p.evaluate(() => __ts.play());
      await p.mouse.move(pl.cx, pl.cy);
      await p.mouse.wheel(0, 300); await p.waitForTimeout(250);
      ok(await p.evaluate(() => __ts.cam().z < 0.79), v.name + ': mouse wheel zooms out');
      await p.mouse.wheel(0, -300); await p.waitForTimeout(250);
      const zk = await p.evaluate(() => __ts.cam().z);
      await p.keyboard.press('Equal'); await p.waitForTimeout(450);
      ok(await p.evaluate(z => __ts.cam().z > z * 1.05, zk), v.name + ': + key zooms in');
      await p.keyboard.press('Minus'); await p.waitForTimeout(450);
      const cx0 = await p.evaluate(() => { const c = __ts.cam(); c.z = 0.9; c.x = __ts.state().W / 2; c.y = __ts.state().H / 2; __ts.clampCam(); return c.x; });
      await p.keyboard.down('ArrowRight'); await p.waitForTimeout(350); await p.keyboard.up('ArrowRight');
      ok(await p.evaluate(x => __ts.cam().x > x + 40, cx0), v.name + ': arrow keys pan');
      const cw = await p.evaluate(() => [__ts.cam().x, __ts.cam().y]);
      await p.keyboard.down('w'); await p.waitForTimeout(300); await p.keyboard.up('w');
      await p.keyboard.down('d'); await p.waitForTimeout(300); await p.keyboard.up('d');
      ok(await p.evaluate(c => Math.abs(__ts.cam().x - c[0]) < 2 && Math.abs(__ts.cam().y - c[1]) < 2, cw), v.name + ': WASD does not pan');
      // no edge scrolling by default
      await p.mouse.move(v.w - 2, v.h / 2); await p.waitForTimeout(400);
      ok(await p.evaluate(c => Math.abs(__ts.cam().x - c[0]) < 2, cw), v.name + ': no edge scrolling by default');
    }

    // box select grabs aircraft (combat units only; builders left out)
    await p.evaluate(() => { const S = __ts.state(), me = __ts.me(); const us = S.ents.filter(e => e.owner === me && e.kind === 'unit' && e.type !== 'commander');
      const c = __ts.cam(); c.x = us.reduce((s, e) => s + e.x, 0) / us.length; c.y = us.reduce((s, e) => s + e.y, 0) / us.length; c.z = Math.max(__ts.zMin(), Math.min(0.9, (__ts.play().w - 40) / 320)); __ts.clampCam(); });
    await p.waitForTimeout(300);
    const boxPts = await p.evaluate(() => { const S = __ts.state(), me = __ts.me(), c = __ts.cam(), pl = __ts.play();
      const us = S.ents.filter(e => e.owner === me && e.kind === 'unit' && e.type !== 'commander');
      const sx = x => pl.cx + (x - c.x) * c.z, sy = y => pl.cy + (y - c.y) * c.z;
      const xs = us.map(e => sx(e.x)), ys = us.map(e => sy(e.y));
      return [Math.max(pl.l + 2, Math.min(...xs) - 18), Math.max(pl.t + 2, Math.min(...ys) - 18), Math.min(pl.r - 2, Math.max(...xs) + 18), Math.min(pl.b - 2, Math.max(...ys) + 18)]; });
    if (v.touch) {
      await p.evaluate(() => __ts.toggleSelPick()); await p.waitForTimeout(150);
      await p.click('#selPick [data-a=selbox]'); await p.waitForTimeout(150);
      await p.evaluate(() => __ts.selPickOn() && __ts.closeSelPick());
    }
    const [x0, y0, x1, y1] = boxPts;
    await gesture(p, '#c', [[x0, y0], [x0 + 20, y0 + 20], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1]], { type: ptype });
    await p.waitForTimeout(200);
    const bs = await p.evaluate(() => { const S = __ts.state(); const types = __ts.selected().map(id => S.byId.get(id).type); return { n: types.length, air: types.filter(t => t === 'hawk' || t === 'thunder').length, mason: types.filter(t => t === 'mason').length, cmd: types.filter(t => t === 'commander').length }; });
    ok(bs.air >= 6 && bs.mason === 0 && bs.cmd === 0 && bs.n >= 18, v.name + ': box select grabs aircraft and combat units, not builders ' + JSON.stringify(bs));
    await shot('boxsel');
    if (v.touch) await p.evaluate(() => { __ts.toggleSelPick(); document.querySelector('#selPick [data-a=selbox]').click(); __ts.closeSelPick(); });

    // aircraft obey a minimap order (mouse: right-click; touch: press and hold)
    const mr = await p.evaluate(() => { const r = document.getElementById('mini').getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; });
    const before = await p.evaluate(() => { const S = __ts.state(); const h = __ts.selected().map(id => S.byId.get(id)).find(e => e.type === 'hawk'); return { id: h.id, x: h.x, y: h.y }; });
    const tx = mr.l + mr.w * 0.5, ty = mr.t + mr.h * 0.5;
    const tw = await p.evaluate(() => ({ x: __ts.state().W / 2, y: __ts.state().H / 2 }));
    if (v.touch) { await gesture(p, '#mini', [[tx, ty]], { type: 'touch', hold: true }); await p.waitForTimeout(500); await up(p, '#mini', tx, ty, { type: 'touch' }); }
    else await gesture(p, '#mini', [[tx, ty]], { type: 'mouse', button: 2 });
    await p.waitForTimeout(1500);
    const after = await p.evaluate(id => { const h = __ts.state().byId.get(id); return { x: h.x, y: h.y }; }, before.id);
    const d0 = Math.hypot(before.x - tw.x, before.y - tw.y), d1 = Math.hypot(after.x - tw.x, after.y - tw.y);
    ok(d1 < d0 - 40, v.name + ': fighter flies toward a minimap order (' + Math.round(d0) + ' -> ' + Math.round(d1) + ')');
    ok(await p.evaluate(() => /Sending/.test(document.getElementById('toast').textContent)), v.name + ': minimap order confirms with a toast');
    // minimap tap / left-click jumps the camera and does not order
    const camBefore = await p.evaluate(() => { const c = __ts.cam(); c.z = Math.max(__ts.zMin() * 2, 0.5); __ts.clampCam(); return { x: c.x, y: c.y }; });
    const jx = mr.l + mr.w * 0.85, jy = mr.t + mr.h * 0.85;
    await gesture(p, '#mini', [[jx, jy]], { type: ptype });
    await p.waitForTimeout(300);
    const camAfter = await p.evaluate(() => ({ x: __ts.cam().x, y: __ts.cam().y }));
    ok(Math.hypot(camAfter.x - camBefore.x, camAfter.y - camBefore.y) > 100, v.name + ': minimap tap/click jumps the camera');

    // SELECT sheet: chips with counts, no duplicates, >= 44px, at most 2 rows, tap outside closes
    await p.evaluate(() => __ts.sel([])); await p.waitForTimeout(100);
    await p.evaluate(() => __ts.toggleSelPick()); await p.waitForTimeout(250);
    const sp = await p.evaluate(() => {
      const el = document.getElementById('selPick');
      const chips = [...el.querySelectorAll('.sp-cats .chip')].filter(c => !c.classList.contains('spx'));
      const labs = chips.map(c => c.childNodes[0].textContent.trim());
      const all = [...el.querySelectorAll('.chip')];
      const r = el.getBoundingClientRect();
      return { labs, rows: new Set(all.map(c => Math.round(c.getBoundingClientRect().top))).size, minH: Math.min(...all.map(c => c.getBoundingClientRect().height)), h: r.height, vh: innerHeight,
        counts: chips.filter(c => c.dataset.a !== 'selbox').every(c => /\d/.test((c.querySelector('b') || {}).textContent || '')) };
    });
    ok(new Set(sp.labs).size === sp.labs.length, v.name + ': SELECT chips have no duplicates ' + sp.labs);
    ok(sp.rows <= 2 && sp.counts && sp.labs.includes('Army') && sp.labs.includes('Air') && sp.labs.some(l => /Box/.test(l)), v.name + ': SELECT sheet is 1-2 rows of counted chips ' + JSON.stringify(sp));
    ok(!sp.labs.includes('Commanders'), v.name + ': Commanders chip hidden with one commander');
    ok(sp.minH >= 44, v.name + ': SELECT chips are >= 44px tall (got ' + sp.minH + ')');
    ok(sp.h <= Math.max(130, sp.vh * 0.3), v.name + ': SELECT sheet is compact (' + Math.round(sp.h) + 'px)');
    await shot('selpick');
    const pl2 = await p.evaluate(() => __ts.play());
    await gesture(p, '#c', [[pl2.l + 30, pl2.t + 40]], { type: ptype });
    await p.waitForTimeout(150);
    ok(await p.evaluate(() => !__ts.selPickOn()), v.name + ': tapping outside closes the SELECT sheet');

    // SELF-DESTRUCT: last button, bottom-right, gap from CLEAR
    for (const who of ['units', 'cmdr']) {
      await p.evaluate(w => { const S = __ts.state(), me = __ts.me(); __ts.sel(S.ents.filter(e => e.owner === me && (w === 'cmdr' ? e.type === 'commander' : e.type === 'bulwark')).map(e => e.id)); }, who);
      await p.waitForTimeout(350);
      const sd = await p.evaluate(() => {
        const bot = document.getElementById('bot'); const bs = [...bot.querySelectorAll('button')].filter(b => b.offsetParent);
        const sdb = bs.find(b => /SELF/.test(b.innerText)); const clr = bs.find(b => /^\s*\S*\s*CLEAR/.test(b.innerText));
        const r = sdb.getBoundingClientRect(), rb = bot.getBoundingClientRect(), rc = clr.getBoundingClientRect();
        const maxR = Math.max(...bs.map(b => b.getBoundingClientRect().right)), maxB = Math.max(...bs.map(b => b.getBoundingClientRect().bottom));
        return { last: bs[bs.length - 1] === sdb, r: r.right, b: r.bottom, botR: rb.right, botB: rb.bottom, maxR, maxB, gap: r.left - rc.right, sameRow: Math.abs(r.top - rc.top) < 4, vw: innerWidth, inner: rb.right - (parseFloat(getComputedStyle(bot).paddingRight) || 0) };
      });
      ok(sd.last, v.name + '/' + who + ': SELF-DESTRUCT is the last button');
      ok(sd.r >= sd.maxR - 1 && sd.b >= sd.maxB - 1 && sd.r >= sd.inner - 16, v.name + '/' + who + ': SELF-DESTRUCT is bottom-right ' + JSON.stringify(sd));
      ok(!sd.sameRow || sd.gap >= 10, v.name + '/' + who + ': SELF-DESTRUCT has a gap from CLEAR ' + JSON.stringify(sd));
      await shot('sd-' + who);
    }

    // Settings from the pause menu, "?" opens Controls
    await p.click('#menuB'); await p.waitForTimeout(200);
    await p.click('#mSettings'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.querySelector('.scr.show').id === 'sSettings'), v.name + ': SETTINGS opens from the pause menu');
    await p.click('#setBack'); await p.waitForTimeout(150);
    ok(await p.evaluate(() => document.querySelector('.scr.show').id === 'sMenu'), v.name + ': BACK returns to the pause menu');
    await p.evaluate(() => __ts.show(null));
    if (!v.mobile) {
      await p.keyboard.press('Shift+Slash'); await p.waitForTimeout(200);
      ok(await p.evaluate(() => document.querySelector('.scr.show') && document.querySelector('.scr.show').id === 'sSettings' && !document.getElementById('setControls').hidden), v.name + ': ? opens Controls');
      await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      ok(await p.evaluate(() => !document.querySelector('.scr.show')), v.name + ': Esc closes Settings back to the game');
    }
    const bad = errs.filter(e => !/favicon|Failed to load resource/.test(e));
    ok(!bad.length, v.name + ': console errors: ' + bad.join(' | '));
    console.log('ok', v.name);
    await ctx.close();
  }
  await b.close(); srv.kill();
  console.log('v9.0 UI tests passed');
})().catch(e => fail(e && e.stack || e));

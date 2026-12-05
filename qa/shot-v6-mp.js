const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const U = 'http://127.0.0.1:8094/index.html?v=6';
(async () => {
  const b = await chromium.launch(); const errs = [];
  const mk = async (name, w, h) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ' ' + e.message)); await p.goto(U + '&insets=59,0,34,0'); await p.waitForTimeout(300); await p.evaluate(n => { document.querySelector('[data-go=sMp]').click(); document.getElementById('mpName').value = n; }, name); return p; };
  const host = await mk('Ryan', 393, 852), guest = await mk('Dad', 393, 852);
  await host.evaluate(() => document.getElementById('mpCreate').click()); await host.waitForTimeout(600);
  const code = await host.evaluate(() => document.getElementById('lbCode').textContent);
  await guest.evaluate(c => { document.getElementById('mpCode').value = c; document.getElementById('mpJoin').click(); }, code); await guest.waitForTimeout(600);
  await host.evaluate(() => { const b = [...document.querySelectorAll('[data-slot]')][0]; b.click(); }); await host.waitForTimeout(300);
  await host.evaluate(() => document.getElementById('lbStart').click()); await host.waitForTimeout(6000);
  await host.evaluate(() => document.getElementById('menuB').click()); await host.waitForTimeout(200);
  await host.evaluate(() => document.getElementById('mSave').click()); await host.waitForTimeout(1200);
  const hs = await host.evaluate(() => ({ screen: [...document.querySelectorAll('.scr.show')].map(s => s.id), info: document.getElementById('lbInfo').textContent, start: document.getElementById('lbStart').textContent, saved: !!localStorage.getItem('ts_mpsave') }));
  const gs = await guest.evaluate(() => ({ screen: [...document.querySelectorAll('.scr.show')].map(s => s.id) }));
  console.log('after save host', JSON.stringify(hs), 'guest', JSON.stringify(gs));
  await host.screenshot({ path: 'qa/mp-resume-lobby.png' });
  // guest leaves; host resumes after giving the seat back? guest rejoins by code
  await guest.evaluate(() => document.getElementById('lbLeave').click()); await guest.waitForTimeout(400);
  await host.waitForTimeout(300);
  await host.screenshot({ path: 'qa/mp-resume-waiting.png' });
  await guest.evaluate(c => { document.getElementById('mpCode').value = c; document.getElementById('mpJoin').click(); }, code); await guest.waitForTimeout(700);
  await host.evaluate(() => document.getElementById('lbStart').click()); await host.waitForTimeout(2500); console.log('t1', await host.evaluate(() => __ts.state().tick)); await host.waitForTimeout(2000);
  const r = await Promise.all([host, guest].map(p => p.evaluate(() => ({ tick: __ts.state() && __ts.state().tick, me: __ts.me(), color: __ts.state() && __ts.state().players[__ts.me()].colorId }))));
  console.log('resumed', JSON.stringify(r));
  await guest.screenshot({ path: 'qa/mp-resumed.png' });
  // host load screen shows the online save
  await host.evaluate(() => { __ts.net.leave(); __ts.show('sMain'); document.getElementById('loadGo').click(); }); await host.waitForTimeout(300);
  await host.screenshot({ path: 'qa/load-online.png' });
  console.log('errors', JSON.stringify(errs)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });

const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  // Ironworld overview (desktop-ish)
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://127.0.0.1:8094/index.html?v=5');
  await p.waitForTimeout(500);
  await p.click('[data-go=sSolo]');
  await p.waitForTimeout(400);
  const maps = await p.$$eval('.mapc', els => els.map(e => ({ id: e.dataset.m, name: e.querySelector('b')?.textContent })));
  console.log('picker', JSON.stringify(maps));
  await p.click('.mapc[data-m=ironworld]');
  await p.click('#soloGo');
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const c = __ts.cam(); c.z = 0.42; c.x = 1400; c.y = 1400; });
  await p.waitForTimeout(400);
  await p.screenshot({ path: 'qa/metal-map.png' });
  console.log('metal-map.png written');
  // Tutorial overlay in phone landscape
  const ctx2 = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', e => errs.push('land ' + e.message));
  await p2.goto('http://127.0.0.1:8094/index.html?v=5');
  await p2.waitForTimeout(400);
  await p2.tap('#tutGo');
  await p2.waitForTimeout(1400);
  const info = await p2.evaluate(() => {
    const t = document.getElementById('tut');
    const r = t.getBoundingClientRect();
    const top = document.getElementById('top').getBoundingClientRect();
    const bot = document.getElementById('bot').getBoundingClientRect();
    const side = document.getElementById('side').getBoundingClientRect();
    return {
      shown: t.classList.contains('show'),
      title: document.getElementById('tutTitle').textContent,
      tut: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      top: [Math.round(top.left), Math.round(top.top), Math.round(top.width), Math.round(top.height)],
      bot: [Math.round(bot.left), Math.round(bot.top), Math.round(bot.width), Math.round(bot.height)],
      side: [Math.round(side.left), Math.round(side.top), Math.round(side.width), Math.round(side.height)],
      overlapsTop: r.top < top.bottom - 2,
      overlapsBot: r.bottom > bot.top + 2,
      overlapsSide: r.left < side.right - 2
    };
  });
  console.log('tutorial landscape', JSON.stringify(info));
  await p2.screenshot({ path: 'qa/tutorial.png' });
  console.log('tutorial.png written');
  console.log('errors', JSON.stringify(errs));
  if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });

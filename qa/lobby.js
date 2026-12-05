const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const { spawn } = require('child_process'); const WebSocket = require('ws');
const srv = spawn(process.execPath, ['server.js'], { env: Object.assign({}, process.env, { PORT: 8094 }), stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await sleep(700);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8094/'); await p.tap('[data-go=sMp]'); await p.fill('#mpName', 'Ryan'); await p.tap('#mpCreate'); await sleep(800);
  const room = await p.evaluate(() => document.getElementById('lbCode').textContent);
  const others = [];
  for (const n of ['Dad', 'Brother']) { const ws = new WebSocket('ws://127.0.0.1:8094/ws'); await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify({ t: 'hello', room, name: n })); others.push(ws); await sleep(200); }
  others[0].send(JSON.stringify({ t: 'color', color: 'green' }));
  await sleep(300); await p.tap('[data-slot="3"]'); await sleep(200); await p.tap('.mapc[data-m="canyon"]'); await sleep(500);
  await p.screenshot({ path: 'qa/lobby.png' });
  await p.tap('#lbStart'); await sleep(3000);
  await p.screenshot({ path: 'qa/mp-ingame.png' });
  console.log('room', room, 'tick', await p.evaluate(() => __ts.state() && __ts.state().tick), 'me', await p.evaluate(() => __ts.me()), 'errors', JSON.stringify(errs));
  await b.close(); srv.kill(); process.exit(0);
})();

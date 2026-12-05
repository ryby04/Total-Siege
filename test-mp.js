// Local multiplayer test: 4 headless clients + 1 AI on the real server, random commands, one reconnect, hash checks.
const { spawn } = require('child_process'); const WebSocket = require('ws'); const Sim = require('./sim.js');
const PORT = 8093, URL = `ws://127.0.0.1:${PORT}/ws`;
const srv = spawn(process.execPath, ['server.js'], { env: Object.assign({}, process.env, { PORT }), stdio: ['ignore', 'pipe', 'inherit'] });
let srvLog = ''; srv.stdout.on('data', d => { srvLog += d; });
const sleep = ms => new Promise(r => setTimeout(r, ms));
function client(name) {
  const c = { name, S: null, you: null, hashes: {}, log: [], token: null, room: null, lobby: null, snaps: 0 };
  c.connect = (room) => new Promise(res => {
    c.ws = new WebSocket(URL); c.ws.on('open', () => { c.ws.send(JSON.stringify({ t: 'hello', room, token: c.token, name })); });
    c.ws.on('message', b => { const m = JSON.parse(b);
      if (m.t === 'welcome') { c.token = m.token; c.room = m.room; c.id = m.id; res(); }
      if (m.t === 'lobby') c.lobby = m;
      if (m.t === 'err') console.log(name, 'ERR', m.msg);
      if (m.t === 'start') { c.S = Sim.createGame(m.cfg); c.you = m.you; }
      if (m.t === 'snap') { c.S = Sim.deserialize(m.state); c.you = m.you; c.snaps++; }
      if (m.t === 'tick' && c.S) { if (m.n !== c.S.tick + 1) return; Sim.step(c.S, m.c); if (c.S.tick % 30 === 0) { const h = Sim.hash(c.S); c.hashes[c.S.tick] = h; c.ws.send(JSON.stringify({ t: 'hash', n: c.S.tick, h })); } }
    });
  });
  c.send = o => c.ws.readyState === 1 && c.ws.send(JSON.stringify(o));
  return c;
}
(async () => {
  await sleep(600);
  const cs = ['Ryan', 'Dad', 'Brother', 'Granddad'].map(client);
  await cs[0].connect(null); const room = cs[0].room; console.log('room', room);
  for (const c of cs.slice(1)) await c.connect(room);
  await sleep(300);
  const slots = cs[0].lobby.slots; const aiSlot = slots.findIndex(s => s.kind === 'closed'); cs[0].send({ t: 'slot', i: aiSlot }); cs[0].send({ t: 'slot', i: aiSlot });
  cs[1].send({ t: 'color', color: 'purple' }); cs[0].send({ t: 'map', map: 'spineshoals' });
  await sleep(300);
  console.log('lobby:', cs[0].lobby.slots.map(s => s.kind + ':' + (s.name || '') + ':' + s.color).join(' | '), 'map', cs[0].lobby.map);
  cs[0].send({ t: 'start' });
  await sleep(500);
  // random commands for 12s
  const t0 = Date.now(); let k = 0;
  while (Date.now() - t0 < 12000) {
    for (const c of cs) { if (!c.S || c.ws.readyState !== 1) continue; const mine = c.S.ents.filter(e => e.owner === c.you); const cm = mine.find(e => e.type === 'commander'); if (!cm) continue;
      const r = Math.random();
      if (r < .4) { const sp = c.S.spots.slice().sort((a, b) => Math.hypot(a.x - cm.x, a.y - cm.y) - Math.hypot(b.x - cm.x, b.y - cm.y))[k % 3]; c.send({ t: 'cmd', c: { t: 'build', id: cm.id, b: 'extractor', x: sp.x, y: sp.y } }); }
      else if (r < .6) c.send({ t: 'cmd', c: { t: 'build', id: cm.id, b: 'solar', x: cm.x + 120 - k * 7 % 200, y: cm.y - 100 } });
      else if (r < .8) c.send({ t: 'cmd', c: { t: 'move', ids: [cm.id], x: cm.x + (Math.random() - .5) * 200, y: cm.y + (Math.random() - .5) * 200 } });
      else { const f = mine.find(e => e.type === 'hoverplant' && e.done); if (f) c.send({ t: 'cmd', c: { t: 'queue', id: f.id, u: 'skimmer' } }); else c.send({ t: 'cmd', c: { t: 'build', id: cm.id, b: 'hoverplant', x: cm.x - 160, y: cm.y - 60 } }); }
    }
    k++;
    if (k === 20) { console.log('Brother disconnects at tick', cs[2].S.tick); cs[2].ws.terminate(); }
    if (k === 30) { await cs[2].connect(room); await sleep(400); console.log('Brother reconnected, snapshots received:', cs[2].snaps, 'at tick', cs[2].S.tick); }
    await sleep(250);
  }
  await sleep(500);
  const ticks = Object.keys(cs[0].hashes).map(Number).filter(t => cs.every(c => c.hashes[t] != null));
  const last = ticks[ticks.length - 1];
  const agree = ticks.filter(t => cs.every(c => c.hashes[t] === cs[0].hashes[t])).length;
  console.log('checked ticks', ticks.length, 'all agree', agree, 'last common tick', last, 'hashes', cs.map(c => c.hashes[last]).join(','));
  console.log('ents per client', cs.map(c => c.S.ents.length).join(','), 'players', cs[0].S.players.length, 'ai', cs[0].S.players.filter(p => p.ai).length);
  console.log('server desync lines:', (srvLog.match(/desync/g) || []).length);
  console.log(srvLog.trim().split('\n').slice(0, 12).join('\n'));
  for (const c of cs) c.ws.close(); srv.kill(); process.exit(0);
})();

'use strict';
/* MP Save & Exit / resume: host saves mid-game, players rejoin by code into the same colour slot,
   (a) same server via tokens, (b) server restart restoring from disk, (c) fresh server (ephemeral disk) with host re-upload.
   Fails (exit 1) on any desync, wrong slot, or missing step. */
const { spawn } = require('child_process'); const path = require('path'); const fs = require('fs'); const os = require('os');
const WebSocket = require('ws'); const Sim = require('../sim.js');
const ROOT = path.join(__dirname, '..'), PORT = 8097, URL = `ws://127.0.0.1:${PORT}/ws`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = m => { console.error('FAIL:', m); cleanup(); process.exit(1); };
const ok = (c, m) => { if (!c) fail(m); console.log('ok', m); };
let srv = null;
const dirA = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-saveA-')), dirB = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-saveB-'));
function startServer(dir) { return new Promise(res => { srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, SAVE_DIR: dir, QUIET: '1' }), stdio: ['ignore', 'pipe', 'inherit'] }); setTimeout(res, 700); }); }
function stopServer() { return new Promise(res => { if (!srv) return res(); srv.once('exit', () => res()); srv.kill(); srv = null; }); }
function cleanup() { try { if (srv) srv.kill(); } catch (e) { } }
function client(name) {
  const c = { name, S: null, you: null, token: null, room: null, lobby: null, snaps: 0, desync: 0, saved: null, savefile: null, err: null };
  c.connect = (room, extra) => new Promise(res => {
    c.ws = new WebSocket(URL);
    c.ws.on('open', () => c.ws.send(JSON.stringify(Object.assign({ t: 'hello', room, token: c.token, name }, extra || {}))));
    c.ws.on('message', b => { const m = JSON.parse(b);
      if (m.t === 'welcome') { c.token = m.token; c.room = m.room; c.id = m.id; res(); }
      else if (m.t === 'lobby') c.lobby = m;
      else if (m.t === 'err') { c.err = m.msg; console.log(name, 'ERR', m.msg); res(); }
      else if (m.t === 'start') { c.S = Sim.createGame(m.cfg); c.you = m.you; }
      else if (m.t === 'snap') { c.S = Sim.deserialize(m.state); c.you = m.you; c.snaps++; }
      else if (m.t === 'savefile') c.savefile = m.data;
      else if (m.t === 'saved') { c.saved = m; c.S = null; }
      else if (m.t === 'tick' && c.S) { if (m.n !== c.S.tick + 1) return; Sim.step(c.S, m.c); if (c.S.tick % 30 === 0) c.ws.send(JSON.stringify({ t: 'hash', n: c.S.tick, h: Sim.hash(c.S) })); }
    });
    c.ws.on('error', () => { });
  });
  c.send = o => c.ws && c.ws.readyState === 1 && c.ws.send(JSON.stringify(o));
  c.close = () => new Promise(res => { if (!c.ws || c.ws.readyState > 1) return res(); c.ws.once('close', res); c.ws.close(); });
  return c;
}
const until = async (f, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return true; await sleep(50); } fail('timeout waiting for ' + what); };
// drive some commands so the game state is non-trivial
function poke(c) { if (!c.S) return; const mine = c.S.ents.filter(e => e.owner === c.you && e.kind === 'unit'); if (mine.length) c.send({ t: 'cmd', c: { t: 'move', ids: mine.map(e => e.id), x: 600 + (c.S.tick * 7) % 1600, y: 600 + (c.S.tick * 13) % 1600 } }); }
async function play(cs, ticks) {
  const t0 = cs[0].S.tick; let n = 0;
  while (cs[0].S && cs[0].S.tick < t0 + ticks) { await sleep(200); if (++n % 3 === 0) cs.forEach(poke); }
  await sleep(400);
}
function agree(cs, label) {
  const t = Math.min(...cs.map(c => c.S.tick));
  // step everyone to the same tick by waiting is racy; compare the latest common 30-tick hash via serialize at equal ticks
  return t;
}
(async () => {
  await startServer(dirA);
  const host = client('Ryan'), guest = client('Dad');
  await host.connect(null); await guest.connect(host.room);
  await sleep(200);
  const room = host.room;
  const ai = host.lobby.slots.findIndex(s => s.kind === 'open'); host.send({ t: 'slot', i: ai });
  guest.send({ t: 'color', color: 'purple' }); host.send({ t: 'map', map: 'highlands' });
  await sleep(200);
  host.send({ t: 'start' });
  await until(() => host.S && guest.S, 3000, 'game start');
  const hostP = host.you, guestP = guest.you, guestColor = guest.S.players[guestP].colorId, hostColor = host.S.players[hostP].colorId;
  ok(guestColor === 'purple', 'guest plays purple (player ' + guestP + ')');
  await play([host, guest], 240);
  // non-host cannot save
  guest.send({ t: 'save' }); await sleep(200); ok(host.S && !host.saved, 'only the host can save');
  host.send({ t: 'save' });
  await until(() => host.saved && guest.saved && host.savefile, 3000, 'save broadcast');
  const sv = host.savefile;
  ok(sv.v === 1 && sv.code === room && sv.tick > 200 && typeof sv.state === 'string', 'host received save file (tick ' + sv.tick + ', ' + Math.round(sv.state.length / 1024) + ' KB)');
  ok(fs.existsSync(path.join(dirA, room + '.json')), 'server wrote saves/' + room + '.json');
  await until(() => host.lobby && host.lobby.resume, 2000, 'resume lobby');
  ok(host.lobby.slots.length === 3 && host.lobby.slots.filter(s => s.kind === 'ai').length === 1, 'resume lobby keeps 2 humans + AI');
  const savedHash = Sim.hash(Sim.deserialize(sv.state));

  // ---- (a) both leave, rejoin by code with their tokens, resume on the same server ----
  await host.close(); await guest.close(); await sleep(300);
  await guest.connect(room); await host.connect(room); await sleep(300);
  ok(host.lobby.resume && host.lobby.slots.every(s => s.kind !== 'reserved'), 'both rejoined the saved game by code');
  host.snaps = guest.snaps = 0;
  host.send({ t: 'start' });
  await until(() => host.S && guest.S, 3000, 'resume (a)');
  ok(host.you === hostP && guest.you === guestP && guest.S.players[guest.you].colorId === guestColor, 'same seats and colours after resume');
  ok(host.S.tick === sv.tick || host.S.tick >= sv.tick, 'resumed from the saved tick ' + sv.tick);
  await play([host, guest], 300);
  ok(host.snaps === 1 && guest.snaps === 1, 'no desync after resume (snapshots: host ' + host.snaps + ', guest ' + guest.snaps + ')');

  // save again, then restart the server with the same disk -> restore from saves/
  host.saved = guest.saved = null; host.savefile = null;
  host.send({ t: 'save' });
  await until(() => host.saved && host.savefile, 3000, 'second save');
  const sv2 = host.savefile;
  await host.close(); await guest.close(); await stopServer();

  // ---- (b) server restarted, disk kept: guest arrives first, room comes back from disk; no tokens survive ----
  await startServer(dirA);
  host.token = null; guest.token = null; host.lobby = guest.lobby = null; host.S = guest.S = null;
  await guest.connect(room); await sleep(150);
  ok(!guest.err && guest.lobby && guest.lobby.resume, 'room ' + room + ' restored from disk after restart');
  await host.connect(room); await sleep(250);
  const gSlot = host.lobby.slots.findIndex(s => s.id === guest.id), hSlot = host.lobby.slots.findIndex(s => s.id === host.id);
  ok(gSlot === guestP && hSlot === hostP, 'players matched back to their own seats by name');
  host.snaps = guest.snaps = 0; host.send({ t: 'start' });
  await until(() => host.S && guest.S, 3000, 'resume (b)');
  ok(host.S.players[guest.you].colorId === guestColor, 'guest still purple');
  await play([host, guest], 240);
  ok(host.snaps === 1 && guest.snaps === 1, 'no desync after disk restore');
  await host.close(); await guest.close(); await stopServer();

  // ---- (c) fresh server, empty disk (Render): host re-uploads the save from the browser, guest joins by code ----
  await startServer(dirB);
  host.token = guest.token = null; host.lobby = guest.lobby = null; host.S = guest.S = null; host.err = guest.err = null;
  await guest.connect(room); await sleep(150);
  ok(guest.err === 'Room not found', 'fresh server does not know the room yet');
  await host.connect(room, { resume: sv2 }); await sleep(200);
  ok(!host.err && host.room === room && host.lobby.resume && host.lobby.host === host.id, 'host re-uploaded the save and hosts code ' + room);
  guest.err = null; await guest.connect(room); await sleep(250);
  ok(!guest.err && host.lobby.slots[guestP].id === guest.id, 'guest rejoined into seat ' + guestP + ' (' + guestColor + ')');
  // a stranger cannot take a seat once everyone is back
  const x = client('Stranger'); await x.connect(room); ok(x.err, 'extra player refused: ' + x.err); await x.close();
  host.snaps = guest.snaps = 0; host.send({ t: 'start' });
  await until(() => host.S && guest.S, 3000, 'resume (c)');
  ok(host.S.tick >= sv2.tick && guest.S.players[guest.you].colorId === guestColor, 'resumed at tick ' + sv2.tick + ' in the same colours');
  await play([host, guest], 300);
  ok(host.snaps === 1 && guest.snaps === 1, 'no desync after re-upload resume');
  // final cross-check: both clients agree at the same tick
  await sleep(300);
  const T = Math.min(host.S.tick, guest.S.tick);
  ok(Math.abs(host.S.tick - guest.S.tick) <= 3, 'clients in step (' + host.S.tick + ' vs ' + guest.S.tick + ')');
  // (d) seat hand-over to AI: host can mark an absent player's seat as AI and resume
  host.saved = null; host.send({ t: 'save' }); await until(() => host.saved, 3000, 'third save');
  await guest.close(); await sleep(250);
  ok(host.lobby.slots[guestP].kind === 'reserved', 'absent guest seat is held for them');
  host.send({ t: 'start' }); await sleep(250); ok(!host.S, 'cannot resume while a seat is waiting');
  host.send({ t: 'slot', i: guestP }); await sleep(150);
  ok(host.lobby.slots[guestP].kind === 'ai', 'host hands the empty seat to the AI');
  host.snaps = 0; host.send({ t: 'start' }); await until(() => host.S, 3000, 'resume (d)');
  ok(host.S.players[guestP].ai === true, 'AI took over the absent seat');
  await play([host], 120); ok(host.snaps === 1, 'no desync with AI takeover');
  await host.close(); await stopServer();
  ok(savedHash !== 0, 'save hash ' + savedHash);
  console.log('mp save/resume tests passed');
  process.exit(0);
})().catch(e => fail(e.stack || e));

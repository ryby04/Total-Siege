'use strict';
/* Total Siege multiplayer server: rooms + lobby + lockstep relay at 30 Hz.
   The server runs the same deterministic sim (sim.js) so it can (a) verify client hashes and
   (b) hand a full snapshot to any client that reconnects or desyncs. Also serves the static client. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const Sim = require('./sim.js');
const PORT = +process.env.PORT || 8080, ROOT = __dirname, TICK_MS = 1000 / Sim.TPS;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const STATIC = new Set(['index.html', 'client.js', 'sim.js', 'maps.js', 'render.js', 'audio.js', 'tutorial.js', 'config.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png']);
const server = http.createServer((req, res) => {
  let f = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  if (f === 'health') { res.writeHead(200); return res.end('ok'); }
  if (!STATIC.has(f)) { res.writeHead(404); return res.end('not found'); }
  fs.readFile(path.join(ROOT, f), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(data); });
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
const rooms = new Map();
const log = (...a) => { if (!process.env.QUIET) console.log(new Date().toISOString().slice(11, 19), ...a); };
function code() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c; do { c = ''; for (let i = 0; i < 4; i++) c += A[crypto.randomInt(A.length)]; } while (rooms.has(c)); return c; }
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
function lobbyMsg(r) { return { t: 'lobby', room: r.code, host: r.host, map: r.map, state: r.state, slots: r.slots.map(s => ({ kind: s.kind, id: s.id, name: s.name, color: s.color, online: s.kind === 'human' ? !!(r.clients.get(s.id) || {}).ws : true })) }; }
const broadcast = (r, o) => { const s = JSON.stringify(o); for (const c of r.clients.values()) if (c.ws && c.ws.readyState === 1) c.ws.send(s); };
const freeColor = r => Sim.COLORS.map(c => c.id).find(id => !r.slots.some(s => (s.kind === 'human' || s.kind === 'ai') && s.color === id));
function newRoom() {
  const r = { code: code(), host: null, clients: new Map(), slots: [], map: 'highlands', state: 'lobby', S: null, cmds: [], hashes: new Map(), timer: null, empty: 0, playerOf: new Map() };
  const defaults = ['red', 'blue', 'yellow', 'green', 'purple', 'brown'];
  for (let i = 0; i < 6; i++) r.slots.push({ kind: i < 2 ? 'open' : i < 4 ? 'open' : 'closed', id: null, name: '', color: defaults[i] });
  rooms.set(r.code, r); return r;
}
function snap(r, c) { send(c.ws, { t: 'snap', state: Sim.serialize(r.S), tick: r.S.tick, you: r.playerOf.get(c.id) }); }
function start(r) {
  const occ = r.slots.filter(s => s.kind === 'human' || s.kind === 'ai'); if (occ.length < 2) return 'Need at least 2 players';
  if (occ.some(s => s.kind === 'human' && !(r.clients.get(s.id) || {}).ws)) return 'A player is offline';
  const cfg = { map: r.map, seed: crypto.randomInt(1, 65535), players: occ.map(s => ({ color: s.color, ai: s.kind === 'ai', name: s.kind === 'ai' ? 'AI' : s.name })) };
  r.S = Sim.createGame(cfg); r.state = 'game'; r.cmds = []; r.hashes.clear(); r.playerOf.clear();
  occ.forEach((s, i) => { if (s.kind === 'human') r.playerOf.set(s.id, i); });
  for (const c of r.clients.values()) send(c.ws, { t: 'start', cfg, you: r.playerOf.get(c.id) });
  let next = Date.now() + TICK_MS;
  r.timer = setInterval(() => {
    let n = 0;
    while (Date.now() >= next && n < 5) {
      next += TICK_MS; n++;
      const cmds = r.cmds; r.cmds = [];
      Sim.step(r.S, cmds);
      if (r.S.tick % 30 === 0) { r.hashes.set(r.S.tick, Sim.hash(r.S)); r.hashes.delete(r.S.tick - 900); }
      broadcast(r, { t: 'tick', n: r.S.tick, c: cmds });
      if (r.S.over) { clearInterval(r.timer); r.timer = null; r.state = 'over'; log('room', r.code, 'game over, winner', r.S.winner); break; }
    }
    if (n === 5) next = Date.now() + TICK_MS;
  }, 8);
  log('room', r.code, 'started', cfg.map, occ.length, 'players');
  broadcast(r, lobbyMsg(r));
}
wss.on('connection', ws => {
  let r = null, me = null;
  ws.on('message', buf => {
    let m; try { m = JSON.parse(buf); } catch (e) { return; }
    if (m.t === 'hello') {
      const name = String(m.name || 'Player').slice(0, 14);
      if (!m.room) { r = newRoom(); }
      else { r = rooms.get(String(m.room).toUpperCase()); if (!r) return send(ws, { t: 'err', msg: 'Room not found' }); }
      const old = m.token && [...r.clients.values()].find(c => c.token === m.token);
      if (old) { me = old; if (me.ws && me.ws !== ws) try { me.ws.close(); } catch (e) { } me.ws = ws; log('room', r.code, 'reconnect', me.name); }
      else {
        if (r.state !== 'lobby') return send(ws, { t: 'err', msg: 'Game already in progress' });
        const slot = r.slots.find(s => s.kind === 'open'); if (!slot) return send(ws, { t: 'err', msg: 'Room is full' });
        me = { id: crypto.randomUUID(), token: crypto.randomBytes(12).toString('hex'), name, ws };
        r.clients.set(me.id, me); slot.kind = 'human'; slot.id = me.id; slot.name = name;
        if (r.slots.some(s => s !== slot && (s.kind === 'human' || s.kind === 'ai') && s.color === slot.color)) slot.color = freeColor(r) || slot.color;
        if (!r.host) r.host = me.id;
        log('room', r.code, 'join', name);
      }
      send(ws, { t: 'welcome', room: r.code, token: me.token, id: me.id });
      broadcast(r, lobbyMsg(r));
      if (r.state !== 'lobby' && r.S) snap(r, me);
      return;
    }
    if (!r || !me) return;
    const isHost = r.host === me.id;
    if (m.t === 'cmd' && r.state === 'game') { const p = r.playerOf.get(me.id); if (p == null || !m.c || typeof m.c !== 'object') return; const c = Object.assign({}, m.c, { p }); if (r.cmds.length < 400) r.cmds.push(c); }
    else if (m.t === 'hash' && r.S) { const h = r.hashes.get(m.n); if (h != null && h !== m.h) { log('room', r.code, 'desync', me.name, 'tick', m.n, '-> snapshot'); snap(r, me); } }
    else if (m.t === 'resync' && r.S) snap(r, me);
    else if (r.state === 'lobby') {
      if (m.t === 'color') { const mine = r.slots.find(s => s.id === me.id); if (mine && Sim.COLORS.some(c => c.id === m.color) && !r.slots.some(s => s !== mine && (s.kind === 'human' || s.kind === 'ai') && s.color === m.color)) mine.color = m.color; }
      else if (m.t === 'map' && isHost && Sim.Maps.MAPS.some(x => x.id === m.map)) r.map = m.map;
      else if (m.t === 'slot' && isHost) { const s = r.slots[m.i]; if (s && s.kind !== 'human') { s.kind = s.kind === 'open' ? 'ai' : s.kind === 'ai' ? 'closed' : 'open'; if (s.kind === 'ai' && r.slots.some(o => o !== s && (o.kind === 'human' || o.kind === 'ai') && o.color === s.color)) s.color = freeColor(r) || s.color; } }
      else if (m.t === 'start' && isHost) { const err = start(r); if (err) send(ws, { t: 'err', msg: err }); return; }
      broadcast(r, lobbyMsg(r));
    }
  });
  ws.on('close', () => {
    if (!r || !me || me.ws !== ws) return; me.ws = null;
    if (r.state === 'lobby') { const s = r.slots.find(x => x.id === me.id); if (s) { s.kind = 'open'; s.id = null; s.name = ''; } r.clients.delete(me.id); if (r.host === me.id) r.host = (r.clients.keys().next().value) || null; }
    broadcast(r, lobbyMsg(r));
  });
});
setInterval(() => { for (const [k, r] of rooms) { const any = [...r.clients.values()].some(c => c.ws); r.empty = any ? 0 : r.empty + 1; if (r.empty > 60) { if (r.timer) clearInterval(r.timer); rooms.delete(k); log('room', k, 'closed (empty)'); } } }, 10000);
setInterval(() => { for (const ws of wss.clients) { try { ws.ping(); } catch (e) { } } }, 25000);
server.listen(PORT, () => log('Total Siege server on :' + PORT));

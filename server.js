'use strict';
/* Total Siege multiplayer server: rooms + lobby + lockstep relay at 30 Hz.
   The server runs the same deterministic sim (sim.js) so it can (a) verify client hashes and
   (b) hand a full snapshot to any client that reconnects or desyncs. Also serves the static client. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const Sim = require('./sim.js');
const PORT = +process.env.PORT || 8080, ROOT = __dirname, TICK_MS = 1000 / Sim.TPS;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const STATIC = new Set(['index.html', 'client.js', 'sim.js', 'maps.js', 'render.js', 'audio.js', 'tutorial.js', 'fog.js', 'codex.js', 'cosmetics.js', 'config.js', 'privacy.html', 'terms.html', 'support.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png']);
const server = http.createServer((req, res) => {
  let f = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  if (f === 'support') f = 'support.html';
  if (f === 'health') { res.writeHead(200); return res.end('ok'); }
  if (!STATIC.has(f)) { res.writeHead(404); return res.end('not found'); }
  fs.readFile(path.join(ROOT, f), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(data); });
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 * 1024 });
const rooms = new Map();
// Saved multiplayer games: kept in memory (room.resume) and, when the disk is writable, in ./saves/<CODE>.json.
// Render's disk is ephemeral, so the host's browser also keeps a copy and can re-upload it to host the resumed game.
const SAVE_DIR = process.env.SAVE_DIR || path.join(ROOT, 'saves');
const saveFile = c => path.join(SAVE_DIR, String(c).replace(/[^A-Z0-9]/g, '') + '.json');
function writeSave(sv) { try { fs.mkdirSync(SAVE_DIR, { recursive: true }); fs.writeFileSync(saveFile(sv.code), JSON.stringify(sv)); return true; } catch (e) { log('save to disk failed', e.message); return false; } }
function readSave(c) { try { return validSave(JSON.parse(fs.readFileSync(saveFile(c), 'utf8'))); } catch (e) { return null; } }
function validSave(sv) {
  if (!sv || sv.v !== 1 || typeof sv.state !== 'string' || !Array.isArray(sv.slots) || sv.slots.length < 2 || sv.slots.length > 6) return null;
  try { const S = Sim.deserialize(sv.state); if (S.players.length !== sv.slots.length || S.over) return null; } catch (e) { return null; }
  return sv;
}
const log = (...a) => { if (!process.env.QUIET) console.log(new Date().toISOString().slice(11, 19), ...a); };
function code(want) { if (want && /^[A-Z0-9]{4,6}$/.test(want) && !rooms.has(want)) return want; const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c; do { c = ''; for (let i = 0; i < 4; i++) c += A[crypto.randomInt(A.length)]; } while (rooms.has(c)); return c; }
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  const pick = (k) => typeof l[k] === 'string' ? l[k].slice(0, 24) : '';
  return { paint: pick('paint'), skin: pick('skin'), emblem: pick('emblem'), nuke: pick('nuke'), trail: pick('trail'), voice: pick('voice'), theme: pick('theme') };
}
function lobbyMsg(r) { return { t: 'lobby', room: r.code, host: r.host, map: r.map, size: r.size || 'medium', mapTheme: r.mapTheme || '', endMode: r.endMode || 'commander', state: r.state, resume: r.resume ? { tick: r.resume.tick, map: r.resume.map, at: r.resume.at } : null, slots: r.slots.map((s, i) => ({ kind: s.kind, id: s.id, name: s.name, color: s.color, team: s.team || i + 1, diff: s.diff || 'medium', look: s.look || null, wasHuman: !!s.wasHuman, online: s.kind === 'human' ? !!(r.clients.get(s.id) || {}).ws : true })) }; }
const broadcast = (r, o) => { const s = JSON.stringify(o); for (const c of r.clients.values()) if (c.ws && c.ws.readyState === 1) c.ws.send(s); };
const occupied = s => s.kind === 'human' || s.kind === 'ai' || s.kind === 'reserved';
const freeColor = r => Sim.COLORS.map(c => c.id).find(id => !r.slots.some(s => occupied(s) && s.color === id));
function newRoom(want) {
  const r = { code: code(want), resume: null, host: null, clients: new Map(), slots: [], map: 'highlands', size: 'medium', mapTheme: '', endMode: 'commander', state: 'lobby', S: null, cmds: [], hashes: new Map(), timer: null, empty: 0, playerOf: new Map() };
  const defaults = ['red', 'blue', 'yellow', 'green', 'purple', 'brown'];
  for (let i = 0; i < 6; i++) r.slots.push({ kind: i < 2 ? 'open' : i < 4 ? 'open' : 'closed', id: null, name: '', color: defaults[i], team: i + 1 });
  rooms.set(r.code, r); return r;
}
// a room waiting to resume a saved game: one slot per saved player, humans 'reserved' until they rejoin
function resumeRoom(sv, want) {
  const r = rooms.get(sv.code) && rooms.get(sv.code).resume ? rooms.get(sv.code) : newRoom(want || sv.code);
  r.resume = sv; r.map = sv.map; r.state = 'lobby'; r.S = null;
  r.slots = sv.slots.map((s, i) => ({ kind: s.kind === 'ai' ? 'ai' : 'reserved', id: null, name: s.name || '', color: s.color, team: s.team || i + 1, wasHuman: s.kind !== 'ai' }));
  return r;
}
function saveGame(r) {
  if (r.timer) { clearInterval(r.timer); r.timer = null; }
  const players = r.S.players;
  const sv = { v: 1, code: r.code, map: r.map, tick: r.S.tick, at: Date.now(), state: Sim.serialize(r.S), hostName: (r.clients.get(r.host) || {}).name || '',
    slots: r.order.map((s, i) => ({ kind: players[i].ai ? 'ai' : 'human', name: s.name, color: s.color, team: players[i].team || i + 1 })) };
  const disk = writeSave(sv);
  // back to a resume lobby; clients keep their tokens so they slot straight back in
  const ids = r.order.map(s => s.kind === 'human' ? s.id : null);
  r.resume = sv; r.state = 'lobby'; r.S = null; r.cmds = []; r.hashes.clear(); r.playerOf.clear();
  r.slots = sv.slots.map((s, i) => ({ kind: s.kind === 'ai' ? 'ai' : ids[i] && (r.clients.get(ids[i]) || {}).ws ? 'human' : 'reserved', id: ids[i], name: s.name, color: s.color, team: s.team || i + 1, wasHuman: s.kind !== 'ai' }));
  log('room', r.code, 'saved at tick', sv.tick, disk ? '(disk + memory)' : '(memory only)');
  return sv;
}
function runLoop(r) {
  let next = Date.now() + TICK_MS;
  r.timer = setInterval(() => {
    let n = 0;
    const sp = Math.max(1, (r.S && r.S.speed) || 1), ms = TICK_MS / sp, cap = 5 * sp;
    while (Date.now() >= next && n < cap) {
      next += ms; n++;
      const cmds = r.cmds; r.cmds = [];
      Sim.step(r.S, cmds);
      if (r.S.tick % 30 === 0) { r.hashes.set(r.S.tick, Sim.hash(r.S)); r.hashes.delete(r.S.tick - 900); }
      broadcast(r, { t: 'tick', n: r.S.tick, c: cmds });
      if (r.S.over) { clearInterval(r.timer); r.timer = null; r.state = 'over'; log('room', r.code, 'game over, winner', r.S.winner); break; }
    }
    if (n === cap) next = Date.now() + ms;
  }, 8);
}
function resume(r) {
  if (r.slots.some(s => s.kind === 'reserved')) return 'Waiting for players to rejoin (or set their slot to AI)';
  if (r.slots.some(s => s.kind === 'human' && !(r.clients.get(s.id) || {}).ws)) return 'A player is offline';
  const S = Sim.deserialize(r.resume.state);
  r.slots.forEach((s, i) => { S.players[i].ai = s.kind === 'ai'; });
  r.S = S; r.state = 'game'; r.cmds = []; r.hashes.clear(); r.playerOf.clear(); r.order = r.slots.slice();
  r.slots.forEach((s, i) => { if (s.kind === 'human') r.playerOf.set(s.id, i); });
  for (const c of r.clients.values()) snap(r, c);
  r.resume = null; runLoop(r);
  log('room', r.code, 'resumed at tick', S.tick);
  broadcast(r, lobbyMsg(r));
}
function snap(r, c) { send(c.ws, { t: 'snap', state: Sim.serialize(r.S), tick: r.S.tick, you: r.playerOf.get(c.id) }); }
function start(r) {
  const occ = r.slots.filter(s => s.kind === 'human' || s.kind === 'ai'); if (occ.length < 2) return 'Need at least 2 players';
  if (occ.some(s => s.kind === 'human' && !(r.clients.get(s.id) || {}).ws)) return 'A player is offline';
  const cfg = { map: r.map, size: r.size || 'medium', mapTheme: r.mapTheme || '', seed: crypto.randomInt(1, 65535), endMode: r.endMode || 'commander', players: occ.map((s, i) => ({ color: s.color, team: s.team || i + 1, ai: s.kind === 'ai', name: s.kind === 'ai' ? 'AI' : s.name, diff: s.kind === 'ai' ? Sim.normDiff(s.diff) : 'medium', look: s.look || null })) };
  r.S = Sim.createGame(cfg); r.order = occ.slice(); r.resume = null; r.state = 'game'; r.cmds = []; r.hashes.clear(); r.playerOf.clear();
  occ.forEach((s, i) => { if (s.kind === 'human') r.playerOf.set(s.id, i); });
  for (const c of r.clients.values()) send(c.ws, { t: 'start', cfg, you: r.playerOf.get(c.id) });
  runLoop(r);
  log('room', r.code, 'started', cfg.map, cfg.size, occ.length, 'players');
  broadcast(r, lobbyMsg(r));
}
function applyPreset(r, mode) {
  const seats = r.slots.filter(s => s.kind !== 'closed');
  seats.forEach((s, i) => {
    if (mode === '2v2') s.team = (Math.floor(i / 2) % 2) + 1;
    else if (mode === '3v3') s.team = i < 3 ? 1 : 2;
    else s.team = (i % 6) + 1;
  });
}
function rematch(r) {
  if (r.timer) { clearInterval(r.timer); r.timer = null; }
  r.state = 'lobby'; r.S = null; r.cmds = []; r.hashes.clear();
  return start(r);
}
wss.on('connection', ws => {
  let r = null, me = null;
  ws.on('message', buf => {
    let m; try { m = JSON.parse(buf); } catch (e) { return; }
    if (m.t === 'hello') {
      const name = String(m.name || 'Player').slice(0, 14);
      const want = m.room ? String(m.room).toUpperCase() : null;
      if (want) r = rooms.get(want);
      if (!r && want) { const sv = readSave(want); if (sv) { r = resumeRoom(sv); log('room', r.code, 'restored from disk'); } }
      if (!r && m.resume) { const sv = validSave(m.resume); if (!sv) return send(ws, { t: 'err', msg: 'That save file is not valid' }); r = resumeRoom(sv, sv.code); writeSave(Object.assign({}, sv, { code: r.code })); r.resume.code = r.code; log('room', r.code, 'resume uploaded by', name); }
      if (!r && !want) r = newRoom();
      if (!r) return send(ws, { t: 'err', msg: 'Room not found' });
      const old = m.token && [...r.clients.values()].find(c => c.token === m.token);
      if (old) { me = old; if (me.ws && me.ws !== ws) try { me.ws.close(); } catch (e) { } me.ws = ws; log('room', r.code, 'reconnect', me.name); const rs = r.resume && r.slots.find(s => s.id === me.id && s.kind === 'reserved'); if (rs) rs.kind = 'human'; }
      else if (r.resume) {
        // rejoining a saved game: same name gets its old colour slot, otherwise the first free one
        const res = r.slots.filter(s => s.kind === 'reserved');
        const slot = res.find(s => s.name.toLowerCase() === name.toLowerCase() && !s.id) || res.find(s => s.name.toLowerCase() === name.toLowerCase()) || res.find(s => !s.id) || res[0];
        if (!slot) return send(ws, { t: 'err', msg: 'Every seat in this saved game is taken' });
        me = { id: crypto.randomUUID(), token: crypto.randomBytes(12).toString('hex'), name, ws };
        r.clients.set(me.id, me); slot.kind = 'human'; slot.id = me.id;
        log('room', r.code, 'rejoin saved game', name, slot.color);
      }
      else {
        if (r.state !== 'lobby') return send(ws, { t: 'err', msg: 'Game already in progress' });
        const slot = r.slots.find(s => s.kind === 'open'); if (!slot) return send(ws, { t: 'err', msg: 'Room is full' });
        me = { id: crypto.randomUUID(), token: crypto.randomBytes(12).toString('hex'), name, ws };
        r.clients.set(me.id, me); slot.kind = 'human'; slot.id = me.id; slot.name = name;
        if (r.slots.some(s => s !== slot && (s.kind === 'human' || s.kind === 'ai') && s.color === slot.color)) slot.color = freeColor(r) || slot.color;
        if (!r.host) r.host = me.id;
        log('room', r.code, 'join', name);
      }
      // the saved game's host gets host back when they return; otherwise the first player in keeps it
      if (m.resume || !r.host || !r.clients.has(r.host) || (r.resume && r.resume.hostName && r.resume.hostName.toLowerCase() === me.name.toLowerCase())) r.host = me.id;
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
    else if (m.t === 'save' && isHost && r.state === 'game' && r.S) { const sv = saveGame(r); send(ws, { t: 'savefile', data: sv }); broadcast(r, { t: 'saved', room: r.code, by: me.name, tick: sv.tick }); broadcast(r, lobbyMsg(r)); }
    else if (m.t === 'rematch' && isHost && r.state === 'over') { const err = rematch(r); if (err) send(ws, { t: 'err', msg: err }); return; }
    else if (r.state === 'lobby' && r.resume) {
      const mine = r.slots.find(s => s.id === me.id);
      if (m.t === 'color' && mine) { const want = r.slots.find(s => s.kind === 'reserved' && s.color === m.color); if (want) { want.kind = 'human'; want.id = me.id; mine.kind = 'reserved'; mine.id = null; } }
      else if (m.t === 'slot' && isHost) { const s = r.slots[m.i]; if (s && s.wasHuman && s.kind !== 'human') s.kind = s.kind === 'reserved' ? 'ai' : 'reserved'; }
      else if (m.t === 'start' && isHost) { const err = resume(r); if (err) send(ws, { t: 'err', msg: err }); return; }
      broadcast(r, lobbyMsg(r));
    }
    else if (r.state === 'lobby') {
      if (m.t === 'color') { const mine = r.slots.find(s => s.id === me.id); if (mine && Sim.COLORS.some(c => c.id === m.color) && !r.slots.some(s => s !== mine && (s.kind === 'human' || s.kind === 'ai') && s.color === m.color)) mine.color = m.color; }
      else if (m.t === 'map' && isHost && Sim.Maps.MAPS.some(x => x.id === m.map)) r.map = m.map;
      else if (m.t === 'endmode' && isHost && (m.v === 'commander' || m.v === 'anni' || m.v === 'annihilation')) r.endMode = (m.v === 'commander' ? 'commander' : 'anni');
      else if (m.t === 'slot' && isHost) { const s = r.slots[m.i]; if (s && s.kind !== 'human') { s.kind = s.kind === 'open' ? 'ai' : s.kind === 'ai' ? 'closed' : 'open'; if (s.kind === 'ai') { s.diff = s.diff || 'medium'; if (r.slots.some(o => o !== s && (o.kind === 'human' || o.kind === 'ai') && o.color === s.color)) s.color = freeColor(r) || s.color; } } }
      else if (m.t === 'aidiff' && isHost) { const s = r.slots[m.i]; if (s && s.kind === 'ai') { const n = { easy: 'medium', medium: 'hard', hard: 'easy' }; s.diff = n[Sim.normDiff(s.diff)] || 'medium'; } }
      else if (m.t === 'team' && isHost) { const s = r.slots[m.i]; if (s) s.team = Sim.normTeam(m.team, m.i); }
      else if (m.t === 'preset' && isHost && (m.v === 'ffa' || m.v === '2v2' || m.v === '3v3')) applyPreset(r, m.v);
      else if (m.t === 'size' && isHost && (m.v === 'medium' || m.v === 'large' || m.v === 'huge')) r.size = m.v;
      else if (m.t === 'theme' && isHost) { const t = typeof m.v === 'string' ? m.v.slice(0, 24) : ''; r.mapTheme = t; }
      else if (m.t === 'look') { const mine = r.slots.find(s => s.id === me.id); if (mine) { mine.look = cleanLook(m.look); if (isHost && mine.look) r.mapTheme = mine.look.theme || ''; } }
      else if (m.t === 'aicolor' && isHost) { const s = r.slots[m.i]; if (s && s.kind === 'ai' && Sim.COLORS.some(c => c.id === m.color)) { const other = r.slots.find(o => o !== s && (o.kind === 'human' || o.kind === 'ai') && o.color === m.color); if (other) other.color = s.color; s.color = m.color; } }
      else if (m.t === 'start' && isHost) { const err = start(r); if (err) send(ws, { t: 'err', msg: err }); return; }
      broadcast(r, lobbyMsg(r));
    }
  });
  ws.on('close', () => {
    if (!r || !me || me.ws !== ws) return; me.ws = null;
    if (r.state === 'lobby' && r.resume) { const s = r.slots.find(x => x.id === me.id); if (s && s.kind === 'human') s.kind = 'reserved'; }
    else if (r.state === 'lobby') { const s = r.slots.find(x => x.id === me.id); if (s) { s.kind = 'open'; s.id = null; s.name = ''; } r.clients.delete(me.id); if (r.host === me.id) r.host = (r.clients.keys().next().value) || null; }
    broadcast(r, lobbyMsg(r));
  });
});
setInterval(() => { for (const [k, r] of rooms) { const any = [...r.clients.values()].some(c => c.ws); r.empty = any ? 0 : r.empty + 1; if (r.empty > (r.resume ? 2160 : 60)) { if (r.timer) clearInterval(r.timer); rooms.delete(k); log('room', k, 'closed (empty)'); } } }, 10000);
setInterval(() => { for (const ws of wss.clients) { try { ws.ping(); } catch (e) { } } }, 25000);
server.listen(PORT, () => log('Total Siege server on :' + PORT));

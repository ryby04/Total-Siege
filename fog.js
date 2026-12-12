'use strict';
/* Total Siege - line of sight + permanent exploration (black shroud). Pure functions, no DOM.
   vis: currently seen by the local player and teammates (shared sight, radar, and sonar); explored: ever seen (never cleared). */
(function (root) {
  const SimApi = () => (typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.Sim);
  const D = () => SimApi().DEFS;
  function create(S) { const N = S.map.tw * S.map.th; return { N, vis: new Uint8Array(N), radar: new Uint8Array(N), sonar: new Uint8Array(N), explored: new Uint8Array(N) }; }
  const allied = (S, me, o) => o === me || (S.players[me] && S.players[o] && S.players[me].team != null && S.players[me].team === S.players[o].team);
  function update(S, me, F) {
    const m = S.map, tw = m.tw, th = m.th, ts = m.ts, DEF = D();
    const fresh = !F || F.N !== tw * th;
    if (fresh) F = create(S);
    F.vis.fill(0); F.radar.fill(0); F.sonar.fill(0);
    if (fresh) {
      const px = S.players[me] && S.players[me].explored;
      if (px) { const n = Math.min(F.N, px.length); for (let i = 0; i < n; i++) if (px[i]) F.explored[i] = 1; }
    }
    const mark = (arr, x, y, r, v) => { const R = r / ts, cx = x / ts, cy = y / ts; for (let ty = Math.max(0, Math.floor(cy - R)); ty <= Math.min(th - 1, Math.floor(cy + R)); ty++) for (let tx = Math.max(0, Math.floor(cx - R)); tx <= Math.min(tw - 1, Math.floor(cx + R)); tx++) { const dx = tx + .5 - cx, dy = ty + .5 - cy; if (dx * dx + dy * dy <= R * R) arr[ty * tw + tx] = v; } };
    const SIM = SimApi();
    for (const e of S.ents) {
      if (e.dead || e.carried || !allied(S, me, e.owner)) continue;
      const d = DEF[e.type];
      const air = e.cls === 'air' || (d && d.move === 'air');
      const sg = SIM.sightOf ? SIM.sightOf(S, e) : (e.kind === 'building' && !e.done ? 120 : d.sight);
      if (SIM.markSight) SIM.markSight(F.vis, S, e.x, e.y, sg, air);
      else mark(F.vis, e.x, e.y, sg, 1);
      if (d.radar && e.done) mark(F.radar, e.x, e.y, d.radar, 1);
      if (d.sonar && e.done) mark(F.sonar, e.x, e.y, d.sonar, 1);
    }
    for (const e of S.ents) if (!allied(S, me, e.owner) && e.type === 'jammer' && e.done) mark(F.radar, e.x, e.y, DEF.jammer.jam, 0);
    for (let i = 0; i < F.N; i++) if (F.vis[i]) F.explored[i] = 1;
    return F;
  }
  // alpha per tile: 255 unexplored (solid black), 0 once explored (stays fully visible, even out of sight or under radar)
  function alphaAt(F, i) { return (!F.vis[i] && !F.explored[i]) ? 255 : 0; }
  const pack = F => { let s = ''; for (let i = 0; i < F.N; i++) s += F.explored[i] ? '1' : '0'; return s.replace(/(.)\1*/g, r => r.length + r[0] + ','); };
  function unpack(F, str) { if (!str) return; let i = 0; for (const tok of str.split(',')) { if (!tok) continue; const n = parseInt(tok.slice(0, -1), 10), v = tok[tok.length - 1] === '1' ? 1 : 0; for (let k = 0; k < n && i < F.N; k++) F.explored[i++] = v; } }
  const api = { create, update, alphaAt, allied, pack, unpack };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Fog = api;
})(typeof self !== 'undefined' ? self : this);

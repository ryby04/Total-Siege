'use strict';
/* Total Siege client v2: TA-style UI, input, fog of war, solo + online lockstep. */
(() => {
  const $ = id => document.getElementById(id), D = Sim.DEFS, A = Audio2;
  const cv = $('c'), ctx = cv.getContext('2d'), mini = $('mini'), mctx = mini.getContext('2d');
  let S = null, ME = 0, mode = 'solo', pending = [], sel = [], cam = { x: 0, y: 0, z: 1 }, vw = 0, vh = 0, dpr = 1;
  let queuedGhosts = [], qMode = false, place = null, cmdMode = null, panMode = false, box = null, markers = [], lastTap = { t: 0, id: 0 }, paused = false;
  let acc = 0, lastT = 0, sideSig = '', botSig = '', walk = {}, seenB = new Set(), miniBase = null, fogC = null, fogG = null, vis = null, radar = null, sonar = null, fogTick = -99;
  const iconCache = {};
  const icon = (type, team) => iconCache[type + team] || (iconCache[type + team] = Render.icon(type, team));
  function toast(m) { const t = $('toast'); t.textContent = m; t.style.opacity = 1; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.opacity = 0, 1800); }
  const show = id => { document.querySelectorAll('.scr').forEach(s => s.classList.toggle('show', s.id === id)); };
  const sideW = () => $('side').classList.contains('hide') ? 0 : $('side').offsetWidth;
  const topH = () => $('top').offsetHeight;
  const w2s = (x, y) => [(x - cam.x) * cam.z + vw / 2, (y - cam.y) * cam.z + vh / 2];
  const s2w = (x, y) => ({ x: (x - vw / 2) / cam.z + cam.x, y: (y - vh / 2) / cam.z + cam.y });
  function clampCam() { if (!S) return; cam.z = Math.max(0.28, Math.min(2, cam.z)); const sw = (typeof sideW === 'function' ? sideW() : 100), hx = (vw - sw) / 2 / cam.z, hy = vh / 2 / cam.z, ox = sw / 2 / cam.z; const lo = (a, b, v) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)); cam.x = lo(hx - ox - 60, S.W - hx - ox + 60, cam.x); cam.y = lo(hy - 50 / cam.z, S.H - hy + 55 / cam.z, cam.y); }
  const myColor = o => S.players[o].color;
  const spectator = () => !S.players[ME] || !S.players[ME].alive || S.over;

  // ---------- fog of war (client-side; radar shows blips; jammers hide them) ----------
  function computeFog() {
    const m = S.map, tw = m.tw, th = m.th, ts = m.ts, N = tw * th;
    if (!vis || vis.length !== N) { vis = new Uint8Array(N); radar = new Uint8Array(N); sonar = new Uint8Array(N); fogC = document.createElement('canvas'); fogC.width = tw; fogC.height = th; fogG = fogC.getContext('2d'); }
    vis.fill(0); radar.fill(0); sonar.fill(0);
    const mark = (arr, x, y, r, v) => { const R = r / ts, cx = x / ts, cy = y / ts; for (let ty = Math.max(0, Math.floor(cy - R)); ty <= Math.min(th - 1, Math.floor(cy + R)); ty++) for (let tx = Math.max(0, Math.floor(cx - R)); tx <= Math.min(tw - 1, Math.floor(cx + R)); tx++) { const dx = tx + .5 - cx, dy = ty + .5 - cy; if (dx * dx + dy * dy <= R * R) arr[ty * tw + tx] = v; } };
    for (const e of S.ents) { if (e.owner !== ME || e.carried) continue; const d = D[e.type]; const sg = e.kind === 'building' && !e.done ? 120 : d.sight; mark(vis, e.x, e.y, sg, 1); if (d.radar && e.done) mark(radar, e.x, e.y, d.radar, 1); if (d.sonar && e.done) mark(sonar, e.x, e.y, d.sonar, 1); }
    for (const e of S.ents) if (e.owner !== ME && e.type === 'jammer' && e.done) mark(radar, e.x, e.y, D.jammer.jam, 0);
    const img = fogG.createImageData(tw, th);
    for (let i = 0; i < N; i++) img.data[i * 4 + 3] = vis[i] ? 0 : radar[i] ? 70 : 115;
    fogG.putImageData(img, 0, 0);
  }
  function visible(e) {
    if (e.owner === ME || spectator()) return true;
    const i = Sim.tileAt(S, e.x, e.y); if (i < 0) return false;
    if (e.cls === 'sub') return sonar[i] ? true : false;
    if (e.kind === 'building') { if (vis[i]) { seenB.add(e.id); return true; } return seenB.has(e.id); }
    if (vis[i]) return true;
    if (radar[i]) return 'blip';
    return false;
  }
  const visAt = (x, y) => { if (spectator() || !vis) return true; const i = Sim.tileAt(S, x, y); return i >= 0 && vis[i]; };

  // ---------- commands ----------
  const QD_CMDS = { move: 1, attack: 1, build: 1, assist: 1, reclaim: 1, patrol: 1 };
  function send(c) { c.p = ME; if (QD_CMDS[c.t] && (qMode || keys.shift)) c.qd = 1; if (mode === 'net') Net.cmd(c); else pending.push(c); }
  const mine = () => S.ents.filter(e => e.owner === ME && !e.carried);
  const selEnts = () => sel.map(id => S.byId.get(id)).filter(e => e && !e.dead && e.owner === ME);
  function entityAt(w) {
    let best = null, bs = 1e9;
    for (const e of S.ents) { if (e.carried || !visible(e)) continue; const d = Math.hypot(e.x - w.x, e.y - w.y), tol = e.r + (e.kind === 'unit' ? 16 : 2) / cam.z; if (d > tol) continue; const sc = d - (e.kind === 'unit' ? 30 : 0); if (sc < bs) { bs = sc; best = e; } }
    return best;
  }
  function featAt(w, R) { let best = null, bd = R; for (const f of S.feats) { const d = Math.hypot(f.x - w.x, f.y - w.y); if (d < bd && (visAt(f.x, f.y) || f.k !== 'wreck' || !f.t)) { bd = d; best = f; } } return best; }
  function selectIds(ids) { sel = ids; if (ids.length) A.ui('select'); sideSig = ''; botSig = ''; }
  function tap(sx, sy) {
    const w = s2w(sx, sy);
    if (place) { place.x = w.x; place.y = w.y; botSig = ''; if (lastPtr === 'mouse') confirmPlace(); return; }
    if (cmdMode === 'nuke') { const s = selEnts().find(e => e.type === 'nuke' && e.stock >= 1); if (s) { send({ t: 'nuke', id: s.id, x: w.x, y: w.y }); A.alert('launch'); markers.push({ x: w.x, y: w.y, t: S.tick, atk: 1 }); } cmdMode = null; botSig = ''; return; }
    const hit = entityAt(w), units = selEnts().filter(e => e.kind === 'unit');
    if (cmdMode === 'reclaim' || cmdMode === 'patrol') {
      const bs = cmdMode === 'reclaim' ? units.filter(u => D[u.type].W) : units; if (!bs.length) { cmdMode = null; botSig = ''; return; }
      if (cmdMode === 'patrol') { send({ t: 'patrol', ids: bs.map(u => u.id), x: w.x, y: w.y }); toast('Patrolling'); }
      else { const f = featAt(w, 34 / Math.min(1, cam.z)); if (f) send({ t: 'reclaim', ids: bs.map(u => u.id), fid: f.id }); else { send({ t: 'reclaim', ids: bs.map(u => u.id), x: w.x, y: w.y, ar: 220 }); toast('Area reclaim'); } }
      A.ui('ack'); markers.push({ x: w.x, y: w.y, t: S.tick, rc: cmdMode === 'reclaim' ? 1 : 0, r: cmdMode === 'reclaim' ? 220 : 0 }); if (!qMode) cmdMode = null; botSig = ''; return;
    }
    if (hit && hit.owner === ME) {
      if (hit.kind === 'building' && (!hit.done || hit.hp < hit.maxhp || D[hit.type].makes) && units.some(u => D[u.type].W) && !(units.length === 1 && units[0] === hit) && !(lastTap.id === hit.id && performance.now() - lastTap.t < 450)) { lastTap = { t: performance.now(), id: hit.id }; if (hit.done && D[hit.type].makes && hit.hp >= hit.maxhp) toast('Assisting factory · double-tap it to select'); send({ t: 'assist', ids: units.map(u => u.id), target: hit.id }); A.ui('ack'); markers.push({ x: hit.x, y: hit.y, t: S.tick }); return; }
      if (hit.kind === 'unit' && hit.cls !== 'air' && hit.cls !== 'ship' && hit.cls !== 'sub' && units.some(u => D[u.type].carry && !u.cargo) && !units.includes(hit)) { send({ t: 'load', ids: units.filter(u => D[u.type].carry).map(u => u.id), target: hit.id }); A.ui('ack'); return; }
      const now = performance.now();
      if (hit.kind === 'unit' && lastTap.id === hit.id && now - lastTap.t < 380) { const a = s2w(0, 0), b = s2w(vw, vh); selectIds(mine().filter(e => e.type === hit.type && e.x > a.x && e.x < b.x && e.y > a.y && e.y < b.y).map(e => e.id)); }
      else selectIds([hit.id]);
      lastTap = { t: now, id: hit.id }; cmdMode = null; return;
    }
    if (hit && units.length) { send({ t: 'attack', ids: units.map(u => u.id), target: hit.id }); A.ui('ack'); markers.push({ x: hit.x, y: hit.y, t: S.tick, atk: 1 }); return; }
    if (units.length) { const am = cmdMode === 'fight'; send({ t: 'move', ids: units.map(u => u.id), x: w.x, y: w.y, am }); A.ui('ack'); markers.push({ x: w.x, y: w.y, t: S.tick, atk: am }); cmdMode = null; botSig = ''; return; }
    const f = selEnts().find(e => D[e.type].makes); if (f) { send({ t: 'rally', id: f.id, x: w.x, y: w.y }); markers.push({ x: w.x, y: w.y, t: S.tick }); toast('Rally point set'); return; }
    selectIds([]);
  }
  function rightClick(sx, sy) { if (place || cmdMode) { place = null; cmdMode = null; botSig = ''; sideSig = ''; return; } const w = s2w(sx, sy), hit = entityAt(w), units = selEnts().filter(e => e.kind === 'unit'); if (!units.length) return; const wf = !hit && units.some(u => D[u.type].W) ? featAt(w, 26 / Math.min(1, cam.z)) : null; if (wf && wf.k === 'wreck') { send({ t: 'reclaim', ids: units.filter(u => D[u.type].W).map(u => u.id), fid: wf.id }); A.ui('ack'); return; } if (hit && hit.owner !== ME) send({ t: 'attack', ids: units.map(u => u.id), target: hit.id }); else send({ t: 'move', ids: units.map(u => u.id), x: w.x, y: w.y }); A.ui('ack'); markers.push({ x: w.x, y: w.y, t: S.tick }); }
  function boxSelect(b) { const a = s2w(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1)), z = s2w(Math.max(b.x0, b.x1), Math.max(b.y0, b.y1)); const inb = mine().filter(e => e.x > a.x && e.x < z.x && e.y > a.y && e.y < z.y); const us = inb.filter(e => e.kind === 'unit'); selectIds((us.length ? us : inb.slice(0, 1)).map(e => e.id)); }

  // ---------- input ----------
  const ptrs = new Map(); let gest = null, lastPtr = 'touch';
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => { A.init(); if (!S) return; lastPtr = e.pointerType; cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, btn: e.button }); if (e.button === 2) { rightClick(e.clientX, e.clientY); return; } if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; gest = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; box = null; ptrs.forEach(p => p.moved = true); } });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p || !S) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size >= 2 && gest) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; const wp = s2w(gest.mx, gest.my); cam.z *= d / Math.max(10, gest.d); clampCam(); cam.x = wp.x - (mx - vw / 2) / cam.z; cam.y = wp.y - (my - vh / 2) / cam.z; clampCam(); gest = { d, mx, my }; }
    else if (ptrs.size === 1) { if (!p.moved && Math.hypot(p.x - p.sx, p.y - p.sy) > 10) p.moved = true; if (p.moved && p.btn !== 2) { if (panMode || p.btn === 1 || place) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam(); } else box = { x0: p.sx, y0: p.sy, x1: p.x, y1: p.y }; } }
  });
  const up = e => { const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId); if (ptrs.size < 2) gest = null; if (e.type === 'pointerup' && p.btn === 0 && ptrs.size === 0) { if (!p.moved) tap(p.x, p.y); else if (box) boxSelect(box); } if (!ptrs.size) box = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); if (!S) return; const wp = s2w(e.clientX, e.clientY); cam.z *= e.deltaY < 0 ? 1.12 : 1 / 1.12; clampCam(); cam.x = wp.x - (e.clientX - vw / 2) / cam.z; cam.y = wp.y - (e.clientY - vh / 2) / cam.z; clampCam(); }, { passive: false });
  const keys = {}; let groups = {}, lastGrp = { n: -1, t: 0 };
  addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase(); keys[k] = 1; if (e.shiftKey) keys.shift = 1;
    if (!S || document.querySelector('.scr.show')) return;
    if (k === 'escape') { place = null; cmdMode = null; botSig = ''; sideSig = ''; return; }
    if (k.startsWith('arrow')) { e.preventDefault(); return; }
    const num = /^Digit[0-9]$/.test(e.code || '') ? +e.code[5] : /^[0-9]$/.test(e.key) ? +e.key : -1;
    if (num >= 0) {
      if (e.ctrlKey || e.metaKey || e.altKey) { e.preventDefault(); groups[num] = sel.slice(); toast(sel.length ? 'Group ' + num + ' set (' + sel.length + ')' : 'Group ' + num + ' cleared'); return; }
      const g = (groups[num] || []).filter(id => { const x = S.byId.get(id); return x && !x.dead && x.owner === ME; });
      if (g.length) { const now = performance.now(); if (lastGrp.n === num && now - lastGrp.t < 400) { const x = S.byId.get(g[0]); cam.x = x.x; cam.y = x.y; clampCam(); } selectIds(g); lastGrp = { n: num, t: now }; }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const units = selEnts().filter(u => u.kind === 'unit');
    if (k === 's' && units.length) { send({ t: 'stop', ids: units.map(u => u.id) }); A.ui('ack'); toast('Stop'); }
    else if (k === 'a' && units.length) { cmdMode = 'fight'; botSig = ''; toast('Attack-move: click a destination'); }
    else if (k === 'p' && units.length) { cmdMode = 'patrol'; botSig = ''; toast('Patrol: click a destination'); }
    else if (k === 'r' && units.some(u => D[u.type].W)) { cmdMode = 'reclaim'; botSig = ''; toast('Reclaim: click a wreck/tree or an area'); }
    else if (k === 'u' && units.some(u => u.cargo)) send({ t: 'unload', ids: sel });
    else if (k === 'c') { const c = mine().find(x => x.type === 'commander'); if (c) { selectIds([c.id]); cam.x = c.x; cam.y = c.y; clampCam(); } }
  });
  addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; if (!e.shiftKey) delete keys.shift; });
  addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
  // mouse: edge scrolling + build ghost follows the cursor
  let mouse = { x: -1, y: -1, in: false };
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true; if (place && S && e.target === cv && !ptrs.size) { const w = s2w(e.clientX, e.clientY); place.x = w.x; place.y = w.y; } });
  document.addEventListener('mouseleave', () => mouse.in = false);
  let mdown = false; const miniMove = e => { const r = mini.getBoundingClientRect(); cam.x = (e.clientX - r.left) / r.width * S.W; cam.y = (e.clientY - r.top) / r.height * S.H; clampCam(); };
  mini.addEventListener('pointerdown', e => { if (!S) return; mdown = true; mini.setPointerCapture(e.pointerId); miniMove(e); }); mini.addEventListener('pointermove', e => { if (mdown) miniMove(e); }); mini.addEventListener('pointerup', () => mdown = false);

  // ---------- side panel: build menu (TA style) ----------
  function buildOptions() {
    const es = selEnts(); const builder = es.find(e => e.kind === 'unit' && D[e.type].W); const fac = es.find(e => e.kind === 'building' && e.done && D[e.type].makes);
    if (builder) return { kind: 'build', who: builder, list: Sim.BUILDS[D[builder.type].builds] };
    if (fac) return { kind: 'fac', who: fac, list: D[fac.type].makes };
    return null;
  }
  function updateSide() {
    const o = buildOptions(), el = $('build');
    const sig = o ? o.kind + o.who.id + (o.kind === 'fac' ? o.who.queue.join() : '') + (place ? place.type : '') : 'none' + sel.length;
    if (sig !== sideSig) {
      sideSig = sig;
      if (!o) el.innerHTML = `<div style="font-size:11px;opacity:.6;padding:6px;line-height:1.4">Select your Commander or a builder to construct. Select a factory to build units.</div>`;
      else el.innerHTML = o.list.map(t => { const d = D[t]; const q = o.kind === 'fac' ? o.who.queue.filter(x => x === t).length : 0; return `<button class="ic${place && place.type === t ? ' on' : ''}" data-t="${t}"><img src="${icon(t, myColor(ME))}"><span>${d.name}<small>${d.cost[0]}m ${d.cost[1]}e</small></span>${q ? `<b class="q">${q}</b>` : ''}</button>`; }).join('');
    }
    const es = selEnts(); const s = $('sel');
    if (!es.length) s.innerHTML = '<span style="opacity:.5">Nothing selected</span>';
    else { const e = es[0], d = D[e.type]; const same = es.every(x => x.type === e.type); const hp = es.reduce((a, x) => a + x.hp, 0) / es.reduce((a, x) => a + x.maxhp, 0); const k = `${same ? d.name : 'Mixed'}${es.length > 1 ? ' ×' + es.length : ''}|${Math.round(hp * 50)}|${e.stock || 0}`; if (s.dataset.k !== k) { s.dataset.k = k; s.innerHTML = `<b>${same ? d.name : 'Mixed group'}${es.length > 1 ? ' ×' + es.length : ''}</b><br><span style="opacity:.6">${same ? (d.role || (d.kind === 'unit' ? 'Battle commander · builds' : e.done ? 'Structure' : 'Under construction')) : ''}${d.stock ? ' · stock ' + (e.stock || 0) : ''}</span><div class="hp"><i style="width:${hp * 100}%"></i></div>`; } }
  }
  let pressT = null, pressed = null;
  $('build').addEventListener('pointerdown', ev => { const b = ev.target.closest('.ic'); if (!b) return; pressed = b; pressT = setTimeout(() => { const o = buildOptions(); if (o && o.kind === 'fac') { send({ t: 'dequeue', id: o.who.id, u: b.dataset.t }); A.ui('click'); } pressed = null; }, 450); });
  $('build').addEventListener('pointerup', ev => {
    clearTimeout(pressT); const b = ev.target.closest('.ic'); if (!b || b !== pressed) return; pressed = null; A.init();
    const o = buildOptions(); if (!o) return; const t = b.dataset.t; A.ui('click');
    if (o.kind === 'fac') { send({ t: 'queue', id: o.who.id, u: t, n: 1 }); sideSig = ''; return; }
    place = { type: t, x: null, y: null }; const w = s2w(vw / 2 + sideW() / 2, vh * .42); place.x = w.x; place.y = w.y; sideSig = ''; botSig = '';
    if (ev.pointerType === 'mouse') { lastPtr = 'mouse'; toast(D[t].spot === 'metal' ? 'Click a metal deposit' : D[t].spot === 'vent' ? 'Click a geothermal vent' : D[t].water ? 'Click on water to build' : 'Click to place · Shift to queue · right-click cancels'); }
    else toast(D[t].spot === 'metal' ? 'Tap a metal deposit, then Build' : D[t].spot === 'vent' ? 'Tap a geothermal vent, then Build' : D[t].water ? 'Tap water, then Build' : 'Tap where to build, then Build');
  });
  $('build').addEventListener('pointercancel', () => { clearTimeout(pressT); pressed = null; });
  function placeSite() { if (!place || place.x == null) return null; const s = Sim.siteFor(S, place.type, place.x, place.y); if (!s) return null; if (Sim.canPlace(S, place.type, s.x, s.y)) return s; if (D[place.type].spot) return null; const ts = S.map.ts; for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = s.x + dx * ts, y = s.y + dy * ts; if (Sim.canPlace(S, place.type, x, y)) return { x, y }; } return null; }

  function confirmPlace() { const s = placeSite(); const bl = selEnts().find(e => D[e.type].W && Sim.canBuild(e, place.type)); if (!s) { toast(D[place.type].spot ? 'Must be on a ' + (D[place.type].spot === 'metal' ? 'metal deposit' : 'geothermal vent') : "Can't build there"); A.ui('error'); return; } if (!bl) { place = null; return; } send({ t: 'build', id: bl.id, b: place.type, x: s.x, y: s.y }); A.ui('ack'); markers.push({ x: s.x, y: s.y, t: S.tick }); if (qMode || keys.shift) { queuedGhosts.push({ type: place.type, x: s.x, y: s.y, t: S.tick }); toast('Queued · tap next spot'); botSig = ''; } else { place = null; sideSig = ''; } }

  // ---------- bottom orders bar ----------
  function updateBot() {
    const es = selEnts(), units = es.filter(e => e.kind === 'unit');
    const sig = [place ? 'P' : '', cmdMode, qMode, units.length > 0, units.some(u => u.cargo), es.some(e => e.type === 'nuke' && e.stock >= 1), panMode, paused].join();
    if (sig === botSig) return; botSig = sig; let h = '';
    if (place) h = `<button class="ob go" data-a="confirm">✓ BUILD</button><button class="ob red" data-a="cancel">✕ CANCEL</button><span style="align-self:center;font-size:11px;opacity:.7">${D[place.type].name} · drag to pan</span>`;
    else if (cmdMode === 'nuke') h = `<button class="ob red on" data-a="cancel">✕ CANCEL LAUNCH</button><span style="align-self:center;font-size:11px">Tap the target</span>`;
    else {
      if (units.length) h += `<button class="ob" data-a="stop">STOP</button><button class="ob${cmdMode === 'fight' ? ' on' : ''}" data-a="fight">FIGHT</button><button class="ob${cmdMode === 'patrol' ? ' on' : ''}" data-a="patrol">PATROL</button>`;
      if (units.some(u => D[u.type].W)) h += `<button class="ob${cmdMode === 'reclaim' ? ' on' : ''}" data-a="reclaim">RECLAIM</button>`;
      if (units.length) h += `<button class="ob${qMode ? ' on' : ''}" data-a="queue" title="Queue orders (Shift)">${qMode ? '⇢ QUEUE ON' : '⇢ QUEUE'}</button>`;
      if (units.some(u => u.cargo)) h += `<button class="ob" data-a="unload">UNLOAD</button>`;
      if (es.some(e => e.type === 'nuke' && e.stock >= 1)) h += `<button class="ob red" data-a="nuke">☢ LAUNCH</button>`;
      h += `<button class="ob" data-a="cmdr">CMDR</button><button class="ob" data-a="army">ARMY</button><button class="ob${panMode ? ' on' : ''}" data-a="pan">PAN</button><button class="ob" data-a="side">◧</button>`;
      if (mode === 'solo') h += `<button class="ob${paused ? ' on' : ''}" data-a="pause">${paused ? '▶' : '❚❚'}</button>`;
    }
    $('bot').innerHTML = h;
  }
  $('bot').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b || !S) return; const a = b.dataset.a; A.init(); A.ui('click');
    if (a === 'confirm') confirmPlace();
    if (a === 'cancel') { place = null; cmdMode = null; sideSig = ''; }
    if (a === 'stop') send({ t: 'stop', ids: sel });
    if (a === 'fight') cmdMode = cmdMode === 'fight' ? null : 'fight';
    if (a === 'patrol') { cmdMode = cmdMode === 'patrol' ? null : 'patrol'; if (cmdMode) toast('Tap where to patrol'); }
    if (a === 'reclaim') { cmdMode = cmdMode === 'reclaim' ? null : 'reclaim'; if (cmdMode) toast('Tap a wreck or tree · tap ground to reclaim the area'); }
    if (a === 'queue') { qMode = !qMode; toast(qMode ? 'Queue ON: orders line up one after another' : 'Queue off'); }
    if (a === 'unload') send({ t: 'unload', ids: sel });
    if (a === 'nuke') { cmdMode = 'nuke'; toast('Tap the nuke target'); }
    if (a === 'cmdr') { const c = mine().find(e => e.type === 'commander'); if (c) { selectIds([c.id]); cam.x = c.x; cam.y = c.y; clampCam(); } }
    if (a === 'army') { selectIds(mine().filter(e => e.kind === 'unit' && !D[e.type].W && e.type !== 'commander').map(e => e.id)); if (!sel.length) toast('No army yet'); }
    if (a === 'pan') panMode = !panMode;
    if (a === 'side') $('side').classList.toggle('hide');
    if (a === 'pause') paused = !paused;
    botSig = '';
  });

  // ---------- HUD ----------
  let lowT = 0, atkT = 0;
  function updateTop() {
    const pl = S.players[ME]; if (!pl) return;
    $('mv').textContent = Math.floor(pl.m) + '/' + pl.capM; $('ev').textContent = Math.floor(pl.e) + '/' + pl.capE;
    $('mi').textContent = ' +' + pl.im.toFixed(1); $('ms').textContent = ' -' + pl.sm.toFixed(1);
    $('ei').textContent = ' +' + Math.round(pl.ie); $('es').textContent = ' -' + Math.round(pl.se);
    $('mf').style.width = (pl.m / pl.capM * 100) + '%'; $('ef').style.width = (pl.e / pl.capE * 100) + '%';
    if (S.tick - lowT > 300 && pl.alive) { if (pl.e < pl.capE * .04 && pl.se > pl.ie) { A.alert('lowE'); toast('Low energy'); lowT = S.tick; } else if (pl.m < pl.capM * .03 && pl.sm > pl.im) { A.alert('lowM'); toast('Low metal'); lowT = S.tick; } }
  }
  function drawMini() {
    const m = mctx, W = mini.width, H = mini.height, sx = W / S.W, sy = H / S.H;
    if (!miniBase) miniBase = Render.miniBase(S, 200);
    m.drawImage(miniBase, 0, 0, W, H);
    if (fogC) { m.globalAlpha = .9; m.drawImage(fogC, 0, 0, W, H); m.globalAlpha = 1; }
    for (const e of S.ents) { if (e.carried) continue; const v = visible(e); if (!v) continue; m.fillStyle = myColor(e.owner); const z = e.kind === 'building' ? 4 : 2.5; m.fillRect(e.x * sx - z / 2, e.y * sy - z / 2, z, z); if (e.owner === ME && e.lastHit && S.tick - e.lastHit < 20 && S.tick % 10 < 5) { m.strokeStyle = '#f33'; m.strokeRect(e.x * sx - 5, e.y * sy - 5, 10, 10); } }
    const a = s2w(sideW(), topH()), b = s2w(vw, vh); m.strokeStyle = '#fff'; m.lineWidth = 1.2; m.strokeRect(a.x * sx, a.y * sy, (b.x - a.x) * sx, (b.y - a.y) * sy);
  }
  function afterDraw(c, T) {
    for (const mk of markers) { const k = 1 - (S.tick - mk.t) / 25; if (k <= 0) continue; c.strokeStyle = mk.atk ? `rgba(255,90,70,${k})` : `rgba(140,255,170,${k})`; c.lineWidth = 2; c.beginPath(); c.arc(mk.x, mk.y, 8 + (1 - k) * 22, 0, 7); c.stroke(); }
    markers = markers.filter(mk => S.tick - mk.t < 25);
    for (const mk of markers) if (mk.r) { const k = 1 - (S.tick - mk.t) / 25; c.strokeStyle = `rgba(255,190,80,${k * .7})`; c.setLineDash([6, 6]); c.beginPath(); c.arc(mk.x, mk.y, mk.r, 0, 7); c.stroke(); c.setLineDash([]); }
    // order queue preview for the selection (TA shift-queue lines)
    const ss = selEnts(); if (ss.length && ss.length <= 30) {
      c.lineWidth = 1.5 / Math.max(.5, cam.z);
      for (const e of ss) { if (e.kind !== 'unit' || !e.order) continue; const list = [e.order].concat(e.q || []); let px = e.x, py = e.y;
        for (const o of list) { let tx = o.x, ty = o.y; if (o.id) { const t = S.byId.get(o.id); if (!t) continue; tx = t.x; ty = t.y; } if (o.t === 'reclaim' && o.ax != null && !o.fid) { tx = o.ax; ty = o.ay; } if (tx == null) continue;
          c.strokeStyle = o.t === 'amove' || o.t === 'attack' ? 'rgba(255,100,80,.55)' : o.t === 'patrol' ? 'rgba(120,180,255,.6)' : o.t === 'reclaim' ? 'rgba(255,190,80,.6)' : o.t === 'build' || o.t === 'site' ? 'rgba(130,255,160,.55)' : 'rgba(200,230,200,.45)';
          c.beginPath(); c.moveTo(px, py); c.lineTo(tx, ty); c.stroke(); c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(tx, ty, 3.5, 0, 7); c.fill();
          if (o.t === 'site') { c.globalAlpha = .35; Render.blit(c, Render.sprite(o.b, myColor(ME), 'body'), o.x, o.y, 0); c.globalAlpha = 1; }
          if (o.t === 'patrol') { c.beginPath(); c.moveTo(tx, ty); c.lineTo(o.x === o.ax && o.y === o.ay ? o.bx : o.ax, o.x === o.ax && o.y === o.ay ? o.by : o.ay); c.stroke(); }
          px = tx; py = ty; }
      }
    }
    if (place && place.x != null) {
      const s0 = placeSite(), s = s0 || Sim.siteFor(S, place.type, place.x, place.y), ok = !!s0, p = s || place, d = D[place.type], h = d.fp * 20;
      c.globalAlpha = .6; Render.blit(c, Render.sprite(place.type, myColor(ME), 'body'), p.x, p.y, 0); c.globalAlpha = 1;
      c.strokeStyle = ok ? '#7dff9a' : '#ff5a4a'; c.lineWidth = 2; c.strokeRect(p.x - h, p.y - h, h * 2, h * 2); c.fillStyle = ok ? 'rgba(125,255,154,.12)' : 'rgba(255,90,74,.2)'; c.fillRect(p.x - h, p.y - h, h * 2, h * 2);
      if (d.weapons.length) { c.strokeStyle = 'rgba(255,255,255,.25)'; c.setLineDash([6, 6]); c.beginPath(); c.arc(p.x, p.y, d.weapons[0].range, 0, 7); c.stroke(); c.setLineDash([]); }
    }
    for (const e of selEnts()) if (e.kind === 'building' && e.rally) { c.strokeStyle = 'rgba(140,255,170,.4)'; c.setLineDash([4, 6]); c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(e.rally.x, e.rally.y); c.stroke(); c.setLineDash([]); }
    for (const e of selEnts()) if (e.order && (e.order.t === 'move' || e.order.t === 'amove')) { c.strokeStyle = e.order.t === 'amove' ? 'rgba(255,120,90,.35)' : 'rgba(140,255,170,.35)'; c.beginPath(); c.moveTo(e.x, e.y); if (e.path) for (const p of e.path) c.lineTo(p.x, p.y); c.lineTo(e.order.x, e.order.y); c.stroke(); }
    if (box) { c.restore(); c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0); const x = Math.min(box.x0, box.x1), y = Math.min(box.y0, box.y1); c.fillStyle = 'rgba(140,255,170,.12)'; c.strokeStyle = '#8cffaa'; c.lineWidth = 1; c.fillRect(x, y, Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0)); c.strokeRect(x, y, Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0)); }
  }

  // ---------- game lifecycle ----------
  const phoneLand = matchMedia('(orientation: landscape) and (max-height: 500px)');
  function layout() { const c = phoneLand.matches; mini.classList.toggle('corner', c); if (c && mini.parentNode !== document.body) document.body.appendChild(mini); else if (!c && mini.parentNode !== $('side')) $('side').prepend(mini); }
  function resize() { dpr = Math.min(2, devicePixelRatio || 1); vw = innerWidth; vh = innerHeight; cv.width = vw * dpr; cv.height = vh * dpr; sideSig = ''; botSig = ''; layout(); if (S) clampCam(); }
  addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250)); if (window.visualViewport) visualViewport.addEventListener('resize', resize);
  function beginGame(state, me, m) {
    S = state; ME = me; mode = m; groups = {}; pending = []; sel = []; place = null; cmdMode = null; markers = []; walk = {}; seenB = new Set(); miniBase = null; vis = null; sideSig = botSig = ''; paused = false;
    Render.resetFx(); Render.buildTerrain(S);
    const p = S.players[ME]; cam = { x: p.sx, y: p.sy + 40, z: vw < 700 ? 1.0 : 1.1 }; clampCam();
    const c = S.ents.find(e => e.owner === ME && e.type === 'commander'); if (c) sel = [c.id];
    show(null); lastT = performance.now(); acc = 0; overShown = false;
  }
  let overShown = false;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!S) return;
    const dt = Math.min(100, now - lastT); lastT = now;
    const pan = 800 * dt / 1000 / cam.z, E = 6; let ex = 0, ey = 0;
    if (mouse.in && !ptrs.size && document.hasFocus()) { if (mouse.x <= E) ex = -1; else if (mouse.x >= vw - E) ex = 1; if (mouse.y <= E) ey = -1; else if (mouse.y >= vh - E) ey = 1; }
    if (keys.arrowleft) ex = -1; if (keys.arrowright) ex = 1; if (keys.arrowup) ey = -1; if (keys.arrowdown) ey = 1;
    if (ex || ey) { cam.x += ex * pan; cam.y += ey * pan; clampCam(); }
    const stepMs = 1000 / Sim.TPS; let alpha = 0;
    if (mode === 'solo') { if (!paused) acc += dt; let n = 0; while (acc >= stepMs && !S.over && n < 4) { acc -= stepMs; Sim.step(S, pending.splice(0)); n++; } if (n === 4) acc = 0; alpha = Math.min(1, acc / stepMs); }
    else alpha = Net.pump();
    if (S.tick - fogTick >= 5 || S.tick < fogTick) { computeFog(); fogTick = S.tick; }
    Render.processFx(S, ME, visAt, A, cam);
    const tl = s2w(sideW(), topH()), br = s2w(vw, vh); A.setListener((tl.x + br.x) / 2, (tl.y + br.y) / 2, cam.z);
    let hum = 0; for (const e of S.ents) if (e.owner === ME && e.nano && e.x > tl.x && e.x < br.x && e.y > tl.y && e.y < br.y) hum++; A.setHum(hum);
    if (S.tick - atkT > 270) for (const e of S.ents) if (e.owner === ME && e.lastHit && S.tick - e.lastHit < 3 && e.lastFrom !== ME) { A.alert('attack'); atkT = S.tick; break; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#0c0d0a'; ctx.fillRect(0, 0, vw, vh);
    Render.draw(ctx, S, cam, vw, vh, alpha, { me: ME, color: myColor, visible, sel: new Set(sel), walk, fog: spectator() ? null : fogC, after: afterDraw });
    updateTop(); updateSide(); updateBot(); if (S.tick % 3 === 0) drawMini();
    if (S.over && !overShown) { overShown = true; const won = S.winner === ME; $('ovt').textContent = won ? 'VICTORY' : 'DEFEAT'; $('ovs').textContent = won ? 'Every enemy Commander has fallen.' : 'Your Commander has been destroyed.'; show('over'); }
  }
  $('again').addEventListener('click', () => { S = null; if (mode === 'net') Net.leave(); show('sMain'); });

  // ---------- menus ----------
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { A.init(); show(b.dataset.go); }));
  const mapThumbs = {};
  function mapThumb(id) {
    if (mapThumbs[id]) return mapThumbs[id];
    const m = Sim.Maps.genMap(id, 4, 1), c = document.createElement('canvas'); c.width = m.tw; c.height = m.th; const g = c.getContext('2d'), img = g.createImageData(m.tw, m.th);
    const pal = { temperate: [92, 104, 64], tropical: [104, 122, 70], canyon: [160, 108, 70], lava: [160, 138, 102], arctic: [214, 220, 226] }[m.theme];
    for (let i = 0; i < m.tw * m.th; i++) { const t = m.type[i], h = m.height[i]; let c3 = t === 1 ? [30, 70, 90] : t === 2 ? [70, 64, 58] : t === 3 ? [240, 90, 30] : pal.map(v => v * (0.8 + h * .5)); img.data.set([c3[0], c3[1], c3[2], 255], i * 4); }
    g.putImageData(img, 0, 0); g.fillStyle = '#e8d070'; for (const s of m.spots) g.fillRect(s.x / 40 - .5, s.y / 40 - .5, 1.5, 1.5); g.fillStyle = '#fff'; for (const s of m.starts) g.fillRect(s.x / 40 - 1.5, s.y / 40 - 1.5, 3, 3);
    return mapThumbs[id] = c;
  }
  function mapPicker(el, cur, onPick, disabled) {
    el.innerHTML = Sim.Maps.MAPS.map(m => `<button class="mapc${m.id === cur ? ' on' : ''}" data-m="${m.id}" ${disabled ? 'disabled' : ''}><canvas></canvas><b>${m.name}</b><small>${m.desc}</small></button>`).join('');
    el.querySelectorAll('.mapc').forEach(b => { const src = mapThumb(b.dataset.m), c = b.querySelector('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); b.addEventListener('click', () => { if (!disabled) onPick(b.dataset.m); }); });
  }
  let solo = { map: 'highlands', n: 4, color: 'blue' };
  function renderSolo() {
    mapPicker($('soloMaps'), solo.map, m => { solo.map = m; renderSolo(); });
    $('soloN').innerHTML = '<span>Players</span>' + [2, 3, 4, 5, 6].map(n => `<button class="ob${n === solo.n ? ' on' : ''}" style="min-height:40px" data-n="${n}">${n}</button>`).join('');
    $('soloN').querySelectorAll('[data-n]').forEach(b => b.onclick = () => { solo.n = +b.dataset.n; renderSolo(); });
    $('soloCol').innerHTML = '<span>Your color</span>' + Sim.COLORS.map(c => `<button class="sw${c.id === solo.color ? ' on' : ''}" style="background:${c.c}" data-c="${c.id}"></button>`).join('');
    $('soloCol').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { solo.color = b.dataset.c; renderSolo(); });
  }
  $('soloGo').addEventListener('click', () => {
    A.init(); const cols = [solo.color].concat(Sim.COLORS.map(c => c.id).filter(c => c !== solo.color));
    const players = []; for (let i = 0; i < solo.n; i++) players.push({ color: cols[i], ai: i > 0, name: i ? 'AI ' + i : 'You' });
    beginGame(Sim.createGame({ map: solo.map, seed: (Date.now() & 0xffff) || 1, players }), 0, 'solo');
  });
  document.querySelector('[data-go="sSolo"]').addEventListener('click', renderSolo);
  $('menuB').addEventListener('click', () => { A.init(); if (mode === 'solo') paused = true; $('vol').value = A.vol; show('sMenu'); });
  $('mResume').addEventListener('click', () => { paused = false; show(null); });
  $('mQuit').addEventListener('click', () => { S = null; if (mode === 'net') Net.leave(); show('sMain'); });
  $('vol').addEventListener('input', e => A.setVol(+e.target.value));
  $('snd').addEventListener('click', () => { A.init(); A.setMute(!A.muted); $('snd').textContent = A.muted ? '✕' : '♪'; });
  $('snd').textContent = A.muted ? '✕' : '♪';

  // ---------- networking (lockstep: server is the clock; everyone runs sim.step on the same command stream) ----------
  const Net = (() => {
    let ws = null, room = null, token = null, lobby = null, ticks = [], lastTickAt = 0, inGame = false, myId = null, retry = null;
    const url = () => { const q = new URLSearchParams(location.search).get('server'); if (q) return q; if (window.TS_SERVER) return window.TS_SERVER; return location.origin.replace(/^http/, 'ws') + '/ws'; };
    function connect(onOpen) {
      try { ws = new WebSocket(url()); } catch (e) { $('mpStatus').textContent = 'Cannot reach server'; return; }
      ws.onopen = onOpen; ws.onclose = () => { if (inGame || lobby) { $('mpStatus').textContent = 'Reconnecting…'; toast('Connection lost, reconnecting…'); clearTimeout(retry); retry = setTimeout(() => connect(() => send({ t: 'hello', room, token, name: $('mpName').value })), 1500); } };
      ws.onerror = () => { $('mpStatus').textContent = 'Server unreachable (' + url() + ')'; };
      ws.onmessage = ev => onMsg(JSON.parse(ev.data));
    }
    const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
    function onMsg(m) {
      if (m.t === 'welcome') { room = m.room; token = m.token; myId = m.id; localStorage.setItem('ts_tok_' + room, token); history.replaceState(null, '', '?room=' + room); }
      else if (m.t === 'lobby') { lobby = m; if (!inGame) { renderLobby(); show('sLobby'); } }
      else if (m.t === 'err') { $('mpStatus').textContent = m.msg; toast(m.msg); }
      else if (m.t === 'start') { inGame = true; ticks = []; beginGame(Sim.createGame(m.cfg), m.you, 'net'); }
      else if (m.t === 'snap') { inGame = true; ticks = ticks.filter(t => t.n > m.tick); const st = Sim.deserialize(m.state); if (!S || S.map.id !== st.map.id || S.cfg.seed !== st.cfg.seed) beginGame(st, m.you, 'net'); else { S = st; vis = null; } ME = m.you; }
      else if (m.t === 'tick') { ticks.push(m); lastTickAt = performance.now(); }
    }
    function pump() {
      let n = 0;
      while (ticks.length && n < 20) { const t = ticks[0]; if (t.n <= S.tick) { ticks.shift(); continue; } if (t.n !== S.tick + 1) { send({ t: 'resync' }); ticks = []; break; } ticks.shift(); Sim.step(S, t.c); n++; if (S.tick % 30 === 0) send({ t: 'hash', n: S.tick, h: Sim.hash(S) }); }
      return Math.min(1, (performance.now() - lastTickAt) / (1000 / Sim.TPS));
    }
    function renderLobby() {
      const L = lobby, me = L.slots.find(s => s.id === myId), host = L.host === myId;
      $('lbCode').textContent = L.room; $('lbInfo').textContent = `Share code ${L.room} or link ${location.origin + location.pathname}?room=${L.room}. ${host ? 'You are host.' : 'Waiting for host to start.'}`;
      $('lbSlots').innerHTML = L.slots.map((s, i) => { const c = Sim.COLORS.find(k => k.id === s.color); return `<div class="slot"><span class="sw" style="width:26px;height:26px;background:${s.kind === 'closed' ? '#222' : c.c}"></span><span class="nm">${s.kind === 'human' ? (s.name || 'Player') + (s.id === myId ? ' (you)' : '') + (s.online ? '' : ' · offline') : s.kind === 'ai' ? 'AI Commander' : s.kind === 'open' ? 'Open' : 'Closed'}</span><span class="ty">${s.kind === 'human' && L.host === s.id ? 'HOST' : ''}</span>${host && s.kind !== 'human' ? `<button class="ob" style="min-height:36px" data-slot="${i}">${s.kind === 'open' ? '+AI' : s.kind === 'ai' ? 'Close' : 'Open'}</button>` : ''}</div>`; }).join('');
      $('lbSlots').querySelectorAll('[data-slot]').forEach(b => b.onclick = () => send({ t: 'slot', i: +b.dataset.slot }));
      const taken = L.slots.filter(s => s.kind !== 'closed' && s.kind !== 'open' && s !== me).map(s => s.color);
      $('lbCol').innerHTML = '<span>Your color</span>' + Sim.COLORS.map(c => `<button class="sw${me && c.id === me.color ? ' on' : ''}" style="background:${c.c};${taken.includes(c.id) ? 'opacity:.2' : ''}" data-c="${c.id}"></button>`).join('');
      $('lbCol').querySelectorAll('[data-c]').forEach(b => b.onclick = () => send({ t: 'color', color: b.dataset.c }));
      mapPicker($('lbMaps'), L.map, m => send({ t: 'map', map: m }), !host);
      $('lbStart').style.display = host ? '' : 'none';
    }
    $('lbStart').onclick = () => send({ t: 'start' });
    $('lbLeave').onclick = () => { leave(); show('sMp'); };
    function leave() { inGame = false; lobby = null; if (ws) { ws.onclose = null; ws.close(); } ws = null; history.replaceState(null, '', location.pathname); }
    function join(code, create) {
      const name = $('mpName').value.trim() || 'Player'; localStorage.setItem('ts_name', name);
      const tok = code ? localStorage.getItem('ts_tok_' + code.toUpperCase()) : null;
      $('mpStatus').textContent = 'Connecting…';
      connect(() => send({ t: 'hello', room: create ? null : code.toUpperCase(), token: tok, name }));
    }
    $('mpCreate').onclick = () => { A.init(); join(null, true); };
    $('mpJoin').onclick = () => { A.init(); const c = $('mpCode').value.trim(); if (c) join(c, false); };
    $('mpName').value = localStorage.getItem('ts_name') || '';
    return { cmd: c => send({ t: 'cmd', c }), pump, leave, join };
  })();

  resize(); requestAnimationFrame(frame);
  const rq = new URLSearchParams(location.search).get('room');
  if (rq) { show('sMp'); $('mpCode').value = rq; } else show('sMain');
  window.__ts = { state: () => S, cam: () => cam, sel: ids => selectIds(ids), send, solo: (o) => { Object.assign(solo, o || {}); $('soloGo').click(); }, net: Net, show, me: () => ME, place: () => place };
})();

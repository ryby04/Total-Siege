'use strict';
/* Total Siege client: input, fog of war, orders, solo and online lockstep. */
(() => {
  const $ = id => document.getElementById(id), D = Sim.DEFS, A = Audio2;
  const cv = $('c'), ctx = cv.getContext('2d'), mini = $('mini'), mctx = mini.getContext('2d');
  let S = null, ME = 0, mode = 'solo', pending = [], sel = [], cam = { x: 0, y: 0, z: 1 }, vw = 0, vh = 0, dpr = 1;
  let queuedGhosts = [], qMode = false, place = null, cmdMode = null, panMode = false, selMode = false, selPickOn = false, box = null, markers = [], lastTap = { t: 0, id: 0 }, paused = false;
  let acc = 0, lastT = 0, sideSig = '', botSig = '', walk = {}, seenB = new Set(), selSet = new Set(), hiTO = 0, hiCam = { x: 0, y: 0, z: 0 }, hiStill = 0, looseQual = 0, miniBase = null, fogC = null, fogG = null, vis = null, radar = null, sonar = null, fogTick = -99;
  const iconCache = {};
  const icon = (type, team) => iconCache[type + team] || (iconCache[type + team] = Render.icon(type, team));
  function toast(m) { const t = $('toast'); t.textContent = m; t.style.opacity = 1; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.opacity = 0, 1800); }
  const show = id => { document.querySelectorAll('.scr').forEach(s => s.classList.toggle('show', s.id === id)); if (id) { closeSelPick(); closeStance(); } document.body.classList.toggle('in-game', !id && !!S); };
  const sideW = () => $('side').classList.contains('hide') ? 0 : $('side').offsetWidth;
  const topH = () => { const el = $('top'); if (!el) return 44; return Math.max(1, Math.round(el.getBoundingClientRect().bottom)); };
  const botH = () => { const el = $('bot'); if (!el) return 52; return Math.max(1, Math.round(vh - el.getBoundingClientRect().top)); };
  // Visible map viewport: the rectangle between the top bar, side panel and bottom bar (not the whole window).
  function play() {
    const l = sideW(), t = topH(), b = botH();
    return { l, t, r: vw, b: vh - b, w: Math.max(1, vw - l), h: Math.max(1, vh - t - b), cx: (l + vw) / 2, cy: (t + vh - b) / 2 };
  }
  function syncHud() {
    const b = botH(), t = topH();
    if (syncHud.b == null || Math.abs(syncHud.b - b) >= 2) {
      syncHud.b = b;
      document.documentElement.style.setProperty('--hud-bot', b + 'px');
    }
    if (syncHud.t == null || Math.abs(syncHud.t - t) >= 2) {
      syncHud.t = t;
      document.documentElement.style.setProperty('--hud-top', t + 'px');
    }
  }
  const zMax = 2;
  const zMin = () => { if (!S) return 0.28; return Math.min(0.28, play().w / S.W * 0.98); };
  const phoneCam = () => Math.min(vw, vh) < 500 || (matchMedia('(pointer: coarse)').matches && vw < 1000);
  function defaultZoom() {
    const pr = play();
    const zPhone = Math.max(zMin() * 1.05, Math.min(0.7, pr.w / 1200));
    return phoneCam() ? zPhone : 1.1;
  }
  function applySavedCam(c) {
    if (!c) return;
    cam = { x: c.x, y: c.y, z: c.z };
    const defZ = defaultZoom();
    if (cam.z > defZ) cam.z = defZ;
    clampCam();
  }
  const clampZ = () => { cam.z = Math.max(zMin(), Math.min(zMax, cam.z)); };
  const w2s = (x, y) => { const p = play(); return [(x - cam.x) * cam.z + p.cx, (y - cam.y) * cam.z + p.cy]; };
  const s2w = (x, y) => { const p = play(); return { x: (x - p.cx) / cam.z + cam.x, y: (y - p.cy) / cam.z + cam.y }; };
  function clampCam() {
    if (!S) return;
    clampZ();
    const p = play(), hx = p.w / 2 / cam.z, hy = p.h / 2 / cam.z;
    const lo = (a, b, v) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v));
    cam.x = lo(hx - 60, S.W - hx + 60, cam.x);
    cam.y = lo(hy - 50 / cam.z, S.H - hy + 55 / cam.z, cam.y);
  }
  const myColor = o => S.players[o].color;
  const spectator = () => !S.players[ME] || !S.players[ME].alive || S.over;

  // ---------- fog of war: black shroud (never explored); explored terrain stays fully visible; radar blips for unseen units ----------
  let FOG = null, fogImg = null;
  function computeFog() {
    const m = S.map, tw = m.tw, th = m.th, N = tw * th;
    FOG = Fog.update(S, ME, FOG); vis = FOG.vis; radar = FOG.radar; sonar = FOG.sonar;
    if (!fogC || fogC.width !== tw || fogC.height !== th) { fogC = document.createElement('canvas'); fogC.width = tw; fogC.height = th; fogG = fogC.getContext('2d'); fogImg = null; }
    if (!fogImg || fogImg.width !== tw || fogImg.height !== th) fogImg = fogG.createImageData(tw, th);
    const img = fogImg;
    for (let i = 0; i < N; i++) img.data[i * 4 + 3] = Fog.alphaAt(FOG, i);
    fogG.putImageData(img, 0, 0);
  }
  function syncFog() { if (S) { computeFog(); fogTick = S.tick; } }
  function visible(e) {
    if (spectator() || e.owner === ME) return true;
    if (!vis) { computeFog(); fogTick = S.tick; }
    const i = Sim.tileAt(S, e.x, e.y); if (i < 0) return false;
    if (e.cls === 'sub') return sonar[i] ? true : false;
    if (e.kind === 'building') { if (vis[i]) { seenB.add(e.id); return true; } return seenB.has(e.id); }
    if (!vis[i]) return radar[i] ? 'blip' : false;
    if (e.cloak && !Sim.allied(S, ME, e.owner)) return false;
    return true;
  }
  const visAt = (x, y) => { if (spectator() || !vis) return true; const i = Sim.tileAt(S, x, y); return i >= 0 && vis[i]; };

  // ---------- commands ----------
  const QD_CMDS = { move: 1, attack: 1, build: 1, assist: 1, reclaim: 1, patrol: 1, capture: 1, overload: 1 };
  function send(c) { c.p = ME; if (QD_CMDS[c.t] && (qMode || keys.shift)) c.qd = 1; Tut.note(c); if (mode === 'net') Net.cmd(c); else pending.push(c); }
  const mine = () => S.ents.filter(e => e.owner === ME && !e.carried);
  const selEnts = () => sel.map(id => S.byId.get(id)).filter(e => e && !e.dead && e.owner === ME);
  function entityAt(w) {
    let best = null, bs = 1e9;
    const pad = touchUI() ? 36 : 16;
    for (const e of S.ents) { if (e.carried || !visible(e)) continue; const d = Math.hypot(e.x - w.x, e.y - w.y), tol = e.r + (e.kind === 'unit' ? pad : 8) / cam.z; if (d > tol) continue; const sc = d - (e.kind === 'unit' ? 30 : 0); if (sc < bs) { bs = sc; best = e; } }
    return best;
  }
  function featAt(w, R) { let best = null, bd = R; for (const f of S.feats) { const d = Math.hypot(f.x - w.x, f.y - w.y); if (d < bd && (visAt(f.x, f.y) || f.k !== 'wreck' || !f.t)) { bd = d; best = f; } } return best; }
  function selectIds(ids) {
    sel = ids; if (ids.length) A.ui('select');
    if (place && !selEnts().some(e => D[e.type].W && Sim.canBuild(e, place.type))) place = null;
    sideSig = ''; botSig = '';
  }
  function tap(sx, sy) {
    const w = s2w(sx, sy);
    if (place) { place.x = w.x; place.y = w.y; botSig = ''; if (lastPtr === 'mouse') confirmPlace(); return; }
    if (cmdMode === 'nuke') { const s = selEnts().find(e => e.type === 'nuke' && e.stock >= 1); if (s) { send({ t: 'nuke', id: s.id, x: w.x, y: w.y }); A.alert('launch'); markers.push({ x: w.x, y: w.y, t: S.tick, atk: 1 }); } cmdMode = null; botSig = ''; return; }
    if (cmdMode === 'rally') { setRally(w); if (!qMode) cmdMode = null; botSig = ''; return; }
    const hit = entityAt(w), units = selEnts().filter(e => e.kind === 'unit');
    if (cmdMode === 'reclaim' || cmdMode === 'patrol') {
      const bs = cmdMode === 'reclaim' ? units.filter(u => D[u.type].W) : units; if (!bs.length) { cmdMode = null; botSig = ''; return; }
      if (cmdMode === 'patrol') { send({ t: 'patrol', ids: bs.map(u => u.id), x: w.x, y: w.y }); toast('Patrolling'); }
      else if (hit && hit.owner === ME && hit.kind === 'building') { send({ t: 'reclaim', ids: bs.map(u => u.id), target: hit.id }); toast('Deconstructing · metal is refunded'); }
      else { const f = featAt(w, 34 / Math.min(1, cam.z)); if (f) send({ t: 'reclaim', ids: bs.map(u => u.id), fid: f.id }); else { send({ t: 'reclaim', ids: bs.map(u => u.id), x: w.x, y: w.y, ar: 220 }); toast('Area reclaim'); } }
      A.ui('ack'); markers.push({ x: w.x, y: w.y, t: S.tick, rc: cmdMode === 'reclaim' ? 1 : 0, r: cmdMode === 'reclaim' ? 220 : 0 }); if (!qMode) cmdMode = null; botSig = ''; return;
    }
    if (cmdMode === 'assist') {
      const us = selEnts().filter(e => e.kind === 'unit');
      if (hit && hit.owner === ME && !us.includes(hit)) {
        send({ t: 'assist', ids: us.map(u => u.id), target: hit.id });
        toast(D[hit.type] && D[hit.type].W || hit.kind === 'building' ? 'Assisting' : 'Escorting');
        A.ui('ack'); markers.push({ x: hit.x, y: hit.y, t: S.tick });
        if (!qMode) cmdMode = null; botSig = ''; return;
      }
      toast('Tap a friendly unit or building'); botSig = ''; return;
    }
    if (cmdMode === 'capture') {
      const cm = selEnts().filter(e => e.type === 'commander');
      if (hit && hit.owner !== ME && hit.type === 'commander') { toast('Enemy commanders cannot be captured'); botSig = ''; return; }
      if (hit && hit.owner !== ME && cm.length && Sim.canCapture(hit)) {
        send({ t: 'capture', ids: cm.map(u => u.id), target: hit.id });
        toast('Capturing ' + ((D[hit.type] && D[hit.type].name) || hit.type));
        A.ui('ack'); markers.push({ x: hit.x, y: hit.y, t: S.tick });
        if (!qMode) cmdMode = null; botSig = ''; return;
      }
      toast('Tap an enemy unit or building'); botSig = ''; return;
    }
    if (cmdMode === 'overload') {
      const cm = selEnts().filter(e => e.type === 'commander');
      if (!cm.length) { cmdMode = null; botSig = ''; return; }
      if (hit && hit.owner !== ME && !hit.dead && !hit.carried) {
        send({ t: 'overload', ids: cm.map(u => u.id), target: hit.id });
        toast('Overload');
        A.ui('ack'); markers.push({ x: hit.x, y: hit.y, t: S.tick, atk: 1 });
        if (!qMode) cmdMode = null; botSig = ''; return;
      }
      send({ t: 'overload', ids: cm.map(u => u.id), x: w.x, y: w.y });
      toast('Overload');
      A.ui('ack'); markers.push({ x: w.x, y: w.y, t: S.tick, atk: 1 });
      if (!qMode) cmdMode = null; botSig = ''; return;
    }
    if (hit && hit.owner === ME) {
      if (hit.kind === 'building' && (!hit.done || hit.hp < hit.maxhp || D[hit.type].makes) && units.some(u => D[u.type].W) && !(units.length === 1 && units[0] === hit) && !(lastTap.id === hit.id && performance.now() - lastTap.t < 450)) { lastTap = { t: performance.now(), id: hit.id }; if (hit.done && D[hit.type].makes && hit.hp >= hit.maxhp) toast('Assisting factory · double-tap it to select'); send({ t: 'assist', ids: units.map(u => u.id), target: hit.id }); A.ui('ack'); markers.push({ x: hit.x, y: hit.y, t: S.tick }); return; }
      if (hit.kind === 'unit' && hit.cls !== 'air' && hit.cls !== 'ship' && hit.cls !== 'sub' && units.some(u => D[u.type].carry && !u.cargo) && !units.includes(hit)) { send({ t: 'load', ids: units.filter(u => D[u.type].carry).map(u => u.id), target: hit.id }); A.ui('ack'); return; }
      const now = performance.now();
      if (hit.kind === 'unit' && lastTap.id === hit.id && now - lastTap.t < 380) { selectIds(mine().filter(e => e.type === hit.type).map(e => e.id)); toast('All ' + (D[hit.type].name || hit.type)); }
      else selectIds([hit.id]);
      lastTap = { t: now, id: hit.id }; cmdMode = null; return;
    }
    if (hit && units.length) { send({ t: 'attack', ids: units.map(u => u.id), target: hit.id }); A.ui('ack'); markers.push({ x: hit.x, y: hit.y, t: S.tick, atk: 1 }); return; }
    if (units.length) { const am = cmdMode === 'fight'; send({ t: 'move', ids: units.map(u => u.id), x: w.x, y: w.y, am }); A.ui('ack'); markers.push({ x: w.x, y: w.y, t: S.tick, atk: am }); cmdMode = null; botSig = ''; return; }
    if (setRally(w)) return;
    selectIds([]);
  }
  function setRally(w) { const fs = selEnts().filter(e => e.kind === 'building' && D[e.type].makes); if (!fs.length) return false; for (const f of fs) send({ t: 'rally', id: f.id, x: Math.round(w.x), y: Math.round(w.y) }); A.ui('ack'); markers.push({ x: w.x, y: w.y, t: S.tick }); toast('Rally point set'); return true; }
  function rightClick(sx, sy) { if (place || cmdMode) { place = null; cmdMode = null; botSig = ''; sideSig = ''; return; } const w = s2w(sx, sy), hit = entityAt(w), units = selEnts().filter(e => e.kind === 'unit'); if (!units.length) { setRally(w); return; } const wf = !hit && units.some(u => D[u.type].W) ? featAt(w, 26 / Math.min(1, cam.z)) : null; if (wf && wf.k === 'wreck') { send({ t: 'reclaim', ids: units.filter(u => D[u.type].W).map(u => u.id), fid: wf.id }); A.ui('ack'); return; } if (hit && hit.owner !== ME) send({ t: 'attack', ids: units.map(u => u.id), target: hit.id }); else send({ t: 'move', ids: units.map(u => u.id), x: w.x, y: w.y }); A.ui('ack'); markers.push({ x: w.x, y: w.y, t: S.tick }); }
  function boxSelect(b) {
    const a = s2w(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1)), z = s2w(Math.max(b.x0, b.x1), Math.max(b.y0, b.y1));
    const inb = mine().filter(e => e.x > a.x && e.x < z.x && e.y > a.y && e.y < z.y);
    const ground = inb.filter(e => e.kind === 'unit' && Sim.isArmyUnit(e.type));
    const buildings = inb.filter(e => e.kind === 'building');
    const pick = ground.length ? ground : buildings;
    selectIds(pick.map(e => e.id));
  }

  // ---------- input ----------
  const ptrs = new Map(); let gest = null, lastPtr = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
  const DRAG = 7, pe = { passive: false };
  let inertia = { vx: 0, vy: 0 }, panRef = null, miniGoal = null;
  const eat = e => { if (e.cancelable) e.preventDefault(); };
  const wantPan = p => p.kind !== 'mouse' ? (!selMode || !!place) : (panMode || p.btn === 1 || !!place);
  const touchUI = () => lastPtr !== 'mouse' || matchMedia('(pointer: coarse)').matches;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('touchstart', eat, pe);
  cv.addEventListener('touchmove', eat, pe);
  cv.addEventListener('gesturestart', eat, pe);
  cv.addEventListener('gesturechange', eat, pe);
  cv.addEventListener('gestureend', eat, pe);
  cv.addEventListener('pointerdown', e => {
    eat(e); A.init(); if (!S) return; lastPtr = e.pointerType;
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    inertia.vx = inertia.vy = 0;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, btn: e.button, kind: e.pointerType, t: performance.now(), vx: 0, vy: 0 });
    if (e.button === 2) { rightClick(e.clientX, e.clientY); return; }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; gest = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; box = null; panRef = null; ptrs.forEach(p => p.moved = true); }
  }, pe);
  cv.addEventListener('pointermove', e => {
    eat(e);
    const p = ptrs.get(e.pointerId); if (!p || !S) return;
    const now = performance.now(), dtm = Math.max(1, now - p.t);
    p.vx = (e.clientX - p.x) / dtm; p.vy = (e.clientY - p.y) / dtm; p.t = now;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size >= 2 && gest) { box = null; panRef = null; return; }
    if (ptrs.size === 1 && p.btn !== 2) {
      if (!p.moved && Math.hypot(p.x - p.sx, p.y - p.sy) > DRAG) {
        p.moved = true;
        if (wantPan(p)) panRef = { cx: cam.x, cy: cam.y, sx: p.sx, sy: p.sy };
      }
      if (p.moved && wantPan(p) && !panRef) panRef = { cx: cam.x, cy: cam.y, sx: p.sx, sy: p.sy };
      if (p.moved && !wantPan(p)) box = { x0: p.sx, y0: p.sy, x1: p.x, y1: p.y };
    }
  }, pe);
  const up = e => {
    eat(e);
    const p = ptrs.get(e.pointerId); if (!p) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size === 1) {
      gest = null;
      const r = [...ptrs.values()][0];
      panRef = { cx: cam.x, cy: cam.y, sx: r.x, sy: r.y };
      r.moved = true;
    } else if (ptrs.size < 2) gest = null;
    if (e.type === 'pointerup' && p.btn === 0 && ptrs.size === 0) {
      if (!p.moved) tap(p.x, p.y);
      else if (box) boxSelect(box);
      else if (panRef && Math.hypot(p.vx, p.vy) > 0.12) { inertia.vx = -p.vx / cam.z; inertia.vy = -p.vy / cam.z; }
    }
    if (!ptrs.size) { box = null; panRef = null; }
  };
  cv.addEventListener('pointerup', up, pe);
  cv.addEventListener('pointercancel', up, pe);
  cv.addEventListener('wheel', e => {
    e.preventDefault(); if (!S) return;
    const wp = s2w(e.clientX, e.clientY);
    cam.z *= e.deltaY < 0 ? 1.12 : 1 / 1.12;
    clampZ();
    const o = play();
    cam.x = wp.x - (e.clientX - o.cx) / cam.z;
    cam.y = wp.y - (e.clientY - o.cy) / cam.z;
    clampCam();
  }, pe);
  const keys = {}; let groups = {}, lastGrp = { n: -1, t: 0 };
  addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase(); keys[k] = 1; if (e.shiftKey) keys.shift = 1;
    if (!S || document.querySelector('.scr.show')) return;
    if (k === 'escape') { if ($('sGuide').classList.contains('show')) { closeGuide(); return; } place = null; cmdMode = null; botSig = ''; sideSig = ''; hideSdAsk(); return; }
    if (k.startsWith('arrow')) { e.preventDefault(); return; }
    const num = /^Digit[0-9]$/.test(e.code || '') ? +e.code[5] : /^[0-9]$/.test(e.key) ? +e.key : -1;
    if (num >= 0) {
      if (e.ctrlKey || e.metaKey || e.altKey) { e.preventDefault(); groups[num] = sel.slice(); toast(sel.length ? 'Group ' + num + ' set (' + sel.length + ')' : 'Group ' + num + ' cleared'); return; }
      const g = (groups[num] || []).filter(id => { const x = S.byId.get(id); return x && !x.dead && x.owner === ME; });
      if (g.length) { const now = performance.now(); if (lastGrp.n === num && now - lastGrp.t < 400) { const x = S.byId.get(g[0]); cam.x = x.x; cam.y = x.y; clampCam(); } selectIds(g); lastGrp = { n: num, t: now }; }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); requestSd(); return; }
    if (k === ' ' || e.code === 'Space') { e.preventDefault(); jumpAttack(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const units = selEnts().filter(u => u.kind === 'unit');
    if (k === 's' && units.length) { send({ t: 'stop', ids: units.map(u => u.id) }); A.ui('ack'); toast('Stop'); }
    else if (k === 'a' && units.length) { cmdMode = 'fight'; botSig = ''; toast('Attack-move: click a destination'); }
    else if (k === 'p' && units.length) { cmdMode = 'patrol'; botSig = ''; toast('Patrol: click a destination'); }
    else if (k === 'r' && units.some(u => D[u.type].W)) { cmdMode = 'reclaim'; botSig = ''; toast('Reclaim: wreck, tree, or your own building'); }
    else if (k === 'u' && units.some(u => u.cargo)) send({ t: 'unload', ids: sel });
    else if (k === 'c') { const c = mine().find(x => x.type === 'commander'); if (c) { selectIds([c.id]); cam.x = c.x; cam.y = c.y; clampCam(); } }
    else if (k === 'f') selectFighters();
    else if (k === 'b') selectBuilders();
    else if (k === 'g') selectAirGroup();
  });
  addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; if (!e.shiftKey) delete keys.shift; });
  addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
  // mouse: edge scrolling + build ghost follows the cursor
  let mouse = { x: -1, y: -1, in: false };
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true; if (place && S && e.target === cv && !ptrs.size) { const w = s2w(e.clientX, e.clientY); place.x = w.x; place.y = w.y; } });
  document.addEventListener('mouseleave', () => mouse.in = false);
  let mdown = false;
  const miniMove = e => {
    eat(e); if (!S) return;
    const r = mini.getBoundingClientRect();
    miniGoal = { x: (e.clientX - r.left) / r.width * S.W, y: (e.clientY - r.top) / r.height * S.H };
  };
  mini.addEventListener('pointerdown', e => { if (!S) return; eat(e); mdown = true; inertia.vx = inertia.vy = 0; try { mini.setPointerCapture(e.pointerId); } catch (err) {} miniMove(e); }, pe);
  mini.addEventListener('pointermove', e => { if (mdown) miniMove(e); }, pe);
  mini.addEventListener('pointerup', e => { if (mdown) miniMove(e); mdown = false; }, pe);
  mini.addEventListener('pointercancel', () => { mdown = false; miniGoal = null; }, pe);
  mini.addEventListener('touchstart', eat, pe);
  mini.addEventListener('touchmove', eat, pe);

  // ---------- side panel: build menu ----------
  function selectedFacts() { return selEnts().filter(e => e.kind === 'building' && e.done && D[e.type].makes); }
  function buildOptions() {
    const es = selEnts(); const builder = es.find(e => e.kind === 'unit' && D[e.type].W);
    if (builder) return { kind: 'build', who: builder, list: Sim.BUILDS[D[builder.type].builds] };
    const facts = selectedFacts();
    if (facts.length) {
      const list = [];
      for (const f of facts) for (const typ of D[f.type].makes) if (!list.includes(typ)) list.push(typ);
      return { kind: 'fac', who: facts[0], facts, list };
    }
    return null;
  }
  function updateSide() {
    const o = buildOptions(), el = $('build');
    const facSig = o && o.kind === 'fac' ? (o.facts || [o.who]).map(f => f.id + ':' + (f.queue || []).join()).join('|') : '';
    const sig = o ? o.kind + o.who.id + facSig + (place ? place.type : '') : 'none' + sel.length;
    if (sig !== sideSig) {
      sideSig = sig;
      if (!o) el.innerHTML = `<div style="font-size:11px;opacity:.6;padding:6px;line-height:1.4">Select your Commander or a builder to construct. Select a factory to build units.</div>`;
      else el.innerHTML = o.list.map(t => { const d = D[t]; const facts = o.kind === 'fac' ? (o.facts || [o.who]).filter(f => D[f.type].makes.includes(t)) : []; const q = facts.reduce((s, f) => s + (f.queue ? f.queue.filter(x => x === t).length : 0), 0); return `<button class="ic${place && place.type === t ? ' on' : ''}" data-t="${t}"><img src="${icon(t, myColor(ME))}"><span>${d.name}<small>${d.cost[0]}m ${d.cost[1]}e</small></span>${q ? `<span class="qctl" title="Tap the unit to add one more · tap − to remove one · hold to clear this type"><b class="q">${q}</b><b class="qminus" data-deq="${t}" aria-label="Remove one">−</b></span>` : ''}</button>`; }).join('');
    }
    const es = selEnts(); const s = $('sel');
    if (!es.length) { s.innerHTML = '<span style="opacity:.5">Nothing selected</span>'; s.dataset.k = ''; closeStance(); }
    else { const e = es[0], d = D[e.type]; const same = es.every(x => x.type === e.type); const hp = es.reduce((a, x) => a + x.hp, 0) / es.reduce((a, x) => a + x.maxhp, 0); const tgt = same && e.order && (e.order.t === 'assist' || e.order.t === 'capture') ? S.byId.get(e.order.id) : null; const escortLab = (e.cloak ? ' · cloaked' : '') + (tgt && !tgt.dead ? (e.order.t === 'capture' ? ' · capturing ' : e.order.t === 'overload' ? ' · overload ' : ' · escorting ') + (D[tgt.type].name || tgt.type) : ''); const fireN = ['Hold Fire', 'Return', 'At Will'], moveN = ['Hold', 'Maneuver', 'Roam'], formN = ['Box', 'Line', 'Wedge', 'Column']; const fire = e.fire == null ? 2 : e.fire, stance = e.stance == null ? 1 : e.stance, form = (S.players[ME] && S.players[ME].form) || 0; const mixedF = es.some(x => (x.fire == null ? 2 : x.fire) !== fire), mixedS = es.some(x => (x.stance == null ? 1 : x.stance) !== stance); const armed = es.some(x => D[x.type].weapons.length || D[x.type].kamikaze), mobile = es.some(x => x.kind === 'unit'), facts = es.filter(x => x.kind === 'building' && x.done && D[x.type].makes); const facForm = facts.length ? (facts[0].form == null ? form : facts[0].form) : form; const rankLab = (same && e.rank > 0) ? ' · Veteran ' + ['I', 'II', 'III'][e.rank - 1] : ''; const k = `${same ? d.name : 'Mixed'}${es.length > 1 ? ' ×' + es.length : ''}|${Math.round(hp * 50)}|${e.stock || 0}|${tgt ? tgt.id : 0}|${e.cloak ? 1 : 0}|${fire}|${stance}|${form}|${e.rank || 0}|${e.rep || 0}|i`; if (s.dataset.k !== k) { s.dataset.k = k; const info = same ? `<button class="ob ginfo" data-a="guide" title="Open Field Guide" aria-label="Field Guide">i</button>` : ''; const pic = same ? `<img class="selico" alt="" src="${icon(e.type, myColor(e.owner))}">` : ''; const role = same ? (d.role || (d.kind === 'unit' ? 'Battle unit' : e.done ? 'Structure' : 'Under construction')) : ''; let st = ''; if (armed || mobile || facts.length) { const bits = []; if (armed) bits.push(mixedF ? 'Mixed' : fireN[fire]); if (mobile) bits.push(mixedS ? 'Mixed' : moveN[stance]); if (mobile || facts.length) bits.push(formN[facts.length && !mobile ? facForm : form] || 'Box'); st = `<button class="ob st-open" data-a="stancepop" aria-label="Stance">STANCE<small>${bits.join(' · ')}</small></button>`; } s.innerHTML = `<div class="selhd">${pic}<div><b>${same ? d.name : 'Mixed group'}${es.length > 1 ? ' ×' + es.length : ''}</b><br><span style="opacity:.6">${role}${rankLab}${escortLab}${d.stock ? ' · stock ' + (e.stock || 0) : ''}</span></div>${info}</div><div class="hp"><i style="width:${hp * 100}%"></i></div>${st ? `<div class="stance">${st}</div>` : ''}`; if (!$('stancePop') || !$('stancePop').classList.contains('show')) closeStance(); else renderStancePop(); } }
  }
  let pressT = null, pressed = null;
  $('build').addEventListener('pointerdown', ev => { const b = ev.target.closest('.ic'); if (!b) return; pressed = b; pressT = setTimeout(() => { const o = buildOptions(); if (o && o.kind === 'fac' && b.dataset.t) { const typ = b.dataset.t; for (const f of (o.facts || [o.who]).filter(f => D[f.type].makes.includes(typ))) send({ t: 'dequeue', id: f.id, u: typ, all: 1 }); A.ui('click'); toast('Cleared ' + ((D[typ] || {}).name || typ) + ' from the queue'); } pressed = null; }, 450); });
  $('build').addEventListener('pointerup', ev => {
    clearTimeout(pressT); const b = ev.target.closest('.ic'); if (!b || b !== pressed) return; pressed = null; A.init();
    const o = buildOptions(); if (!o) return; const t = b.dataset.t; A.ui('click');
    if (o.kind === 'fac') {
      const facts = (o.facts || [o.who]).filter(f => D[f.type].makes.includes(t));
      if (ev.target.closest('.qminus')) { for (const f of facts) send({ t: 'dequeue', id: f.id, u: t }); }
      else { for (const f of facts) send({ t: 'queue', id: f.id, u: t, n: 1 }); }
      sideSig = ''; return;
    }
    if (place && place.type === t) { place = null; sideSig = ''; botSig = ''; toast('Placement cancelled'); return; }
    place = { type: t, x: null, y: null }; const pr = play(); const w = s2w(pr.cx, pr.cy); place.x = w.x; place.y = w.y; sideSig = ''; botSig = '';
    if (ev.pointerType === 'mouse') { lastPtr = 'mouse'; toast(S && S.map.metalGround && D[t].spot === 'metal' ? 'Click to place · Cancel, the same item, or right-click to back out' : D[t].spot === 'metal' ? 'Click a metal deposit · Cancel or the same item to back out' : D[t].spot === 'vent' ? 'Click a geothermal vent · Cancel or the same item to back out' : D[t].water ? 'Click on water to build · Cancel or the same item to back out' : 'Click to place · Cancel, the same item, or right-click to back out'); }
    else toast(S && S.map.metalGround && D[t].spot === 'metal' ? 'Tap a spot, then Build · CANCEL or the same item to back out' : D[t].spot === 'metal' ? 'Tap a metal deposit, then Build · CANCEL or the same item to back out' : D[t].spot === 'vent' ? 'Tap a geothermal vent, then Build · CANCEL or the same item to back out' : D[t].water ? 'Tap water, then Build · CANCEL or the same item to back out' : 'Tap where to build, then Build · CANCEL or the same item to back out');
  });
  $('build').addEventListener('pointercancel', () => { clearTimeout(pressT); pressed = null; });
  function placeSite() {
    if (!place || place.x == null) return null;
    const s = Sim.siteFor(S, place.type, place.x, place.y);
    if (s && Sim.canPlace(S, place.type, s.x, s.y)) return s;
    const metalAny = D[place.type].spot === 'metal' && S.map.metalGround;
    if (D[place.type].spot && !metalAny) return null;
    const ts = S.map.ts, fp = D[place.type].fp;
    const origin = metalAny ? { x: (Math.round(place.x / ts - fp / 2) + fp / 2) * ts, y: (Math.round(place.y / ts - fp / 2) + fp / 2) * ts } : s;
    if (!origin) return null;
    if (Sim.canPlace(S, place.type, origin.x, origin.y)) return origin;
    for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = origin.x + dx * ts, y = origin.y + dy * ts;
      if (Sim.canPlace(S, place.type, x, y)) return { x, y };
    }
    return null;
  }

  function confirmPlace() { const s = placeSite(); const bl = selEnts().find(e => D[e.type].W && Sim.canBuild(e, place.type)); if (!s) { toast(D[place.type].spot === 'vent' ? 'Must be on a geothermal vent' : D[place.type].spot === 'metal' && !(S && S.map.metalGround) ? 'Must be on a metal deposit' : "Can't build there"); A.ui('error'); return; } if (!bl) { place = null; return; } send({ t: 'build', id: bl.id, b: place.type, x: s.x, y: s.y }); A.ui('ack'); markers.push({ x: s.x, y: s.y, t: S.tick }); if (qMode || keys.shift) { queuedGhosts.push({ type: place.type, x: s.x, y: s.y, t: S.tick }); toast('Queued · tap next spot'); botSig = ''; } else { place = null; sideSig = ''; } }


  // ---------- Select panel (categories + owned types, map-wide, does not pause) ----------
  const selPress = { t: 0, long: false };
  const SEL_CATS = [
    ['vehicles', 'VEHICLES'],
    ['bots', 'BOTS'],
    ['air', 'AIR'],
    ['hover', 'HOVER'],
    ['naval', 'NAVAL'],
    ['commander', 'COMMANDER']
  ];
  const BASE_CATS = { vehicles: 1, bots: 1, air: 1 };
  const isArmy = e => e.kind === 'unit' && Sim.isArmyUnit(e.type);
  const isCat = cat => e => e.kind === 'unit' && Sim.selCategory(e.type) === cat;
  function unitsOf(pred) { return mine().filter(e => e.kind === 'unit' && pred(e)); }
  function pickUnits(pred, label) {
    const ids = unitsOf(pred).map(e => e.id);
    selectIds(ids);
    closeSelPick();
    toast(ids.length ? (label + ' · ' + ids.length) : ('No ' + label.toLowerCase() + ' yet'));
    if (ids.length) {
      const e = S.byId.get(ids[0]);
      if (e) { cam.x = e.x; cam.y = e.y; clampCam(); }
    }
  }
  function closeSelPick() { selPickOn = false; const el = $('selPick'); if (el) el.classList.remove('show'); botSig = ''; }
  function renderSelPick() {
    const el = $('selPick'); if (!el || !S) return;
    const counts = {};
    for (const e of mine()) if (e.kind === 'unit') {
      counts[e.type] = (counts[e.type] || 0) + 1;
    }
    const byCat = {};
    for (const typ of Object.keys(counts)) {
      const cat = Sim.selCategory(typ);
      if (!cat) continue;
      (byCat[cat] || (byCat[cat] = [])).push(typ);
    }
    for (const cat of Object.keys(byCat)) byCat[cat].sort((a, b) => (D[a].name || a).localeCompare(D[b].name || b) || a.localeCompare(b));
    const shown = SEL_CATS.filter(([id]) => BASE_CATS[id] || (byCat[id] && byCat[id].length));
    let h = '<div class="sp-row"><button class="ob" data-a="fighters">FIGHTERS</button><button class="ob" data-a="airgrp">AIR</button><button class="ob" data-a="builders">BUILDERS</button></div><div class="sp-row">';
    for (const [id, name] of shown) {
      const n = unitsOf(isCat(id)).length;
      h += `<button class="ob" data-a="selcat" data-cat="${id}">${name}${n ? ' ' + n : ''}</button>`;
    }
    h += `<button class="ob${selMode ? ' on' : ''}" data-a="selbox">${selMode ? 'Box ON' : 'Box'}</button>`;
    h += '</div>';
    let any = false;
    for (const [id, name] of shown) {
      const list = byCat[id] || [];
      if (!list.length) continue;
      any = true;
      h += `<div class="sp-lab">${name}</div><div class="sp-row sp-types">`;
      for (const typ of list) {
        const d = D[typ];
        h += `<button class="ob" data-a="seltype" data-type="${typ}">${d.name || typ} ${counts[typ]}</button>`;
      }
      h += '</div>';
    }
    if (!any) h += '<div class="sp-lab">No units yet — train some at a factory</div>';
    el.innerHTML = h;
  }
  function toggleSelPick() {
    if (selPickOn) { closeSelPick(); return; }
    selPickOn = true; renderSelPick(); $('selPick').classList.add('show'); botSig = '';
    $('hint') && $('hint').classList.remove('show');
  }
  function selectAllArmy() { pickUnits(isArmy, 'Army'); }
  function selectFighters() { pickUnits(e => Sim.isFighter(e.type), 'Fighters'); }
  function selectAirGroup() { pickUnits(isCat('air'), 'Air'); }
  function selectBuilders() { pickUnits(e => Sim.isBuilderUnit(e.type), 'Builders'); }

  $('selPick').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b || !S) return; const a = b.dataset.a; A.init(); A.ui('click');
    if (a === 'fighters') selectFighters();
    if (a === 'airgrp') selectAirGroup();
    if (a === 'builders') selectBuilders();
    if (a === 'selcat') {
      const row = SEL_CATS.find(c => c[0] === b.dataset.cat);
      if (row) pickUnits(isCat(row[0]), row[1]);
    }
    if (a === 'seltype') pickUnits(e => e.type === b.dataset.type, (D[b.dataset.type] || {}).name || b.dataset.type);
    if (a === 'selbox') { selMode = !selMode; closeSelPick(); toast(selMode ? 'Box select ON: drag a box · two fingers pan/zoom' : 'Box select off: drag pans the map'); botSig = ''; }
  });

  // long-press SELECT in the heat of battle = select all army
  $('bot').addEventListener('pointerdown', ev => {
    const b = ev.target.closest('button[data-a=select]'); if (!b) return;
    selPress.t = setTimeout(() => { selPress.long = true; selectAllArmy(); A.ui('click'); }, 450);
  });
  const clearSelPress = () => { clearTimeout(selPress.t); };
  $('bot').addEventListener('pointerup', clearSelPress);
  $('bot').addEventListener('pointercancel', clearSelPress);
  $('bot').addEventListener('pointerleave', ev => { if (ev.target.closest && ev.target.closest('button[data-a=select]')) clearSelPress(); });

  const HINTS = [
    'Drag one finger to pan the map. Pinch to zoom. Tap a unit to select it, tap the ground to move, tap an enemy to attack.',
    'SELECT (bottom bar) opens VEHICLES, BOTS, AIR, and any HOVER or NAVAL you have, then each type you own. Aircraft stay under AIR. Hold SELECT to grab the land army.',
    'CMDR jumps to your Commander. Double-tap a unit to select every one of that type.'
  ];
  let hintN = 0;
  function maybeHints() {
    const el = $('hint'); if (!el) return;
    if (!touchUI()) { el.classList.remove('show'); return; }
    let n = 0; try { n = +localStorage.getItem('ts_hints_v64') || 0; } catch (e) {}
    if (n >= 3) { el.classList.remove('show'); return; }
    hintN = n;
    el.innerHTML = `<div>${HINTS[Math.min(n, HINTS.length - 1)]}</div><button class="ob go" id="hintOk">Got it</button>`;
    el.classList.add('show');
    const ok = $('hintOk'); if (ok) ok.onclick = () => { el.classList.remove('show'); try { localStorage.setItem('ts_hints_v64', String(hintN + 1)); } catch (e) {} };
  }

  // ---------- bottom orders bar ----------
  const ico = d => `<svg class="bi" viewBox="0 0 14 14" aria-hidden="true">${d}</svg>`;
  const BI = {
    stop: ico('<rect x="3" y="3" width="8" height="8" fill="currentColor"/>'),
    fight: ico('<circle cx="7" cy="7" r="3.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M7 1.5v3M7 9.5v3M1.5 7h3M9.5 7h3" stroke="currentColor" stroke-width="1.4"/>'),
    patrol: ico('<path d="M2 7h10M9 4l3 3-3 3M5 4L2 7l3 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
    assist: ico('<circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M7 4v6M4 7h6" stroke="currentColor" stroke-width="1.4"/>'),
    capture: ico('<circle cx="7" cy="7" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3.2 4.2A5 5 0 0 1 7 2.3 5 5 0 0 1 10.8 4.2M3.2 9.8A5 5 0 0 0 7 11.7 5 5 0 0 0 10.8 9.8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'),
    overload: ico('<path d="M8.5 1.5 3.5 8h3.2L5.5 12.5 11 6.2H7.6z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
    cloak: ico('<circle cx="7" cy="7" r="4.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 1.6"/><circle cx="7" cy="7" r="1.5" fill="currentColor"/>'),
    reclaim: ico('<path d="M3 6a4 4 0 0 1 7-2l1-2v5H6l1.4-1.4A2.6 2.6 0 1 0 9.6 9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
    queue: ico('<path d="M3 3h8M3 7h8M3 11h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'),
    unload: ico('<path d="M3 2h8v5H3zM7 7v5M4.5 9.5L7 12l2.5-2.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
    nuke: ico('<path d="M7 12V5M4 7l3-4 3 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M3 12h8" stroke="currentColor" stroke-width="1.4"/>'),
    rally: ico('<path d="M4 12V3l7 2.2-7 2.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
    sd: ico('<path d="M7 1.5 13 12.5H1z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M7 5.5v4M7 11v.5" stroke="currentColor" stroke-width="1.4"/>'),
    clear: ico('<path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
    select: ico('<rect x="2" y="2" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 1.5"/>'),
    cmdr: ico('<path d="M2 10.5h10L11 5 7 8 3 5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
    army: ico('<circle cx="4" cy="8" r="2" fill="currentColor"/><circle cx="10" cy="8" r="2" fill="currentColor"/><circle cx="7" cy="5" r="2" fill="currentColor"/>'),
    pan: ico('<path d="M7 1.5v11M1.5 7h11M3.5 3.5 7 1.5 10.5 3.5M3.5 10.5 7 12.5 10.5 10.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>'),
    pause: ico('<rect x="3" y="2.5" width="3" height="9" fill="currentColor"/><rect x="8" y="2.5" width="3" height="9" fill="currentColor"/>'),
    resume: ico('<path d="M4 2.5l8 4.5-8 4.5z" fill="currentColor"/>'),
    confirm: ico('<path d="M2.5 7.2 5.7 10.5 11.5 3.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'),
    cancel: ico('<path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
    repeat: ico('<path d="M3 7a4 4 0 0 1 7-2M11 7a4 4 0 0 1-7 2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M9.5 3.2l1.2 2.2-2.4.2M4.5 10.8 3.3 8.6l2.4-.2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>'),
    speed: ico('<path d="M2 3.5l5 3.5-5 3.5zM8 3.5l5 3.5-5 3.5z" fill="currentColor"/>')
  };
  const bbtn = (a, lab, cls, title) => `<button class="ob${cls || ''}" data-a="${a}"${a === 'select' ? ' id="selBtn"' : ''} title="${title || lab}">${BI[a === 'pause' && paused ? 'resume' : a] || ''}<span>${lab}</span></button>`;
  function updateBot() {
    const es = selEnts(), units = es.filter(e => e.kind === 'unit');
    const mates = S && S.players.some(p => p.id !== ME && p.alive && Sim.allied(S, ME, p.id));
    const sig = [place ? 'P' : '', cmdMode, qMode, units.length > 0, units.some(u => u.cargo), es.some(e => e.type === 'nuke' && e.stock >= 1), panMode, paused, es.some(e => e.sd), es.length, selMode, selPickOn, touchUI(), es.some(e => D[e.type].makes), units.some(u => u.type === 'commander'), units.some(u => u.cloak), es.some(e => e.rep), S && S.speed, mates ? 1 : 0].join();
    if (sig === botSig) return; botSig = sig; let h = '';
    if (place) h = bbtn('confirm', 'BUILD', ' go', 'Place building') + bbtn('cancel', 'CANCEL', ' red', 'Cancel placement') + `<span style="align-self:center;font-size:11px;opacity:.7">${D[place.type].name} · drag to pan</span>`;
    else if (cmdMode === 'nuke') h = bbtn('cancel', 'CANCEL', ' red on', 'Cancel launch') + `<span style="align-self:center;font-size:11px">Tap the target</span>`;
    else {
      if (units.length) h += bbtn('stop', 'STOP') + bbtn('fight', 'FIGHT', cmdMode === 'fight' ? ' on' : '', 'Attack-move') + bbtn('patrol', 'PATROL', cmdMode === 'patrol' ? ' on' : '');
      if (units.length) h += bbtn('assist', 'ASSIST', cmdMode === 'assist' ? ' on' : '', 'Assist or escort');
      if (units.some(u => D[u.type].W)) h += bbtn('reclaim', 'RECLAIM', cmdMode === 'reclaim' ? ' on' : '');
      if (units.some(u => u.type === 'commander')) {
        h += bbtn('capture', 'CAPTURE', cmdMode === 'capture' ? ' on' : '', 'Capture an enemy');
        h += bbtn('overload', 'OVER<br>LOAD', cmdMode === 'overload' ? ' on' : '', 'Short-range high-energy blast');
        const clk = units.some(u => u.type === 'commander' && u.cloak);
        h += bbtn('cloak', 'CLOAK', clk ? ' on' : '', clk ? 'Cloak is on · draining energy' : 'Cloak the Commander');
      }
      if (units.length) h += bbtn('queue', qMode ? 'Q-ON' : 'QUEUE', qMode ? ' on' : '', 'Queue orders (Shift)');
      if (units.some(u => u.cargo)) h += bbtn('unload', 'UNLOAD');
      if (es.some(e => e.type === 'nuke' && e.stock >= 1)) h += bbtn('nuke', 'LAUNCH', ' red');
      if (es.some(e => e.kind === 'building' && e.done && D[e.type].makes)) {
        h += bbtn('rally', 'RALLY', cmdMode === 'rally' ? ' on' : '');
        const on = es.some(e => e.kind === 'building' && D[e.type].makes && e.rep);
        h += bbtn('repeat', on ? 'REPEAT<br>ON' : 'REPEAT', on ? ' on' : '', 'Repeat the factory queue');
      }
      if (es.length) h += bbtn('sd', es.some(e => e.sd) ? 'CANCEL' : 'SELF-<br>DESTRUCT', ' red' + (es.some(e => e.sd) ? ' on' : ''), 'Self-destruct');
      if (es.length) h += bbtn('clear', 'CLEAR', '', 'Deselect');
      h += bbtn('select', 'SELECT', (selPickOn || selMode) ? ' on' : '', 'Select group') + bbtn('cmdr', 'CMDR', '', 'Commander / base') + bbtn('army', 'ARMY', '', 'Select army');
      if (!touchUI()) h += bbtn('pan', 'PAN', panMode ? ' on' : '');
      if (mode === 'solo') h += bbtn('pause', paused ? 'RESUME' : 'PAUSE', paused ? ' on' : '');
      if (S && S.players.some(p => p.id !== ME && p.alive && Sim.allied(S, ME, p.id))) h += bbtn('share', 'SEND', '', 'Send metal or energy to a teammate');
      if (S) h += bbtn('speed', (S.speed || 1) + '×', '', 'Game speed (1×, 2×, 4×)');
    }
    const bot = $('bot'); bot.innerHTML = h; bot.classList.toggle('cap', !place && cmdMode !== 'nuke' && units.some(u => u.type === 'commander'));
    fitBotLabels();
    syncHud();
  }
  function fitBotLabels() {
    const bot = $('bot'); if (!bot) return;
    for (const b of bot.querySelectorAll('.ob')) {
      const lab = b.querySelector('span') || b;
      lab.style.fontSize = '';
      let fs = parseFloat(getComputedStyle(lab).fontSize) || 9.5;
      while (fs > 7 && (b.scrollWidth > b.clientWidth + 0.5 || b.scrollHeight > b.clientHeight + 1 || lab.scrollWidth > lab.clientWidth + 0.5)) {
        fs -= 0.5; lab.style.fontSize = fs + 'px';
      }
    }
  }
  let idleCycle = 0;
  const isIdleBuilder = e => e && !e.dead && e.owner === ME && e.kind === 'unit' && D[e.type].W && !e.order && !e.carried && !e.nano && !(e.q && e.q.length);
  const idleBuilders = () => S ? mine().filter(isIdleBuilder) : [];
  const jumpTo = e => { if (!e) return; cam.x = e.x; cam.y = e.y; clampCam(); };
  function updateMapBadges() {
    const atk = $('atkBadge'), idle = $('idleBadge');
    if (!atk || !idle) return;
    if (!S) { atk.classList.remove('show'); idle.classList.remove('show'); return; }
    let hit = null;
    for (const e of mine()) if (e.lastHit && S.tick - e.lastHit < 150 && e.lastFrom !== ME && e.lastFrom != null) {
      if (!hit || e.lastHit > hit.lastHit) hit = e;
    }
    if (hit) { atk.dataset.id = String(hit.id); atk.textContent = hit.type === 'commander' ? 'COMMANDER UNDER ATTACK' : 'UNDER ATTACK'; atk.classList.add('show'); }
    else { atk.classList.remove('show'); delete atk.dataset.id; }
    const ibs = idleBuilders();
    if (ibs.length) { idle.textContent = ibs.length === 1 ? 'IDLE BUILDER' : 'IDLE BUILDERS ' + ibs.length; idle.classList.add('show'); }
    else idle.classList.remove('show');
  }
  $('atkBadge').addEventListener('click', () => {
    if (!S) return; A.init(); A.ui('click');
    const id = +($('atkBadge').dataset.id || 0);
    const e = (id && S.byId.get(id)) || mine().filter(x => x.lastHit && S.tick - x.lastHit < 150 && x.lastFrom !== ME).sort((a, b) => b.lastHit - a.lastHit)[0];
    if (e) { selectIds([e.id]); jumpTo(e); }
  });
  $('idleBadge').addEventListener('click', () => {
    if (!S) return; A.init(); A.ui('click');
    const ibs = idleBuilders(); if (!ibs.length) return;
    const e = ibs[idleCycle % ibs.length];
    idleCycle = (idleCycle + 1) % Math.max(1, ibs.length);
    selectIds([e.id]); jumpTo(e);
  });

  $('bot').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b || !S) return; const a = b.dataset.a; A.init(); A.ui('click');
    if (a === 'confirm') confirmPlace();
    if (a === 'cancel') { place = null; cmdMode = null; sideSig = ''; }
    if (a === 'stop') send({ t: 'stop', ids: sel });
    if (a === 'fight') cmdMode = cmdMode === 'fight' ? null : 'fight';
    if (a === 'patrol') { cmdMode = cmdMode === 'patrol' ? null : 'patrol'; if (cmdMode) toast('Tap where to patrol'); }
    if (a === 'reclaim') { cmdMode = cmdMode === 'reclaim' ? null : 'reclaim'; if (cmdMode) toast('Tap a wreck, tree, or your own building · tap ground for an area'); }
    if (a === 'assist') { cmdMode = cmdMode === 'assist' ? null : 'assist'; if (cmdMode) toast('Tap a friendly to escort, or tap CMDR to escort your Commander'); }
    if (a === 'capture') { cmdMode = cmdMode === 'capture' ? null : 'capture'; if (cmdMode) toast('Tap an enemy unit or building to capture'); }
    if (a === 'overload') { cmdMode = cmdMode === 'overload' ? null : 'overload'; if (cmdMode) toast('Tap an enemy or a spot for a short-range overload blast'); }
    if (a === 'cloak') {
      const cm = selEnts().filter(e => e.type === 'commander');
      if (cm.length) send({ t: 'cloak', ids: cm.map(u => u.id) });
    }
    if (a === 'clear') { selectIds([]); closeSelPick(); place = null; cmdMode = null; }
    if (a === 'sd') requestSd();
    if (a === 'queue') { qMode = !qMode; toast(qMode ? 'Queue ON: orders line up one after another' : 'Queue off'); }
    if (a === 'unload') send({ t: 'unload', ids: sel });
    if (a === 'nuke') { cmdMode = 'nuke'; toast('Tap the nuke target'); }
    if (a === 'cmdr') {
      const c = mine().find(e => e.type === 'commander');
      if (c) {
        if (cmdMode === 'assist') {
          const us = selEnts().filter(e => e.kind === 'unit' && e.id !== c.id);
          if (us.length) {
            send({ t: 'assist', ids: us.map(u => u.id), target: c.id });
            toast('Escorting Commander');
            markers.push({ x: c.x, y: c.y, t: S.tick });
            if (!qMode) cmdMode = null;
            cam.x = c.x; cam.y = c.y; clampCam();
            return;
          }
        }
        const already = sel.length === 1 && sel[0] === c.id;
        selectIds([c.id]);
        cam.x = already ? S.players[ME].sx : c.x;
        cam.y = already ? S.players[ME].sy : c.y;
        clampCam();
        if (already) toast('Jump to base');
      }
    }
    if (a === 'army') selectAllArmy();
    if (a === 'pan') panMode = !panMode;
    if (a === 'select') { if (selPress.long) { selPress.long = false; } else toggleSelPick(); }
    if (a === 'selbox') { selMode = !selMode; closeSelPick(); toast(selMode ? 'Box select ON: drag a box · two fingers pan/zoom' : 'Box select off: drag pans the map'); }
    if (a === 'selcat' || a === 'seltype') { /* handled on #selPick */ }
    if (a === 'rally') { cmdMode = cmdMode === 'rally' ? null : 'rally'; if (cmdMode) toast(lastPtr === 'mouse' ? 'Click where new units gather (or right-click the map)' : 'Tap where new units gather'); }
    if (a === 'repeat') {
      const facts = selEnts().filter(e => e.kind === 'building' && e.done && D[e.type].makes);
      if (facts.length) send({ t: 'repeat', ids: facts.map(f => f.id), on: facts.every(f => f.rep) ? 0 : 1 });
    }
    if (a === 'speed') {
      const cur = (S && S.speed) || 1, next = cur >= 4 ? 1 : cur >= 2 ? 4 : 2;
      send({ t: 'speed', v: next }); toast('Speed ' + next + '×');
    }
    if (a === 'share') openShare();
    if (a === 'side') { $('side').classList.toggle('hide'); syncSideTab(); syncHud(); if (S) clampCam(); }
    if (a === 'pause') paused = !paused;
    botSig = '';
  });

  function openShare() {
    if (!S) return;
    const mates = S.players.filter(p => p.alive && p.id !== ME && Sim.allied(S, ME, p.id));
    const el = $('sharePop'); if (!el) return;
    if (!mates.length) { toast('No teammate to receive it'); return; }
    el.innerHTML = '<div class="stp-card"><div class="stp-hd"><b>Send resources</b><button class="ob" type="button" data-x="1">Close</button></div>' + mates.map(p => `<div class="sp-row" style="margin-top:8px"><b style="min-width:72px">${String(p.name).replace(/[&<>]/g, '')}</b><button class="ob" type="button" data-to="${p.id}" data-m="500" data-e="0">500 metal</button><button class="ob" type="button" data-to="${p.id}" data-m="0" data-e="2000">2000 energy</button></div>`).join('') + '</div>';
    el.classList.add('show');
  }
  if ($('sharePop')) $('sharePop').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b || !S) return; A.init();
    if (b.dataset.x) { $('sharePop').classList.remove('show'); return; }
    if (b.dataset.to != null) {
      send({ t: 'share', to: +b.dataset.to, m: +b.dataset.m || 0, e: +b.dataset.e || 0 });
      toast('Sent');
      $('sharePop').classList.remove('show');
    }
  });
  function hideSdAsk() { const el = $('sdAsk'); if (el) el.classList.remove('show'); }
  function requestSd() {
    if (!S) return;
    const es = selEnts(); if (!es.length) { toast('Select something to self-destruct'); return; }
    if (es.some(e => e.sd)) { send({ t: 'sd', ids: es.map(e => e.id) }); toast('Self-destruct cancelled'); botSig = ''; return; }
    if (es.some(e => e.type === 'commander')) { $('sdAsk').classList.add('show'); return; }
    send({ t: 'sd', ids: es.map(e => e.id) }); toast('Self-destruct in 5 seconds · press again to cancel'); botSig = '';
  }
  $('sdNo').addEventListener('click', hideSdAsk);
  $('sdYes').addEventListener('click', () => {
    hideSdAsk(); const es = selEnts(); if (!es.length) return;
    send({ t: 'sd', ids: es.map(e => e.id) }); toast('Self-destruct in 5 seconds · press again to cancel'); botSig = '';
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
    if (fogC) { m.imageSmoothingEnabled = true; m.drawImage(fogC, 0, 0, W, H); }
    for (const e of S.ents) {
      if (e.carried) continue; const v = visible(e); if (!v) continue;
      const x = e.x * sx, y = e.y * sy;
      m.fillStyle = myColor(e.owner);
      if (e.type === 'commander') {
        const z = 5.5;
        m.beginPath(); m.moveTo(x, y - z); m.lineTo(x + z, y); m.lineTo(x, y + z); m.lineTo(x - z, y); m.closePath(); m.fill();
        m.strokeStyle = '#0a0a0a'; m.lineWidth = 1.4; m.stroke();
      } else {
        const z = e.kind === 'building' ? 4 : 2.8;
        m.fillRect(x - z / 2, y - z / 2, z, z);
      }
      if (e.owner === ME && e.lastHit && S.tick - e.lastHit < 20 && S.tick % 10 < 5) { m.strokeStyle = '#f33'; m.lineWidth = 1.4; m.strokeRect(x - 6, y - 6, 12, 12); }
    }
    const pr = play(), a = s2w(pr.l, pr.t), b = s2w(pr.r, pr.b);
    const vx = a.x * sx, vy = a.y * sy, vw2 = (b.x - a.x) * sx, vh2 = (b.y - a.y) * sy, len = Math.max(4, Math.min(10, Math.min(vw2, vh2) * 0.35));
    const viewCorners = g => { g.beginPath(); g.moveTo(vx, vy + len); g.lineTo(vx, vy); g.lineTo(vx + len, vy); g.moveTo(vx + vw2 - len, vy); g.lineTo(vx + vw2, vy); g.lineTo(vx + vw2, vy + len); g.moveTo(vx + vw2, vy + vh2 - len); g.lineTo(vx + vw2, vy + vh2); g.lineTo(vx + vw2 - len, vy + vh2); g.moveTo(vx + len, vy + vh2); g.lineTo(vx, vy + vh2); g.lineTo(vx, vy + vh2 - len); g.stroke(); };
    m.strokeStyle = 'rgba(0,0,0,.85)'; m.lineWidth = 2.6; viewCorners(m);
    m.strokeStyle = '#ffe9a0'; m.lineWidth = 1.2; viewCorners(m);
  }
  function afterDraw(c, T) {
    for (const mk of markers) {
      const k = 1 - (S.tick - mk.t) / 28; if (k <= 0) continue;
      const r = 8 + (1 - k) * 22, col = mk.atk ? `rgba(255,80,55,${k})` : `rgba(130,255,170,${k})`;
      c.lineWidth = 3.2; c.strokeStyle = `rgba(0,0,0,${0.75 * k})`; c.beginPath(); c.arc(mk.x, mk.y, r, 0, 7); c.stroke();
      c.lineWidth = 2; c.strokeStyle = col; c.beginPath(); c.arc(mk.x, mk.y, r, 0, 7); c.stroke();
      if (mk.atk) {
        c.strokeStyle = `rgba(0,0,0,${0.85 * k})`; c.lineWidth = 3.4; c.beginPath(); c.moveTo(mk.x - 7, mk.y - 7); c.lineTo(mk.x + 7, mk.y + 7); c.moveTo(mk.x + 7, mk.y - 7); c.lineTo(mk.x - 7, mk.y + 7); c.stroke();
        c.strokeStyle = `rgba(255,210,200,${k})`; c.lineWidth = 2; c.beginPath(); c.moveTo(mk.x - 7, mk.y - 7); c.lineTo(mk.x + 7, mk.y + 7); c.moveTo(mk.x + 7, mk.y - 7); c.lineTo(mk.x - 7, mk.y + 7); c.stroke();
      } else {
        c.fillStyle = `rgba(0,0,0,${0.7 * k})`; c.beginPath(); c.moveTo(mk.x, mk.y - 9); c.lineTo(mk.x + 7, mk.y + 5); c.lineTo(mk.x - 7, mk.y + 5); c.closePath(); c.fill();
        c.fillStyle = `rgba(160,255,190,${k})`; c.beginPath(); c.moveTo(mk.x, mk.y - 8); c.lineTo(mk.x + 6, mk.y + 4); c.lineTo(mk.x - 6, mk.y + 4); c.closePath(); c.fill();
      }
    }
    markers = markers.filter(mk => S.tick - mk.t < 28);
    for (const mk of markers) if (mk.r) { const k = 1 - (S.tick - mk.t) / 25; c.strokeStyle = `rgba(255,190,80,${k * .7})`; c.setLineDash([6, 6]); c.beginPath(); c.arc(mk.x, mk.y, mk.r, 0, 7); c.stroke(); c.setLineDash([]); }
    // order queue preview for the selection (queued orders draw as a path)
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
    {
      const drawn = new Set();
      const link = (e, tgt) => {
        if (!tgt || tgt.dead || drawn.has(e.id)) return; drawn.add(e.id);
        const lw = 1.5 / Math.max(.5, cam.z);
        c.lineWidth = lw; c.strokeStyle = 'rgba(110,210,255,.75)'; c.setLineDash([6, 5]);
        c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(tgt.x, tgt.y); c.stroke(); c.setLineDash([]);
        c.strokeStyle = 'rgba(110,210,255,.45)'; c.beginPath(); c.arc(tgt.x, tgt.y, (tgt.r || 18) + 16, 0, 7); c.stroke();
        const y = e.y - e.r - 7;
        c.fillStyle = 'rgba(0,0,0,.65)'; c.beginPath(); c.arc(e.x, y, 3.6, 0, 7); c.fill();
        c.fillStyle = 'rgba(140,230,255,.95)'; c.beginPath(); c.arc(e.x, y, 2.5, 0, 7); c.fill();
      };
      for (const e of selEnts()) if (e.order && e.order.t === 'assist') link(e, S.byId.get(e.order.id));
      for (const e of S.ents) if (!e.dead && e.order && e.order.t === 'assist' && sel.includes(e.order.id)) link(e, S.byId.get(e.order.id));
    }
    if (place && place.x != null) {
      const s0 = placeSite(), s = s0 || Sim.siteFor(S, place.type, place.x, place.y), ok = !!s0, p = s || place, d = D[place.type], h = d.fp * 20;
      c.globalAlpha = .6; Render.blit(c, Render.sprite(place.type, myColor(ME), 'body'), p.x, p.y, 0); c.globalAlpha = 1;
      c.strokeStyle = ok ? '#7dff9a' : '#ff5a4a'; c.lineWidth = 2; c.strokeRect(p.x - h, p.y - h, h * 2, h * 2); c.fillStyle = ok ? 'rgba(125,255,154,.12)' : 'rgba(255,90,74,.2)'; c.fillRect(p.x - h, p.y - h, h * 2, h * 2);
      if (d.weapons.length) { c.strokeStyle = 'rgba(255,255,255,.25)'; c.setLineDash([6, 6]); c.beginPath(); c.arc(p.x, p.y, d.weapons[0].range, 0, 7); c.stroke(); c.setLineDash([]); }
    }
    for (const e of selEnts()) if (e.kind === 'building' && e.rally) { c.strokeStyle = 'rgba(140,255,170,.4)'; c.setLineDash([4, 6]); c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(e.rally.x, e.rally.y); c.stroke(); c.setLineDash([]); const rx = e.rally.x, ry = e.rally.y; c.strokeStyle = '#d8dccf'; c.lineWidth = 2; c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx, ry - 22); c.stroke(); c.fillStyle = myColor(e.owner); c.beginPath(); c.moveTo(rx, ry - 22); c.lineTo(rx + 14, ry - 17); c.lineTo(rx, ry - 12); c.fill(); c.strokeStyle = 'rgba(140,255,170,.5)'; c.beginPath(); c.ellipse(rx, ry, 10, 5, 0, 0, 7); c.stroke(); }
    for (const e of selEnts()) if (e.order && (e.order.t === 'move' || e.order.t === 'amove')) {
      const atk = e.order.t === 'amove', ox = e.order.x, oy = e.order.y, lw = 2.4 / Math.max(.45, cam.z);
      c.lineWidth = lw + 1.4; c.strokeStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.moveTo(e.x, e.y); if (e.path) for (const p of e.path) c.lineTo(p.x, p.y); c.lineTo(ox, oy); c.stroke();
      c.lineWidth = lw; c.strokeStyle = atk ? 'rgba(255,110,80,.85)' : 'rgba(140,255,170,.85)'; c.beginPath(); c.moveTo(e.x, e.y); if (e.path) for (const p of e.path) c.lineTo(p.x, p.y); c.lineTo(ox, oy); c.stroke();
      if (atk) { c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineWidth = 3; c.beginPath(); c.moveTo(ox - 6, oy - 6); c.lineTo(ox + 6, oy + 6); c.moveTo(ox + 6, oy - 6); c.lineTo(ox - 6, oy + 6); c.stroke(); c.strokeStyle = '#ffd0c8'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(ox - 6, oy - 6); c.lineTo(ox + 6, oy + 6); c.moveTo(ox + 6, oy - 6); c.lineTo(ox - 6, oy + 6); c.stroke(); }
      else { c.fillStyle = 'rgba(0,0,0,.8)'; c.beginPath(); c.moveTo(ox, oy - 8); c.lineTo(ox + 6, oy + 4); c.lineTo(ox - 6, oy + 4); c.closePath(); c.fill(); c.fillStyle = '#b6ffc8'; c.beginPath(); c.moveTo(ox, oy - 7); c.lineTo(ox + 5, oy + 3); c.lineTo(ox - 5, oy + 3); c.closePath(); c.fill(); }
    }
    // idle builders: a small pulsing chevron so they are easy to spot
    for (const e of S.ents) {
      if (e.owner !== ME || e.kind !== 'unit' || !D[e.type].W || e.order || e.carried || e.nano || (e.q && e.q.length)) continue;
      if (visible(e) !== true) continue;
      const pulse = 0.55 + 0.45 * Math.sin(T / 6), y = e.y - e.r - 8;
      c.fillStyle = `rgba(0,0,0,.7)`; c.beginPath(); c.moveTo(e.x, y - 6); c.lineTo(e.x + 5, y + 2); c.lineTo(e.x - 5, y + 2); c.closePath(); c.fill();
      c.fillStyle = `rgba(255,220,80,${pulse})`; c.beginPath(); c.moveTo(e.x, y - 5); c.lineTo(e.x + 4, y + 1); c.lineTo(e.x - 4, y + 1); c.closePath(); c.fill();
    }
    const sdAny = S.ents.some(e => e.sd && !e.dead);
    if (box || sdAny) {
      c.restore(); c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (sdAny) {
        c.font = '700 16px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const e of S.ents) {
          if (!e.sd || e.dead || visible(e) !== true) continue;
          const [sx, sy] = w2s(e.x, e.y), n = Math.max(1, Math.ceil((e.sd - S.tick) / Sim.TPS)), cy = sy - e.r * cam.z - 14;
          c.beginPath(); c.arc(sx, cy, 11, 0, 7); c.fillStyle = 'rgba(40,8,8,.85)'; c.fill(); c.strokeStyle = '#ff5a4a'; c.lineWidth = 2; c.stroke();
          c.fillStyle = '#ffe8e0'; c.fillText(String(n), sx, cy);
        }
      }
      if (box) { const x = Math.min(box.x0, box.x1), y = Math.min(box.y0, box.y1); c.fillStyle = 'rgba(140,255,170,.12)'; c.strokeStyle = '#8cffaa'; c.lineWidth = 1; c.fillRect(x, y, Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0)); c.strokeRect(x, y, Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0)); }
    }
  }

  // ---------- game lifecycle ----------
  const phoneLand = matchMedia('(orientation: landscape) and (max-height: 500px)');
  function layout() { const c = phoneLand.matches; mini.classList.toggle('corner', c); if (c && mini.parentNode !== document.body) document.body.appendChild(mini); else if (!c && mini.parentNode !== $('side')) $('side').prepend(mini); }
  let viewW = 0, viewH = 0;
  function syncViewport() {
    if (window.__tsInsets) { __tsInsets.setVh(); __tsInsets.applyInsets(); }
    else document.documentElement.style.setProperty('--vh', Math.round(innerHeight) + 'px');
    dpr = Math.min(2, devicePixelRatio || 1); vw = innerWidth; vh = innerHeight;
    const nw = Math.round(vw * dpr), nh = Math.round(vh * dpr);
    if (cv.width !== nw || cv.height !== nh) { cv.width = nw; cv.height = nh; }
    if (cv.style.width !== vw + 'px') cv.style.width = vw + 'px';
    if (cv.style.height !== vh + 'px') cv.style.height = vh + 'px';
  }
  function resize() {
    const w = Math.round(innerWidth), h = Math.round(innerHeight);
    if (viewW && Math.abs(viewW - w) < 2 && Math.abs(viewH - h) < 2 && cv.width === Math.round(w * Math.min(2, devicePixelRatio || 1))) return;
    viewW = w; viewH = h;
    syncViewport(); sideSig = ''; botSig = ''; layout(); syncSideTab(); syncHud(); if (S) clampCam();
  }
  addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250)); if (window.visualViewport) visualViewport.addEventListener('resize', resize);
  function beginGame(state, me, m) {
    S = state; ME = me; mode = m; groups = {}; pending = []; sel = []; place = null; cmdMode = null; markers = []; walk = {}; seenB = new Set(); miniBase = null; vis = null; FOG = null; fogTick = -99; sideSig = botSig = ''; paused = false;
    Render.resetFx(); Render.buildTerrain(S);
    const p = S.players[ME];
    syncHud();
    // Phones start zoomed out far enough to show a useful slice of the battlefield (not a tight corner).
    // World/map size is unchanged; this is only the camera. Laptop default stays 1.1.
    const defZ = defaultZoom();
    cam = { x: p.sx, y: p.sy + 40, z: defZ }; clampCam();
    const c = S.ents.find(e => e.owner === ME && e.type === 'commander'); if (c) sel = [c.id];
    show(null); lastT = performance.now(); acc = 0; overShown = false; inertia.vx = inertia.vy = 0; panRef = null; miniGoal = null; hideSdAsk();
    lastCfg = S.cfg ? JSON.parse(JSON.stringify(S.cfg)) : null;
    shake = 0; seenFx.clear(); lastAlert = null;
    for (const k in alertArea) delete alertArea[k];
    const dft = $('defeat'); if (dft) dft.classList.remove('show');
    const eb = $('elimBanner'); if (eb) eb.classList.remove('show');
    const ab = $('alertBanner'); if (ab) ab.classList.remove('show');
    if ($('sharePop')) $('sharePop').classList.remove('show');
    if (S.practice) Tut.start(); else Tut.hide();
    closeSelPick();
    idleCycle = 0;
    syncSideTab();
    updateMapBadges();
    maybeHints();
  }
  let overShown = false, rafId = 0, loopOn = false, shake = 0, lastCfg = null, lastAlert = null;
  const alertArea = {}, seenFx = new Set();
  function playerLook() { return (typeof Cosmetics !== 'undefined') ? Cosmetics.look() : {}; }
  function raiseAttack() {
    if (!S || !S.players[ME] || !S.players[ME].alive) return;
    let hit = null;
    for (const e of mine()) if (e.lastHit && S.tick - e.lastHit < 45 && e.lastFrom !== ME && e.lastFrom != null) {
      if (!hit || e.lastHit > hit.lastHit) hit = e;
    }
    if (!hit) return;
    const area = ((hit.x / 520) | 0) + ':' + ((hit.y / 520) | 0);
    if (alertArea[area] && S.tick - alertArea[area] < 12 * Sim.TPS) return;
    alertArea[area] = S.tick;
    const home = S.players[ME], nearBase = Math.hypot(hit.x - home.sx, hit.y - home.sy) < 720;
    const msg = (hit.kind === 'building' || hit.type === 'commander' || nearBase) ? 'BASE UNDER ATTACK' : 'UNIT UNDER ATTACK';
    lastAlert = { id: hit.id, x: hit.x, y: hit.y };
    const ban = $('alertBanner');
    if (ban) { ban.textContent = msg + '  ·  tap or Space'; ban.classList.add('show'); clearTimeout(raiseAttack.h); raiseAttack.h = setTimeout(() => ban.classList.remove('show'), 3200); }
    const badge = $('atkBadge');
    if (badge) { badge.textContent = msg; badge.classList.add('show'); badge.dataset.id = String(hit.id); }
    const voice = (S.players[ME].look && S.players[ME].look.voice) || playerLook().voice || '';
    A.alarm(voice);
  }
  function jumpAttack() {
    if (!S || !lastAlert) return;
    const e = S.byId.get(lastAlert.id);
    cam.x = e ? e.x : lastAlert.x; cam.y = e ? e.y : lastAlert.y; clampCam();
    if (e && e.owner === ME && !e.dead) selectIds([e.id]);
  }
  function noteElims() {
    if (!S) return;
    for (const f of S.fx) {
      if (f.k !== 'elim' && f.k !== 'cmdnuke') continue;
      const id = f.k + ':' + f.o + ':' + f.t;
      if (seenFx.has(id)) continue;
      seenFx.add(id);
      if (f.k === 'cmdnuke') shake = Math.max(shake, 14);
      if (f.k !== 'elim') continue;
      shake = 18;
      const ban = $('elimBanner');
      const nm = f.name || (S.players[f.o] && S.players[f.o].name) || 'PLAYER';
      if (ban) { ban.textContent = nm.toUpperCase() + ' HAS BEEN ELIMINATED'; ban.classList.add('show'); clearTimeout(noteElims.h); noteElims.h = setTimeout(() => ban.classList.remove('show'), 4200); }
      const voice = (S.players[f.o] && S.players[f.o].look && S.players[f.o].look.voice) || '';
      A.elimSting(voice);
      markers.push({ x: f.x, y: f.y, t: S.tick, atk: 1, r: 80 });
      if (f.o !== ME) { cam.x = f.x; cam.y = f.y; clampCam(); }
      if (f.o === ME && !S.over) {
        const el = $('defeat');
        if (el) { const msg = $('defeatMsg'); if (msg) msg.textContent = 'Your force is gone. Spectate to keep watching the match.'; el.classList.add('show'); }
      }
    }
  }
  function fillScore() {
    const el = $('score'); if (!el || !S) return;
    const head = '<div class="scorerow head"><b>Commander</b><span>Kills</span><span>Units built</span><span>Metal mined</span></div>';
    el.innerHTML = head + S.players.map(p => {
      const win = S.winner >= 0 && p.team === S.winnerTeam;
      return `<div class="scorerow${win ? ' win' : ''}${p.id === ME ? ' me' : ''}"><b>${String(p.name || 'Player').replace(/[&<>]/g, '')}</b><span>${p.kills || 0}</span><span>${p.built || 0}</span><span>${Math.round(p.mined || 0)}</span></div>`;
    }).join('');
  }
  function doRematch() {
    if (mode === 'net') { if (Net.rematch) Net.rematch(); return; }
    if (!lastCfg) { endSession(); show('sMain'); return; }
    const next = JSON.parse(JSON.stringify(lastCfg));
    next.seed = (Date.now() & 0xffff) || 1;
    beginGame(Sim.createGame(next), 0, 'solo');
  }
  function frame(now) {
    if (!loopOn) return;
    rafId = requestAnimationFrame(frame);
    if (!S) return;
    const frameT0 = performance.now();
    const dt = Math.min(100, now - lastT); lastT = now;
    if (ptrs.size >= 2 && gest) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const wp = s2w(gest.mx, gest.my);
      if (d > 8 && gest.d > 8) cam.z *= d / gest.d;
      clampZ();
      const o = play();
      cam.x = wp.x - (mx - o.cx) / cam.z;
      cam.y = wp.y - (my - o.cy) / cam.z;
      clampCam();
      gest = { d, mx, my };
      inertia.vx = inertia.vy = 0;
    } else if (panRef && ptrs.size === 1) {
      const p = [...ptrs.values()][0];
      cam.x = panRef.cx - (p.x - panRef.sx) / cam.z;
      cam.y = panRef.cy - (p.y - panRef.sy) / cam.z;
      clampCam();
    } else if (miniGoal) {
      cam.x = miniGoal.x; cam.y = miniGoal.y; clampCam();
      if (!mdown) miniGoal = null;
    } else if (!ptrs.size && (inertia.vx || inertia.vy)) {
      cam.x += inertia.vx * dt; cam.y += inertia.vy * dt;
      const damp = Math.pow(0.0025, dt / 1000);
      inertia.vx *= damp; inertia.vy *= damp;
      if (Math.hypot(inertia.vx, inertia.vy) < 0.002) inertia.vx = inertia.vy = 0;
      clampCam();
    }
    const pan = 800 * dt / 1000 / cam.z, E = 6; let ex = 0, ey = 0;
    if (mouse.in && !ptrs.size && !panRef && document.hasFocus()) { const o = play(); if (mouse.x <= o.l + E) ex = -1; else if (mouse.x >= o.r - E) ex = 1; if (mouse.y <= o.t + E) ey = -1; else if (mouse.y >= o.b - E) ey = 1; }
    if (keys.arrowleft) ex = -1; if (keys.arrowright) ex = 1; if (keys.arrowup) ey = -1; if (keys.arrowdown) ey = 1;
    if ((ex || ey) && !panRef && ptrs.size < 2) { cam.x += ex * pan; cam.y += ey * pan; clampCam(); }
    const sp = Math.max(1, (S && S.speed) || 1), stepMs = (1000 / Sim.TPS) / sp; let alpha = 0;
    if (mode === 'solo') { if (!paused) acc += dt; let n = 0; while (acc >= stepMs && !S.over && n < 4 * sp) { acc -= stepMs; Sim.step(S, pending.splice(0)); n++; } if (n >= 4 * sp) acc = 0; alpha = Math.min(1, acc / stepMs); }
    else alpha = Net.pump();
    if (S.tick - fogTick >= 5 || S.tick < fogTick) { computeFog(); fogTick = S.tick; }
    Render.processFx(S, ME, visAt, A, cam);
    const pr = play(), tl = s2w(pr.l, pr.t), br = s2w(pr.r, pr.b); A.setListener((tl.x + br.x) / 2, (tl.y + br.y) / 2, cam.z);
    let hum = 0; for (const e of S.ents) if (e.owner === ME && e.nano && e.x > tl.x && e.x < br.x && e.y > tl.y && e.y < br.y) hum++; A.setHum(hum);
    if (S.tick - atkT > 20) { raiseAttack(); atkT = S.tick; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#0c0d0a'; ctx.fillRect(0, 0, vw, vh);
    const origin = play();
    if (shake > 0) { origin.cx += Math.sin(S.tick * 1.7) * shake * 0.7; origin.cy += Math.cos(S.tick * 2.3) * shake * 0.55; }
    selSet.clear(); for (let i = 0; i < sel.length; i++) selSet.add(sel[i]); Render.draw(ctx, S, cam, vw, vh, alpha, { me: ME, color: myColor, visible, allied: o => Sim.allied(S, ME, o), sel: selSet, walk, fog: spectator() ? null : fogC, after: afterDraw, ox: origin.cx, oy: origin.cy, loQual: looseQual > 20, theme: (S && S.mapTheme) || '' });
    const frameMs = performance.now() - frameT0;
    if (frameMs > 18) looseQual = Math.min(90, looseQual + 16);
    else if (frameMs < 14) looseQual = Math.max(0, looseQual - 4);
    const camMoved = Math.hypot(cam.x - hiCam.x, cam.y - hiCam.y) > 28 || Math.abs(cam.z - hiCam.z) > 0.04;
    hiCam = { x: cam.x, y: cam.y, z: cam.z };
    if (camMoved) hiStill = 0; else hiStill++;
    if (Render.needHiTiles && Render.needHiTiles(cam.z) && !hiTO && !camMoved && hiStill >= 3 && looseQual < 40) {
      const zx0 = cam.x - origin.cx / cam.z - 120, zx1 = cam.x + (vw - origin.cx) / cam.z + 120, zy0 = cam.y - origin.cy / cam.z - 120, zy1 = cam.y + (vh - origin.cy) / cam.z + 120;
      const zs = S, budget = looseQual > 20 ? 3 : 5;
      hiTO = setTimeout(() => { hiTO = 0; if (S === zs && Render.pumpHiTiles) Render.pumpHiTiles(S, zx0, zy0, zx1, zy1, { budgetMs: budget }); }, 0);
    }
    updateTop(); updateSide(); updateBot(); updateMapBadges(); noteElims(); if (shake > 0) shake--; if (S.tick % (looseQual > 20 ? 10 : 6) === 0) drawMini(); Tut.tick();
    if (S.over && !overShown) { overShown = true; const dft = $('defeat'); if (dft) dft.classList.remove('show'); if ($('sharePop')) $('sharePop').classList.remove('show'); if ($('alertBanner')) $('alertBanner').classList.remove('show'); const won = S.winner === ME || (S.winner >= 0 && Sim.allied(S, ME, S.winner)); const anni = S.endMode === 'anni'; const teamWin = won && S.winner !== ME; $('ovt').textContent = won ? 'VICTORY' : 'DEFEAT'; $('ovs').textContent = won ? (teamWin ? 'Your team stands victorious.' : (anni ? 'The enemy force has been wiped out.' : 'Every enemy Commander has fallen.')) : (anni ? 'Your last unit has fallen.' : 'Your Commander has been destroyed.'); fillScore(); show('over'); }
  }
  function endSession() { Tut.hide(); hideSdAsk(); S = null; vis = null; FOG = null; fogImg = null; fogC = null; if (Render.releaseTerrain) Render.releaseTerrain(); }
  $('again').addEventListener('click', () => { endSession(); if (mode === 'net') Net.leave(); show('sMain'); });
  if ($('rematch')) $('rematch').addEventListener('click', () => { A.init(); doRematch(); });
  if ($('spectate')) $('spectate').addEventListener('click', () => { const el = $('defeat'); if (el) el.classList.remove('show'); });
  if ($('alertBanner')) $('alertBanner').addEventListener('click', () => { A.init(); jumpAttack(); });
  const gb = $('groupBar');
  if (gb) gb.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b || !S) return; A.init(); A.ui('click');
    if (b.dataset.g === 'fighters') selectFighters();
    if (b.dataset.g === 'air') selectAirGroup();
    if (b.dataset.g === 'builders') selectBuilders();
  });

  // ---------- menus ----------
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { A.init(); show(b.dataset.go); }));
  const mapThumbs = {};
  function mapThumb(id) {
    if (mapThumbs[id]) return mapThumbs[id];
    const m = Sim.Maps.genMap(id, 4, 1), c = document.createElement('canvas'); c.width = m.tw; c.height = m.th; const g = c.getContext('2d'), img = g.createImageData(m.tw, m.th);
    const pal = { temperate: [92, 104, 64], tropical: [104, 122, 70], canyon: [160, 108, 70], lava: [160, 138, 102], arctic: [214, 220, 226], metal: [124, 132, 142], alpine: [120, 122, 100] }[m.theme] || [92, 104, 64];
    const tw = m.tw, th = m.th, H = m.height;
    for (let i = 0; i < tw * th; i++) {
      const t = m.type[i], h = H[i], x = i % tw, y = (i / tw) | 0;
      const hL = H[y * tw + Math.max(0, x - 1)], hR = H[y * tw + Math.min(tw - 1, x + 1)];
      const hU = H[Math.max(0, y - 1) * tw + x], hD = H[Math.min(th - 1, y + 1) * tw + x];
      const light = Math.max(0.4, Math.min(1.45, 1 - ((hR - hL) + (hD - hU)) * 4.2));
      let c3 = t === 1 ? [30, 70, 90] : t === 2 ? [70, 64, 58] : t === 3 ? [240, 90, 30] : pal.map(v => v * (0.62 + h * 0.7) * light);
      if (t === 2) c3 = c3.map(v => v * light);
      img.data.set([c3[0], c3[1], c3[2], 255], i * 4);
    }
    g.putImageData(img, 0, 0); g.fillStyle = '#e8d070'; for (const s of m.spots) g.fillRect(s.x / 40 - .5, s.y / 40 - .5, 1.5, 1.5); g.fillStyle = '#fff'; for (const s of m.starts) g.fillRect(s.x / 40 - 1.5, s.y / 40 - 1.5, 3, 3);
    return mapThumbs[id] = c;
  }
  function mapPicker(el, cur, onPick, disabled) {
    el.innerHTML = Sim.Maps.MAPS.map(m => `<button class="mapc${m.id === cur ? ' on' : ''}" data-m="${m.id}" ${disabled ? 'disabled' : ''}><canvas></canvas><b>${m.name}</b><small>${m.desc}</small></button>`).join('');
    el.querySelectorAll('.mapc').forEach(b => { const src = mapThumb(b.dataset.m), c = b.querySelector('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); b.addEventListener('click', () => { if (!disabled) onPick(b.dataset.m); }); });
  }
  let solo = { map: 'highlands', n: 4, size: 'medium', color: 'blue', colors: Sim.COLORS.map(c => c.id), teams: [1, 2, 3, 4, 5, 6], diffs: ['medium', 'medium', 'medium', 'medium', 'medium'], endMode: 'commander' };
  function applySoloPreset(mode) {
    if (!solo.teams) solo.teams = [1, 2, 3, 4, 5, 6];
    for (let i = 0; i < solo.n; i++) {
      if (mode === '2v2') solo.teams[i] = (Math.floor(i / 2) % 2) + 1;
      else if (mode === '3v3') solo.teams[i] = i < Math.ceil(solo.n / 2) ? 1 : 2;
      else solo.teams[i] = i + 1;
    }
  }
  function setSoloColor(i, id) {
    if (!Sim.COLORS.some(c => c.id === id)) return;
    if (!solo.colors) solo.colors = Sim.COLORS.map(c => c.id);
    const cur = solo.colors[i];
    const j = solo.colors.findIndex((c, k) => k < solo.n && k !== i && c === id);
    solo.colors[i] = id;
    if (j >= 0) solo.colors[j] = cur;
    solo.color = solo.colors[0];
  }
  function renderSolo() {
    if (!Sim.Maps.MAPS.some(m => m.id === solo.map)) solo.map = Sim.Maps.resolve(solo.map).id;
    if (!solo.colors) solo.colors = [];
    const defs = Sim.COLORS.map(c => c.id);
    for (let i = 0; i < 6; i++) if (!solo.colors[i]) solo.colors[i] = defs[i];
    if (!solo.teams) solo.teams = [];
    for (let i = 0; i < 6; i++) if (!solo.teams[i]) solo.teams[i] = i + 1;
    solo.color = solo.colors[0];
    mapPicker($('soloMaps'), solo.map, m => { solo.map = m; renderSolo(); });
    $('soloN').innerHTML = '<span>Players</span>' + [2, 3, 4, 5, 6].map(n => `<button class="ob${n === solo.n ? ' on' : ''}" style="min-height:44px" data-n="${n}">${n}</button>`).join('');
    $('soloN').querySelectorAll('[data-n]').forEach(b => b.onclick = () => { solo.n = +b.dataset.n; renderSolo(); });
    const sz = $('soloSize');
    if (sz) {
      const cur = solo.size || 'medium';
      sz.innerHTML = '<span>Map size</span>' + [['medium', 'Medium'], ['large', 'Large'], ['huge', 'Huge']].map(([k, lab]) => `<button class="ob${cur === k ? ' on' : ''}" style="min-height:44px" data-size="${k}">${lab}</button>`).join('');
      sz.querySelectorAll('[data-size]').forEach(b => b.onclick = () => { solo.size = b.dataset.size; renderSolo(); });
    }
    const pre = $('soloPreset');
    if (pre) {
      pre.innerHTML = '<span>Teams</span>' + [['ffa', 'FFA'], ['2v2', '2v2'], ['3v3', '3v3']].map(([k, lab]) => `<button class="ob" style="min-height:44px" data-pre="${k}">${lab}</button>`).join('');
      pre.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => { applySoloPreset(b.dataset.pre); renderSolo(); });
    }
    const swatches = (i) => Sim.COLORS.map(c => `<button class="sw${c.id === solo.colors[i] ? ' on' : ''}" style="background:${c.c}" data-slot="${i}" data-c="${c.id}" title="${c.n}"></button>`).join('');
    const teamBtns = (i) => '<span class="tl">Team</span>' + [1, 2, 3, 4, 5, 6].map(k => `<button class="ob${solo.teams[i] === k ? ' on' : ''}" data-slot="${i}" data-team="${k}" style="min-height:44px;min-width:44px">T${k}</button>`).join('');
    $('soloCol').innerHTML = '<span>Your color</span>' + swatches(0);
    $('soloCol').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { setSoloColor(+b.dataset.slot, b.dataset.c); renderSolo(); });
    const teamEl = $('soloTeam');
    if (teamEl) { teamEl.innerHTML = '<span>Your team</span>' + teamBtns(0); teamEl.querySelectorAll('[data-team]').forEach(b => b.onclick = () => { solo.teams[+b.dataset.slot] = +b.dataset.team; renderSolo(); }); }
    const labs = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
    let dh = '';
    for (let i = 1; i < solo.n; i++) {
      const d = Sim.normDiff(solo.diffs[i - 1]);
      dh += `<div class="airow"><b>AI ${i}</b><span class="sws">` + swatches(i) + `</span>` + teamBtns(i) + ['easy', 'medium', 'hard'].map(k => `<button class="ob${d === k ? ' on' : ''}" data-ai="${i - 1}" data-diff="${k}">${labs[k]}</button>`).join('') + '</div>';
    }
    $('soloDiff').innerHTML = dh || '';
    $('soloDiff').querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { solo.diffs[+b.dataset.ai] = b.dataset.diff; renderSolo(); });
    $('soloDiff').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { setSoloColor(+b.dataset.slot, b.dataset.c); renderSolo(); });
    $('soloDiff').querySelectorAll('[data-team]').forEach(b => b.onclick = () => { solo.teams[+b.dataset.slot] = +b.dataset.team; renderSolo(); });
    const endEl = $('soloEnd');
    if (endEl) {
      endEl.innerHTML = '<span>Victory</span>' + [['commander', 'Commander'], ['anni', 'Annihilation']].map(([v, lab]) => `<button class="ob${solo.endMode === v ? ' on' : ''}" style="min-height:44px" data-end="${v}">${lab}</button>`).join('');
      endEl.querySelectorAll('[data-end]').forEach(b => b.onclick = () => { solo.endMode = b.dataset.end; renderSolo(); });
    }
  }
  $('soloGo').addEventListener('click', () => {
    A.init();
    if (!solo.colors) solo.colors = Sim.COLORS.map(c => c.id);
    if (!solo.teams) solo.teams = [1, 2, 3, 4, 5, 6];
    solo.colors[0] = solo.color || solo.colors[0];
    const players = [];
    const look = playerLook();
    for (let i = 0; i < solo.n; i++) players.push({ color: solo.colors[i], team: solo.teams[i], ai: i > 0, name: i ? 'AI ' + i : 'You', diff: i > 0 ? Sim.normDiff(solo.diffs[i - 1]) : 'medium', look: i ? null : look });
    beginGame(Sim.createGame({ map: solo.map, size: solo.size || 'medium', mapTheme: look.theme || '', seed: (Date.now() & 0xffff) || 1, players, endMode: solo.endMode }), 0, 'solo');
  });
  document.querySelector('[data-go="sSolo"]').addEventListener('click', renderSolo);
  const syncSideTab = () => { const hide = $('side').classList.contains('hide'), el = $('sideTab'); if (!el) return; el.textContent = hide ? '▸' : '◂'; el.setAttribute('aria-label', hide ? 'Open build menu' : 'Hide build menu'); el.title = hide ? 'Open build menu' : 'Hide build menu'; };
  $('sideTab').addEventListener('click', () => { $('side').classList.toggle('hide'); syncSideTab(); syncHud(); if (S) clampCam(); A.init(); A.ui('click'); botSig = ''; });
  $('menuB').addEventListener('click', () => { A.init(); if (mode === 'solo') paused = true; $('vol').value = A.vol; show('sMenu'); });
  $('mResume').addEventListener('click', () => { paused = false; show(null); });
  // ---------- Save & Exit / Continue ----------
  const SLOTS = 3, slotKey = i => 'ts_save_' + i;
  const readSlot = i => { try { return JSON.parse(localStorage.getItem(slotKey(i)) || 'null'); } catch (e) { return null; } };
  const mapName = id => (Sim.Maps.MAPS.find(m => m.id === id) || { name: id === 'training' ? 'Training' : id }).name;
  const fmtTick = n => { const s = Math.floor(n / Sim.TPS); return Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's'; };
  const fmtDate = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  function soloSaveData() {
    return { v: 1, kind: 'solo', at: Date.now(), map: S.map.id, tick: S.tick, me: ME, state: Sim.serialize(S), explored: FOG ? Fog.pack(FOG) : '', seen: [...seenB], cam: { x: cam.x, y: cam.y, z: cam.z }, practice: !!S.practice };
  }
  function writeSlot(i) {
    try { localStorage.setItem(slotKey(i), JSON.stringify(soloSaveData())); return true; }
    catch (e) { toast('Could not save: storage is full. Delete an old save.'); return false; }
  }
  function loadSolo(sv) {
    const st = Sim.deserialize(sv.state);
    beginGame(st, sv.me, 'solo');
    if (sv.explored) { FOG = Fog.update(S, ME, null); Fog.unpack(FOG, sv.explored); fogTick = -99; }
    if (FOG && S.players[ME]) {
      const N = S.map.tw * S.map.th;
      if (!S.players[ME].explored || S.players[ME].explored.length !== N) S.players[ME].explored = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (FOG.explored[i]) S.players[ME].explored[i] = 1;
    }
    seenB = new Set(sv.seen || []);
    if (sv.cam) applySavedCam(sv.cam);
    if (!sv.practice) Tut.hide();
    toast('Game loaded · ' + fmtTick(S.tick));
  }
  let ldMode = 'load';
  function renderLoad() {
    const saving = ldMode === 'save';
    $('ldT').textContent = saving ? 'SAVE & EXIT' : 'CONTINUE / LOAD';
    $('ldSub').textContent = saving ? 'Pick a slot. The game is saved on this device, then you return to the title.' : 'Saved skirmishes on this device.';
    let h = '';
    for (let i = 0; i < SLOTS; i++) {
      const sv = readSlot(i);
      const info = sv ? `<b>Slot ${i + 1} · ${mapName(sv.map)}</b><small>${fmtTick(sv.tick)} played · saved ${fmtDate(sv.at)}</small>` : `<b>Slot ${i + 1}</b><small>Empty</small>`;
      const btns = saving ? `<button class="ob go" data-save="${i}">${sv ? 'OVERWRITE' : 'SAVE HERE'}</button>` : (sv ? `<button class="ob go" data-load="${i}">LOAD</button><button class="ob red" data-del="${i}">✕</button>` : '');
      h += `<div class="svs"><span class="nm">${info}</span>${btns}</div>`;
    }
    $('ldList').innerHTML = h;
    let mp = '';
    if (!saving) {
      const ms = Net.savedGame();
      if (ms) mp = `<div class="svs"><span class="nm"><b>Online game ${ms.code} · ${mapName(ms.map)}</b><small>${fmtTick(ms.tick)} played · saved ${fmtDate(ms.at)} · ${ms.slots.length} players. Host it again, then players rejoin with code ${ms.code}.</small></span><button class="ob go" id="ldHost">HOST</button><button class="ob" id="ldDl" title="Download save file">⬇</button><button class="ob red" id="ldMpDel">✕</button></div>`;
      mp += `<div class="svs"><span class="nm"><b>Have a save file?</b><small>Open a downloaded online save to host it.</small></span><label class="ob" style="display:flex;align-items:center;min-height:38px">OPEN FILE<input type="file" id="ldFile" accept=".json,application/json" style="display:none"></label></div>`;
    }
    $('ldMp').innerHTML = mp;
    $('ldList').querySelectorAll('[data-save]').forEach(b => b.onclick = () => { if (writeSlot(+b.dataset.save)) { toast('Saved to slot ' + (+b.dataset.save + 1)); endSession(); show('sMain'); } });
    $('ldList').querySelectorAll('[data-load]').forEach(b => b.onclick = () => { A.init(); const sv = readSlot(+b.dataset.load); if (sv) loadSolo(sv); });
    $('ldList').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (confirm('Delete save in slot ' + (+b.dataset.del + 1) + '?')) { localStorage.removeItem(slotKey(+b.dataset.del)); renderLoad(); } });
    if ($('ldHost')) $('ldHost').onclick = () => { A.init(); Net.hostSaved(Net.savedGame()); };
    if ($('ldDl')) $('ldDl').onclick = () => { const ms = Net.savedGame(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(ms)], { type: 'application/json' })); a.download = 'total-siege-' + ms.code + '.json'; a.click(); };
    if ($('ldMpDel')) $('ldMpDel').onclick = () => { if (confirm('Delete the saved online game?')) { localStorage.removeItem('ts_mpsave'); renderLoad(); } };
    if ($('ldFile')) $('ldFile').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(txt => { try { const sv = JSON.parse(txt); if (sv.kind === 'solo') { loadSolo(sv); return; } Net.keepSave(sv); renderLoad(); toast('Save file loaded. Tap HOST.'); } catch (err) { toast('Not a Total Siege save file'); } }); };
    $('ldBack').onclick = () => { if (saving) { show('sMenu'); } else show('sMain'); };
  }
  function openLoad(m) { ldMode = m; renderLoad(); show('sLoad'); }
  $('loadGo').addEventListener('click', () => { A.init(); openLoad('load'); });
  $('mSave').addEventListener('click', () => {
    if (!S) return;
    if (mode === 'solo') { paused = true; openLoad('save'); }
    else if (Net.isHost()) { Net.save(); }
    else toast('Only the host can save an online game');
  });
  $('mQuit').addEventListener('click', () => { Tut.hide(); hideSdAsk(); S = null; if (mode === 'net') Net.leave(); show('sMain'); });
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
      if (m.t === 'welcome') { room = m.room; token = m.token; myId = m.id; localStorage.setItem('ts_tok_' + room, token); history.replaceState(null, '', '?room=' + room); send({ t: 'look', look: (typeof Cosmetics !== 'undefined' ? Cosmetics.look() : {}) }); }
      else if (m.t === 'lobby') { lobby = m; if (!inGame) { renderLobby(); show('sLobby'); } }
      else if (m.t === 'err') { $('mpStatus').textContent = m.msg; toast(m.msg); }
      else if (m.t === 'start') { inGame = true; ticks = []; beginGame(Sim.createGame(m.cfg), m.you, 'net'); }
      else if (m.t === 'snap') { inGame = true; ticks = ticks.filter(t => t.n > m.tick); const st = Sim.deserialize(m.state); if (!S || S.map.id !== st.map.id || S.cfg.seed !== st.cfg.seed) beginGame(st, m.you, 'net'); else { S = st; fogTick = -99; } ME = m.you; }
      else if (m.t === 'tick') { ticks.push(m); lastTickAt = performance.now(); }
      else if (m.t === 'savefile') { keepSave(m.data); }
      else if (m.t === 'saved') { inGame = false; ticks = []; Tut.hide(); hideSdAsk(); S = null; toast('Game saved by ' + (m.by || 'host') + '. Rejoin later with code ' + m.room); if (lobby) { renderLobby(); show('sLobby'); } }
    }
    function pump() {
      let n = 0;
      while (ticks.length && n < 20) { const t = ticks[0]; if (t.n <= S.tick) { ticks.shift(); continue; } if (t.n !== S.tick + 1) { send({ t: 'resync' }); ticks = []; break; } ticks.shift(); Sim.step(S, t.c); n++; if (S.tick % 30 === 0) send({ t: 'hash', n: S.tick, h: Sim.hash(S) }); }
      return Math.min(1, (performance.now() - lastTickAt) / (1000 / Sim.TPS));
    }
    function keepSave(sv) { try { localStorage.setItem('ts_mpsave', JSON.stringify(sv)); toast('Online game saved on this device too (code ' + sv.code + ')'); } catch (e) { toast('Saved on the server, but this device is out of space for a backup'); } }
    function savedGame() { try { const sv = JSON.parse(localStorage.getItem('ts_mpsave') || 'null'); return sv && sv.v === 1 && sv.state ? sv : null; } catch (e) { return null; } }
    function hostSaved(sv) {
      if (!sv) return; const name = $('mpName').value.trim() || localStorage.getItem('ts_name') || sv.hostName || 'Host';
      $('mpStatus').textContent = 'Connecting…'; show('sMp');
      connect(() => send({ t: 'hello', room: sv.code, token: localStorage.getItem('ts_tok_' + sv.code), name, resume: sv }));
    }
    function renderLobby() {
      const L = lobby, me = L.slots.find(s => s.id === myId), host = L.host === myId;
      if (L.resume) return renderResumeLobby(L, me, host);
      $('lbCode').textContent = L.room; $('lbInfo').textContent = `Share code ${L.room} or link ${location.origin + location.pathname}?room=${L.room}. ${host ? 'You are host.' : 'Waiting for host to start.'}`;
      const dlab = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
      $('lbSlots').innerHTML = L.slots.map((s, i) => { const c = Sim.COLORS.find(k => k.id === s.color); const nm = s.kind === 'human' ? (s.name || 'Player') + (s.id === myId ? ' (you)' : '') + (s.online ? '' : ' · offline') : s.kind === 'ai' ? ('AI · ' + (dlab[Sim.normDiff(s.diff)] || 'Medium')) : s.kind === 'open' ? 'Open' : 'Closed'; const extra = host && s.kind === 'ai' ? `<button class="ob" style="min-height:44px" data-aidiff="${i}">${dlab[Sim.normDiff(s.diff)]}</button>` : ''; const tm = s.team || i + 1; const team = (s.kind === 'human' || s.kind === 'ai') ? (host ? ('<span class="tl">Team</span>' + [1,2,3,4,5,6].map(k => `<button class="ob${tm===k?' on':''}" style="min-height:44px;min-width:44px" data-team="${i}" data-tv="${k}">T${k}</button>`).join('')) : `<span class="ty">Team ${tm}</span>`) : ''; const cols = host && s.kind === 'ai' ? Sim.COLORS.map(k => `<button class="sw${k.id===s.color?' on':''}" style="background:${k.c};width:40px;height:40px;min-width:40px" data-aicol="${i}" data-c="${k.id}"></button>`).join('') : ''; return `<div class="slot" style="flex-wrap:wrap"><span class="sw" style="width:26px;height:26px;background:${s.kind === 'closed' ? '#222' : c.c}"></span><span class="nm">${nm}</span><span class="ty">${s.kind === 'human' && L.host === s.id ? 'HOST' : ''}</span>${cols}${team}${extra}${host && s.kind !== 'human' ? `<button class="ob" style="min-height:44px" data-slot="${i}">${s.kind === 'open' ? '+AI' : s.kind === 'ai' ? 'Close' : 'Open'}</button>` : ''}</div>`; }).join('');
      $('lbSlots').querySelectorAll('[data-slot]').forEach(b => b.onclick = () => send({ t: 'slot', i: +b.dataset.slot }));
      $('lbSlots').querySelectorAll('[data-aidiff]').forEach(b => b.onclick = () => send({ t: 'aidiff', i: +b.dataset.aidiff }));
      $('lbSlots').querySelectorAll('[data-team]').forEach(b => b.onclick = () => send({ t: 'team', i: +b.dataset.team, team: +b.dataset.tv }));
      $('lbSlots').querySelectorAll('[data-aicol]').forEach(b => b.onclick = () => send({ t: 'aicolor', i: +b.dataset.aicol, color: b.dataset.c }));
      const taken = L.slots.filter(s => s.kind !== 'closed' && s.kind !== 'open' && s !== me).map(s => s.color);
      $('lbCol').innerHTML = '<span>Your color</span>' + Sim.COLORS.map(c => `<button class="sw${me && c.id === me.color ? ' on' : ''}" style="background:${c.c};${taken.includes(c.id) ? 'opacity:.2' : ''}" data-c="${c.id}"></button>`).join('');
      $('lbCol').querySelectorAll('[data-c]').forEach(b => b.onclick = () => send({ t: 'color', color: b.dataset.c }));
      mapPicker($('lbMaps'), L.map, m => send({ t: 'map', map: m }), !host);
      const sizeEl = $('lbSize');
      if (sizeEl) {
        const cur = L.size || 'medium';
        sizeEl.innerHTML = '<span>Map size</span>' + [['medium', 'Medium'], ['large', 'Large'], ['huge', 'Huge']].map(([v, lab]) => `<button class="ob${cur === v ? ' on' : ''}" style="min-height:44px" data-size="${v}" ${host ? '' : 'disabled'}>${lab}</button>`).join('');
        sizeEl.querySelectorAll('[data-size]').forEach(b => b.onclick = () => { if (host) send({ t: 'size', v: b.dataset.size }); });
      }
      const preEl = $('lbPreset');
      if (preEl) {
        preEl.innerHTML = '<span>Teams</span>' + [['ffa', 'FFA'], ['2v2', '2v2'], ['3v3', '3v3']].map(([v, lab]) => `<button class="ob" style="min-height:44px" data-pre="${v}" ${host ? '' : 'disabled'}>${lab}</button>`).join('');
        preEl.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => { if (host) send({ t: 'preset', v: b.dataset.pre }); });
      }
      const endEl = $('lbEnd');
      if (endEl) {
        const em = L.endMode === 'anni' ? 'anni' : 'commander';
        endEl.innerHTML = '<span>Victory</span>' + [['commander', 'Commander'], ['anni', 'Annihilation']].map(([v, lab]) => `<button class="ob${em === v ? ' on' : ''}" style="min-height:44px" data-end="${v}" ${host ? '' : 'disabled'}>${lab}</button>`).join('');
        endEl.querySelectorAll('[data-end]').forEach(b => b.onclick = () => { if (host) send({ t: 'endmode', v: b.dataset.end }); });
      }
      $('lbStart').style.display = host ? '' : 'none'; $('lbStart').textContent = 'START GAME';
    }
    function renderResumeLobby(L, me, host) {
      $('lbCode').textContent = L.room;
      const waiting = L.slots.filter(s => s.kind === 'reserved').length;
      $('lbInfo').textContent = `Saved game on ${mapName(L.resume.map)} at ${fmtTick(L.resume.tick)}. Players rejoin with code ${L.room} and land back in their own colour. ${waiting ? waiting + ' seat' + (waiting > 1 ? 's' : '') + ' waiting.' : 'Everyone is here.'} ${host ? 'You are host: press RESUME when ready, or hand an empty seat to the AI.' : 'Waiting for the host to resume.'}`;
      $('lbSlots').innerHTML = L.slots.map((s, i) => { const c = Sim.COLORS.find(k => k.id === s.color); const nm = s.kind === 'human' ? (s.name || 'Player') + (s.id === myId ? ' (you)' : '') + (s.online ? '' : ' · offline') : s.kind === 'ai' ? (s.wasHuman ? (s.name || 'Player') + ' · AI takes over' : 'AI Commander') : (s.name || 'Player') + ' · waiting to rejoin'; return `<div class="slot"><span class="sw" style="width:26px;height:26px;background:${c.c};${s.kind === 'reserved' ? 'opacity:.45' : ''}"></span><span class="nm">${nm}</span><span class="ty">${s.kind === 'human' && L.host === s.id ? 'HOST' : ''}</span>${host && s.wasHuman && s.kind !== 'human' ? `<button class="ob" style="min-height:44px" data-slot="${i}">${s.kind === 'reserved' ? 'AI' : 'Wait'}</button>` : ''}</div>`; }).join('');
      $('lbSlots').querySelectorAll('[data-slot]').forEach(b => b.onclick = () => send({ t: 'slot', i: +b.dataset.slot }));
      const free = L.slots.filter(s => s.kind === 'reserved').map(s => s.color);
      $('lbCol').innerHTML = free.length && me ? '<span>Wrong seat? Tap your colour</span>' + free.map(id => { const c = Sim.COLORS.find(k => k.id === id); return `<button class="sw" style="background:${c.c}" data-c="${id}"></button>`; }).join('') : '';
      $('lbCol').querySelectorAll('[data-c]').forEach(b => b.onclick = () => send({ t: 'color', color: b.dataset.c }));
      $('lbMaps').innerHTML = ''; if ($('lbEnd')) $('lbEnd').innerHTML = ''; if ($('lbSize')) $('lbSize').innerHTML = ''; if ($('lbPreset')) $('lbPreset').innerHTML = '';
      $('lbStart').style.display = host ? '' : 'none'; $('lbStart').textContent = 'RESUME GAME';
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
    return { cmd: c => send({ t: 'cmd', c }), pump, leave, join, keepSave, savedGame, hostSaved, save: () => send({ t: 'save' }), rematch: () => send({ t: 'rematch' }), pushLook: () => send({ t: 'look', look: (typeof Cosmetics !== 'undefined' ? Cosmetics.look() : {}) }), isHost: () => !!lobby && lobby.host === myId, get room() { return room; } };
  })();


  function playArmVoice(v) { try { A.init(); if (A.alarm) A.alarm(v); setTimeout(() => { try { A.elimSting && A.elimSting(v); } catch (e) {} }, 1500); } catch (e) {} }
  function drawArmPreview(cv, p) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, k = W / 168;
    const TEAM = '#2b7bff';
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    const ground = (base) => { c.fillStyle = base; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 26; i++) { const x = (i * 53) % W, y = (i * 31) % H; c.fillRect(x, y, 9 * k, 5 * k); } c.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 18; i++) { const x = (i * 37 + 11) % W, y = (i * 47 + 7) % H; c.fillRect(x, y, 7 * k, 6 * k); } };
    const unit = (type, cx, cy, sc, rot) => {
      try {
        if (typeof Render === 'undefined' || !Render.sprite) return;
        const b = Render.sprite(type, TEAM, 'body');
        c.save(); c.translate(cx, cy); c.rotate(rot == null ? -Math.PI / 2 + 0.5 : rot);
        const f = sc / 2;
        c.drawImage(b, -b.width / 2 * f, -b.height / 2 * f, b.width * f, b.height * f);
        try { const art = Render.ART && Render.ART[type]; if (art && art.turret) { const t = Render.sprite(type, TEAM, 'turret'); c.drawImage(t, -t.width / 2 * f, -t.height / 2 * f, t.width * f, t.height * f); } } catch (e) {}
        c.restore();
      } catch (e) {}
    };
    const PAINTS = { desert: ['#c4a15a', '#8d7042'], arctic: ['#e7eef3', '#b9c6ce'], stealth: ['#141414', '#c6a15a'], woodland: ['#3e5c34', '#6d7d3c'] };
    const wash = (x, y, r, id) => { const cols = PAINTS[id]; if (!cols) return; c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.globalAlpha = 0.42; c.fillStyle = cols[0]; c.fillRect(x - r, y - r, r * 2, r * 0.5); c.fillStyle = cols[1]; c.fillRect(x - r, y, r * 2, r * 0.38); c.restore(); };
    if (p.slot === 'paint') {
      ground('#4f5a38');
      const pts = [[0.2, 0.52, 'grunt', 1.15], [0.5, 0.5, 'lancer', 1.0], [0.8, 0.52, 'rivet', 0.85]];
      for (const [fx, fy, t, sc] of pts) { const x = fx * W, y = fy * H; unit(t, x, y, sc * k); wash(x, y, 15 * k * sc / 0.85, p.value); c.strokeStyle = TEAM; c.lineWidth = 2 * k; c.beginPath(); c.arc(x, y, 18 * k * sc / 0.85, 0, 7); c.globalAlpha = .9; c.stroke(); c.globalAlpha = 1; }
    } else if (p.slot === 'skin') {
      ground('#4a5238');
      const x = W * 0.27, y = H * 0.52, r = 24 * k;
      unit('commander', x, y, 1.25 * k);
      const skin = p.value;
      c.strokeStyle = skin === 'chrome' ? '#e7eef4' : skin === 'gold' ? '#e6c35c' : '#5a4030';
      c.lineWidth = (skin === 'scarred' ? 1.6 : 2.2) * k * 1.3; c.setLineDash(skin === 'scarred' ? [4 * k, 3 * k] : []);
      c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.setLineDash([]);
      const fx = W * 0.72, fy = H * 0.54;
      unit('vehfac', fx, fy, 0.5 * k, 0);
      const cx = fx, cy = fy - 4 * k, cs = 1.3 * k;
      c.fillStyle = skin === 'gold' ? '#e6c35c' : skin === 'chrome' ? '#d5dde6' : '#8d5a38';
      c.beginPath(); c.moveTo(cx, cy - 7 * cs); c.lineTo(cx + 6 * cs, cy); c.lineTo(cx, cy + 7 * cs); c.lineTo(cx - 6 * cs, cy); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineWidth = 1.2 * k; c.stroke();
      if (skin === 'chrome') { c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.moveTo(cx - 1 * cs, cy - 5 * cs); c.lineTo(cx + 1.5 * cs, cy - 2 * cs); c.lineTo(cx - 1 * cs, cy + 1 * cs); c.closePath(); c.fill(); }
    } else if (p.slot === 'nuke') {
      ground('#3f4630');
      const x = W / 2, y = H * 0.62, st = p.value;
      const ring = st === 'plasma' ? '90,170,255' : st === 'emp' ? '90,255,140' : '255,150,40';
      const glow = c.createRadialGradient(x, y, 0, x, y, 46 * k);
      glow.addColorStop(0, st === 'plasma' ? 'rgba(220,240,255,1)' : st === 'emp' ? 'rgba(220,255,230,1)' : 'rgba(255,235,170,1)');
      glow.addColorStop(.35, `rgba(${ring},.85)`); glow.addColorStop(1, `rgba(${ring},0)`);
      c.fillStyle = glow; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 3; i++) { c.strokeStyle = `rgba(${ring},${.9 - i * .22})`; c.lineWidth = (3 - i * .6) * k; c.beginPath(); c.ellipse(x, y, (22 + i * 16) * k, (9 + i * 6) * k, 0, 0, 7); c.stroke(); }
      if (st === 'classic') {
        c.fillStyle = 'rgba(90,70,60,.75)'; c.fillRect(x - 7 * k, y - 40 * k, 14 * k, 36 * k);
        const cap = c.createRadialGradient(x, y - 42 * k, 2, x, y - 42 * k, 26 * k); cap.addColorStop(0, '#fff1b0'); cap.addColorStop(.4, '#ff9a2a'); cap.addColorStop(1, 'rgba(120,60,40,.1)');
        c.fillStyle = cap; c.beginPath(); c.ellipse(x, y - 42 * k, 28 * k, 14 * k, 0, 0, 7); c.fill();
      } else if (st === 'emp') {
        c.strokeStyle = 'rgba(170,255,200,.9)'; c.lineWidth = 1.6 * k; c.beginPath();
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .3; let px = x, py = y; c.moveTo(px, py); for (let j = 1; j <= 3; j++) { px = x + Math.cos(a) * j * 14 * k + (j % 2 ? 4 : -4) * k; py = y + Math.sin(a) * j * 6 * k; c.lineTo(px, py); } }
        c.stroke();
      } else {
        c.fillStyle = 'rgba(200,230,255,.95)'; c.beginPath(); c.arc(x, y, 9 * k, 0, 7); c.fill();
      }
    } else if (p.slot === 'trail') {
      ground('#343a2a');
      const col = { crimson: 'rgba(255,42,48,.95)', electric: 'rgba(70,170,255,.95)', emerald: 'rgba(40,230,140,.95)' }[p.value];
      unit('lancer', W * 0.16, H * 0.62, 1.0 * k, -0.3);
      c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      const shots = [[0.3, 0.66, 0.86, 0.3], [0.32, 0.5, 0.9, 0.56]];
      for (const [a, b, d, e] of shots) {
        const x1 = a * W, y1 = b * H, x2 = d * W, y2 = e * H;
        if (p.value === 'electric') {
          c.strokeStyle = col; c.lineWidth = 3 * k; c.beginPath(); c.moveTo(x1, y1);
          for (let i = 1; i < 8; i++) { const t = i / 8; c.lineTo(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + (i % 2 ? -5 : 5) * k); }
          c.lineTo(x2, y2); c.stroke();
        } else { c.strokeStyle = col; c.lineWidth = (p.value === 'emerald' ? 7 : 5) * k; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
        c.strokeStyle = '#fff'; c.lineWidth = 1.6 * k; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
        c.fillStyle = col; c.beginPath(); c.arc(x2, y2, 5 * k, 0, 7); c.fill();
      }
      c.restore();
    } else if (p.slot === 'voice') {
      ground('#23261f');
      const col = { military: '#c9b27a', arcade: '#ff6ad5', scifi: '#6ad8ff' }[p.value] || '#ddd';
      const sx = W * 0.2, sy = H * 0.5;
      c.fillStyle = col; c.fillRect(sx - 12 * k, sy - 5 * k, 7 * k, 10 * k);
      c.beginPath(); c.moveTo(sx - 5 * k, sy - 5 * k); c.lineTo(sx + 4 * k, sy - 13 * k); c.lineTo(sx + 4 * k, sy + 13 * k); c.lineTo(sx - 5 * k, sy + 5 * k); c.closePath(); c.fill();
      c.strokeStyle = col; c.lineWidth = 1.6 * k; for (let i = 1; i <= 2; i++) { c.beginPath(); c.arc(sx + 4 * k, sy, (6 + i * 5) * k, -0.8, 0.8); c.stroke(); }
      c.strokeStyle = col; c.lineWidth = 2 * k; c.beginPath();
      const x0 = W * 0.42, x1 = W * 0.94;
      for (let i = 0; i <= 60; i++) { const t = i / 60, x = x0 + (x1 - x0) * t; let v;
        if (p.value === 'arcade') v = (Math.floor(t * 12) % 2 ? 1 : -1) * (Math.floor(t * 6) % 2 ? .45 : .8);
        else if (p.value === 'scifi') v = Math.sin(t * 40 + t * t * 30) * Math.sin(t * Math.PI) * .85;
        else v = (Math.floor(t * 8) % 2 ? .7 : .15) * Math.sin(t * 70) * (0.6 + 0.4 * Math.sin(t * 9));
        const y = sy + v * 20 * k; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
    } else if (p.slot === 'theme') {
      ground('#5c6840');
      c.fillStyle = '#3f6f9a'; c.beginPath(); c.moveTo(0, H); c.lineTo(0, H * .7); c.quadraticCurveTo(W * .3, H * .55, W * .45, H); c.closePath(); c.fill();
      c.fillStyle = '#2f4a26'; for (const [fx, fy] of [[.62, .25], [.74, .34], [.86, .2], [.7, .72], [.9, .66]]) { c.beginPath(); c.arc(fx * W, fy * H, 7 * k, 0, 7); c.fill(); }
      c.fillStyle = '#8e8a7c'; c.beginPath(); c.arc(W * .5, H * .22, 6 * k, 0, 7); c.fill();
      unit('grunt', W * .4, H * .45, 0.95 * k); unit('rivet', W * .58, H * .62, 0.75 * k);
      const th = p.value;
      if (th === 'tundra') { c.fillStyle = 'rgba(170,205,235,.24)'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(240,248,255,.85)'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc((i * 41) % W, (i * 29 + 5) % H, 1.6 * k, 0, 7); c.fill(); } }
      else if (th === 'volcanic') { c.fillStyle = 'rgba(90,24,10,.30)'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(40,36,34,.55)'; for (let i = 0; i < 10; i++) { c.beginPath(); c.arc((i * 47 + 9) % W, (i * 23 + 3) % H, 2.4 * k, 0, 7); c.fill(); } }
      else if (th === 'canyon') { c.fillStyle = 'rgba(140,60,24,.22)'; c.fillRect(0, 0, W, H); }
      else if (th === 'night') { c.fillStyle = 'rgba(2,4,16,.52)'; c.fillRect(0, 0, W, H); c.save(); c.globalCompositeOperation = 'lighter'; for (const [fx, fy] of [[.4, .45], [.58, .62]]) { const g = c.createRadialGradient(fx * W, fy * H, 0, fx * W, fy * H, 18 * k); g.addColorStop(0, 'rgba(255,220,150,.45)'); g.addColorStop(1, 'rgba(255,220,150,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); } c.restore(); }
    }
  }
  let armFrom = 'sMain', armSku = null;
  function renderArmory() {
    if (typeof Cosmetics === 'undefined') return;
    const list = $('armList'); if (!list) return;
    const owned = id => Cosmetics.owns(id);
    const eq = Cosmetics.look();
    list.innerHTML = Cosmetics.packs().map(p => {
      const on = eq[p.slot] === p.value || (p.slot === 'skin' && eq.skin === p.value);
      const own = owned(p.id);
      const lab = own ? (on ? 'EQUIPPED' : 'EQUIP') : ('PURCHASE<small>$' + p.price.toFixed(2) + '</small>');
      const play = p.slot === 'voice' ? `<button class="ob armplay" type="button" data-play="${p.value}" aria-label="Play ${p.name} sound">▶</button>` : '';
      return `<div class="armcard" role="button" tabindex="0" data-sku="${p.id}"><canvas class="armprev" width="168" height="120" data-prev="${p.id}" aria-hidden="true"></canvas><span class="armtxt"><b>${p.name}</b><small>${p.kind} · ${p.blurb}</small></span>${play}<span class="ob${own ? (on ? ' on' : '') : ' buy go'}">${lab}</span></div>`;
    }).join('');
    list.querySelectorAll('[data-sku]').forEach(b => {
      b.onclick = e => { if (e.target.closest('[data-play]')) return; openArmItem(b.dataset.sku); };
      b.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === b) { e.preventDefault(); openArmItem(b.dataset.sku); } };
    });
    list.querySelectorAll('[data-play]').forEach(b => b.onclick = e => { e.stopPropagation(); playArmVoice(b.dataset.play); });
    list.querySelectorAll('[data-prev]').forEach(cv => { const p = Cosmetics.packs().find(x => x.id === cv.dataset.prev); if (p) drawArmPreview(cv, p); });
    const check = $('armCheck'); if (check) check.hidden = true;
    if (list) list.hidden = false;
  }
  function openArmItem(sku) {
    const p = Cosmetics.packs().find(x => x.id === sku); if (!p) return;
    armSku = sku;
    if (Cosmetics.owns(sku)) {
      Cosmetics.equip(sku);
      if (Net.pushLook) Net.pushLook();
      toast(p.name + ' equipped');
      renderArmory();
      return;
    }
    $('armList').hidden = true;
    $('armCheck').hidden = false;
    { const sc = $('sArmory'); if (sc) sc.scrollTop = 0; }
    $('armItem').textContent = p.name;
    $('armPrice').textContent = '$' + p.price.toFixed(2);
    $('armBlurb').textContent = p.blurb;
    $('armCode').value = '';
    $('armBuy').textContent = 'PURCHASE · $' + p.price.toFixed(2);
    if ($('armPrev')) drawArmPreview($('armPrev'), p);
    if ($('armPlay')) { $('armPlay').hidden = p.slot !== 'voice'; $('armPlay').onclick = () => playArmVoice(p.value); }
    setArmCodeOpen(false);
  }
  function setArmCodeOpen(open) {
    const row = $('armCodeRow'), t = $('armCodeToggle'); if (!row || !t) return;
    row.hidden = !open; t.setAttribute('aria-expanded', open ? 'true' : 'false');
    t.textContent = open ? 'Hide code' : 'Have a code?';
    if (open) $('armCode').focus();
  }
  function applyArmCode() {
    const code = ($('armCode').value || '').trim();
    if (!code) { toast('Enter a code'); return; }
    const res = Cosmetics.redeem(code);
    if (res.ok) { if (armSku) Cosmetics.equip(armSku); if (Net.pushLook) Net.pushLook(); toast('Code accepted'); closeArmItem(); return; }
    toast('Code not recognized');
  }
  if ($('armCodeToggle')) $('armCodeToggle').addEventListener('click', () => setArmCodeOpen($('armCodeRow').hidden));
  if ($('armApply')) $('armApply').addEventListener('click', applyArmCode);
  if ($('armCode')) $('armCode').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyArmCode(); } });
  function closeArmItem() { armSku = null; if ($('armCheck')) $('armCheck').hidden = true; if ($('armList')) $('armList').hidden = false; renderArmory(); }
  if ($('armBuy')) $('armBuy').addEventListener('click', () => {
    A.init();
    if (!armSku) return;
    Cosmetics.purchase(armSku).then(res => {
      if (res && res.ok) { Cosmetics.equip(armSku); if (Net.pushLook) Net.pushLook(); toast('Purchased'); closeArmItem(); }
      else toast('Checkout did not complete');
    });
  });
  if ($('armBackItem')) $('armBackItem').addEventListener('click', closeArmItem);
  if ($('armBack')) $('armBack').addEventListener('click', () => { closeArmItem(); show(armFrom === 'menu' ? 'sMenu' : 'sMain'); });
  document.querySelector('[data-go="sArmory"]') && document.querySelector('[data-go="sArmory"]').addEventListener('click', () => { armFrom = 'sMain'; renderArmory(); });
  if ($('mArmory')) $('mArmory').addEventListener('click', () => { A.init(); armFrom = 'menu'; renderArmory(); show('sArmory'); });

  const Tut = (() => {
    const T = typeof Tutorial !== 'undefined' ? Tutorial : null;
    let on = false, step = 0, fought = false, reclaimed = false;
    function render() {
      const el = $('tut'); if (!el) return;
      if (!on || !T) { el.classList.remove('show'); return; }
      const s = T.STEPS[step], last = step >= T.STEPS.length - 1;
      $('tutStep').textContent = last ? 'Tips' : 'Step ' + (step + 1) + ' of ' + (T.STEPS.length - 1);
      $('tutTitle').textContent = s.title;
      $('tutBody').textContent = s.body;
      $('tutNext').textContent = last ? 'DONE' : 'NEXT';
      el.classList.add('show');
    }
    function start() { on = true; step = 0; fought = false; reclaimed = false; render(); }
    function hide() { on = false; const el = $('tut'); if (el) el.classList.remove('show'); }
    function advance() {
      if (!on || !T) return;
      if (step >= T.STEPS.length - 1) { hide(); return; }
      step++; render();
    }
    function tick() {
      if (!on || !T || !S) return;
      const s = T.STEPS[step];
      if (!s || s.id === 'tips') return;
      if (T.check(step, { S, me: ME, sel, fought, reclaimed })) advance();
    }
    function note(c) {
      if (!c) return;
      if (c.t === 'attack' || (c.t === 'move' && c.am) || c.t === 'amove') fought = true;
      if (c.t === 'reclaim') reclaimed = true;
    }
    $('tutSkip').addEventListener('click', hide);
    $('tutNext').addEventListener('click', advance);
    return { start, hide, tick, note, get step() { return step; }, get on() { return on; } };
  })();

  function spawnPractice(state) {
    const add = (type, owner, x, y) => {
      const d = D[type];
      const e = { id: state.nextId++, type, owner, kind: d.kind, cls: d.cls, x, y, px: x, py: y, r: d.r, hp: d.hp, maxhp: d.hp, hd: 0, aim: 0,
        cds: d.weapons.map(() => 0), order: null, path: null, done: true, prog: 1, nano: 0, dead: false };
      if (d.carry) e.cargo = 0;
      state.ents.push(e); state.byId.set(e.id, e); return e;
    };
    const a = state.players[0], b = state.players[1];
    const dx = b.sx - a.sx, dy = b.sy - a.sy, L = Math.hypot(dx, dy) || 1;
    const x = a.sx + dx / L * 420, y = a.sy + dy / L * 420;
    const hd = Math.atan2(-dy, -dx);
    for (const [ox, oy] of [[0, 0], [50, -30], [-46, 22]]) { const u = add('grunt', 1, x + ox, y + oy); u.hd = u.aim = hd; }
  }
  function startTutorial() {
    A.init();
    const players = [{ color: 'blue', name: 'You' }, { color: 'red', ai: true, passive: true, name: 'Training Drone' }];
    const state = Sim.createGame({ map: 'training', seed: 1, practice: 1, players });
    spawnPractice(state);
    beginGame(state, 0, 'solo');
  }
  $('tutGo').addEventListener('click', startTutorial);
  // ---------- Field Guide (in-game only: ☰ menu + (i) on a single selected type) ----------
  const CodexAPI = typeof Codex !== 'undefined' ? Codex : null;
  let guideFrom = 'menu', guideGroup = 'units', guideCat = '', guideQ = '', guideOpen = null, guideEntries = null;
  const esc = x => String(x).replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
  const fmtN = n => { const a = Math.abs(n); if (a >= 100) return String(Math.round(n)); if (Number.isInteger(n)) return String(n); return String(Math.round(n * 10) / 10); };
  const fmtTime = bt => { const s = bt / Sim.TPS; if (s >= 60) return Math.floor(s / 60) + 'm ' + Math.round(s % 60) + 's'; return fmtN(s) + 's'; };
  // build-time in seconds at the worker rate of the thing that actually trains/builds it (factory W, or a typical builder W)
  function buildSeconds(e) {
    let w = 0;
    if (e.builtBy.list.length && D[e.builtBy.list[0].id] && D[e.builtBy.list[0].id].makes) w = D[e.builtBy.list[0].id].W;
    else if (e.kind === 'building') w = D.commander.W;
    return w ? e.bt / w : e.bt / Sim.TPS;
  }
  function guideColor() { try { return S && S.players[ME] ? myColor(ME) : Sim.COLORS[3].c; } catch (err) { return '#3a72d8'; } }
  function renderGuide(scrollTo) {
    if (!CodexAPI) return;
    if (!guideEntries) guideEntries = CodexAPI.all();
    const g = guideGroup;
    const cats = Object.values(CodexAPI.CATS).filter(c => c.group === g);
    $('gGroups').innerHTML = [['units', 'Units'], ['buildings', 'Buildings']].map(([id, lab]) => `<button class="ob${g === id ? ' on' : ''}" data-g="${id}">${lab}</button>`).join('');
    $('gCats').innerHTML = `<button class="ob${!guideCat ? ' on' : ''}" data-c="">All</button>` + cats.map(c => `<button class="ob${guideCat === c.id ? ' on' : ''}" data-c="${c.id}">${esc(c.label)}</button>`).join('');
    const q = guideQ.trim().toLowerCase();
    const rows = guideEntries.filter(e => {
      if (e.group !== g) return false;
      if (guideCat && e.cat !== guideCat) return false;
      if (!q) return true;
      const blob = [e.name, e.role, e.desc, e.catLabel, e.classLabel, e.id, e.abilities.map(a => a.label).join(' '), e.makes.join(' ')].join(' ').toLowerCase();
      return blob.includes(q);
    });
    const col = guideColor();
    $('gList').innerHTML = rows.length ? rows.map(e => {
      const on = guideOpen === e.id ? ' on' : '';
      const wpn = e.weapons.map(w => `${esc(w.name)} ${w.dmg} dmg · range ${w.range} · every ${fmtN(w.interval)}s${w.aoe ? ' · blast ' + w.aoe : ''}${w.home ? ' · homing' : ''}`).join('<br>');
      const stats = [];
      stats.push(`<span>Cost <b>${e.costM}m / ${e.costE}e</b></span>`);
      if (e.cls !== 'cmdr') stats.push(`<span>Build time <b>${fmtN(buildSeconds(e))}s</b></span>`);
      stats.push(`<span>HP <b>${e.hp}</b></span>`);
      if (e.speed) stats.push(`<span>Speed <b>${fmtN(e.speedPerSec)}/s</b></span>`);
      stats.push(`<span>Sight <b>${e.sight}</b></span>`);
      if (e.range) stats.push(`<span>Range <b>${e.range}</b></span>`);
      if (e.radar) stats.push(`<span>Radar <b>${e.radar}</b></span>`);
      if (e.sonar) stats.push(`<span>Sonar <b>${e.sonar}</b></span>`);
      if (e.jam) stats.push(`<span>Jam radius <b>${e.jam}</b></span>`);
      if (e.worker) stats.push(`<span>Build power <b>${e.worker}</b></span>`);
      if (e.fp) stats.push(`<span>Footprint <b>${e.fp}×${e.fp}</b></span>`);
      if (e.stock) stats.push(`<span>Stock <b>${e.stock.max} × ${e.stock.costM}m / ${e.stock.costE}e</b> (${fmtN(e.stock.bt / Sim.STOCK_W)}s each)</span>`);
      const makes = e.makes.length ? `<p><b>Trains</b> ${e.makes.map(id => esc((D[id] || {}).name || id)).join(', ')}</p>` : '';
      const vsS = e.vs.strong.length ? `<div class="gvs"><b>Strong against</b> ${e.vs.strong.map(esc).join('; ')}</div>` : '';
      const vsW = e.vs.weak.length ? `<div class="gvs"><b>Weak against</b> ${e.vs.weak.map(esc).join('; ')}</div>` : '';
      return `<button class="gcard${on}" data-id="${e.id}" type="button"><img alt="" src="${icon(e.id, col)}"><div class="gn">${esc(e.name)}</div><div class="gm">${esc(e.catLabel)}${e.role ? ' · ' + esc(e.role) : ''} · ${e.costM}m / ${e.costE}e</div><div class="gdet"><p>${esc(e.desc)}</p><div class="gabil">${e.abilities.map(a => `<i>${esc(a.label)}</i>`).join('')}</div><div class="gstats">${stats.join('')}</div>${wpn ? `<p><b>Weapon</b><br>${wpn}</p>` : ''}${makes}<p>${esc(e.builtBy.text)}</p>${vsS}${vsW}<p style="opacity:.55;font-size:11px;margin:8px 0 0">Every unit and building can self-destruct (SELF-D or Ctrl+D).</p></div></button>`;
    }).join('') : `<div class="sub" style="font-size:12px">Nothing matches that search.</div>`;
    $('gGroups').querySelectorAll('[data-g]').forEach(b => b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); guideGroup = b.dataset.g; guideCat = ''; guideOpen = null; renderGuide(); });
    $('gCats').querySelectorAll('[data-c]').forEach(b => b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); guideCat = b.dataset.c; guideOpen = null; renderGuide(); });
    $('gList').querySelectorAll('.gcard').forEach(b => b.onclick = () => { guideOpen = guideOpen === b.dataset.id ? null : b.dataset.id; renderGuide(guideOpen); });
    if (scrollTo) {
      const el = $('gList').querySelector('.gcard.on');
      if (el) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'instant' }), 30);
    }
  }
  function openGuide(opts) {
    opts = opts || {};
    guideFrom = opts.from || 'menu';
    if (mode === 'solo') paused = true;
    guideEntries = CodexAPI ? CodexAPI.all() : [];
    const typ = opts.type;
    if (typ && CodexAPI) {
      const e = CodexAPI.entry(typ);
      if (e) { guideGroup = e.group; guideCat = ''; guideOpen = typ; guideQ = ''; $('gSearch').value = ''; }
    } else if (!opts.keep) { guideOpen = null; }
    renderGuide(typ || null);
    show('sGuide');
  }
  function closeGuide() {
    if (guideFrom === 'menu') show('sMenu');
    else { if (mode === 'solo') paused = false; show(null); }
  }
  $('gSearch').addEventListener('input', ev => { guideQ = ev.target.value; guideOpen = null; renderGuide(); });
  $('gBack').addEventListener('click', closeGuide);
  $('mGuide').addEventListener('click', () => { A.init(); openGuide({ from: 'menu' }); });
  $('sel').addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b || !S) return;
    const a = b.dataset.a, es = selEnts(); if (!es.length) return;
    A.init(); A.ui('click');
    if (a === 'guide') {
      const typ = es[0].type; if (!es.every(e => e.type === typ)) return;
      openGuide({ from: 'sel', type: typ }); return;
    }
    if (a === 'stancepop') { toggleStancePop(); return; }
    if (a === 'repeat') {
      const facts = es.filter(e => e.kind === 'building' && e.done && D[e.type].makes);
      if (facts.length) send({ t: 'repeat', ids: facts.map(f => f.id), on: facts.every(f => f.rep) ? 0 : 1 });
    }
    sideSig = ''; botSig = '';
  });

  function closeStance() {
    const el = $('stancePop'); if (!el) return;
    el.classList.remove('show'); el.innerHTML = '';
  }
  function renderStancePop() {
    const el = $('stancePop'); if (!el || !S) return;
    const es = selEnts();
    if (!es.length) { closeStance(); return; }
    const fireN = ['Hold Fire', 'Return Fire', 'Fire at Will'], moveN = ['Hold Position', 'Maneuver', 'Roam'], formN = ['Box', 'Line', 'Wedge', 'Column'];
    const fire = es[0].fire == null ? 2 : es[0].fire, stance = es[0].stance == null ? 1 : es[0].stance;
    const facts = es.filter(x => x.kind === 'building' && x.done && D[x.type].makes);
    const form = facts.length && es.every(x => x.kind !== 'unit') ? (facts[0].form == null ? 0 : facts[0].form) : ((S.players[ME] && S.players[ME].form) || 0);
    const armed = es.some(x => D[x.type].weapons.length || D[x.type].kamikaze), mobile = es.some(x => x.kind === 'unit');
    if (!armed && !mobile && !facts.length) { closeStance(); return; }
    let h = '<div class="stp-card"><div class="stp-hd"><b>Stance</b><button class="ob" data-a="stanceclose">Done</button></div>';
    const row = (lab, act, names, cur) => {
      h += `<div class="stp-lab">${lab}</div><div class="stp-row">`;
      names.forEach((n, i) => { h += `<button class="ob${i === cur ? ' on' : ''}" data-a="${act}" data-v="${i}">${n}</button>`; });
      h += '</div>';
    };
    if (armed) row('Fire', 'fire', fireN, fire);
    if (mobile) row('Move', 'stance', moveN, stance);
    if (mobile || facts.length) row('Formation', 'form', formN, form);
    h += '</div>';
    el.innerHTML = h;
    el.classList.add('show');
  }
  function toggleStancePop() {
    const el = $('stancePop'); if (!el) return;
    if (el.classList.contains('show')) closeStance();
    else { syncHud(); renderStancePop(); }
  }
  $('stancePop').addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b || !S) return;
    const a = b.dataset.a, es = selEnts();
    A.init(); A.ui('click');
    if (a === 'stanceclose') { closeStance(); return; }
    const v = b.dataset.v != null ? +b.dataset.v : null;
    if (a === 'fire' && v != null) send({ t: 'fire', ids: es.filter(e => D[e.type].weapons.length || D[e.type].kamikaze).map(e => e.id), v });
    if (a === 'stance' && v != null) send({ t: 'stance', ids: es.filter(e => e.kind === 'unit').map(e => e.id), v });
    if (a === 'form' && v != null) {
      const ids = es.filter(e => e.kind === 'unit' || (e.kind === 'building' && D[e.type].makes)).map(e => e.id);
      send({ t: 'form', v, ids });
    }
    sideSig = ''; botSig = '';
    renderStancePop();
  });
  addEventListener('pointerdown', ev => {
    const el = $('stancePop');
    if (!el || !el.classList.contains('show')) return;
    if (el.contains(ev.target) || (ev.target.closest && ev.target.closest('[data-a=stancepop]'))) return;
    closeStance();
  });

  function renderHelp() {
    const esc = x => String(x).replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
    const H = (typeof Tutorial !== 'undefined' && Tutorial.HELP) || [];
    $('helpBody').innerHTML = H.map(([cat, rows]) => `<section class="hcat"><h3>${esc(cat.toUpperCase())}</h3>${rows.map(([a, ph, lp]) => `<div class="hrow"><b>${esc(a)}</b><span class="ph">${esc(ph)}</span><span class="lp">${esc(lp === 'Same' ? ph : lp)}</span></div>`).join('')}</section>`).join('');
  }
  renderHelp();

  function startLoop() { if (loopOn) return; loopOn = true; lastT = performance.now(); rafId = requestAnimationFrame(frame); }
  resize(); startLoop();

  const rq = new URLSearchParams(location.search).get('room');
  if (rq) { show('sMp'); $('mpCode').value = rq; } else show('sMain');
  window.__ts = { state: () => S, cam: () => cam, clampCam, sel: ids => selectIds(ids), send, solo: (o) => { Object.assign(solo, o || {}); if (o && o.n) renderSolo(); if (o && o.go !== false) $('soloGo').click(); }, setSolo: (o) => { Object.assign(solo, o || {}); if (o && o.color) { if (!solo.colors) solo.colors = Sim.COLORS.map(c => c.id); solo.colors[0] = o.color; solo.color = o.color; } renderSolo(); }, getSolo: () => JSON.parse(JSON.stringify(solo)), net: Net, show, me: () => ME, place: () => place, tutorial: Tut, startTutorial, fog: () => FOG, saveData: () => soloSaveData(), loadSolo, openLoad, writeSlot, readSlot, openGuide, paused: () => paused, play, zMin, defaultZoom, applySavedCam, syncViewport, toggleSelPick, closeSelPick, selPickOn: () => selPickOn, selected: () => sel.slice(), touchUI, loopOn: () => loopOn, rafId: () => rafId, cacheStats: () => Render.cacheStats && Render.cacheStats(), endSession, syncFog };
})();

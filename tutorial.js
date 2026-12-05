'use strict';
/* Total Siege - guided practice tutorial. Deterministic step checks (no DOM). */
(function (root) {
  const FACS = ['vehfac', 'botlab', 'airplant', 'hoverplant'];
  const STEPS = [
    { id: 'move', title: 'Move your Commander', body: 'Your Commander starts selected. Tap or click the ground to move it. Drag to pan the map, and pinch or scroll the wheel to zoom.' },
    { id: 'mex', title: 'Build a Metal Extractor', body: 'With the Commander selected, open Metal Extractor in the build menu and place it on a metal deposit — the dark patch with ore near your start. That is your metal income.' },
    { id: 'energy', title: 'Power your base', body: 'Build a Solar Collector or a Wind Turbine. The top bars are Metal (silver) and Energy (gold). Green numbers are income; red is what you are spending. If energy hits zero, building and firing slow to a crawl.' },
    { id: 'factory', title: 'Build a factory', body: 'Build a Vehicle Factory or a Bot Lab near your Commander. Factories are where your army is trained.' },
    { id: 'queue', title: 'Train and assist', body: 'Select the finished factory and queue a few units (tap Dart or Grunt several times). Then select your Commander and tap the factory to assist — two workers finish units much faster.' },
    { id: 'fight', title: 'Attack', body: 'Tap ARMY, or drag a box around your units. Then tap FIGHT and tap toward the red units, or just tap an enemy to attack.' },
    { id: 'reclaim', title: 'Reclaim a wreck', body: 'Wrecks hold leftover metal. Select your Commander, tap RECLAIM, then tap a wreck — there is one just beside your start. On a laptop you can also right-click a wreck.' },
    { id: 'tips', title: 'You are ready', body: 'A few extra tips:\n• PATROL — combat units fight along a route; builders repair and reclaim as they go.\n• QUEUE (or hold Shift) — stack move and build orders.\n• On a laptop: S stop, A attack-move, P patrol, R reclaim, C commander, Ctrl+D self-destruct, wheel to zoom, right-click to move.\n• Boxed in? Reclaim your own buildings, or SELF-D a unit to blow it up after 5 seconds.\n\nTry a Skirmish when you are ready, or stay and practice here.' }
  ];
  function owns(S, me, pred) { return S.ents.some(e => e.owner === me && !e.dead && pred(e)); }
  function check(i, ctx) {
    const S = ctx.S, me = ctx.me, sel = ctx.sel || [];
    if (!S) return false;
    if (i === 0) {
      const c = S.ents.find(e => e.owner === me && e.type === 'commander' && !e.dead);
      if (!c) return false;
      const pl = S.players[me], moved = Math.hypot(c.x - pl.sx, c.y - pl.sy) > 28 || (c.order && (c.order.t === 'move' || c.order.t === 'amove'));
      return sel.includes(c.id) && !!moved;
    }
    if (i === 1) return owns(S, me, e => e.type === 'extractor');
    if (i === 2) return owns(S, me, e => e.type === 'solar' || e.type === 'wind');
    if (i === 3) return owns(S, me, e => FACS.includes(e.type));
    if (i === 4) {
      const queued = owns(S, me, e => e.done && e.queue && e.queue.length >= 2);
      const assist = owns(S, me, e => e.order && e.order.t === 'build' && e.order.g);
      return queued && assist;
    }
    if (i === 5) {
      return !!ctx.fought || owns(S, me, e => e.kind === 'unit' && e.type !== 'commander' && e.order && (e.order.t === 'attack' || e.order.t === 'amove' || (e.order.t === 'move' && e.order.am)));
    }
    if (i === 6) return !!ctx.reclaimed || owns(S, me, e => e.order && e.order.t === 'reclaim');
    return false;
  }
  const api = { STEPS, check, FACS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Tutorial = api;
})(typeof self !== 'undefined' ? self : this);

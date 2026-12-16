'use strict';
/* Total Siege - guided practice tutorial. Deterministic step checks (no DOM). */
(function (root) {
  const FACS = ['vehfac', 'botlab', 'airplant', 'hoverplant'];
  const STEPS = [
    { id: 'move', title: 'Move your Commander', body: 'Your Commander starts selected. Tap or click the ground to move it. Drag one finger to pan the map (two fingers also pan), and pinch or scroll the wheel to zoom.' },
    { id: 'mex', title: 'Build a Metal Extractor', body: 'With the Commander selected, open Metal Extractor in the build menu and place it on a metal deposit — the dark patch with ore near your start. That is your metal income.' },
    { id: 'energy', title: 'Power your base', body: 'Build a Solar Collector or a Wind Turbine. The top bars are Metal (silver) and Energy (gold). Green numbers are income; red is what you are spending. If energy hits zero, building and firing slow to a crawl.' },
    { id: 'factory', title: 'Build a factory', body: 'Build a Vehicle Factory or a Bot Lab near your Commander. Factories are where your army is trained.' },
    { id: 'queue', title: 'Train and assist', body: 'Select the finished factory and queue a few units (tap Light Scout Car or Light Laser Bot several times). New units roll out of the factory and line up in formation; tap RALLY and then the map to send them somewhere else. Then select your Commander and tap the factory to assist — two workers finish units much faster.' },
    { id: 'fight', title: 'Attack', body: 'Tap ARMY to grab land combat units (vehicles and bots, not aircraft, and not builders or ships), or tap SELECT and pick a group. Drag a box to grab the same ground units. FIGHTERS, AIR, and BUILDERS are separate buttons above the command bar. On a laptop, F selects fighters, G selects air, and B selects builders. Then tap FIGHT and tap toward the red units, or just tap an enemy to attack.' },
    { id: 'reclaim', title: 'Reclaim a wreck', body: 'Wrecks hold leftover metal. Select your Commander, tap RECLAIM, then tap a wreck — there is one just beside your start. On a laptop you can also right-click a wreck.' },
    { id: 'tips', title: 'You are ready', body: 'A few extra tips:\n• PATROL — combat units fight along a route; builders repair and reclaim as they go.\n• QUEUE (or hold Shift) — stack move and build orders.\n• SELECT — on a phone, turn it on to drag a selection box; two fingers still pan and pinch zooms.\n• RALLY — pick a factory, tap RALLY, then tap the map (laptop: right-click the map).\n• Menu ☰ → SAVE & EXIT keeps your game; CONTINUE / LOAD on the title screen brings it back.\n• Menu ☰ → FIELD GUIDE lists every unit and building with real stats. With one type selected, tap (i) on the selection panel.\n• On a laptop: S stop, A attack-move, P patrol, R reclaim, F fighters, G air, B builders, C commander, Space jumps to the last attack alert, Ctrl+D self-destruct, wheel to zoom, right-click to move.\n• Boxed in? Reclaim your own buildings, or DESTRUCT a unit to blow it up after 5 seconds.\n\nFull controls are under HOW TO PLAY on the title screen. Try a Skirmish when you are ready, or stay and practice here.' }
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
  // How to Play reference: [category, [[action, phone way, laptop way], ...]]
  const HELP = [
    ['Camera & Moving', [
      ['All controls', 'SETTINGS (title screen or ☰ menu), then CONTROLS', 'Press ? or open SETTINGS, then CONTROLS'],
      ['Pan the map', 'Drag one finger (two fingers while Box is on)', 'Arrow keys, right-drag or middle-drag, or Option/Alt + drag. Edge scrolling can be turned on in SETTINGS'],
      ['Zoom', 'Pinch, or the + and − buttons on the right. ⤢ shows the whole map', 'Mouse wheel, trackpad pinch or two-finger scroll, + / − keys, or the buttons. Z shows the whole map'],
      ['Jump somewhere', 'Tap or drag on the minimap. Press and hold it to send your selected units there', 'Click or drag on the minimap. Right-click (or Ctrl+click) it to send your selected units there'],
      ['Find your Commander', 'Tap CMDR', 'Press C'],
      ['Move units', 'Select them, then tap the ground', 'Select them, then right-click the ground'],
      ['Explored ground', 'Once you have seen a place, it stays fully visible. Only unexplored ground is black. Enemy units still hide until you can see them again', 'Same']]],

    ['Selecting', [
      ['Pick one unit or building', 'Tap it', 'Click it'],
      ['Box-select a group', 'Tap SELECT, then the Box chip, then drag a box. It grabs every combat unit inside: ground, air and naval. Builders only if nothing else is in the box. Drag pans again when Box is off', 'Left-drag a box. Same rule: all combat units, ground, air and naval'],
      ['Groups and types', 'Tap SELECT: one row of chips with counts (Army, Air, Fighters, Builders and any Vehicles, Bots, Hover or Naval you have), then a row of your unit types. Aircraft stay under AIR and are not mixed into Vehicles or Bots. Tap outside to close. Hold SELECT to grab the land army', 'Same chips, or F, G and B'],
      ['Fighters, air, and builders', 'Tap the chips above the command bar (they show counts and hide when empty). Fighters are the anti-air aircraft. Air is every aircraft. Builders are construction units', 'Same chips, or press F, G, and B'],
      ['Land combat army (quick)', 'Tap ARMY, or hold SELECT — vehicles and bots only, not builders, aircraft, or ships', 'Tap ARMY'],
      ['Jump to an attack', 'Tap BASE UNDER ATTACK or UNIT UNDER ATTACK', 'Press Space, or tap the banner'],
      ['Control groups', 'Not on phone: use ARMY or SELECT', 'Cmd/Ctrl + 1-9 sets a group, 1-9 picks it, double-tap the number to jump there'],
      ['Cancel an order mode', 'Tap the lit button again', 'Esc or right-click']]],
    ['Building', [
      ['Place a building', 'Select a builder, tap a build card, then tap the map', 'Select a builder, click a build card, then click the map'],
      ['Metal Extractors', 'Place on the dark ore patches (anywhere on Riveted Heights)', 'Same'],
      ['Help build or repair', 'With a builder selected, tap the unfinished or damaged building', 'Select a builder, then click the building'],
      ['Queue several jobs', 'Tap QUEUE, then place one after another', 'Hold Shift while placing']]],
    ['Economy', [
      ['Read the top bars', 'Silver = Metal, gold = Energy; green is income, red is spending', 'Same'],
      ['More metal', 'Extractors on deposits, Metal Converters, reclaim wrecks and trees', 'Same'],
      ['More energy', 'Solar, Wind, Tidal (water) or Geothermal (vents)', 'Same'],
      ['Out of energy?', 'Building and firing slow down: build power first', 'Same']]],
    ['Combat Orders', [
      ['Attack a target', 'Tap an enemy', 'Right-click an enemy'],
      ['Attack-move', 'Tap FIGHT, then tap a spot', 'Press A, then click a spot'],
      ['Patrol', 'Tap PATROL, then tap a spot', 'Press P, then click a spot'],
      ['Stop', 'Tap STOP', 'Press S'],
      ['Assist or escort', 'Tap ASSIST, then a friendly unit or building. Any unit can escort any friendly — infantry, tanks, artillery, ships, scouts, fighters, bombers, gunships, transports, and builders. Escorts follow in formation (aircraft circle overhead) and defend the target, then return; unarmed units just stay close, and builders also help construct or a factory. Tap ASSIST then CMDR to escort your Commander. Tapping an unfinished building with a builder selected does this automatically', 'Same, or right-click a friendly'],
      ['Capture an enemy', 'Select your Commander, tap CAPTURE, then tap an enemy unit or building. The Commander walks in close and channels a beam until it switches sides, keeping its current health. Bigger or more expensive targets take longer and drain energy. Progress pauses out of range and slowly fades if you order the Commander away. Enemy commanders cannot be captured', 'Same'],
      ['Overload blast', 'Select your Commander, tap OVERLOAD, then tap an enemy or a spot. The Commander closes to short range and fires a high-energy blast that hits very hard, at a large energy cost', 'Same'],
      ['Cloak the Commander', 'Select your Commander and tap CLOAK. It stays hidden from enemies while energy lasts, and decloaks if energy runs out or if it fires, builds, captures, or reclaims', 'Same'],
      ['Deselect', 'Tap CLEAR', 'Tap CLEAR or click empty ground'],
      ['Pause (skirmish)', 'Tap PAUSE', 'Tap PAUSE'],
      ['Stance', 'On the selection panel, tap STANCE to open Fire, Move, and Formation. Pick an option, then Done or tap outside to close', 'Same'],
      ['Fire and move', 'Hold Fire, Return Fire, or Fire at Will; and Hold, Maneuver, or Roam. Hold stays put when shooting; Roam chases', 'Same'],
      ['Formations', 'In STANCE, pick Box, Line, Wedge, or Column. Selected units form up right away, and the next move, fight, or patrol uses that shape. Factories remember the formation and line new units up at the rally point', 'Same']]],
    ['Factories & Rally', [
      ['Train units', 'Select a factory, tap a unit card (tap again to add more)', 'Select a factory, click a unit card'],
      ['Cancel a building', 'Tap the same item again, or ✕ CANCEL, or CLEAR', 'Same, or right-click / Esc'],
      ['Remove from the factory queue', 'Tap the count or − to remove one; hold the card to clear that type. Metal and energy already spent on the unit in progress come back', 'Same'],
      ['Where new units go', 'They exit on the open side and line up in a tidy formation', 'Same'],
      ['Set a rally point', 'Select the factory, tap RALLY, then tap the map', 'Select the factory, right-click the map'],
      ['Speed up a factory', 'Select a builder, then tap the factory to assist', 'Select a builder, then click the factory'],
      ['Repeat the queue', 'Select a factory and tap REPEAT. Each finished unit is added back to the end of the queue', 'Same'],
      ['Advanced factories', 'Advanced builders can place Advanced Vehicle Works, Bot Lab, Aircraft Plant, Hover Plant, and Shipyard, which train a stronger second-tier roster', 'Same']]],
    ['Veterancy & Speed', [
      ['Veteran ranks', 'Units earn experience from damage and kills, then rise through Veteran I, II, and III. Each rank modestly raises health, damage, and reload speed, shown as a small gold badge', 'Same'],
      ['Game speed', 'Tap the speed button (1×, 2×, 4×). It is a lockstep command, so everyone stays in sync', 'Same'],
      ['Pause still works', 'Tap PAUSE to freeze a skirmish; speed only changes how fast unpaused time runs', 'Same']]],
    ['Terrain', [
      ['High ground', 'Units on hills, ridges, and mesas see farther and their weapons reach farther', 'Same'],
      ['Slopes', 'Steep slopes slow or stop vehicles. Bots climb better. Hovercraft skim over steep ground', 'Same'],
      ['Ridges', 'Hills and ridgelines block line of sight and direct fire. Aircraft see and shoot over them', 'Same'],
      ['Passes and fords', 'Mountains and rivers funnel movement through passes, ramps, and fords — use them, or hold them', 'Same']]],
    ['Victory', [
      ['Pick a rule', 'Choose Commander or Annihilation on the skirmish or lobby screen before you start', 'Same'],
      ['Teams and allies', 'Pick FFA, 2v2, or 3v3, or set T1–T6 yourself. Allies do not attack each other, share sight and radar, and can send metal or energy with SEND. Victory is by team. Allied units show an ALLY mark', 'Same'],
      ['Map size', 'Medium, Large, or Huge on the skirmish and lobby screens. Larger maps spread 4–6 players out and add metal deposits with the extra ground', 'Same'],
      ['Commander (default)', 'You lose when your Commander is destroyed', 'Same'],
      ['Annihilation', 'The Commander exploding does not end it. You lose only when your last unit or building is gone', 'Same']]],
    ['Self-Destruct & Reclaim', [
      ['Reclaim a wreck or tree', 'Select a builder, tap RECLAIM, then tap the wreck', 'Press R and click it, or right-click a wreck'],
      ['Recycle your own building', 'RECLAIM, then tap your building: metal back, no wreck', 'Press R, then click your building'],
      ['Self-destruct', 'Select, tap SELF-DESTRUCT (always the bottom-right button): blows after 5 s, tap CANCEL to stop', 'Cmd/Ctrl+D (again to cancel)'],
      ['Commander self-destruct', 'Asks you to confirm first: it usually ends the match', 'Same']]],
    ['Saving', [
      ['Save a skirmish', 'Menu ☰ → SAVE & EXIT → pick one of 3 slots', 'Same'],
      ['Continue later', 'Title → CONTINUE / LOAD → LOAD', 'Same'],
      ['Save an online game', 'Host: Menu ☰ → SAVE & EXIT. Everyone drops to a lobby with the same code', 'Same'],
      ['Resume an online game', 'Host: CONTINUE / LOAD → HOST. Others JOIN with the code and get their old colour', 'Same'],
      ['Server restarted?', 'The host\'s device keeps a copy and uploads it when you tap HOST', 'Same; ⬇ downloads a backup file']]],
    ['Field Guide', [
      ['Open the guide', 'In a match, Menu ☰ → FIELD GUIDE (it is not on the title screen)', 'Same'],
      ['Look up the selected type', 'Select one unit or building type, then tap (i) on the selection panel', 'Same'],
      ['Find something', 'Use the Units or Buildings tab, the category filters, or the search box. Tap an entry for full stats', 'Same'],
      ['Escort', 'Every unit can escort any friendly: tap ASSIST, then the ally (or ASSIST then CMDR). They follow in formation and defend it', 'Same']]]
  ];
  const api = { STEPS, check, FACS, HELP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Tutorial = api;
})(typeof self !== 'undefined' ? self : this);

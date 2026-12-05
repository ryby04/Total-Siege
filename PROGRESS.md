# Total Siege progress
## Done
- v1 solo prototype (backup in v1-backup/, before-*.png screenshots)
## In progress (v2)
1. maps.js (5 maps) + sim.js v2 (full roster, TA economy, pathfinding, fog data, nukes, AI)
2. render.js/client.js v2 (gritty art, TA layout: top bars, side build menu), audio.js
3. server.js lockstep multiplayer + lobby + test-mp.js
4. Vercel static prep + HOSTING.md
## Next steps
(see above order)
- [x] maps.js 5 maps + sim.js v2 (roster, TA drain economy, A*, nukes, AI) - node simtest.js passes, deterministic
- [x] render.js (procedural terrain, 23 distinct unit silhouettes, 24 structures, particles, wrecks/scorch/treads baked), audio.js (all procedural + music), client.js (TA layout, fog/radar/sonar, build menus, lobby UI), qa/shots.js screenshots
- [x] server.js + test-mp.js (4 clients+AI, 0 desyncs, reconnect snapshot); vercel.json, .vercelignore, HOSTING.md, LICENSES.md, package.json start
- [x] qa/mech-test.js: nuke vs anti-nuke intercept, sub immune to non-torpedo, transport load/unload, cost drain, spot-only extractors, canyon pathing — all pass
- [x] qa/ui-flow.js: phone taps build extractor + aircraft plant + queue planes; placement auto-nudges to nearest valid tile; 0 page errors

## Status (v2 done, Dec 4 2026)
Left / next: real iPhone test; tune unit numbers vs TA feel; reclaim, patrol, shift-queued build orders; stronger AI on island maps;
public link needs Ryan: GitHub repo + Render sign-in (free web service) + new separate Vercel project (see HOSTING.md).

## v3 (Dec 4 2026, late)
- [x] TA research (research/TUNING.md, ta-stats.json): all costs/build times/worker times retuned; Commander +1 m/+25 e
- [x] Reclaim: trees (energy), rocks + old wrecks + every destroyed unit/structure wreck (60% metal); single or area reclaim; live shrinking features; reverse nano stream
- [x] Patrol (combat units engage; builders auto-repair, assist and reclaim along the route)
- [x] Shift-style order queue: phone "⇢ QUEUE" toggle (or Shift); queued builds wait as ghost sites; queue lines drawn for selection
- [x] Factory assist (builders tap a factory; double-tap selects it); aircraft ~25 s alone / ~10 s with Commander
- [x] Shattered Isles AI: new Wader construction hovercraft, cons-first on islands, energy-first build order, idle cons reclaim/assist, crowd-arrival fix -> island AI metal 13-30/s (was 7-9)
- [x] Tests: qa/mech-test.js (all pass incl. reclaim/patrol/queue/assist/snapshot), test-mp.js 0 desyncs, qa/ui-v3.js + qa/ui-flow.js 0 page errors
- [ ] Left: real iPhone test, weapon damage balance vs new costs, repeat-build factory toggle, reclaiming own buildings

## v4 layout (Dec 5 2026, ~3 AM)
- [x] Phone landscape (852x393): one-line resource bars (30px), 2-column scrollable build menu on the left (+left safe-area), minimap tucked top-right (+right safe-area), command bar fits with no swiping (10 buttons)
- [x] Portrait unchanged; rotating mid-game re-lays out (minimap moves to/from the corner), the game keeps running, no errors; no rotate lock
- [x] Laptop/desktop (1280x800, 1440x900, 1920x1080): classic layout, 236px left panel (square minimap, selection, 2-col build menu), resources top, orders bottom, hotkey hint
- [x] Mouse: click select, drag box, right-click move/attack/reclaim wreck (cancels build/modes), wheel zoom, middle-drag + edge + arrow scrolling, build ghost follows cursor and one click places (Shift = keep placing/queue)
- [x] Keys: S stop, A attack-move, P patrol, R reclaim, U unload, C commander, Ctrl/Alt/Cmd+1-9 set group, 1-9 select (double = center), Esc cancel. WASD scrolling removed (A/S are hotkeys)
- [x] qa/layout.js screenshots: qa/layout-phone-landscape.png, -landscape-army.png, -phone-portrait.png, qa/layout-desktop-1920.png, -1920-place.png, -1440.png, -1280.png; mech-test + MP sync (0 desyncs) re-run
- [ ] Not verifiable here: real notch safe-area insets (CSS env() in place; Chromium can't emulate), Chrome reserves Ctrl+1-9 for tabs, so use Alt+1-9 there

## v5 (Dec 5 2026)
- [x] Ironworld: sixth map, metal-planet plating, extractors build anywhere (1.0 metal) plus richer deposits (2.0), vents, lots of wrecks, no water/trees. AI places mexes off-spot when deposits are taken.
- [x] Tutorial button on the title screen: small Training Yard, one passive AI, 7 guided steps + tips, Skip/Next, works in phone and laptop layouts.
- [x] iPhone pan: one-finger drag pans 1:1 (7px tap/drag split), preventDefault on the canvas, camera applied in rAF, light inertia, pinch anchored at midpoint, minimap drag tightened; build list still scrolls; DPR already capped at 2, terrain already baked offscreen.
- [x] Self-destruct (SELF-D / Ctrl+D, 5s countdown, confirm for Commander, leaves a wreck). Reclaim own buildings for a health-scaled metal refund and no wreck. Builders are stepped off a footprint they place, so they cannot trap themselves inside it.
- [x] qa/v5-test.js in npm test; screenshots qa/metal-map.png, qa/tutorial.png


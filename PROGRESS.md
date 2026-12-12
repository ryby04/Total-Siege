# Total Siege progress

## v8 (Dec 12 2026)
- Stable canvas sizing (no per-frame resize) and a command bar that wraps inside the viewport on laptops and iPads. The build list scrolls inside the side panel.
- Stalled orders retry, repath, then skip to the next queued order.
- Box select and ARMY take ground combat units only. FIGHTERS, AIR, and BUILDERS are separate, with F / G / B on a laptop.
- Unit and building names are plain descriptions. Commander deaths explode outward and broadcast an elimination. Under-attack alarms are loud and throttled. Maps have Medium, Large, and Huge. Teammates share sight and can send metal or energy. The scoreboard has a rematch.
- Cosmetic Armory (paint, skins, blasts, trails, announcers, map themes) with store-ready purchase hooks. Original privacy policy and terms. Support: support@totalsiege.game

## Done
- v1 solo prototype (backup in v1-backup/, before-*.png screenshots)
## In progress (v2)
1. maps.js (5 maps) + sim.js v2 (full roster, RTS economy, pathfinding, fog data, nukes, AI)
2. render.js/client.js v2 (gritty art, RTS layout: top bars, side build menu), audio.js
3. server.js lockstep multiplayer + lobby + test-mp.js
4. Vercel static prep + HOSTING.md
## Next steps
(see above order)
- [x] maps.js 5 maps + sim.js v2 (roster, RTS drain economy, A*, nukes, AI) - node simtest.js passes, deterministic
- [x] render.js (procedural terrain, 23 distinct unit silhouettes, 24 structures, particles, wrecks/scorch/treads baked), audio.js (all procedural + music), client.js (RTS layout, fog/radar/sonar, build menus, lobby UI), qa/shots.js screenshots
- [x] server.js + test-mp.js (4 clients+AI, 0 desyncs, reconnect snapshot); vercel.json, .vercelignore, HOSTING.md, LICENSES.md, package.json start
- [x] qa/mech-test.js: nuke vs anti-nuke intercept, sub immune to non-torpedo, transport load/unload, cost drain, spot-only extractors, canyon pathing — all pass
- [x] qa/ui-flow.js: phone taps build extractor + aircraft plant + queue planes; placement auto-nudges to nearest valid tile; 0 page errors

## Status (v2 done, Dec 4 2026)
Left / next: real iPhone test; tune unit numbers vs RTS feel; reclaim, patrol, shift-queued build orders; stronger AI on island maps;
public link needs Ryan: GitHub repo + Render sign-in (free web service) + new separate Vercel project (see HOSTING.md).

## v3 (Dec 4 2026, late)
- [x] RTS research (research/TUNING.md, the pacing notes): all costs/build times/worker times retuned; Commander +1 m/+25 e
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


## v6 (Dec 5 2026)
- [x] Touch box-select: on touch devices the bottom bar shows a "▭ SELECT" toggle in place of PAN. When it's on ("SELECT ON", lit), a one-finger drag draws a selection box, while two-finger drag and pinch still pan and zoom. Tap it again to go back to one-finger panning. Mouse is unchanged (PAN button, left-drag box). The tutorial text and tips now cover it.
- [x] Top bar fit: every env(safe-area-inset-*) now goes through --sat/--sar/--sab/--sal. The top bar respects top, left and right insets in portrait and landscape, and the laptop layout respects them too. Menus and screens are padded on all four sides. Phone-landscape menu buttons are sized properly (before this they were squashed). There is a test hook, `?insets=top,right,bottom,left`, that simulates notch insets in Chromium. Screenshots: qa/topbar-portrait.png (393x852, top 59) and qa/topbar-landscape.png (852x393, left/right 59).
- [x] Factory output:
  - Units leave on the factory side that faces the rally point (or the map centre). That side is N/E/S/W, worked out with integer maths; if it's blocked, the next side is tried.
  - Units take slots in a 5-wide formation grid (38px spacing, up to 6 rows) out in front of the factory. Occupied slots are skipped, and a per-factory counter (`outN`) rotates through them.
  - RALLY button (phone: select factory, tap RALLY, tap map); laptop: right-click the map with a factory selected. Several factories can be selected at once.
  - A rally flag is drawn on the map. Units arriving at the rally point form up in the same grid.
  - The `rally` command is clamped and lockstep-safe.
- [x] Save & Exit (menu ☰):
  - Skirmish: saves to 3 localStorage slots. Each slot holds the full sim state, explored map, last-seen buildings and camera (about 90-110 KB).
  - The title-screen CONTINUE / LOAD screen can load or delete a slot, and can open a downloaded save file.
  - Multiplayer: the host saves. The server stops the clock, keeps the save in memory and writes `saves/<CODE>.json` (SAVE_DIR env, best effort). It sends the host a copy, which is kept in localStorage `ts_mpsave` and can be downloaded with ⬇.
  - After saving, everyone drops to a resume lobby with the same code. Players rejoin by code: a token gives the same seat, a matching name finds their colour, and they can also tap a colour.
  - The host can hand an empty seat to the AI. RESUME sends identical snapshots and restarts lockstep.
  - If the server restarted, the room is restored from disk. If the disk was wiped (Render), the host taps HOST on CONTINUE / LOAD and the browser re-uploads the save under the same code.
  - WebSocket maxPayload is raised to 16 MB.
- [x] Black shroud (new fog.js, shared by client and tests):
  - Never-seen areas are solid black. Seen-but-out-of-sight areas are dimmed: terrain and last-seen buildings show, enemy units are hidden.
  - Radar blips are drawn above the shroud.
  - The minimap uses the same shroud at full strength. Allies with the same `team` share vision.
  - The explored map is saved with skirmish saves.
- [x] How to Play: a title screen next to TUTORIAL with 8 categories (Camera & Moving, Selecting, Building, Economy, Combat Orders, Factories & Rally, Self-Destruct & Reclaim, Saving). Each line has a 📱 phone way and a 💻 laptop way. It's one column on a phone and two columns when wide, and it scrolls. The data lives in tutorial.js (`HELP`).
- [x] Tests (npm test): qa/v6-test.js covers formation spawn and rally, save/load round-trip determinism (identical serialize plus lockstep for 2400 ticks), the shroud, and the help data. qa/mp-save-test.js covers save, then resume on the same server, after a restart with the disk restore, and on a fresh server with host re-upload, plus the AI seat takeover. It checks for 0 desyncs and exits 1 on failure.
- [x] QA screenshots (local only): qa/topbar-portrait.png, qa/topbar-landscape.png, qa/shroud.png, qa/formation.png, qa/rally.png, qa/select-box.png, qa/menu-save.png, qa/load.png, qa/load-online.png, qa/mp-resume-lobby.png, qa/mp-resume-waiting.png, qa/mp-resumed.png, qa/howto-portrait(-end).png, qa/howto-landscape(-end).png, qa/howto-laptop.png, qa/title-portrait.png, qa/title-landscape.png, qa/v6-desktop.png
- [ ] Not verifiable here: real iPhone notch/Dynamic Island (insets are simulated) and a real-device touch feel for SELECT. MP resume doesn't carry each player's explored map (the shroud restarts from current sight); skirmish saves do keep it.

## v6.1 (Dec 5 2026)
- [x] In-game Field Guide (codex.js). Entries are generated from Sim.DEFS (plus a few sim constants: weapon domains, income rules, NUKE_R / NUKE_DMG, STOCK_W). No invented numbers. 44 entries: 21 units and 23 buildings — every type in the definitions. The game has no walls.
- [x] Units / Buildings top-level tabs, then category filters (Commanders, Builders, Land, Air, Sea & Hover, Factories, Economy, Defense) and a search box. Tap a card to expand: in-game icon in the player's colour, role, abilities, cost / build time / HP / speed / sight / range / weapons, who builds or trains it, and strong/weak only when it follows from weapon domains or specials (radar, sonar, jam, transport, nukes).
- [x] Reachable only from the in-game ☰ menu (FIELD GUIDE) and from a small (i) button on the selection panel when one type is selected. The title screen is unchanged from v6. Opening it pauses a skirmish and only overlays a multiplayer match (the sim keeps running). Back / Esc returns to the menu or the match, depending on how you opened it.
- [x] Scrolls in phone portrait, phone landscape (safe-area vars, category chips scroll sideways) and laptop.
- [x] How to Play has a Field Guide category; the tutorial tips mention Menu ☰ → FIELD GUIDE and the (i) button.
- [x] Tests in npm test: qa/v61-test.js (every definition has an entry, stats match, factory rosters agree, How to Play / tutorial text). qa/guide-ui-test.js opens the guide in all three layouts with no page errors, checks the title screen stayed the same, checks (i) opens the Commander entry, and writes the screenshots.
- [x] QA screenshots (local only): qa/units-portrait.png, qa/units-landscape.png, qa/units-laptop.png, qa/units-detail.png
- [x] Title-screen polish (on top of v6.1): TUTORIAL / HOW TO PLAY is the same width as the other menu buttons, split into two equal halves, with the labels shrinking to fit at 320–430px. The title block is centred vertically in the safe area in portrait (and on a tall laptop); short phone landscape stays packed from the top. qa/title-portrait.png, qa/title-portrait-320.png.

## v6.2 (Dec 5 2026)
- [x] Phone HUD / screen fit. Map and world size are unchanged (still 2800, Training Yard 1600). The camera and chrome fit around the map instead.
- [x] Bottom action bar: the bar no longer double-counts the home-indicator inset (that was the dark strip under the buttons). It sits just above the home indicator. In portrait the buttons wrap into two visible rows so none are clipped off the left. In short landscape they stay on one row. The canvas play-rect starts below the top bar and ends at the top of the bottom bar, so factories and units are not hidden behind the HUD.
- [x] Top bar tightened on portrait phones (shorter resource bars and ♪ / ≡ buttons, less empty space under the status bar). Laptop top bar is unchanged.
- [x] Collapsed side panel: the leftover peeking tab is gone. A tidy 22×52 ▸ handle sits on the left edge and reopens the build menu.
- [x] Default zoom on phones (portrait and landscape) shows more of the battlefield. Pinch can zoom out far enough for the whole map to fit the play-rect width. Laptop default zoom stays 1.1; its minimum zoom is still 0.28.
- [x] Field Guide: sticky header with Back + title sits below the top safe-area (Back is clearly visible). Category chips wrap, so "Sea & Hover" is no longer clipped.
- [x] Other overlays (in-game menu, save/load, How to Play, tutorial tip, hotkeys, self-d confirm, game-over) use the same safe-area padding; the in-game menu is vertically centred and its title stays below the notch.
- [x] Tests in npm test: qa/hud-fit-test.js checks no HUD horizontal overflow, the canvas play-rect does not overlap the HUD bars, the bottom bar's bottom edge is within inset+8px of the screen bottom, and the Field Guide Back button is below the top inset and visible. Layouts: 393×852 (insets 59/34), 375×667 (insets 20/0), 852×393 (side insets 59, bottom 21), plus laptop.
- [x] QA screenshots (local only): qa/game-portrait.png, qa/game-portrait-small.png, qa/game-landscape.png, qa/guide-portrait.png, qa/menu-portrait.png.
- [x] Real iPhone 15 Pro PWA follow-up (after d35f14c): the simulated Chromium insets didn't match the standalone app. Root causes: (1) the top bar was one strip from y=0 with padding for the inset, so it sat under the black-translucent status bar and the numbers looked cramped and faded (10px, no contrast treatment); env(safe-area-inset-*) can also report 0 in a home-screen PWA. (2) html/body used height:100%/the ICB for position:fixed, which on iOS can differ from window.innerHeight and left dead space above and below the bottom bar. (3) hiding the side panel with translateX(-100%) still left a thin edge peeking, next to the new ▸ handle. (4) loading a save restored the old zoomed-in camera and skipped the new phone default.
- [x] Fixes (map/world size unchanged): top bar is an opaque strip starting fully below max(env(safe-area-inset-top), fallback), with 4px of breathing room, 13px high-contrast numbers, text-shadow, and clearer ♪/≡ outlines. If env() is 0 on a phone/standalone viewport, JS falls back to 59/34 (notched) or 20/0 (small). Layout uses --vh from window.innerHeight (and 100dvh), with body as a fixed frame so bottom:0 is the real window bottom. The hidden side panel is moved fully off-screen (one ▸ handle only). On load, saved zoom is clamped down to the device default; position is kept. Laptop layout is unchanged (sat=0, default z=1.1).
- [x] qa/hud-fit-test.js also covers env()=0 on 393×852 and 430×932, a 100vh-vs-innerHeight spoof, top-bar contrast/opacity, top.t >= inset, play-rect to bar gap ≤ 8px, bar bottom within inset+8 of the window, exactly one left-edge handle, and save-zoom clamp.
- [x] Extra QA screenshots: qa/game-portrait-real.png, qa/game-portrait-430.png, qa/game-portrait-vh.png.

## v6.4 (Dec 5 2026)
- [x] Bottom bar buttons are bigger on phones (48px touch targets in portrait, 44px in short landscape), with larger labels. Two-row layout still fits with safe areas. The map/world size is unchanged (2800); the play-rect just gives a little height to the bar.
- [x] AI difficulty: Easy / Medium / Hard, chosen per AI on the skirmish setup screen and on multiplayer AI seats (host taps the difficulty button to cycle). Medium is the current AI. Easy is slower (thinks less often, weaker economy, later and smaller attack waves, worse targeting). Hard is faster, gets a mild income bonus (×1.15), builds more, attacks earlier with bigger waves, and prefers enemy Commanders. Difficulty is stored on the player and in skirmish saves; old saves without it default to Medium. All of this stays in the sim (no Math.random) so lockstep stays deterministic.
- [x] Easier phone controls, kept simple:
  - One-finger drag pans by default. Tap a unit to select it, tap the ground to move, tap an enemy to attack. Bigger tap targets on units.
  - SELECT sits permanently in the bottom bar (thumb reach, big target). It opens one compact panel docked just above the bar (not over the map centre) without pausing. Top row: Army, Air, Sea, Builders, All, plus Box. Below that, every unit type you own with a count. One tap selects map-wide and closes the panel. Hold SELECT to grab the whole army immediately.
  - ARMY is still a one-tap shortcut. CMDR jumps to your Commander; tap it again to jump to your base. Double-tap a unit to select every one of that type on the map.
  - Short on-screen hints the first few games (Got it), covering pan/select/move and SELECT.
- [x] How to Play / tutorial tips updated for the new SELECT panel. Existing saves still load (zoom clamp from v6.2/v6.3 is unchanged).
- [x] Tests in npm test: qa/v64-test.js (easy < medium < hard income, determinism, old saves default to medium). qa/v64-ui-test.js (48px buttons, SELECT in the bar, panel docked and unpaused, categories + owned types, one-tap close, world size unchanged, one-finger pan).
- [x] QA screenshots (local only): qa/v64-solo-setup.png, qa/v64-game-portrait.png, qa/v64-select-panel.png, qa/v64-hints.png.

## v6.5 (Dec 5 2026)

- [x] Top bar and left build sidebar back to compact pre-v6.4 sizes (10px resource numbers, 30×26 top buttons, 7px resource bars). The top strip still starts fully below the notch (`env(safe-area-inset-top)` plus a few px) with an opaque background and text-shadow. Bottom-bar buttons stay at the v6.4 size (48px portrait / 44px short landscape). Map / world size unchanged.
- [x] Assist / Guard (RTS-style): select builders, tap ASSIST, then a friendly builder or a building under construction — they combine build power, keep helping that builder’s later jobs, and help factories produce faster. Combat units ASSIST a friendly to follow and defend. Tapping an unfinished friendly building with a builder selected assists automatically. Orders are lockstep-safe and saved. Old `{ t: 'build', id, g: 1 }` factory-guard still works after load.
- [x] CLEAR (deselect) in the bottom bar when something is selected, one tap.
- [x] Bottom-bar labels shortened (RCLM, QUEUE/Q-ON, SD/SD-OFF, ASSIST, CLEAR, …) with nowrap + auto-fit font so words stay inside the buttons at 393×852 and 430×932.
- [x] Team colors are bolder and more saturated (especially red, `#ff2d22`) so they read on grass and canyon dirt. Units and turrets get a dark contrast outline; zoomed-out units also get a team-colored ring with a dark under-stroke. Old saves remap by colorId to the new palette.
- [x] Cancel building placement without placing: tap the same build-list item again, tap ✕ CANCEL, or CLEAR / deselect. The phone toast spells this out. Selecting a factory (or anything that cannot place that building) also exits placement.
- [x] Factory queues: a count badge plus a − button on each queued type. Tap the count or − to dequeue one; long-press the card to clear that type. If the unit in progress is removed, metal and energy already spent on it are refunded (RTS-style; later queued units have not been paid yet).
- [x] How to Play covers Assist, Deselect/CLEAR, cancelling a building, and removing from a factory queue. Existing saves still load.
- [x] Small readability pass: thicker, higher-contrast health bars; selection label refreshes correctly after deselect + reselect.
- [x] Tests in npm test: qa/v65-test.js (assist speeds construction and factory production, later-job follow-up, combat follow, determinism, old saves, bold team colors, dequeue refund / clear-type). qa/v65-ui-test.js (48px bottom buttons, labels fit, compact top bar below the inset, CLEAR, ASSIST, same-item / CANCEL placement, factory − and long-press, world size unchanged). qa/hud-fit-test.js still checks the compact top typography.
- [x] Bottom-bar labels are readable words with a tiny SVG icon above each one (RECLAIM, DESTRUCT — not RCLM/SD). Two-line labels auto-fit so nothing clips at 393×852 or 430×932. Pause sits in the 6+6 grid as PAUSE/RESUME (no third row); the build menu is toggled from the left edge tab (◂/▸) instead of a ◧ button. 48px portrait / 44px short-landscape targets kept.
- [x] Selection card shows the unit’s real sprite (data-URL icon) beside the name. The minimap marks the Commander as a diamond with a dark outline, and the camera view is corner brackets instead of a solid white box that looked like a missing glyph.
- [x] Polish: UNDER ATTACK badge at the top-left of the map, tap to jump (and select). IDLE BUILDER(S) badge in the same corner, tap cycles idle builders and jumps to them. Idle builders also get a pulsing chevron on the map. Move/attack markers and order paths have a dark outline, a green chevron at move destinations and a red X at attack-move destinations.
- [x] QA screenshots (local only, 393×852 with 59/34 insets): qa/v65-game-portrait.png, qa/v65-bot-labels.png, qa/v65-colors.png, qa/v65-place-cancel.png, qa/v65-queue.png, qa/v65-polish.png.

## v6.5.1 (Dec 5 2026)

- [x] Factory queue bug: tapping a unit card (or the count badge) after the first queue was treated as dequeue, because `data-deq` sat on the whole `.qctl` (badge + −). Root cause: the pointerup handler used `closest('[data-deq]')`, so every later tap on the count toggled the unit off. Fix: only `.qminus` dequeues; the card and badge always add one more. Badge counts up (5 taps = 5 queued). Works with multiple selected factories (badge is the sum). −, long-press clear-type, and the RTS-style refund are unchanged. Same-item tap still cancels building placement only, never unit production.
- [x] Explored fog stays discovered: once a unit unfogs a tile it never returns to black shroud for that player. Per-player `explored` is marked in the sim each step (allied sight, lockstep-safe), packed in `Sim.serialize` (skirmish and multiplayer host saves), and merged by `Fog.update` so a fresh client fog (FOG=null after beginGame / MP resume) is rehydrated. Grey “explored but out of sight” is unchanged; live enemy units stay hidden outside current vision. Old saves without the field still serialize identically.
- [x] ASSIST escorts every unit type in Sim.DEFS (infantry, tanks, artillery, hover, ships, subs, scouts, fighters, bombers, gunships, transports, builders — everything). Any selected units can attach to any friendly; they follow in formation (aircraft circle overhead) and keep up with the target’s speed. Armed escorts engage threats near the target or that just attacked it (fighters prefer air, bombers ground), then return; unarmed units just stay close; builders still help construct / repair / guard a factory. If the target dies, escorts idle near that spot. One ASSIST button; ASSIST then CMDR is the in-battle shortcut (jumps the camera, does not steal the selection). Link line, ring, and an “escorting” label while the escort or target is selected. How to Play and Field Guide updated. Layout sizes and world size unchanged.
- [x] Tests in npm test: qa/v651-test.js (five queue adds, multi-factory, explored leave-and-return + save/load + lockstep, every unit type follows a moving commander, hawk/thunder/pelican escort and engage). qa/v651-ui-test.js (rapid card taps, badge-adds not toggles, − still dequeues, multi-factory badge sum, building item still toggles placement, ASSIST+CMDR on a transport, world size unchanged).

## v6.5.2 (Dec 5 2026)

- [x] SELECT panel is grouped strictly by movement class, then by individual owned type with its count. Labels: VEHICLES, BOTS, AIR. HOVER and NAVAL appear only if you have those units; they are not mixed into vehicles, bots, or a generic Sea row. Tapping a category selects all of that class; tapping a type selects all of that type. Layout sizes unchanged (48px category buttons, type buttons unshrunk, panel still docked above the bar).
- [x] Root cause of planes appearing with Army: `isArmy` was `unit && !builder && not commander`, so every non-builder combat unit — including Hawk, Thunderhead, Pelican, and Peregrine — was in the Army category and was selected by the ARMY button and hold-SELECT. Construction aircraft (Kestrel) were already excluded because they have a worker flag, which is why only some planes “blinked up” with army. Sim.DEFS `cls` / `move` tags were already correct for all 21 unit types; the classifier fallback was the bug. Categories no longer use that fallback. The ARMY button and hold SELECT still grab the land combat army, but that set is now vehicles and bots only (no aircraft, hover, or ships). The SELECT panel no longer has overlapping Army / All / Builders / Sea buttons.
- [x] How to Play and the in-match hint describe the exclusive groups. Tests in npm test: qa/v652-test.js (all 21 types map to exactly one category; AIR never overlaps ground; ARMY never includes aircraft). qa/v652-ui-test.js (panel groupings, AIR vs VEHICLES vs BOTS selection, type tap, ARMY button excludes planes, world size unchanged). v64-ui-test category labels updated to the new exclusive set.


## v6.6 (Dec 5 2026)

- [x] Commander CAPTURE, original presentation (name, art, and copy belong to Total Siege). With the Commander selected, a CAPTURE button sits in the bottom bar with the other orders (same height, with an icon). Tap CAPTURE, then an enemy unit or building. The Commander walks into short range (target radius + 90) and channels a gold beam. Progress scales with the target’s build time at 300 work per second (same as the Commander’s build power): a Dart takes about 4.9s, a Titan about 28.9s, a Vehicle Plant about 21.7s. Energy drain is 8 per second plus 20% of the target’s energy cost over the channel; a stall pauses progress. If the Commander is ordered away, the target leaves range, or the Commander dies, progress pauses while the capture order is still on (including while chasing) and decays at 4% per second once that order is cancelled. At 100% the target switches owner and keeps its current HP. A captured factory’s queue is cleared with no refund. Enemy Commanders cannot be captured; last enemy factories can. Builders ASSIST on the Commander do not speed the capture. Captured units give vision to the new owner through the existing fog/explore rules. The bottom bar stays two rows and 48px tall; `#bot.cap` tightens button flex only while Commander tools are showing so CAPTURE does not wrap to a third row. World and map size are unchanged.
- [x] Easy / Medium / Hard AI Commanders can capture occasionally when idle and energy-rich. Hard looks more often and will try larger targets than Easy; it is modest and deterministic.
- [x] Capture is lockstep-safe and survives save/load mid-channel. How to Play and the Field Guide Commander entry cover it.
- [x] Tests in npm test: qa/v66-test.js (ownership + HP, factory queue cleared, pause out of range, decay after a move, Commanders cannot be captured, save/load mid-capture then finish, deterministic hash, assist does not speed capture, docs). qa/v66-ui-test.js (CAPTURE visible and labelled on the Commander, 48px / two rows, arms on tap, Dart transfers, hidden when only a grunt is selected, world size 2800).

## v6.7 (Dec 5 2026)

- [x] an earlier mechanics list gameplay-mechanics audit at research/the mechanics notes (mechanics only — no RTS names, art, sounds, text, or code copied into the game). After Capture, Overload, and Cloak: Has 35, Part 5, Missing 10. Planned later batches: v6.8 factory repeat + fire states; v6.9 move states or walls/mines; v6.10 air pads + repair bay; later optional annihilation end condition, game-speed, T2 factories only with a new original unit set, kamikaze, true amphibious if hover is not enough. Resurrect, bubble shields, and veterancy are marked n/a (not in original RTS).
- [x] Commander OVERLOAD: a short-range (140) high-energy blast, 4000 damage in a small 22 radius, 750 energy, 45-tick cooldown. The Commander walks in, spends the energy, hits enemies in the blast (friendly fire skipped so the Commander is not wrecked by its own shot), and clears the order. Cloak drops when the shot fires.
- [x] Commander CLOAK: a toggle that hides the Commander from enemy sight, radar, and auto-acquire. Drain is 40 energy per second and drops if the full cost cannot be paid (Commander income alone is not enough — you need stored energy or extra generation). Firing, building, capturing, reclaiming, or Overload ends the cloak. Cloaked Commanders do not auto-fire, so they stay hidden until given an attack order.
- [x] The bottom bar stays two rows and 48px with 15 Commander buttons; `#bot.cap` uses an 8-wide flex only while those tools are showing. World and map size are unchanged. Both abilities are lockstep-safe and survive save/load. How to Play and the Field Guide cover them.
- [x] Tests in npm test: qa/v67-test.js (blast and energy spend, wait if energy is short, cloak drain and drop, idle enemies do not acquire a cloaked Commander, firing decloaks, save/load, determinism, docs). qa/v67-ui-test.js (OVERLOAD and CLOAK on the Commander bar, 48px / two rows, cloak toggle, Overload damages a nearby Titan and decloaks, world size 2800).

## v7.0 (Dec 5 2026)

- [x] Ryan asked to copy the remaining an earlier mechanics list *mechanics* (not names, art, sounds, text, or code) in one go. v7.0 lands every leftover Missing and Part item from research/the mechanics notes, plus Veterancy (not in original RTS; added because Ryan wanted it). Audit now: Has 51, Part 0, Missing 0. Resurrect and bubble shields stay n/a.
- [x] Factory REPEAT: a finished unit is added back to the end of the queue. Toggle from the factory bar or the selection panel. Survives save/load.
- [x] Fire states (Hold Fire / Return Fire / Fire at Will) and move states (Hold / Maneuver / Roam) share one compact control on the selection panel. Explicit attack orders still close and shoot. Default is Fire at Will and Maneuver.
- [x] Formation picker: FORM cycles Box, Line, Wedge, and Column; the next group move uses that shape.
- [x] Veterancy: units gain XP from damage and kills, then Veteran I–III. Each rank adds 10% health, 8% damage, and faster reloads, shown as a small gold badge. Deterministic; survives save/load; listed in the Field Guide.
- [x] Stakes (path-blocking posts), Proximity Charges (mines that detonate on enemy contact and are not auto-targeted), Repair Bay (heals land units in range), and Landing Pad (aircraft land and repair).
- [x] Ford: a true amphibious assault vehicle (land and water, slower in the water). Fuse: a Bot Lab kamikaze that explodes on contact.
- [x] Advanced factory tier, built only by advanced constructors: Advanced Vehicle Works, Bot Lab, Aircraft Plant, Hover Plant, and Shipyard, with an original T2 roster (Vanguard, Longhorn, Ward, Foreman, Ford; Sentinel, Stormer, Smith; Raptor, Hailstorm, Osprey; Breaker, Tidewright; Ironwake, Nightfin, Shipwright).
- [x] Lockstep-safe game speed: a SPEED button cycles 1× / 2× / 4× in solo and online. Annihilation is an optional victory rule next to Commander death on the skirmish and lobby screens: the Commander exploding does not end the match; you lose when your last unit or building is gone.
- [x] Bottom bar stays two rows and 48px (SPEED sits with the existing orders; REPEAT appears with a factory). World and map size are unchanged (2800). How to Play and the Field Guide cover the new systems.
- [x] Tests in npm test: qa/v70-test.js (repeat, fire/move states, veterancy, walls, mines, pads, amphibious, kamikaze, formations, speed, annihilation, T2 rosters, determinism, docs). qa/v70-ui-test.js (Annihilation on the skirmish screen, SPEED and FIRE/FORM on the commander, REPEAT on a factory, 48px / two rows, world size 2800).

## v7.0.1 (Dec 5 2026)

- [x] Full iPhone 15 Pro QA (393×852 portrait and 852×393 landscape, DPR 3, safe-area insets) of title, skirmish (difficulty + Victory), How to Play, MP lobby, in-game HUD, STANCE, factories including T2, SELECT, Field Guide, menu, speed, and repeat. Screenshots in qa/v701-*.png. World size unchanged at 2800. Bottom bar stays two 48px rows.
- [x] Fire, move, and formation are one compact STANCE popover on the selection panel (plain labels, 44px targets, Done or tap outside to close). Repeat stays on the factory bar only, so the side panel stays short.
- [x] Fixes from the pass: mid-word wrapping on commander-bar labels (PATRO / L); landscape STANCE overlapping the bottom bar and clipping Column; a huge Done button; lobby Victory (Commander / Annihilation) sitting below the map grid, off the first screen.
- [x] AI now uses the T2 tier: it builds a first metal/energy storage so it can afford advanced plants, then advanced factories and their rosters (Hard reaches Advanced Vehicle Works / Bot Lab in a longer skirmish). Existing T1 openers and lockstep are unchanged.
- [x] Tests: qa/v701-test.js (STANCE docs, AI T2 placement and queues, Easy/Medium/Hard skirmish smokes, 20k Hard tech-up, speed/stance/form lockstep). qa/v701-ui-test.js (portrait + landscape screenshots, 48px / two rows, 44px STANCE targets, popover above the bottom bar, T2 factory list, no console errors).

## v7.0.2 (Dec 5 2026)

- [x] Fog: explored terrain no longer fades back to grey when units leave. `Fog.alphaAt` is 255 only for never-seen tiles (solid black shroud) and 0 once a tile has been explored, in or out of sight (including radar). Enemy mobile units outside current LOS stay hidden; last-known buildings can remain. Explored bits still pack through save/load and lockstep. How to Play covers it. Screenshots: qa/v702-fog-before.png (scout in the area) and qa/v702-fog-after.png (scout gone, ground still fully lit).
- [x] Formations actually work end-to-end. Picking Box / Line / Wedge / Column in STANCE immediately re-forms the selected group in place around its center (facing current heading) — no extra move order required. Move, fight, and patrol all use per-unit `formSlots` (patrol used to send everyone to the same point). Spacing scales with the largest unit radius. Box is a clean on-lattice grid (8 units = 3×3 minus the back centre); Wedge is a chevron with one point at the front and arms that span the full rank; Column is a single file. Arrived units snap to and stay on their slots (no collision jostle inside the group). If the Commander or another unselected unit sits in the way, the whole formation is offset, not scattered. Regression tests fail on the old “store pl.form and do nothing” path.
- [x] Factories get Formation in their STANCE popover (default = the last formation you picked). New units gather at the rally point in that shape, taking the next free slot nearest the rally. Factory `f.form` is hashed and survives save/load. Screenshots: qa/v702-form-box.png, form-line, form-wedge, form-column, form-reform, factory-form.
- [x] Maps scale with player count and are never smaller than the old 2800 default (Training Yard stays 1600). World sizes, all multiples of 40: 2p 4200 (~1.5×), 3p 4920, 4p 5600, 5p 6320, 6p 7000 (~2.5×). Start positions stay well spread; metal spots, vents, water, and features scale with map area. New games store `cfg.world`. Old saves without `cfg.world` still load at 2800 so entities are not dropped onto a regenerated 4200 map. Pathfinding expansion and AI site/assist radii scale with world size so the AI can expand on 7000 maps. Minimap still fits the phone (200×200 atlas, 104px corner in landscape, side-panel in portrait). Screenshots: qa/v702-map-2p.png and qa/v702-map-6p.png (full map + minimap).
- [x] Bottom bar stays two 48px rows. Lockstep / MP and saves kept working (legacy 2800 path covered in tests). Tests: qa/v702-test.js and qa/v702-ui-test.js, hooked after v701-ui-test.js. Existing fog-alpha and 2p-world-size asserts were updated.

## v7.1 (Dec 5 2026)

- [x] Six new original maps, all playable 2–6 players on the v7.0.2 size scale (2p 4200, 3p 4920, 4p 5600, 5p 6320, 6p 7000; never below 2800). Training Yard stays 1600. Classic six maps are unchanged. Fair, well-spread starts, metal and geo near every spawn, water/tidal on the river, island, and lowland-lake maps.
  - Crowgate Pass — a tight east–west mountain pass between two ranges, with a pinch in the middle and overlooks on the walls.
  - Silverrun Vale — a winding river valley, walkable hills on both banks, and regular fords.
  - Crown Mesa — a high central plateau (king of the hill) with a ramp toward every start.
  - Switchback Gulch — a red-rock canyon maze under a high rim, with a mid-height terrace ring.
  - Spine Shoals — hilly islands along a rocky north–south spine; naval war between them.
  - Windbreak March — highlands, a mid bench where everyone starts, and lowlands, split by scarps with passes; a lake in the lowlands.
- [x] Elevation is now real gameplay, built on the existing deterministic heightmap. High ground (hills, mesas, ridges) gives extra weapon range and sight (up to +28%). Steep slopes stop or slow vehicles; bots climb better; hovercraft skim over steep ground (cliffs still block). Valleys and ramps funnel movement; A* prefers gentler ground. Ridges block ground line of sight and direct fire; aircraft see and shoot over them. Radar still goes through. Lockstep-safe; old saves without `cfg.world` still load at 2800.
- [x] Elevation reads on a phone: stronger hillshade, crest highlights, subtle contour bands, an alpine palette for Crowgate, and hillshaded lobby thumbnails plus the minimap (which uses the same terrain).
- [x] The skirmish and lobby map grids list all 12 maps with a preview and a one-line description. Portrait is a 3-column scrolling grid; landscape phone is 6 columns. Bottom bar stays two 48px rows in portrait.
- [x] How to Play has a Terrain section (high ground, slopes, ridges, passes and fords).
- [x] Tests: qa/v71-test.js (maps 2–6p, resources, pathing, high-ground bonus, ridge LOS, climb rules, determinism, legacy 2800, Easy/Medium/Hard AI smokes on every new map including 6p, 6p perf). qa/v71-ui-test.js (lobby thumbs + copy, each map in-game + close-up, 6p mesa, landscape lobby, 48px / two-row bar). Screenshots in qa/v71-*.png.

## v7.1.1 (Dec 5 2026)

- [x] New original map **Damascus Trail**, from Ryan's Damascus Trail Apparel logo: a large raised D-shaped mesa (the curl is the main ramp up), a Christian cross carved into it as a walkable land canyon with ramps at the four arms, the "DAMASCUS TRAIL APPAREL" arc as a curved rock-ridge of letter-shaped outcrops with passes at the word gaps, and "EST. 2025" as low walkable hills at the bottom. Temperate, no water. Playable 2–6 on the same scale (2p 4200 … 6p 7000, never below 2800). Fair diagonal-ring starts, metal and geo near every spawn, ground pathing, Easy/Medium/Hard AI smokes including 6p. Uses the v7.1 elevation rules (the mesa is real high ground).
- [x] Tests: qa/v711-test.js, qa/v711-ui-test.js. Screenshots qa/v711-*.png (lobby thumb, full map + minimap, close-up). The classic and v7.1 maps are unchanged.

## v7.1.2 (Dec 5 2026)

- [x] Brown team color was `#e07a22` (an orange that read as orange on iPhone). It is now a true dark brown, `#5a3a1e`, used everywhere the team color is applied (unit tint and shade/highlight variants, minimap dots, lobby and skirmish color swatches, HUD / selection icons, build ghosts, rally flags). Highlights and shades stay dark brown, not tan or orange. Red, yellow, and the other four team colors are unchanged. Damascus Trail (and every other non-metal map palette) is unchanged.
- [x] New map **Riveted Heights**: an all-steel industrial world (metal plating, extractors work anywhere, rich deposits, no water) with real v7.1 elevation — three undulating steel ridges, valleys, isolated plateaus, and vehicle ramps through the ridges. Cool steel tones and panel seams, with hillshade so the hills read instead of a flat gray void. Playable 2–6 on the same scale (2p 4200 … 6p 7000). The new dark brown still reads on the cooler steel plating.
- [x] Retired three older, plainer Skirmish maps: **Ironworld** (superseded by Riveted Heights), **Red Gorge**, and **Shattered Isles**. Kept Greenmoor Highlands, Cinder Wastes, Frostbite Shelf, all six v7.1 elevation maps, Damascus Trail, and the Training Yard. Unknown or retired map ids in new games, lobbies, and the skirmish picker fall back to Greenmoor Highlands without crashing; old saves that already stored terrain still load.
- [x] Tests: qa/v712-test.js (brown hex/hue, Riveted Heights 2–6p, metal-world mexes, elevation bonus, retired-map fallback, AI smokes), qa/v712-ui-test.js. Screenshots qa/v712-*.png.

## v7.1.5 (Dec 5 2026)

- [x] iPhone 11 profile of v7.1.4 (414×896, DPR 2, Safari UA, 12× CPU throttle: A17 Pro is about 2× the A13 single-core, and the 15 Pro profile used 6× on this box). Wall-clock work inside the frame under 12× is the estimated 11 frame time (Chrome stretches rAF gaps under this throttle, so rAF intervals are not the 11 fps number). After 6 game minutes, default-zoom work stayed in a 60 fps budget (1v1 p95 11.7 ms, 5-player Highlands with an ally p95 12.3 ms, 6-player Riveted Heights p95 15.5 ms). Close-zoom panning did not: high-res terrain tiles were still baking a full 256×256 patch between frames (pump p95 168–252 ms, max 207–317 ms under 12×), which would drop an 11 well below 50 fps for those moments.
- [x] Fix: bake high-res tiles in short time-sliced rows (about 5 ms per turn) and only after the camera has been still for a few frames, so a pan uses the already-crisp 1,600 px layer and does not hitch. If a frame misses an 18 ms budget, a near-invisible step-down kicks in (skip new tile bakes, minimap every 10 ticks instead of 6, skip vent steam) and relaxes once frames recover. Also fixed a typo in the 1,600 px terrain bake that referenced a missing y0 (black / missing ground in some sessions). After the fix, the same 11 profile with terrain baked: late default-zoom work avg/p95/max 6.85/9.6/11.0 ms (1v1, ~60 fps), 10.45/15.8/61.2 ms (5p, p95 ~60 fps, one rare hitch), 11.47/16.6/29.2 ms (6p, p95 ~60 fps); close-zoom pan 6.31/11.1/13.6, 8.66/12.0/16.2, and 10.88/14.0/20.9 ms. Maps stay ≥ 2800; the bottom bar is still two 48px rows; explored ground stays fully visible; formations, unit counts, and all v7.1.4 features are unchanged.
- [x] Tests: qa/v715-test.js (step budget and 5-player highlands still cheap). Hooked after v714-test.js. Full npm test green.

## v7.1.4 (Dec 5 2026)

- [x] Allies no longer share vision. Fog and exploration are computed only from the local player's own units (CPUs still explore for themselves). Allies still do not attack each other, victory is still by team, CPU colors and T1–T6 remain, and an ALLY mark (cyan ring + label) still appears on allied units and buildings that are in your own sight.
- [x] Lag on iPhone 15 Pro after v7.1.3: shared ally vision ran expensive ridge-blocked sight for every allied unit onto every teammate, every sim tick, and close-zoom 512-world terrain tiles could bake several 512×512 patches in a single frame when the camera moved. Other 7.1.3 work (feature cap, 1,600 px bake) stays.
- [x] Fixes: skip sight-marking when a unit has not changed tile or sight range; never fold ally units into your fog; bake at most one high-res terrain tile (512-world, 0.5 px scale) after the frame is presented, and only when zoomed in past 0.55 (default phone zoom uses the cached 1,600 px layer); prefetch just the local start tile; reuse draw lists and the selection set; drop the per-update full-map copy of explored fog; throttle the minimap to about 5 Hz. Tinted sprites, offscreen unit culling, and the combat spatial hash were already in place. Canvas DPR stays capped at 2. Maps stay ≥ 2800; the bottom bar is still two 48px rows; explored ground stays fully visible.
- [x] Tests: qa/v714-test.js (no shared vision, allies still friendly, sight cache leaves the hash deterministic, 5-player highlands step budget). qa/v713-test.js and qa/v713-ui-test.js updated for local-only vision. Hooked after v713-ui-test.js.

## v7.1.3 (Dec 5 2026)

- [x] Glitching on Greenmoor Highlands (and other maps) after v7.1.2: lag/stutter, flicker, and units acting strange. Closing the app cleared it, so the session was accumulating work. Root causes: public maps were still live-drawing 2,000–5,600 trees/rocks/wrecks every frame after the v7.0.2 size scale (highlands 2p had 2,025); the terrain bake canvas grew to 2,100–3,500 px on a phone; fog allocated a fresh ImageData every update; iPhone visualViewport resize was resetting the main canvas even when the size had not changed (flicker); and classic rolling maps had leftover vehicle-blocked slopes from v7.1 elevation, so darts and tanks stuttered on ordinary hills. Retired-map fallback was not regenerating highlands every tick. The brown tint cache was not rebuilding every frame.
- [x] Fixes: cap features at a few hundred, scaled by map size (max 360); bake static features into the offscreen terrain and only redraw them live while they are being reclaimed or when zoomed in; cap the low-res terrain bake at 1,600 px and drop the old canvas on leave/rematch; overlay 512-world high-res tiles (1 px per world unit, up to 16 tiles) when zoomed in so close views stay crisp on large maps; world-space terrain grain so the old 256/3 noise wrap does not show as a grid; reuse the fog ImageData buffer; skip no-op canvas resizes; a single guarded rAF loop and a music-timer guard; release terrain when returning to the menu; soften land-to-land slopes on classic maps (highlands, Cinder Wastes, Frostbite Shelf) so vehicles can climb, without flattening designed elevation maps. Allied (not-you) units and buildings get a cyan ring and an ALLY label.
- [x] Skirmish (and MP lobby) setup: pick each CPU's color, with a swap if you pick a taken color; set teams (T1–T6, default FFA) so a CPU can be your ally. Allies do not attack or capture each other, share vision, and victory is by team (an allied CPU can play on if you fall). Colors and teams go into the match-start config for deterministic lockstep. Bottom bar unchanged.
- [x] Tests: qa/v713-test.js, qa/v713-ui-test.js (phone-viewport setup + allied match screenshots, 5-rematch soak for a second game loop / terrain growth, headless draw-time budgets on highlands 2p and Riveted 6p). Hooked after v712-ui-test.js.

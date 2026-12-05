# Total Annihilation gameplay-mechanics audit (for Total Siege)

This is a **mechanics-only** audit of classic Total Annihilation (Cavedog, 1997, plus widely-known original-campaign behaviour). It exists so Total Siege can grow the same *kinds* of systems without copying TA’s names, art, sounds, text, or code.

**Rules for implementation**

- Every unit, building, weapon, and UI label in Total Siege stays original.
- Copy the *mechanic* (what the player can do, how the sim behaves), never TA’s presentation.
- Phone-first: keep the 48px two-row bottom bar and the 2800-world maps. No third button row.
- New behaviour must be deterministic, lockstep-safe, and survive save/load.

Status key: **has** = present and usable, **part** = some of the mechanic exists but a clear piece is missing, **missing** = not in the game, **n/a** = not actually in original TA (listed because it came up in the brief).

---

## Commander abilities

| Mechanic | Status | Notes |
|---|---|---|
| Build (basic structures) | has | Commander uses the `cmdr` build set. |
| Repair / assist construction and factories | has | Shared builder nanolathe. |
| Reclaim wrecks, trees, rocks, own buildings | has | RECLAIM. Trees refund energy; rocks/wrecks refund metal. |
| Capture enemy units and buildings | has | v6.6. CAPTURE button, short-range beam, cost/time scale with the target’s build time, energy drain, progress pauses out of range and decays if the commander is ordered away. Enemy commanders cannot be captured. Factory queues are cleared. |
| Short-range overcharge shot (D-Gun-style) | has | v6.7 **OVERLOAD**: short-range, high-energy, high-damage commander blast. Original name and effect, same role as TA’s D-Gun. |
| Cloak (energy drain, drops if empty or if the commander acts) | has | v6.7 **CLOAK**. Hidden from enemies, drains energy, drops if dry or if the commander fires, builds, captures, or reclaims. |
| Death explosion on commander loss | has | Commander death triggers a large blast (radius 230, damage 1400) then eliminates that player. |
| Commander death as the default game-end | part | Losing your commander loses the match. There is no optional “annihilation” mode where you play on until every unit is gone. |

## Wreckage and map features

| Mechanic | Status | Notes |
|---|---|---|
| Destroyed units/buildings leave metal wrecks | has | ~60% of metal cost, reclaimable. Air wrecks over water are skipped. |
| Trees reclaim to energy | has | |
| Rocks reclaim to metal | has | |
| Reclaim own buildings for a metal refund, no wreck | has | |
| Resurrect a wreck back into a unit | n/a | Original TA did not resurrect wrecks (that arrived in later RTS and some mods). Reclaim is the intended wreck interaction. |

## Economy

| Mechanic | Status | Notes |
|---|---|---|
| Metal extractors on deposits | has | Metal Extractor, 2/s on a deposit; Ironworld can place off-deposit at 1/s. |
| Metal makers / converters | has | Metal Converter spends energy to make metal. |
| Solar / wind / tidal / geothermal / fusion energy | has | Solar Collector, Wind Turbine, Tidal Generator, Geothermal Plant, Fusion Reactor. |
| Metal and energy storage | has | Metal Storage, Energy Storage. Starting storage 1000/1000 plus the commander. |
| Building and weapons stall when energy/metal is short (proportional) | has | TA-style spending ratio across all requests. |
| Income and spend shown on the resource bars | has | |

## Build tiers and production

| Mechanic | Status | Notes |
|---|---|---|
| Two builder tech levels | has | Commander builds the basic set; advanced construction units (Mason, Rivet, Wader, Kestrel, Tender) can also place Fusion, Bastion, Longreach, Jammer, Sunfall, Umbrella. |
| Separate T2 / advanced factories with a heavier unit roster | missing | Factories are a single tier. Heavier units (Titan, Thunderhead, etc.) already come from the same plants. A true second lab tier (new factory + new unit set) is not in the game. |
| Per-builder build menus | has | `Sim.BUILDS.cmdr` vs `adv`. |
| Factory build queue, add, remove, clear-type, refund | has | v6.5–v6.5.1. |
| Factory **repeat** toggle (keep looping the queue) | missing | TA’s “+ / repeat” on a factory. Strong candidate for a later factory batch. |
| Rally points and exit formations | has | |
| Assist to speed a factory | has | |

## Intelligence, radar, and sight

| Mechanic | Status | Notes |
|---|---|---|
| Line-of-sight fog; explored terrain stays discovered | has | v6.5.1. Grey when out of sight, never back to black. |
| Radar blips for unseen units | has | Radar Tower, Peregrine, etc. |
| Jammers clear / hide radar | has | Jammer Mast. |
| Sonar for subs and naval intel | has | Sonar on Corsair, Eel, Harpoon Battery; subs hidden from ordinary sight. |
| Cloaked units hidden from sight (and not as radar dots) | has | v6.7. Cloaked commanders are hidden from enemy sight and radar and are not auto-targeted. |

## Superweapons and heavy defences

| Mechanic | Status | Notes |
|---|---|---|
| Nuclear silo and launch | has | Sunfall Silo, stock, tap-to-target. |
| Anti-nuke interceptor (stock + radius) | has | Umbrella Shield, shield radius 1000. |
| Long-range plasma / artillery | has | Mobile Howler (range 620) and the Longreach Cannon building (range 1750). |
| Area shields (bubble shields other than anti-nuke) | n/a | Original TA did not have SupCom-style bubble shields. Umbrella is the anti-nuke interceptor. |
| Mines | missing | No sprawling/mine layer or minefield building. |
| Walls / dragon’s-teeth style blocking | missing | No cheap wall segment that blocks ground pathing. |

## Unit progression and orders

| Mechanic | Status | Notes |
|---|---|---|
| Unit veterancy / XP ranks | n/a | Not in original TA (later games). |
| Fire states: hold fire, return fire, fire at will | missing | Idle armed units already shoot enemies in range (roughly “fire at will” only). No hold-fire or return-fire. |
| Move states: hold position, maneuver, roam | missing | Units stay put when idle and only chase as their current order allows. No player-facing states. |
| Patrol | has | |
| Guard / assist / escort | has | v6.5–v6.5.2. Any unit can ASSIST-escort any friendly; builders also help construct. |
| Shift / QUEUE waypoint orders | has | |
| Move formations | part | Group moves spread in a grid; factory exits have formation slots. No formation-type picker (line, box, front). |
| Select by category and type | has | v6.5.2: VEHICLES, BOTS, AIR, HOVER, NAVAL. |

## Transports, pads, and movement classes

| Mechanic | Status | Notes |
|---|---|---|
| Air transport load / unload | has | Pelican, one passenger, not aircraft or ships. |
| Air repair pads / air staging | missing | Aircraft do not auto-land to reload or repair. |
| Dedicated repair pads / repair bays | missing | Repair is builder-only (and factory assist). |
| Hover units (land and water) | has | Skimmer, Riptide, Wader, Hover Plant. |
| True amphibious (walk on the sea floor / into water as a land unit) | missing | Ground units cannot path into water; hover covers the amphibious role. |
| Ships, subs, torpedoes, depth charges | has | Corsair, Eel, Tender, Harpoon Battery, depth charges on the Corsair. |

## Combat extras and match flow

| Mechanic | Status | Notes |
|---|---|---|
| Self-destruct (with commander confirm) | has | 5-second fuse, cancel, wreck or blast. |
| Dedicated kamikaze / crawling-bomb unit | missing | Self-destruct is on everything; there is no cheap purpose-built bomb unit. |
| Game-speed control (pause already exists) | part | Skirmish can pause. No 50%/200% lockstep speed slider. (Harder on phone; must stay deterministic.) |
| Minimap | has | Terrain, fog, commander diamond, camera brackets, click-to-jump. |
| In-match under-attack and idle-builder jump | has | Badges on the map. |

---

## Counts (original-TA mechanics only)

n/a rows (resurrect, bubble shields, veterancy) are **not** counted.

- **Has:** 35
- **Part:** 5 (commander-death as the only end condition, single factory tier vs T1+T2 labs, formations without a formation picker, fire-at-will only, pause without a speed control)
- **Missing:** 10 (advanced factory tier, factory repeat, fire states, move states, mines, walls, air pads, repair pads, true amphibious, kamikaze unit)

Counts include v6.6 Capture and v6.7 Overload + Cloak.

---

## Planned batches

Keep each batch small, tested, documented in How to Play and the Field Guide, and phone-safe (two-row bar, same map size).

| Version | Batch | Why this grouping |
|---|---|---|
| **v6.6** | Commander **CAPTURE** | Done. TA-style capture, original presentation. |
| **v6.7** | Remaining commander weapons: **OVERLOAD** (D-Gun-style short-range high-energy blast) and **CLOAK** (energy drain, breaks if the commander fires, builds, captures, or goes dry) | Done. Same unit, same bar context as Capture. |
| **v6.8** | Factory **repeat** toggle, plus fire states (Hold Fire / Return Fire / Fire at Will) | Production and combat-order UX that lives on the existing factory card and a compact unit-state control, without a new HUD row. |
| **v6.9** | Move states (Hold / Maneuver / Roam) if they can share that same compact control; otherwise walls (path-blocking posts) and mines | Either finish the order-state set or start map-control structures. |
| **v6.10** | Air pads (aircraft can land to repair/reload) and a simple repair bay | Repair/rearm infrastructure, shared “pad” code. |
| Later | Optional annihilation end-mode; optional lockstep game-speed; T2 factory tier only if we add a distinct new unit set (never cloned TA units); kamikaze unit if a unique Total Siege role exists; true amphibious only if hover is not enough | Bigger or optional systems. Skip n/a items (resurrect, bubble shields, veterancy) unless Ryan asks for them as new Total Siege ideas. |


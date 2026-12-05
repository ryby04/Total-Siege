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
| Commander death as the default game-end | has | v7.0. Default is still Commander death. Skirmish and the lobby also offer **Annihilation**: the Commander exploding does not end the match; you lose when your last unit or building is gone. |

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
| Separate T2 / advanced factories with a heavier unit roster | has | v7.0. Advanced builders can place Advanced Vehicle Works, Bot Lab, Aircraft Plant, Hover Plant, and Shipyard, each with an original second-tier roster (Vanguard, Sentinel, Raptor, Breaker, Ironwake, and matching builders). |
| Per-builder build menus | has | `Sim.BUILDS.cmdr` vs `adv`. |
| Factory build queue, add, remove, clear-type, refund | has | v6.5–v6.5.1. |
| Factory **repeat** toggle (keep looping the queue) | has | v7.0. REPEAT on a selected factory adds each finished unit back to the end of the queue. |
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
| Mines | has | v7.0 **Proximity Charge**: detonates when an enemy unit enters range; not auto-targeted. |
| Walls / dragon’s-teeth style blocking | has | v7.0 **Stakes**: cheap posts that block ground and hover pathing. |

## Unit progression and orders

| Mechanic | Status | Notes |
|---|---|---|
| Unit veterancy / XP ranks | has | Not in original TA. Added in v7.0 at Ryan’s request: units earn XP from damage and kills, three Veteran ranks, modest HP/damage/reload gains, gold badge, Field Guide listing. |
| Fire states: hold fire, return fire, fire at will | has | v7.0. FIRE on the selection panel cycles Hold Fire, Return Fire, and Fire at Will. |
| Move states: hold position, maneuver, roam | has | v7.0. MOVE on the same compact control cycles Hold, Maneuver, and Roam. |
| Patrol | has | |
| Guard / assist / escort | has | v6.5–v6.5.2. Any unit can ASSIST-escort any friendly; builders also help construct. |
| Shift / QUEUE waypoint orders | has | |
| Move formations | has | v7.0. FORM cycles Box, Line, Wedge, and Column; the next group move uses that shape. Factory exit grids remain. |
| Select by category and type | has | v6.5.2: VEHICLES, BOTS, AIR, HOVER, NAVAL. |

## Transports, pads, and movement classes

| Mechanic | Status | Notes |
|---|---|---|
| Air transport load / unload | has | Pelican, one passenger, not aircraft or ships. |
| Air repair pads / air staging | has | v7.0 **Landing Pad**: friendly aircraft land and repair. |
| Dedicated repair pads / repair bays | has | v7.0 **Repair Bay**: heals friendly land units in range. |
| Hover units (land and water) | has | Skimmer, Riptide, Wader, Hover Plant. |
| True amphibious (walk on the sea floor / into water as a land unit) | has | v7.0 **Ford**: drives on land and swims across water (slower in the water). |
| Ships, subs, torpedoes, depth charges | has | Corsair, Eel, Tender, Harpoon Battery, depth charges on the Corsair. |

## Combat extras and match flow

| Mechanic | Status | Notes |
|---|---|---|
| Self-destruct (with commander confirm) | has | 5-second fuse, cancel, wreck or blast. |
| Dedicated kamikaze / crawling-bomb unit | has | v7.0 **Fuse**: a Bot Lab kamikaze that rushes in and explodes on contact. |
| Game-speed control (pause already exists) | has | v7.0. A SPEED button cycles 1× / 2× / 4× as a lockstep command (solo and online). Pause remains. |
| Minimap | has | Terrain, fog, commander diamond, camera brackets, click-to-jump. |
| In-match under-attack and idle-builder jump | has | Badges on the map. |

---

## Counts (original-TA mechanics only)

Remaining n/a rows (resurrect, bubble shields) are **not** counted. Veterancy was n/a for original TA but is counted as **has** after the v7.0 addition Ryan asked for.

- **Has:** 51
- **Part:** 0
- **Missing:** 0

Counts include v6.6 Capture, v6.7 Overload + Cloak, and the full v7.0 batch (repeat, fire/move states, formations, veterancy, walls, mines, pads, amphibious, kamikaze, game speed, annihilation, T2 factories and units).

---

## Planned batches

Keep each batch small, tested, documented in How to Play and the Field Guide, and phone-safe (two-row bar, same map size).

| Version | Batch | Why this grouping |
|---|---|---|
| **v6.6** | Commander **CAPTURE** | Done. TA-style capture, original presentation. |
| **v6.7** | Remaining commander weapons: **OVERLOAD** (D-Gun-style short-range high-energy blast) and **CLOAK** (energy drain, breaks if the commander fires, builds, captures, or goes dry) | Done. Same unit, same bar context as Capture. |
| **v6.8–v6.10 + later** | Folded into **v7.0** at Ryan’s request (“just do all at once”): factory repeat, fire and move states, formation picker, veterancy, Stakes, Proximity Charges, Landing Pad, Repair Bay, Ford (amphibious), Fuse (kamikaze), lockstep game speed, Annihilation end mode, and a full original T2 factory and unit set. | Done. |


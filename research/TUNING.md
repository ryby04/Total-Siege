# v3 tuning notes (Dec 4 2026)
Source: public unit data at guide.coreprime.net (Total Annihilation unit guide), raw dump in ta-stats.json,
plus the TAUniverse "Worker Times" thread (true workertimes are multiples of 30: con plane 30-60, con kbot 60-80,
con vehicle 90, plants 90-100, con ship 120, commander 300). Only numbers/pacing were used; names and art stay original.

Formula (same as the classic game): build seconds = buildtime / workertime; costs drain evenly over that time.
| Ours | Classic role match | metal / energy / buildtime |
|---|---|---|
| Grunt | infantry kbot | 53 / 697 / 1452 (14.5 s from a lab) |
| Lancer | rocket kbot | 117 / 964 / 1946 |
| Dart | fast attack vehicle | 37 / 564 / 1465 |
| Bulwark | medium tank | 165 / 1246 / 2404 |
| Titan | heavy assault tank | 467 / 2994 / 8675 |
| Howler | artillery vehicle | 264 / 2140 / 4530 |
| Hawk / Thunderhead / Pelican / Kestrel / Peregrine | fighter / bomber / transport / con plane / scout | classic costs, 55% build time, plant W=200 -> fighter ~25 s alone, ~10 s with Commander assisting |
| Corsair / Eel / Tender | destroyer / sub / con ship | 898/4537/13391, 1151/3724/9894, 255/2130/5121 |
| Extractor / Solar / Wind / Tidal / Geo / Fusion | same | 50/521/1800, 145/760/2495, 52/509/1603, 82/768/2188, 520/9568/13078, 5130/36058/93768 |
| Sentry Laser / Bastion / Longreach | LLT / heavy laser tower / long-range plasma | 262/2546/4662, 584/5398/9575, 4184/64680/85185 |
Economy: start 1000/1000 storage, Commander +1 metal +25 energy, extractor ~2 m/s, solar 20, geo 250, fusion 1000,
metal maker 60 e -> 1 m, wrecks keep 60% of metal, trees give energy, rocks give metal. Repairs are free.
Deviation: aircraft build faster than the original (55%) per Ryan's request; Hover Plant cheaper (1100/3300/11000) so islands play well.

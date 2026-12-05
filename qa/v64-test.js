'use strict';
/* v6.4: AI difficulty (easy/medium/hard), determinism, old saves default to medium. */
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok', m); };
const Sim = require('../sim.js');

assert(Sim.normDiff() === 'medium' && Sim.normDiff('EASY') === 'easy' && Sim.normDiff('nope') === 'medium', 'normDiff defaults and aliases');
assert(Sim.DIFFS.join() === 'easy,medium,hard', 'DIFFS list');

function run(diff, ticks, seed) {
  const S = Sim.createGame({ map: 'highlands', seed: seed || 11, players: [
    { color: 'blue', name: 'A' },
    { color: 'red', name: 'B', ai: true, diff }
  ]});
  let firstWave = 0;
  for (let i = 0; i < ticks; i++) {
    Sim.step(S, []);
    if (!firstWave) {
      const atk = S.ents.some(e => e.owner === 1 && e.kind === 'unit' && e.order && (e.order.am || e.order.t === 'attack' || (e.order.t === 'move' && e.order.am)));
      if (atk) firstWave = S.tick;
    }
  }
  const pl = S.players[1];
  const army = S.ents.filter(e => e.owner === 1 && e.kind === 'unit' && !Sim.DEFS[e.type].W).length;
  const blds = S.ents.filter(e => e.owner === 1 && e.kind === 'building').length;
  return { S, im: pl.im, ie: pl.ie, m: pl.m, army, blds, firstWave, hash: Sim.hash(S), diff: pl.diff };
}

{
  const a = run('hard', 2400), b = run('hard', 2400);
  assert(a.hash === b.hash, 'hard is deterministic (same seed, same hash ' + a.hash + ')');
  const c = run('easy', 2400), d = run('easy', 2400);
  assert(c.hash === d.hash, 'easy is deterministic');
  const e = run('medium', 2400), f = run('medium', 2400);
  assert(e.hash === f.hash, 'medium is deterministic');
}

{
  const easy = run('easy', 12000), med = run('medium', 12000), hard = run('hard', 12000);
  console.log('at 12000', { easy: { im: +easy.im.toFixed(2), army: easy.army, blds: easy.blds, wave: easy.firstWave }, med: { im: +med.im.toFixed(2), army: med.army, blds: med.blds, wave: med.firstWave }, hard: { im: +hard.im.toFixed(2), army: hard.army, blds: hard.blds, wave: hard.firstWave } });
  assert(easy.diff === 'easy' && med.diff === 'medium' && hard.diff === 'hard', 'diff stored on players');
  assert(easy.im < med.im && med.im < hard.im, 'income easy < medium < hard (' + [easy.im, med.im, hard.im].map(x => x.toFixed(2)).join(' < ') + ')');
  assert(easy.blds <= hard.blds, 'hard has at least as many buildings as easy (' + easy.blds + ' vs ' + hard.blds + ')');
  // easy first wave is delayed (10800); hard may already be producing/attacking
  if (easy.firstWave && hard.firstWave) assert(hard.firstWave <= easy.firstWave, 'hard attacks no later than easy');
}

{
  const S = Sim.createGame({ map: 'highlands', seed: 3, players: [{ color: 'blue', name: 'A' }, { color: 'red', name: 'B', ai: true }] });
  assert(S.players[1].diff === 'medium', 'unspecified diff is medium');
  const raw = JSON.parse(Sim.serialize(S));
  raw.players.forEach(p => { delete p.diff; });
  raw.cfg.players.forEach(p => { delete p.diff; });
  const L = Sim.deserialize(JSON.stringify(raw));
  assert(L.players.every(p => p.diff === 'medium'), 'old save without diff defaults to medium');
}

{
  // cap: hard starting resources are a mild bonus; human is unchanged
  const S = Sim.createGame({ map: 'highlands', seed: 5, players: [
    { color: 'blue', name: 'You' },
    { color: 'red', ai: true, diff: 'hard' },
    { color: 'green', ai: true, diff: 'easy' }
  ]});
  assert(S.players[0].m === 1000 && S.players[0].diff === 'medium', 'human start unchanged');
  assert(S.players[1].diff === 'hard' && S.players[2].diff === 'easy', 'per-AI difficulty is stored');
  Sim.step(S, []);
  assert(S.players[1].im > S.players[2].im, 'hard income bonus is already above easy on tick 1');
}

console.log('v6.4 difficulty tests passed');

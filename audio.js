'use strict';
/* Total Siege - procedural audio (Web Audio). Every sound and the music are synthesized at runtime: no samples. */
const Audio2 = (() => {
  let ac = null, master, sfx, mus, noiseBuf, vol = +(localStorage.getItem('ts_vol') ?? 0.8), muted = localStorage.getItem('ts_mute') === '1', musicOn = localStorage.getItem('ts_music') !== '0', sfxOn = localStorage.getItem('ts_sfx') !== '0', listener = { x: 0, y: 0, z: 1 };
  const recent = {};
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : vol; master.connect(ac.destination);
    const comp = ac.createDynamicsCompressor(); comp.connect(master);
    sfx = ac.createGain(); sfx.gain.value = sfxOn ? .9 : 0; sfx.connect(comp); mus = ac.createGain(); mus.gain.value = musicOn ? .32 : 0; mus.connect(comp);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // iOS unlock: play a silent buffer
    const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0);
    startMusic();
  }
  const now = () => ac.currentTime;
  function env(g, t, a, peak, dcy) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
  function noise(t, dur, f0, f1, q, peak, type, out) { const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = type || 'lowpass'; f.Q.value = q || 1; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); const g = ac.createGain(); env(g, t, .005, peak, dur); s.connect(f); f.connect(g); g.connect(out || sfx); s.start(t, Math.random()); s.stop(t + dur + .1); }
  function tone(t, dur, f0, f1, type, peak, out, a) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = ac.createGain(); env(g, t, a || .005, peak, dur); o.connect(g); g.connect(out || sfx); o.start(t); o.stop(t + dur + .1); }
  function gainAt(x, y) { if (x == null) return 1; const dx = x - listener.x, dy = y - listener.y, d = Math.hypot(dx, dy) * Math.max(.6, listener.z); return Math.max(0, 1 - d / 1400); }
  function limit(key, ms) { const t = performance.now(); if (recent[key] && t - recent[key] < ms) return false; recent[key] = t; return true; }
  function weapon(w, x, y) {
    if (!ac || muted) return; const k = gainAt(x, y); if (k < .05 || !limit('w' + w, w === 'laser' ? 45 : 70)) return; const t = now();
    if (w === 'laser') { tone(t, .14, 1500 + Math.random() * 300, 260, 'sawtooth', .07 * k); tone(t, .1, 3000, 900, 'square', .02 * k); }
    else if (w === 'cannon') { noise(t, .35, 1800, 120, .7, .35 * k); tone(t, .25, 110, 40, 'sine', .4 * k); }
    else if (w === 'rocket') { noise(t, .5, 600, 2400, 2, .18 * k, 'bandpass'); tone(t, .3, 220, 90, 'sawtooth', .05 * k); }
    else if (w === 'aa') { noise(t, .3, 2500, 5000, 3, .1 * k, 'bandpass'); tone(t, .2, 900, 1800, 'triangle', .04 * k); }
    else if (w === 'plasma') { tone(t, .5, 180, 45, 'sawtooth', .18 * k); noise(t, .6, 900, 80, 1, .3 * k); tone(t, .35, 600, 120, 'sine', .08 * k); }
    else if (w === 'torp' || w === 'depth') { tone(t, .6, 90, 60, 'sine', .25 * k); noise(t, .5, 400, 200, 4, .12 * k, 'bandpass'); }
    else if (w === 'bomb') { noise(t, .6, 2000, 300, 1, .08 * k, 'bandpass'); }
  }
  function boom(size, x, y) {
    if (!ac || muted) return; const k = size >= 3 ? 1 : gainAt(x, y); if (k < .05 || !limit('b' + size, size ? 60 : 40)) return; const t = now(), dur = [.4, .8, 1.4, 2.6, 5][size] || .6;
    noise(t, dur, [1500, 1200, 900, 700, 500][size], 40, .8, [.25, .45, .6, .8, 1][size] * k);
    tone(t, dur * .8, [90, 70, 55, 45, 35][size], 25, 'sine', [.3, .5, .6, .8, 1][size] * k);
    if (size >= 2) noise(t + .05, dur * 1.2, 300, 40, .5, .4 * k);
  }
  function ui(kind) {
    if (!ac || muted || !limit('u' + kind, 120)) return; const t = now();
    if (kind === 'select') { const base = 520 + Math.random() * 80; voice(t, [base, base * 1.25], .05); }
    else if (kind === 'ack') { const base = 440 + Math.random() * 60; voice(t, [base * 1.5, base, base * 1.33], .045); }
    else if (kind === 'built') { tone(t, .18, 660, 0, 'triangle', .12); tone(t + .14, .3, 990, 0, 'triangle', .12); }
    else if (kind === 'unit') { tone(t, .12, 523, 0, 'square', .05); tone(t + .1, .12, 784, 0, 'square', .05); tone(t + .2, .25, 1046, 0, 'triangle', .07); }
    else if (kind === 'click') tone(t, .04, 1200, 800, 'square', .04);
    else if (kind === 'error') { tone(t, .12, 220, 0, 'square', .08); tone(t + .13, .18, 180, 0, 'square', .08); }
  }
  function voice(t, notes, dur) { // formant-filtered blips: robotic "acknowledged" chirps
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 3; const g = ac.createGain(); g.gain.value = 1; f.connect(g); g.connect(sfx);
    notes.forEach((n, i) => tone(t + i * (dur + .015), dur, n, n * .97, 'sawtooth', .22, f));
  }
  function alert(kind) {
    if (!ac || muted || !limit('a' + kind, 9000)) return; const t = now();
    if (kind === 'lowE') { tone(t, .25, 600, 0, 'square', .07); tone(t + .3, .35, 400, 0, 'square', .07); }
    else if (kind === 'lowM') { tone(t, .25, 500, 0, 'triangle', .1); tone(t + .3, .35, 350, 0, 'triangle', .1); }
    else if (kind === 'attack') alarm('default');
    else if (kind === 'launch') { for (let i = 0; i < 6; i++) tone(t + i * .4, .3, 700, 500, 'sawtooth', .08); }
  }
  // Loud alarm. pack is a cosmetic voice id; default is the standard klaxon. Throttled by the caller per area.
  function alarm(pack) {
    if (!ac || muted || !limit('alarm', 2500)) return;
    const t = now(), id = pack || 'default';
    if (id === 'arcade') {
      for (let i = 0; i < 6; i++) tone(t + i * .12, .1, i % 2 ? 880 : 1320, 0, 'square', .42);
    } else if (id === 'scifi') {
      tone(t, .55, 420, 980, 'sine', .4); tone(t + .28, .55, 980, 360, 'sine', .36);
      tone(t, .7, 180, 90, 'triangle', .28);
    } else if (id === 'military') {
      for (let i = 0; i < 4; i++) { noise(t + i * .28, .2, 900, 180, .7, .5); tone(t + i * .28, .22, 220, 110, 'sawtooth', .34); }
    } else {
      for (let i = 0; i < 4; i++) { tone(t + i * .24, .18, 740, 420, 'square', .4); tone(t + i * .24, .2, 140, 70, 'sine', .32); }
    }
  }
  function elimSting(pack) {
    if (!ac || muted || !limit('elim', 700)) return;
    const t = now(), id = pack || 'default';
    if (id === 'arcade') { tone(t, .2, 660, 0, 'square', .4); tone(t + .18, .35, 220, 80, 'square', .45); }
    else if (id === 'scifi') { tone(t, .7, 880, 90, 'sine', .42); tone(t + .15, .5, 440, 110, 'triangle', .3); }
    else if (id === 'military') { noise(t, .45, 600, 80, .6, .5); tone(t, .55, 160, 50, 'sawtooth', .4); }
    else { tone(t, .45, 196, 55, 'sawtooth', .45); noise(t, .6, 400, 60, .5, .4); tone(t + .12, .35, 98, 40, 'sine', .4); }
  }
  // build hum: continuous while nanolathes run near camera
  let hum = null;
  function setHum(level) {
    if (!ac) return; if (!hum) { const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 110; o2.frequency.value = 111.5; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6; g.gain.value = 0; o1.connect(f); o2.connect(f); f.connect(g); g.connect(sfx); o1.start(); o2.start(); const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 5; lg.gain.value = 300; lfo.connect(lg); lg.connect(f.frequency); lfo.start(); hum = g; }
    hum.gain.setTargetAtTime(muted ? 0 : Math.min(.08, level * .03), now(), .15);
  }
  // ---------- procedural orchestral-style score ----------
  let mt = 0, step16 = 0, musicTimer = null;
  const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [50, 53, 57], [52, 56, 59], [52, 56, 59]]; // Am F C G Am Dm E E
  const mel = [76, null, 74, 72, 71, null, 72, 74, 76, null, 79, 77, 76, null, 74, null, 72, null, 71, 69, 71, null, 72, 74, 71, null, 69, null, 68, null, null, null];
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  function strings(t, notes, dur) { for (const n of notes) for (const det of [-6, 5]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100; const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.025, t + dur * .35); g.gain.linearRampToValueAtTime(0.0001, t + dur); o.connect(f); f.connect(g); g.connect(mus); o.start(t); o.stop(t + dur + .05); } }
  function brass(t, n, dur) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(2200, t + .08); f.frequency.linearRampToValueAtTime(900, t + dur); const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.06, t + .05); g.gain.linearRampToValueAtTime(.0001, t + dur); o.connect(f); f.connect(g); g.connect(mus); o.start(t); o.stop(t + dur + .05); }
  function timp(t, n, a) { tone(t, .9, midi(n), midi(n) * .85, 'sine', .35 * a, mus); noise(t, .25, 500, 80, 1, .12 * a, 'lowpass', mus); }
  function bass(t, n) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(150, t + .18); const g = ac.createGain(); env(g, t, .005, .07, .18); o.connect(f); f.connect(g); g.connect(mus); o.start(t); o.stop(t + .3); }
  function startMusic() {
    if (musicTimer) return;
    const bpm = 96, s16 = 60 / bpm / 4; mt = now() + .2;
    musicTimer = setInterval(() => {
      if (!ac || !musicOn) return;
      while (mt < now() + .3) {
        const bar = Math.floor(step16 / 16) % prog.length, ch = prog[bar], st = step16 % 16;
        if (st === 0) { strings(mt, ch.map(n => n - 12).concat([ch[0]]), s16 * 16); timp(mt, ch[0] - 24, 1); }
        if (st === 8) timp(mt, ch[0] - 24, .6);
        if (st % 2 === 0) bass(mt, ch[0] - 24 + (st % 4 === 2 ? 12 : 0));
        if (st % 4 === 0 && Math.floor(step16 / 128) % 2 === 1) { const n = mel[Math.floor(step16 / 4) % mel.length]; if (n) brass(mt, n - 12, s16 * 4); }
        if (st === 14 && bar % 2 === 1) timp(mt, ch[0] - 24, .4);
        mt += s16; step16++;
      }
    }, 100);
  }
  function setMute(m) { muted = m; localStorage.setItem('ts_mute', m ? '1' : '0'); if (master) master.gain.value = muted ? 0 : vol; }
  function setMusic(on) { musicOn = !!on; localStorage.setItem('ts_music', on ? '1' : '0'); if (mus) mus.gain.setTargetAtTime(on ? .32 : 0, ac.currentTime, .05); }
  function setSfx(on) { sfxOn = !!on; localStorage.setItem('ts_sfx', on ? '1' : '0'); if (sfx) sfx.gain.setTargetAtTime(on ? .9 : 0, ac.currentTime, .05); }
  function setVol(v) { vol = v; localStorage.setItem('ts_vol', v); if (master && !muted) master.gain.value = v; }
  return { init, weapon, boom, ui, alert, alarm, elimSting, setHum, setMute, setVol, setMusic, setSfx, get musicOn() { return musicOn; }, get sfxOn() { return sfxOn; }, get muted() { return muted; }, get vol() { return vol; }, setListener(x, y, z) { listener = { x, y, z }; } };
})();

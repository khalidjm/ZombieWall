const $ = s => document.querySelector(s);
// ---- sound: everything is synthesized with WebAudio, no audio files ----
// mode: 2 = sound + music, 1 = sound only, 0 = muted
const SND = { ctx: null, master: null, sfxG: null, musG: null, noise: null, mode: 2, last: {} };
try { SND.mode = +(localStorage.getItem('zombiewall.snd') ?? 2); } catch {} // storage can be blocked
const MUS = { step: 0, next: 0, timer: 0 };
const mtof = m => 440 * 2 ** ((m - 69) / 12);
const R = (a, b) => a + Math.random() * (b - a);
function gainNode(to, v) { const g = SND.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
function audioInit() {
  if (SND.ctx) { if (SND.ctx.state !== 'running') SND.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const a = SND.ctx = new AC();
  const comp = a.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(a.destination);
  SND.master = gainNode(comp, 1);
  SND.sfxG = gainNode(SND.master, .5);
  SND.musG = gainNode(SND.master, .2);
  const buf = a.createBuffer(1, a.sampleRate, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  SND.noise = buf;
  const s = a.createBufferSource(); s.buffer = a.createBuffer(1, 1, 22050); s.connect(a.destination); s.start(0); // iOS unlock inside the tap
  applyMode();
  MUS.next = a.currentTime + .15; MUS.timer = setInterval(musTick, 70);
}
function applyMode() {
  $('#snd').innerHTML = icon('snd' + SND.mode, ['🔇', '🔈', '🔊'][SND.mode]);
  if (!SND.ctx) return;
  const t = SND.ctx.currentTime;
  SND.master.gain.setTargetAtTime(SND.mode ? 1 : 0, t, .05);
  SND.musG.gain.setTargetAtTime(SND.mode === 2 ? .2 : 0, t, .2);
}
$('#snd').onclick = () => { SND.mode = (SND.mode + 2) % 3; try { localStorage.setItem('zombiewall.snd', SND.mode); } catch {} audioInit(); applyMode(); };
applyMode();
addEventListener('pointerdown', audioInit, true);
addEventListener('touchend', audioInit, true);
document.addEventListener('visibilitychange', () => { if (SND.ctx) document.hidden ? SND.ctx.suspend() : SND.ctx.resume(); });

// stops 40 soldiers firing at once from turning into noise
function gate(name, gap) { const t = SND.ctx.currentTime; if ((SND.last[name] || 0) > t - gap) return false; SND.last[name] = t; return true; }
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + dec); }
function noise(t, { f = 1000, q = 1, type = 'bandpass', peak = .5, a = .002, dec = .1, sweep = 0, out = SND.sfxG }) {
  const c = SND.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = SND.noise;
  fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
  if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, t + a + dec);
  env(g, t, a, peak, dec);
  s.connect(fl); fl.connect(g); g.connect(out);
  s.start(t, Math.random() * .8); s.stop(t + a + dec + .05);
}
function tone(t, { f = 440, to = 0, type = 'square', peak = .2, a = .005, dec = .15, det = 0, out = SND.sfxG }) {
  const c = SND.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.detune.value = det; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + dec);
  env(g, t, a, peak, dec);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + a + dec + .05);
}
const SFX = {
  shot(kind) {
    const t = SND.ctx.currentTime;
    if (kind === 'tip') { if (!gate('tip', .07)) return; noise(t, { f: R(1800, 2400), q: .8, peak: .35, dec: .07 }); tone(t, { f: 180, to: 60, type: 'triangle', peak: .22, dec: .06 }); }
    else if (kind === 'near') { if (!gate('near', .045)) return; noise(t, { f: R(2600, 3300), q: 1.2, peak: .2, dec: .035 }); }
    else if (kind === 'pierce') { if (!gate('pierce', .15)) return; noise(t, { f: 1400, q: .6, peak: .5, dec: .18, sweep: 400 }); tone(t, { f: 900, to: 120, type: 'sawtooth', peak: .1, dec: .12 }); noise(t + .06, { f: 3000, q: 2, peak: .05, dec: .3 }); }
    else if (kind === 'splash') { if (!gate('thump', .12)) return; tone(t, { f: 150, to: 50, type: 'sine', peak: .4, dec: .12 }); noise(t, { f: 500, type: 'lowpass', peak: .18, dec: .08 }); }
    else if (kind === 'cone') { if (!gate('cone', .09)) return; noise(t, { f: R(600, 900), q: .5, peak: .16, a: .02, dec: .16, sweep: 300 }); }
    else if (kind === "nade") { if (!gate("nade", .1)) return; tone(t, { f: 260, to: 120, type: "triangle", peak: .15, dec: .08 }); }
    else if (kind === "rocket") { if (!gate("rocket", .15)) return; noise(t, { f: 700, q: .5, peak: .4, a: .02, dec: .35, sweep: 2500 }); }
    else if (kind === "shotgun") { if (!gate("shotgun", .12)) return; noise(t, { f: 1200, q: .5, peak: .5, dec: .12, sweep: 300 }); tone(t, { f: 120, to: 50, type: "sine", peak: .3, dec: .1 }); }
    else if (kind === "volt") { if (!gate("volt", .1)) return; tone(t, { f: R(900, 1300), to: 200, type: "sawtooth", peak: .08, dec: .1 }); noise(t, { f: 4000, q: 2, peak: .15, dec: .08 }); }
    else if (kind === "net") { if (!gate("net", .12)) return; noise(t, { f: 500, q: .7, peak: .18, a: .03, dec: .2, sweep: 1500 }); }
    else if (kind === "mortar") { if (!gate("mortar", .15)) return; tone(t, { f: 95, to: 40, type: "sine", peak: .5, dec: .2 }); noise(t, { f: 350, type: "lowpass", peak: .3, dec: .15 }); }
    else if (kind === "dushka") { if (!gate("dushka", .06)) return; noise(t, { f: R(1500, 1900), q: 1, peak: .3, dec: .05 }); tone(t, { f: 140, to: 60, type: "square", peak: .07, dec: .04 }); }
    else if (kind === "gun") { if (!gate("gun", .07)) return; noise(t, { f: R(900, 1200), q: .6, peak: .42, dec: .07, sweep: 350 }); tone(t, { f: 130, to: 45, type: "triangle", peak: .3, dec: .07 }); }
    else if (kind === "cmd") { if (!gate("cmd", .1)) return; noise(t, { f: 2000, q: 1, peak: .3, dec: .06 }); tone(t, { f: 220, to: 70, type: "square", peak: .08, dec: .05 }); }
  },
  boom() { if (!gate('boom', .08)) return; const t = SND.ctx.currentTime; noise(t, { f: 900, type: 'lowpass', peak: .55, dec: .45, sweep: 80 }); tone(t, { f: 90, to: 30, type: 'sine', peak: .5, dec: .35 }); },
  die(type) {
    const small = type === 'walk' || type === 'run';
    if (small ? !gate('die', .06) || Math.random() < .5 : !gate('dieH', .1)) return;
    const t = SND.ctx.currentTime, big = type === 'giant' ? 3 : type === 'heavy' ? 1.6 : 1;
    noise(t, { f: R(500, 800) / big, q: 2, peak: .16, dec: .09 * big });
    tone(t, { f: R(140, 200) / big, to: R(60, 90) / big, type: 'sawtooth', peak: .05 * big, a: .01, dec: .18 * big });
  },
  gunhot() { const t = SND.ctx.currentTime; noise(t, { f: 5000, type: 'highpass', peak: .2, a: .02, dec: .9 }); tone(t, { f: 700, to: 300, peak: .06, dec: .12 }); },
  over() { const t = SND.ctx.currentTime; tone(t, { f: 220, to: 110, type: 'square', peak: .16, dec: .25 }); tone(t + .12, { f: 165, to: 80, type: 'square', peak: .14, dec: .3 }); },
  giant() { const t = SND.ctx.currentTime; for (let i = 0; i < 3; i++) tone(t + i * .05, { f: 70 + i * 7, to: 40, type: 'sawtooth', peak: .22, a: .15, dec: 1.1, det: i * 12 }); noise(t, { f: 300, type: 'lowpass', peak: .3, a: .2, dec: 1 }); },
  boss() { const t = SND.ctx.currentTime; for (const d of [0, .3]) { tone(t + d, { f: 110, type: 'sawtooth', peak: .14, dec: .25 }); noise(t + d, { f: 150, type: 'lowpass', peak: .4, dec: .2 }); } },
  buy() { if (!gate('buy', .04)) return; const t = SND.ctx.currentTime; tone(t, { f: R(980, 1050), peak: .07, dec: .05 }); tone(t + .04, { f: 1480, peak: .05, dec: .07 }); },
  wall() { const t = SND.ctx.currentTime; noise(t, { f: 200, type: 'lowpass', peak: .6, dec: .3 }); tone(t, { f: 110, to: 55, type: 'triangle', peak: .4, dec: .3 }); noise(t + .15, { f: 1500, peak: .12, dec: .2 }); },
  pick() { const t = SND.ctx.currentTime; [523, 659, 784].forEach((f, i) => tone(t + i * .07, { f, peak: .09, dec: .12 })); },
  win(city) {
    const t = SND.ctx.currentTime, n = city ? [523, 659, 784, 1047, 784, 1047] : [392, 523, 659, 784];
    n.forEach((f, i) => { tone(t + i * .11, { f, peak: .11, dec: .22 }); tone(t + i * .11, { f: f / 2, type: 'triangle', peak: .12, dec: .25 }); });
  },
  skill(id) {
    const t = SND.ctx.currentTime;
    if (id === "oil") { noise(t, { f: 400, type: "lowpass", peak: .5, a: .05, dec: .9, sweep: 1500 }); noise(t + .2, { f: 3000, q: .5, peak: .15, a: .1, dec: .8 }); }
    else if (id === "air") { tone(t, { f: 300, to: 180, type: "sawtooth", peak: .12, a: .3, dec: 1.2 }); noise(t, { f: 600, peak: .2, a: .4, dec: 1 }); }
    else if (id === "sand") noise(t, { f: 800, q: .3, peak: .35, a: .6, dec: 2, sweep: 300 });
    else if (id === "rage") [330, 440, 554, 660].forEach((f, i) => tone(t + i * .06, { f, type: "sawtooth", peak: .1, dec: .2 }));
    else if (id === "bolt") { noise(t, { f: 4000, type: "highpass", peak: .6, dec: .25 }); tone(t, { f: 1200, to: 80, type: "sawtooth", peak: .2, dec: .3 }); noise(t + .1, { f: 120, type: "lowpass", peak: .5, dec: .8 }); }
    else if (id === "mines") [0, .08, .16].forEach(d => tone(t + d, { f: 1800, type: "square", peak: .06, dec: .04 }));
    else if (id === "arty") { tone(t, { f: 1400, to: 500, type: "sine", peak: .1, a: .05, dec: .6 }); }
    else if (id === "fire") noise(t, { f: 500, q: .4, peak: .5, a: .1, dec: 1.5, sweep: 1200 });
    else if (id === "drone") tone(t, { f: 180, type: "sawtooth", peak: .08, a: .2, dec: 1.5, det: 15 });
    else if (id === "mend") [523, 659, 784, 1047].forEach((f, i) => tone(t + i * .08, { f, type: "sine", peak: .15, dec: .3 }));
  },
  rock() { const t = SND.ctx.currentTime; noise(t, { f: 300, type: "lowpass", peak: .6, dec: .25 }); tone(t, { f: 80, to: 40, type: "sine", peak: .4, dec: .2 }); },
  roar() { const t = SND.ctx.currentTime; for (let i = 0; i < 4; i++) tone(t + i * .03, { f: 95 + i * 9, to: 60, type: "sawtooth", peak: .16, a: .1, dec: 1.4, det: i * 20 }); },
  kami() { this.boom(); this.wall(); },
  gdown() { const t = SND.ctx.currentTime; tone(t, { f: 160, to: 30, type: "sawtooth", peak: .3, a: .05, dec: 1.2 }); noise(t + .3, { f: 200, type: "lowpass", peak: .6, dec: .6 }); },
  coin() { const t = SND.ctx.currentTime; tone(t, { f: 1320, type: "square", peak: .07, dec: .06 }); tone(t + .07, { f: 1760, type: "square", peak: .07, dec: .15 }); },
  chest() { const t = SND.ctx.currentTime; noise(t, { f: 400, type: "lowpass", peak: .3, dec: .15 }); [659, 784, 988, 1319].forEach((f, i) => tone(t + .15 + i * .07, { f, type: "triangle", peak: .14, dec: .25 })); },
  wave() { const t = SND.ctx.currentTime; tone(t, { f: 440, type: "square", peak: .08, dec: .15 }); tone(t + .15, { f: 660, type: "square", peak: .08, dec: .25 }); },
  lose() { const t = SND.ctx.currentTime; [392, 370, 349, 262].forEach((f, i) => tone(t + i * .22, { f, peak: .11, dec: .3 })); tone(t + .88, { f: 131, type: 'triangle', peak: .2, dec: .8 }); },
};
sfx = (name, arg) => { try { if (SND.ctx && SND.mode && SND.ctx.state === "running" && SFX[name]) SFX[name](arg); } catch (e) { console.warn(e); } }; // a sound must never break the game

// Music: a tense A-minor loop (Am F Dm E); faster with a snare on boss levels, a soft pad between battles.
function musTick() {
  const c = SND.ctx;
  if (c.state !== 'running' || SND.mode < 2) { MUS.next = c.currentTime + .1; return; }
  const boss = B.info.boss, spb = 60 / (boss ? 126 : 104) / 2, o = SND.musG;
  while (MUS.next < c.currentTime + .25) {
    const s = MUS.step % 32, bar = s >> 3, i = s & 7, root = [45, 41, 38, 40][bar], t = MUS.next;
    if (paused || B.phase !== 'play') {
      if (i === 0) { tone(t, { f: mtof(root), type: 'triangle', peak: .18, a: .4, dec: 1.6, out: o }); tone(t, { f: mtof(root + 19), type: 'sine', peak: .05, a: .5, dec: 1.4, out: o }); }
    } else {
      tone(t, { f: mtof(root + (i === 3 || i === 7 ? 12 : 0)), type: 'triangle', peak: .3, dec: spb * .9, out: o });
      if (i % 4 === 0) tone(t, { f: 120, to: 40, type: 'sine', peak: .5, dec: .15, out: o });
      if (i % 2) noise(t, { f: 7000, type: 'highpass', peak: .05, dec: .03, out: o });
      if (boss && i % 4 === 2) noise(t, { f: 1800, q: .7, peak: .22, dec: .1, out: o });
      const k = [0, 3, 6].indexOf(i);
      if ((bar === 1 || bar === 3) && k >= 0) tone(t, { f: mtof(root + 24 + [0, bar === 3 ? 4 : 3, 7][k]), peak: .06, dec: spb * 1.6, out: o });
    }
    MUS.next += spb; MUS.step++;
  }
}

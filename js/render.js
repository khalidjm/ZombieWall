// ===== Renderer: soft vector art on canvas. Reads S and B, never changes the rules. =====
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let W = 0, Hc = 0, TOP = 60, DPR = 1, Z = 10, WX = 0, GY = 0, shake = 0;
CanvasRenderingContext2D.prototype.roundRect ||= function (x, y, w, h) { this.rect(x, y, w, h); }; // iOS before 16: square corners
const LAP = 24; // the sheet below covers this much of the canvas (--lap in the CSS)
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const P = []; // particles, world coordinates
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  const r = cv.getBoundingClientRect();
  W = r.width; Hc = r.height;
  const city = document.querySelector('#top .city').getBoundingClientRect();
  GY = Hc - LAP - 66;
  TOP = Math.min(city.bottom - r.top + 20, GY * .4); // the wall and army stay below the city name, except on short screens
  cv.width = Math.round(W * DPR); cv.height = Math.round(Hc * DPR);
}
addEventListener('resize', resize);

// Wall on the right, the horde comes from the left.
function camera() {
  WX = W * .8;
  Z = Math.min((GY - TOP) / Math.max(9, B.H + 3), (WX - 4) / 18);
}
const sx = x => WX - x * Z, sy = y => GY - y * Z;
const wx = px => (WX - px) / Z; // screen x -> world x
// What is under a finger: { x: metres from the wall, y: height, z: the zombie or null }, null on the wall.
function pickAt(x, y) {
  let hit = null, best = 30;
  for (const z of B.Z) { if (!inView(B, z)) continue; const e = Math.hypot(sx(zx(B, z)) - x, sy(zy(B, z) + .9) - y); if (e < best) { best = e; hit = z; } }
  return hit ? { x: zx(B, hit), y: zy(B, hit), z: hit } : x < sx(0) ? { x: wx(x), y: 0, z: null } : null;
}
function sight() { return Z ? wx(0) - .3 : 99; } // metres from the wall that the screen shows
function dropAt() { return [sx(B.drop.x), sy(B.drop.y) - 10]; } // supply crate on screen
let G = ctx; // where shapes are drawn: the screen, or a cached layer
function rr(x, y, w, h, r, c) { G.fillStyle = c; G.beginPath(); G.roundRect(x, y, w, h, r); G.fill(); }
function px(x, y, w, h, c) { w = Math.max(1, w); h = Math.max(1, h); rr(x, y, w, h, Math.min(w, h) * .32, c); }
function dot(x, y, r, c) { G.fillStyle = c; G.beginPath(); G.arc(x, y, r, 0, 7); G.fill(); }
function limb(x1, y1, x2, y2, w, c) { G.strokeStyle = c; G.lineWidth = w; G.lineCap = 'round'; G.beginPath(); G.moveTo(x1, y1); G.lineTo(x2, y2); G.stroke(); }
function glow(x, y, r, c, a = 1) { const g = G.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, c.slice(0, 7) + '00'); G.globalAlpha = a; G.fillStyle = g; G.fillRect(x - r, y - r, r * 2, r * 2); G.globalAlpha = 1; }
function fade(x0, y0, x1, y1, ...stops) { const g = G.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; }
// Still scenery is painted once into its own canvas and reused until its key changes.
const layers = {};
function layer(name, key, paint) {
  key += `|${W}|${Hc}|${DPR}`;
  let L = layers[name];
  if (!L) L = layers[name] = { c: document.createElement('canvas') };
  if (L.key !== key) {
    L.key = key; L.c.width = cv.width; L.c.height = cv.height;
    G = L.c.getContext('2d'); G.scale(DPR, DPR); paint(); G = ctx;
  }
  ctx.drawImage(L.c, 0, 0, W, Hc);
}
const hash = n => { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); };

function hills(c, n, base, amp, col) {
  G.fillStyle = col; G.beginPath(); G.moveTo(0, GY);
  for (let x = 0; x <= W + 8; x += 8) G.lineTo(x, base - amp * (.5 + .3 * Math.sin(x / 47 + c * n) + .2 * Math.sin(x / 19 + c * 3 + n)));
  G.lineTo(W, GY); G.fill();
}
function paintBack(ci, c) {
  const [s0, s1] = ci.sky;
  G.fillStyle = fade(0, 0, 0, GY, s0, s0, s1); G.fillRect(0, 0, W, GY);
  for (let i = 0; i < 46; i++) dot(hash(i + c) * W, hash(i * 3 + c) * GY * .6, .5 + hash(i * 7) * .8, `rgba(255,255,255,${.15 + hash(i * 7) * .6})`);
  const mx = W * .3, my = TOP + (GY - TOP) * .5;
  glow(mx, my, 90, '#fff1cfaa', .55); dot(mx, my, 17, '#fff6e0');
  dot(mx - 5, my - 3, 3.4, '#e6d8b8'); dot(mx + 5, my + 5, 2.4, '#e6d8b8'); dot(mx + 4, my - 7, 1.7, '#e6d8b8');
  G.globalAlpha = .1; G.fillStyle = '#fff';
  for (let i = 0; i < 5; i++) { G.beginPath(); G.ellipse(hash(i * 5 + c) * W, TOP + (GY - TOP) * (.2 + .42 * hash(i + c * 2)), 50 + hash(i * 9) * 50, 3 + hash(i) * 4, 0, 0, 7); G.fill(); }
  G.globalAlpha = 1;
  glow(W * .35, GY, W * .7, s1 + 'ff', .75); // light behind the horizon
  hills(c, 2, GY - 34, 40, s0 + '55'); hills(c, 5, GY - 14, 30, s0 + '77');
  // far skyline, lit windows
  for (let x = -6, i = 0; x < W; i++) {
    const w = 20 + hash(i + c * 9) * 28, h = 20 + hash(i * 5 + c) * 42, y = GY - h;
    G.fillStyle = fade(0, y, 0, GY, s0 + 'dd', s0 + '66'); G.beginPath(); G.roundRect(x, y, w, h + 2, [3, 3, 0, 0]); G.fill();
    for (let a = 0; a < 5; a++) if (hash(i * 17 + a) > .55) rr(x + 4 + (a % 2) * (w - 13), y + 6 + a * 6, 3, 3.6, .8, '#ffd98a88');
    x += w + 3;
  }
  const d = ci.deco;
  for (let i = 0; i < 7; i++) {
    const x = (i * 71 + 20) % (WX - 20), base = GY - 2;
    if (d === 'palm') {
      const h = 50 + hash(i * 3) * 16, tx = x + 5 - hash(i) * 10, ty = base - h;
      G.lineCap = 'round'; G.strokeStyle = '#17110c'; G.lineWidth = 4; G.beginPath(); G.moveTo(x, base + 2); G.quadraticCurveTo(x + 3, base - h * .5, tx, ty); G.stroke();
      G.strokeStyle = '#1b2e14'; G.lineWidth = 2.6;
      for (let a = 0; a < 8; a++) { const t = -2.95 + a * .39, r = 17; G.beginPath(); G.moveTo(tx, ty); G.quadraticCurveTo(tx + Math.cos(t) * r * .7, ty + Math.sin(t) * r - 3, tx + Math.cos(t) * r * 1.15, ty + Math.sin(t) * r * .9 + 6 + (a % 2) * 3); G.stroke(); }
    }
    else if (d === 'reed') { for (let a = 0; a < 5; a++) px(x + a * 4, base - 20 - (a * 7) % 12, 2, 24, '#1d2b1fbb'); }
    else if (d === 'rail') { px(x, base - 30, 30, 22, '#1c1a2299'); px(x + 4, base - 26, 6, 6, '#e8b05a66'); px(x + 16, base - 26, 6, 6, '#e8b05a44'); }
    else if (d === 'dune') { G.beginPath(); G.ellipse(x, base, 50, 16, 0, Math.PI, 0); G.fillStyle = '#5a3f2277'; G.fill(); }
    else if (d === 'tower') { const h = 60 + (i * 13) % 30; px(x, base - h, 18, h, '#11131b99'); px(x + 6, base - h + 10, 3, 3, '#ffd77a77'); }
    else if (d === 'pylon') { px(x + 6, base - 70, 3, 70, '#0e121899'); px(x, base - 62, 15, 2, '#0e121899'); px(x + 2, base - 54, 11, 2, '#0e121899'); }
    else if (d === 'bridge') { px(0, base - 34, WX, 4, '#14161e77'); px(x, base - 34, 4, 34, '#14161e99'); }
    else if (d === 'market') { px(x, base - 24, 34, 24, '#1e161499'); for (let a = 0; a < 4; a++) px(x - 2 + a * 9.5, base - 30, 9, 6, a % 2 ? '#c0603a77' : '#e0c09077'); }
    else if (d === 'crane') { px(x + 10, base - 80, 4, 80, '#0f1a2299'); px(x - 14, base - 80, 50, 4, '#0f1a2299'); px(x - 12, base - 76, 1, 24, '#0f1a2277'); px(x - 16, base - 52, 8, 6, '#0f1a2299'); }
    else if (d === 'derrick') { G.fillStyle = '#120c0899'; G.beginPath(); G.moveTo(x, base); G.lineTo(x + 9, base - 62); G.lineTo(x + 18, base); G.fill(); if (i % 2) px(x + 27, base - 28, 3, 28, '#120c0899'); }
    else if (d === 'peak') { G.fillStyle = '#2a334899'; G.beginPath(); G.moveTo(x - 50, base); G.lineTo(x + 10, base - 70 - (i * 17) % 30); G.lineTo(x + 70, base); G.fill(); px(x + 4, base - 70 - (i * 17) % 30, 12, 6, '#e8eef899'); }
    else if (d === 'spiral') { if (i === 3) { for (let a = 0; a < 7; a++) { const w = 44 - a * 5; px(x - w / 2, base - 12 - a * 12, w, 12, a % 2 ? '#5a3a2299' : '#4a2e1a99'); } px(x - 3, base - 100, 6, 16, '#4a2e1a99'); } else px(x, base - 14, 26, 14, '#2a1a1066'); }
    else if (d === 'stadium') { if (i % 3 === 0) { px(x + 8, base - 90, 3, 90, '#0a0e1699'); px(x, base - 96, 20, 8, '#0a0e16aa'); for (let a = 0; a < 3; a++) px(x + 2 + a * 6, base - 94, 4, 4, '#fff6c0cc'); } else px(x - 10, base - 26, 60, 26, '#0a0e1688'); }
    else if (d === 'zig') { for (let a = 0; a < 4; a++) px(x - 24 + a * 8, base - 12 - a * 10, 48 - a * 16, 10, '#3a221277'); }
  }
  // ground: lit edge, soft stones, darker towards the sheet
  G.fillStyle = s1 + '30'; G.fillRect(0, GY - 26, W, 26);
  G.fillStyle = ci.gr; G.fillRect(0, GY, W, Hc - GY);
  G.fillStyle = fade(0, GY, 0, Hc, s1 + '55', '#00000000', '#00000099'); G.fillRect(0, GY, W, Hc - GY);
  for (let i = 0; i < 26; i++) { const y = GY + 5 + hash(i * 13) * 54, r = 1.5 + hash(i * 3) * 3.5; G.fillStyle = i % 3 ? '#00000030' : '#ffffff14'; G.beginPath(); G.ellipse(hash(i * 11 + c) * W, y, r * 1.8, r * .6, 0, 0, 7); G.fill(); }
}
function drawBack(ci, c) {
  layer('back', `${c}|${TOP}`, () => paintBack(ci, c));
  if (ci.deco === 'derrick') for (let i = 1; i < 7; i += 2) { const x = (i * 71 + 20) % (WX - 20) + 28, y = GY - 34 - 3 * Math.sin(performance.now() / 120 + i); glow(x, y, 20, '#ff8a3aff', .6); px(x - 2.5, y - 6, 5, 13, '#ffc46a'); }
}

function paintWall() {
  const x0 = sx(0), top = sy(B.H), w = W - x0 + 8, bh = Math.max(6, Math.min(13, Z * .62));
  G.save(); G.beginPath(); G.roundRect(x0, top, w, GY - top + 3, [4, 0, 0, 0]); G.clip();
  G.fillStyle = '#54432f'; G.fillRect(x0, top, w, GY - top + 3);
  for (let y = GY - bh, r = 0; y > top - bh; y -= bh, r++)
    for (let x = x0 - (r % 2 ? bh : 0), i = 0; x < W; x += bh * 2, i++) {
      const v = hash(r * 31 + i * 7);
      rr(x + .7, y + .7, bh * 2 - 1.4, bh - 1.4, bh * .24, v > .82 ? '#a88d68' : v > .5 ? '#947a58' : v > .2 ? '#866d4e' : '#796245');
      rr(x + 2, y + 1.3, bh * 2 - 4, 1.1, .5, '#ffffff1f');
    }
  G.fillStyle = fade(x0, 0, W, 0, '#ffd9a03a', '#00000000', '#00000066'); G.fillRect(x0, top, w, GY - top + 3);
  G.fillStyle = fade(0, top, 0, GY, '#00000000', '#00000000', '#00000070'); G.fillRect(x0, top, w, GY - top + 3);
  G.restore();
  if (B.wallDmg > 0) for (let i = 0; i < 6; i++) { const x = x0 + hash(i) * 34, y = top + 4 + hash(i + 3) * 18; limb(x, y, x + 5 - hash(i * 5) * 10, y + 9, 1.6, '#241a10aa'); }
  for (let x = x0 - 2, i = 0; x < W; x += 13, i++) if (!(B.wallDmg > 0 && i % 3 === 1)) { rr(x, top - 10, 9, 10, 2, '#b89c74'); rr(x + 1, top - 9.4, 7, 1.6, .8, '#ffffff40'); }
  rr(x0 - 4, top - 4, w + 6, 7, 2.5, '#c2a67d'); rr(x0 - 3, top - 3.5, w + 4, 1.5, .7, '#ffffff4d');
  G.fillStyle = fade(0, top + 3, 0, top + 12, '#00000055', '#00000000'); G.fillRect(x0, top + 3, w, 9);
}
function drawWall() {
  const H = B.H, x0 = sx(0), w = Math.max(14, 2.6 * Z), top = sy(H);
  layer('wall', `${H}|${B.wallDmg}|${Z}`, paintWall);
  // wall weapons
  if (wwLv(S, 'stakes')) for (let y = GY - 4; y > GY - Math.min(GY - top, 3 * Z); y -= 7) { px(x0 - 9, y, 9, 2, '#b09070'); px(x0 - 11, y, 2, 2, '#ddd'); }
  if (wwLv(S, 'tar')) { px(x0 - 6, top - 14, 12, 9, '#2a2420'); px(x0 - 3, top - 5, 2, Math.min(30, GY - top - 4) * (.5 + .5 * Math.sin(performance.now() / 400)), '#1a1410'); }
  if (wwLv(S, 'catapult')) { px(x0 + w + 18, top - 16, 4, 12, '#8a6a4a'); px(x0 + w + 8, top - 18, 22, 3, '#6a4a2a'); }
  if (wwLv(S, 'bell')) { px(x0 + w + 32, top - 24, 2, 20, '#555'); px(x0 + w + 29, top - 26, 8, 7, '#e0b040'); }
}

function soldier(x, y, s, col, aim, gun, stun, big) {
  if (big) { G.fillStyle = '#b3202c'; G.beginPath(); G.moveTo(x - .5 * s, y - 9 * s); G.quadraticCurveTo(x + 5 * s, y - 6 * s, x + 4 * s, y - .5 * s); G.lineTo(x, y - 1.5 * s); G.fill(); }
  limb(x - 1.1 * s, y - 3.4 * s, x - 1.4 * s, y - .6 * s, 1.5 * s, '#23262b'); limb(x + 1 * s, y - 3.4 * s, x + 1.3 * s, y - .6 * s, 1.5 * s, '#2e3238');
  rr(x + 1.1 * s, y - 8.6 * s, 2 * s, 4 * s, .8 * s, '#3a3f35'); // pack
  rr(x - 2.1 * s, y - 9.1 * s, 4.2 * s, 6.2 * s, 1.4 * s, col);
  rr(x + .1 * s, y - 9.1 * s, 2 * s, 6.2 * s, 1.2 * s, '#0000003d'); rr(x - 2.1 * s, y - 4.6 * s, 4.2 * s, .9 * s, .3 * s, '#00000066');
  dot(x - .2 * s, y - 10.5 * s, 1.75 * s, '#e8bd92');
  G.fillStyle = big ? '#c32531' : '#4c5d3a'; G.beginPath(); G.arc(x, y - 10.9 * s, 2.15 * s, Math.PI, 0); G.fill(); rr(x - 2.8 * s, y - 11.3 * s, 5.1 * s, .85 * s, .4 * s, big ? '#8f1620' : '#36452a');
  rr(x - 1.4 * s, y - 12.5 * s, 1.5 * s, .5 * s, .25 * s, '#ffffff59');
  ctx.save(); ctx.translate(x - 1 * s, y - 7.4 * s); ctx.rotate(aim);
  rr(-gun * s, -.65 * s, gun * s, 1 * s, .4 * s, '#191b1f'); rr(-gun * .55 * s, -1 * s, gun * .75 * s, 1.8 * s, .5 * s, '#30343b'); rr(-gun * .5 * s, -.9 * s, gun * .5 * s, .4 * s, .2 * s, '#ffffff33');
  limb(.4 * s, -.6 * s, -gun * .4 * s, .5 * s, 1.2 * s, col); ctx.restore();
  if (stun) { ctx.fillStyle = '#ffe060'; ctx.font = `${8 * s}px system-ui`; ctx.fillText('✦', x - 3 * s, y - 14 * s - 3 * Math.sin(performance.now() / 150)); }
}
const muzzle = {};
const GUN = { tip: 7, near: 6, pierce: 10, splash: 6, cone: 5, chain: 5, net: 6 };
const GUN_SND = { rocket: 8, mortar: 4, dushka: 9 }; // weapons whose length differs from their kind
function drawArmy() {
  const top = sy(B.H) - 4, s = Math.max(1, Math.min(2.2, Z / 9));
  const x0 = sx(0) + 4 * s;
  let col = 0;
  S.slots.forEach((sl, k) => {
    if (!sl) return;
    const ut = UT[sl.t], m = men(sl.l), mz = muzzle[k];
    for (let i = 0; i < m; i++) {
      const x = x0 + col * 6.5 * s, row = col % 2;
      soldier(x, top - row * 3 * s, s, ut.c, mz && mz.t < .12 ? mz.a : -.15, GUN_SND[ut.snd] || GUN[ut.kind], B.stun[k] > 0);
      if (mz && mz.t < .05 && i === 0) { const fx = x - 1 * s + Math.cos(mz.a + Math.PI) * 8 * s, fy = top - row * 3 * s - 7.4 * s + Math.sin(mz.a + Math.PI) * 8 * s; glow(fx, fy, 11, '#ffd070ff', .9); dot(fx, fy, 2.2, '#fffbe6'); }
      col++;
    }
  });
  if (S.cmd) { const mz = muzzle[-2]; soldier(x0 + col * 6.5 * s + 4 * s, top, s * 1.25, '#5a6a4a', mz && mz.t < .12 ? mz.a : -.15, 8, false, true); }
}

const onWall = z => !z.dead && z.st === 1 && (z.wh || 0) > B.h * z.a + .05; // climbing the bare stones above the pile
function climber(z, now) { // drawn over the wall so it is never hidden: glow, height bar, warning mark
  const s = Math.max(1, Z / 9) * ZT[z.t].sz, x = sx(zx(B, z)), y = sy(zy(B, z)), p = .5 + .5 * Math.sin(now / 130);
  const bx = sx(0) + 6 + 8 * s, top = sy(B.H), base = sy(B.h), hy = sy(z.wh);
  rr(bx, top, 5, base - top, 2.5, '#00000066'); rr(bx, hy, 5, base - hy, 2.5, '#ff453a'); rr(bx - 2, hy - 1.5, 9, 3, 1.5, '#fff');
  glow(x, y - 7 * s, 15 * s, '#ff453aff', .45 + .35 * p);
  zombie(z);
  ctx.fillStyle = '#ff453a'; ctx.font = `900 ${Math.round(16 + 5 * s)}px ui-rounded, system-ui`; ctx.textAlign = 'center';
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText('!', x - 6 * s, y - 13 * s - 3 * p); ctx.fillText('!', x - 6 * s, y - 13 * s - 3 * p); ctx.textAlign = 'start';
}
function zombie(z) {
  const zt = ZT[z.t], s = Math.max(1, Z / 9) * zt.sz;
  const x = sx(zx(B, z)), y = sy(zy(B, z)) + (z.st === 1 ? 2 * s * Math.sin(z.ph + z.j * 6) : 0);
  const fl = z.fl > 0;
  if (z.t === 'crow') {
    const flap = Math.sin(z.ph * 2) * 3 * s;
    px(x - 3 * s, y - 2 * s, 6 * s, 3 * s, fl ? '#fff' : '#1c1c24');
    px(x - 6 * s, y - 2 * s - flap, 4 * s, 1.5 * s, '#2a2a34'); px(x + 2 * s, y - 2 * s - flap, 4 * s, 1.5 * s, '#2a2a34');
    px(x - 4.5 * s, y - 2 * s, 1.5 * s, 1 * s, '#e0a020'); px(x - 2.5 * s, y - 1.8 * s, 1 * s, 1 * s, '#ff3020');
    return;
  }
  const step = Math.sin(z.ph) * 1.6 * s;
  const skin = fl ? '#ffffff' : { giant: '#7d9a52', heavy: '#6f8a5a', run: '#93a86a', armor: '#7a8a6a', kami: '#9aa86a', screamer: '#a0b070' }[z.t] || '#86a060';
  const cloth = { giant: '#5a2a2a', heavy: '#3d3a52', run: '#7a4a2a', jumper: '#2a4a5a', armor: '#50555e', gas: '#6a5a2a', screamer: '#5a2a4a', kami: '#3a3a2a' }[z.t] || ['#4a4f5c', '#5c4a3a', '#3a5248'][Math.floor(z.j * 3)];
  const legH = z.t === 'jumper' ? 4.5 : 3, by = y - legH * s, lean = .5 * s;
  if (z.st === 0) { G.fillStyle = '#0000004d'; G.beginPath(); G.ellipse(x, y + .4, 3.6 * s, 1 * s, 0, 0, 7); G.fill(); }
  limb(x - 1 * s, by - .5 * s, x - 1.2 * s + step, y - .6 * s, 1.5 * s, '#23211f'); limb(x + 1 * s, by - .5 * s, x + 1 * s - step, y - .6 * s, 1.5 * s, '#33302c');
  rr(x - 2.4 * s, by - 6.1 * s, 4.8 * s, 6.5 * s, 1.5 * s, fl ? '#ffffff' : cloth);
  rr(x - 2.4 * s, by - 6.1 * s, 2 * s, 6.5 * s, 1.3 * s, '#00000040');
  if (s > 1.2) { dot(x + .9 * s, by - 2.4 * s, .7 * s, skin); limb(x - .2 * s, by - 4.6 * s, x + .8 * s, by - 3.8 * s, .4 * s, '#6d1f1a'); } // torn shirt
  dot(x + lean, by - 7.7 * s, 2.05 * s, skin); G.fillStyle = '#0000002e'; G.beginPath(); G.arc(x + lean, by - 7.7 * s, 2.05 * s, 1.9, 4.6); G.fill();
  dot(x + 1.35 * s, by - 8.1 * s, .62 * s, '#1d1512'); dot(x + 1.45 * s, by - 8.1 * s, .34 * s, z.t === 'giant' || z.t === 'kami' ? '#ff4030' : '#ffe27a');
  limb(x + 1 * s, by - 6.7 * s, x + 1.9 * s, by - 6.8 * s, .55 * s, '#3a1512');
  if (onWall(z) || z.sm < .9) { const r = Math.sin(z.ph * 3) * 1.5 * s; limb(x + 1.2 * s, by - 5 * s, x + 2.2 * s, by - 10.4 * s + r, 1.25 * s, skin); limb(x - .6 * s, by - 5 * s, x + .4 * s, by - 10.4 * s - r, 1.25 * s, skin); } // hands up, gripping the stones
  else { const r = Math.sin(z.ph * .7) * .5 * s; limb(x - .2 * s, by - 4.5 * s, x + 3.8 * s, by - 3.9 * s - r, 1.15 * s, '#00000040'); limb(x + .4 * s, by - 4.9 * s, x + 4.5 * s, by - 5.2 * s + r, 1.2 * s, skin); } // arms reach for the wall
  if (z.net > 0) { ctx.strokeStyle = 'rgba(220,200,150,.8)'; ctx.lineWidth = 1; for (let a = 0; a < 3; a++) { ctx.beginPath(); ctx.moveTo(x - 3 * s + a * 3 * s, by - 10 * s); ctx.lineTo(x - 3 * s + a * 3 * s, y); ctx.moveTo(x - 3.5 * s, by - 9 * s + a * 3.5 * s); ctx.lineTo(x + 3.5 * s, by - 9 * s + a * 3.5 * s); ctx.stroke(); } }
  if (z.t === 'armor') { px(x - 2 * s, by - 10.5 * s, 4 * s, 1.5 * s, '#9aa0a8'); px(x - 2.6 * s, by - 5.5 * s, 5.2 * s, 3 * s, '#8a9098'); }
  if (z.t === 'gas') { px(x - 4.5 * s, by - 6 * s, 2.4 * s, 4.5 * s, '#c03020'); px(x - 4 * s, by - 6.8 * s, 1.2 * s, 1 * s, '#888'); }
  if (z.t === 'kami') { px(x - 2.4 * s, by - 4.5 * s, 4.8 * s, 2 * s, '#6a5030'); if (Math.sin(performance.now() / 90) > 0) px(x - .5 * s, by - 4 * s, 1 * s, 1 * s, '#ff2020'); }
  if (z.t === 'screamer') { px(x + .4 * s, by - 7.3 * s, 1.4 * s, 1.2 * s, '#300'); ctx.strokeStyle = 'rgba(255,220,180,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x + 3 * s, by - 7 * s, 4 * s + (performance.now() / 60 % 6), -.8, .8); ctx.stroke(); }
  if (z.t === 'giant') { rr(x - 2.5 * s, by - 2 * s, 5 * s, .9 * s, .4 * s, '#2a0f0f'); for (const a of [-.7, 1.5]) limb(x + a * s, by - 9.3 * s, x + (a * 1.5 - .1) * s, by - 10.6 * s, .6 * s, '#e8dcc0'); }
  if (z.t === 'giant' || z.t === 'heavy' || z.boss) {
    const w = Math.max(20, 6 * s);
    rr(x - w / 2 - 1, by - 12 * s - 1, w + 2, 6, 3, '#000000a6'); px(x - w / 2, by - 12 * s, w * Math.max(0, z.hp / z.mhp), 4, z.t === 'giant' ? '#ff5040' : '#f0b440');
  }
}

function drawPile() {
  if (B.h < .05) return;
  const x0 = sx(0), xe = sx(B.toe + .6), t = sy(B.h);
  ctx.beginPath(); ctx.moveTo(x0, GY); ctx.lineTo(x0, t); ctx.lineTo(xe, GY); ctx.closePath();
  ctx.fillStyle = fade(0, t, 0, GY, '#4a4a35', '#2c2a20', '#191712'); ctx.fill();
  const COL = ['#5d6f43', '#4a4f5c', '#5c4a3a', '#3a5248', '#6f8250'], n = Math.min(90, B.h * 7);
  for (let i = 0; i < n; i++) { // fallen bodies: round heads and limbs
    const a = hash(i), b = hash(i + 50), x = sx(a * B.toe * (1 - b)), y = sy(b * B.h * (1 - a * .9)) - 2, k = Math.max(1, Z / 10);
    if (i % 4) limb(x - 3 * k, y, x + 3 * k, y + (hash(i + 9) - .5) * 4, 2.4 * k, COL[i % 5]); else dot(x, y, 2 * k, '#7d9458');
  }
}

function addParts(x, y, n, col, sp = 4) {
  for (let i = 0; i < n && P.length < 300; i++) P.push({ x, y: y + .8, vx: (Math.random() - .3) * sp, vy: Math.random() * sp, t: 0, life: .4 + Math.random() * .4, c: col });
}
function drawFx(dt) {
  const top = sy(B.H) - 10, x0 = sx(0) + 6;
  for (let i = B.tr.length - 1; i >= 0; i--) {
    const t = B.tr[i]; t.t += dt;
    if (t.t > .09) { B.tr.splice(i, 1); continue; }
    const ex = sx(t.x), ey = sy(t.y) - 6;
    const ox = t.kind === 'drone' ? sx(4) : x0, oy = t.kind === 'drone' ? sy(B.H + 5) : top;
    muzzle[t.k] = { t: 0, a: Math.atan2(ey - oy, ex - ox) + Math.PI };
    if (t.kind === 'splash') continue;
    if (t.kind === 'cone' && t.snd === 'cone') {
      const g = ctx.createLinearGradient(ox, oy, ex, ey); g.addColorStop(0, 'rgba(255,240,150,.9)'); g.addColorStop(1, 'rgba(255,80,20,.1)');
      ctx.strokeStyle = g; ctx.lineWidth = 7;
    } else {
      ctx.strokeStyle = t.kind === 'pierce' ? 'rgba(255,255,255,.85)' : t.kind === 'chain' ? 'rgba(120,230,250,.9)' : t.kind === 'net' ? 'rgba(220,200,150,.7)' : t.kind === 'cmd' ? 'rgba(255,120,120,.9)' : t.kind === 'gun' ? 'rgba(255,190,80,.95)' : t.kind === 'drone' ? 'rgba(150,220,255,.85)' : 'rgba(255,224,138,.8)';
      ctx.lineWidth = t.kind === 'pierce' ? 2 : 1.3;
    }
    ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.globalAlpha = .2; ctx.lineWidth *= 4; ctx.stroke(); ctx.globalAlpha = 1; // soft light around the shot
    glow(ex, ey, 9, '#ffe9a0ff', .7);
  }
  for (const k in muzzle) muzzle[k].t += dt;
  for (const sh of B.shells) {
    const k = 1 - sh.t / sh.T, ox = sh.rock ? sx(-1.5) : x0, oy = sh.rock ? top - 10 : top;
    const x = ox + (sx(sh.x) - ox) * k, y = oy + (sy(sh.y) - oy) * k - Math.sin(k * Math.PI) * (sh.rocket ? 10 : 45);
    if (sh.rocket) { px(x - 3, y - 1, 6, 3, '#ddd'); addParts(wx(x), (GY - y) / Z, 1, '#999', .5); }
    else px(x - 2, y - 2, sh.rock ? 6 : 4, sh.rock ? 6 : 4, sh.rock ? '#7a6a5a' : '#2a2420');
  }
  for (let i = B.fx.length - 1; i >= 0; i--) {
    const f = B.fx[i];
    if (f.t === 0) {
      if (f.kill) { addParts(f.x, f.y, f.zt === 'giant' ? 30 : 6, f.zt === 'gas' ? '#ff9a30' : '#5a7a30'); if (f.cash) cashText.push({ x: f.x, y: f.y, v: f.cash, t: 0 }); }
      if (f.boom) addParts(f.x, f.y, 10, '#ffb040', 6);
    }
    f.t += dt;
    if (f.kill) { B.fx.splice(i, 1); continue; }
    if (f.boom) {
      if (f.t > .35) { B.fx.splice(i, 1); continue; }
      const r = f.r * Z * (.5 + f.t * 2.2), x = sx(f.x), y = sy(f.y) - 4, a = Math.max(0, 1 - f.t / .35);
      glow(x, y, r * 1.7, '#ff7a2aff', a * .8); glow(x, y, r, '#fff0b0ff', a);
      ctx.strokeStyle = `rgba(255,235,200,${a * .6})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 1.15, 0, 7); ctx.stroke();
    } else if (f.oil) {
      if (f.t > 1) { B.fx.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(240,150,30,${.8 - f.t * .8})`;
      ctx.fillRect(sx(0) - 6, top, 6 + 10, GY - top);
      ctx.beginPath(); ctx.moveTo(sx(0), sy(B.h + .5)); ctx.lineTo(sx(B.toe + 1), GY); ctx.lineTo(sx(0), GY); ctx.fill();
    } else if (f.plane) {
      if (f.t > 1.6) { B.fx.splice(i, 1); continue; }
      const x = sx(-2) - f.t * (W + 60), y = sy(B.H + 6);
      px(x, y, 26, 5, '#3a4a5a'); px(x + 10, y - 6, 6, 16, '#3a4a5a'); px(x + 22, y - 4, 4, 6, '#3a4a5a');
    } else if (f.bolt) {
      if (f.t > .3) { B.fx.splice(i, 1); continue; }
      ctx.strokeStyle = f.spark ? `rgba(120,230,250,${1 - f.t * 3})` : `rgba(200,230,255,${1 - f.t * 3})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x0, top - 20);
      for (const [x, y] of f.bolt) ctx.lineTo(sx(x) + (Math.random() - .5) * 8, sy(y) - 6);
      ctx.stroke();
    } else if (f.rock) {
      if (f.t > .5) { B.fx.splice(i, 1); continue; }
      const k = f.t / .5, x = sx(f.x) + (x0 - sx(f.x)) * k, y = sy(f.y) + (top - sy(f.y)) * k - Math.sin(k * Math.PI) * 40;
      px(x - 4, y - 4, 8, 8, '#6a5a4a');
    } else B.fx.splice(i, 1);
  }
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i]; p.t += dt;
    if (p.t > p.life) { P.splice(i, 1); continue; }
    p.vy -= 14 * dt; p.x += p.vx * dt; p.y = Math.max(0, p.y + p.vy * dt);
    ctx.globalAlpha = 1 - p.t / p.life; dot(sx(p.x), sy(p.y), 1.8, p.c); ctx.globalAlpha = 1;
  }
  for (let i = cashText.length - 1; i >= 0; i--) {
    const f = cashText[i]; f.t += dt;
    if (f.t > .8) { cashText.splice(i, 1); continue; }
    ctx.globalAlpha = 1 - f.t / .8; ctx.fillStyle = '#ffdf6b'; ctx.font = '800 13px ui-rounded, system-ui'; ctx.shadowColor = '#000'; ctx.shadowBlur = 3;
    ctx.fillText('+' + fmt(f.v), sx(f.x), sy(f.y) - 14 - f.t * 30); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }
  if (cashText.length > 25) cashText.splice(0, cashText.length - 25);
}
const cashText = [];

function drawSkillsLayer(now) {
  if (B.fireT > 0) for (let x = 0; x < 3.5; x += .35) {
    const h = (6 + 6 * Math.sin(now / 70 + x * 9)) * Math.min(1, B.fireT);
    px(sx(x) - 3, GY - h - 3, 6, h, `rgba(255,${120 + (x * 40 | 0)},30,.85)`);
  }
  for (const m of B.mines) { px(sx(m.x) - 3, GY - 3, 6, 3, '#4a4a3a'); if (Math.sin(now / 200 + m.x) > .6) px(sx(m.x) - 1, GY - 5, 2, 2, '#ff3020'); }
  if (B.drone > 0) { const x = sx(4 + Math.sin(now / 700) * 2), y = sy(B.H + 5); px(x - 8, y, 16, 4, '#6a7480'); px(x - 12, y - 2, 6, 1.5, '#ccc'); px(x + 6, y - 2, 6, 1.5, '#ccc'); }
  if (B.focus) {
    const x = sx(B.focus.x), y = GY - 18;
    ctx.strokeStyle = 'rgba(255,70,50,.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.moveTo(x - 14, y); ctx.lineTo(x + 14, y); ctx.moveTo(x, y - 14); ctx.lineTo(x, y + 14); ctx.stroke();
  }
  if (B.drop) {
    const x = sx(B.drop.x), y = sy(B.drop.y);
    if (B.drop.y > 0) { ctx.fillStyle = '#e8e0d0'; ctx.beginPath(); ctx.arc(x, y - 22, 12, Math.PI, 0); ctx.fill(); ctx.strokeStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(x - 12, y - 22); ctx.lineTo(x, y - 6); ctx.lineTo(x + 12, y - 22); ctx.stroke(); }
    px(x - 7, y - 9, 14, 10, '#a07a3a'); px(x - 7, y - 5, 14, 2, '#6a4a1a');
    ctx.fillStyle = '#ffd25a'; ctx.font = '800 13px ui-rounded, system-ui'; ctx.fillText('اضغط', x + 14, y - 38 - 3 * Math.sin(now / 200));
  }
  if (B.slow > 0) { ctx.fillStyle = `rgba(210,170,100,${.25 * Math.min(1, B.slow)})`; ctx.fillRect(0, 0, W, GY + 10); }
  if (B.rage > 0) { ctx.strokeStyle = `rgba(255,60,40,${.4 + .2 * Math.sin(now / 80)})`; ctx.lineWidth = 6; ctx.strokeRect(0, 0, W, Hc); }
}

function render(dt) {
  camera();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (calm.matches) shake = 0;
  if (shake > 0) { ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake); shake = Math.max(0, shake - dt * 30); }
  const now = performance.now();
  drawBack(cityInfo(B.info.c), B.info.c);
  drawPile();
  const zs = B.Z.slice().sort((a, b) => (a.st - b.st) || (zx(B, b) - zx(B, a)));
  for (const z of zs) zombie(z);
  drawSkillsLayer(now);
  drawWall();
  for (const z of zs) if (onWall(z)) climber(z, now);
  drawArmy();
  drawFx(dt);
  if (B.h >= B.H - REACH - 1 && B.phase === 'play') { ctx.fillStyle = `rgba(255,40,30,${.12 + .1 * Math.sin(now / 120)})`; ctx.fillRect(0, 0, W, Hc); }
}

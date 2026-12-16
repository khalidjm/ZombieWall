// Screenshots and speed of the 3D battle. Usage: node sim/shot.mjs <out folder> [cities [wall upgrades]]
import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || os.homedir() + '/.claude/skills/teardown/package.json')('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = process.argv[2];
const b = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-webgl'] });
let bad = 0; const check = (ok, n) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n); };
async function open(init) {
  const p = await (await b.newContext({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage();
  p.on('pageerror', e => { bad++; console.log('ERROR', e.message); }); p.on('console', m => { if (/error|warn/i.test(m.type())) { bad++; console.log(m.type(), m.text().slice(0, 600)); } });
  if (init) await p.addInitScript(init);
  await p.route('**/*', r => { const u = new URL(r.request().url()), f = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname); return u.host === 'game.test' && fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort(); });
  await p.goto('http://game.test/'); await p.waitForTimeout(3500); return p;
}
const p = await open();
if (process.argv[3] === 'cities') {
  const WALL = +process.argv[4] || 0;
  const geo = [];
  for (let c = 1; c <= 17; c++) { // 17 is the first city again, on the second lap
    const r = await p.evaluate(async ([c, WALL]) => {
      let L = 1; while (locate(L).c < c) L++;
      S.level = S.best = L + 2; S.slots = ['guard', 'gunner', 'marks'].map(t => ({ t, l: 21, perks: [] })).concat(null, null); S.offer = S.perkOffer = null; S.wall = WALL; closeOv(); startLevel(); B.info.hp *= 4;
      for (let i = 0; i < 420; i++) { step(S, B, 1 / 30); B.lives = 20; }
      const t = performance.now(); render(1 / 60); const ms = performance.now() - t; await new Promise(r => setTimeout(r, 900)); document.querySelector('#banner').classList.remove('on'); await new Promise(r => setTimeout(r, 400));
      return { city: cityInfo(c).name, build: Math.round(ms), tris: D3.R.info.render.triangles, calls: D3.R.info.render.calls, geo: D3.R.info.memory.geometries };
    }, [c, WALL]);
    geo.push(r.geo); console.log(c, JSON.stringify(r)); await p.screenshot({ path: `${OUT}/city${String(c).padStart(2, '0')}.png`, clip: { x: 0, y: 0, width: 440, height: 410 } });
  }
  check(geo[16] <= Math.max(...geo.slice(0, 4)) + 12, 'old cities are freed'); check(!bad, 'all cities draw without errors');
  await b.close(); process.exit(bad ? 1 : 0);
}
const scenes = {
  start: () => { closeOv(); S.level = S.best = 1; startLevel(); for (let i = 0; i < 240; i++) step(S, B, 1 / 30); },
  army: () => { S.slots = ['guard', 'gunner', 'marks', 'torch', 'bomber'].map(t => ({ t, l: 22, perks: [] })); S.cmd = 1; S.wall = 1; S.level = S.best = 9; startLevel(); B.info.hp *= 900; for (let i = 0; i < 700; i++) { step(S, B, 1 / 30); B.lives = 20; } },
  giant: () => { S.level = S.best = 10; S.wall = 2; startLevel(); B.info.hp *= 400; for (let i = 0; i < 300; i++) step(S, B, 1 / 30); const g = spawnZ(B, 'giant'); g.x = 7; B.lives = 20; },
  later: () => { S.slots = ['rocket', 'dushka', 'mortar', 'volt', 'shotgun'].map(t => ({ t, l: 30, perks: [] })); S.level = S.best = 150; S.wall = 3; startLevel(); B.info.hp *= 60; for (let i = 0; i < 900; i++) { step(S, B, 1 / 30); B.lives = 20; } },
};
for (const [name, f] of Object.entries(scenes)) {
  await p.evaluate(f); await p.waitForTimeout(name === 'giant' ? 900 : 4200);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  const r = await p.evaluate(async () => { const t = []; let a = performance.now(); for (let i = 0; i < 60; i++) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - a); a = n; } t.sort((x, y) => x - y); return { zombies: B.Z.length, H: B.H, pile: +B.h.toFixed(1), tris: D3.R.info.render.triangles, calls: D3.R.info.render.calls, ms: +t[30].toFixed(1), worst: +t[58].toFixed(1), ratio: D3.ratio }; });
  console.log(name, JSON.stringify(r));
}
// the 3D helpers the taps rely on, and a battle that ends by itself
check(await p.evaluate(() => { B.Z = []; B.h = 0; render(1 / 60); const cr = [2, 6, 10].map(x => { const v = new THREE.Vector3(-x, 0, 0).project(D3.cam); return Math.abs(pickAt((v.x + 1) / 2 * W, (1 - v.y) / 2 * Hc).x - x); }); return Math.max(...cr) < .05; }), 'a tap on the ground aims at that spot');
check(await p.evaluate(() => { const v = new THREE.Vector3(1.2, B.H + 1.8, 0).project(D3.cam), y = (1 - v.y) / 2 * Hc; return y > 0 && y < Hc; }), 'the army is on screen');
check(await p.evaluate(async () => { S.level = S.best = 1; S.slots = ['rocket', 'dushka', 'marks', 'volt', 'torch'].map(t => ({ t, l: 24, perks: [] })); S.offer = S.perkOffer = null; S.wall = 1; closeOv(); startLevel(); setSpeed(4); const t = performance.now(), b0 = B; while (B === b0 && performance.now() - t < 40000) { await new Promise(r => setTimeout(r, 200)); } setSpeed(1); return S.level === 2 && D3.seen.size <= B.Z.length + 1; }), 'a whole battle plays, is won and the next one starts');
const aim = await p.evaluate(() => {
  closeOv(); S.level = S.best = 9; S.wall = 1; startLevel(); paused = true; B.info.hp *= 900; for (let i = 0; i < 600; i++) { step(S, B, 1 / 30); B.lives = 20; }
  for (let i = 0; i < 60; i++) render(1 / 60);
  let n = 0, miss = 0; for (const [z, q] of D3.seen) { if (z.st !== 1) continue; const v = new THREE.Vector3(q.x, q.y + .9, q.z).project(D3.cam), t = pickAt((v.x + 1) / 2 * W, (1 - v.y) / 2 * Hc); n++; if (!t || Math.abs(t.x - zx(B, z)) > 1.5) miss++; }
  return { n, miss };
});
check(aim.n > 10 && aim.miss <= 1, 'a tap on a climber aims at it ' + JSON.stringify(aim));
const cash = await p.evaluate(() => {
  S.level = S.best = 1; startLevel(); B.Z = []; const z = spawnZ(B, 'walk'); z.x = 8; z.j = .1365; render(1 / 60);
  const q = D3.seen.get(z), v = new THREE.Vector3(q.x, q.y + 1.6, q.z).project(D3.cam), txt = [], f = ctx.fillText; ctx.fillText = function (t, x, y) { if (t[0] === '+') txt.push([x, y]); f.call(this, t, x, y); };
  hit(S, B, z, 1e9, 0); B.Z = []; render(1 / 60); ctx.fillText = f;
  return txt.length ? Math.round(Math.hypot(txt[0][0] - (v.x + 1) / 2 * W, txt[0][1] - (1 - v.y) / 2 * Hc)) : -1;
});
check(cash >= 0 && cash < 8, `the cash shows over the zombie that fell (${cash} px away)`);
// nothing is hurt before it is in the picture, whatever shoots: whole army, commander, every skill, the gun
const far = await p.evaluate(() => {
  const out = [], keep = [S.ww, S.sk, S.cmd, S.wall];
  for (const wall of [0, 2, 5]) {
    closeOv(); S.level = S.best = 70; S.wall = wall; S.cmd = 5; S.ww = { catapult: { lv: 5, n: 0 } }; for (const id of SKIDS) S.sk[id] = { lv: 1, n: 0 };
    S.slots = ['marks', 'mortar', 'guard', 'volt', 'rocket'].map(t => ({ t, l: 5, perks: ['range', 'splash'] })); startLevel(); paused = true; B.info.hp *= 50; let early = 0, hurt = 0, off = 0;
    for (let i = 0; i < 1500; i++) {
      render(1 / 30); B.sight = sight(); B.lives = 20; B.stun = [0, 0, 0, 0, 0]; if (i % 40 === 0) { const id = SKIDS[i / 40 % SKIDS.length | 0]; B.cd[id] = 0; castSkill(S, B, id); }
      const before = new Map(B.Z.map(z => [z, z.hp])); step(S, B, 1 / 30);
      for (const [z, hp] of before) if (z.hp < hp) { hurt++; const q = D3.seen.get(z); if (!q) continue; const v = new THREE.Vector3(q.x, q.y + .9, q.z).project(D3.cam); if (v.x < -1) early++; }
    }
    for (const z of B.Z) z.x = 24; B.Z.forEach(z => z.st = 0); render(1 / 60); B.sight = sight(); for (let y = 100; y < 400; y += 20) for (let x = 0; x < 30; x += 5) { const a = pickAt(x, y); if (a && a.z) off++; }
    out.push({ wall, sight: +B.sight.toFixed(1), hurt, early, off });
  }
  [S.ww, S.sk, S.cmd, S.wall] = keep; paused = false; return out;
});
check(far.every(r => r.hurt > 100 && !r.early && !r.off), 'no zombie is hit or aimed at before it is on screen ' + JSON.stringify(far));
// every unit card explains itself and the buttons stay reachable on a small phone
await p.setViewportSize({ width: 375, height: 667 }); let cut = [];
for (let i = 0; i < 12; i += 2) { cut.push(...await p.evaluate(i => { closeOv(); S.offer = { k: 1, a: TYPES[i], b: TYPES[i + 1] }; showOffer(); const pop = document.querySelector('.pop'), r = []; if (pop.scrollHeight > pop.clientHeight + 1) r.push(TYPES[i] + ' scrolls'); for (const e of pop.querySelectorAll('.pick *')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) r.push(TYPES[i] + ' ' + e.textContent.slice(0, 20)); if (pop.querySelectorAll('.good').length !== 2) r.push('no text'); return r; }, i)); await p.waitForTimeout(450); await p.screenshot({ path: `${OUT}/offer${i}.png` }); }
check(!cut.length, 'unit cards fit ' + cut.join(', ')); await p.evaluate(() => { S.offer = null; closeOv(); }); await p.setViewportSize({ width: 440, height: 956 }); await p.waitForTimeout(300);
// the wall gun with real touches: fires only while held, follows the finger, kills what is under it, jams and recovers
const gunXY = () => p.evaluate(() => { const z = B.Z[0], q = D3.seen.get(z), v = new THREE.Vector3(q.x, q.y + .9 * q.s, q.z).project(D3.cam); return [(v.x + 1) / 2 * W + cv.getBoundingClientRect().left, (1 - v.y) / 2 * Hc + cv.getBoundingClientRect().top]; });
await p.evaluate(() => { closeOv(); S.level = S.best = 5; S.slots = [{ t: 'torch', l: 1, perks: [] }, null, null, null, null]; S.offer = S.perkOffer = null; S.cmd = 0; S.auto = false; startLevel(); B.info.N = 2; B.spawned = 2; B.Z.length = 1; B.Z[0].x = 9; B.Z[0].spd = 0; B.Z[0].hp = B.Z[0].mhp = 1e9; B.dropT = 1e9; paused = false; });
await p.waitForTimeout(400); const g0 = await p.evaluate(() => ({ hp: B.Z[0].hp, heat: B.gunHeat })), [gx, gy] = await gunXY();
const cdp = await p.context().newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
await touch('touchStart', gx + 60, gy - 40); /* away from the skill button */ await touch('touchMove', gx, gy); await p.waitForTimeout(900);
const g1 = await p.evaluate(() => ({ hp: B.Z[0].hp, heat: B.gunHeat, on: B.aim && B.aim.z === B.Z[0] })); await p.screenshot({ path: `${OUT}/gun.png` });
await p.waitForTimeout(3200); const g2 = await p.evaluate(() => ({ jam: B.gunJam, hp: B.Z[0].hp })); await p.screenshot({ path: `${OUT}/gunhot.png` });
await touch('touchEnd'); await p.waitForTimeout(2600); const g3 = await p.evaluate(() => ({ jam: B.gunJam, aim: B.aim, hp: B.Z[0].hp, hp2: 0 })); await p.waitForTimeout(400); g3.hp2 = await p.evaluate(() => B.Z[0].hp);
check(g0.hp === 1e9 && g0.heat === 0 && g1.on && g1.hp < g0.hp && g1.heat > .1, 'dragging a finger onto a zombie shoots it ' + JSON.stringify([g0, g1]));
check(g2.jam && !g3.jam && g3.aim === null && g3.hp === g3.hp2, 'the gun jams when held too long, cools down, and is silent without a finger ' + JSON.stringify([g2, g3]));
const more = await p.evaluate(async () => {
  const W8 = ms => new Promise(r => setTimeout(r, ms)), E = (t, id, x = 150, y = 300) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true })), out = {};
  const fresh = () => { closeOv(); S.level = S.best = 9; S.wall = 1; S.slots = [{ t: 'guard', l: 1, perks: [] }, null, null, null, null]; startLevel(); B.info.hp = 1e9; B.dropT = 1e9; paused = false; };
  fresh(); await W8(200); E('pointerdown', 1); E('pointerup', 1); out.tap = !!B.focus;
  await W8(100); E('pointerdown', 1); E('pointerdown', 2, 200); E('pointerup', 2); await W8(100); out.second = !!B.aim; E('pointerup', 1); await W8(100); out.lifted = !B.aim; E('pointerdown', 1); paused = true; E('pointerup', 1); out.pausedLift = !B.aim; paused = false;
  fresh(); setSpeed(4); await W8(200); E('pointerdown', 1); const t = performance.now(); while (!B.gunJam && performance.now() - t < 6000) { B.lives = 20; await W8(5); } out.hot = Math.round(performance.now() - t); E('pointerup', 1); setSpeed(1);
  fresh(); paused = true; for (let i = 0; i < 2400; i++) { step(S, B, 1 / 30); B.lives = 20; if (i % 10 === 0) render(1 / 30); } // the mound is at the top of the wall
  let z = null, q = null, d = 1e9; for (const [a, b] of D3.seen) { const e = Math.hypot(b.x - .32, b.y + b.s * .95 - B.H - 1.06, b.z); if (a.st && e < d) { d = e; z = a; q = b; } }
  B.aim = { x: zx(B, z), y: zy(B, z), z }; for (let i = 0; i < 40; i++) render(1 / 60);
  const shot = { k: -4, x: B.aim.x, y: B.aim.y, t: 0, kind: 'gun', hit: true }; B.tr.push(shot); render(1 / 60); out.close = +d.toFixed(2); out.flash = +shot.p.distanceTo(new THREE.Vector3(q.x, q.y + q.s * .95, q.z)).toFixed(2); B.aim = null; paused = false; return out;
});
check(more.tap, 'a tap shorter than a frame still aims the army'); check(more.pausedLift, 'lifting the finger while paused hides the aim ring'); check(more.second && more.lifted, 'a second finger does not stop the gun, lifting the first does');
check(more.hot > 3000 && more.hot < 4500, `the gun heats in real time at x4 (${more.hot} ms)`); check(more.close < 2 && more.flash < .3, `the flash stays on a zombie closer than the muzzle (${more.close} m away, flash ${more.flash} m off)`);
const links = await p.evaluate(() => { const gl = D3.R.getContext(), o = gl.linkProgram; let n = 0; render(1 / 60); gl.linkProgram = function (x) { n++; o.call(gl, x); }; for (let i = 0; i < 4; i++) { breakWall(B, .1); render(1 / 60); } gl.linkProgram = o; paused = false; return n; });
check(!links, `hitting the wall compiles nothing (${links})`);
for (const [name, slow, ok] of [['a 30 fps limit (Low Power Mode) keeps the picture sharp', 'true', s => s.ratio === 2 && s.shadows], ['a phone that is really slow gets a lighter picture', 'window.D3 && D3.ratio > 1.4', s => s.ratio < 1.4 && s.ratio >= 1 && s.shadows]]) {
  const q = await open(`{ const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => (${slow}) ? raf(f) : f(t)); }`); await q.waitForTimeout(9000);
  const s = await q.evaluate(() => ({ ratio: D3.ratio, shadows: D3.shadows })); check(ok(s), name + ' ' + JSON.stringify(s)); await q.close();
}
{ // Low Power Mode at the start, then normal, then really slow
  const q = await open(`{ const raf = requestAnimationFrame.bind(window); window.mode = 'cap'; window.requestAnimationFrame = f => raf(t => mode === 'cap' || mode === 'slow' && D3.ratio > 1.4 ? raf(f) : f(t)); }`);
  await q.waitForTimeout(5000); await q.evaluate(() => { mode = 'fast'; }); await q.waitForTimeout(3000); await q.evaluate(() => { mode = 'slow'; }); await q.waitForTimeout(8000);
  const r = await q.evaluate(() => D3.ratio); check(r < 1.4, 'real slowness after Low Power Mode still gets a lighter picture ' + r); await q.close();
}
{
  const n = bad, q = await open(`Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });`);
  const r = await q.evaluate(() => { try { const m = SND.mode; $('#snd').click(); return [m, SND.mode]; } catch (e) { return e.message; } });
  check(bad === n && r[0] === 2 && r[1] === 1, 'blocked storage: sound and its button still work ' + r); await q.close();
}
{ // the logo is there from the first paint, nothing happens behind it, and it leaves
  const q = await (await b.newContext({ viewport: { width: 440, height: 956 }, serviceWorkers: 'block' })).newPage();
  await q.route('**/*', async r => { const u = new URL(r.request().url()), f = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname); if (/three/.test(f)) await new Promise(r => setTimeout(r, 1500)); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort(); });
  q.goto('http://game.test/'); await q.waitForTimeout(900); const early = await q.evaluate(() => { const r = document.elementFromPoint(220, 300).closest('#splash'); return !!r && document.querySelector('#splash img').complete; }); await q.screenshot({ path: `${OUT}/splash.png` });
  await q.waitForFunction(() => typeof splash !== 'undefined' && !splash, null, { timeout: 15000 }); const t = await q.evaluate(() => B.t); await q.waitForTimeout(700);
  check(early && t === 0 && await q.evaluate(() => !document.querySelector('#splash')), 'the loading logo covers the start and then leaves'); await q.close();
}
const before = bad;
for (const id of ['oil', 'air', 'sand', 'rage', 'bolt', 'mines', 'arty', 'fire', 'drone']) await p.evaluate(id => { closeOv(); S.sk[id] = { lv: 1, n: 0 }; B.cd[id] = 0; for (let i = 0; i < 12; i++) spawnZ(B, 'walk').x = 3 + i; castSkill(S, B, id); }, id);
await p.evaluate(() => { B.drop = { x: 8, y: 5, t: 14 }; spawnZ(B, 'giant').x = 9; }); await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/skills.png` }); await p.waitForTimeout(1500);
check(bad === before, 'every skill draws without errors');
console.log(await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(D3.crowds).map(([k, c]) => [k, c.m.geometry.index.count / 3])))));
// close-ups of the characters
await p.evaluate(() => { S.level = S.best = 150; S.wall = 0; startLevel(); B.Z = []; B.info.hp = 1e9; ['walk','run','jumper','heavy','armor','gas','screamer','kami','giant','crow'].forEach((t, i) => { const z = spawnZ(B, t); z.x = 9 - i * .85; z.fy = 2.2; z.spd = 0; z.met = 1; }); paused = true; });
await p.waitForTimeout(300);
for (const [n, pos, at] of [['faces', [-1.5, 1.8, 9], [-5.4, 1.2, 0]], ['troops', [-4.5, 7, 4.5], [1, 6, 0]]]) {
  await p.evaluate(([pos, at]) => { const C = D3.cam; C.clearViewOffset(); D3.R.render = (f => function (s, c) { if (pos) { c.position.set(...pos); c.lookAt(...at); c.updateMatrixWorld(); } f.call(D3.R, s, c); })(D3.R0 ||= D3.R.render); }, [pos, at]);
  await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${n}.png`, clip: { x: 0, y: 0, width: 440, height: 410 } });
}
await b.close(); process.exit(bad ? 1 : 0);

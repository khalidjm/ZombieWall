// Greedy bot: best damage-per-coin upgrade, raises the wall under pressure, and (unless BASIC) uses
// skills on auto, opens chests, levels the commander and calls a prestige when stuck.
const FULL = typeof BASIC === 'undefined';
function botBuy(S, B, panic) {
  for (let guard = 0; guard < 400; guard++) {
    if (S.offer) { pickOffer(S, S.offer.a); continue; }
    const po = nextPerkOffer(S); if (po) { pickPerk(S, po.a); continue; }
    const k = nextSlot(S);
    if (k > 0 && S.cash >= slotCost(S, k) && slotCost(S, k) < S.cash * 0.9) { openSlot(S, k); continue; }
    let best = null, bv = 0;
    S.slots.forEach((s, i) => {
      if (!s) return;
      const c = unitCost(S, i), d0 = unitDps(S, i); s.l++; const g = unitDps(S, i) - d0; s.l--;
      if (g / c > bv) { bv = g / c; best = () => buyUnit(S, i); best.c = c; }
    });
    if (S.wall < WALL_MAX && (panic || (B && B.h > B.H * .55)) && S.cash >= wallCost(S)) { buyWall(S); if (B) { B.baseH = wallH(S.wall); B.H = B.baseH - B.wallDmg; } continue; }
    if (best && S.cash >= best.c) { best(); continue; }
    break;
  }
}
function botMeta(S) {
  if (!FULL) return;
  S.auto = unlocked(S, 'auto');
  for (const t of ['unit', 'skill', 'wall']) while (S.chests[t] && openChest(S, t, 'stock'));
  for (let n = 0; n < 20; n++) {
    if (S.cmd && S.cmd < CMD_MAX && S.gems >= cmdCost(S) && cmdCost(S) < 200) { buyCmd(S); continue; }
    const t = unlocked(S, 'weapons') && n % 3 === 2 ? 'wall' : unlocked(S, 'skills') && n % 2 ? 'skill' : 'unit';
    if (!openChest(S, t, 'gems')) break;
  }
  for (const id of SKIDS) if (S.sk[id] && !S.skEq.includes(id)) { const e = S.skEq.findIndex((x, i) => !x && i < skSlots(S)); if (e >= 0) S.skEq[e] = id; }
  for (let n = 0; n < 200; n++) { const k = ['fire', 'loot', 'fire', 'purse', 'lives', 'cool', 'crit', 'drill'].find(k => prM(S, k) < PR[k].max && S.medals >= prCost(S, k)); if (!k) break; buyPrestige(S, k); }
}
const S = newState(); let total = 0, losses = 0, cityT = 0, cityL = 0, panic = false, stuck = 0, prest = 0;
const maxCity = +(typeof MAXC !== 'undefined' ? MAXC : 4);
const log = [];
while (locate(S.level).c <= maxCity && total < 3600 * 60) {
  const B = newBattle(S); botMeta(S); botBuy(S, B, panic);
  let t = 0;
  while (B.phase === 'play') { B.sight = 6.6 + .74 * B.H; /* what an upright iPhone shows */ if (GUNNER) { const z = B.Z.find(z => !z.dead && isAir(z) && z.x < 8) || nearest(B, B.Z.filter(z => !z.dead && zx(B, z) < 16 && inView(B, z))); B.aim = z ? { x: zx(B, z), y: zy(B, z), z } : null; } step(S, B, .05); t += .05; if (Math.round(t * 20) % 10 === 0) botBuy(S, B, false); }
  total += t + 4; cityT += t + 4;
  const info = B.info;
  if (B.phase === "won") { panic = false; const r = winLevel(S, B); if (r.city) { log.push(`city ${r.from} done: ${(cityT/60).toFixed(1)} min, losses ${cityL}, prestiges ${prest}, vets ${S.vets}, gems ${S.gems}, total ${(total/60).toFixed(0)} min`); cityT = 0; cityL = 0; prest = 0; } }
  else {
    losses++; cityL++; panic = true; stuck++;
    
    loseLevel(S, B);
    if (FULL && stuck >= 10 && unlocked(S, 'prestige') && prestigeGain(S)) { doPrestige(S); prest++; stuck = 0; }
  }
}
log.forEach(l => print(l));
print(`end: city ${locate(S.level).c} lvl ${locate(S.level).i}, medals spent ${Object.values(S.pr).reduce((a,b)=>a+b,0)} levels, total ${(total/60).toFixed(0)} min`);

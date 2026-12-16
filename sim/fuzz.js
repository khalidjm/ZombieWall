// Run: jsc js/core.js sim/fuzz.js  (expects "errors 0")
// Random-action stress test of the game core: every system, many battles, NaN and crash checks.
let seed = 12345; Math.random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = a => a[Math.floor(Math.random() * a.length)];
function badNums(o, path, out, depth) {
  if (depth > 6 || out.length > 5) return;
  for (const k in o) { const v = o[k];
    if (typeof v === 'number' && !Number.isFinite(v) && !(v === Infinity && /N$|max/i.test(k))) out.push(path + '.' + k + '=' + v);
    else if (v && typeof v === 'object') badNums(v, path + '.' + k, out, depth + 1); }
}
let S = newState(), now = Date.now(), battles = 0, errs = 0, stats = { camp: 0, endless: 0, mega: 0, won: 0, lost: 0 };
for (let round = 0; round < 1500; round++) {
  try {
    now += Math.floor(Math.random() * 3 * 3600e3); // time passes: days and weeks roll over
    ensureDay(S, now); ensureWeek(S, now); facTick(S, now); offlineGain(S, now);
    if (S.login && S.login.pending) claimLogin(S);
    if (Math.random() < .3) S.gems += 200;
    if (Math.random() < .3) S.cash += S.cash * 2 + 1000;
    if (Math.random() < .05) S.level = 1 + Math.floor(Math.random() * 140); // jump around, incl. lap 2
    grantUnlocks(S);
    // shop actions
    for (let i = 0; i < 20; i++) {
      const a = Math.floor(Math.random() * 14);
      if (a === 0) buyUnit(S, Math.floor(Math.random() * 5));
      else if (a === 1) buyWall(S);
      else if (a === 2) openSlot(S, Math.floor(Math.random() * 5));
      else if (a === 3 && S.offer) pickOffer(S, Math.random() < .5 ? S.offer.a : (S.offer.b || S.offer.a));
      else if (a === 4) { const o = nextPerkOffer(S); if (o) pickPerk(S, o.a); }
      else if (a === 5) buyCmd(S);
      else if (a === 6) equipSkill(S, Math.floor(Math.random() * 3), pick(SKIDS));
      else if (a === 7) buyPrestige(S, pick(PRIDS));
      else if (a === 8) openChest(S, pick(Object.keys(CHEST)), pick(['stock', 'gems', 'free']));
      else if (a === 9) claimTask(S, pick(TASKS).id);
      else if (a === 10) { claimTaskBonus(S); claimAch(S, pick(ACH).id); }
      else if (a === 11) { facBuy(S, Math.floor(Math.random() * LINES.length)); if (Math.random() < .1) facRetool(S); }
      else if (a === 12) claimTier(S, pick(['endless', 'mega', 'fac']));
      else if (a === 13 && Math.random() < .1 && prestigeGain(S)) doPrestige(S);
    }
    // a battle
    const kind = Math.random() < .8 ? 'camp' : pick(['endless', 'mega']);
    const B = kind === 'camp' ? newBattle(S) : kind === 'endless' ? newEndless(S) : newMega(S);
    stats[kind]++;
    B.sight = pick([8, 11, 20, 99]);
    let t = 0;
    while ((B.phase === 'play' || B.phase === 'pick') && t < 400) {
      if (B.phase === 'pick') { pickEndless(S, B, pick(B.picks).id); B.phase = 'play'; }
      const dt = pick([.02, .05, .1]); step(S, B, dt); t += dt;
      if (Math.random() < .01) castSkill(S, B, pick(SKIDS));
      if (Math.random() < .03) { const z = pick(B.Z); B.aim = Math.random() < .4 ? null : z ? { x: zx(B, z), y: zy(B, z), z } : { x: 5, y: 0, z: null }; } // z may be long dead
      if (Math.random() < .005) setFocus(B, Math.random() * 18);
      if (B.drop && Math.random() < .05) claimDrop(S, B);
      if (Math.random() < .002) { const bad = []; badNums(B, 'B', bad, 0); if (bad.length) { print('NaN in battle', S.level, kind, bad.join(' ')); errs++; break; } }
      B.ev.length = 0;
    }
    if (kind === 'camp') { if (B.phase === 'won') { winLevel(S, B); stats.won++; } else { loseLevel(S, B); stats.lost++; } }
    else endEvent(S, B);
    battles++;
    // save → load round trip
    S = parseSave(JSON.stringify(S)); if (!S) throw new Error('backup rejected');
    const bad = []; badNums(S, 'S', bad, 0); if (bad.length) { print('NaN in save', bad.join(' ')); errs++; }
  } catch (e) { errs++; print('ERROR round', round, 'level', S.level, e, e.stack); if (errs > 5) break; }
}
for (const bad of ['', 'hello', '{}', 'null', '{"level":5,"slots":[null,null,null,null,null]}', JSON.stringify({ ...S, cash: null }), JSON.stringify({ ...S, slots: [{ t: 'nope', l: 1 }, null, null, null, null] }), JSON.stringify({ ...S, x: '<img>' })])
  if (parseSave(bad)) { errs++; print('bad backup accepted', bad.slice(0, 60)); }
print('battles', battles, JSON.stringify(stats), 'errors', errs, 'level', S.level, 'gems', Math.round(S.gems));

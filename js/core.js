// ===== ZombieWall — game core: every rule and number, no DOM. sim/run.sh runs this file headless in jsc. =====
let sfx = () => {}; // the UI swaps in the real sound engine

// ---------------- world ----------------
const ROMAN = ['', '', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const CITY_BASE = [
  { n: 'بستان النخيل', sky: ['#22324f', '#e58a4c'], gr: '#4a3a24', deco: 'palm' },
  { n: 'الأهوار', sky: ['#173342', '#8fb9ad'], gr: '#2f4a35', deco: 'reed' },
  { n: 'السوق القديم', sky: ['#2a1c2e', '#d0805a'], gr: '#4a3828', deco: 'market' },
  { n: 'محطة القطار', sky: ['#24202d', '#a86a55'], gr: '#3d3330', deco: 'rail' },
  { n: 'طريق الصحراء', sky: ['#35264a', '#eeaa55'], gr: '#8a6a3a', deco: 'dune' },
  { n: 'الميناء', sky: ['#132232', '#4f8aa0'], gr: '#2a3236', deco: 'crane' },
  { n: 'القلعة', sky: ['#181e2e', '#79688c'], gr: '#3a3440', deco: 'tower' },
  { n: 'حقول النفط', sky: ['#1c1410', '#c0502a'], gr: '#3a2a1e', deco: 'derrick' },
  { n: 'المطار', sky: ['#102036', '#5682b2'], gr: '#2e3540', deco: 'pylon' },
  { n: 'الجبل', sky: ['#1a2236', '#9aaac0'], gr: '#3a4038', deco: 'peak' },
  { n: 'الجسر', sky: ['#161c2a', '#c26648'], gr: '#2c2a2e', deco: 'bridge' },
  { n: 'المئذنة الملوية', sky: ['#231a14', '#d89a5a'], gr: '#6a5034', deco: 'spiral' },
  { n: 'محطة الكهرباء', sky: ['#11161e', '#677a48'], gr: '#26302a', deco: 'pylon' },
  { n: 'الملعب', sky: ['#0e1420', '#3a5a80'], gr: '#2a4a2a', deco: 'stadium' },
  { n: 'الجامعة', sky: ['#1f172a', '#9c5878'], gr: '#352a35', deco: 'tower' },
  { n: 'الزقورة', sky: ['#271812', '#d4753a'], gr: '#5a3a22', deco: 'zig' },
];
const LENS = [10, 20, 30, 30, 40, 40, 50];
const LIVES = 20, FIELD = 25, REACH = 1.2, OVER_GAP = .6, PILE_A = .7, WALL_MAX = 9, WALL_CLIMB = .12; // m/s a lone zombie climbs the bare stones above the pile
const cityLen = c => LENS[Math.min(c, LENS.length) - 1];
function locate(L) {
  let c = 1, s = 1;
  while (L >= s + cityLen(c)) { s += cityLen(c); c++; }
  return { c, i: L - s + 1, len: cityLen(c), start: s };
}
function cityInfo(c) {
  const b = CITY_BASE[(c - 1) % CITY_BASE.length], lap = Math.floor((c - 1) / CITY_BASE.length);
  return { ...b, name: b.n + (lap ? ' ' + (ROMAN[lap + 1] || lap + 1) : '') };
}
const CM = c => 2.0 ** (c - 1); // every price in a city is multiplied by this
const curCity = S => locate(S.level).c;

// Feature unlocks, by best level reached.
const UNLOCK = { skills: 3, chests: 5, tasks: 6, perks: 8, auto: 11, prestige: 12, commander: 14, events: 16, weapons: 21, sk2: 25, sk3: 60 };
const unlocked = (S, k) => S.best >= UNLOCK[k];

// Special zombies debut one per city, in this order.
const SPECIAL_ORDER = ['jumper', 'armor', 'crow', 'gas', 'screamer', 'kami'];
function levelInfo(L) {
  const { c, i, len, start } = locate(L);
  const p = len > 1 ? 1 + (i - 1) * 19 / (len - 1) : 1; // every city spans the same 1..20 curve
  const cityBoss = i === len, boss = cityBoss || i % 5 === 0;
  const N = Math.min(420, Math.round(34 * 1.12 ** (p - 1) * (boss ? 1.3 : 1) * 1.1 ** (c - 1)));
  const hp = 9 * 1.17 ** (p - 1) * 1.8 ** (c - 1);
  return {
    mode: 'camp', L, c, i, len, start, p, boss, cityBoss, N, hp, cpk: hp * 0.05, T: 26 + p * 1.6,
    giants: cityBoss ? 2 : boss ? 1 : 0, specials: SPECIAL_ORDER.slice(0, c - 1),
  };
}

// ---------------- army ----------------
const UT = {
  guard:     { n: 'حارس', d: 'طلقات ثابتة، يصيد اللي فوق الكومة والطيور', good: 'اللي وصلوا فوق الكومة والطيور', weak: 'التجمعات الكبيرة', c: '#e8c26a', dps: 10, range: 15, min: 0, rate: 1.4, kind: 'tip', air: 1, cost: 5, snd: 'tip', perks: ['crit', 'pile', 'giant', 'cash'] },
  gunner:    { n: 'رشّاش', d: 'رمي سريع على الأقرب', good: 'اللي يقربون من السور والطيور', weak: 'البعيدين والتجمعات الكبيرة', c: '#e98a4a', dps: 9, range: 9, min: 0, rate: 7, kind: 'near', air: 1, cost: 5, snd: 'near', perks: ['crit', 'range', 'power', 'pile'] },
  marks:     { n: 'قنّاص', d: 'طلقة تخترق 6 زومبي', good: 'الزومبي المصفوفين ورا بعض والطيور', weak: 'رميه بطيء', c: '#9fd0ff', dps: 11, range: 24, min: 0, rate: .6, kind: 'pierce', pierce: 6, air: 1, cost: 6, snd: 'pierce', perks: ['giant', 'splash', 'crit', 'range'] },
  bomber:    { n: 'قاذف', d: 'قنابل على التجمعات البعيدة', good: 'التجمعات البعيدة', weak: 'اللي لازكين بالسور والطيور', c: '#c58bff', dps: 7, range: 19, min: 4, rate: .55, kind: 'splash', r: 1.8, cost: 6, snd: 'splash', perks: ['splash', 'giant', 'cash', 'power'] },
  torch:     { n: 'شعلة', d: 'نار قريبة تحرق 6 مرة وحدة، قوية على الكومة', good: 'الكومة، ضرر ×1.5 عليها', weak: 'البعيدين والطيور والمدرّع', c: '#ff6a3a', dps: 8, range: 4.5, min: 0, rate: 5, kind: 'cone', targets: 6, pileX: 1.5, cost: 6, snd: 'cone', perks: ['pile', 'splash', 'range', 'cash'] },
  grenadier: { n: 'رامي قنابل', d: 'قنابل يدوية على اللي قرب السور', good: 'التجمعات قرب السور', weak: 'البعيدين والطيور والمدرّع', c: '#7fc06a', dps: 8, range: 8, min: 0, rate: .9, kind: 'splash', r: 1.4, cost: 6, snd: 'nade', perks: ['splash', 'pile', 'crit', 'power'] },
  rocket:    { n: 'صاروخي', d: 'صاروخ ثقيل، يضرب الطيور، ×3 على العمالقة', good: 'العمالقة والتجمعات', weak: 'رميه كلش بطيء', c: '#d0d4dc', dps: 9, range: 22, min: 2, rate: .3, kind: 'splash', r: 2.2, air: 1, giantX: 3, cost: 7, snd: 'rocket', perks: ['giant', 'splash', 'power', 'crit'] },
  shotgun:   { n: 'بندقية صيد', d: 'رشّة قريبة تصيب 4 مرة وحدة', good: 'المجموعات الصغيرة قرب السور', weak: 'البعيدين والطيور', c: '#c9925a', dps: 9, range: 6, min: 0, rate: 1.6, kind: 'cone', targets: 4, cost: 6, snd: 'shotgun', perks: ['crit', 'pile', 'range', 'air'] },
  volt:      { n: 'كهربائي', d: 'شرارة تقفز بين 4 زومبي قريبين من بعض', good: 'الزومبي المتقاربين والطيور', weak: 'الزومبي المتفرقين', c: '#7ad8e8', dps: 9, range: 12, min: 0, rate: 1.1, kind: 'chain', jumps: 4, air: 1, cost: 7, snd: 'volt', perks: ['splash', 'crit', 'power', 'range'] },
  net:       { n: 'رامي شباك', d: 'شبكة تلزم الزومبي الماشين وتبطّئهم 50% لـ 3 ثواني', good: 'تأخير الهجمة حتى يلحك باقي جيشك', weak: 'ضرره قليل وما يصيد الطيور', c: '#c8b080', dps: 5, range: 13, min: 0, rate: .8, kind: 'net', r: 1.4, cost: 6, snd: 'net', perks: ['splash', 'range', 'cash', 'power'] },
  mortar:    { n: 'هاون', d: 'قذائف لأبعد الساحة على مساحة واسعة، ما يضرب القريب', good: 'التجمعات الكبيرة البعيدة، وأحسن مع سور عالي', weak: 'القريبين والطيور', c: '#8fa070', dps: 8, range: 26, min: 7, rate: .25, kind: 'splash', r: 2.8, cost: 7, snd: 'mortar', perks: ['splash', 'giant', 'power', 'crit'] },
  dushka:    { n: 'دوشكا', d: 'رشّاش ثقيل يصيد الطيور أول، ضرر ×3 عليها', good: 'الطيور والأهداف المفردة', weak: 'التجمعات الكبيرة', c: '#b0b8a0', dps: 12, range: 15, min: 0, rate: 4, kind: 'near', airX: 3, air: 1, cost: 7, snd: 'dushka', perks: ['crit', 'range', 'power', 'giant'] },
};
const TYPES = Object.keys(UT);
const PERKS = {
  crit:   { n: 'طلقة قاتلة', d: '15% فرصة ضرر ×4' },
  pile:   { n: 'صيّاد الكومة', d: 'ضرر ×2 على اللي يتسلقون' },
  giant:  { n: 'قاتل العمالقة', d: 'ضرر ×2.5 على العمالقة' },
  cash:   { n: 'غنيمة', d: 'قتلاته تنطي +40% فلوس' },
  range:  { n: 'نظر بعيد', d: 'المدى +35% والضرر +15%' },
  air:    { n: 'مضاد جوي', d: 'يضرب الطيور، وضرر ×2 عليها' },
  splash: { n: 'انتشار', d: 'المساحة والأهداف والاختراق +50%' },
  power:  { n: 'تدريب قاسي', d: 'ضرر +35%' },
};
const SLOTM = [1, 3, 9, 27, 80];         // power and price of each slot
const SLOTU = [0, 60, 450, 3400, 26000]; // price to open a slot
const stars = l => Math.floor(l / 25);
const men = l => Math.min(4, 1 + Math.floor(l / 10));
const has = (s, p) => s.perks && s.perks.includes(p);
const cardM = (S, t) => 1 + 0.1 * ((S.cards[t] && S.cards[t].lv) || 0);
const prM = (S, k) => S.pr[k] || 0;
const wwLv = (S, k) => (S.ww[k] && S.ww[k].lv) || 0;
const globalM = S => (1 + 0.02 * S.vets) * (1 + 0.15 * prM(S, 'fire')) * (1 + 0.02 * wwLv(S, 'bell'));
const lootM = S => (1 + 0.15 * prM(S, 'loot')) * (1 + 0.03 * wwLv(S, 'bell'));
function unitDps(S, k) {
  const s = S.slots[k];
  if (!s || s.l < 1) return 0;
  return UT[s.t].dps * SLOTM[k] * 1.06 ** (s.l - 1) * 2 ** stars(s.l) * globalM(S) * cardM(S, s.t) *
    (has(s, 'power') ? 1.35 : 1) * (has(s, 'range') ? 1.15 : 1);
}
const armyDps = S => S.slots.reduce((a, s, k) => a + unitDps(S, k), 0);
const unitCost = (S, k) => Math.ceil(UT[S.slots[k].t].cost * SLOTM[k] * 1.09 ** (S.slots[k].l - 1) * CM(curCity(S)));
const slotCost = (S, k) => Math.ceil(SLOTU[k] * CM(curCity(S)));
const wallH = w => 5 + 2.5 * w;
const wallCost = S => Math.ceil(40 * 2.4 ** S.wall * CM(curCity(S)));
const startLevel1 = S => 1 + 3 * prM(S, 'drill');
const maxLives = S => LIVES + 2 * prM(S, 'lives');
const startCash = (S, c) => 30 * CM(c) * (1 + prM(S, 'purse'));
const freshSlots = S => [{ t: 'guard', l: startLevel1(S), perks: [] }, null, null, null, null];
const cmdShare = S => S.cmd ? 0.12 + 0.03 * (S.cmd - 1) : 0;
const cmdCost = S => Math.ceil(30 * 1.4 ** (S.cmd - 1));
const CMD_MAX = 20;

// ---------------- skills ----------------
const SK = {
  oil:   { n: 'زيت مغلي', d: 'يصب زيت يغلي على كل اللي يتسلقون', c: '#e89a2a', cd: 45, rar: 0 },
  air:   { n: 'غارة جوية', d: 'طيارة ترمي 6 قنابل على طول الساحة', c: '#6aa0e0', cd: 50, rar: 0 },
  sand:  { n: 'عاصفة رملية', d: 'تبطّئ كل الزومبي 60% لـ 7 ثواني', c: '#d8b070', cd: 60, rar: 0 },
  rage:  { n: 'حماس', d: 'ضرر الجيش ×2 لـ 8 ثواني', c: '#e05040', cd: 70, rar: 1 },
  bolt:  { n: 'صاعقة', d: 'برق يقفز بين 12 زومبي', c: '#b8d8ff', cd: 50, rar: 1 },
  mines: { n: 'حقل ألغام', d: '8 ألغام بالساحة تنفجر بالزومبي', c: '#8a9a5a', cd: 60, rar: 1 },
  arty:  { n: 'مدفعية', d: '14 قذيفة على الزومبي اللي يمشون', c: '#a08060', cd: 60, rar: 2 },
  fire:  { n: 'جدار نار', d: 'نار قدام السور 6 ثواني تحرق كل من يقرب', c: '#ff7a2a', cd: 65, rar: 2 },
  drone: { n: 'مسيّرة', d: 'طائرة مسيّرة ترمي 10 ثواني وتصيد الطيور', c: '#9aa4b0', cd: 80, rar: 2 },
  mend:  { n: 'ترميم', d: 'يرجّع 3 قلوب', c: '#60c070', cd: 120, rar: 3 },
};
const SKIDS = Object.keys(SK);
const SK_MAX = 20;
const skLvM = lv => 1 + 0.35 * (lv - 1);
const skNeed = lv => lv * 2; // cards to go from lv to lv+1
const skSlots = S => 1 + (unlocked(S, 'sk2') ? 1 : 0) + (unlocked(S, 'sk3') ? 1 : 0);
const skCd = (S, B, id) => SK[id].cd * (1 - 0.04 * prM(S, 'cool')) * (B && B.buffs.cool ? .75 : 1);

// ---------------- wall weapons ----------------
const WW = {
  stakes:   { n: 'أوتاد', d: 'تطعن اللي يبدون يتسلقون', c: '#b09070' },
  tar:      { n: 'قار مغلي', d: 'يبطّئ التسلق 6% لكل مستوى', c: '#3a3028' },
  catapult: { n: 'منجنيق', d: 'صخرة كل 3 ثواني على البعيدين', c: '#8a6a4a' },
  bell:     { n: 'جرس الإنذار', d: '+2% ضرر و+3% فلوس لكل مستوى', c: '#e0b040' },
};
const WWIDS = Object.keys(WW);
const WW_MAX = 10;
const wwNeed = lv => 3 + lv * 2;

// ---------------- the wall gun ----------------
// Fires only while the player holds a finger on the field. rate: shots a second, share: its power next to the whole army's,
// hot: seconds of fire until it jams, cool: seconds from full heat to cold (both in the player's time: B.speed is the game speed), ok: heat at which a jammed gun fires again.
const WGUN = { rate: 9, share: .5, hot: 3.5, cool: 3, ok: .3 };

// ---------------- prestige (النفير) ----------------
const PR = {
  fire:  { n: 'قوة النار', d: '+15% ضرر لكل الجيش', max: 60, c: 3, g: 1.28 },
  loot:  { n: 'غنائم', d: '+15% فلوس من القتل', max: 60, c: 3, g: 1.28 },
  purse: { n: 'رأس مال', d: 'تبدي كل مدينة بفلوس أكثر', max: 20, c: 4, g: 1.4 },
  lives: { n: 'قلوب', d: '+2 قلب بكل معركة', max: 10, c: 5, g: 1.6 },
  cool:  { n: 'تبريد', d: 'القابليات أسرع 4%', max: 10, c: 6, g: 1.5 },
  drill: { n: 'تدريب', d: 'الجنود الجدد يبدون +3 مستويات', max: 8, c: 8, g: 1.6 },
  base:  { n: 'أساس', d: 'السور يبدي أعلى بمستوى', max: 5, c: 10, g: 2 },
  night: { n: 'حرّاس الليل', d: '+1 ساعة أرباح وانت طالع، +5%', max: 8, c: 6, g: 1.5 },
  crit:  { n: 'عين الصقر', d: '+2% فرصة ضربة ×3 للكل', max: 10, c: 8, g: 1.5 },
};
const PRIDS = Object.keys(PR);
const prCost = (S, k) => Math.ceil(PR[k].c * PR[k].g ** prM(S, k));
function prestigeGain(S) {
  const { c, start } = locate(S.level), done = S.level - start;
  if (done < 10) return 0;
  return Math.floor(done ** 1.25 * (1 + 0.25 * (c - 1)));
}

// ---------------- state ----------------
function newState() {
  return {
    v: 2, level: 1, best: 1, cash: 30, gems: 0, medals: 0, vets: 0, wall: 0, kills: 0,
    offer: null, perkOffer: null, slots: [{ t: 'guard', l: 1, perks: [] }, null, null, null, null],
    cards: {}, sk: {}, skEq: [null, null, null], auto: false, cmd: 0, ww: {}, pr: {},
    chests: { unit: 0, skill: 0, wall: 0 }, freeT: 0, stat: {}, ach: {}, cps: 0, lastT: 0,
    daily: { day: '', prog: {}, claimed: {}, bonus: false }, login: { day: '', streak: 0, pending: 0 },
    ev: null, tut: {}, heat: 1, fell: 0, // fell: last level lost
  };
}
// Older saves get the new fields; keep their progress.
function migrate(o) {
  const S = newState();
  if (!o || !o.slots || !o.slots[0]) return S;
  for (const k in S) if (o[k] !== undefined) S[k] = o[k];
  S.slots = S.slots.map(s => s && { t: s.t, l: s.l, perks: s.perks || [] });
  for (const k of ['cards', 'sk', 'ww', 'pr', 'stat', 'ach', 'tut']) S[k] = S[k] || {};
  S.chests = Object.assign({ unit: 0, skill: 0, wall: 0 }, S.chests);
  S.v = 2;
  return S;
}
// A backup file picked by the player: null unless it is a save this game can really run.
function parseSave(text) {
  try {
    const o = JSON.parse(text), known = (p, T) => !p || (T[p.a] && (!p.b || T[p.b]));
    if (JSON.stringify(o).includes('<')) return null; // saved text ends up in the page's HTML; checked after parsing because \u003c is also a <
    if (!(o.level >= 1 && o.level < 1e5) || o.slots.length !== 5 || !o.slots[0] || o.slots.some(s => s && !UT[s.t])) return null;
    if (o.slots.some(s => s && (s.perks || []).some(p => !PERKS[p])) || (o.skEq || []).some(id => id && !SK[id]) || !known(o.offer, UT) || !known(o.perkOffer, PERKS)) return null;
    const S = migrate(o);
    if (![S.cash, S.gems, S.medals, S.wall, S.heat, armyDps(S)].every(Number.isFinite)) return null;
    step(S, newBattle(S), .05);
    return S;
  } catch { return null; }
}
function track(S, k, n = 1) {
  S.stat[k] = (S.stat[k] || 0) + n;
  if (S.daily.prog) S.daily.prog[k] = (S.daily.prog[k] || 0) + n;
}
// Things handed out the moment a feature opens.
function grantUnlocks(S) {
  const out = [];
  if (unlocked(S, 'skills') && !S.sk.oil) { S.sk.oil = { lv: 1, n: 0 }; S.skEq[0] = S.skEq[0] || 'oil'; out.push('skills'); }
  if (unlocked(S, 'chests') && !S.tut.chest) { S.tut.chest = 1; S.chests.unit++; out.push('chests'); }
  if (unlocked(S, 'commander') && !S.cmd) { S.cmd = 1; out.push('commander'); }
  if (unlocked(S, 'weapons') && !wwLv(S, 'stakes')) { S.ww.stakes = { lv: 1, n: 0 }; out.push('weapons'); }
  for (const k of ['perks', 'auto', 'prestige', 'events', 'tasks', 'sk2', 'sk3']) if (unlocked(S, k) && !S.tut['u_' + k]) { S.tut['u_' + k] = 1; out.push(k); if (k === 'events' && S.ev) S.ev.fac.last = Date.now(); } // the workshop earns nothing for the time it was locked
  return out;
}

// ---------------- shop actions ----------------
function buyUnit(S, k) {
  const s = S.slots[k];
  if (!s) return false;
  const c = unitCost(S, k);
  if (S.cash < c) return false;
  S.cash -= c; s.l++; track(S, 'ups');
  return true;
}
function buyWall(S) {
  if (S.wall >= WALL_MAX) return false;
  const c = wallCost(S);
  if (S.cash < c) return false;
  S.cash -= c; S.wall++; track(S, 'ups');
  return true;
}
const nextSlot = S => S.slots.indexOf(null);
function openSlot(S, k) {
  if (S.offer || S.slots[k] || k !== nextSlot(S)) return false;
  const c = slotCost(S, k);
  if (S.cash < c) return false;
  S.cash -= c;
  const free = TYPES.filter(t => !S.slots.some(s => s && s.t === t));
  const a = free.splice(Math.floor(Math.random() * free.length), 1)[0];
  const b = free.length ? free[Math.floor(Math.random() * free.length)] : null;
  S.offer = { k, a, b };
  return true;
}
function pickOffer(S, t) {
  if (!S.offer || (t !== S.offer.a && t !== S.offer.b)) return false;
  S.slots[S.offer.k] = { t, l: startLevel1(S), perks: [] };
  S.offer = null;
  return true;
}
// A perk is due at every star up to 3, once perks are unlocked.
const perkDue = (S, s) => s && unlocked(S, 'perks') && s.perks.length < Math.min(3, stars(s.l));
function nextPerkOffer(S) {
  if (S.perkOffer) return S.perkOffer;
  const k = S.slots.findIndex(s => perkDue(S, s));
  if (k < 0) return null;
  const pool = UT[S.slots[k].t].perks.filter(p => !S.slots[k].perks.includes(p));
  const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
  const b = pool[Math.floor(Math.random() * pool.length)];
  return (S.perkOffer = { k, a, b });
}
function pickPerk(S, p) {
  const o = S.perkOffer;
  if (!o || (p !== o.a && p !== o.b)) return false;
  S.slots[o.k].perks.push(p);
  S.perkOffer = null;
  return true;
}
function buyCmd(S) {
  if (!S.cmd || S.cmd >= CMD_MAX || S.gems < cmdCost(S)) return false;
  S.gems -= cmdCost(S); S.cmd++;
  return true;
}
function equipSkill(S, slot, id) {
  if (slot >= skSlots(S) || !S.sk[id]) return false;
  const j = S.skEq.indexOf(id);
  if (j >= 0) S.skEq[j] = S.skEq[slot];
  S.skEq[slot] = id;
  return true;
}
function buyPrestige(S, k) {
  if (prM(S, k) >= PR[k].max || S.medals < prCost(S, k)) return false;
  S.medals -= prCost(S, k); S.pr[k] = prM(S, k) + 1;
  return true;
}
function doPrestige(S) {
  const g = prestigeGain(S);
  if (!g || !unlocked(S, 'prestige')) return 0;
  const { c, start } = locate(S.level);
  S.medals += g; S.level = start; S.heat = 1; S.fell = 0;
  S.slots = freshSlots(S); S.wall = prM(S, 'base'); S.offer = null; S.perkOffer = null;
  S.cash = startCash(S, c);
  track(S, 'prestiges');
  return g;
}

// ---------------- chests & cards ----------------
const CHEST = {
  unit:  { n: 'صندوق الجنود', d: '4 بطاقات جنود، كل مستوى بطاقة +10% ضرر للأبد', cost: 60, need: 'chests', c: '#c8902a' },
  skill: { n: 'صندوق القابليات', d: '3 بطاقات قابليات، تفتح قابليات جديدة وترقّيها', cost: 80, need: 'skills', c: '#5a8ad0' },
  wall:  { n: 'صندوق التحصين', d: '4 قطع لأسلحة السور', cost: 100, need: 'weapons', c: '#8a6a4a' },
};
const FREE_CHEST_MS = 4 * 3600e3;
const cardNeed = lv => 2 + lv * 2;
function addCards(store, id, n, need, max) {
  const c = store[id] || (store[id] = { lv: 0, n: 0 });
  c.n += n;
  while (c.lv < max && c.n >= need(c.lv)) { c.n -= need(c.lv); c.lv++; }
  if (c.lv >= max) c.n = 0;
  return c;
}
function rollSkill() {
  const W = [50, 30, 15, 5];
  let tot = 0;
  for (const id of SKIDS) tot += W[SK[id].rar];
  let r = Math.random() * tot;
  for (const id of SKIDS) if ((r -= W[SK[id].rar]) < 0) return id;
  return 'oil';
}
// paid: 'gems' | 'free' | 'stock'
function openChest(S, type, paid) {
  const ch = CHEST[type];
  if (!unlocked(S, ch.need)) return null;
  if (paid === 'gems') { if (S.gems < ch.cost) return null; S.gems -= ch.cost; }
  else if (paid === 'free') { if (type !== 'unit' || Date.now() < S.freeT) return null; S.freeT = Date.now() + FREE_CHEST_MS; }
  else { if (!S.chests[type]) return null; S.chests[type]--; }
  track(S, 'chests');
  const out = [];
  if (type === 'unit') for (let i = 0; i < 4; i++) {
    const t = TYPES[Math.floor(Math.random() * TYPES.length)], before = (S.cards[t] && S.cards[t].lv) || 0;
    const c = addCards(S.cards, t, 1, cardNeed, 50);
    out.push({ kind: 'unit', id: t, up: c.lv > before });
  }
  if (type === 'skill') for (let i = 0; i < 3; i++) {
    const id = rollSkill();
    if (!S.sk[id]) { S.sk[id] = { lv: 1, n: 0 }; out.push({ kind: 'skill', id, isNew: true }); const e = S.skEq.indexOf(null); if (e >= 0 && e < skSlots(S)) S.skEq[e] = id; continue; }
    const before = S.sk[id].lv, c = addCards(S.sk, id, 1, skNeed, SK_MAX);
    out.push({ kind: 'skill', id, up: c.lv > before });
  }
  if (type === 'wall') for (let i = 0; i < 4; i++) {
    const id = WWIDS[Math.floor(Math.random() * WWIDS.length)], before = wwLv(S, id);
    const c = addCards(S.ww, id, 1, wwNeed, WW_MAX);
    out.push({ kind: 'ww', id, up: c.lv > before });
  }
  return out;
}

// ---------------- daily, login, achievements ----------------
const TASKS = [
  { id: 'kills', n: 'اقتل 600 زومبي', goal: 600 },
  { id: 'wins', n: 'اربح 6 مراحل', goal: 6 },
  { id: 'skills', n: 'استعمل القابليات 12 مرة', goal: 12 },
  { id: 'ups', n: 'سوّي 50 ترقية', goal: 50 },
  { id: 'giants', n: 'اقتل عملاق', goal: 1 },
  { id: 'drops', n: 'التقط 3 إمدادات', goal: 3 },
];
const TASK_GEMS = 10;
const dayId = now => { const d = new Date(now); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function ensureDay(S, now) {
  const today = dayId(now);
  if (S.daily.day !== today) S.daily = { day: today, prog: {}, claimed: {}, bonus: false };
  if (S.login.day !== today) {
    const yest = dayId(now - 864e5);
    S.login.streak = S.login.day === yest ? S.login.streak + 1 : 1;
    S.login.day = today; S.login.pending = 1;
  }
}
const loginGems = S => 10 * ((S.login.streak - 1) % 7 + 1);
function claimLogin(S) {
  if (!S.login.pending) return null;
  S.login.pending = 0;
  const g = loginGems(S), chest = (S.login.streak - 1) % 7 === 6;
  S.gems += g;
  if (chest) S.chests.skill++;
  return { g, chest, day: (S.login.streak - 1) % 7 + 1 };
}
function claimTask(S, id) {
  const t = TASKS.find(x => x.id === id);
  if (!t || S.daily.claimed[id] || (S.daily.prog[id] || 0) < t.goal) return false;
  S.daily.claimed[id] = 1; S.gems += TASK_GEMS;
  return true;
}
function claimTaskBonus(S) {
  if (S.daily.bonus || !TASKS.every(t => S.daily.claimed[t.id])) return false;
  S.daily.bonus = true; S.chests.unit++; S.gems += 20;
  return true;
}
const ACH = [
  { id: 'kills', n: 'الجزّار', d: 'اقتل زومبي', t: [1e3, 1e4, 1e5, 1e6, 1e7] },
  { id: 'best', n: 'المتقدّم', d: 'وصّل للمرحلة', t: [10, 50, 120, 250, 450] },
  { id: 'cities', n: 'محرّر المدن', d: 'خلّص مدن', t: [1, 3, 5, 8, 12] },
  { id: 'giants', n: 'قاهر العمالقة', d: 'اقتل عمالقة', t: [1, 10, 50, 200, 800] },
  { id: 'skills', n: 'القائد الحكيم', d: 'استعمل قابليات', t: [10, 100, 800, 4000, 15000] },
  { id: 'ups', n: 'المطوّر', d: 'سوّي ترقيات', t: [100, 1000, 8000, 40000, 150000] },
  { id: 'chests', n: 'جامع الصناديق', d: 'افتح صناديق', t: [1, 10, 40, 120, 300] },
  { id: 'prestiges', n: 'صوت النفير', d: 'سوّي نفير', t: [1, 5, 15, 40, 100] },
  { id: 'perfect', n: 'سور لا يُخترق', d: 'اربح بدون ما يعبر أحد', t: [5, 30, 150, 500, 1500] },
  { id: 'drops', n: 'صيّاد الإمدادات', d: 'التقط إمدادات', t: [5, 50, 200, 600, 2000] },
];
const ACH_REW = [10, 25, 50, 100, 200];
const ACH_RANK = ['برونزي', 'فضي', 'ذهبي', 'بلاتيني', 'ماسي'];
const achVal = (S, a) => a.id === 'best' ? S.best : (S.stat[a.id] || 0);
function claimAch(S, id) {
  const a = ACH.find(x => x.id === id), got = S.ach[id] || 0;
  if (!a || got >= a.t.length || achVal(S, a) < a.t[got]) return 0;
  S.ach[id] = got + 1; S.gems += ACH_REW[got];
  return ACH_REW[got];
}

// ---------------- offline ----------------
function offlineGain(S, now) {
  if (!S.lastT || !S.cps) return null;
  const sec = (now - S.lastT) / 1000;
  if (sec < 120) return null;
  const n = prM(S, 'night'), use = Math.min(sec, (2 + n) * 3600);
  return { sec, use, cash: use * S.cps * (0.15 + 0.05 * n) };
}

// ---------------- weekly events ----------------
const TIERS = [20, 50, 100, 180, 300, 450, 650, 900, 1200, 1600];
const TIER_REW = [{ gems: 20 }, { chest: 'unit' }, { gems: 40 }, { chest: 'skill' }, { gems: 60 }, { chest: 'unit', n: 2 }, { gems: 80 }, { chest: 'skill', n: 2 }, { gems: 120 }, { chest: 'unit', n: 3 }];
const EVENTS = {
  endless: { n: 'حصار بلا نهاية', d: 'موجات ما تخلص بجيشك الحالي. كل موجة أصعب بوايد من اللي قبلها وتنطيك نقاط أكثر، وكل 5 موجات تختار دعم. تكدر تنسحب بأي وقت وتاخذ نقاطك.', c: '#c04a3a' },
  mega:    { n: 'العملاق الأكبر', d: 'عملاق واحد صحته تبقى طول الأسبوع. كل 1% من صحته تشيله = نقطة. 60 ثانية لكل هجمة.', c: '#7a4ac0' },
  fac:     { n: 'الورشة', d: 'خطوط إنتاج تشتغل حتى وانت طالع. رقّيها، وكل 25 مستوى للخط يضاعف إنتاجه.', c: '#3a8a6a' },
};
const weekId = now => Math.floor((now / 864e5 + 3) / 7);
const LINES = [
  { n: 'طلقات', c: 5, g: 1.15, o: 1 },
  { n: 'أكياس رمل', c: 90, g: 1.16, o: 9 },
  { n: 'خوذ', c: 1500, g: 1.17, o: 80 },
  { n: 'دروع', c: 25000, g: 1.18, o: 700 },
  { n: 'مولّدات', c: 450000, g: 1.19, o: 6500 },
];
function ensureWeek(S, now) {
  const w = weekId(now);
  if (S.ev && S.ev.week === w) return false;
  S.ev = {
    week: w,
    endless: { pts: 0, best: 0, claimed: 0 },
    mega: { pts: 0, hp: 0, max: 0, n: 0, claimed: 0 },
    fac: { pts: 0, claimed: 0, prod: 0, total: 0, lines: [1, 0, 0, 0, 0], mult: 1, last: now },
  };
  return true;
}
const lineCost = (i, lv) => Math.ceil(LINES[i].c * LINES[i].g ** lv);
const lineOut = (F, i) => LINES[i].o * F.lines[i] * 2 ** Math.floor(F.lines[i] / 25) * F.mult;
const facRate = F => F.lines.reduce((a, _, i) => a + lineOut(F, i), 0);
const facMilestones = F => F.lines.reduce((a, lv) => a + Math.floor(lv / 25), 0);
const facPts = F => Math.floor(25 * Math.log2(1 + F.total / 50)) + 15 * facMilestones(F);
function facTick(S, now) {
  const F = S.ev.fac, sec = Math.min(8 * 3600, Math.max(0, (now - F.last) / 1000));
  F.last = now;
  const g = facRate(F) * sec;
  F.prod += g; F.total += g;
  F.pts = facPts(F);
  return g;
}
function facBuy(S, i) {
  const F = S.ev.fac, c = lineCost(i, F.lines[i]);
  if (F.prod < c || (i > 0 && !F.lines[i - 1])) return false;
  F.prod -= c; F.lines[i]++; F.pts = facPts(F);
  return true;
}
const retoolMult = F => 1 + 0.5 * Math.sqrt(F.total / 1e5);
function facRetool(S) {
  const F = S.ev.fac;
  if (F.total < 1e5 || retoolMult(F) < F.mult * 1.2) return false;
  F.mult = retoolMult(F); F.prod = 0; F.lines = [1, 0, 0, 0, 0];
  return true;
}
function claimTier(S, ev) {
  const E = S.ev[ev], i = E.claimed;
  if (i >= TIERS.length || E.pts < TIERS[i]) return null;
  E.claimed++;
  const r = TIER_REW[i];
  if (r.gems) S.gems += r.gems;
  if (r.chest) S.chests[r.chest] += r.n || 1;
  return r;
}
const ENDLESS_PICKS = [
  { id: 'dmg', n: 'ذخيرة خارقة', d: '+30% ضرر' },
  { id: 'lives', n: 'إسعاف', d: '+4 قلوب' },
  { id: 'wall', n: 'سور أعلى', d: '+2.5 م ارتفاع' },
  { id: 'slow', n: 'أسلاك شائكة', d: 'الزومبي أبطأ 15%' },
  { id: 'cool', n: 'قهوة', d: 'القابليات أسرع 25%' },
  { id: 'crit', n: 'قنّاصة الليل', d: '+10% ضربة ×3' },
];
const endlessPicks = B => ENDLESS_PICKS.filter(p => !(p.id === 'cool' && B.buffs.cool)).sort(() => Math.random() - .5).slice(0, 3); // a second coffee would add nothing

// ---------------- battle ----------------
// Danger: an easy win makes the next level's zombies tougher, a costly one eases them, so a strong army
// still gets a fight. Never below 1, so a weak army never faces more than the level's own numbers.
const HEAT = { from: 4, none: 1.8, easy: 1.5, calm: 1.25, hurt: .8, lose: .5, boss: .7, max: 30 }; // boss: bosses take only part of it (power)
const RUSH = { at: .7, lull: 2.5, rate: 2 }; // at heat above 1 the last part of a level arrives as one big charge
function nextHeat(S, B) {
  if (S.level < HEAT.from) return 1;
  const lost = 1 - B.lives / B.maxLives;
  const m = B.phase === 'lost' ? HEAT.lose : lost > .4 ? HEAT.hurt : lost > 0 || B.peak > .65 ? 1 : B.peak > .35 ? HEAT.calm : B.peak > .12 ? HEAT.easy : HEAT.none;
  if (m > 1 && S.level < S.fell) return S.heat; // replaying the way back to a lost level must not make it harder again
  return Math.max(1, Math.min(HEAT.max, S.heat * m));
}

const ZT = {
  walk:     { n: 'زومبي', hp: 1, spd: [1.1, 1.5], cash: 1, w: 1, climb: .13, sz: 1 },
  run:      { n: 'راكض', hp: .7, spd: [2.2, 2.7], cash: 1, w: 1, climb: .2, sz: .95 },
  heavy:    { n: 'ثقيل', hp: 3, spd: [.7, .9], cash: 3, w: 2, climb: .08, sz: 1.3 },
  jumper:   { n: 'القافز', d: 'يتسلق بسرعة', hp: .9, spd: [1.6, 2], cash: 1.5, w: 1, climb: .32, sz: .95 },
  armor:    { n: 'المدرّع', d: 'ياخذ نص ضرر الانفجارات والنار', hp: 2, spd: [.9, 1.1], cash: 2, w: 1.4, climb: .1, sz: 1.1, armor: .5 },
  crow:     { n: 'الغراب', d: 'يطير فوق السور، بس اللي مكتوب عنده «يصيد الطيور: نعم» يصيبه', hp: .6, spd: [2.4, 3], cash: 1.5, w: 0, climb: 0, sz: .8, air: 1 },
  gas:      { n: 'حامل الوقود', d: 'ينفجر من يموت ويأذي اللي حوله', hp: 1.2, spd: [1, 1.2], cash: 2, w: 1, climb: .12, sz: 1.05, gas: 1 },
  screamer: { n: 'الصارخ', d: 'يسرّع الزومبي اللي حوله', hp: 1.5, spd: [.9, 1.1], cash: 2, w: 1, climb: .1, sz: 1, scream: 1 },
  kami:     { n: 'الانتحاري', d: 'ينفجر بالسور ويوطّيه لآخر المعركة', hp: .8, spd: [2.6, 3], cash: 2, w: 0, climb: 0, sz: .95, kami: 1 },
  giant:    { n: 'العملاق', d: 'يرمي صخر يعطّل جنودك ويصرخ يسرّع الزومبي، وإذا وصل للسور يكسره ويعبر', hp: 45, spd: [.5, .55], cash: 30, w: 6, climb: .05, sz: 2.4, giant: 1 },
};

const SMASH = { every: 3, part: .08, low: 3 }; // a giant at the wall: seconds per blow, share of the wall it breaks, height it steps over
function breakWall(B, m) { B.wallDmg = Math.max(B.wallDmg, Math.min(B.baseH - SMASH.low, B.wallDmg + m)); B.H = B.baseH - B.wallDmg; }
function baseBattle(S, info, lives) {
  const H = wallH(S.wall);
  return {
    info, mode: info.mode, baseH: H, H, wallDmg: 0, t: 0, spawned: 0, killed: 0, lives, maxLives: lives,
    Z: [], shells: [], acc: [], spawnAcc: 0, overAcc: 0, h: 0, toe: 0, phase: 'play', endT: 0, cash: 0,
    giantAt: [], ev: [], fx: [], tr: [], cd: {}, rage: 0, slow: 0, roar: 0, fireT: 0, drone: 0, mines: [], timed: [],
    stun: [0, 0, 0, 0, 0], focus: null, drop: null, dropT: 45, buffs: { dmg: 0, slow: 0, cool: 0, crit: 0, wall: 0 },
    sight: 99, /* metres from the wall that the screen shows, set by the UI every frame */ aim: null, speed: 1, gunAcc: 1, gunHeat: 0, gunJam: false, cmdAcc: 0, stakeAcc: 0, catT: 3, droneAcc: 0, blasts: [], wave: 0, pts: 0, megaDmg: 0, heat: info.mode !== 'camp' ? 1 : info.boss ? S.heat ** HEAT.boss : S.heat, rush: 0, lull: 0, peak: 0, perfect: true, dps: armyDps(S),
  };
}
function initCooldowns(S, B) { for (const id of SKIDS) B.cd[id] = skCd(S, B, id) / 2; } // all of them, so swapping skills mid-battle skips no wait
function newBattle(S) {
  const info = levelInfo(S.level), B = baseBattle(S, info, maxLives(S));
  if (info.giants) B.giantAt.push(Math.floor(info.N * .6));
  if (info.giants > 1) B.giantAt.push(Math.floor(info.N * .85));
  lead(B);
  initCooldowns(S, B);
  return B;
}
const EW = { hp: .3, grow: 1.3, n: 5, t: .5 }; // endless curve: start health, growth per wave, zombies and seconds added per wave
function waveInfo(S, w) {
  const b = levelInfo(S.level);
  return { ...b, mode: 'endless', boss: w % 10 === 0, cityBoss: false, hp: b.hp * EW.hp * EW.grow ** (w - 1), N: Math.min(260, 14 + EW.n * w),
    T: 16 + EW.t * w, cpk: 0, p: Math.min(20, 2 + w), giants: w % 10 === 0 ? 1 : 0, specials: SPECIAL_ORDER.slice(0, Math.max(2, b.c - 1)) };
}
function newEndless(S) {
  const B = baseBattle(S, waveInfo(S, 1), 10);
  B.wave = 1;
  lead(B);
  initCooldowns(S, B);
  return B;
}
function nextWave(B, S) {
  B.wave++;
  B.info = waveInfo(S, B.wave);
  B.spawned = 0; B.spawnAcc = 0; B.endT = 0;
  if (B.info.giants) B.giantAt = [Math.floor(B.info.N * .5)];
  lead(B);
}
// the first few start near the wall so a level or wave gets going within seconds, not after a long walk in
function lead(B) { // already walking in at the screen edge, so the fight starts at once
  for (let k = 0; k < 3; k++) { spawnZ(B, 'walk').x = 16 + k * .9 + Math.random() * .5; B.spawned++; }
}
function pickEndless(S, B, id) {
  if (B.phase !== 'pick') return;
  const bf = B.buffs;
  if (id === 'dmg') bf.dmg += .3;
  if (id === 'lives') { B.maxLives += 4; B.lives += 4; }
  if (id === 'wall') { bf.wall += 2.5; B.baseH += 2.5; B.H = B.baseH - B.wallDmg; }
  if (id === 'slow') bf.slow = Math.min(.6, bf.slow + .15);
  if (id === 'cool') bf.cool = 1;
  if (id === 'crit') bf.crit += .1;
  B.picks = null; B.phase = 'play';
  nextWave(B, S);
}
function megaMax(S) { return Math.max(1, armyDps(S)) * 220 * 2.5 ** S.ev.mega.n; }
function newMega(S) {
  const M = S.ev.mega;
  if (M.hp <= 0) { M.max = megaMax(S); M.hp = M.max; }
  const b = levelInfo(S.level);
  const info = { ...b, mode: 'mega', boss: true, cityBoss: false, hp: b.hp * .5, N: 1e9, T: 1, cpk: 0, p: 12, giants: 0, specials: SPECIAL_ORDER.slice(0, Math.max(2, b.c - 1)) };
  const B = baseBattle(S, info, 10);
  spawnZ(B, 'giant');
  const g = B.Z[0];
  g.boss = 1; g.hp = M.hp; g.mhp = M.max; g.x = FIELD - 2; g.spd = .9;
  initCooldowns(S, B);
  return B;
}

function spawnZ(B, type) {
  const zt = ZT[type], hp = B.info.hp * B.heat * zt.hp * (type === 'giant' && B.info.cityBoss ? 1.3 : 1);
  const z = { x: 18.5 + Math.random() * 2.5, hp, mhp: hp, spd: zt.spd[0] + Math.random() * (zt.spd[1] - zt.spd[0]),
    t: type, st: 0, a: 0, ph: Math.random() * 6, fl: 0, dead: false, j: Math.random(), abT: 5 + Math.random() * 3, ab: 0 };
  if (zt.air) z.fy = 3 + Math.random() * 3.5;
  B.Z.push(z);
  return z;
}
function pickType(info) {
  const r = Math.random(), sp = info.specials;
  if (sp.length && r < .15) return Math.random() < .45 ? sp[sp.length - 1] : sp[Math.floor(Math.random() * sp.length)];
  if (info.p >= 7 && r < .21) return 'heavy';
  if (info.p >= 3 && r < .34) return 'run';
  return 'walk';
}
const isAir = z => !!ZT[z.t].air;
const inView = (B, z) => zx(B, z) <= B.sight; // nothing is aimed at or hurt before the player can see it
const zx = (B, z) => z.st === 0 ? z.x : B.toe * (1 - z.a) + .15;
const zy = (B, z) => isAir(z) ? z.fy : z.st === 0 ? 0 : Math.max(B.h * z.a, z.wh || 0); // wh: height reached on the bare wall
const battleM = B => (B.rage > 0 ? 2 : 1) * (1 + B.buffs.dmg);
const critChance = (S, B) => .02 * prM(S, 'crit') + B.buffs.crit;

// k: slot index, -1 skill/other, -2 commander. area: splash or flame (armor halves it).
function hit(S, B, z, d, k, area) {
  if (z.dead || !inView(B, z)) return;
  if (area && ZT[z.t].armor) d *= ZT[z.t].armor;
  z.hp -= d; z.fl = .08;
  if (z.boss) { B.megaDmg += Math.min(d, z.hp + d); if (z.hp <= 0) { z.dead = true; B.megaKill = true; } return; }
  if (z.hp > 0) return;
  z.dead = true;
  const s = k >= 0 ? S.slots[k] : null;
  const c = B.info.cpk * ZT[z.t].cash * lootM(S) * (s && has(s, 'cash') ? 1.4 : 1);
  B.cash += c; S.cash += c; S.kills++; B.killed++;
  track(S, 'kills');
  if (z.t === 'giant') { track(S, 'giants'); B.ev.push('gdown'); }
  if (ZT[z.t].gas) B.blasts.push({ x: zx(B, z), y: zy(B, z), d: B.info.hp * B.heat * 3 });
  if (B.fx.length < 70) B.fx.push({ kill: 1, x: zx(B, z), y: zy(B, z), zt: z.t, cash: c, t: 0 });
  sfx('die', z.t);
}
function dmgTo(S, B, k, z, d) {
  let m = 1;
  if (k >= 0) {
    const s = S.slots[k], ut = UT[s.t];
    if (z.t === 'giant') m *= (ut.giantX || 1) * (has(s, 'giant') ? 2.5 : 1);
    if (z.st === 1 && !isAir(z)) m *= (ut.pileX || 1) * (has(s, 'pile') ? 2 : 1);
    if (isAir(z) && has(s, 'air')) m *= 2;
    if (isAir(z)) m *= ut.airX || 1;
    if (has(s, 'crit') && Math.random() < .15) m *= 4;
  }
  const cc = critChance(S, B);
  if (cc && Math.random() < cc) m *= 3;
  return d * m;
}
function blast(S, B, x, y, r, d, k) {
  const hits = B.Z.filter(z => !z.dead && Math.hypot(zx(B, z) - x, zy(B, z) - y) <= r);
  const share = hits.length > 5 ? 5 / hits.length : 1;
  for (const z of hits) hit(S, B, z, dmgTo(S, B, k, z, d * share), k, true);
  if (B.fx.length < 70) B.fx.push({ boom: 1, x, y, r, t: 0 });
}
function canHit(s, z) { return !isAir(z) || UT[s.t].air || has(s, 'air'); }
function inRange(S, B, k) {
  const s = S.slots[k], ut = UT[s.t], range = ut.range * (has(s, 'range') ? 1.35 : 1), out = [];
  for (const z of B.Z) {
    if (z.dead || !inView(B, z) || !canHit(s, z)) continue;
    const x = zx(B, z);
    if (x <= range && x >= ut.min) out.push(z);
  }
  return out;
}
function nearest(B, list) {
  let best = null, bx = 1e9;
  for (const z of list) { const x = zx(B, z) - zy(B, z) * .3; if (x < bx) { bx = x; best = z; } }
  return best;
}
function nearFocus(B, list) {
  if (!B.focus) return null;
  let best = null, bd = 3.5;
  for (const z of list) { const d = Math.abs(zx(B, z) - B.focus.x); if (d < bd) { bd = d; best = z; } }
  return best;
}
function fire(S, B, k, dmg) {
  const s = S.slots[k], ut = UT[s.t], list = inRange(S, B, k);
  if (!list.length) return false;
  const sp = has(s, 'splash') ? 1.5 : 1;
  let t = (ut.kind === 'tip' || ut.kind === 'pierce' || ut.kind === 'splash') ? nearFocus(B, list) : null;
  if (!t && ut.kind === 'tip' && Math.random() < .7) for (const z of list) if (z.st === 1 && !isAir(z) && (!t || z.a > t.a)) t = z;
  if (!t && ut.kind === 'tip') t = list.find(isAir) || null;
  if (!t && ut.airX) t = list.find(isAir) || null;
  if (!t && ut.kind === 'net') t = nearest(B, list.filter(z => z.st === 0 && !(z.net > 0))) || nearest(B, list);
  if (!t && (ut.kind === 'near' || ut.kind === 'cone' || ut.kind === 'chain')) t = nearest(B, list);
  if (!t) for (let n = 0; n < 3; n++) { const z = list[Math.floor(Math.random() * list.length)]; if (!t || zx(B, z) < zx(B, t)) t = z; }
  const tx = zx(B, t), ty = zy(B, t);
  if (ut.kind === 'splash') {
    const T = ut.snd === 'rocket' ? .35 : .45;
    B.shells.push({ x: tx, y: ty, t: T, T, dmg, r: ut.r * sp, k, rocket: ut.snd === 'rocket' });
  } else if (ut.kind === 'pierce') {
    const line = list.filter(z => Math.abs(zx(B, z) - tx) < 3 && Math.abs(zy(B, z) - ty) < 2.5).sort((a, b) => zx(B, a) - zx(B, b)).slice(0, Math.round(ut.pierce * sp));
    let d = dmg;
    for (const z of line) { hit(S, B, z, dmgTo(S, B, k, z, d), k); d *= .85; }
  } else if (ut.kind === 'cone') {
    const near = list.slice().sort((a, b) => zx(B, a) - zx(B, b)).slice(0, Math.round(ut.targets * sp));
    for (const z of near) hit(S, B, z, dmgTo(S, B, k, z, dmg * .55), k, ut.snd === 'cone');
  } else if (ut.kind === 'chain') {
    const pts = []; let cur = t, d = dmg;
    for (let n = Math.round(ut.jumps * sp); cur && n > 0; n--) {
      cur.zap = 1; pts.push([zx(B, cur), zy(B, cur)]); hit(S, B, cur, dmgTo(S, B, k, cur, d), k); d *= .8;
      let nx = null, best = 3.5;
      for (const z of B.Z) { if (z.dead || z.zap || !inView(B, z)) continue; const g = Math.hypot(zx(B, z) - zx(B, cur), zy(B, z) - zy(B, cur)); if (g < best) { best = g; nx = z; } }
      cur = nx;
    }
    for (const z of B.Z) z.zap = 0;
    B.fx.push({ bolt: pts, t: 0, spark: 1 });
  } else if (ut.kind === 'net') {
    for (const z of B.Z) if (!z.dead && !isAir(z) && Math.hypot(zx(B, z) - tx, zy(B, z) - ty) <= ut.r * sp) { if (z.st === 0) z.net = 3; hit(S, B, z, dmgTo(S, B, k, z, dmg), k); }
  } else hit(S, B, t, dmgTo(S, B, k, t, dmg), k);
  if (B.tr.length < 80) B.tr.push({ k, x: tx, y: ty, t: 0, kind: ut.kind, snd: ut.snd });
  sfx('shot', ut.snd);
  return true;
}

// ---------------- skills in battle ----------------
function castSkill(S, B, id) {
  if (!id || !S.sk[id] || B.phase !== 'play' || (B.cd[id] || 0) > 0) return false;
  const lv = S.sk[id].lv, m = skLvM(lv), hp = B.info.hp * B.heat;
  B.cd[id] = skCd(S, B, id);
  track(S, 'skills');
  if (id === 'oil') { for (const z of B.Z) if (!z.dead && z.st === 1 && !isAir(z)) hit(S, B, z, hp * 2.2 * m, -1, true); B.fx.push({ oil: 1, t: 0 }); }
  if (id === 'air') { for (let i = 0; i < 6; i++) B.timed.push({ t: .3 + i * .16, x: 2 + i * Math.min(3, (B.sight - 2) / 5), y: 0, r: 2.5, d: hp * 3.5 * m }); B.fx.push({ plane: 1, t: 0 }); }
  if (id === 'sand') B.slow = 7 + .5 * (lv - 1);
  if (id === 'rage') B.rage = 8 + .3 * (lv - 1);
  if (id === 'bolt') {
    const pts = [], list = B.Z.filter(z => !z.dead && inView(B, z)).sort((a, b) => zx(B, a) - zx(B, b)).slice(0, 12 + lv);
    for (const z of list) { pts.push([zx(B, z), zy(B, z)]); hit(S, B, z, hp * 3.5 * m, -1); }
    B.fx.push({ bolt: pts, t: 0 });
  }
  if (id === 'mines') { B.mines = []; for (let i = 0; i < 8; i++) B.mines.push({ x: 3 + i * Math.min(1.4, (B.sight - 4) / 7) + Math.random() * .6, d: hp * 5 * m, t: 20 }); }
  if (id === 'arty') for (let i = 0; i < 14; i++) {
    const w = B.Z.filter(z => !z.dead && z.st === 0 && !isAir(z) && inView(B, z));
    const z = w[Math.floor(Math.random() * w.length)];
    B.timed.push({ t: .4 + i * .25, x: z ? z.x - z.spd * (.4 + i * .25) : 4 + Math.random() * Math.min(14, B.sight - 4), y: 0, r: 1.8, d: hp * 2.5 * m, whistle: 1 });
  }
  if (id === 'fire') { B.fireT = 6; B.fireD = hp * 1.2 * m; }
  if (id === 'drone') { B.drone = 10; B.droneD = hp * .6 * m; }
  if (id === 'mend') { B.lives = Math.min(B.maxLives, B.lives + 3 + Math.floor(lv / 4)); }
  B.ev.push('sk:' + id);
  sfx('skill', id);
  return true;
}
function autoWant(B, id, alive, giant) {
  if (id === 'oil') return B.h >= B.H * .45;
  if (id === 'sand') return B.h >= B.H * .55;
  if (id === 'mend') return B.lives <= B.maxLives - 4;
  if (id === 'fire') return B.Z.filter(z => !z.dead && zx(B, z) < 4).length >= 10;
  return alive >= 18 || giant;
}
function autoCast(S, B) {
  let alive = 0, giant = false;
  for (const z of B.Z) if (!z.dead && inView(B, z)) { alive++; if (z.t === 'giant') giant = true; }
  for (let i = 0; i < skSlots(S); i++) { const id = S.skEq[i]; if (id && (B.cd[id] || 0) <= 0 && autoWant(B, id, alive, giant)) castSkill(S, B, id); }
}

// ---------------- the simulation step ----------------
function step(S, B, dt) {
  if (B.phase !== 'play') return;
  B.t += dt;
  const info = B.info;
  for (const k of ['rage', 'slow', 'roar', 'fireT', 'drone']) if (B[k] > 0) B[k] = Math.max(0, B[k] - dt);
  for (let k = 0; k < 5; k++) if (B.stun[k] > 0) B.stun[k] -= dt;
  if (B.focus && (B.focus.t -= dt) <= 0) B.focus = null;
  for (const id in B.cd) if (B.cd[id] > 0) B.cd[id] = Math.max(0, B.cd[id] - dt);
  if ((B.dpsT = (B.dpsT || 0) - dt) <= 0) { B.dpsT = .5; B.dps = armyDps(S); }
  const dmgM = battleM(B);

  // spawning
  if (B.mode === 'mega') {
    B.spawnAcc += dt * 2.2;
    while (B.spawnAcc >= 1) { B.spawnAcc--; if (B.Z.length < 120) spawnZ(B, pickType(info)); }
  } else if (B.lull > 0) B.lull -= dt;
  else if (B.spawned < info.N) {
    const prog = B.spawned / info.N;
    if (B.mode === 'camp' && !B.rush && B.heat > 1.1 && prog >= RUSH.at) { B.rush = 1; B.lull = RUSH.lull; B.ev.push('rush'); }
    B.spawnAcc += dt * info.N / info.T * (.7 + .6 * prog) * (B.rush ? Math.min(RUSH.rate, B.heat) : 1);
    while (B.spawnAcc >= 1 && B.spawned < info.N && B.Z.length < 260) {
      B.spawnAcc--;
      let type = pickType(info);
      if (B.giantAt.length && B.spawned >= B.giantAt[0]) { B.giantAt.shift(); type = 'giant'; B.ev.push('giant'); }
      spawnZ(B, type); B.spawned++;
    }
  }

  // the pile: living climbers form a mound against the wall
  let V = 0;
  for (const z of B.Z) if (!z.dead && z.st === 1) V += ZT[z.t].w;
  const target = Math.min(B.H + .4, Math.sqrt(PILE_A * V));
  B.h += (target - B.h) * Math.min(1, dt * 3);
  B.toe = B.h;
  B.peak = Math.max(B.peak, B.h / B.H);

  // movement
  const screams = [];
  for (const z of B.Z) if (!z.dead && ZT[z.t].scream && z.st === 0) screams.push(z.x);
  const walkM = (B.slow > 0 ? .4 : 1) * (B.roar > 0 ? 1.4 : 1) * (1 - B.buffs.slow);
  const climbM = (B.slow > 0 ? .5 : 1) * (1 - .06 * wwLv(S, 'tar'));
  for (const z of B.Z) {
    if (z.dead) continue;
    z.fl = Math.max(0, z.fl - dt);
    const zt = ZT[z.t];
    if (z.boss) { z.x = Math.min(z.x, B.sight + 1); /* no waiting: the 60 seconds are running */ if (z.x > 5) z.x -= z.spd * walkM * dt; z.ph += dt * 2; continue; }
    if (z.st === 0) {
      let m = walkM;
      if (z.net > 0) { z.net -= dt; m *= .5; }
      if (!zt.scream) for (const x of screams) if (Math.abs(x - z.x) < 3) { m *= 1.5; break; }
      z.x -= z.spd * m * dt; z.ph += dt * z.spd * 3;
      if (zt.air) { if (z.x <= .2) { z.dead = true; B.lives--; B.perfect = false; B.ev.push('over'); B.killed++; } continue; }
      if (z.x <= B.toe + .3) {
        if (zt.kami) {
          z.dead = true; B.killed++;
          breakWall(B, 1.25);
          B.fx.push({ boom: 1, x: .5, y: B.h, r: 2, t: 0 }); B.ev.push('kami');
          continue;
        }
        z.st = 1; z.a = 0;
        if (zt.giant) { z.sm = SMASH.every; B.ev.push('smash1'); }
      }
    } else {
      z.a = Math.min(1, z.a + zt.climb * climbM * dt * (1.2 - .4 * z.j)); z.ph += dt * 2;
      if (zt.giant) { // too heavy to climb the stones: breaks the wall down, then steps over it
        if ((z.sm -= dt) <= 0) {
          z.sm = SMASH.every;
          if (B.H <= SMASH.low + .01) { z.dead = true; B.lives -= 5; B.perfect = false; B.ev.push('over'); B.killed++; continue; }
          breakWall(B, B.baseH * SMASH.part);
          B.fx.push({ boom: 1, x: .3, y: zy(B, z) + 2, r: 1.6, t: 0 }); B.ev.push('smash');
        }
      } else if (z.a >= 1 && B.h < B.H - REACH) { // top of a low pile: keep climbing the stones, slower than the pile
        z.wh = Math.max(z.wh || 0, B.h) + WALL_CLIMB * climbM * (zt.climb / .13) * dt;
        if (z.wh >= B.H - .2) { z.dead = true; B.lives--; B.perfect = false; B.ev.push('over'); B.killed++; }
      }
    }
    // giant abilities
    if (zt.giant && z.x < 16 && inView(B, z)) {
      if ((z.abT -= dt) <= 0) {
        z.abT = 7;
        z.ab ^= 1;
        if (z.ab) {
          const occ = [0, 1, 2, 3, 4].filter(k => S.slots[k]);
          const k = occ[Math.floor(Math.random() * occ.length)];
          B.stun[k] = 3; B.fx.push({ rock: 1, x: zx(B, z), y: zy(B, z) + 3, k, t: 0 }); B.ev.push('rock');
        } else { B.roar = 4; B.ev.push('roar'); }
      }
    }
  }

  // crossing over the wall
  if (B.h >= B.H - REACH) {
    B.overAcc += dt;
    if (B.overAcc >= OVER_GAP) {
      B.overAcc = 0;
      let top = null;
      for (const z of B.Z) if (!z.dead && z.st === 1 && (!top || z.a > top.a)) top = z;
      if (top) { top.dead = true; B.lives -= top.t === 'giant' ? 5 : 1; B.perfect = false; B.ev.push('over'); B.killed++; }
    }
  } else B.overAcc = 0;

  // army
  for (let k = 0; k < S.slots.length; k++) {
    const s = S.slots[k];
    if (!s || B.stun[k] > 0) continue;
    const ut = UT[s.t], m = men(s.l), dps = unitDps(S, k) * dmgM;
    B.acc[k] = (B.acc[k] ?? Math.random()) + ut.rate * m * dt;
    const dmg = dps / (ut.rate * m);
    let n = 0;
    while (B.acc[k] >= 1 && n++ < 40) { if (!fire(S, B, k, dmg)) { B.acc[k] = Math.min(B.acc[k], 1); break; } B.acc[k]--; }
  }
  // commander: a share of the army's power, aimed where the player taps
  if (S.cmd) {
    B.cmdAcc += dt * 3;
    while (B.cmdAcc >= 1) {
      B.cmdAcc--;
      const list = B.Z.filter(z => !z.dead && zx(B, z) < 22 && inView(B, z));
      if (!list.length) { B.cmdAcc = 0; break; }
      const t = nearFocus(B, list) || nearest(B, list);
      hit(S, B, t, dmgTo(S, B, -2, t, B.dps * cmdShare(S) * dmgM / 3), -2);
      if (B.tr.length < 80) B.tr.push({ k: -2, x: zx(B, t), y: zy(B, t), t: 0, kind: 'cmd' });
      sfx('shot', 'cmd');
    }
  }
  // wall gun: the UI sets B.aim every frame, { x, y, z }: z is the zombie under the finger, null on bare ground
  if (B.aim && !B.gunJam) {
    B.gunAcc += dt * WGUN.rate; B.gunHeat += dt / B.speed / WGUN.hot;
    while (B.gunAcc >= 1) {
      B.gunAcc--;
      const z = B.aim.z;
      if (z && !z.dead) hit(S, B, z, dmgTo(S, B, -4, z, B.dps * WGUN.share * dmgM / WGUN.rate), -4);
      if (B.tr.length < 80) B.tr.push({ k: -4, x: B.aim.x, y: B.aim.y, t: 0, kind: 'gun', hit: !!z });
      sfx('shot', 'gun');
    }
    if (B.gunHeat >= 1) { B.gunHeat = 1; B.gunJam = true; B.ev.push('gunhot'); }
  } else {
    B.gunAcc = Math.min(1, B.gunAcc + dt * WGUN.rate); // ready at the next touch, but quick taps fire no faster
    B.gunHeat = Math.max(0, B.gunHeat - dt / B.speed / WGUN.cool);
    if (B.gunHeat <= WGUN.ok) B.gunJam = false;
  }
  // wall weapons
  const st = wwLv(S, 'stakes');
  if (st) {
    B.stakeAcc += dt * 4;
    while (B.stakeAcc >= 1) {
      B.stakeAcc--;
      const low = B.Z.filter(z => !z.dead && z.st === 1 && z.a < .35);
      if (!low.length) { B.stakeAcc = 0; break; }
      hit(S, B, low[Math.floor(Math.random() * low.length)], B.dps * .05 * st * dmgM / 4, -1);
    }
  }
  const cat = wwLv(S, 'catapult');
  if (cat && (B.catT -= dt) <= 0) {
    B.catT = 3;
    const far = B.Z.filter(z => !z.dead && z.st === 0 && !isAir(z) && z.x > 7 && z.x < 22 && inView(B, z));
    if (far.length) { const z = far[Math.floor(Math.random() * far.length)]; B.shells.push({ x: z.x - z.spd, y: 0, t: 1, T: 1, dmg: B.dps * .08 * cat * 3 * dmgM, r: 2.5, k: -1, rock: 1 }); }
  }
  // ongoing skills
  if (B.fireT > 0) for (const z of B.Z) if (!z.dead && !isAir(z) && zx(B, z) < 3.5) hit(S, B, z, B.fireD * dt, -1, true);
  if (B.drone > 0) {
    B.droneAcc += dt * 6;
    while (B.droneAcc >= 1) {
      B.droneAcc--;
      const list = B.Z.filter(z => !z.dead && inView(B, z));
      if (!list.length) break;
      const z = list[Math.floor(Math.random() * list.length)];
      hit(S, B, z, B.droneD, -1);
      if (B.tr.length < 80) B.tr.push({ k: -3, x: zx(B, z), y: zy(B, z), t: 0, kind: 'drone' });
    }
  }
  for (let i = B.mines.length - 1; i >= 0; i--) {
    const mn = B.mines[i];
    mn.t -= dt;
    const trig = B.Z.find(z => !z.dead && z.st === 0 && !isAir(z) && Math.abs(z.x - mn.x) < .4);
    if (trig || mn.t <= 0) { B.mines.splice(i, 1); if (trig) { blast(S, B, mn.x, 0, 1.6, mn.d, -1); sfx('boom'); } }
  }
  for (let i = B.timed.length - 1; i >= 0; i--) {
    const e = B.timed[i];
    if ((e.t -= dt) > 0) continue;
    B.timed.splice(i, 1);
    blast(S, B, e.x, e.y, e.r, e.d, -1); sfx('boom');
  }
  // shells in flight
  for (let i = B.shells.length - 1; i >= 0; i--) {
    const sh = B.shells[i];
    if ((sh.t -= dt) > 0) continue;
    B.shells.splice(i, 1);
    blast(S, B, sh.x, sh.y, sh.r, sh.dmg, sh.k);
    sfx('boom');
  }
  // fuel carriers chain-explode
  for (let n = 0; B.blasts.length && n < 8; n++) { const b = B.blasts.shift(); blast(S, B, b.x, b.y, 2, b.d, -1); sfx('boom'); }

  // supply drop drifting down
  if (B.mode === 'camp') {
    if (!B.drop && (B.dropT -= dt) <= 0) { B.drop = { x: 6 + Math.random() * Math.min(10, B.sight - 7), y: B.H + 6, t: 14 }; B.dropT = 90; }
    if (B.drop) { B.drop.y = Math.max(0, B.drop.y - dt * .9); if ((B.drop.t -= dt) <= 0) B.drop = null; }
  }
  if (S.auto && unlocked(S, 'auto')) autoCast(S, B);

  B.Z = B.Z.filter(z => !z.dead);
  if (B.lives <= 0) { B.lives = 0; B.phase = 'lost'; return; }
  if (B.mode === 'mega') {
    if (B.megaKill) { B.phase = 'won'; return; }
    if (B.t >= 60) { B.phase = 'lost'; return; }
  } else if (B.spawned >= info.N && B.Z.length === 0) {
    B.endT += dt;
    if (B.endT > .6) {
      if (B.mode === 'endless') {
        B.pts += B.wave * 2; // doubled with the steeper curve so a run pays about the same
        if (B.wave % 5 === 0) { B.picks = endlessPicks(B); B.phase = 'pick'; B.ev.push('pick'); }
        else { nextWave(B, S); B.ev.push('wave'); }
      } else B.phase = 'won';
    }
  }
}
const dropCash = B => B.info.cpk * B.info.N / B.info.T * 25 + 5;
function claimDrop(S, B) {
  if (!B.drop) return 0;
  const c = dropCash(B) * lootM(S);
  S.cash += c; B.cash += c; B.drop = null;
  track(S, 'drops');
  return c;
}
function setFocus(B, x) { B.focus = { x: Math.max(0, Math.min(FIELD, x)), t: 6 }; }

// ---------------- results ----------------
function winLevel(S, B) {
  const info = B.info;
  S.heat = nextHeat(S, B);
  const bonus = (B.cash * .3 + 5 * info.cpk) * (info.boss ? 2 : 1);
  S.cash += bonus;
  const gems = info.cityBoss ? 25 : info.boss ? 5 : 1;
  S.gems += gems;
  if (B.t > 5) S.cps = S.cps ? S.cps * .7 + (B.cash / B.t) * .3 : B.cash / B.t;
  track(S, 'wins');
  if (B.perfect) track(S, 'perfect');
  const res = { bonus, gems, city: false, perfect: B.perfect };
  if (info.cityBoss) {
    const gain = S.slots.reduce((a, s) => a + (s ? stars(s.l) : 0), 0) + 5;
    S.vets += gain; S.heat = 1;
    S.slots = freshSlots(S); S.wall = prM(S, 'base'); S.offer = null; S.perkOffer = null;
    const supply = startCash(S, info.c + 1) * 2;
    S.cash += supply; S.gems += 30;
    track(S, 'cities');
    Object.assign(res, { city: true, gain, supply, from: info.c, to: info.c + 1, gems: gems + 30 });
  }
  S.level++;
  S.best = Math.max(S.best, S.level);
  res.unlocks = grantUnlocks(S);
  return res;
}
function loseLevel(S, B) {
  const back = Math.max(B.info.start, S.level - 2);
  S.heat = nextHeat(S, B); S.fell = S.level; S.level = back;
  return back;
}
// Endless and mega battles: bank the points.
function endEvent(S, B) {
  if (B.mode === 'endless') {
    const E = S.ev.endless;
    E.pts += B.pts; E.best = Math.max(E.best, B.wave - 1);
    return { pts: B.pts, wave: B.wave - 1 };
  }
  const M = S.ev.mega;
  const pct = Math.min(M.hp, B.megaDmg) / M.max * 100;
  let pts = Math.floor(pct + 1e-9);
  M.hp = Math.max(0, M.hp - B.megaDmg);
  let felled = false;
  if (M.hp <= 0) { felled = true; pts += 25; M.n++; track(S, 'giants'); }
  M.pts += pts;
  return { pts, pct, felled };
}

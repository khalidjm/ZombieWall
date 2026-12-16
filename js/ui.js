// ===== UI: tabs, popups, input and the main loop =====
const SAVE = 'zombiewall.save.v1';
let S;
try { S = migrate(JSON.parse(localStorage.getItem(SAVE))); } catch { S = newState(); }
let B = newBattle(S), speed = 1, paused = false, lastSave = 0, tab = 'army', evView = '';
const ME = Date.now() + '-' + Math.random(); // this open copy of the game: only the newest one may save
let stopped = false;
try { localStorage.setItem('zombiewall.open', ME); } catch {}
// Time away is paid here, just before lastT moves on, so it counts after a fresh start and after a return from the background alike.
function save() {
  if (stopped) return;
  let open; try { open = localStorage.getItem('zombiewall.open'); } catch {}
  if (open && open !== ME) { stopCopy(); return; }
  const t = Date.now(), off = offlineGain(S, t);
  S.lastT = t;
  if (off && off.cash > 0) { S.cash += off.cash; overlay(`<h2 class="win">رجعت!</h2><p>جنودك ظلّوا يحرسون ${hms(off.use)}</p><div class="big">+${fmt(off.cash)} ●</div><button data-close="1">تمام</button>`); }
  try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch {}
}
function stopCopy() {
  stopped = true; queue.length = 0; ov.classList.remove('on');
  overlay('<h2>اللعبة انفتحت بمكان ثاني</h2><p>وقفت هنا حتى ما يضيع تقدمك.</p><button data-do="reload">كمّل هنا</button>');
}
function dailyReward() {
  if (!S.login.pending) return;
  const r = claimLogin(S);
  overlay(`<h2 class="win">مكافأة اليوم ${r.day}</h2><p>سلسلة دخولك: ${S.login.streak} يوم</p><div class="big">+${r.g} ◆</div>${r.chest ? '<p>+ صندوق قابليات!</p>' : ''}<button data-close="1">استلم</button>`);
  save();
}
const fmt = n => {
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n) + '';
  const u = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  let i = -1;
  while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
  return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)) + u[i];
};
const hms = s => s >= 3600 ? Math.floor(s / 3600) + 'س ' + Math.floor(s % 3600 / 60) + 'د' : Math.floor(s / 60) + 'د ' + Math.floor(s % 60) + 'ث';
const ic = (txt, bg, cls = 'ic') => `<div class="${cls}" style="background:${bg}">${txt}</div>`;
const btn = (act, label, sub, ok, cls = '') => `<button class="buy${ok ? '' : ' off'} ${cls}" data-act="${act}">${sub ? `<small>${sub}</small>` : ''}${label}</button>`;

// ---------------- HUD ----------------
let bannerT = 0;
function banner(txt, s = 2.2) { const b = $('#banner'); b.textContent = txt; b.classList.add('on'); bannerT = s; }
function hud() {
  const i = B.info;
  $('#quit').hidden = B.mode === 'camp' || B.phase === 'done';
  if (B.mode === 'camp') {
    $('#cityN').textContent = cityInfo(i.c).name;
    $('#lvN').textContent = i.boss || i.cityBoss ? `${i.c}-${i.i} · ${i.cityBoss ? 'زعيم المدينة' : 'زعيم'}` : `المرحلة ${i.c}-${i.i} من ${i.len}`;
    $('#prog i').style.width = (B.killed / i.N * 100).toFixed(1) + '%';
  } else if (B.mode === 'endless') {
    $('#cityN').textContent = EVENTS.endless.n;
    $('#lvN').textContent = `الموجة ${B.wave} · النقاط ${B.pts}`;
    $('#prog i').style.width = (Math.min(B.spawned, i.N) / i.N * 100).toFixed(1) + '%';
  } else {
    const M = S.ev.mega, left = Math.max(0, M.hp - B.megaDmg);
    $('#cityN').textContent = EVENTS.mega.n + (M.n ? ' ' + (M.n + 1) : '');
    $('#lvN').textContent = `${Math.max(0, 60 - B.t).toFixed(0)} ث · ضرر ${(B.megaDmg / M.max * 100).toFixed(1)}%`;
    $('#prog i').style.width = (left / M.max * 100).toFixed(1) + '%';
  }
  $('#lives').innerHTML = icon('heart', '♥') + ' ' + B.lives;
  $('#cash').innerHTML = icon('coin', '●') + ' ' + fmt(S.cash);
  $('#gems').innerHTML = icon('gem', '◆') + ' ' + fmt(S.gems);
  $('#dps').textContent = fmt(armyDps(S) * battleM(B)) + ' ضرر/ث' + (S.vets ? ` · ★${S.vets}` : '') + (B.heat > 1.05 ? ` · الخطر ×${B.heat.toFixed(1)}` : '');
  $('#stage').classList.toggle('danger', B.phase === 'play' && (B.h > B.H * .65 || B.lives <= B.maxLives * .3));
  skillBar();
}
function skillBar() {
  const el = $('#skbar');
  if (!unlocked(S, 'skills')) { el.innerHTML = ''; return; }
  let h = '';
  for (let i = 0; i < skSlots(S); i++) {
    const id = S.skEq[i];
    if (!id) { h += `<button class="sk empty" data-tab="skills">${icon('plus', '+')}</button>`; continue; }
    const cd = B.cd[id] || 0, tot = skCd(S, B, id), pct = cd > 0 ? cd / tot * 100 : 0;
    h += `<button class="sk${cd > 0 ? ' cool' : ' ready'}" data-cast="${id}" style="--c:${SK[id].c};--p:${pct}%"><span>${icon(id, SK[id].n.split(' ')[0])}</span>${cd > 0 ? `<b>${Math.ceil(cd)}</b>` : ''}</button>`;
  }
  if (unlocked(S, 'auto')) h += `<button class="sk auto${S.auto ? ' on' : ''}" data-auto="1"><span>${icon('auto', 'أوتو')}</span></button>`;
  if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
}
$('#skbar').addEventListener('pointerdown', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cast) castSkill(S, B, b.dataset.cast);
  else if (b.dataset.auto) { S.auto = !S.auto; save(); }
  else if (b.dataset.tab) { // empty slot: equip a spare skill, or show where new ones come from
    if (SKIDS.some(id => S.sk[id] && !S.skEq.includes(id))) setTab('skills');
    else { setTab('chests'); banner('قابلية ثانية تطلع من صندوق القابليات'); }
  }
  skillBar();
});

// ---------------- tabs ----------------
const TABS = [
  { id: 'army', n: 'الجيش', i: '⚔' },
  { id: 'skills', n: 'القابليات', i: '✦', lock: 'skills' },
  { id: 'chests', n: 'الصناديق', i: '▣', lock: 'chests' },
  { id: 'fort', n: 'التحصين', i: '♜', lock: 'commander' },
  { id: 'pr', n: 'النفير', i: '✪', lock: 'prestige' },
  { id: 'ev', n: 'الأحداث', i: '⚑', lock: 'events' },
  { id: 'tasks', n: 'المهام', i: '✓', lock: 'tasks' },
];
function badge(id) {
  if (id === 'tasks') return TASKS.some(t => !S.daily.claimed[t.id] && (S.daily.prog[t.id] || 0) >= t.goal) || ACH.some(a => (S.ach[a.id] || 0) < 5 && achVal(S, a) >= a.t[S.ach[a.id] || 0]);
  if (id === 'chests') return S.chests.unit + S.chests.skill + S.chests.wall > 0 || Date.now() >= S.freeT;
  if (id === 'ev') return S.ev && ['endless', 'mega', 'fac'].some(k => S.ev[k].claimed < TIERS.length && S.ev[k].pts >= TIERS[S.ev[k].claimed]);
  if (id === 'army') return !!S.offer || !!nextPerkOffer(S);
  return false;
}
function drawTabs() {
  const locked = t => t.lock && !unlocked(S, t.lock);
  const next = Math.min(...TABS.filter(locked).map(t => UNLOCK[t.lock])); // of the locked tabs, show only the next to open
  const h = TABS.filter(t => !locked(t) || UNLOCK[t.lock] === next).map(t => {
    const lock = locked(t);
    return `<button class="tab${tab === t.id ? ' on' : ''}${lock ? ' lock' : ''}" data-tab="${t.id}"><i>${lock ? icon('lock', '🔒') : icon('tab_' + t.id, t.i)}</i>${t.n}${!lock && badge(t.id) ? '<em></em>' : ''}</button>`;
  }).join('');
  const el = $('#tabs');
  if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
}
function setTab(id) {
  const t = TABS.find(x => x.id === id);
  if (t.lock && !unlocked(S, t.lock)) { banner(`${t.n} تنفتح بالمرحلة ${UNLOCK[t.lock]}`); return; }
  stopPress();
  tab = id; evView = ''; panelHTML = ''; drawPanel(); $('#panel').scrollTop = 0;
}
// on touch, not click: a click is lost if the bar redraws mid-tap
$('#tabs').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.tab); });

// ---------------- panel content ----------------
function armyTab() {
  let h = '';
  for (let k = 0; k < 5; k++) {
    const s = S.slots[k];
    if (!s) {
      const open = nextSlot(S) === k, c = slotCost(S, k);
      h += `<div class="row">${ic(icon('plus', '+'), '#3a332b')}<div class="mid"><b>${open ? 'وحدة جديدة' : 'مقفول'}</b><small>${open ? 'تختار وحدة من اثنين' : 'افتح اللي قبله أول'}</small></div>${open ? (S.offer ? btn('offer', 'اختار', '', true) : btn('slot:' + k, fmt(c), 'فتح', S.cash >= c)) : ''}</div>`;
      continue;
    }
    const ut = UT[s.t], c = unitCost(S, k), st = stars(s.l), cl = (S.cards[s.t] && S.cards[s.t].lv) || 0;
    const perks = s.perks.map(p => `<span class="tag">${PERKS[p].n}</span>`).join('');
    h += `<div class="row">${ic(icon(s.t, ut.n[0]), ut.c)}<div class="mid"><b>${ut.n}</b> <span class="lv">مستوى ${s.l}</span> <span class="stars">${'★'.repeat(Math.min(st, 6))}${st > 6 ? '+' + (st - 6) : ''}</span>${cl ? `<span class="lv">بطاقة ${cl}</span>` : ''}<small>${fmt(unitDps(S, k))} ضرر/ث · ${men(s.l)} ${men(s.l) > 1 ? 'جنود' : 'جندي'}${B.stun[k] > 0 ? ' · <span style="color:#ffe060">معطّل!</span>' : ''}</small>${perks ? `<div>${perks}</div>` : ''}<div class="bar"><i style="width:${(s.l % 25) / 25 * 100}%"></i></div></div>${btn('u:' + k, fmt(c), 'ترقية', S.cash >= c, 'hold')}</div>`;
  }
  const max = S.wall >= WALL_MAX, wc = max ? 0 : wallCost(S);
  h += `<div class="row">${ic(icon('wall', '▦'), '#86725a')}<div class="mid"><b>السور</b> <span class="lv">مستوى ${S.wall + 1}</span><small>${wallH(S.wall)} م${max ? ' · أعلى ارتفاع' : ' · الجاي ' + wallH(S.wall + 1) + ' م'}${B.wallDmg ? ` · <span style="color:#ff7a66">مكسور ${B.wallDmg} م</span>` : ''}</small><div class="bar"><i style="width:${S.wall / WALL_MAX * 100}%"></i></div></div>${max ? '<button class="buy max">كامل</button>' : btn('w', fmt(wc), 'تعلية', S.cash >= wc, 'hold')}</div>`;
  const nx = Object.entries(UNLOCK).filter(([, l]) => l > S.best).sort((a, b) => a[1] - b[1])[0];
  const NAMES = { skills: 'القابليات', chests: 'الصناديق', tasks: 'المهام اليومية', perks: 'مهارات الجنود', auto: 'القابليات التلقائية', prestige: 'النفير', commander: 'القائد', events: 'الأحداث', weapons: 'أسلحة السور', sk2: 'مكان قابلية ثاني', sk3: 'مكان قابلية ثالث' };
  if (nx) h += `<p class="hint">الجاي: <b>${NAMES[nx[0]]}</b> تنفتح بالمرحلة ${nx[1]}</p>`;
  h += `<p class="hint">اضغط مطوّل على الترقية حتى تكرر · اضغط واسحب على الساحة: رشاش السور يرمي وين إصبعك والجيش يساعده · كل 25 مستوى نجمة تضاعف الضرر</p>`;
  h += `<div class="row">${ic(icon('save', '▣'), '#3a6a8a')}<div class="mid"><b>حفظ التقدم</b><small>نسخة ترجّعها إذا مسحت اللعبة</small></div>${btn('backup', 'افتح', '', true, 'alt')}</div>`;
  return h;
}
function skillsTab() {
  let h = `<div class="sec">الأماكن المجهّزة (${skSlots(S)} من 3)</div><div class="eq">`;
  for (let i = 0; i < 3; i++) {
    const id = S.skEq[i], open = i < skSlots(S);
    h += `<div class="eqs">${open ? (id ? ic(icon(id, SK[id].n[0]), SK[id].c) + `<small>${SK[id].n}</small>` : ic(icon('plus', '+'), '#3a332b') + '<small>فارغ</small>') : ic(icon('lock', '🔒'), '#2a241e') + `<small>المرحلة ${i === 1 ? UNLOCK.sk2 : UNLOCK.sk3}</small>`}</div>`;
  }
  h += `</div>`;
  if (unlocked(S, 'auto')) h += `<div class="row">${ic(icon('auto', 'A'), S.auto ? '#5fbf5a' : '#3a332b')}<div class="mid"><b>القابليات التلقائية</b><small>ترمي القابليات وحدها بالوقت المناسب</small></div>${btn('auto', S.auto ? 'شغّال' : 'طافي', '', true, S.auto ? '' : 'alt')}</div>`;
  h += `<div class="sec">قابلياتك</div>`;
  for (const id of SKIDS) {
    const k = S.sk[id], sk = SK[id];
    if (!k) { h += `<div class="row dim">${ic(icon('q', '?'), '#2a241e')}<div class="mid"><b>${sk.n}</b><small>${sk.d}</small><small>تطلع من صندوق القابليات</small></div></div>`; continue; }
    const need = skNeed(k.lv), eqd = S.skEq.indexOf(id);
    let bs = '';
    for (let i = 0; i < skSlots(S); i++) bs += `<button class="mini${eqd === i ? ' on' : ''}" data-act="eq:${i}:${id}">${i + 1}</button>`;
    h += `<div class="row">${ic(icon(id, sk.n[0]), sk.c)}<div class="mid"><b>${sk.n}</b> <span class="lv">مستوى ${k.lv}</span><small>${sk.d} · كل ${Math.round(skCd(S, null, id))} ثانية · قوة ×${skLvM(k.lv).toFixed(2)}</small>${k.lv < SK_MAX ? `<div class="bar"><i style="width:${k.n / need * 100}%"></i></div><small>${k.n}/${need} بطاقة للمستوى الجاي</small>` : '<small>أعلى مستوى</small>'}</div><div class="minis">${bs}</div></div>`;
  }
  return h;
}
function chestsTab() {
  let h = `<p class="hint">الجواهر ◆ تجيك من الفوز والزعماء والمدن والمهام والأحداث. ماكو شي بفلوس حقيقية.</p>`;
  const fr = Math.max(0, S.freeT - Date.now());
  h += `<div class="row">${ic(icon('gift', '🎁'), '#5fbf5a')}<div class="mid"><b>صندوق مجاني</b><small>صندوق جنود كل 4 ساعات</small></div>${fr ? `<button class="buy off"><small>بعد</small>${hms(fr / 1000)}</button>` : btn('chest:unit:free', 'افتح', '', true)}</div>`;
  for (const t of ['unit', 'skill', 'wall']) {
    const ch = CHEST[t], open = unlocked(S, ch.need);
    if (!open) { h += `<div class="row dim">${ic(icon('lock', '🔒'), '#2a241e')}<div class="mid"><b>${ch.n}</b><small>ينفتح بالمرحلة ${UNLOCK[ch.need]}</small></div></div>`; continue; }
    h += `<div class="row">${ic(icon('chest', '▣'), ch.c)}<div class="mid"><b>${ch.n}</b> ${S.chests[t] ? `<span class="lv">عندك ${S.chests[t]}</span>` : ''}<small>${ch.d}</small></div>${S.chests[t] ? btn(`chest:${t}:stock`, 'افتح', 'مجاني', true) : btn(`chest:${t}:gems`, ch.cost + ' ◆', 'شراء', S.gems >= ch.cost)}</div>`;
  }
  h += `<div class="sec">بطاقات الجنود</div><div class="grid">`;
  for (const t of TYPES) {
    const c = S.cards[t] || { lv: 0, n: 0 };
    h += `<div class="card">${ic(icon(t, UT[t].n[0]), UT[t].c)}<b>${UT[t].n}</b><small>مستوى ${c.lv} · +${c.lv * 10}%</small><div class="bar"><i style="width:${c.n / cardNeed(c.lv) * 100}%"></i></div><small>${c.n}/${cardNeed(c.lv)}</small></div>`;
  }
  return h + '</div>';
}
function fortTab() {
  let h = `<div class="sec">القائد</div>`;
  const cc = cmdCost(S);
  h += `<div class="row">${ic(icon('cmd', 'ق'), '#b02020')}<div class="mid"><b>القائد</b> <span class="lv">مستوى ${S.cmd}</span><small>يرمي بـ ${Math.round(cmdShare(S) * 100)}% من قوة الجيش (${fmt(armyDps(S) * cmdShare(S))} ضرر/ث). اضغط على الساحة حتى يرمي هناك.</small></div>${S.cmd >= CMD_MAX ? '<button class="buy max">كامل</button>' : btn('cmd', cc + ' ◆', 'ترقية', S.gems >= cc)}</div>`;
  h += `<div class="sec">أسلحة السور</div>`;
  if (!unlocked(S, 'weapons')) return h + `<p class="hint">تنفتح بالمرحلة ${UNLOCK.weapons}</p>`;
  for (const id of WWIDS) {
    const w = S.ww[id] || { lv: 0, n: 0 }, d = WW[id];
    h += `<div class="row${w.lv ? '' : ' dim'}">${ic(icon(id, d.n[0]), d.c)}<div class="mid"><b>${d.n}</b> <span class="lv">مستوى ${w.lv}</span><small>${d.d}</small>${w.lv < WW_MAX ? `<div class="bar"><i style="width:${w.n / wwNeed(w.lv) * 100}%"></i></div><small>${w.n}/${wwNeed(w.lv)} قطعة</small>` : '<small>أعلى مستوى</small>'}</div></div>`;
  }
  return h + `<p class="hint">القطع تطلع من صندوق التحصين</p>`;
}
function prTab() {
  const g = prestigeGain(S), { c, start } = locate(S.level);
  let h = `<div class="prbox"><div class="big">✪ ${fmt(S.medals)}</div><p>النفير يرجّعك لأول ${cityInfo(c).name} وجيشك من الصفر، وتاخذ أوسمة تصرفها على قوة دائمية.</p>`;
  h += g ? `<button class="go" data-act="prestige">نفير الآن: +${g} ✪</button>` : `<p style="color:var(--gold)">لازم تتقدم 10 مراحل بالمدينة أول (هسه ${S.level - start})</p>`;
  h += `</div>`;
  for (const k of PRIDS) {
    const p = PR[k], lv = prM(S, k), cost = prCost(S, k), max = lv >= p.max;
    h += `<div class="row">${ic(icon('pr_' + k, '✪'), '#c09030')}<div class="mid"><b>${p.n}</b> <span class="lv">${lv}/${p.max}</span><small>${p.d}</small></div>${max ? '<button class="buy max">كامل</button>' : btn('pr:' + k, cost + ' ✪', 'شراء', S.medals >= cost)}</div>`;
  }
  return h;
}
function tierRow(ev) {
  const E = S.ev[ev], i = E.claimed, next = TIERS[i];
  if (i >= TIERS.length) return `<small>خلصت كل الجوائز هذا الأسبوع</small>`;
  const r = TIER_REW[i], rew = r.gems ? r.gems + ' ◆' : (r.n || 1) + '× ' + CHEST[r.chest].n;
  return `<div class="bar"><i style="width:${Math.min(1, E.pts / next) * 100}%"></i></div><small>المستوى ${i + 1}/10: ${Math.min(E.pts, next)}/${next} ← ${rew}</small>` + (E.pts >= next ? btn('claim:' + ev, 'استلم', '', true) : '');
}
function evTab() {
  const left = (S.ev.week + 1) * 7 * 864e5 - 3 * 864e5 - Date.now();
  if (evView === 'fac') return facView();
  let h = `<p class="hint">الأحداث تتجدد كل أسبوع · باقي ${hms(Math.max(0, left / 1000))}</p>`;
  for (const ev of ['endless', 'mega', 'fac']) {
    const E = EVENTS[ev], st = S.ev[ev];
    const extra = ev === 'endless' ? `أحسن موجة: ${st.best}` : ev === 'mega' ? `العملاق ${st.n + 1} · صحته ${st.max ? (st.hp / st.max * 100).toFixed(1) + '%' : '100%'}` : `الإنتاج: ${fmt(st.prod)} · ${fmt(facRate(st))}/ث`;
    h += `<div class="evc" style="--c:${E.c}">${ic(icon('ev_' + ev, ''), E.c)}<b>${E.n}</b> <span class="lv">النقاط ${st.pts}</span><small>${E.d}</small><small>${extra}</small>${tierRow(ev)}<button class="go" data-act="${ev === 'fac' ? 'facview' : 'play:' + ev}">${ev === 'fac' ? 'افتح الورشة' : 'العب'}</button></div>`;
  }
  return h;
}
function facView() {
  const F = S.ev.fac;
  let h = `<button class="buy alt back" data-act="evback">رجوع</button><div class="prbox"><div class="big">⚙ ${fmt(F.prod)}</div><p>${fmt(facRate(F))} بالثانية · مضاعف ×${F.mult.toFixed(2)} · النقاط ${F.pts}</p></div>`;
  LINES.forEach((L, i) => {
    const lv = F.lines[i], c = lineCost(i, lv), ok = i === 0 || F.lines[i - 1] > 0;
    h += `<div class="row${ok ? '' : ' dim'}">${ic(icon('gear', '⚙'), '#3a8a6a')}<div class="mid"><b>${L.n}</b> <span class="lv">مستوى ${lv}</span><small>${fmt(lineOut(F, i))}/ث · المضاعفة الجاية بالمستوى ${(Math.floor(lv / 25) + 1) * 25}</small><div class="bar"><i style="width:${lv % 25 / 25 * 100}%"></i></div></div>${ok ? btn('fac:' + i, fmt(c), 'ترقية', F.prod >= c, 'hold') : ''}</div>`;
  });
  const rm = retoolMult(F);
  h += `<div class="row">${ic(icon('refresh', '↻'), '#c09030')}<div class="mid"><b>تطوير الورشة</b><small>يرجّع الخطوط للصفر ويخلي المضاعف ×${rm.toFixed(2)} (يحتاج 100K إنتاج كلي وزيادة 20%)</small></div>${btn('retool', 'طوّر', '', F.total >= 1e5 && rm >= F.mult * 1.2)}</div>`;
  return h;
}
function tasksTab() {
  let h = `<div class="sec">مهام اليوم (${TASK_GEMS} ◆ لكل وحدة)</div>`;
  for (const t of TASKS) {
    const p = Math.min(t.goal, S.daily.prog[t.id] || 0), done = S.daily.claimed[t.id];
    h += `<div class="row${done ? ' dim' : ''}">${ic(icon(done ? 'check' : 'dot', '•'), done ? '#5fbf5a' : '#3a332b')}<div class="mid"><b>${t.n}</b><div class="bar"><i style="width:${p / t.goal * 100}%"></i></div><small>${p}/${t.goal}</small></div>${done ? '' : btn('task:' + t.id, 'استلم', '', p >= t.goal)}</div>`;
  }
  const all = TASKS.every(t => S.daily.claimed[t.id]);
  h += `<div class="row">${ic(icon('gift', '🎁'), '#c8902a')}<div class="mid"><b>خلّص كل المهام</b><small>صندوق جنود + 20 ◆</small></div>${S.daily.bonus ? '<button class="buy max">✓</button>' : btn('taskbonus', 'استلم', '', all)}</div>`;
  h += `<div class="sec">الإنجازات</div>`;
  for (const a of ACH) {
    const got = S.ach[a.id] || 0, v = achVal(S, a);
    if (got >= 5) { h += `<div class="row dim">${ic(icon('gem', '◆'), '#6ad0ff')}<div class="mid"><b>${a.n} · ${ACH_RANK[4]}</b><small>مكتمل</small></div></div>`; continue; }
    const goal = a.t[got];
    h += `<div class="row">${ic(icon('trophy', '★'), ['#b07040', '#c0c0c8', '#e0b040', '#a0e0e0', '#6ad0ff'][got])}<div class="mid"><b>${a.n}</b> <span class="lv">${got ? ACH_RANK[got - 1] : ''}</span><small>${a.d}: ${fmt(Math.min(v, goal))}/${fmt(goal)}</small><div class="bar"><i style="width:${Math.min(1, v / goal) * 100}%"></i></div></div>${btn('ach:' + a.id, ACH_REW[got] + ' ◆', 'استلم', v >= goal)}</div>`;
  }
  return h;
}
const panel = $('#panel');
let panelHTML = '', press = null; // press: the panel button under the finger
function drawPanel() {
  if (press && !press.held) return; // keep the touched button in the page until the finger lifts
  const h = { army: armyTab, skills: skillsTab, chests: chestsTab, fort: fortTab, pr: prTab, ev: evTab, tasks: tasksTab }[tab]();
  if (h !== panelHTML) { panelHTML = h; panel.innerHTML = h; }
  drawTabs();
}

// ---------------- actions ----------------
function act(a) {
  const [k, x, y] = a.split(':');
  let ok = false;
  if (k === 'u') { ok = buyUnit(S, +x); if (ok) { sfx('buy'); if (nextPerkOffer(S)) setTimeout(showPerk, 50); } }
  else if (k === 'w') { ok = buyWall(S); if (ok) { B.baseH = wallH(S.wall) + B.buffs.wall; B.H = B.baseH - B.wallDmg; shake = 4; sfx('wall'); } }
  else if (k === 'slot') { if (openSlot(S, +x)) { save(); showOffer(); } }
  else if (k === 'offer') showOffer();
  else if (k === 'backup') showBackup();
  else if (k === 'auto') { S.auto = !S.auto; ok = true; }
  else if (k === 'eq') ok = equipSkill(S, +x, y);
  else if (k === 'chest') { const r = openChest(S, x, y); if (r) { sfx('chest'); showChest(x, r); ok = true; } }
  else if (k === 'cmd') { ok = buyCmd(S); if (ok) sfx('buy'); }
  else if (k === 'pr') { ok = buyPrestige(S, x); if (ok) sfx('buy'); }
  else if (k === 'prestige') confirmPrestige();
  else if (k === 'play') startEvent(x);
  else if (k === 'facview') { evView = 'fac'; ok = true; }
  else if (k === 'evback') { evView = ''; ok = true; }
  else if (k === 'fac') { ok = facBuy(S, +x); if (ok) sfx('buy'); }
  else if (k === 'retool') { ok = facRetool(S); if (ok) sfx('chest'); }
  else if (k === 'claim') { const r = claimTier(S, x); if (r) { sfx('coin'); banner(r.gems ? `+${r.gems} ◆` : `+${r.n || 1} ${CHEST[r.chest].n}`); ok = true; } }
  else if (k === 'task') { ok = claimTask(S, x); if (ok) { sfx('coin'); banner(`+${TASK_GEMS} ◆`); } }
  else if (k === 'taskbonus') { ok = claimTaskBonus(S); if (ok) { sfx('chest'); banner('+صندوق جنود +20 ◆'); } }
  else if (k === 'ach') { const g = claimAch(S, x); if (g) { sfx('coin'); banner(`+${g} ◆`); ok = true; } }
  if (ok) { save(); drawPanel(); hud(); }
  return ok;
}
// A button acts when the finger lifts without moving, so scrolling that starts on a button buys nothing.
const stopPress = () => { if (press) clearTimeout(press.t); press = null; };
const moved = e => Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10;
panel.addEventListener('pointerdown', e => {
  stopPress();
  const b = e.target.closest('[data-act]'); if (!b) return;
  const p = press = { a: b.dataset.act, x: e.clientX, y: e.clientY, held: false, t: 0 };
  if (b.classList.contains('off') || !b.classList.contains('hold')) return;
  const again = d => { p.t = setTimeout(() => { p.held = true; if (press === p && act(p.a)) again(Math.max(45, d * .82)); }, d); };
  again(380);
});
addEventListener('pointermove', e => { if (press && moved(e)) stopPress(); });
addEventListener('pointerup', e => { const p = press, tap = p && !p.held && !moved(e); stopPress(); if (tap) act(p.a); });
addEventListener('pointercancel', stopPress);
panel.addEventListener('scroll', stopPress);
// no click after the tap: it could land on a popup the tap has just opened
panel.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); });

// battlefield taps: catch the supply crate, otherwise aim
cv.addEventListener('pointerdown', e => {
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (B.drop && Math.hypot(x - dropAt()[0], y - dropAt()[1]) < 38) { const c = claimDrop(S, B); sfx('coin'); banner(`إمدادات +${fmt(c)} ●`); return; }
  if (!finger) finger = { id: e.pointerId, x, y };
  if (B.phase === 'play') aimGun(); // now: a quick tap can end before the next frame
});
// Holding a finger on the field fires the wall gun at what is under it, and the army helps there.
let finger = null;
addEventListener('pointermove', e => { if (finger && e.pointerId === finger.id) { const r = cv.getBoundingClientRect(); finger.x = e.clientX - r.left; finger.y = e.clientY - r.top; } });
const lift = e => { if (finger && e.pointerId === finger.id) finger = B.aim = null; }; // aim too: no frame clears it while paused
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
function aimGun() { // every frame, because the zombies walk under a finger that stays still
  B.sight = sight(); B.speed = speed; B.aim = finger && pickAt(finger.x, finger.y);
  if (B.aim) setFocus(B, B.aim.x);
  if (B.gunHeat > .4) S.tut.gun = 1; // knows how to shoot: hide the hint
}

// ---------------- popups ----------------
const ov = $('#ov'), queue = [];
function overlay(html, cls = '') {
  if (ov.classList.contains('on')) { queue.push([html, cls]); return; }
  ov.innerHTML = `<div class="pop ${cls}">${html}</div>`; ov.classList.add('on'); paused = true;
}
function closeOv() {
  ov.classList.remove('on'); ov.innerHTML = ''; paused = false;
  if (queue.length) overlay(...queue.shift()); else setTimeout(showPerk, 60);
}
// What a unit is like, from its real numbers: power, reach, how many it hits, birds, what it is good and bad at.
function unitFacts(t) {
  const u = UT[t], bar = (n, v, max) => `<span>${n}<i class="meter"><i style="width:${Math.min(1, v / max) * 100}%"></i></i></span>`;
  const many = u.r ? 'مجموعة' : u.pierce || u.targets || u.jumps || 1;
  return `${u.d}<span class="facts">${bar('الضرر', u.dps, 12)}${bar('المدى', u.range, 26)}${bar('سرعة الرمي', Math.sqrt(u.rate), Math.sqrt(7))}<span>يصيب مرة وحدة<b>${many}</b></span><span>يصيد الطيور<b>${u.air ? 'نعم' : 'لا'}</b></span></span><span class="good">قوي: ${u.good}</span><span class="weak">ضعيف: ${u.weak}</span>`;
}
const pickCard = (icon, bg, name, desc, data) => `<div class="pick">${ic(icon, bg)}<b>${name}</b><small>${desc}</small><button ${data}>اختار</button></div>`;
function showOffer() {
  const o = S.offer; if (!o) return;
  const c = t => pickCard(icon(t, UT[t].n[0]), UT[t].c, UT[t].n, unitFacts(t), `data-pick="${t}"`);
  overlay(`<h2>وحدة جديدة</h2><p>اختار وحدة للمكان ${o.k + 1}</p><div class="picks">${c(o.a)}${o.b ? c(o.b) : ''}</div>`);
}
function showPerk() {
  const o = nextPerkOffer(S); if (!o || ov.classList.contains('on')) return;
  const s = S.slots[o.k], c = p => pickCard(icon('perk', '✧'), UT[s.t].c, PERKS[p].n, PERKS[p].d, `data-perk="${p}"`);
  overlay(`<h2>مهارة جديدة</h2><p>${UT[s.t].n} وصل ${stars(s.l)} نجمة. اختار مهارة لآخر هالمدينة:</p><div class="picks">${c(o.a)}${o.b ? c(o.b) : ''}</div>`);
}
function showChest(type, r) {
  const items = r.map(x => {
    if (x.kind === 'unit') return `<div class="got">${ic(icon(x.id, UT[x.id].n[0]), UT[x.id].c)}<small>${UT[x.id].n}${x.up ? '<br><b>مستوى!</b>' : ''}</small></div>`;
    if (x.kind === 'skill') return `<div class="got">${ic(icon(x.id, SK[x.id].n[0]), SK[x.id].c)}<small>${SK[x.id].n}${x.isNew ? '<br><b>جديدة!</b>' : x.up ? '<br><b>مستوى!</b>' : ''}</small></div>`;
    return `<div class="got">${ic(icon(x.id, WW[x.id].n[0]), WW[x.id].c)}<small>${WW[x.id].n}${x.up ? '<br><b>مستوى!</b>' : ''}</small></div>`;
  }).join('');
  overlay(`<h2 class="win">${CHEST[type].n}</h2><div class="gots">${items}</div><button data-close="1">تمام</button>`);
}
function confirmPrestige() {
  const g = prestigeGain(S), { c } = locate(S.level);
  overlay(`<h2>نفير عام؟</h2><p>ترجع لأول ${cityInfo(c).name}، وجيشك وسورك يرجعون من الصفر.</p><p>تبقى: المحاربين القدامى، البطاقات، القابليات، الجواهر، وكل ترقيات النفير.</p><div class="big">+${g} ✪</div><button data-do="prestige">نفير</button><button class="alt" data-close="1">لا</button>`);
}
const UNLOCK_TXT = {
  skills: ['القابليات!', 'عندك هسه «زيت مغلي». اضغطه من الزر اللي بالساحة من تتكدس الكومة.'],
  chests: ['الصناديق!', 'افتح صندوق الجنود ببلاش من تبويب الصناديق. البطاقات تزيد ضرر الجنود للأبد.'],
  tasks: ['المهام اليومية!', 'كل يوم 6 مهام، كل وحدة تنطي جواهر.'],
  perks: ['مهارات الجنود!', 'كل ما يوصل جندي نجمة (25، 50، 75) تختارله مهارة.'],
  auto: ['القابليات التلقائية!', 'شغّل «أوتو» جنب القابليات حتى ترمى وحدها.'],
  prestige: ['النفير!', 'ارجع لأول المدينة واجمع أوسمة تشتري بيها قوة دائمية. مفيد من تعلك بمرحلة صعبة.'],
  commander: ['القائد!', 'القائد واقف على السور ويرمي وين ما تضغط على الساحة.'],
  events: ['الأحداث الأسبوعية!', 'حصار بلا نهاية، العملاق الأكبر، والورشة. كل وحدة إلها 10 جوائز بالأسبوع.'],
  weapons: ['أسلحة السور!', 'ركّبت أوتاد على السور. باقي الأسلحة تطلع من صندوق التحصين.'],
  sk2: ['مكان قابلية ثاني!', 'جهّز قابلية ثانية من تبويب القابليات.'],
  sk3: ['مكان قابلية ثالث!', 'جهّز قابلية ثالثة من تبويب القابليات.'],
};
function showUnlocks(list) { for (const k of list) if (UNLOCK_TXT[k]) overlay(`<h2 class="win">${UNLOCK_TXT[k][0]}</h2><p>${UNLOCK_TXT[k][1]}</p><button data-close="1">يلا</button>`); }
ov.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.pick) { pickOffer(S, t.dataset.pick); sfx('pick'); save(); closeOv(); banner(UT[t.dataset.pick].n + ' انضم للسور'); }
  else if (t.dataset.perk) { pickPerk(S, t.dataset.perk); sfx('pick'); save(); closeOv(); setTimeout(showPerk, 50); }
  else if (t.dataset.go) { closeOv(); startLevel(); }
  else if (t.dataset.ep) { pickEndless(S, B, t.dataset.ep); sfx('pick'); closeOv(); banner('الموجة ' + B.wave); }
  else if (t.dataset.do === 'reload') location.reload();
  else if (t.dataset.do === 'prestige') { if (ending()) return; bankEvent(); const g = doPrestige(S); save(); closeOv(); sfx('win', true); banner(`+${g} ✪`); startLevel(); }
  else if (t.dataset.do === 'export') exportSave();
  else if (t.dataset.do === 'import') $('#saveFile').click();
  else if (t.dataset.close) closeOv();
  panelHTML = ''; drawPanel();
});

// ---------------- backup file: survives deleting the app ----------------
// In a popup because iOS only opens the share sheet and file picker from a real click, not the panel's pointerdown.
function showBackup() {
  overlay(`<h2>حفظ التقدم</h2><p>خزّن ملف بيه كل تقدمك بتطبيق «الملفات» أو iCloud. من تمسح اللعبة وترجع تنزّلها، ارجع لهنا واختار الملف.</p>${navigator.standalone === false ? '<p style="color:var(--gold)">انت هسه بالمتصفح. اللعبة من أيقونة الشاشة الرئيسية إلها تقدم ثاني، فرجّع النسخة بالمكان اللي تلعب بيه.</p>' : ''}<button data-do="export">خزّن نسخة</button><button class="alt" data-do="import">رجّع من نسخة</button><button class="alt" data-close="1">إغلاق</button><input type="file" id="saveFile" hidden>`);
}
async function exportSave() {
  save();
  const l = locate(S.level), d = new Date(), p = n => String(n).padStart(2, '0');
  const when = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  const file = new File([JSON.stringify({ zombiewall: S })], `zombiewall-${when}-city${l.c}-level${l.i}.txt`, { type: 'text/plain' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') alert('ما كدرت أخزّن النسخة، جرّب مرة ثانية.'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}
ov.addEventListener('change', async e => {
  const file = e.target.files && e.target.files[0]; if (!file) return;
  let own = null; try { own = JSON.parse(await file.text()).zombiewall; } catch {} // only this game's files
  const N = own ? parseSave(JSON.stringify(own)) : null, at = s => { const l = locate(s.level); return `المدينة ${l.c} المرحلة ${l.i}`; };
  e.target.value = ''; // so the same file can be picked again
  if (!N) { alert('هذا مو ملف حفظ مال ZombieWall. تقدمك ما تغيّر.'); return; }
  if (!confirm(`النسخة: ${at(N)}${N.lastT ? ` (انحفظت ${new Date(N.lastT).toLocaleString('ar-IQ-u-nu-latn', { day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' })})` : ''}\nتقدمك الحالي: ${at(S)}\n${N.level < S.level ? 'انتبه: مرحلة النسخة أقل من مرحلتك الحالية!\n' : ''}تستبدل الحالي بالنسخة؟`)) return;
  S = N; S.lastT = 0; save(); location.reload(); // lastT 0: no pay for the time since the backup was made
});

// ---------------- battles ----------------
function startLevel() {
  B = newBattle(S); endPending = false; hud(); drawPanel();
  const i = B.info, ci = cityInfo(i.c);
  if (i.boss) sfx('boss');
  banner(i.cityBoss ? 'زعيم المدينة!' : i.boss ? 'موجة الزعيم' : i.i === 1 ? ci.name : `${i.c}-${i.i}`);
  save();
}
const ending = () => B.phase === 'won' || B.phase === 'lost'; // the half second before onEnd counts the result
function bankEvent() { if (B.mode !== 'camp' && B.phase !== 'done') { endEvent(S, B); B.phase = 'done'; save(); } } // leaving an event keeps its points
function startEvent(ev) {
  if (ending()) return;
  if (B.phase === 'play' && (B.mode !== 'camp' || B.killed > 0) && !confirm(B.mode === 'camp' ? 'تطلع من المرحلة الحالية؟ ترجعلها من البداية بعدين.' : 'تطلع من الحدث الحالي؟ تاخذ النقاط اللي جمعتها لحد هسه.')) return;
  bankEvent(); ensureWeek(S, Date.now());
  B = ev === 'endless' ? newEndless(S) : newMega(S); endPending = false;
  banner(ev === 'endless' ? 'الموجة 1' : 'العملاق قادم!'); sfx('boss');
  tab = 'army'; panelHTML = ''; drawPanel();
}
$('#quit').addEventListener('pointerdown', () => setTimeout(quitEvent)); // on touch: a click can be lost on iPhone
function quitEvent() { // leave an event battle early, keeping the points earned so far
  if (B.mode === 'camp' || B.phase === 'done' || ending()) return;
  if (!confirm('تنسحب؟ تاخذ النقاط اللي جمعتها لحد هسه.')) return;
  closeOv(); B.quit = 1; B.phase = 'lost'; onEnd();
};
let endPending = false;
function onEnd() {
  if (B.mode !== 'camp') {
    const r = endEvent(S, B); save();
    const title = B.quit ? `انسحبت` + (B.mode === 'endless' ? ` بعد ${r.wave} موجة` : '') : B.mode === 'endless' ? `صمدت ${r.wave} موجة` : r.felled ? 'سقط العملاق الأكبر!' : 'انتهى الوقت';
    if (r.felled || B.mode === 'endless') sfx('win', r.felled); else sfx('lose');
    overlay(`<h2 class="${r.felled ? 'win' : ''}">${title}</h2>${B.mode === 'mega' ? `<p>شلت ${r.pct.toFixed(1)}% من صحته</p>` : ''}<div class="big">+${r.pts} نقطة</div><p>استلم الجوائز من تبويب الأحداث</p><button data-go="1">رجوع للحملة</button>`);
    B.phase = 'done';
    return;
  }
  if (B.phase === 'won') {
    const r = winLevel(S, B); save();
    sfx('win', r.city);
    if (r.city) overlay(`<h2 class="win">صمدت ${cityInfo(r.from).name}!</h2><p>جيشك يرجع من الصفر بالمدينة الجاية، بس خبرته تبقى</p><div class="vet">+${r.gain} محارب قديم · كل واحد +2% ضرر للأبد<br>المجموع: ★${S.vets} = +${S.vets * 2}% ضرر</div><div class="big">+${fmt(r.bonus + r.supply)} ● +${r.gems} ◆</div><p>المدينة الجاية: ${cityInfo(r.to).name} (${cityLen(r.to)} مرحلة)</p><button data-go="1">على الطريق</button>`);
    else { banner(`${B.info.boss ? 'انهزم الزعيم!' : 'صمد السور'}  +${fmt(r.bonus)} ●  +${r.gems} ◆`, 1.6); setTimeout(() => B.phase === 'done' && B.mode === 'camp' && startLevel(), 1500); }
    showUnlocks(r.unlocks);
  } else {
    const pct = Math.floor(B.killed / B.info.N * 100), back = loseLevel(S, B); save();
    sfx('lose');
    const tip = S.slots.some((s, k) => s && S.cash >= unitCost(S, k)) ? 'عندك فلوس، رقّي جيشك قبل ما ترجع' : S.wall < WALL_MAX && S.cash >= wallCost(S) ? 'علّي السور' : unlocked(S, 'prestige') && prestigeGain(S) ? 'جرّب النفير: أوسمة تقوّي جيشك للأبد' : 'العب المراحل اللي قبله وجمّع فلوس';
    overlay(`<h2 class="lose">سقط السور</h2><p>قتلت ${pct}% من الموجة</p><p>ترجع للمرحلة ${locate(back).i}</p><p style="color:var(--gold)">${tip}</p><button data-go="1">حاول مرة ثانية</button>`);
  }
  B.phase = 'done';
}

function setSpeed(n) {
  speed = [1, 2, 4].includes(n) ? n : 1;
  try { localStorage.setItem('zombiewall.spd', speed); } catch {}
  $('#spd').textContent = 'x' + speed; $('#spd').classList.toggle('on', speed > 1);
}
$('#spd').onclick = () => setSpeed(speed * 2);
try { setSpeed(+localStorage.getItem('zombiewall.spd')); } catch {}
$('#pause').innerHTML = icon('pause', 'II');
$('#pause').onclick = () => overlay('<h2>إيقاف مؤقت</h2><button data-close="1">كمّل</button>');
document.addEventListener('visibilitychange', () => { if (document.hidden) { finger = null; save(); } });

// ---------------- loop ----------------
let splash = $('#splash'), last = performance.now(), hudT = 0, slowT = 0;
function loop(now) {
  requestAnimationFrame(loop); // first, so one bad frame can never stop the game for good
  const real = Math.min(.05, (now - last) / 1000); last = now;
  if (!paused && !splash && B.phase === 'play') {
    const n = speed * 2, dt = real * speed / n; aimGun();
    for (let i = 0; i < n; i++) step(S, B, dt);
    while (B.ev.length) {
      const e = B.ev.shift();
      if (e === 'giant') { banner('العملاق قادم!'); shake = 8; sfx('giant'); }
      else if (e === 'rush') { banner('الهجمة الأخيرة!'); shake = 8; sfx('boss'); }
      else if (e === 'gunhot') { sfx('gunhot'); if (!S.tut.gunhot) { S.tut.gunhot = 1; banner('الرشاش حمى! خليه يبرد ثانيتين', 2); } }
      else if (e === 'over') { shake = Math.max(shake, 3); sfx('over'); }
      else if (e === 'rock') { shake = 5; sfx('rock'); }
      else if (e === 'smash1') banner('العملاق وصل! راح يكسر السور');
      else if (e === 'smash') { shake = 9; sfx('kami'); }
      else if (e === 'roar') { banner('العملاق يصرخ! الزومبي أسرع', 1.5); sfx('roar'); }
      else if (e === 'kami') { banner('انتحاري كسر السور!', 1.5); shake = 9; sfx('kami'); }
      else if (e === 'gdown') { banner('سقط العملاق!'); shake = 10; sfx('gdown'); }
      else if (e === 'wave') { banner('الموجة ' + B.wave, 1.4); sfx('wave'); }
      else if (e === 'pick') overlay(`<h2>الموجة ${B.wave} خلصت</h2><p>اختار دعم:</p><div class="picks three">${B.picks.map(p => pickCard(icon('ep_' + p.id, '✚'), '#c04a3a', p.n, p.d, `data-ep="${p.id}"`)).join('')}</div>`);
    }
    if ((B.phase === 'won' || B.phase === 'lost') && !endPending) { endPending = true; B.aim = null; setTimeout(onEnd, 500); }
  }
  render(paused || splash ? 0 : real * speed);
  if (splash && now > 1200) { const el = splash; splash = null; el.classList.add('off'); setTimeout(() => el.remove(), 500); } // the first picture is ready; stay a moment so the logo does not just flash
  if ((hudT += real) > .15) { hudT = 0; hud(); drawPanel(); }
  if ((slowT += real) > 1) {
    slowT = 0;
    const t = Date.now();
    ensureDay(S, t); dailyReward();
    if (B.mode === 'camp' && ensureWeek(S, t)) save(); // not under a running event: its points belong to the old week
    if (unlocked(S, 'events')) facTick(S, t);
  }
  if (bannerT > 0 && (bannerT -= real) <= 0) $('#banner').classList.remove('on');
  if (now - lastSave > 5000) { lastSave = now; save(); }
}

// ---------------- start ----------------
// iOS home-screen apps report a viewport one status bar shorter than the screen they draw on; fill the whole screen.
function fitScreen() {
  const h = navigator.standalone && innerWidth < innerHeight ? Math.max(innerHeight, screen.height) : innerHeight;
  document.documentElement.style.setProperty("--appH", h + "px");
  resize();
}
addEventListener("resize", fitScreen);
addEventListener("scroll", () => scrollY && scrollTo(0, 0)); // the full-height page is taller than iOS's viewport: keep it pinned
fitScreen();
const t0 = Date.now();
ensureDay(S, t0); ensureWeek(S, t0);
if (unlocked(S, 'events')) facTick(S, t0);
startLevel();
resize(); // again: the text above the wall has its full height only now
dailyReward();
showUnlocks(grantUnlocks(S));
if (S.offer) showOffer(); else showPerk();
save();
requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(loop))); // the first 3D frame is slow: let the logo reach the screen before it
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');

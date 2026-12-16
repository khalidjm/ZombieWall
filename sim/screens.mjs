// Screen check: battlefield scale, cut or overlapping text, skill icon contrast, page errors; then saving, time away, events and the offline copy. Usage: node sim/screens.mjs
// Uses the Playwright that ships with the teardown skill; set PLAYWRIGHT_FROM to another package.json to use a different copy.
import { createRequire } from 'module';
import vm from 'vm'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || os.homedir() + '/.claude/skills/teardown/package.json')('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const check = (ok, name) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name); };
const b = await chromium.launch({ args: ['--use-angle=metal'] });

async function open(width, height, init) {
  const cx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const p = await cx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.route('**/*', r => {
    const u = new URL(r.request().url()), f = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname);
    return u.host === 'game.test' && fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort();
  });
  if (init) await p.addInitScript(init);
  await p.goto('http://game.test/'); await p.waitForTimeout(500);
  return { cx, p, errors };
}

for (const [w, h] of [[440, 956], [390, 844], [375, 667], [844, 390], [667, 375]]) {
  const { cx, p, errors } = await open(w, h), at = `${w}x${h}`;
  const fresh = await p.evaluate(() => TOP);
  await p.evaluate(() => dispatchEvent(new Event('resize')));
  check(fresh === await p.evaluate(() => TOP), `${at} layout is right from the first frame`);
  for (const mode of ['camp', 'city boss', 'endless', 'mega']) {
    const r = await p.evaluate(mode => {
      closeOv(); S.wall = 3; S.slots[0].l = 26; S.vets = 2; S.heat = 3; S.gems = 430; S.cash = 84e6;
      S.level = S.best = mode === 'city boss' ? 60 : 58;
      startLevel();
      if (mode === 'endless' || mode === 'mega') { B.killed = 0; startEvent(mode); if (mode === 'mega') B.megaDmg = S.ev.mega.max * .123; }
      hud(); camera();
      const box = sel => { const g = document.createRange(); g.selectNodeContents(document.querySelector(sel)); return g.getBoundingClientRect(); };
      const hit = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
      const lv = document.querySelector('#lvN'), over = [];
      for (const t of ['#cityN', '#lvN', '#dps']) for (const c of ['#pills', '#ctl']) if (hit(box(t), document.querySelector(c).getBoundingClientRect())) over.push(t + ' on ' + c);
      return { Z, H: B.H, cut: lv.scrollWidth > lv.clientWidth, text: lv.textContent, over };
    }, mode);
    check(r.Z > 4, `${at} ${mode}: battlefield scale ${r.Z.toFixed(1)}`);
    check(!r.cut, `${at} ${mode}: whole line shown "${r.text}"`);
    check(!r.over.length, `${at} ${mode}: text clear of the buttons ${r.over.join(', ')}`);
  }
  check(!errors.length, `${at} no errors ${errors[0] || ''}`);
  await cx.close();
}

{ // white skill icon against its own button, measured on the pixels behind the icon
  const { cx, p } = await open(390, 844);
  const low = await p.evaluate(() => {
    const el = document.createElement('div'); el.className = 'sk'; document.body.append(el);
    const bg = getComputedStyle(el).backgroundImage.match(/rgba\([^)]*\)/g).map(c => +c.match(/([\d.]+)\)/)[1]); // the two shade strengths
    const lin = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    return SKIDS.map(id => {
      const c = SK[id].c.match(/\w\w/g).map(x => parseInt(x, 16) * (1 - bg[0] - (bg[1] - bg[0]) * .24)); // top edge of the icon, its lightest spot
      return [id, 1.05 / (.2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]) + .05)];
    }).filter(([, k]) => k < 3).map(([id, k]) => id + ' ' + k.toFixed(1));
  });
  check(!low.length, 'skill icons have contrast 3 or more ' + low.join(', '));
  await cx.close();
}

{ // iOS 15 has no roundRect
  const { cx, p, errors } = await open(390, 844, () => { delete CanvasRenderingContext2D.prototype.roundRect; });
  check(!errors.length, 'draws without roundRect ' + (errors[0] || ''));
  await cx.close();
}
{ // saving, time away and leaving events
  const { cx, p, errors } = await open(390, 844);
  p.on('dialog', d => d.accept());
  const reset = () => p.evaluate(() => { ov.className = ''; queue.length = 0; paused = false; S.level = S.best = 70; S.login.pending = 0; S.ev.endless.pts = 0; startLevel(); });
  const endless = over => p.evaluate(over => { B = newEndless(S); B.pts = 60; endPending = false; if (over) B.lives = 0; }, over);
  const pts = () => p.evaluate(() => S.ev.endless.pts);

  await reset();
  const away = await p.evaluate(async () => {
    S.cps = 100; S.cash = 0; save(); paused = true;
    const real = Date.now, gems = S.gems; Date.now = () => real() + 30 * 3600e3;
    await new Promise(r => setTimeout(r, 6500));
    const r = { cash: S.cash, gems: S.gems - gems, popups: ov.classList.contains('on') + queue.length };
    Date.now = real; S.lastT = real(); ensureDay(S, real()); return r; // the clock went back a day: settle its daily reward now, not in the middle of a later check
  });
  check(away.cash === 108000 && away.gems >= 10 && away.popups === 2, 'back from the background: pay once and daily reward ' + JSON.stringify(away));

  await reset(); await endless(); await p.evaluate(() => startEvent('mega'));
  check(await pts() === 60, 'starting another event keeps the points');
  await reset(); await endless(); await p.evaluate(() => { confirmPrestige(); document.querySelector('[data-do=prestige]').click(); });
  check(await pts() === 60 && await p.evaluate(() => B.mode === 'camp'), 'prestige during an event keeps the points');
  await reset(); await endless(true); await p.waitForTimeout(150); await p.evaluate(() => { if (B.phase !== 'lost') throw Error('not in the gap'); quitEvent(); }); await p.waitForTimeout(800);
  check(await pts() === 60, 'leaving right after the end counts once');
  await reset(); await p.evaluate(() => { B.lives = 0; }); await p.waitForTimeout(150); await p.evaluate(() => startEvent('endless')); await p.waitForTimeout(800);
  check(await p.evaluate(() => B.mode === 'camp' && S.level < 70), 'a finished level is counted before an event can start');

  await reset();
  const week = await p.evaluate(async () => {
    startEvent('mega'); B.megaDmg = S.ev.mega.max * .1; const old = S.ev.week, real = Date.now; Date.now = () => real() + 8 * 864e5; S.lastT = Date.now();
    await new Promise(r => setTimeout(r, 1500));
    const got = endEvent(S, B).pts, kept = S.ev.week === old; startLevel(); await new Promise(r => setTimeout(r, 1500)); Date.now = real;
    return { got, kept, moved: S.ev.week > old };
  });
  check(week.got >= 10 && week.kept && week.moved, 'a new week waits for the running event ' + JSON.stringify(week));

  const rules = await p.evaluate(() => {
    const bad = f => { const o = JSON.parse(JSON.stringify(newState())); f(o); return parseSave(JSON.stringify(o).replace(/</g, '\\u003c')) === null; };
    const T = newState(); ensureWeek(T, Date.now() - 3 * 864e5); T.ev.week = weekId(Date.now()); T.best = 70; grantUnlocks(T); facTick(T, Date.now());
    const X = newEndless(T); X.buffs.cool = 1; let coffee = false;
    const seen = []; for (const id of SKIDS) { T.sk[id] = { lv: 1, n: 0 }; equipSkill(T, 0, id); if (castSkill(T, X, id)) seen.push(id); }
    for (let i = 0; i < 200; i++) coffee ||= endlessPicks(X).some(q => q.id === 'cool');
    return { good: !bad(() => {}), html: bad(o => { o.chests.unit = '<img src=x>'; }), perk: bad(o => { o.slots[0].perks = ['zzz']; }), skill: bad(o => { o.skEq[0] = 'zzz'; }), offer: bad(o => { o.offer = { k: 1, a: 'zzz' }; }), shop: T.ev.fac.pts < 5, coffee: !coffee, swap: !seen.length };
  });
  for (const k in rules) check(rules[k], 'rule: ' + k);

  // the older game on the same site (المتراس): its saves and backup files are not ours
  const keys = await p.evaluate(() => { save(); $('#snd').click(); setSpeed(2); return Object.keys(localStorage); });
  check(keys.length >= 3 && keys.every(k => k.startsWith('zombiewall.')), 'all stored keys are this game\'s own ' + keys);
  const load = async wrap => {
    await reset();
    const text = await p.evaluate(w => { S.level = 9; save(); const o = { ...S, level: 33 }; return JSON.stringify(w ? { zombiewall: o } : o); }, wrap);
    await p.evaluate(() => { closeOv(); queue.length = 0; showBackup(); paused = true; }); await p.setInputFiles('#saveFile', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from(text) }); await p.waitForTimeout(1500);
    return p.evaluate(() => S.level);
  };
  check(await load(false) === 9, 'a backup of the older game is refused'); check(await load(true) === 33, 'a backup of this game loads');

  const q = await cx.newPage(); // same storage as p
  await q.route('**/*', r => { const u = new URL(r.request().url()); r.fulfill({ path: path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname) }); });
  await q.goto('http://game.test/'); await q.waitForTimeout(300);
  await q.evaluate(() => { S.level = 77; save(); }); await p.evaluate(() => { S.level = 5; save(); });
  check(await q.evaluate(() => JSON.parse(localStorage.getItem(SAVE)).level) === 77 && await p.evaluate(() => stopped && !!document.querySelector('[data-do=reload]')), 'an older open copy stops and does not overwrite');
  check(!errors.length, 'no errors in these ' + (errors[0] || ''));
  await cx.close();
}

{ // the offline copy: a server error must neither replace it nor be shown
  const on = {}, puts = [], gone = []; let status = 503, slow = false;
  const self = { clients: { claim() {} }, location: { origin: 'http://g' }, addEventListener: (k, f) => { on[k] = f; } };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), { self, URL, Request, setTimeout: f => setTimeout(f, 50), fetch: () => slow ? new Promise(() => {}) : Promise.resolve(new Response('net', { status })), caches: { open: async () => ({ put: (k, r) => puts.push(r.status) }), match: async () => new Response('cached'), keys: async () => ['zombiewall-v0', 'mitras-v36', 'rafidain-v8'], delete: async k => gone.push(k) } });
  const go = async () => { let r; on.fetch({ request: { method: 'GET', mode: 'navigate', url: 'http://g/' }, respondWith: x => { r = x; } }); const t = await (await r).text(); await new Promise(f => setTimeout(f)); return t; };
  check(await go() === 'cached' && !puts.length, 'server error: the saved copy opens and stays');
  status = 200;
  check(await go() === 'net' && puts.length === 1, 'good answer: shown and saved');
  slow = true; check(await go() === 'cached', 'a network that never answers: the saved copy opens'); slow = false;
  let w; on.activate({ waitUntil: x => { w = x; } }); await w;
  check(gone.join() === 'zombiewall-v0', 'an update clears only this game, not others on the same site');
}
await b.close();
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);

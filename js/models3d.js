// ===== Sculpted characters: every shape is a blend of soft volumes (signed distances) turned into a mesh at load. No model files. =====
const Sculpt = (() => {
  const len = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  // primitives. C: limb from a to b, E: ellipsoid, X: rounded box. opt.cut carves, opt.c is the colour.
  const C = (a, b, r, r2, c, o) => ({ k: 0, a, b, r, r2: r2 ?? r, c, ...o });
  const E = (p, r, c, o) => ({ k: 1, p, r: Array.isArray(r) ? r : [r, r, r], c, ...o });
  const X = (p, s, q, c, o) => ({ k: 2, p, s, q, c, ...o });
  function dist(m, x, y, z) {
    if (m.k === 0) {
      const [ax, ay, az] = m.a, bx = m.b[0] - ax, by = m.b[1] - ay, bz = m.b[2] - az;
      const h = clamp(((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz || 1), 0, 1);
      return len(x - ax - bx * h, y - ay - by * h, z - az - bz * h) - (m.r + (m.r2 - m.r) * h);
    }
    let dx = x - m.p[0], dy = y - m.p[1], dz = z - m.p[2];
    if (m.k === 1) {
      const [a, b, c] = m.r, k0 = len(dx / a, dy / b, dz / c), k1 = len(dx / a / a, dy / b / b, dz / c / c);
      return k1 ? k0 * (k0 - 1) / k1 : -Math.min(a, b, c);
    }
    if (m.tilt) { const c = Math.cos(m.tilt), s = Math.sin(m.tilt), t = dy * c + dz * s; dz = dz * c - dy * s; dy = t; }
    const q = m.q, qx = Math.abs(dx) - m.s[0] + q, qy = Math.abs(dy) - m.s[1] + q, qz = Math.abs(dz) - m.s[2] + q;
    return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - q;
  }
  function field(g, x, y, z) {
    const k = g.k ?? .05; let d = 9;
    for (const m of g.p) if (!m.cut) { const e = dist(m, x, y, z), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k / 4; }
    for (const m of g.p) if (m.cut) { const e = -dist(m, x, y, z), h = Math.max(.02 - Math.abs(d - e), 0) / .02; d = Math.max(d, e) + h * h * .005; }
    return d;
  }
  const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2); };
  function bounds(g, pad) {
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const m of g.p) if (!m.cut) for (let i = 0; i < 3; i++) {
      const e = m.k === 0 ? [Math.min(m.a[i] - m.r, m.b[i] - m.r2), Math.max(m.a[i] + m.r, m.b[i] + m.r2)]
        : m.k === 1 ? [m.p[i] - m.r[i], m.p[i] + m.r[i]] : m.tilt ? [m.p[i] - len(...m.s), m.p[i] + len(...m.s)] : [m.p[i] - m.s[i], m.p[i] + m.s[i]];
      lo[i] = Math.min(lo[i], e[0] - pad); hi[i] = Math.max(hi[i], e[1] + pad);
    }
    return [lo, hi];
  }
  // surface nets: one vertex per crossed cell, then pulled exactly onto the surface
  function mesh(groups, detail = 1) {
    const P = [], N = [], K = [], M = [], I = [];
    const whole = (x, y, z) => { let d = 9; for (const g of groups) if (!g.em) d = Math.min(d, field(g, x, y, z)); return d; };
    for (const g of groups) {
      const s = (g.res || .05) * detail, [lo, hi] = bounds(g, s * 1.6), n = lo.map((v, i) => Math.ceil((hi[i] - v) / s) + 1), base = P.length / 3;
      const at = (i, j, k) => (k * n[1] + j) * n[0] + i, F = new Float32Array(n[0] * n[1] * n[2]), V = new Int32Array(F.length).fill(-1);
      for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[at(i, j, k)] = field(g, lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
      let cnt = 0;
      for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
        let x = 0, y = 0, z = 0, c = 0;
        for (let e = 0; e < 12; e++) {
          const ax = e >> 2, u = e & 1, v = e >> 1 & 1, o = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], q = o.slice(); q[ax] = 1;
          const a = F[at(i + o[0], j + o[1], k + o[2])], b = F[at(i + q[0], j + q[1], k + q[2])];
          if (a < 0 === b < 0) continue;
          o[ax] = a / (a - b); x += o[0]; y += o[1]; z += o[2]; c++;
        }
        if (!c) continue;
        x = lo[0] + (i + x / c) * s; y = lo[1] + (j + y / c) * s; z = lo[2] + (k + z / c) * s;
        let nx, ny, nz; const e = s * .2;
        for (let t = 0; t < 3; t++) {
          nx = field(g, x + e, y, z) - field(g, x - e, y, z); ny = field(g, x, y + e, z) - field(g, x, y - e, z); nz = field(g, x, y, z + e) - field(g, x, y, z - e);
          const l = len(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          if (t < 2) { const d = clamp(field(g, x, y, z), -s * .5, s * .5); x -= nx * d; y -= ny * d; z -= nz * d; }
        }
        let r = 0, gg = 0, b = 0, w = 0; // colour: nearest volume wins, softly
        for (const m of g.p) { const c = hex(m.c || g.c), q = Math.exp(-Math.abs(dist(m, x, y, z)) * (m.cut ? 160 : 90)) + 1e-9; r += c[0] * q; gg += c[1] * q; b += c[2] * q; w += q; }
        let ao = 1; // creases and undersides go darker
        if (!g.em) { for (let t = 1; t < 5; t++) { const h = t * .05; ao -= Math.max(0, h - whole(x + nx * h, y + ny * h, z + nz * h)) * 2.1 / t; } ao = clamp(ao, .25, 1) * (.86 + .14 * ny); }
        ao /= w; P.push(x, y, z); N.push(nx, ny, nz); K.push(r * ao, gg * ao, b * ao); M.push(g.bone || 0, g.tint ? 1 : 0, g.gloss || 0, g.em || 0);
        V[at(i, j, k)] = base + cnt++;
      }
      const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
      for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
        const a = F[at(i, j, k)] < 0;
        if (a !== F[at(i + 1, j, k)] < 0) quad(V[at(i, j - 1, k - 1)], V[at(i, j, k - 1)], V[at(i, j, k)], V[at(i, j - 1, k)], a);
        if (a !== F[at(i, j + 1, k)] < 0) quad(V[at(i - 1, j, k - 1)], V[at(i - 1, j, k)], V[at(i, j, k)], V[at(i, j, k - 1)], a);
        if (a !== F[at(i, j, k + 1)] < 0) quad(V[at(i - 1, j - 1, k)], V[at(i, j - 1, k)], V[at(i, j, k)], V[at(i - 1, j, k)], a);
      }
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    G.setAttribute('aCol', new THREE.Float32BufferAttribute(K, 3)); G.setAttribute('aMat', new THREE.Float32BufferAttribute(M, 4));
    G.setIndex(I);
    return G;
  }
  return { C, E, X, mesh };
})();

// Bones: 0 body, 1-2 legs, 3-4 arms, 5 head, 6-7 wings, 8 arms and gun together. Characters face +z, feet at y 0.
const Models = (() => {
  const { C, E, X, mesh } = Sculpt;
  const both = f => [f(1), f(-1)];
  const lift = (groups, dy) => { for (const g of groups) if (g.bone !== 1 && g.bone !== 2) for (const m of g.p) for (const k of ['a', 'b', 'p']) if (m[k]) m[k] = [m[k][0], m[k][1] + dy, m[k][2]]; return groups; };

  function zombie(o = {}) {
    const skin = o.skin || '#8fb063', sore = o.sore || '#5f7a3e', pants = o.pants || '#3b3a44', f = o.fat || 0, sh = o.sh || 0, ar = o.arm || 1, hd = o.hd || 1, dy = o.leg || 0;
    const hy = 1.33 + sh * .5, H = (x, y, z) => [x * hd, hy + (y - 1.33) * hd, .07 + sh * .3 + (z - .07) * hd], R = (...r) => r.map(v => v * hd), ax = .27 + sh, ay = 1.02 + sh * .35;
    const g = [
      ...both(s => ({ bone: s > 0 ? 1 : 2, res: .05, p: [C([s * (.12 + f * .3), .6 + dy, 0], [s * (.14 + f * .3), .34 + dy * .5, .03], .105 * ar, .088 * ar, pants), C([s * (.14 + f * .3), .34 + dy * .5, .03], [s * (.14 + f * .3), .14, -.01], .085 * ar, .08 * ar, pants)] })),
      { bone: 1, res: .045, p: [E([.14 + f * .3, .065, .05], [.088 * ar, .07, .15 * ar], '#2a211c')] },
      { bone: 2, res: .045, p: [C([-.14 - f * .3, .16, -.01], [-.14 - f * .3, .06, 0], .06 * ar, .06 * ar, skin), E([-.14 - f * .3, .05, .06], [.075 * ar, .05, .13 * ar], sore)] }, // one shoe lost
      { res: .055, p: [E([0, .62, 0], [.2 + f, .12, .155 + f], pants)] },
      { res: .05, tint: 1, k: .09, p: [E([0, .84, f * .35], [.205 + f + sh * .5, .24, .155 + f * 1.1], '#e6e2da'), C([-.17 - sh, ay, -.03], [.17 + sh, ay, -.03], .105 + sh * .3, .105 + sh * .3, '#f2eee6'), C([0, .9, -.1], [0, 1.06, -.09], .1 + sh * .3, .1 + sh * .2, '#d9d4ca'),
        E([.11, .77, .17 + f * 1.25], [.075, .085, .08], '#b8b0a4', { cut: 1 }), E([-.16 - f, .6, .1], [.06, .08, .1], '#b8b0a4', { cut: 1 }), E([.02, .58, -.15 - f], [.05, .07, .08], '#b8b0a4', { cut: 1 })] },
      { res: .04, p: [E([.09, .77, .05 + f * 1.1], [.1, .11, .1], '#8c2b22'), C([.04, .81, .13 + f * 1.2], [.15, .79, .12 + f * 1.2], .014, .014, '#e5d5b0'), C([.04, .755, .135 + f * 1.2], [.15, .735, .12 + f * 1.2], .014, .014, '#e5d5b0')] },
      ...both(s => ({ bone: s > 0 ? 3 : 4, res: .05, tint: 1, p: [C([s * ax, ay, -.01], [s * (ax + .035), ay - .16, 0], .09 * ar, .088 * ar, '#e6e2da')] })),
      ...both(s => ({ bone: s > 0 ? 3 : 4, res: .036, k: .04, p: [C([s * (ax + .03), ay - .14, 0], [s * (ax + .05), ay - .28, .0], .062 * ar, .056 * ar, skin), C([s * (ax + .05), ay - .28, 0], [s * (ax + .04), ay - .44, .04], .062 * ar, .045 * ar, skin), E([s * (ax + .04), ay - .5, .05], [.05 * ar, .07 * ar, .04 * ar], sore),
        ...[-1, 0, 1].map(i => C([s * (ax + .04) + i * .032 * ar, ay - .53, .055], [s * (ax + .04) + i * .048 * ar, ay - .5 - .13 * ar, .1], .02 * ar, .013 * ar, sore))] })),
      { bone: 5, res: .036, k: .06, p: [C([0, 1.03 + sh * .4, 0], H(0, 1.2, .04), .075 * ar, .075 * ar, sore), E(H(0, 1.36, .05), R(.195, .2, .195), skin), E(H(0, 1.205, .11), R(.135, .09, .125), skin), C(H(-.1, 1.405, .205), H(.1, 1.405, .205), .04 * hd, .04 * hd, sore), E(H(0, 1.3, .26), R(.026, .04, .03), sore),
        ...both(s => E(H(s * .2, 1.32, .03), R(.03, .06, .04), sore)), ...both(s => E(H(s * .088, 1.345, .265), R(.062, .055, .06), '#3c3524', { cut: 1 })), E(H(0, 1.2, .25), R(o.jaw ? .1 : .085, o.jaw ? .085 : .035, .09), '#3d0f10', { cut: 1 }), E(H(.12, 1.48, .12), R(.05, .04, .06), '#7b2a22', { cut: 1 })] },
      { bone: 5, res: .028, em: .9, p: both(s => E(H(s * .086, 1.345, .205), R(.046, .046, .04), o.eye || '#ffd84a')) },
      { bone: 5, res: .016, p: both(s => E(H(s * .08, 1.34, .24), R(.015, .017, .014), '#241505')) },
      { bone: 5, res: .02, k: .004, p: [-.05, -.015, .02, .052].map((x, i) => X(H(x, (o.jaw ? 1.262 : 1.222) - (i % 2) * .006, .205), R(.013, .016, .012), .005, '#efe6c4')) },
    ];
    if (!o.bald) g.push({ bone: 5, res: .045, k: .05, p: [E(H(-.02, 1.47, -.02), R(.17, .1, .175), '#2b2420'), C(H(.04, 1.52, .04), H(.1, 1.57, .12), .04, .015, '#2b2420'), C(H(-.08, 1.53, .02), H(-.14, 1.6, .07), .04, .012, '#2b2420'), C(H(-.02, 1.5, -.14), H(-.03, 1.42, -.22), .05, .02, '#2b2420')] });
    if (o.add) g.push(...o.add(H, R));
    lift(g, dy);
    return { groups: g, pivots: [[0, 0, 0], [.12, .6 + dy, 0], [-.12, .6 + dy, 0], [ax, ay + dy, 0], [-ax, ay + dy, 0], [0, 1.08 + dy + sh * .4, 0]] };
  }

  const Z = {
    walk: () => zombie(),
    low: () => zombie({ bald: 1 }),
    run: () => zombie({ skin: '#a3b96c', sore: '#6f7f3f', fat: -.035, arm: .9, pants: '#54382a', eye: '#ffb03a' }),
    jumper: () => zombie({ skin: '#7fae8a', sore: '#4c7a62', fat: -.03, leg: .26, pants: '#27424f', eye: '#8affc0', arm: .92 }),
    heavy: () => zombie({ skin: '#7d9c66', sore: '#566f45', fat: .11, sh: .05, arm: 1.3, pants: '#3a3550', hd: 1.05, bald: 1 }),
    armor: () => zombie({ skin: '#86976f', bald: 1, add: (H, R) => [
      { bone: 5, res: .045, gloss: .8, p: [E(H(0, 1.41, .03), R(.235, .2, .235), '#8d97a3'), E(H(0, 1.27, .12), R(.3, .14, .3), '#565e68', { cut: 1 }), X(H(0, 1.36, .25), R(.02, .09, .03), .012, '#c9a24a')] },
      { res: .05, gloss: .8, k: .02, p: [X([0, .87, .13], [.17, .17, .05], .04, '#8d97a3'), X([0, .87, -.16], [.17, .17, .04], .04, '#77808b'), E([0, .87, .18], [.045, .045, .03], '#c9a24a')] },
      ...both(s => ({ bone: s > 0 ? 3 : 4, res: .045, gloss: .8, p: [E([s * .29, 1.05, 0], [.12, .09, .12], '#8d97a3')] }))] }),
    gas: () => zombie({ skin: '#a9a85f', sore: '#7a7238', pants: '#4a4022', eye: '#ff9a2a', add: () => [
      { res: .045, gloss: .6, k: .015, p: [C([0, .72, -.27], [0, 1.1, -.27], .14, .14, '#d8402a'), C([0, 1.2, -.27], [0, 1.3, -.27], .035, .035, '#9aa0a6'), C([-.07, 1.3, -.27], [.07, 1.3, -.27], .02, .02, '#9aa0a6')] },
      { res: .04, em: .35, p: [C([0, .86, -.27], [0, .94, -.27], .148, .148, '#ffc02e')] }] }),
    screamer: () => zombie({ skin: '#b3b0c0', sore: '#7d6f96', pants: '#33263d', hd: 1.22, fat: -.03, jaw: 1, eye: '#ff6ad5' }),
    kami: () => zombie({ skin: '#a2a871', pants: '#34352a', eye: '#ff4a30', add: () => [
      { res: .035, k: .006, p: [-.17, -.1, -.03, .04, .11, .18].map(x => C([x, .7, .17 - x * x * 1.6], [x, .9, .17 - x * x * 1.6], .032, .032, '#c9321f')) },
      { res: .035, p: [C([-.2, .8, .13], [0, .8, .215], .018, .018, '#2a241c'), C([0, .8, .215], [.2, .8, .13], .018, .018, '#2a241c')] },
      { res: .03, em: 1.6, p: [E([0, .95, .2], .035, '#ff2a1a')] }] }),
    giant: () => zombie({ skin: '#86a558', sore: '#577038', fat: .1, sh: .17, arm: 1.75, hd: .82, pants: '#4b2b22', eye: '#ff3a22', bald: 1, jaw: 1, add: (H, R) => [
      ...both(s => ({ bone: 5, res: .035, p: [C(H(s * .13, 1.5, .04), H(s * .27, 1.6, .07), .06, .045, '#d9cba6'), C(H(s * .27, 1.6, .07), H(s * .29, 1.78, .16), .045, .012, '#f3e8c8')] })),
      { bone: 5, res: .025, p: both(s => C(H(s * .07, 1.15, .22), H(s * .085, 1.27, .27), .022, .008, '#f3e8c8')) },
      { res: .05, gloss: .5, p: [C([-.3, .68, .12], [0, .66, .3], .045, .045, '#4b3a2c'), C([0, .66, .3], [.3, .68, .12], .045, .045, '#4b3a2c'), E([0, .66, .33], [.1, .09, .05], '#c8a14a')] },
      ...both(s => ({ bone: s > 0 ? 3 : 4, res: .045, gloss: .7, k: .02, p: [E([s * .45, 1.15, 0], [.17, .12, .17], '#6b6f76'), C([s * .47, 1.22, 0], [s * .54, 1.4, 0], .045, .008, '#b8bcc2')] }))] }),
    crow: () => ({ pivots: [[0, 0, 0], , , , , , [.1, .05, 0], [-.1, .05, 0]], groups: [
      { res: .045, k: .06, p: [E([0, 0, -.02], [.14, .13, .27], '#2b2838'), E([0, .07, .27], [.11, .11, .12], '#35314a'), C([0, 0, -.25], [0, -.01, -.5], .07, .1, '#221f2d')] },
      { res: .03, p: [C([0, .05, .36], [0, .01, .52], .042, .01, '#e8a52a')] },
      { res: .025, em: 1.2, p: both(s => E([s * .065, .1, .34], .025, '#ff3424')) },
      ...both(s => ({ bone: s > 0 ? 6 : 7, res: .045, k: .03, p: [E([s * .33, .05, .02], [.27, .03, .15], '#2f2b3f'), ...[0, 1, 2, 3].map(i => C([s * (.42 + i * .06), .05, .02 - i * .03], [s * (.6 + i * .03), .05, -.12 - i * .05], .035, .016, '#1f1c29'))] }))] }),
  };

  // weapon parts sit on bone 8 and point to +z
  const steel = '#3b4048', dark = '#23262b', wood = '#8a5a34', brass = '#d8a544', gx = -.1, gy = .96;
  const gun = (p, o) => ({ bone: 8, res: .032, gloss: .7, k: .012, p, ...o });
  const barrel = (z0, z1, r, c = dark, y = gy) => C([gx, y, z0], [gx, y, z1], r, r, c);
  const GUNS = {
    rifle: () => [gun([X([gx, gy, .3], [.035, .05, .2], .02, steel), barrel(.45, .86, .022), X([gx, gy - .02, .06], [.03, .05, .1], .02, wood), X([gx, gy - .13, .33], [.022, .08, .035], .012, dark)])],
    mg: () => [gun([X([gx, gy, .3], [.055, .065, .22], .025, steel), barrel(.45, .95, .036), barrel(.5, .78, .052, '#4d535c'), X([gx + .1, gy - .07, .3], [.07, .08, .08], .02, '#5f6b3e'), C([gx - .05, gy - .03, .78], [gx - .11, gy - .2, .86], .014, .014, dark), C([gx + .05, gy - .03, .78], [gx + .11, gy - .2, .86], .014, .014, dark)])],
    sniper: () => [gun([X([gx, gy, .26], [.034, .05, .2], .02, '#5d6b48'), barrel(.4, 1.2, .02), barrel(1.16, 1.26, .034), X([gx, gy - .02, .02], [.03, .06, .1], .02, '#5d6b48'), barrel(.16, .42, .035, dark, gy + .1)]), { bone: 8, res: .022, em: 1.2, p: [E([gx, gy + .1, .43], [.026, .026, .012], '#7fd4ff')] }],
    launcher: () => [gun([barrel(-.28, .72, .085, '#5f6b3e', gy + .12), barrel(.66, .78, .11, steel, gy + .12), barrel(-.34, -.24, .11, steel, gy + .12), X([gx, gy - .02, .2], [.025, .07, .03], .012, dark)]), { bone: 8, res: .035, p: [C([gx, gy + .12, .76], [gx, gy + .12, .95], .085, .015, '#c8452e')] }],
    flame: () => [gun([barrel(.1, .7, .036, steel), barrel(.66, .84, .055, dark), X([gx, gy - .1, .3], [.02, .07, .03], .01, dark)]), { bone: 8, res: .03, em: 1.8, p: [E([gx, gy, .88], .035, '#ff9a2a')] }, { res: .045, gloss: .6, p: both(s => C([s * .09, .74, -.24], [s * .09, 1.04, -.24], .085, .085, '#c8452e')) }],
    shotgun: () => [gun([X([gx, gy, .22], [.035, .05, .14], .02, steel), C([gx - .022, gy + .01, .35], [gx - .022, gy + .01, .82], .024, .024, dark), C([gx + .022, gy + .01, .35], [gx + .022, gy + .01, .82], .024, .024, dark), X([gx, gy - .045, .5], [.036, .026, .09], .018, wood), X([gx, gy - .03, .03], [.03, .06, .1], .02, wood)])],
    volt: () => [gun([X([gx, gy, .26], [.05, .06, .18], .025, steel), barrel(.4, .8, .024)]), { bone: 8, res: .03, em: 1.6, k: .01, p: [.48, .58, .68].map(z => E([gx, gy, z], [.065, .065, .02], '#5ee6ff')).concat(E([gx, gy, .84], .045, '#c8f8ff')) }],
    net: () => [gun([barrel(.1, .6, .07, '#6a5a40'), C([gx, gy, .58], [gx, gy, .78], .075, .13, steel), X([gx, gy - .1, .25], [.025, .07, .03], .012, dark)]), { bone: 8, res: .04, p: [E([gx, gy, .76], [.1, .1, .05], '#d8c79a')] }],
    mortar: () => [{ res: .045, gloss: .6, k: .015, p: [C([0, .12, .42], [0, .78, .7], .1, .1, '#59654a'), C([0, .76, .69], [0, .82, .715], .125, .125, steel), X([0, .04, .42], [.22, .04, .18], .03, steel), C([0, .5, .6], [.17, .03, .88], .022, .022, dark), C([0, .5, .6], [-.17, .03, .88], .022, .022, dark)] }],
    dushka: () => [gun([X([gx, gy, .38], [.075, .085, .24], .03, steel), barrel(.6, 1.25, .036), barrel(.62, .95, .055, '#4d535c'), barrel(1.2, 1.32, .055), X([gx + .14, gy, .4], [.08, .1, .1], .02, '#5f6b3e')]), { res: .04, gloss: .5, k: .01, p: [C([gx, gy - .08, .42], [gx, .5, .42], .04, .04, dark), C([gx, .55, .42], [gx - .25, .02, .62], .026, .026, dark), C([gx, .55, .42], [gx + .25, .02, .62], .026, .026, dark), C([gx, .55, .42], [gx, .02, .16], .026, .026, dark)] }],
  };
  const GUN_OF = { guard: 'rifle', gunner: 'mg', marks: 'sniper', bomber: 'launcher', torch: 'flame', grenadier: 'net', rocket: 'launcher', shotgun: 'shotgun', volt: 'volt', net: 'net', mortar: 'mortar', dushka: 'dushka', cmd: 'rifle' };

  function soldier(type) {
    const cmd = type === 'cmd', skin = '#d9a273', cloth = cmd ? '#76805a' : '#a39c72', vest = '#6a6a4c', boot = '#33271d';
    const hand = { bone: 8, res: .035, k: .03 };
    const g = [
      ...both(s => ({ bone: s > 0 ? 1 : 2, res: .042, k: .04, p: [C([s * .11, .58, 0], [s * .15, .34, .04], .105, .09, cloth), C([s * .15, .34, .04], [s * .16, .18, 0], .088, .078, cloth), E([s * .15, .36, .1], [.06, .065, .04], vest)] })),
      ...both(s => ({ bone: s > 0 ? 1 : 2, res: .038, k: .04, p: [C([s * .16, .2, 0], [s * .16, .08, 0], .088, .085, boot), E([s * .165, .06, .07], [.085, .062, .15], boot)] })),
      { res: .045, k: .07, p: [E([0, .6, 0], [.19, .12, .145], cloth), E([0, .84, 0], [.2, .24, .15], cloth), C([-.17, 1, 0], [.17, 1, 0], .1, .1, cloth)] },
      { res: .04, k: .025, p: [X([0, .85, .1], [.17, .17, .075], .05, vest), X([0, .85, -.1], [.17, .18, .08], .05, vest), ...[-.11, 0, .11].map(x => X([x, .76, .19], [.046, .06, .035], .018, '#5d5c42')), C([-.18, .63, 0], [.18, .63, 0], .03, .03, '#2d251c')] },
      { res: .042, tint: 1, k: .05, p: [C([-.11, 1.07, .06], [.11, 1.07, .06], .07, .07, '#f5f0e6'), C([-.12, 1.07, -.04], [.12, 1.07, -.04], .07, .07, '#f5f0e6'), C([.06, 1.04, -.1], [.1, .74, -.2], .05, .065, '#e8e2d4')] }, // scarf in the unit colour
      { bone: 5, res: .033, k: .05, p: [C([0, 1.06, 0], [0, 1.2, .01], .07, .07, skin), E([0, 1.31, .03], [.165, .18, .165], skin), E([0, 1.215, .08], [.11, .075, .095], skin), E([0, 1.29, .2], [.024, .038, .03], '#c98f62'), ...both(s => E([s * .165, 1.3, .02], [.025, .045, .035], '#c98f62')), C([-.095, 1.365, .165], [-.04, 1.36, .18], .016, .016, '#2a1c14'), C([.095, 1.365, .165], [.04, 1.36, .18], .016, .016, '#2a1c14')] },
      { bone: 5, res: .022, p: both(s => E([s * .065, 1.315, .18], [.022, .028, .016], '#1d130d')) },
      { bone: 5, res: .028, k: .03, p: [C([-.05, 1.235, .18], [.05, 1.235, .18], .022, .022, '#2a1c14'), ...(cmd ? [E([0, 1.17, .12], [.1, .06, .07], '#2a1c14')] : [])] },
      { ...hand, p: [C([-.24, 1, 0], [-.27, .86, .09], .085, .075, cloth), C([-.27, .86, .09], [-.13, .9, .24], .07, .055, cloth)] },
      { ...hand, p: [C([.24, 1, 0], [.24, .85, .17], .085, .075, cloth), C([.24, .85, .17], [.0, .9, .42], .07, .05, cloth)] },
      { ...hand, res: .028, p: [E([-.11, .9, .26], .05, '#3a3128'), E([-.04, .9, .45], .05, '#3a3128')] },
    ];
    if (cmd) g.push({ bone: 5, res: .035, k: .04, p: [E([.03, 1.46, .02], [.21, .075, .2], '#b3202c'), C([-.12, 1.42, 0], [.12, 1.42, 0], .06, .06, '#8f1620'), E([-.08, 1.47, .16], .03, brass)] },
      { res: .05, k: .05, p: [C([-.14, 1.03, -.13], [-.2, .35, -.26], .05, .06, '#b3202c'), C([0, 1.04, -.15], [0, .3, -.3], .06, .07, '#c32531'), C([.14, 1.03, -.13], [.2, .35, -.26], .05, .06, '#b3202c')] },
      { res: .035, gloss: .9, p: both(s => X([s * .22, 1.1, 0], [.09, .022, .08], .02, brass)) });
    else g.push({ bone: 5, res: .036, gloss: .25, k: .03, p: [E([0, 1.385, .005], [.215, .175, .22], '#66704a'), E([0, 1.26, .06], [.26, .105, .28], '#39402a', { cut: 1 }), C([-.14, 1.39, .16], [.14, 1.39, .16], .025, .025, '#555e3d')] },
      { bone: 5, res: .03, tint: 1, p: [C([-.17, 1.42, .13], [0, 1.435, .222], .018, .018, '#f5f0e6'), C([0, 1.435, .222], [.17, 1.42, .13], .018, .018, '#f5f0e6')] },
      ...(type === 'torch' ? [] : [{ res: .045, k: .04, p: [X([0, .87, -.25], [.14, .16, .08], .05, '#5d5a3c'), C([-.15, 1.07, -.24], [.15, 1.07, -.24], .06, .06, '#8a7a52')] }]));
    g.push(...GUNS[GUN_OF[type]]());
    return { groups: g, pivots: [[0, 0, 0], [.11, .58, 0], [-.11, .58, 0], , , [0, 1.1, 0], , , [0, .98, 0]] };
  }
  const sandbag = () => ({ groups: [{ res: .07, k: .06, p: [E([0, .13, 0], [.36, .15, .21], '#b89b6a'), E([.34, .14, 0], [.07, .05, .06], '#9a7f52'), C([-.2, .13, 0], [.2, .13, 0], .14, .14, '#c2a674')] }], pivots: [] });
  const crate = () => ({ groups: [{ res: .06, k: .01, p: [X([0, .4, 0], [.5, .4, .4], .06, '#b98a45'), X([0, .4, 0], [.53, .06, .43], .03, '#6b4a22'), X([-.3, .4, 0], [.06, .43, .43], .03, '#6b4a22'), X([.3, .4, 0], [.06, .43, .43], .03, '#6b4a22')] }], pivots: [] });
  return { Z, soldier, sandbag, crate, build: (m, detail) => ({ geo: mesh(m.groups, detail), pivots: m.pivots }) };
})();

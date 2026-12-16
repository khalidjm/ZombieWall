// ===== The 16 cities in 3D: ground, light, wall stone and a landmark each. Same order as CITY_BASE in core.js. =====
// The camera looks to the back right: landmarks stand around x 3, z -30, left of the far wall tower, where the HUD leaves the view open.
function makeCities({ place, merge, lit, many, hash }) {
  const T = THREE, { C, E, X, mesh } = Sculpt, V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0), PI = Math.PI;
  const G = { box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 18), ball: new T.SphereGeometry(1, 20, 14), cone: new T.ConeGeometry(1, 1, 14), arch: new T.CylinderGeometry(1, 1, 1, 20, 1, false, 0, PI) };

  // one city being built: L holds baked solid parts, objs everything else, tick runs every frame
  function kit() {
    const k = { L: [], W: [], marks: [], objs: [], lamps: [], fires: [], steam: [], ticks: [] };
    k.box = (w, h, d, c, x, y, z, ry = 0, rx = 0, rz = 0) => k.L.push([G.box, c, place(x, y + h / 2, z, ry, w, h, d, rx, rz)]);
    k.cyl = (r, h, c, x, y, z, r2 = r) => k.L.push([r2 === r ? G.cyl : new T.CylinderGeometry(r2 / r, 1, 1, 18), c, place(x, y + h / 2, z, 0, r, h, r)]);
    k.lie = (r, l, c, x, y, z, ry = 0) => k.L.push([G.cyl, c, new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(UP, ry).multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), PI / 2)), V(r, l, r))]); // along x
    k.ball = (r, c, x, y, z, sy = 1, sx = 1, sz = 1) => k.L.push([G.ball, c, place(x, y, z, 0, r * sx, r * sy, r * sz)]);
    k.cone = (r, h, c, x, y, z) => k.L.push([G.cone, c, place(x, y + h / 2, z, 0, r, h, r)]);
    k.vault = (r, l, c, x, y, z, h = r) => k.L.push([G.arch, c, new T.Matrix4().compose(V(x, y, z), new T.Quaternion(), V(1, 1, 1)).multiply(new T.Matrix4().makeRotationX(-PI / 2)).multiply(new T.Matrix4().makeRotationY(-PI / 2)).multiply(new T.Matrix4().makeScale(r, l, h))]); // half barrel, round end to the camera
    k.rod = (p, q, r, c) => { const a = V(...p), b = V(...q), d = b.clone().sub(a); k.L.push([G.rod ||= new T.CylinderGeometry(1, 1, 1, 6), c, new T.Matrix4().compose(a.add(b).multiplyScalar(.5), new T.Quaternion().setFromUnitVectors(UP, d.clone().normalize()), V(r, d.length(), r))]); };
    k.win = (w, h, x, y, z, c = '#ffd27c') => k.W.push([G.box, c, place(x, y, z, 0, w, h, .08)]); // lit window facing the camera
    k.lamp = (x, y, z, r = 1.2, c = [1, .78, .4]) => k.lamps.push([x, y, z, r, c]);
    k.teeth = (x0, x1, y, z, c, s = .7) => { for (let x = x0; x <= x1; x += s * 1.8) k.box(s, s, s, c, x, y, z); };
    k.sculpt = (groups, list, shadow = true) => { const g = mesh(groups); g.setAttribute('color', g.getAttribute('aCol')); k.objs.push(many(g, lit({ roughness: .85 }), list, { castShadow: shadow })); };
    return k;
  }

  // moving water that takes the colours of the sky
  function water(k, zEdge, ci, deep = '#1f5560') {
    const s = new T.Shape(); s.moveTo(-130, 130); for (let x = -130; x <= 130; x += 4) s.lineTo(x, -zEdge + 1.1 * Math.sin(x * .31) + .8 * Math.sin(x * .83 + 2)); s.lineTo(130, 130);
    const m = new T.Mesh(new T.ShapeGeometry(s).rotateX(-PI / 2), new T.ShaderMaterial({
      uniforms: { t: { value: 0 }, deep: { value: new T.Color(deep).convertLinearToSRGB() }, sky: { value: new T.Color(ci.sky[1]).convertLinearToSRGB() } },
      vertexShader: 'varying vec3 w; varying float d; void main(){ w=position; vec4 v=modelViewMatrix*vec4(position,1.); d=-v.z; gl_Position=projectionMatrix*v; }',
      fragmentShader: 'varying vec3 w; varying float d; uniform float t; uniform vec3 deep, sky; void main(){ float a=sin(w.x*.9+t+sin(w.z*1.3+t*.6)*1.4), b=sin(w.z*3.1-t*1.3+sin(w.x*.6+t*.4)*2.); float r=smoothstep(.5,1.,a*b); vec3 c=mix(deep,sky,clamp(.18+d*.012,0.,.92)); c+=(sky*.6+.12)*r*.42; gl_FragColor=vec4(c,1.); }',
    })); m.position.y = .04; k.ticks.push(now => { m.material.uniforms.t.value = now / 900; }); k.objs.push(m);
  }
  const strip = (k, w, c, z, x0, x1, y = .02) => { const m = new T.Mesh(new T.BoxGeometry(x1 - x0, .04, w), new T.MeshStandardMaterial({ color: c, roughness: .95 })); m.position.set((x0 + x1) / 2, y, z); m.receiveShadow = true; k.objs.push(m); };
  const flag = (k, x, y, z, h, c) => { k.rod([x, y, z], [x, y + h, z], .06, '#5a4632'); const g = new T.PlaneGeometry(1.8, 1, 8, 1).translate(.9, 0, 0), m = new T.Mesh(g, new T.MeshStandardMaterial({ color: c, side: T.DoubleSide, roughness: .9 })), p = g.attributes.position, x0 = p.array.slice(); m.position.set(x, y + h - .6, z); k.marks.push(m); k.ticks.push(now => { for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(now / 180 - x0[i * 3] * 3) * .18 * x0[i * 3]); p.needsUpdate = true; }); };
  const lattice = (k, x, z, h, w, c, r = .07, n = 6) => { for (let i = 0; i < n; i++) { const s = t => w * (1 - t * .82), a = i / n, b = (i + 1) / n, A = s(a), B = s(b), y0 = h * a, y1 = h * b; for (const [u, v] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { const p = [x + u * A, y0, z + v * A], q = [x + u * B, y1, z + v * B]; k.rod(p, q, r, c); const nu = v, nv = -u; k.rod(p, [x + nu * B, y1, z + nv * B], r * .6, c); } } };
  const trees = (geo, pts) => many(geo, lit(), pts, { castShadow: true });
  const pine = () => merge([G.cyl, '#5a402c', place(0, .5, 0, 0, .16, 1, .16)], ...[[1.25, 1.7, .7], [1, 1.5, 1.6], [.7, 1.4, 2.5]].flatMap(([r, h, y]) => [[G.cone, '#35604a', place(0, y + h / 2, 0, 0, r, h, r)], [G.cone, '#e8f0f6', place(0, y + h * .72, 0, 0, r * .52, h * .6, r * .52)]]));
  const cypress = () => merge([G.cyl, '#5a402c', place(0, .4, 0, 0, .14, .8, .14)], [G.ball, '#3f6b3c', place(0, 2.6, 0, 0, .62, 2.3, .62)]);
  const reeds = () => merge(...Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, r = .1 + hash(i) * .35, h = 1.5 + hash(i * 3) * 1.3, x = Math.cos(a) * r, z = Math.sin(a) * r; return [[new T.ConeGeometry(.045, h, 4), i % 2 ? '#8f9a4c' : '#748a45', place(x, h / 2, z, 0, 1, 1, 1, z * .25, -x * .25)], ...(i % 3 ? [] : [[G.ball, '#7a4d2b', place(x * 1.1, h, z * 1.1, 0, .07, .24, .07)]])]; }).flat());

  const beast = (o = {}) => { const c = o.c || '#c99a62', d = o.d || '#a87a48', l = o.leg || 1.25, n = o.neck; return [ // camel or water buffalo, facing -x
    { res: .1, k: .18, p: [E([0, l + .35, 0], [.95, .48, .4], c), ...(o.hump ? [E([.1, l + .85, 0], [.42, .42, .26], d)] : [E([-.5, l + .5, 0], [.5, .45, .4], c)]), ...(n ? [C([-.8, l + .3, 0], [-1.3, l + .35, 0], .22, .17, c), C([-1.3, l + .35, 0], [-1.5, l + 1.15, 0], .17, .13, c), C([-1.5, l + 1.2, 0], [-1.9, l + 1.1, 0], .17, .11, c)] : [C([-.8, l + .45, 0], [-1.45, l + .3, 0], .28, .17, c)])] },
    { res: .07, k: .08, p: [[-.6, .22], [-.6, -.22], [.62, .22], [.62, -.22]].map(([x, z]) => C([x, l + .1, z], [x, .1, z], .16, .08, d)) },
    ...(n ? [{ res: .08, p: [X([.1, l + .75, 0], [.4, .1, .42], .06, '#b23a2c')] }] : [{ res: .05, p: [1, -1].map(s => C([-1.15, l + .62, s * .12], [-.8, l + .85, s * .55], .07, .03, '#2a2522')) }]),
  ]; };

  const brick = ['#c9a272', '#b98d62', '#d8b588', '#a97f5a'];
  // soil, stone: colours. sun, hemi: light strength. palms: how many of the usual spots. town: house colours behind the wall, or null.
  const CITIES = [
    { soil: '#a98a62', palms: 1, town: brick, dome: 1, build() {} }, // palm grove

    { soil: '#7f7a50', stone: '#d8c79c', palms: .3, town: ['#c9ab62', '#b8984f', '#d6bd78', '#a78844'], build(k, ci) { // marshes: reed hall on an island
      water(k, -11, ci, '#1f5a58');
      k.cyl(8.5, .5, '#7d7046', 3.5, -.2, -27, 7.6);
      for (let i = 0; i < 9; i++) { const z = -31 + i * 1.15; k.vault(3.1, 1.1, i % 2 ? '#d9b565' : '#cda653', 3.5, .25, z, 4.6); }
      for (let i = 0; i < 6; i++) { const t = new T.TorusGeometry(3.15, .2, 8, 18, PI); k.L.push([t, '#b98e3c', place(3.5, .25, -31.4 + i * 1.96, 0, 1, 1.5, 1)]); }
      k.box(1.5, 2.5, .1, '#4a3518', 3.5, .25, -21.35); for (const x of [1.4, 5.6]) k.cyl(.26, 5.4, '#e0bd6c', x, .2, -21.3, .12);
      k.lamp(3.5, 1.9, -21, 1.8);
      for (const [x, z, r] of [[-4, -16, .3], [7, -19, -.4], [-1, -20, 1]]) { k.ball(1, '#4f3823', x, .12, z, .28, 2.4, .42); k.rod([x - 2.2, .2, z], [x - 2.9, .95, z], .06, '#4f3823'); k.rod([x + 2.2, .2, z], [x + 2.9, .95, z], .06, '#4f3823'); }
      const p = []; for (let i = 0; i < 90; i++) p.push(place(-32 + hash(i) * 40, 0, (i % 5 ? -9.6 - hash(i * 3) * 6 : 10 + hash(i * 5) * 4), hash(i * 7) * 6, .8 + hash(i * 9) * .6)); k.objs.push(trees(reeds(), p));
      k.sculpt(beast({ c: '#4a4340', d: '#37312f', leg: .8 }), [place(-2.5, -.35, -13.5, .4), place(.2, -.4, -15, -.5), place(-5.5, 0, -10.8, 1)]);
    } },

    { soil: '#a08468', stone: '#e0b990', palms: .15, town: ['#c98f66', '#b8794f', '#d9a77e', '#a56f50'], dome: 1, build(k) { // old market: arcade, striped awnings, lanterns
      k.box(26, 7.5, 5, '#c08a60', 2, 0, -29); k.box(26.6, .5, 5.6, '#8e5f3f', 2, 7.5, -29); k.teeth(-10.6, 14.6, 8, -26.5, '#c08a60', .6);
      for (let i = 0; i < 7; i++) { const x = -9.5 + i * 3.8; k.box(2.3, 2.6, .1, '#3a2218', x, 0, -26.46); k.vault(1.15, .1, '#3a2218', x, 2.6, -26.46); k.L.push([new T.TorusGeometry(1.25, .14, 6, 16, PI), '#e6c39a', place(x, 2.6, -26.4)]); k.win(.7, 1, x, 5.7, -26.44); k.box(1, .12, .5, '#7a4a2e', x, 5, -26.3); if (i % 2) k.lamp(x, 1.8, -26, 1.6); }
      const A = [['#c23b2e', '#f2e2c4'], ['#2f7f8a', '#f2e2c4'], ['#d69a2d', '#7d2f28'], ['#4f7a3c', '#f2e2c4']];
      for (let s = 0; s < 6; s++) { const x = -11 + s * 3.5, z = s % 2 ? -12 : -18.5, a = A[s % 4]; for (const [dx, dz] of [[-1.4, 1], [1.4, 1], [-1.4, -1], [1.4, -1]]) k.rod([x + dx, 0, z + dz], [x + dx, dz > 0 ? 2.2 : 2.9, z + dz], .06, '#6d4a2e'); for (let i = 0; i < 7; i++) k.box(.48, .07, 2.7, a[i % 2], x - 1.45 + i * .484, 2.55, z + .1, 0, .31); k.box(2.8, .8, 1.1, '#8a5a34', x, 0, z + .5); for (let i = 0; i < 12; i++) k.ball(.2, ['#d8492f', '#e8a52a', '#7fa03a', '#c9722a'][(i + s) % 4], x - 1.15 + (i % 6) * .46, .95, z + .25 + (i > 5 ? .42 : 0)); }
      for (const [y, z] of [[4.6, -15], [5.2, -22]]) { const at = i => [-13 + i * 2, y - 1.1 * Math.sin(i / 9 * PI), z]; for (let i = 0; i < 9; i++) { k.rod(at(i), at(i + 1), .025, '#2a1c14'); if (i) { const [x, h] = at(i); k.ball(.2, i % 2 ? '#ffb347' : '#ff7a4a', x, h - .25, z, 1.3); k.lamp(x, h - .25, z, 1.1, i % 2 ? [1, .7, .3] : [1, .45, .25]); } } for (const i of [0, 9]) k.rod([at(i)[0], 0, z], at(i), .08, '#6d4a2e'); }
    } },

    { soil: '#8f7c68', stone: '#cfa48a', palms: .2, town: ['#b0765a', '#9c654c', '#c08a6c', '#8a5a48'], fit: .9, build(k) { // railway: steam engine at the platform, clock tower
      for (const z of [-18.9, -17.6]) k.box(120, .14, .12, '#8d8f96', 0, .2, z);
      k.objs.push(many(G.box, new T.MeshStandardMaterial({ color: '#5d4330', roughness: 1 }), Array.from({ length: 110 }, (_, i) => place(-55 + i, .1, -18.25, 0, .42, .16, 2.3)), {})); strip(k, 3.6, '#7a6c5e', -18.25, -60, 60, .02);
      const z = -18.25, red = '#b3342a', blk = '#2c2f36', br = '#dba944';
      k.lie(.95, 5, blk, -3.2, 1.95, z); k.lie(1.02, .5, red, -5.5, 1.95, z); k.lie(.7, .12, br, -5.82, 1.95, z); for (const x of [-4, -2.4]) k.lie(.99, .14, br, x, 1.95, z);
      k.cyl(.3, 1.2, blk, -4.9, 2.8, z, .42); k.ball(.45, br, -3.2, 2.95, z); k.box(2, 2.6, 2, red, .2, 1, z); k.box(2.5, .22, 2.5, blk, .2, 3.6, z); k.box(1, .8, .1, '#ffd98a', .2, 2.5, z + 1.02); k.box(6.6, .35, 1.7, red, -2.6, .85, z); k.box(.8, .8, 1.8, red, -6.1, .2, z, 0, 0, -.5);
      for (const x of [-4.9, -3.4, -1.9, .3]) for (const s of [1, -1]) { k.L.push([G.cyl, '#7d2a22', place(x, .72, z + s * .78, 0, .58, .16, .58, PI / 2)], [G.cyl, br, place(x, .72, z + s * .88, 0, .18, .06, .18, PI / 2)]); } k.box(4.6, .14, .1, '#b9bec6', -2.6, .62, z + .98);
      k.lamp(-6, 2.1, z + .2, 1.8); k.steam.push([-4.9, 4.2, z, 1]);
      for (let w = 0; w < 5; w++) { const x = 5 + w * 6.6; k.box(6, 2.5, 2.1, w % 2 ? '#3f6f62' : '#8f4a34', x, .9, z); k.box(6.3, .25, 2.4, '#3a3230', x, 3.4, z); for (let i = 0; i < 4; i++) k.win(.8, .8, x - 2.1 + i * 1.4, 2.5, z + 1.07); }
      k.box(40, .9, 4, '#a5917c', 8, 0, -22.4); k.box(15, 5, 5, '#b87a5c', 6.5, .9, -29); k.L.push([new T.CylinderGeometry(1, 1, 1, 3), '#7c3f30', new T.Matrix4().compose(V(6.5, 6.6, -29), new T.Quaternion().setFromAxisAngle(V(0, 0, 1), PI / 2), V(1.4, 16, 3.6))]);
      for (let i = 0; i < 6; i++) { k.win(1, 1.7, .8 + i * 2.3, 3.3, -26.45); }
      k.box(3, 11, 3, '#c58a68', 1.2, 0, -30); k.box(3.5, .4, 3.5, '#7c3f30', 1.2, 11, -30); k.cone(2.2, 2.6, '#7c3f30', 1.2, 11.4, -30); k.L.push([G.cyl, '#f6ecd2', place(1.2, 9.3, -28.45, 0, 1.05, .12, 1.05, PI / 2)]); k.box(.1, .8, .05, '#2a1c14', 1.2, 9.3, -28.36); k.box(.6, .1, .05, '#2a1c14', 1.45, 9.25, -28.36); k.lamp(1.2, 9.3, -28, 2);
    } },

    { soil: '#c79a62', stone: '#e2bd88', palms: 0, town: ['#dcb27c', '#cda06a', '#e6c290', '#b98c5a'], tufts: .25, sun: 4.1, build(k) { // desert road: dunes, camels, wrecked truck
      strip(k, 5.4, '#5a5350', 0, -90, -.2); for (let i = 0; i < 22; i++) k.box(1.6, .03, .18, '#e6d9b4', -3 - i * 3.6, .04, 0);
      const d = []; for (let i = 0; i < 18; i++) { const r = 7 + hash(i) * 11, far = i / 18; d.push(place(-30 + hash(i * 3) * 64, -1.4, -19 - far * 36, hash(i * 5) * .8 - .4, r, 1.6 + r * .34 + far * 3, r * .42)); } k.objs.push(many(G.ball, new T.MeshStandardMaterial({ color: '#d9a568', roughness: 1 }), d, { castShadow: true }));
      for (let i = 0; i < 8; i++) { const x = -32 + i * 6, z = -12.5; k.rod([x, 0, z], [x, 5.2, z], .1, '#6d4f38'); k.rod([x, 4.7, z - .9], [x, 4.7, z + .9], .07, '#6d4f38'); for (const s of [-.8, .8]) for (let j = 0; j < 4; j++) { const y = t => 4.8 - .9 * Math.sin(t * PI); if (i < 7) k.rod([x + j * 1.5, y(j / 4), z + s], [x + (j + 1) * 1.5, y((j + 1) / 4), z + s], .018, '#2a211c'); } }
      k.sculpt(beast({ neck: 1, hump: 1, leg: 1.4 }), [place(-5.2, 0, -15.5, .2, 1.15), place(-2.4, 0, -17, 0, 1.25), place(.6, 0, -18, .1, 1.1)]);
      const x = -7.6, z = -9.6, rust = '#9a4f2c'; k.box(2, 1.5, 1.9, '#3f7f86', x - 2.3, .65, z, .2, 0, .06); k.box(3.6, .2, 2, rust, x + .5, .75, z, .2, 0, .06); for (const s of [-1, 1]) k.box(3.6, .7, .1, rust, x + .5 + s * .2, .9, z + s, .2, 0, .06); for (const [a, b] of [[-2.2, 1], [1.4, .7], [-2, -1.1], [1.7, -1.3]]) k.L.push([G.cyl, '#211d1b', place(x + a, .42, z + b, .2, .45, .3, .45, PI / 2)]);
    } },

    { soil: '#8d9291', stone: '#bfc4c2', palms: 0, tufts: .15, town: ['#8fa0a6', '#75878e', '#a9b4b6', '#66777f'], build(k, ci) { // harbour: gantry cranes, containers, a ship
      water(k, -21, ci, '#17414f'); k.box(120, .5, 1.2, '#a7a69e', 0, 0, -20.2); for (let i = 0; i < 16; i++) k.cyl(.22, .6, '#d9a32c', -26 + i * 3, .5, -20.2);
      const CC = ['#c8452e', '#2f7fa0', '#d99a2b', '#3f8a5c', '#d8d4c8', '#7a4f8a']; for (let i = 0; i < 19; i++) { const c = CC[Math.floor(hash(i * 5 + 2) * 6)], x = -12 + (i % 5) * 3.3 + (i > 9 ? .5 : 0), y = i < 5 ? 0 : i < 10 ? 1.25 : i < 13 ? 2.5 : 0, z = i < 13 ? -16.5 : -12.6, X0 = i < 13 ? x : -14 + (i - 13) * 2.2; if (i >= 13 && i % 2) continue; k.box(3, 1.2, 1.3, c, X0, y, z); for (let j = 0; j < 7; j++) k.box(.07, 1, .05, '#26343c', X0 - 1.2 + j * .4, y + .1, z + .66); }
      for (const [x, z, c] of [[1.5, -24, '#e07b2c'], [10, -27, '#d8482f']]) { for (const a of [-2, 2]) for (const b of [-1.6, 1.6]) k.rod([x + a, 0, z + b], [x + a * .8, 10, z + b], .22, c); k.box(5, .5, 4, c, x, 9.8, z); k.box(1, .6, 15, c, x, 10.6, z - 2); k.rod([x, 14.5, z], [x, 11, z - 9], .08, c); k.rod([x, 14.5, z], [x, 11, z + 5], .08, c); k.box(.5, 4, .5, c, x, 10.6, z); k.box(1.3, 1.2, 1.5, '#f0ead8', x, 9, z + 2); k.rod([x, 10.5, z - 6], [x, 5.5, z - 6], .04, '#222'); k.box(2.6, 1.1, 1.1, '#2f7fa0', x, 4.4, z - 6); k.lamp(x, 14.6, z, 1, [1, .25, .2]); }
      k.box(26, 4, 6, '#23323c', -1, -.6, -46); k.box(26.2, .9, 6.2, '#a8352b', -1, -.6, -46); k.box(5, 5, 5, '#ebe6d8', 8, 3.4, -46); k.cyl(1, 2.6, '#d8482f', 8, 8.4, -46); for (let i = 0; i < 14; i++) k.box(2.8, 1.4, 4, CC[i % 6], -11 + (i % 5) * 3.1, 3.4 + Math.floor(i / 5) * 1.4, -46); for (let i = 0; i < 5; i++) k.win(.5, .5, 6.2 + i * .9, 7, -43.4);
    } },

    { soil: '#7f7672', stone: '#b4adb4', palms: 0, town: ['#8f8690', '#7c7480', '#a39aa0', '#6c6672'], sun: 3, fit: .66, dx: -2, build(k) { // citadel on its hill
      k.ball(1, '#6f6a5e', 5, -2, -38, 7.5, 21, 14); const s = '#a59c9e', d = '#8b8388';
      const tower = (x, y, z, r, h, c = s) => { k.cyl(r * 1.08, h, c, x, y, z, r); k.cyl(r * 1.22, .9, d, x, y + h, z); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; k.box(.55, .8, .55, c, x + Math.cos(a) * r * 1.1, y + h + .9, z + Math.sin(a) * r * 1.1, -a); } k.win(.35, 1, x, y + h * .65, z + r * 1.07); };
      k.box(17, 5, 1.6, s, 5, 3, -30.5); k.teeth(-2.6, 13.2, 8, -30.2, s, .8); k.box(2.8, 3, .3, '#2c2226', 5, 3.2, -29.7); k.vault(1.4, .3, '#2c2226', 5, 6.2, -29.7); for (let i = 0; i < 5; i++) k.box(.1, 3.8, .1, '#6b6f76', 4 + i * .5, 3.2, -29.5);
      tower(-3.6, 1.5, -30, 1.9, 7.5); tower(13.6, 1.5, -30, 1.9, 7.5); tower(2.4, 3, -30, 1.15, 6.8); tower(7.6, 3, -30, 1.15, 6.8); k.box(7, 9, 6, d, 5.5, 4.5, -38); k.teeth(2.4, 8.8, 13.5, -35.2, d, .8); tower(1.6, 4, -37, 1.6, 10.5);
      flag(k, 1.6, 15.4, -37, 3, '#b3202c'); flag(k, -3.6, 9.9, -30, 2.6, '#b3202c'); flag(k, 13.6, 9.9, -30, 2.6, '#b3202c');
      for (const x of [2.9, 7.1]) k.fires.push([x, 6.4, -28.6, .6]);
      const c = []; for (let i = 0; i < 16; i++) c.push(place(-18 + hash(i) * 22, 0, -13 - hash(i * 3) * 10, 0, .7 + hash(i * 7) * .5)); k.objs.push(trees(cypress(), c));
    } },

    { soil: '#6f5848', stone: '#b98f74', palms: 0, tufts: .2, town: ['#8f6a52', '#7a5944', '#a07a60', '#6a4c3a'], sun: 3.2, build(k) { // oil fields: derricks, pump jacks, flares
      for (const [x, z, h] of [[1.5, -27, 13], [10, -34, 15], [-5, -38, 12]]) { lattice(k, x, z, h, 1.9, '#3a3230', .09); k.box(1.4, .5, 1.4, '#c8452e', x, h, z); k.box(4.4, .9, 4.4, '#57483c', x, 0, z); k.lamp(x, h + .8, z, 1.1, [1, .25, .15]); }
      for (const [x, z, h] of [[6, -24, 8.5], [-2.5, -33, 9.5]]) { k.cyl(.2, h, '#5f564e', x, 0, z); k.cyl(.32, .6, '#2a2422', x, h, z); k.fires.push([x, h + .8, z, 2.1]); }
      for (const [x, z] of [[-2.5, -20], [9, -25.5], [13.5, -29]]) { k.cyl(2.3, 3, '#d8d0c0', x, 0, z); k.cyl(2.4, .25, '#b3342a', x, 2.1, z); k.cyl(2.36, .2, '#8f887c', x, 3, z); }
      for (const z of [-11.2, -11.9]) { k.lie(.24, 60, z < -11.5 ? '#c8952c' : '#8a8078', -6, .75, z); } for (let i = 0; i < 12; i++) k.box(.3, .7, 1.4, '#57483c', -34 + i * 5, 0, -11.5);
      for (const [x, z, o] of [[-7, -14.5, 0], [-1.6, -15.5, 2]]) { // rocking beam
        k.rod([x - .7, 0, z + .5], [x, 2.7, z], .12, '#d89a2c'); k.rod([x + .7, 0, z + .5], [x, 2.7, z], .12, '#d89a2c'); k.rod([x - .7, 0, z - .5], [x, 2.7, z], .12, '#d89a2c'); k.rod([x + .7, 0, z - .5], [x, 2.7, z], .12, '#d89a2c'); k.box(1.1, 1, 1, '#3a3230', x + 2, 0, z);
        const m = new T.Mesh(merge([G.box, '#e0a530', place(.1, 0, 0, 0, 4, .3, .32)], [G.box, '#c8452e', place(-2, -.2, 0, 0, .5, 1.2, .4)], [G.box, '#3a3230', place(1.9, -.2, 0, 0, .5, .8, .7)]), lit()); m.position.set(x, 2.85, z); m.castShadow = true; k.objs.push(m); k.ticks.push(now => { m.rotation.z = Math.sin(now / 700 + o) * .26; });
      }
    } },

    { soil: '#85898c', stone: '#c3c8cc', palms: 0, tufts: .3, town: ['#a9b2ba', '#8d98a2', '#c0c7cc', '#78848f'], build(k) { // airport: airliner, hangars, control tower
      strip(k, 8, '#4b4f55', -19.5, -80, 80); for (let i = 0; i < 16; i++) { k.box(2.4, .03, .3, '#ece8dc', -32 + i * 5, .05, -19.5); for (const z of [-15.2, -23.8]) { k.cyl(.12, .25, '#ddd', -32 + i * 5, 0, z); if (i > 2 && i < 12) k.lamp(-32 + i * 5, .35, z, .7, z > -20 ? [.4, .7, 1] : [1, .75, .3]); } }
      const x = -1.2, z = -19.5, w = '#eef1f3', t = '#1f7f8c'; k.lie(1.05, 9.5, w, x, 2.1, z); k.ball(1.05, w, x - 4.75, 2.1, z, 1, 1.7); k.L.push([new T.ConeGeometry(1, 1, 18), w, new T.Matrix4().compose(V(x + 6.2, 2.25, z), new T.Quaternion().setFromAxisAngle(V(0, 0, 1), -PI / 2), V(1.03, 3, 1.03))]); k.lie(1.07, 2.6, t, x + 3.3, 2.1, z);
      for (const s of [1, -1]) { k.box(2, .16, 6, '#d3d9dd', x + .7, 1.7, z + s * 3.6, s * .42); k.lie(.5, 1.6, t, x - .1, 1.15, z + s * 2.8); k.box(1.1, .12, 2.1, '#d3d9dd', x + 6.4, 2.6, z + s * 1.2, s * .4); k.cyl(.3, .7, '#23262b', x + .8, .1, z + s * .7); } k.box(1.9, 2.8, .2, t, x + 6.2, 2.9, z, 0, 0, .35); k.cyl(.25, .7, '#23262b', x - 4, .1, z); for (let i = 0; i < 11; i++) k.ball(.13, '#23343f', x - 3.2 + i * .62, 2.45, z + 1); k.box(.6, .4, 1.3, '#23343f', x - 5.6, 2.5, z);
      for (const [hx, c] of [[12, '#93a3ad'], [19, '#7f909b']]) { k.vault(3.1, 9, c, hx, 0, -33, 4.6); k.box(4.4, 3.2, .2, '#39444d', hx, 0, -28.45); }
      k.cyl(1.1, 11, '#d5d9da', 4.6, 0, -32, .85); k.cyl(1.4, 1, '#a4adb3', 4.6, 10.6, -32, 2.3); k.cyl(2.3, 1.5, '#2c4a5a', 4.6, 11.6, -32, 2.6); k.cyl(2.8, .35, '#e8ebec', 4.6, 13.1, -32); k.rod([4.6, 13.4, -32], [4.6, 16, -32], .07, '#c8452e'); k.lamp(4.6, 16, -32, 1.3, [1, .25, .2]); for (let i = -2; i < 3; i++) k.win(.6, .7, 4.6 + i * .8, 12.3, -32 + Math.sqrt(6.3 - (i * .8) ** 2) + .05);
    } },

    { soil: '#84897c', stone: '#c2c6c8', palms: 0, town: ['#8c8076', '#766b62', '#a3968a', '#645a52'], sun: 3.3, snow: 1, build(k) { // mountain: snowy peaks, pines
      for (const [x, z, r, h, o] of [[0, -62, 13, 13.5, 1], [17, -66, 17, 17, 2], [-17, -66, 14, 12, 3], [9, -52, 9, 7.5, 4], [38, -60, 17, 15, 5]]) {
        const g = new T.ConeGeometry(r, h, 22, 12).toNonIndexed(), p = g.attributes.position, C0 = [], a = new T.Color('#6f7683'), b = new T.Color('#eef4fa'), key = (x, y, z) => hash(Math.round(x * 3) * 3.1 + Math.round(y * 3) * 7.7 + Math.round(z * 3) * 5.3 + o);
        for (let i = 0; i < p.count; i++) { const X0 = p.getX(i), Y = p.getY(i), Z0 = p.getZ(i), j = .8 + key(X0, Y, Z0) * .42; p.setXYZ(i, X0 * j, Y + (key(Z0, Y, X0) - .5) * 1.5, Z0 * j); }
        for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / h + .5, c = y > .5 + (hash(i + o) - .5) * .3 ? b : a; for (let j = 0; j < 3; j++) C0.push(c.r, c.g, c.b); }
        g.setAttribute('color', new T.Float32BufferAttribute(C0, 3)); g.computeVertexNormals(); const m = new T.Mesh(g, lit({ flatShading: true })); m.position.set(x, h / 2 - 1, z); k.objs.push(m);
      }
      const t = []; for (let i = 0; i < 80; i++) { const z = i < 8 ? 10.5 + hash(i * 5) * 4 : -11 - hash(i * 3) * 24, x = -32 + hash(i) * 60; if (i < 8 && x > -17 || x > -2 && x < 5 && z > -18) continue; t.push(place(x, 0, z, hash(i * 9) * 6, .8 + hash(i * 7) * .9)); } k.objs.push(trees(pine(), t));
      for (let i = 0; i < 22; i++) k.ball(1, '#e4ecf2', -32 + hash(i * 3) * 31, 0, (hash(i * 5) - .5) * 40, .05, .7 + hash(i) * 1.6, .5 + hash(i * 7));
      k.box(4.2, 2.2, 3, '#7a5538', 1.5, 0, -21); for (const s of [1, -1]) k.box(4.8, .2, 2.4, '#e8eff5', 1.5, 2.75, -21 + s * .95, 0, s * .72); k.box(.7, 1.6, .7, '#7f858c', 2.6, 2.8, -21.6); k.steam.push([2.6, 4.8, -21.6, .5]); k.win(.7, .7, .8, 1.3, -19.46); k.win(.7, .7, 2.3, 1.3, -19.46); k.lamp(1.5, 1.3, -19, 2);
    } },

    { soil: '#7d7672', stone: '#bfa99c', palms: .25, town: ['#a0776a', '#8a6458', '#b68d7c', '#75544c'], build(k, ci) { // suspension bridge over the river
      water(k, -13, ci, '#26343f'); const z = -27, D = 4.6, red = '#b8452f', cable = x => x < -7 ? 13 + (x + 7) * .55 : x > 11 ? 13 - (x - 11) * .55 : 5.6 + 7.4 * ((x - 2) / 9) ** 2;
      k.box(100, .5, 3.4, '#4a4650', 2, D, z); for (const s of [1.6, -1.6]) k.box(100, .5, .14, red, 2, D + .5, z + s);
      for (const x of [-7, 11]) { for (const s of [1.6, -1.6]) k.box(.9, 14, .7, red, x, -.3, z + s); for (const y of [8.2, 11, 13]) k.box(.7, .6, 3.6, red, x, y, z); k.box(2.2, 2, 5.4, '#8b8580', x, -.4, z); k.lamp(x, 14.2, z, 1.3, [1, .3, .2]); }
      for (const s of [1.6, -1.6]) for (let x = -22; x < 26; x += 1.2) { k.rod([x, cable(x), z + s], [x + 1.2, cable(x + 1.2), z + s], .1, red); if (cable(x) > D + 1) k.rod([x, cable(x), z + s], [x, D + .6, z + s], .03, '#d8b0a0'); }
      for (let x = -20; x < 24; x += 3) { k.rod([x, D + .5, z + 1.5], [x, D + 2, z + 1.5], .04, '#333'); k.lamp(x, D + 2.1, z + 1.5, .9); }
      for (let i = 0; i < 16; i++) { const h = 4 + hash(i * 3) * 8, x = -24 + i * 3.6; k.box(3, h, 3, ['#4f4654', '#5d4f58', '#463f4d'][i % 3], x, 0, -58); for (let j = 0; j < 6; j++) if (hash(i * 7 + j) > .4) k.win(.5, .6, x - .8 + (j % 2) * 1.6, 1.4 + (j >> 1) * (h / 3.4), -56.4); }
      k.ball(1, '#5a3b28', -3.5, .1, -17.5, .3, 2.6, .6); k.rod([-3.5, .3, -17.5], [-3.5, 3.6, -17.5], .06, '#4a3222');
    } },

    { soil: '#b8925f', stone: '#e0bd8a', palms: .35, town: ['#cfa46e', '#bd9160', '#deb783', '#a97f52'], sun: 4, fit: .6, dx: -2, build(k) { // spiral minaret and its long wall
      const x = 3, z = -31, c = '#cf9f63', d = '#b5854e'; k.box(8.5, 1.4, 8.5, d, x, 0, z); k.box(7.8, .4, 7.8, '#e0b880', x, 1.4, z);
      let y0 = 1.8; for (let i = 0; i < 5; i++) { const r = 3.4 - i * .58, h = 2.55 - i * .12; k.cyl(r, h, c, x, y0, z, r * .93); y0 += h; } k.cyl(.95, 1.7, c, x, y0, z, .9); k.ball(.92, d, x, y0 + 1.7, z, .55);
      const R = t => 3.95 - t * 2.75, Y = t => 1.8 + t * 11.2; for (let i = 0; i < 150; i++) { const t = i / 150, a = t * 5 * 6.283; k.box(.62, .34, .75, i % 2 ? '#e6bd82' : '#dcb174', x + Math.cos(a) * R(t), Y(t) - .2, z + Math.sin(a) * R(t), -a + PI / 2); k.box(.6, .34, .12, '#f0cc94', x + Math.cos(a) * (R(t) + .34), Y(t) + .1, z + Math.sin(a) * (R(t) + .34), -a + PI / 2); }
      for (const [a, b] of [[-24, -3.5], [9.5, 34]]) { k.box(b - a, 4.2, 1.2, c, (a + b) / 2, 0, -27); k.teeth(a, b, 4.2, -26.8, d, .7); for (let q = a; q <= b; q += 5) k.cyl(1.15, 4.8, d, q, 0, -26.4, 1); }
    } },

    { soil: '#6f7a62', stone: '#b3baa8', palms: 0, town: ['#8a9480', '#76806c', '#a0a894', '#646e5c'], sun: 3, fit: .64, dx: -1, build(k) { // power station: cooling towers, pylons, wires
      const shape = []; for (let i = 0; i <= 16; i++) { const t = i / 16; shape.push(new T.Vector2(2.5 + 1.75 * (t * 1.35 - .9) ** 2, t * 11.5)); } const tower = new T.LatheGeometry(shape, 30);
      for (const [x, z] of [[1, -31], [9.4, -35], [17, -31]]) { k.L.push([tower, '#c3c8bc', place(x, 0, z)]); k.L.push([new T.TorusGeometry(2.85, .14, 6, 30), '#b3342a', place(x, 11.4, z, 0, 1, 1, 1, PI / 2)]); k.steam.push([x, 11.8, z, 2.4]); }
      for (let i = 0; i < 6; i++) k.cyl(.62 - i * .04, 2.2, i % 2 ? '#e8e4da' : '#b8382c', -3.4, i * 2.2, -37, .6 - i * .04); k.lamp(-3.4, 13.6, -37, 1.2, [1, .25, .15]);
      const P = [[-9, -14], [-2.5, -20.5], [6, -24]]; for (const [x, z] of P) { lattice(k, x, z, 8.5, .95, '#555c55', .06, 5); for (const y of [6, 7.4]) k.rod([x - 1.8, y, z], [x + 1.8, y, z], .07, '#555c55'); }
      for (let i = 0; i < 2; i++) for (const y of [6, 7.4]) for (const s of [-1.7, 1.7]) { const [a, b] = [P[i], P[i + 1]], at = t => [a[0] + s + (b[0] - a[0]) * t, y - .9 * Math.sin(t * PI), a[1] + (b[1] - a[1]) * t]; for (let j = 0; j < 6; j++) k.rod(at(j / 6), at((j + 1) / 6), .022, '#1d211d'); }
      for (let i = 0; i < 4; i++) { const x = -6 + i * 2.7; k.box(1.7, 1.5, 1.3, '#7d8a7c', x, 0, -12.4); for (let j = 0; j < 3; j++) { k.cyl(.1, .7, '#9a4f2c', x - .5 + j * .5, 1.5, -12.4); k.ball(.1, '#bfe8ff', x - .5 + j * .5, 2.25, -12.4); } if (i % 2) k.lamp(x, 2.3, -12.3, .9, [.45, .85, 1]); }
    } },

    { soil: '#5f8a4c', stone: '#b9c2cc', palms: 0, tufts: 0, rocks: .2, town: ['#8593a3', '#6f7d8e', '#9ba8b5', '#5e6b7a'], sun: 3, hemi: 2.9, fit: .72, build(k) { // stadium at night: pitch underfoot, stands, floodlights
      for (let i = 0; i < 8; i++) if (i % 2) strip(k, 22, '#6a9a52', 0, -6 - i * 5, -1 - i * 5, .006); for (const z of [-8.8, 8.8]) strip(k, .22, '#f2f5ee', z, -70, -1, .03); for (const x of [-3, -19]) k.box(.22, .05, 17.6, '#f2f5ee', x, .02, 0);
      const ring = new T.TorusGeometry(3, .1, 4, 40); k.L.push([ring, '#f2f5ee', place(-19, .03, 0, 0, 1, 1, .4, PI / 2)]);
      const goal = (x, z) => { const w = '#f6f8f4'; for (const s of [-2, 2]) { k.rod([x + s, 0, z], [x + s, 2.2, z], .09, w); k.rod([x + s, 2.2, z], [x + s, 0, z - 1.4], .04, w); } k.rod([x - 2, 2.2, z], [x + 2, 2.2, z], .09, w); for (let i = 0; i < 9; i++) k.rod([x - 2 + i * .5, 2.2, z], [x - 2 + i * .5, 0, z - 1.4], .018, w); for (let i = 1; i < 5; i++) k.rod([x - 2, 2.2 - i * .44, z - i * .28], [x + 2, 2.2 - i * .44, z - i * .28], .018, w); }; goal(-5.2, -10.6);
      const cx = 5, cz = -35; for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283; for (let t = 0; t < 5; t++) { const rx = 12 + t * 1.25, rz = 8 + t * 1.1; if (Math.sin(a) > -.2 && t < 2) continue; k.box(rx * .155, .9, 1.2, ['#c8452e', '#e9e6dc', '#2f6fa8'][(i >> 2) % 3], cx + Math.cos(a) * rx, t * 1.15, cz + Math.sin(a) * rz, -a + PI / 2); } k.box(2.4, 6.4, .5, i % 4 === 1 ? ['#c8452e', '#e9e6dc', '#2f6fa8'][(i >> 2) % 3] : i % 2 ? '#a7b2bf' : '#8f9cab', cx + Math.cos(a) * 18, 0, cz + Math.sin(a) * 13, -a + PI / 2); k.box(2.6, .3, 4, '#dfe5ea', cx + Math.cos(a) * 16.6, 7.2, cz + Math.sin(a) * 11.8, -a + PI / 2, .12); }
      for (const [x, z] of [[-5, -22], [13, -23], [1.4, -50], [21, -46]]) { k.cyl(.32, 12, '#6f7b88', x, 0, z, .2); k.box(3.6, 2, .3, '#3a4450', x, 12, z, 0, .25); for (let i = 0; i < 8; i++) { k.W.push([G.ball, '#fffbe8', place(x - 1.3 + (i % 4) * .86, 12.5 + (i >> 2) * .9, z + .25, 0, .32, .32, .12)]); } k.lamp(x, 13, z + .6, 5, [.75, .85, 1]); }
    } },

    { soil: '#86776f', stone: '#c9b0b0', palms: 0, town: ['#a8827e', '#8f6c6c', '#bd9890', '#785a5e'], dome: 1, fit: .66, dx: -2.5, build(k) { // university: tiled gate, columns, clock tower
      const b = '#c99b7c', d = '#9c7262', tile = '#1f8f94', w = '#efe2cf', z = -29; k.box(28, 5.4, 5, b, 4, 0, z); k.box(28.6, .5, 5.6, d, 4, 5.4, z); for (let i = 0; i < 10; i++) { const x = -8.6 + i * 2.8; if (Math.abs(x - 3) < 3) continue; k.cyl(.24, 4.3, w, x, .5, z + 3.2); k.box(.75, .3, .75, w, x, 4.8, z + 3.2); k.win(1, 1.5, x + 1.4, 3.1, z + 2.55); } k.box(28, .4, 1.2, w, 4, 5.05, z + 3.2); k.box(28, .5, 2, '#b9a596', 4, 0, z + 3.3);
      k.box(6.4, 9.2, 3, b, 3, 0, z + 2.2); k.box(6.6, .5, 3.2, tile, 3, 9.2, z + 2.2); for (const x of [.4, 5.6]) k.box(.7, 8.4, .15, tile, x, .4, z + 3.75); k.box(5.9, .8, .15, tile, 3, 8, z + 3.75); k.box(3.2, 4.2, .15, '#3a2430', 3, 0, z + 3.75); k.vault(1.6, .15, '#3a2430', 3, 4.2, z + 3.75, 2.4); k.L.push([new T.TorusGeometry(1.72, .18, 6, 22, PI), w, place(3, 4.2, z + 3.8, 0, 1, 1.45, 1)]); k.lamp(3, 2.6, z + 4.2, 2.4);
      k.box(2.2, 12, 2.2, b, 11, 0, z - 2); k.box(2.7, .4, 2.7, d, 11, 12, z - 2); k.ball(1.2, tile, 11, 12.6, z - 2, 1.25); k.L.push([G.cyl, '#f6ecd2', place(11, 10.4, z - .85, 0, .85, .1, .85, PI / 2)]); k.box(.08, .6, .05, '#2a1c14', 11, 10.4, z - .78); k.box(.45, .08, .05, '#2a1c14', 11.2, 10.36, z - .78);
      strip(k, 3, '#b5a294', -12.5, -50, 0); const c = []; for (let i = 0; i < 9; i++) { c.push(place(-13 + i * 2.5, 0, -17.5, i, 1 + hash(i) * .25)); if (i % 2) { const x = -14 + i * 2.5; k.rod([x, 0, -14.8], [x, 3.2, -14.8], .07, '#2c2a30'); k.ball(.26, '#ffe2a0', x, 3.4, -14.8); k.lamp(x, 3.4, -14.8, 1.6); } } k.objs.push(trees(cypress(), c));
    } },

    { soil: '#b07f52', stone: '#d9a473', palms: .3, town: ['#b87c4e', '#a56c42', '#c98e5e', '#8f5c3a'], sun: 4, fit: .6, dx: -4, build(k) { // ziggurat
      const x = 5, z = -35, f = new T.CylinderGeometry(.9, 1, 1, 4, 1).toNonIndexed(); f.computeVertexNormals(); const tier = (r, y, h, c) => k.L.push([f, c, place(x, y + h / 2, z, PI / 4, r * 1.414, h, r * 1.414)]);
      tier(11, 0, 5.4, '#c08a58'); tier(9.95, 5.4, .3, '#e0b07a'); tier(7.2, 5.6, 3.8, '#b57e4f'); tier(6.5, 9.4, .3, '#e0b07a'); tier(4, 9.6, 2.8, '#c08a58'); k.box(3.4, 2, 3.4, '#2f7f8a', x, 12.4, z); k.box(1.1, 1.5, .1, '#2a1710', x, 12.4, z + 1.72); k.teeth(x - 1.6, x + 1.6, 14.4, z + 1.5, '#e0b07a', .45); k.fires.push([x - 2.6, 13, z + 2.6, .9], [x + 2.6, 13, z + 2.6, .9]);
      for (let i = 0; i < 26; i++) { const y = i * .22; k.box(2.6, .24 + y, .5, i % 2 ? '#dcae7a' : '#d09f6b', x, 0, z + 17.2 - i * .34); } for (let i = 0; i < 18; i++) k.box(2, .22, .5, i % 2 ? '#dcae7a' : '#d09f6b', x, 5.6 + i * .21, z + 9.2 - i * .2); for (const s of [1, -1]) k.box(.5, 1, 9, '#b57e4f', x + s * 1.6, 2.6, z + 13, 0, .57);
      for (let i = 0; i < 9; i++) for (const s of [0, 1]) k.box(.8, 5, .5, '#a8723f', x - 10 + i * 2.5, 0, z + 10.7 + s * .05, 0, -.17);
      for (const [a, b, h] of [[-5.5, -15, 3.4], [-3, -16.5, 1.8], [-8.2, -13, 2.4], [-.6, -18, 3]]) { k.cyl(.5, h, '#d9ab78', a, 0, b, .44); k.box(1.3, .35, 1.3, '#c08a58', a, 0, b); if (h > 2.9) k.box(1.2, .4, 1.2, '#e6bd8a', a, h, b); } k.lie(.46, 2.6, '#d9ab78', -10.5, .46, -11.5, .5);
    } },
  ];

  // returns what render3d needs: settings plus ready objects
  return (index, ci) => {
    const o = CITIES[index % CITIES.length], k = kit(); o.build(k, ci);
    if (k.L.length) { const m = new T.Mesh(merge(...k.L), lit()); m.castShadow = m.receiveShadow = true; k.marks.push(m); }
    if (k.W.length) k.marks.push(new T.Mesh(merge(...k.W), new T.MeshBasicMaterial({ vertexColors: true })));
    if (k.marks.length) { // fit: a city starts with a low wall and a near camera, so tall landmarks shrink towards (3, 0, -28) to stay below the buttons
      const f = o.fit || 1, g = new T.Group(); g.add(...k.marks); g.scale.setScalar(f); g.position.set(3 * (1 - f) + (o.dx || 0), 0, -28 * (1 - f)); k.objs.push(g);
      for (const q of [...k.lamps, ...k.fires, ...k.steam]) { q[0] = 3 + (q[0] - 3) * f + (o.dx || 0); q[1] *= f; q[2] = -28 + (q[2] + 28) * f; q[3] *= f; }
    }
    return { ...o, ...k };
  };
}

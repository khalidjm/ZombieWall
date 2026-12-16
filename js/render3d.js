// ===== 3D renderer. Reads S and B, never changes the rules. Replaces render/resize/tap helpers of render.js; if WebGL is missing the 2D ones stay. =====
// Rules are 2D (x: metres from the wall, y: height). Here x points to the wall (world x = -game x) and every zombie gets its own lane on z.
(() => {
  const T = THREE, stage = document.getElementById('stage'), gl = document.createElement('canvas');
  if (new URLSearchParams(location.search).has('2d')) return;
  let R;
  try { R = new T.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance' }); } catch { return; }
  gl.id = 'gl'; gl.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1'; stage.style.isolation = 'isolate'; stage.prepend(gl);
  R.shadowMap.enabled = true; R.shadowMap.type = T.BasicShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;

  // Hardware shadow filtering came out all black in iOS Safari (simulator), so read the plain depth and soften it here: 9 reads, weighted by position.
  const SH = 'shadow = step( shadowCoord.z, depth );', chunk = T.ShaderChunk.shadowmap_pars_fragment;
  console.assert(chunk.includes(SH), 'three.js changed its shadow code: shadows will have hard edges');
  T.ShaderChunk.shadowmap_pars_fragment = chunk.replace(SH, `vec2 su = shadowCoord.xy * shadowMapSize - .5, sf = fract( su ), sb = ( floor( su ) + .5 ) / shadowMapSize; shadow = 0.;
    for ( int i = -1; i < 2; i ++ ) for ( int j = -1; j < 2; j ++ ) shadow += step( shadowCoord.z, texture2D( shadowMap, sb + vec2( i, j ) / shadowMapSize ).r ) * ( i < 0 ? 1. - sf.x : i > 0 ? sf.x : 1. ) * ( j < 0 ? 1. - sf.y : j > 0 ? sf.y : 1. ) * .25;`);

  const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 1, .5, 260);
  scene.fog = new T.Fog('#e58a4c', 20, 70);
  const V = (x, y, z) => new T.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a), frac = v => v - Math.floor(v);
  const LANE = 6.2, ZS = 1.22, MS = 1.3, SUN = V(-.8, .62, -.5).normalize();

  // ---------------- light ----------------
  const hemi = new T.HemisphereLight('#c4d2ff', '#8a7360', 2.5), sun = new T.DirectionalLight('#ffd9a8', 3.6), boom = new T.PointLight('#ff9a3a', 0, 26, 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  scene.add(hemi, sun, sun.target, boom);
  const rim = { value: new T.Color('#ff9a5a') };

  // ---------------- crowds: one draw call per kind, limbs bend on the GPU ----------------
  const BEND = `
attribute vec3 aCol; attribute vec4 aMat; attribute vec3 aTint; attribute vec4 aAnim; attribute vec3 aPose; uniform vec3 uPiv[9];
vec2 turn(vec2 p, float a){ float c=cos(a), s=sin(a); return vec2(p.x*c-p.y*s, p.x*s+p.y*c); }
void bend(inout vec3 p, inout vec3 n){
  float aTurn=aPose.z;
  int b=int(aMat.x+.5); float s=sin(aAnim.x), a=0.; vec3 o=uPiv[b];
  if(b==1) a=s*aAnim.y; else if(b==2) a=-s*aAnim.y; else if(b==3) a=-aAnim.z-s*.16; else if(b==4) a=-aAnim.z*.94+s*.2; else if(b==5){ float t=-aTurn; p.xz=turn(p.xz-o.xz,-t)+o.xz; n.xz=turn(n.xz,-t); a=-aPose.x*.7+sin(aAnim.x*.5)*.06; } else if(b==8) a=aPose.y;
  if(a!=0.){ p.yz=turn(p.yz-o.yz,a)+o.yz; n.yz=turn(n.yz,a); }
  if(b==6||b==7){ float w=sin(aAnim.x*2.)*.75*(b==6?1.:-1.); p.xy=turn(p.xy-o.xy,w)+o.xy; n.xy=turn(n.xy,w); }
  if(b!=1&&b!=2){ float r=s*.09*aAnim.y; p.xy=turn(p.xy,r); n.xy=turn(n.xy,r); p.yz=turn(p.yz-vec2(.6,0.),aPose.x)+vec2(.6,0.); n.yz=turn(n.yz,aPose.x); p.y+=abs(cos(aAnim.x))*.05*aAnim.y; }
}`;
  const crowds = {};
  function crowd(name, model, cap, detail) {
    const { geo, pivots } = Models.build(model, detail), piv = { value: Array.from({ length: 9 }, (_, i) => V(...(pivots[i] || [0, 0, 0]))) };
    const at = (n, k) => { const a = new T.InstancedBufferAttribute(new Float32Array(cap * k), k); a.setUsage(T.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
    const tint = at('aTint', 3), anim = at('aAnim', 4), pose = at('aPose', 3);
    const mat = new T.MeshStandardMaterial({ roughness: .78 });
    mat.onBeforeCompile = s => {
      s.uniforms.uPiv = piv; s.uniforms.uRim = rim;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND + 'varying vec3 vC; varying vec3 vM;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal, bent=position; bend(bent,objectNormal); vC=aCol*mix(vec3(1.),aTint,aMat.y); vM=vec3(aMat.zw,aAnim.w);')
        .replace('#include <begin_vertex>', 'vec3 transformed=bent;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; varying vec3 vC; varying vec3 vM;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb=vC;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.3,vM.x);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.x*.35;')
        .replace('#include <emissivemap_fragment>', 'float edge=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); totalEmissiveRadiance+=vC*vM.y*1.6+uRim*edge*(.25+vC)*.75+vec3(1.,.82,.6)*vM.z;');
    };
    const depth = new T.MeshDepthMaterial();
    depth.onBeforeCompile = s => { s.uniforms.uPiv = piv; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND).replace('#include <begin_vertex>', 'vec3 transformed=position, bn=normal; bend(transformed,bn);'); };
    const m = new T.InstancedMesh(geo, mat, cap);
    m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0;
    scene.add(m);
    return crowds[name] = { m, tint, anim, pose, cap };
  }
  const M4 = new T.Matrix4(), Q = new T.Quaternion(), EU = new T.Euler(0, 0, 0, 'YXZ'), P3 = V(0, 0, 0), S3 = V(1, 1, 1);
  // pitch tips the character forward, roll sideways
  function put(c, x, y, z, yaw, pitch, roll, s, col, phase, amp, reach, flash, lean, aim, turn) {
    const i = c.m.count; if (i >= c.cap) return; c.m.count++;
    M4.compose(P3.set(x, y, z), Q.setFromEuler(EU.set(pitch, yaw, roll)), S3.set(s, s, s)); M4.toArray(c.m.instanceMatrix.array, i * 16);
    c.tint.array.set(col, i * 3); c.anim.array.set([phase, amp, reach, flash], i * 4); c.pose.array.set([lean, aim || 0, turn || 0], i * 3);
  }
  const rgb = h => { const c = new T.Color(h); return [c.r, c.g, c.b]; };
  const CAP = { walk: 300, run: 160, heavy: 90, jumper: 90, armor: 90, gas: 90, screamer: 90, kami: 60, crow: 80, giant: 8 };
  const zCrowd = t => crowds[t] || crowd(t, Models.Z[t](), CAP[t], t === 'giant' ? 1 : 1.5);
  const sCrowd = t => crowds['s_' + t] || crowd('s_' + t, Models.soldier(t), 8, 1.2);
  const bodies = crowd('low', Models.Z.low(), 170, 2.6), bags = crowd('bag', Models.sandbag(), 90, 1), boxes = crowd('crate', Models.crate(), 1, 1);
  bodies.m.castShadow = false;
  const CLOTH = ['#5f6f8c', '#8c5b43', '#4f7a68', '#8a7a4c', '#74506e', '#a04a3a'].map(rgb), CL = { giant: rgb('#7a2f2a'), heavy: rgb('#5d5690'), run: rgb('#c2703a'), jumper: rgb('#3f8296'), armor: rgb('#5c6570'), gas: rgb('#a8893a'), screamer: rgb('#9a4a86'), kami: rgb('#5a5a40') }, WHITE = [1, 1, 1];

  // ---------------- soft glows, smoke and shot trails ----------------
  function quads(cap, add, trail) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, k) => { const a = new T.InstancedBufferAttribute(new Float32Array(cap * k), k); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    const a = mk('iA', 4), b = mk('iB', 4), c = mk('iC', 4);
    const m = new T.InstancedMesh(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : 1,
      vertexShader: 'attribute vec4 iA,iB,iC; varying vec2 u; varying vec4 c; varying float s; void main(){ u=position.xy; c=iC; s=iB.w; ' + (trail
        ? 'vec4 p=viewMatrix*vec4(iA.xyz,1.), q=viewMatrix*vec4(iB.xyz,1.); vec2 d=normalize(q.xy/-q.z-p.xy/-p.z+1e-5); vec4 v=mix(p,q,position.x*.5+.5); v.xy+=vec2(-d.y,d.x)*position.y*iA.w; gl_Position=projectionMatrix*v; }'
        : 'vec4 v=viewMatrix*vec4(iA.xyz,1.); v.xy+=position.xy*iA.w; gl_Position=projectionMatrix*v; }'),
      fragmentShader: 'varying vec2 u; varying vec4 c; varying float s; void main(){ ' + (trail ? 'float a=pow(1.-abs(u.y),2.)*smoothstep(-1.,.6,u.x);' : add ? 'float r=length(u); float a=pow(max(0.,1.-r),2.);'
        : 'float r=length(u)+.16*sin(u.x*5.+s)*sin(u.y*6.+s*1.7)+.08*sin(u.x*11.+s*3.)*sin(u.y*9.-s); float a=smoothstep(1.,.35,r);') + ` gl_FragColor=vec4(c.rgb${add ? '' : '*(.78+.3*u.y)'},a*c.a); }`,
    }), cap);
    const id = new T.Matrix4(); for (let i = 0; i < cap; i++) m.setMatrixAt(i, id);
    m.frustumCulled = false; m.count = 0; m.renderOrder = add ? 3 : 2; scene.add(m);
    return { m, a, b, c, cap };
  }
  const glows = quads(700, true), smokes = quads(300, false), trails = quads(220, true, true);
  function dab(q, x, y, z, r, c, a, seed = 0) { const i = q.m.count; if (i >= q.cap) return; q.m.count++; q.a.array.set([x, y, z, r], i * 4); q.b.array[i * 4 + 3] = seed; q.c.array.set([c[0], c[1], c[2], a], i * 4); }
  function trail(p, q, r, c, a) { const i = trails.m.count; if (i >= trails.cap) return; trails.m.count++; trails.a.array.set([p.x, p.y, p.z, r], i * 4); trails.b.array.set([q.x, q.y, q.z, 0], i * 4); trails.c.array.set([...c, a], i * 4); }
  const parts = []; // sparks, smoke puffs, dust
  function puff(o) { if (parts.length < 420) parts.push({ t: 0, life: .6, vx: 0, vy: 0, vz: 0, g: 0, s0: .2, s1: .6, a: 1, seed: Math.random() * 9, ...o }); }
  const FIRE = [1, .55, .16], HOT = [1, .9, .6], SMOKE = [.27, .23, .22], DUST = [.72, .55, .38], GORE = [.36, .45, .16], SPARK = [.5, .9, 1];
  function explode(x, y, z, r) {
    for (let i = 0; i < 9; i++) { const a = rnd(0, 6.3), v = rnd(.5, 1) * r * 2; puff({ x, y: y + .4, z, vx: Math.cos(a) * v, vy: rnd(.5, 2.6), vz: Math.sin(a) * v, c: i % 3 ? FIRE : HOT, s0: r * .4, s1: r * .8, life: rnd(.18, .4), a: .65, add: 1 }); }
    for (let i = 0; i < 6; i++) puff({ x: x + rnd(-.4, .4) * r, y: y + .4, z: z + rnd(-.4, .4) * r, vx: rnd(-.6, .6), vy: rnd(.8, 2), vz: rnd(-.6, .6), c: SMOKE, s0: r * .4, s1: r * 1, life: rnd(.6, 1.2), a: .6 });
    for (let i = 0; i < 9; i++) { const a = rnd(0, 6.3); puff({ x, y: y + .3, z, vx: Math.cos(a) * rnd(2, 6), vy: rnd(3, 8), vz: Math.sin(a) * rnd(2, 6), g: 14, c: HOT, s0: .12, s1: .04, life: rnd(.4, .8), add: 1 }); }
    boom.position.set(x, y + 1.5, z); boom.intensity = Math.max(boom.intensity, 60 * r);
  }

  // ---------------- scenery ----------------
  const merge = (...list) => { // [geometry, colour, matrix?] joined into one mesh with baked colours
    const P = [], N = [], C = [];
    for (const [g0, col, m] of list) { const g = g0.index ? g0.toNonIndexed() : g0.clone(); if (m) g.applyMatrix4(m); if (!g.attributes.normal) g.computeVertexNormals(); for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v); const c = rgb(col); for (let i = 0; i < g.attributes.position.count; i++) C.push(...c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); return g;
  };
  const place = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(sx, sy, sz));
  const lit = (o = {}) => new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, ...o });
  function many(geo, mat, list, o = {}) { const m = new T.InstancedMesh(geo, mat, list.length); list.forEach((t, i) => m.setMatrixAt(i, t)); Object.assign(m, { receiveShadow: true, frustumCulled: false, ...o }); return m; }

  function palmGeo() {
    const list = [], pt = k => V(.9 * k * k, 6.2 * k, 0);
    for (let i = 0; i < 11; i++) { const a = pt(i / 11), b = pt((i + 1) / 11), m = new T.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()), V(1, 1, 1)); list.push([new T.CylinderGeometry(.25 - i * .009, .17 - i * .006, .6, 7), i % 2 ? '#8a6a48' : '#755739', m]); }
    const top = pt(1), P = [];
    for (let f = 0; f < 20; f++) { // a drooping rib with pointed leaflets on both sides
      const a = f * 2.4, up = 1.15 - f * .075, L = 2.9 - f * .02, at = k => { const r = L * k * Math.cos(up * .6), y = L * (Math.sin(up) * k - .95 * k * k); return V(top.x + Math.cos(a) * r, top.y + .1 + y, Math.sin(a) * r); }, side = V(-Math.sin(a), 0, Math.cos(a));
      for (let i = 1; i < 13; i++) { const k = i / 13, p = at(k - .05), q = at(k + .035), w = .62 * Math.sin(Math.PI * Math.min(1, k * .85 + .12)); for (const s of [1, -1]) { const e = at(Math.min(1.08, k + .13)).addScaledVector(side, s * w); e.y -= w * .42; s > 0 ? P.push(...p, ...e, ...q) : P.push(...p, ...q, ...e); } }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); list.push([g, '#5f8a3a']);
    for (let i = 0; i < 5; i++) list.push([new T.IcosahedronGeometry(.26, 1), '#b5622a', place(top.x + Math.cos(i * 1.26) * .35, top.y - .35, Math.sin(i * 1.26) * .35, 0, 1, 1.5, 1)]);
    return merge(...list);
  }
  function groundTex() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#c9c0b4'; g.fillRect(0, 0, 512, 512);
    const wrap = (x, y, r, f) => { for (const a of [0, -512, 512]) for (const b of [0, -512, 512]) if (x + a > -r && x + a < 512 + r && y + b > -r && y + b < 512 + r) f(x + a, y + b); };
    for (let i = 0; i < 420; i++) { const r = 12 + hash(i * 3) * 46, d = hash(i * 7) > .5; wrap(hash(i) * 512, hash(i + 900) * 512, r, (x, y) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, d ? '#fff4e020' : '#3a2c2024'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }); }
    for (let i = 0; i < 1500; i++) { g.fillStyle = hash(i * 5) > .5 ? '#ffffff2c' : '#2a1d1238'; const r = .6 + hash(i * 2) * 1.8; g.beginPath(); g.ellipse(hash(i * 11) * 512, hash(i * 13) * 512, r * 1.5, r, hash(i) * 3, 0, 7); g.fill(); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(16, 16); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const sky = new T.Mesh(new T.SphereGeometry(200, 32, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() }, sun: { value: V(.3, .085, -1).normalize() } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a,b,sun; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); } float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(b,a,smoothstep(0.,.55,y)); float s=max(dot(v,sun),0.); c=mix(c,vec3(1.,.84,.6),pow(s,24.)*.55+pow(s,260.)*.4); c=mix(c,vec3(1.,.95,.8),smoothstep(.9984,.9988,s));
float k=n(vec2(atan(v.x,-v.z)*5.,y*38.))*.6+n(vec2(atan(v.x,-v.z)*13.,y*90.))*.4; c=mix(c,b*1.12+.08,smoothstep(.52,.8,k)*smoothstep(.02,.12,y)*smoothstep(.6,.2,y)*.6); gl_FragColor=vec4(c,1.); }`,
  }));
  sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);

  const cityOf = makeCities({ place, merge, lit, many, hash });
  const wallMats = [new T.MeshStandardMaterial({ roughness: .95 }), lit(), lit({ roughness: .7 })]; // kept between walls: a new material stalls the frame
  let land = null, landKey = '', wall = null, wallKey = '', place3 = null;
  const groundT = groundTex(), palm = palmGeo(), drop = g => g && (scene.remove(g), g.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && o.geometry !== palm) o.geometry.dispose(); if (o.material && !wallMats.includes(o.material)) o.material.dispose(); }));
  function buildLand(ci, c) {
    drop(land); land = new T.Group(); scene.add(land);
    const city = place3 = cityOf((c - 1) % CITY_BASE.length, ci); if (city.objs.length) land.add(...city.objs);
    const h = (i, k) => hash(i * k + c), s0 = new T.Color(ci.sky[0]), s1 = new T.Color(ci.sky[1]), srgb = (u, col) => u.value.copy(col).convertLinearToSRGB();
    srgb(sky.material.uniforms.a, s0); srgb(sky.material.uniforms.b, s1); scene.fog.color.copy(s1).lerp(s0, .12); rim.value.copy(s1).lerp(new T.Color('#ffb070'), .4);
    sun.color.set('#ffdcb0').lerp(s1, .16); hemi.color.copy(s0).lerp(new T.Color('#bccbff'), .8); sun.intensity = city.sun || 3.6; hemi.intensity = city.hemi || 2.5; hemi.groundColor.set(city.soil).lerp(new T.Color('#a08c78'), .7);
    const soil = new T.Color(city.soil);
    const floor = new T.Mesh(new T.PlaneGeometry(260, 260, 1, 1).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: groundT, color: soil.clone().multiplyScalar(1.25), roughness: 1 })); floor.receiveShadow = true; land.add(floor);
    for (let L = 0; L < 3; L++) { // far ridges, paler with distance
      const P = [], rr = 125 - L * 25; for (let i = 0; i < 80; i++) { const a = i / 79 * 6.283, b = (i + 1) / 79 * 6.283, y = t => 3 + (3 - L) * 2.6 * (.5 + .3 * Math.sin(t * 7 + L * 2 + c) + .2 * Math.sin(t * 17 + L * 5)); const p = (t, v) => [Math.cos(t) * rr, v, Math.sin(t) * rr]; P.push(...p(a, -1), ...p(b, -1), ...p(b, y(b)), ...p(a, -1), ...p(b, y(b)), ...p(a, y(a))); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); land.add(new T.Mesh(g, new T.MeshBasicMaterial({ color: s1.clone().lerp(s0, .2 + L * .2), side: T.DoubleSide, fog: false })));
    }
    const palms = []; // open in the middle: the horde walks there
    for (let i = 0; i < 46; i++) { const x = -34 + h(i, 3.1) * 62, z = i < 5 ? 9.5 + h(i, 7.3) * 5 : -9.5 - h(i, 5.7) * 44, k = .85 + h(i, 9.1) * .6; if (h(i, 1.3) > city.palms || i < 5 && x > -17 || x > -2 && x < 5 || city.objs.length && z < -9 && x > -7 && x < 12) continue; palms.push(place(x, -.1, z, h(i, 2.3) * 6.3, k)); }
    if (palms.length) land.add(many(palm, lit({ side: T.DoubleSide }), palms, { castShadow: true }));
    const rock = new T.IcosahedronGeometry(1, 1), rp = rock.attributes.position; for (let i = 0; i < rp.count; i++) { const k = .8 + .35 * hash(Math.round(rp.getX(i) * 50) + Math.round(rp.getY(i) * 70) * 3 + Math.round(rp.getZ(i) * 90)); rp.setXYZ(i, rp.getX(i) * k, rp.getY(i) * k * .7, rp.getZ(i) * k); } rock.computeVertexNormals();
    const rocks = []; for (let i = 0; i < 70 * (city.rocks ?? 1); i++) { const s = .08 + h(i, 4.7) ** 3 * .7, z = (h(i, 6.1) - .5) * 44; rocks.push(place(-1 - h(i, 2.9) * 30, 0, s > .3 && Math.abs(z) < 8 ? z * 3 : z, h(i, 8) * 6, s * 1.3, s, s)); }
    land.add(many(rock, new T.MeshStandardMaterial({ color: soil.clone().lerp(new T.Color('#b9a58c'), .5), roughness: 1, flatShading: true }), rocks, { castShadow: true }));
    const bl = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .1 + hash(i) * .12, y = .28 + hash(i * 3) * .3; bl.push(Math.cos(a) * .05 - .03, 0, Math.sin(a) * .05, Math.cos(a) * .05 + .03, 0, Math.sin(a) * .05, Math.cos(a) * r * 2, y, Math.sin(a) * r * 2); }
    const tuft = new T.BufferGeometry(); tuft.setAttribute('position', new T.Float32BufferAttribute(bl, 3)); tuft.setAttribute('normal', new T.Float32BufferAttribute(bl.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    const tufts = []; for (let i = 0; i < 420 * (city.tufts ?? 1); i++) tufts.push(place(-.6 - h(i, 3.3) ** .8 * 34, 0, (h(i, 5.9) - .5) * 46, h(i, 7) * 6, .7 + h(i, 1.7) * .9));
    if (tufts.length) land.add(many(tuft, new T.MeshStandardMaterial({ color: new T.Color('#8a9a48').lerp(soil, .35), side: T.DoubleSide, roughness: 1 }), tufts));
    // broken timber barricades the horde walks between
    const beam = new T.BoxGeometry(.2, 2.3, .2), cross = merge([beam, '#7a5230', place(0, .75, 0, 0, 1, 1, 1, .85)], [beam, '#8f6238', place(0, .75, 0, 0, 1, 1, 1, -.85)], [beam, '#69462a', place(0, .72, 0, 0, 1, 1, 1, 0, 1.57)], [new T.TorusGeometry(.2, .045, 5, 9), '#b8a070', place(0, .75, 0, 1.57)]);
    land.add(many(cross, lit(), [[-9, -6.8, .4], [-13.5, 6.9, 1], [-6.5, 7.3, -.3], [-17, -7.6, .9], [-12, -8.4, 2]].map(([x, z, r]) => place(x, 0, z, r, 1)), { castShadow: true }));
    // the town we defend: flat roofs, lit windows, in some cities a turquoise dome and its minaret
    const town = [], box = new T.BoxGeometry(1, 1, 1), win = [];
    for (let i = 0; i < 30; i++) { const w = 3 + h(i, 2.1) * 3, t = 2.6 + h(i, 3.7) * 4.2, x = 8 + (i % 5) * 6.2 + h(i, 9), z = -14 + Math.floor(i / 5) * 5.6 + h(i, 4) * 2, col = city.town[i % 4]; town.push([box, col, place(x, t / 2, z, 0, w, t, w)], [box, '#' + new T.Color(col).multiplyScalar(.55).getHexString(), place(x, t + .12, z, 0, w + .25, .3, w + .25)]); for (let k = 0; k < 3; k++) if (h(i, 11 + k) > .35) win.push([box, '#ffcf7a', place(x - w / 2 - .02, t * .55, z - w * .3 + k * w * .3, 0, .06, .7, .42)]); }
    if (city.dome) town.push([new T.CylinderGeometry(2.6, 2.8, 3.4, 24), '#d8b588', place(15, 1.7, -19)], [new T.SphereGeometry(2.7, 28, 16, 0, 7, 0, 1.75), '#2fa8a0', place(15, 3.9, -19, 0, 1, 1.15, 1)], [new T.ConeGeometry(.12, 1.2, 8), '#e8b84a', place(15, 7.5, -19)],
      [new T.CylinderGeometry(.62, .8, 12, 14), '#d8b588', place(10.5, 6, -19)], [new T.CylinderGeometry(1.05, .75, .7, 14), '#b98d62', place(10.5, 10, -19)], [new T.CylinderGeometry(.5, .55, 2.4, 14), '#d8b588', place(10.5, 12.4, -19)], [new T.SphereGeometry(.62, 16, 12), '#2fa8a0', place(10.5, 14, -19, 0, 1, 1.3, 1)]);
    const tm = new T.Mesh(merge(...town), lit()); tm.castShadow = tm.receiveShadow = true; land.add(tm, new T.Mesh(merge(...win), new T.MeshBasicMaterial({ vertexColors: true })));
  }
  const stone = Sculpt.mesh([{ res: .2, k: .02, p: [Sculpt.X([0, 0, 0], [.42, .36, .76], .13, '#ffffff')] }]);
  const MERLON = [], STONE = new T.Color();
  function buildWall() {
    STONE.set(place3.stone || '#d4b48a'); const top = Math.max(STONE.r, STONE.g, STONE.b) * .92; STONE.multiplyScalar(1 / top); STONE.r /= 1.06; STONE.b *= 1.25;
    drop(wall); wall = new T.Group(); scene.add(wall);
    const H = B.H, list = [], cols = [], dmg = B.wallDmg > 0, add = (x, y, z, sx, sy, sz, v, ry = 0) => { list.push(place(x, y, z, ry, sx, sy, sz)); cols.push(new T.Color(v > .82 ? '#d9c19a' : v < .2 ? '#a08a6c' : v < .5 ? '#b99f7a' : '#c8ae86').multiply(STONE)); };
    const rows = Math.max(1, Math.round(H / .74)), rh = H / rows;
    for (let r = 0; r < rows; r++) for (let i = -9; i <= 9; i++) { const v = hash(r * 31 + i * 7 + 99); if (dmg && r > rows - 4 && hash(r * 13 + i * 5 + 60) > .72 && Math.abs(i) < 6) continue; add(.42 - hash(r * 17 + i * 3 + 70) * .09, rh * (r + .5), (i + (r % 2) * .5) * 1.56, 1, rh / .74, 1, v); }
    MERLON.length = 0;
    for (let i = -10; i <= 10; i++) { const z = i * 1.36; if (!i || dmg && hash(i + 40) > .6) continue; // the gun stands in the middle gap
      if (i % 2) MERLON.push([.34, H + .02, z, i]); else add(.34, H + .34, z, .72, .95, .62, hash(i + 77)); }
    if (dmg) for (let i = 0; i < 16; i++) add(-.3 - hash(i) * 2, .12, (hash(i * 3) - .5) * 12, .45, .5, .4, hash(i * 9), hash(i * 2) * 6);
    for (const s of [-1, 1]) for (let r = 0; r < rows + 4; r++) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + (r % 2) * .39; add(1.5 + Math.cos(a) * 1.75, rh * (r + .5), s * 14.2 + Math.sin(a) * 1.75, 1, rh / .74, .95, hash(r * 11 + i * 5 + s), -a); }
    const m = many(stone, wallMats[0], list); cols.forEach((c, i) => m.setColorAt(i, c)); wall.add(m); // the plain core below casts the shadow for all of them
    // core behind the stones, and the plank walkway
    const core = new T.Mesh(merge([new T.BoxGeometry(2.9, H - .1, 29), '#4a3524', place(1.95, (H - .1) / 2, 0)], ...[-14.2, 14.2].map(z => [new T.CylinderGeometry(1.7, 1.7, H + rh * 4 - .1, 10), '#4a3524', place(1.5, (H + rh * 4) / 2, z)]), ...Array.from({ length: 36 }, (_, i) => [new T.BoxGeometry(2.8, .1, .72), ['#9a6d42', '#8a5f38', '#a97a4c'][i % 3], place(2.1, H - .03, -14 + i * .8)])), wallMats[1]);
    core.castShadow = core.receiveShadow = true; wall.add(core);
    const arms = [], iron = '#4a4e55'; // wall weapons that the player owns
    if (wwLv(S, 'stakes')) for (let i = 0; i < 18; i++) arms.push([new T.ConeGeometry(.11, 1.7, 7), i % 2 ? '#b98a55' : '#9a6d42', place(-.75, .75, -7 + i * .82, 0, 1, 1, 1, 0, 1)]);
    if (wwLv(S, 'tar')) arms.push([new T.CylinderGeometry(.55, .42, .8, 12), '#2b2523', place(.3, H + .75, 5.2)], [new T.BoxGeometry(.12, Math.min(3, H * .5), .5), '#17120f', place(-.02, H - Math.min(3, H * .5) / 2, 5.2)]);
    if (wwLv(S, 'catapult')) arms.push([new T.BoxGeometry(1.4, .22, 1), '#7a5230', place(2.4, H + .2, -7.5)], [new T.BoxGeometry(2.3, .16, .16), '#9a6d42', place(2.3, H + 1, -7.5, 0, 1, 1, 1, 0, -.6)], [new T.SphereGeometry(.3, 10, 8), '#8a8078', place(1.4, H + 1.7, -7.5)]);
    if (wwLv(S, 'bell')) arms.push([new T.BoxGeometry(.14, 2.2, .14), '#7a5230', place(2.8, H + 1.1, 6.6)], [new T.BoxGeometry(.14, 2.2, .14), '#7a5230', place(2.8, H + 1.1, 7.8)], [new T.BoxGeometry(.2, .16, 1.5), '#7a5230', place(2.8, H + 2.2, 7.2)], [new T.SphereGeometry(.42, 14, 10, 0, 7, 0, 1.7), '#e8b23a', place(2.8, H + 1.75, 7.2, 0, 1, 1.2, 1)]);
    for (const z of [-11, 11]) arms.push([new T.CylinderGeometry(.06, .07, 1.5, 8), iron, place(.35, H + .75, z)], [new T.CylinderGeometry(.34, .2, .34, 10), iron, place(.35, H + 1.55, z)]); // fire bowls
    const am = new T.Mesh(merge(...arms), wallMats[2]); am.castShadow = true; wall.add(am);
  }

  // ---------------- the mound of climbers ----------------
  // a: 0 foot .. 1 top, l: -1..1 across. Everything on the mound, living or not, uses this one surface.
  const span = a => LANE * (1 - .5 * a) * Math.min(1, .55 + B.h / 9);
  const moundY = (a, l) => B.h * a * (1 - .96 * l * l);
  const MA = 13, ML = 18, mGeo = new T.BufferGeometry(), mPos = new Float32Array(MA * ML * 3), mIdx = [];
  for (let i = 0; i < MA - 1; i++) for (let j = 0; j < ML - 1; j++) { const a = i * ML + j; mIdx.push(a, a + 1, a + ML, a + 1, a + ML + 1, a + ML); }
  mGeo.setAttribute('position', new T.BufferAttribute(mPos, 3).setUsage(T.DynamicDrawUsage)); mGeo.setIndex(mIdx);
  const mound = new T.Mesh(mGeo, new T.MeshStandardMaterial({ color: '#6b6a4a', roughness: 1, side: T.DoubleSide })); mound.frustumCulled = false; mound.receiveShadow = mound.castShadow = true; scene.add(mound);
  function drawMound() {
    mound.visible = B.h > .25; if (!mound.visible) return;
    for (let i = 0; i < MA; i++) for (let j = 0; j < ML; j++) { const a = i / (MA - 1), e = j / (ML - 1) * 2 - 1, l = Math.max(-1, Math.min(1, e * 1.15)), k = (i * ML + j) * 3, out = Math.abs(e) > .93; mPos[k] = -B.toe * (1 - a); mPos[k + 1] = out ? -.1 : moundY(a, l) - .22 + .16 * Math.sin(i * 2.1 + j * 3.7); mPos[k + 2] = l * span(a) * (out ? 1.12 : 1); }
    mGeo.attributes.position.needsUpdate = true; mGeo.computeVertexNormals();
    for (let i = 0, n = Math.min(160, B.h * 24 | 0); i < n; i++) { const a = hash(i * 3.1), l = (hash(i * 5.3 + 1) * 2 - 1) * .95, f = hash(i * 7.7); put(bodies, -B.toe * (1 - a), moundY(a, l) - .12 + f * .1, l * span(a), hash(i * 2.2) * 6.3, f < .5 ? 1.35 : -1.35, (f - .5) * 1.4, 1.15, CLOTH[i % 6], f * 6, .7, f * 2.6, 0, (f - .5) * .6); }
  }

  // ---------------- zombies ----------------
  const seen = new Map(), gone = [], fallen = []; let frame = 0, last = null;
  const laneOf = z => z.boss ? 0 : ZT[z.t].giant ? (frac(z.j * 7.31) - .5) * .7 : frac(z.j * 7.31) * 2 - 1;
  function drawZombies(dt) {
    frame++; gone.length = 0;
    for (const z of B.Z) {
      let p = seen.get(z); const zt = ZT[z.t], l = laneOf(z), gx = zx(B, z), a = z.st ? z.a : 0, bare = z.st === 1 && (z.wh || 0) > B.h * z.a + .05;
      const spread = bare ? span(.4) : z.st ? span(a) : lerp(span(0), LANE, Math.min(1, Math.max(0, (z.x - B.toe) / 5)));
      const tx = bare ? -.28 : -gx - (zt.giant && z.st ? 1.1 : 0), ty = zt.air ? z.fy + .6 : bare ? z.wh : z.st ? (zt.giant ? 0 : moundY(a, l)) : 0, tz = l * spread + (z.st ? 0 : Math.sin(z.ph * .23 + z.j * 9) * .25);
      if (!p) seen.set(z, p = { x: tx, y: ty, z: tz, born: 0 });
      const k = Math.min(1, dt * 9); p.x = tx; p.y = lerp(p.y, ty, k); p.z = lerp(p.z, tz, k); p.f = frame; p.bare = bare; p.l = l;
      const s = ZS * zt.sz, col = CL[z.t] || CLOTH[Math.floor(z.j * 6)], fl = z.fl > 0 ? .035 : 0, c = zCrowd(z.t), yaw = Math.PI / 2 - .34 - l * .2 + Math.sin(z.j * 40) * .16, look = .25 + .35 * Math.sin(z.j * 70);
      p.s = s; p.yaw = yaw;
      if (zt.air) { put(c, p.x, p.y + Math.sin(z.ph) * .15, p.z, yaw, 0, 0, s * 1.5, WHITE, z.ph, 1, 0, fl, 0); continue; }
      const hitNow = zt.giant && z.st === 1 && z.sm < .9; // both fists up before the blow
      if (bare) put(c, p.x, p.y, p.z, Math.PI / 2 - .2, 0, Math.sin(z.ph * 3) * .12, s, col, z.ph * 3, .55, 2.75 + Math.sin(z.ph * 3) * .25, fl, .06, 0, look);
      else if (z.st === 1 && !zt.giant) put(c, p.x, p.y, p.z, yaw, B.toe > .3 ? .375 : 0, Math.sin(z.ph * 1.7 + z.j * 6) * .14, s, col, z.ph * 2.2 + z.j * 6, .75, 2.1 + Math.sin(z.ph + z.j * 9) * .55, fl, .12, 0, look);
      else { const run = z.t === 'run' || z.t === 'kami'; put(c, p.x, p.y, p.z, yaw, 0, 0, s, col, z.ph, zt.giant ? .45 : run ? .85 : .55, hitNow ? 2.9 : zt.giant ? .35 : run ? 1.1 + Math.sin(z.ph) * .5 : 1.25 + z.j * .35, fl, hitNow ? -.18 : run ? .34 : .16 + z.j * .1, 0, look); }
      if (z.net > 0) dab(smokes, p.x, p.y + .9, p.z, .9, [.86, .78, .58], .4, z.j);
      if (z.t === 'kami') dab(glows, p.x, p.y + 1.1, p.z, .7, [1, .2, .1], .5 + .5 * Math.sin(performance.now() / 90));
      if (zt.giant && Math.abs(Math.sin(z.ph)) > .97 && z.st === 0 && dt) for (let i = 0; i < 2; i++) puff({ x: p.x + rnd(-.5, .5), y: .2, z: p.z + rnd(-.6, .6), vx: rnd(-1, 1), vy: .6, vz: rnd(-1, 1), c: DUST, s0: .3, s1: 1.1, a: .4, life: .8 });
    }
    for (const [z, p] of seen) if (p.f !== frame) { // gone this frame: shot down, blown up, or over the wall
      seen.delete(z); gone.push([z, p]);
      if (z.t === 'kami' && z.hp > 0 || fallen.length > 70) continue;
      const over = z.hp > 0, big = ZT[z.t].giant, f = { z, t: 0, x: p.x, y: p.y, zz: p.z, s: p.s, yaw: p.yaw, pitch: 0, roll: 0, over, big, vx: over ? 3.4 : big ? 0 : rnd(-3.2, -.8), vy: over ? 4.6 : big ? 0 : rnd(1.5, 4), vz: over ? 0 : rnd(-1.2, 1.2), w: over ? 2 : big ? -.5 : rnd(-6, -3), r: rnd(-2, 2) };
      fallen.push(f);
      if (!over) for (let i = 0; i < (big ? 16 : 4); i++) puff({ x: p.x, y: p.y + p.s * .9, z: p.z, vx: rnd(-2, 1), vy: rnd(1, 4), vz: rnd(-2, 2), g: 12, c: GORE, s0: .13 * p.s, s1: .05, life: .5, a: .9 });
    }
    for (let i = fallen.length - 1; i >= 0; i--) {
      const f = fallen[i], end = f.big ? 2.6 : f.over ? .9 : 1.5; f.t += dt;
      if (f.t > end) { fallen.splice(i, 1); continue; }
      const gx = -f.x, floor = f.over && f.x > 0 ? B.H * .0 - 9 : gx < B.toe && gx > 0 ? moundY(1 - gx / B.toe, 0) * .8 : 0;
      if (f.big) { f.pitch = Math.max(-1.5, f.pitch - dt * (.4 - f.pitch * 2.6)); if (f.pitch === -1.5 && !f.down) { f.down = 1; shake = Math.max(shake, 9); for (let k = 0; k < 14; k++) puff({ x: f.x - rnd(0, 3.5), y: .2, z: f.zz + rnd(-1.5, 1.5), vx: rnd(-2, 2), vy: rnd(.5, 1.6), vz: rnd(-2, 2), c: DUST, s0: .5, s1: 1.8, a: .55, life: 1.1 }); } }
      else { f.vy -= 13 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.zz += f.vz * dt; f.pitch += f.w * dt; f.roll += f.r * dt * .4; if (f.y < floor + .1 && f.vy < 0) { f.y = floor + .1; f.vx *= .3; f.vz *= .3; f.vy = 0; f.r = 0; f.w = 0; f.pitch = lerp(f.pitch, f.over ? 1.5 : -1.5, Math.min(1, dt * 14)); } }
      const sink = Math.max(0, f.t - end + .45) * 1.6;
      put(zCrowd(f.z.t), f.x, f.y - sink, f.zz, f.yaw, f.pitch, f.roll, f.s, CL[f.z.t] || CLOTH[Math.floor(f.z.j * 6)], f.z.ph, .6, f.over ? 2.4 : 1.6 + Math.sin(f.t * 9) * .5, Math.max(0, .05 - f.t), -.1);
    }
  }
  function lane(x, y) { // shots and blasts only know x and height: borrow the lane of the zombie they hit
    let best = 0, d = 1.2; for (const [z, p] of [...gone, ...seen]) { const e = Math.abs(p.x + x) + Math.abs(zy(B, z) - y) * .7; if (e < d) { d = e; best = p.z; } } return best;
  }

  // ---------------- army ----------------
  const men3 = {}; // slot -> soldiers with their place, aim and recoil
  function drawArmy3(now, dt) {
    const L = []; S.slots.forEach((sl, k) => { men3[k] = men3[k] || []; if (sl) for (let i = 0; i < men(sl.l); i++) L.push([k, i, sl.t]); });
    if (S.cmd) { men3[-2] = men3[-2] || []; L.splice(L.length >> 1, 0, [-2, 0, 'cmd']); }
    const n = L.length, gap = Math.min(1.5, 15 / n);
    L.forEach(([k, i, t], c) => {
      const q = men3[k][i] = men3[k][i] || { yaw: 0, pitch: 0, kick: 0 }, big = k === -2, s = MS * (big ? 1.15 : 1);
      q.x = 1.22 + (c % 2 && n > 5 ? .95 : 0); q.y = B.H + .02; q.z = (c - (n - 1) / 2) * gap; q.s = s; q.t = t;
      q.kick = Math.max(0, q.kick - dt * 9); if (!((q.rest = (q.rest || 0) + dt) < 1.2)) { q.ty = Math.sin(now / 1700 + c) * .25; q.tp = .12; }
      q.yaw = lerp(q.yaw, q.ty || 0, Math.min(1, dt * 14)); q.pitch = lerp(q.pitch, q.tp || 0, Math.min(1, dt * 14));
      const stun = B.stun[k] > 0, f = -1; // faces the field
      put(sCrowd(t), q.x + q.kick * .07, q.y, q.z, f * Math.PI / 2 + q.yaw, 0, stun ? Math.sin(now / 90) * .12 : 0, s, big ? WHITE : rgb(UT[t].c), now / 420 + c, .02, 0, 0, stun ? .45 : .05 - q.kick * .07, stun ? .5 : q.pitch - q.kick * .05);
      if (stun) for (let a = 0; a < 3; a++) dab(glows, q.x + Math.cos(now / 200 + a * 2.1) * .4, q.y + 2.2, q.z + Math.sin(now / 200 + a * 2.1) * .4, .18, [1, .85, .3], 1);
    });
    for (const [x, y, z, i] of MERLON) { put(bags, x, y, z, Math.PI / 2 + hash(i) * .2 - .1, 0, 0, 1.3, WHITE, 0, 0, 0, 0, 0); put(bags, x, y + .33, z, Math.PI / 2 + hash(i + 5) * .4 - .2, 0, 0, 1.15, [.93, .93, .93], 0, 0, 0, 0, 0); }
  }
  const tipOf = q => V(q.x - Math.cos(q.yaw) * 1.15 * q.s, q.y + .97 * q.s - Math.sin(q.pitch) * .9 * q.s, q.z + Math.sin(q.yaw) * 1.15 * q.s);
  function aimAt(k, p) { // turns one soldier of the slot and returns the muzzle
    const list = men3[k]; if (!list || !list.length) return V(1, B.H + 2, 0);
    const live = k === -2 ? 1 : S.slots[k] ? men(S.slots[k].l) : 1, q = list[Math.floor(Math.random() * Math.min(live, list.length))], dx = q.x - p.x, dy = q.y + 1.2 - p.y, dz = p.z - q.z;
    q.ty = Math.atan2(dz, dx); q.tp = Math.max(-.6, Math.min(1.15, Math.atan2(dy, Math.hypot(dx, dz)))); q.yaw = lerp(q.yaw, q.ty, .7); q.pitch = lerp(q.pitch, q.tp, .7); q.kick = 1; q.rest = 0;
    return tipOf(q);
  }

  // ---------------- the wall gun ----------------
  // Built along +z, the side lookAt turns to the target. It hangs on the trunnion at the top of the tripod.
  const gun = new T.Group(), gunTop = new T.Group(), gunTo = V(-9, 1, 0), gunNow = gunTo.clone(), GY3 = .95, GLEN = 2.15;
  const steel = '#3d434b', dark = '#23272c', olive = '#8a9658', brass = '#d9a441', along = (r0, r1, l, z, c, y = 0, n = 14) => [new T.CylinderGeometry(r1, r0, l, n), c, place(0, y, z, 0, 1, 1, 1, Math.PI / 2)];
  const iron3 = lit({ roughness: .45, metalness: .35 }), hotMat = lit({ roughness: .4, metalness: .35, emissive: '#ff3a0a', emissiveIntensity: 0 });
  const legs = new T.Mesh(merge(...[[-.5, 0], [.5, .55], [.5, -.55]].map(([x, z]) => [new T.CylinderGeometry(.06, .075, 1.15, 8), steel, new T.Matrix4().compose(V(x / 2, .46, z / 2), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), V(-x, .95, -z).normalize()), V(1, 1, 1))]), [new T.CylinderGeometry(.17, .2, .16, 14), dark, place(0, .86, 0)]), iron3);
  const body = new T.Mesh(merge(
    [new T.BoxGeometry(.3, .34, .95), olive, place(0, .08, -.25)], [new T.BoxGeometry(.2, .07, .8), dark, place(0, .28, -.25)], along(.1, .1, .16, -.78, dark, .08),
    ...[-.13, .13].map(x => [new T.CylinderGeometry(.035, .035, .34, 8), dark, place(x, .06, -.9)]), // the two grips
    ...[-1, 1].map(s => [new T.BoxGeometry(.5, .78, .05), olive, place(s * .4, .2, .26, s * .38)]), [new T.BoxGeometry(.34, .2, .05), olive, place(0, -.1, .34)], // shield with a slit for the barrel
    [new T.BoxGeometry(.3, .36, .46), '#75804a', place(.36, -.08, -.28)], ...Array.from({ length: 6 }, (_, i) => [new T.CylinderGeometry(.03, .03, .22, 6), brass, place(.32 - i * .04, .13 + Math.sin(i / 5 * 3.1) * .07, -.28, 0, 1, 1, 1, Math.PI / 2)]),
    [new T.TorusGeometry(.12, .018, 6, 18), dark, place(0, .46, -.05)], [new T.BoxGeometry(.02, .2, .02), dark, place(0, .38, -.05)]), iron3);
  const barrel = new T.Mesh(merge(along(.1, .1, 1, .68, steel, .08), ...Array.from({ length: 7 }, (_, i) => along(.135, .135, .045, .3 + i * .14, dark, .08)), along(.06, .055, .95, 1.5, steel, .08), along(.1, .085, .22, GLEN - .12, dark, .08)), hotMat);
  body.castShadow = barrel.castShadow = legs.castShadow = true; gunTop.add(body, barrel); gunTop.position.y = GY3; gun.add(legs, gunTop); gun.scale.setScalar(1.12); scene.add(gun);
  const muzzle3 = V(0, 0, 0); let gunKick = 0;
  function drawGun(dt) {
    const a = B.aim, p = a && a.z && seen.get(a.z);
    if (p) gunTo.set(p.x, p.y + p.s * .95, p.z); else if (a) gunTo.copy(a.p || gunTo);
    gunNow.lerp(gunTo, Math.min(1, dt * 22)); gunKick = Math.max(0, gunKick - dt * 12);
    gun.position.set(.32, B.H, 0); gun.updateMatrixWorld(); gunTop.lookAt(gunNow); barrel.position.z = -gunKick * .1;
    gun.updateMatrixWorld(true); muzzle3.set(0, .08, GLEN).applyMatrix4(gunTop.matrixWorld);
    hotMat.emissiveIntensity = B.gunHeat ** 4 * 1.2;
    if (B.gunJam && dt && Math.random() < dt * 30) puff({ x: muzzle3.x + rnd(0, 1), y: muzzle3.y + .1, z: muzzle3.z, vx: rnd(-.2, .2), vy: rnd(.8, 1.6), c: [.8, .8, .8], s0: .1, s1: .5, life: .8, a: .45 });
  }
  function gunShot() { // recoil and a brass case flying out
    gunKick = 1; shake = Math.max(shake, 1.2);
    puff({ x: gun.position.x, y: B.H + GY3 + .2, z: .3, vx: rnd(.5, 1.5), vy: rnd(1.5, 2.6), vz: rnd(.8, 1.8), g: 12, c: [1, .75, .3], s0: .06, s1: .06, life: .6 });
  }

  // ---------------- shots, blasts, skills ----------------
  const cash3 = [];
  const CT = { gun: [1, .72, .25], pierce: [1, .97, .9], chain: SPARK, net: [.85, .75, .5], cmd: [1, .4, .35], drone: [.5, .85, 1] };
  const arc = (a, b, k, h) => V(lerp(a.x, b.x, k), lerp(a.y, b.y, k) + Math.sin(k * Math.PI) * h, lerp(a.z, b.z, k));
  const dronePos = now => V(-4 - Math.sin(now / 700) * 2, B.H + 4.4 + Math.sin(now / 300) * .2, Math.cos(now / 900) * 3);
  function flame(x, y, z, r, a = 1) { dab(glows, x, y, z, r, FIRE, .75 * a); dab(glows, x, y + r * .3, z, r * .5, HOT, .7 * a); }
  function drawFx3(dt, now) {
    for (let i = B.tr.length - 1; i >= 0; i--) {
      const t = B.tr[i];
      if (!t.p && t.kind === 'gun') { t.q = gunNow.clone(); t.near = gunTop.getWorldPosition(V(0, 0, 0)).distanceTo(t.q) < GLEN * 1.12; t.p = t.near ? t.q : muzzle3.clone(); if (!t.hit) { t.q.x += rnd(-.3, .3); t.q.z += rnd(-.3, .3); } t.fresh = 1; gunShot(); }
      if (!t.p) { const z = lane(t.x, t.y); t.q = V(-t.x, t.y + .9, z); t.p = t.kind === 'drone' ? dronePos(now) : aimAt(t.k, t.q); t.fresh = 1; }
      t.t += dt; if (t.t > .1) { B.tr.splice(i, 1); continue; }
      const fade = 1 - t.t / .1;
      if (t.kind !== 'drone') { dab(glows, t.p.x, t.p.y, t.p.z, .85, t.kind === 'chain' ? SPARK : FIRE, fade); dab(glows, t.p.x, t.p.y, t.p.z, .34, HOT, fade); }
      if (t.fresh) { t.fresh = 0; if (t.kind === 'cone') { const n = t.snd === 'cone' ? 5 : 3; for (let k = 0; k < n; k++) { const d = t.q.clone().sub(t.p), v = rnd(2.4, 3.4); puff({ x: t.p.x, y: t.p.y, z: t.p.z, vx: d.x * v, vy: d.y * v, vz: d.z * v + rnd(-1, 1), c: FIRE, s0: .16, s1: .75, life: .34, a: .6, add: 1 }); } } else if (t.kind !== 'splash') puff({ x: t.q.x, y: t.q.y, z: t.q.z, vy: 1, c: t.hit === false ? DUST : GORE, s0: .12, s1: .4, life: .22, a: .7 }); }
      if (t.near || t.kind === 'splash' || t.kind === 'cone' && t.snd === 'cone') continue;
      const far = t.p.clone().lerp(t.q, Math.min(1, .35 + t.t * 9)), from = t.p.clone().lerp(t.q, Math.max(0, t.t * 9 - .25));
      trail(from, far, t.kind === 'pierce' || t.kind === 'gun' ? .09 : .055, CT[t.kind] || [1, .85, .45], t.kind === 'pierce' ? .95 * fade + .1 : .9);
    }
    for (const sh of B.shells) {
      const k = 1 - sh.t / sh.T; if (!sh.q3) { sh.q3 = V(-sh.x, sh.y + .3, lane(sh.x, sh.y)); sh.p3 = sh.rock ? V(2, B.H + 2, -7.5) : aimAt(sh.k, sh.q3.clone().setY(sh.q3.y + 4)); }
      const p = arc(sh.p3, sh.q3, k, sh.rocket ? .8 : 3.4);
      dab(smokes, p.x, p.y, p.z, sh.rock ? .38 : .2, sh.rock ? [.5, .44, .38] : [.14, .13, .12], 1);
      if (sh.rocket) { flame(p.x + .25, p.y, p.z, .5); if (dt) puff({ x: p.x, y: p.y, z: p.z, c: [.75, .7, .66], s0: .14, s1: .5, life: .5, a: .5 }); } else dab(glows, p.x, p.y, p.z, .4, FIRE, .5);
    }
    for (let i = B.fx.length - 1; i >= 0; i--) {
      const f = B.fx[i], first = f.t === 0; f.t += dt;
      const kill = () => B.fx.splice(i, 1);
      if (f.kill) { if (f.cash) cash3.push({ p: V(-f.x, f.y + 1.6, lane(f.x, f.y)), v: f.cash, t: 0 }); if (f.zt === 'gas') explode(-f.x, f.y, lane(f.x, f.y), 1.4); kill(); }
      else if (f.boom) { explode(-f.x, f.y, lane(f.x, f.y), f.r); kill(); }
      else if (f.oil) { if (dt) for (let k = 0; k < 5; k++) { const a = rnd(0, 1), l = rnd(-.9, .9); puff({ x: -B.toe * (1 - a) - .2, y: moundY(a, l) + .5, z: l * span(a), vy: rnd(.4, 1.6), c: k % 2 ? FIRE : [.95, .6, .12], s0: .5, s1: .9, life: .5, a: .7, add: 1 }); } if (f.t > 1) kill(); }
      else if (f.plane) { const x = 12 - f.t * 34, y = B.H + 6.5; for (const [dx, dz, r] of [[0, 0, .55], [.8, 0, .5], [1.6, 0, .4], [.6, 1, .42], [.6, -1, .42], [.8, 2, .34], [.8, -2, .34], [2.3, .7, .3], [2.3, -.7, .3]]) dab(smokes, x + dx, y, dz, r, [.2, .25, .32], 1); flame(x + 2.6, y, 0, .6); if (f.t > 1.6) kill(); }
      else if (f.bolt) {
        if (first || !f.q) { f.q = f.bolt.map(([x, y]) => V(-x, y + .8, lane(x, y))); f.p = f.spark ? null : V(-4, B.H + 14, -2); }
        let a = f.p || f.q[0]; for (const q of f.q) { let u = a; for (let k = 1; k < 4; k++) { const v = a.clone().lerp(q, k / 3); if (k < 3) { v.x += rnd(-.4, .4); v.y += rnd(-.4, .4); v.z += rnd(-.4, .4); } trail(u, v, f.spark ? .07 : .16, SPARK, 1 - f.t / .3); u = v; } dab(glows, q.x, q.y, q.z, f.spark ? .6 : 1.2, SPARK, 1 - f.t / .3); a = q; }
        if (f.t > .3) kill();
      } else if (f.rock) { const man = men3[f.k] && men3[f.k][0], p = arc(V(-f.x, f.y + 1, 0), man ? V(man.x, man.y + .8, man.z) : V(1, B.H, 0), Math.min(1, f.t / .5), 3); dab(smokes, p.x, p.y, p.z, .55, [.45, .38, .32], 1, 2); if (f.t > .5) { for (let k = 0; k < 8; k++) puff({ x: p.x, y: p.y, z: p.z, vx: rnd(-2, 2), vy: rnd(0, 3), vz: rnd(-2, 2), c: DUST, s0: .3, s1: 1, life: .6, a: .6 }); kill(); } }
      else kill();
    }
    if (B.fireT > 0) for (let i = 0; i < 46; i++) { const a = hash(i), y = frac(hash(i * 3) + now / 420); flame(-.4 - a * 3, y * 1.5, (hash(i * 7) - .5) * 12.5, (1 - y) * .75, Math.min(1, B.fireT) * (1 - y * .6)); }
    for (const m of B.mines) { m.z3 ??= rnd(-4, 4); dab(smokes, -m.x, .1, m.z3, .24, [.2, .22, .16], 1); if (Math.sin(now / 200 + m.x) > .3) dab(glows, -m.x, .25, m.z3, .35, [1, .2, .1], 1); }
    if (B.drone > 0) { const p = dronePos(now); dab(smokes, p.x, p.y, p.z, .3, [.35, .4, .46], 1); for (const [x, z] of [[.5, .5], [-.5, .5], [.5, -.5], [-.5, -.5]]) dab(smokes, p.x + x, p.y + .12, p.z + z, .24, [.75, .8, .85], .6, now / 30); dab(glows, p.x, p.y - .2, p.z, .5, SPARK, .8); }
    if (B.drop) { const y = B.drop.y, sw = y > 0 ? Math.sin(now / 500) * .12 : 0; put(boxes, -B.drop.x, y, 1.5, .5, 0, sw, 1, WHITE, 0, 0, 0, 0, 0); chute.visible = y > 0; chute.position.set(-B.drop.x + sw * 2, y + 3, 1.5); dab(glows, -B.drop.x, y + .5, 1.5, 1.9, [1, .8, .3], .25 + .12 * Math.sin(now / 200)); } else chute.visible = false;
    for (const z of [-11, 11]) for (let i = 0; i < 4; i++) { const k = frac(now / 620 + i / 4); flame(.35 + Math.sin(now / 200 + i) * .06, B.H + 1.75 + k * .8, z, .5 * (1 - k) + .08); }
    for (const t of place3.ticks) t(now);
    for (const [x, y, z, r, c] of place3.lamps) dab(glows, x, y, z, r, c, .75);
    for (const [x, y, z, r] of place3.fires) for (let i = 0; i < 5; i++) { const k = frac(now / 700 + i / 5 + x); flame(x + Math.sin(now / 170 + i * 2) * .1 * r, y + k * r * 1.3, z, r * .8 * (1 - k) + .1); }
    for (const [x, y, z, r] of place3.steam) for (let i = 0; i < 7; i++) { const k = frac(now / 7000 + i / 7); dab(smokes, x + k * r * 1.6, y + k * r * 2.6, z, r * (.55 + k * 1.1), [.93, .91, .9], .5 * (1 - k) * Math.min(1, k * 8), i * 2 + x); }
    if (place3.snow) for (let i = 0; i < 110; i++) { const k = frac(now / 6500 + hash(i)); dab(glows, -22 + hash(i * 3) * 26 + Math.sin(now / 900 + i), (1 - k) * (B.H + 7), (hash(i * 7) - .5) * 24, .07, [1, 1, 1], .9); }
    else for (let i = 0; i < 26; i++) { const k = frac(now / 14000 + hash(i)); dab(glows, -22 * hash(i * 3) + k * 4, .6 + hash(i * 5) * 5 + Math.sin(now / 900 + i) * .4, (hash(i * 7) - .5) * 16, .05, [1, .75, .4], Math.sin(k * Math.PI) * .9); } // dust in the light
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.t += dt; if (p.t >= p.life) { parts.splice(i, 1); continue; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y = Math.max(.03, p.y + p.vy * dt); p.z += p.vz * dt; const k = p.t / p.life;
      dab(p.add ? glows : smokes, p.x, p.y, p.z, lerp(p.s0, p.s1, k), p.c, p.a * (1 - k), p.seed);
    }
    boom.intensity *= Math.exp(-dt * 9);
  }
  const chute = new T.Mesh(merge([new T.SphereGeometry(1.5, 16, 6, 0, 7, 0, 1.2), '#f0e4cc'], ...[0, 1.57, 3.14, 4.71].map(a => [new T.CylinderGeometry(.02, .02, 2.4, 4), '#d8ccb0', place(Math.cos(a) * .85, -.75, Math.sin(a) * .85, 0, 1, 1, 1, Math.sin(a) * .5, -Math.cos(a) * .5)])), lit({ side: T.DoubleSide })); chute.visible = false; scene.add(chute);

  // ---------------- camera ----------------
  const AZ = .42, EL = .27, view = { d: 20, t: V(-4, 3, 0), zoom: 0 }; let viewKey = '', fitTo = null, w = 1, h = 1;
  const pv = V(0, 0, 0), toPx = p => { pv.copy(p).project(cam); return [(pv.x + 1) / 2 * w, (1 - pv.y) / 2 * h]; };
  function aimCam(d, t, dx = 0, dy = 0) { cam.position.set(t.x - Math.sin(AZ + dx) * Math.cos(EL + dy) * d, t.y + Math.sin(EL + dy) * d, t.z + Math.cos(AZ + dx) * Math.cos(EL + dy) * d); cam.lookAt(t); cam.updateMatrixWorld(); }
  function fitView() { // nearest distance that still shows the army, the mound and the first rows of the horde between the HUD and the sheet
    const H = B.H, t = V(-3.4, H * .5 + .3, 0), mid = (TOP + h - LAP) / 2, low = h - LAP - 14, wide = w > h * 1.25;
    cam.aspect = w / h; cam.setViewOffset(w, h, 0, h / 2 - mid, w, h); cam.updateProjectionMatrix();
    let d = 11; for (; d < 120; d += .5) { aimCam(d, t); const a = toPx(V(1.2, H + 2, 0)), b = toPx(V(-3.5, 0, LANE)), c = toPx(V(wide ? -14 : -8, 1, 0)), e = toPx(V(1.5, H, 2.5)); if (a[1] > TOP - 14 && b[1] < low && c[0] > 0 && e[0] < w) break; }
    fitTo = { d, t };
  }
  let giantT = 0, giantZ = null;
  function drawCam(dt, now) {
    const key = [B.H, w, h, TOP].join(); if (key !== viewKey) { viewKey = key; const first = !fitTo || last !== B; fitView(); if (first) { view.d = fitTo.d; view.t.copy(fitTo.t); } }
    const g = B.Z.find(z => ZT[z.t].giant && !z.met); if (g && !calm.matches) { g.met = 1; giantT = 2.4; giantZ = g; }
    const near = giantT > 0 && seen.get(giantZ); if (giantT > 0) giantT -= dt / Math.max(1, speed);
    const t = fitTo.t.clone(); let d = fitTo.d; if (near) { t.lerp(V(near.x + 1, 2.4, near.z), .22); d *= .88; }
    const k = 1 - Math.exp(-dt / Math.max(1, speed) * 2.6); view.d = lerp(view.d, d, k); view.t.lerp(t, k);
    const q = calm.matches ? 0 : 1; if (!q) shake = 0;
    aimCam(view.d, view.t, Math.sin(now / 5200) * .035 * q, Math.sin(now / 7100) * .012 * q);
    if (shake > 0) { const m = shake * .012; cam.position.x += rnd(-m, m); cam.position.y += rnd(-m, m); cam.updateMatrixWorld(); shake = Math.max(0, shake - dt * 30); }
    scene.fog.near = view.d * (B.slow > 0 ? .55 : 1.15); scene.fog.far = view.d + (B.slow > 0 ? 22 : 95);
    const r = 13 + B.H * .6, sc = sun.shadow.camera; sun.target.position.set(-5, B.H * .3, 0); sun.position.copy(sun.target.position).addScaledVector(SUN, 45); if (sc.top !== r) { sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 5; sc.far = 90; sc.updateProjectionMatrix(); }
  }

  // ---------------- text over the scene ----------------
  function drawLabels(dt, now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, Hc); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    { // how hot the gun is: a ring around the target that fills up while firing, and over the gun while it cools
      const at = B.aim && !B.gunJam ? toPx(gunNow) : B.gunHeat > 0 ? toPx(V(.3, B.H + 2.5, 0)) : null;
      if (at) { const r = B.aim && !B.gunJam ? 30 : 13, c = B.gunJam ? '#ff453a' : B.gunHeat > .7 ? '#ff9f2e' : '#fff'; ctx.lineWidth = 6; ctx.strokeStyle = '#00000070'; ctx.beginPath(); ctx.arc(at[0], at[1], r, 0, 7); ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(at[0], at[1], r, -1.57, -1.57 + 6.283 * B.gunHeat); ctx.stroke();
        if (B.gunJam) { ctx.font = '800 14px ui-rounded, system-ui'; ctx.strokeStyle = '#000000b0'; ctx.lineWidth = 3; ctx.strokeText('حامي', at[0], at[1] - 20); ctx.fillStyle = '#ff7a5a'; ctx.fillText('حامي', at[0], at[1] - 20); } }
    }
    if (!S.tut.gun && !B.aim && B.phase === 'play') { const y = toPx(V(-6, 0, 2))[1], t = 'اضغط واسحب على الزومبي حتى يرمي الرشاش'; ctx.font = '800 16px ui-rounded, system-ui'; ctx.strokeStyle = '#000000c0'; ctx.lineWidth = 4; ctx.globalAlpha = .75 + .25 * Math.sin(now / 250); ctx.strokeText(t, W / 2, y); ctx.fillStyle = '#ffdf6b'; ctx.fillText(t, W / 2, y); ctx.globalAlpha = 1; }
    if (B.focus && !B.aim) { const [x, y] = toPx(V(-B.focus.x, .1, 0)), r = 15 + 2 * Math.sin(now / 120); ctx.strokeStyle = '#ff453a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * .7, 0, 0, 7); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, r * .6, r * .28, 0, 0, 7); ctx.stroke(); }
    for (const [z, p] of seen) {
      const big = ZT[z.t].giant, at = big || z.t === 'heavy' && z.hp < z.mhp || p.bare ? toPx(V(p.x, p.y + 1.85 * p.s, p.z)) : null; if (!at) continue;
      if (big || z.t === 'heavy' && z.hp < z.mhp) { const n = big ? 54 : 24; rr(at[0] - n / 2 - 1, at[1] - 1, n + 2, big ? 8 : 6, 3, '#000000a6'); px(at[0] - n / 2, at[1], n * Math.max(0, z.hp / z.mhp), big ? 6 : 4, big ? '#ff5040' : '#f0b440'); }
      if (p.bare) { ctx.font = '900 24px ui-rounded, system-ui'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; const y = at[1] - 3 * Math.sin(now / 130); ctx.strokeText('!', at[0], y); ctx.fillStyle = '#ff453a'; ctx.fillText('!', at[0], y); }
    }
    if (cash3.length > 22) cash3.splice(0, cash3.length - 22);
    ctx.font = '800 14px ui-rounded, system-ui'; ctx.strokeStyle = '#3a2400b0'; ctx.lineWidth = 3;
    for (let i = cash3.length - 1; i >= 0; i--) { const f = cash3[i]; f.t += dt; if (f.t > .8) { cash3.splice(i, 1); continue; } const [x, y] = toPx(f.p); ctx.globalAlpha = 1 - f.t / .8; ctx.strokeText('+' + fmt(f.v), x, y - f.t * 34); ctx.fillStyle = '#ffdf6b'; ctx.fillText('+' + fmt(f.v), x, y - f.t * 34); ctx.globalAlpha = 1; }
    if (B.drop) { const [x, y] = toPx(V(-B.drop.x, B.drop.y + 1.4, 1.5)); ctx.font = '800 14px ui-rounded, system-ui'; ctx.fillStyle = '#ffd25a'; ctx.strokeText('اضغط', x, y); ctx.fillText('اضغط', x, y); }
    if (B.slow > 0) { ctx.fillStyle = `rgba(214,170,104,${.26 * Math.min(1, B.slow)})`; ctx.fillRect(0, 0, W, Hc); }
    if (B.rage > 0) { ctx.strokeStyle = `rgba(255,60,40,${.4 + .2 * Math.sin(now / 80)})`; ctx.lineWidth = 8; ctx.strokeRect(0, 0, W, Hc); }
    if (B.h >= B.H - REACH - 1 && B.phase === 'play') { ctx.fillStyle = `rgba(255,40,30,${.1 + .08 * Math.sin(now / 120)})`; ctx.fillRect(0, 0, W, Hc); }
    ctx.textAlign = 'start';
  }

  // ---------------- frame ----------------
  // Too slow for the phone: try the lightest picture for a moment. If that is faster, go one step lighter; if not (Low Power
  // Mode holds Safari at 30 fps), the picture is not the cause: put it back, and only try again when it gets slower than that.
  let ratio = Math.min(2, window.devicePixelRatio || 1), limit = 24, trial = null, prev = 0; const times = [];
  const sharpness = r => { if (r !== ratio) { ratio = r; resize(); } };
  function adapt(now) {
    const d = now - prev; prev = now; if (d > 250 || document.hidden) return;
    if (times.push(d) < 45) return;
    const ms = times.sort((a, b) => a - b)[22]; times.length = 0;
    if (ms < 20) limit = 24; // full speed again, so the old limit is gone
    if (trial) {
      const faster = ms < trial.ms * .85; sun.shadow.autoUpdate = true;
      if (!faster) limit = trial.ms * 1.25; else if (trial.ratio <= 1.1) sun.castShadow = false;
      sharpness(faster ? Math.max(1, trial.ratio - .35) : trial.ratio); trial = null;
    } else if (ms > limit && (ratio > 1.1 || sun.castShadow)) { trial = { ms, ratio }; sun.shadow.autoUpdate = false; sharpness(1); }
  }
  const all = () => [...Object.values(crowds).map(c => [c.m, [c.m.instanceMatrix, c.tint, c.anim, c.pose]]), ...[glows, smokes, trails].map(q => [q.m, [q.a, q.b, q.c]])];
  const size2d = resize;
  resize = () => { size2d(); w = W; h = Hc; if (!w || !h) return; R.setPixelRatio(ratio); R.setSize(w, h, false); };
  removeEventListener('resize', size2d); addEventListener('resize', () => resize());
  dropAt = () => { const p = toPx(V(-B.drop.x, B.drop.y + .5, 1.5)); return p; };
  const clip = new T.Matrix4();
  sight = () => { // where the left edge of the screen crosses the farthest lane, for a walker's chest and the highest crow: whatever lane it is in, it is in the picture by then
    if (!last) return 99;
    const e = clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, at = i => e[i] + e[i + 3]; // clip x = -w
    return Math.min(...[.9, 7.5].map(y => (at(4) * y - at(8) * LANE + at(12)) / at(0))) - .6;
  };
  const ray = new T.Raycaster(), plane = new T.Plane(V(0, 1, 0), 0), hitP = V(0, 0, 0);
  pickAt = (x, y) => {
    let hit = null, best = 1; // a zombie under the finger first: one up on the pile stands in front of the wall, not over ground
    for (const [z, p] of last === B ? seen : []) { if (!inView(B, z)) continue; const [a, b] = toPx(V(p.x, p.y + p.s * .9, p.z)), [, c] = toPx(V(p.x, p.y, p.z)), e = Math.hypot(a - x, b - y) / Math.max(28, Math.abs(c - b)); if (e < best) { best = e; hit = z; } }
    if (hit) return { x: zx(B, hit), y: zy(B, hit), z: hit };
    ray.setFromCamera(new T.Vector2(x / w * 2 - 1, 1 - y / h * 2), cam); const p = ray.ray.intersectPlane(plane, hitP); return p && p.x < .5 ? { x: Math.min(FIELD, Math.max(0, -p.x)), y: 0, z: null, p: p.clone() } : null;
  };
  render = dt => {
    if (!w || !h) return;
    camera(); // keeps the 2D scale current for code that reads it
    const now = performance.now(), ci = cityInfo(B.info.c); adapt(now);
    if (last !== B) { seen.clear(); fallen.length = parts.length = cash3.length = 0; giantT = 0; }
    if (landKey !== B.info.c) { landKey = B.info.c; buildLand(ci, B.info.c); }
    const wk = [B.info.c, B.H, B.wallDmg, ...Object.keys(S.ww || {}).map(k => k + wwLv(S, k))].join(); if (wk !== wallKey) { if (wallKey && dt && last === B) for (let i = 0; i < 12; i++) puff({ x: -.5, y: B.H - rnd(0, 2), z: rnd(-5, 5), vx: rnd(-2, 0), vy: rnd(-1, 2), c: DUST, s0: .4, s1: 1.6, life: 1, a: .6 }); wallKey = wk; buildWall(); }
    const L = all(); for (const [m] of L) m.count = 0;
    drawCam(dt, now); drawMound(); drawZombies(dt); drawArmy3(now, dt); drawGun(dt); drawFx3(dt, now);
    last = B;
    for (const [m, a] of all()) { m.visible = m.count > 0; if (m.count) for (const b of a) { b.clearUpdateRanges(); b.addUpdateRange(0, m.count * b.itemSize); b.needsUpdate = true; } }
    R.render(scene, cam); drawLabels(dt, now);
  };
  // sculpt the kinds not met yet one at a time, so the first giant does not freeze a battle
  (function ahead(i) { const t = Object.keys(CAP)[i]; if (t) setTimeout(() => { zCrowd(t); ahead(i + 1); }, 250); })(0);
  window.D3 = { R, cam, view, crowds, seen, fallen, get ratio() { return ratio; }, get shadows() { return sun.castShadow; } }; // for the checks
})();

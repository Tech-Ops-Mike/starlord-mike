'use strict';
/* Adventures of Starlord Mike: the six worlds. Landmarks on the horizon, terrain to fly through and debris, all made in code. */
W.land = (() => {
  const { T, V, TAU, THEMES, boxUV, rockGeo, GN, sun } = W,
    PI = Math.PI,
    v3 = (x, y, z) => new V(x, y, z),
    mixN = (a, b, t) => a + (b - a) * t,
    cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
    ss = (a, b, x) => ((x = cl((x - a) / (b - a))), x * x * (3 - 2 * x));
  let sd = 1;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647,
    rr = (a, b) => a + (b - a) * rnd(),
    h3 = (x, y, z) => ((x = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453), x - Math.floor(x));
  const n3 = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t),
      u = f(x - i), v = f(y - j), w = f(z - k), p = (a, b) => mixN(h3(i, j + a, k + b), h3(i + 1, j + a, k + b), u);
    return mixN(mixN(p(0, 0), p(1, 0), v), mixN(p(0, 1), p(1, 1), v), w);
  };

  /* ---------- what makes each map its own place ---------- */
  const DEF = [
    { name: 'Skull Shoals', sun: [0.78, 0.42, 0.36], rock: [[0.1, 0.24, 0.52, 0.14], [0.08, 0.16, 0.42, 0.14]],
      planet: { pos: [-2300, 3000, -11000], k: 1, ax: [0.3, 0.42, 0.86] }, own: 1, moons: [[[7600, 3900, -8000], 420, [0.62, 0.5, 0.62]]] },
    { name: 'Skybreak Sea', sun: [0.42, 0.15, -0.9], rock: [[0.3, 0.12, 0.58, 0.12], [0.1, 0.12, 0.55, 0.12]], floor: -380, up: 1,
      haze: [0.85, 0.4, 0.27], zen: [0.02, 0.15, 0.27], fog: 9000, planet: { pos: [-4300, 300, -10600], k: 0.95 } },
    { name: 'Shattered Forge', sun: [-0.7, 0.4, 0.45], rock: [[0.03, 0.12, 0.5, 0.12], [0.75, 0.06, 0.5, 0.12]],
      planet: { pos: [4300, 700, -10800], k: 1.1 }, own: 1 },
    { name: 'Crystal Cathedral', rock: [[0.88, 0.4, 0.6, 0.12], [0.5, 0.4, 0.58, 0.12]], planet: { pos: [3300, 1500, -10600], k: 0.8 }, own: 1 },
    { name: 'Worldtree Garden', sun: [-0.62, 0.5, 0.42], rock: [[0.33, 0.1, 0.6, 0.1], [0.92, 0.12, 0.6, 0.1]], up: 1,
      planet: { pos: [-1900, -4100, -10800], k: 1.05, ring: null } },
    { name: 'Stormglass City', sun: [-0.45, 0.4, 0.5], rock: [[0.62, 0.08, 0.5, 0.1], [0.6, 0.04, 0.55, 0.1]], floor: -430,
      haze: [0.2, 0.23, 0.37], zen: [0.018, 0.022, 0.045], fog: 5200, planet: { pos: [0, -9000, 0] }, own: 1 },
  ];
  DEF.forEach((d, i) => {
    const h = THEMES[i];
    h.name = d.name;
    h.rock = d.rock;
    if (d.sun) h.sun = d.sun;
    if (d.moons) h.moons = d.moons;
    Object.assign(h.planet, d.planet);
  });

  /* ---------- material: painted rock that can also glow, catch light on its rim, show lit windows and fade into haze ---------- */
  const time = { value: 0 }, flash = { value: 0 };
  function terra(o = {}) {
    const { glow = [0, 0, 0], rim = [0, 0, 0], win = 0, haze = null, fog = 1e9, fy = -1e9, tex = 1, ...p } = o,
      r = W.mats.rock,
      m = new T.MeshStandardMaterial({
        vertexColors: true, metalness: 0.02, roughness: 0.92,
        ...(tex ? { map: r.map, normalMap: r.normalMap, normalScale: new T.Vector2(1, 1) } : {}), ...p,
      });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { gc: { value: v3(...glow) }, rc: { value: v3(...rim) }, hz: { value: v3(...(haze || [0, 0, 0])) }, fg: { value: v3(fog, fy, win) }, tm: time });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float gl;varying float vGl;varying vec3 vWp,vOp,vOn;')
        .replace('#include <project_vertex>', `#include <project_vertex>
        vGl=gl;vOp=position;vOn=normal;vec4 wq=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;vOp*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        #endif
        vWp=(modelMatrix*wq).xyz;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGl;varying vec3 vWp,vOp,vOn;uniform vec3 gc,rc,hz,fg;uniform float tm;float hh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}')
        .replace('#include <emissivemap_fragment>', `float gk=vGl;
        if(fg.z>.5){vec2 u=vec2(abs(vOn.x)>.5?vOp.z:vOp.x,vOp.y)/vec2(fg.z,fg.z*1.25);vec2 id=floor(u),f=fract(u);float fw=clamp(fwidth(u.y)*1.6,0.,1.);
        float on=step(.66,hh(id+floor(vOn.xz*3.)*7.));gk*=mix(on*step(.2,f.x)*step(f.x,.8)*step(.3,f.y)*step(f.y,.8),.12,fw)*step(abs(vOn.y),.5);}
        totalEmissiveRadiance+=gc*gk+rc*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.6);`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        gl_FragColor.rgb=mix(hz,gl_FragColor.rgb,exp(-length(vWp-cameraPosition)/fg.x)*smoothstep(-30.,210.,vWp.y-fg.y));`);
    };
    m.customProgramCacheKey = () => 'terra' + tex;
    return m;
  }

  /* ---------- shape tools ---------- */
  /* colour every vertex: fn(position, normal) returns [r, g, b, glow] */
  function dye(g, fn) {
    const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), l = new Float32Array(p.count), a = v3(), b = v3();
    for (let i = 0; i < p.count; i++) {
      const q = fn(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i), i);
      c.set([q[0], q[1], q[2]], i * 3);
      l[i] = q[3] || 0;
    }
    g.setAttribute('color', new T.BufferAttribute(c, 3));
    g.setAttribute('gl', new T.BufferAttribute(l, 1));
    return g;
  }
  const flat = (g) => ((g = g.index ? g.toNonIndexed() : g), g.computeVertexNormals(), g),
    join = (a) => T.mergeGeometries(a.map((g) => (g.index ? g.toNonIndexed() : g).deleteAttribute('uv'))),
    M = (p, q, s = 1) => new T.Matrix4().compose(p, q || new T.Quaternion(), s.isVector3 ? s : v3(s, s, s)),
    aim = (d) => new T.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.clone().normalize());
  /* a tube along f(t) whose thickness changes: ribs, arches, vines, branches */
  function sweep(f, rad, n, m) {
    const pos = [], idx = [], N = v3(), B = v3(), D = v3(), a = v3(), b = v3();
    let up = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      f(t, a);
      f(Math.min(1, t + 0.004), b);
      D.copy(b);
      f(Math.max(0, t - 0.004), b);
      D.sub(b).normalize();
      if (!up) up = Math.abs(D.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0);
      N.copy(up).addScaledVector(D, -up.dot(D)).normalize();
      up.copy(N);
      B.crossVectors(D, N);
      for (let j = 0; j < m; j++) {
        const g = (j / m) * TAU, r = rad(t, g);
        pos.push(a.x + (N.x * Math.cos(g) + B.x * Math.sin(g)) * r, a.y + (N.y * Math.cos(g) + B.y * Math.sin(g)) * r, a.z + (N.z * Math.cos(g) + B.z * Math.sin(g)) * r);
        if (i < n) {
          const k = i * m + j, l = i * m + ((j + 1) % m);
          idx.push(k, l, k + m, l, l + m, k + m);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const ico = (d) => T.mergeVertices(new T.IcosahedronGeometry(1, d).deleteAttribute('normal').deleteAttribute('uv'));
  function lump(d, fn) {
    const g = ico(d), p = g.attributes.position, a = v3();
    for (let i = 0; i < p.count; i++) {
      fn(a.fromBufferAttribute(p, i).normalize());
      p.setXYZ(i, a.x, a.y, a.z);
    }
    g.computeVertexNormals();
    return g;
  }

  /* ---------- the skull ---------- */
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; },
    smax = (a, b, k) => -smin(-a, -b, k),
    ell = (x, y, z, a, b, c) => { const k = Math.hypot(x / a, y / b, z / c), q = Math.hypot(x / (a * a), y / (b * b), z / (c * c)); return (k * (k - 1)) / (q || 1e-6); },
    bx = (x, y, z, a, b, c, r) => { x = Math.abs(x) - a; y = Math.abs(y) - b; z = Math.abs(z) - c; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r; },
    cap = (x, y, z, a, b, r) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = cl(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - r; };
  const eyeD = (X, y, z) => ell((X - 0.29) * 0.97 + (y + 0.02) * 0.22, (y + 0.02) * 0.97 - (X - 0.29) * 0.22, z - 0.74, 0.205, 0.175, 0.36);
  function skullD(x, y, z) {
    const X = Math.abs(x);
    let d = ell(x, y - 0.28, z + 0.14, 0.77, 0.7, 0.92);
    d = smin(d, ell(x, y + 0.06, z - 0.33, 0.56, 0.42, 0.44), 0.22);
    d = smin(d, cap(X, y, z, [0.1, 0.17, 0.7], [0.46, 0.13, 0.54], 0.085), 0.12);
    d = smin(d, cap(X, y, z, [0.5, -0.2, 0.52], [0.6, -0.12, 0.02], 0.085), 0.12);
    d = smin(d, bx(x, y + 0.42, z - 0.5, 0.2, 0.16, 0.16, 0.1), 0.14);
    let j = bx(x, y + 0.86, z - 0.47, 0.2, 0.08, 0.12, 0.1);
    j = smin(j, cap(X, y, z, [0.52, -0.3, 0.02], [0.32, -0.84, 0.36], 0.1), 0.14);
    d = smin(d, j, 0.05);
    d = smax(d, -ell(X - 0.92, y - 0.02, z - 0.34, 0.26, 0.3, 0.34), 0.16);
    d = smax(d, -eyeD(X, y, z), 0.06);
    d = smax(d, -ell(X - 0.06 + (y + 0.22) * 0.25, y + 0.25, z - 0.86, 0.07, 0.13, 0.26), 0.04);
    if (z > 0.35 && y < -0.4) {
      d = smax(d, -bx(x, y + 0.7, z - 0.8, 0.34, 0.012, 0.36, 0.022), 0.02);
      const tooth = Math.abs(((((x + 0.045) % 0.09) + 0.09) % 0.09) - 0.045);
      if (y < -0.52 && y > -0.88 && X < 0.33) d += 0.026 * ss(0.02, 0, tooth) + 0.012 * ss(0.05, 0.0, Math.abs(y + 0.7));
    }
    return d;
  }
  function skullGeo(nu, nv, rough) {
    const pos = [], idx = [], o = v3(0, -0.12, 0.08), D = (x, y, z) => skullD(x, y, z) + (n3(x * 5 + 9, y * 5, z * 5) - 0.5) * 0.05 * rough + (n3(x * 17, y * 17 + 4, z * 17) - 0.5) * 0.016 * rough;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        let a = (i / nu) * TAU - PI, b = (j / nv) * PI;
        a -= 0.62 * Math.sin(a);
        const x = Math.sin(a) * Math.sin(b), y = Math.cos(b), z = Math.cos(a) * Math.sin(b);
        let t = 1.75;
        for (let k = 0; k < 64; k++) {
          const d = D(o.x + x * t, o.y + y * t, o.z + z * t);
          if (d < 0.002 || t < 0.05) break;
          t -= Math.max(0.004, d * 0.62);
        }
        pos.push(o.x + x * t, o.y + y * t, o.z + z * t);
        if (i < nu && j < nv) {
          const k = j * (nu + 1) + i, l = k + nu + 1;
          idx.push(k, l, k + 1, l, l + 1, k + 1);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return dye(g, (p, n) => {
      const X = Math.abs(p.x), eye = eyeD(X, p.y, p.z), ao = cl(0.25 + 0.75 * cl(skullD(p.x + n.x * 0.1, p.y + n.y * 0.1, p.z + n.z * 0.1) / 0.1)),
        cr = ss(0.93, 1, 1 - Math.abs(n3(p.x * 3.1, p.y * 3.1 + 7, p.z * 3.1) * 2 - 1)) * ss(0.35, 0.6, n3(p.x * 2, p.y * 2, p.z * 2 + 5)),
        st = n3(p.x * 7, p.y * 3, p.z * 7), inE = eye < 0.05 && p.z > 0.1 ? 1 - ss(0.28, 0.6, p.z) : 0, k = ao * (1 - cr * 0.75) * (0.72 + st * 0.4);
      return [1.7 * k, 1.5 * k, 1.18 * k, inE + (p.z > 0.3 && Math.hypot(p.x, p.y + 0.25) < 0.1 ? 0.25 * (1 - ss(0.45, 0.7, p.z)) : 0)];
    });
  }

  /* ---------- debris: five shapes for each map ---------- */
  const bone = (p) => { const k = 0.75 + 0.35 * n3(p.x * 6, p.y * 6, p.z * 6); return [k * 1.45, k * 1.28, k * 1.02, 0]; };
  function vertebra(lo) {
    const s = lo ? 7 : 14,
      parts = [
        sweep((t, o) => o.set(0, -0.1, mixN(-0.6, 0.6, t)), (t) => 0.5 * (1 - 0.22 * Math.sin(t * PI)) * (t < 0.02 || t > 0.98 ? 0.01 : 1), lo ? 6 : 14, s),
        sweep((t, o) => o.set(0, 0.3 + t * 0.85, -0.12 - t * 0.35), (t) => 0.2 * (1 - t * 0.55) * (t > 0.98 ? 0.1 : 1), 6, s >> 1),
      ];
    for (const x of [-1, 1]) parts.push(sweep((t, o) => o.set(x * (0.35 + t * 0.7), 0.05 + 0.25 * t, -0.1 - t * 0.3), (t) => 0.19 * (1 - t * 0.45) * (t > 0.98 ? 0.1 : 1), 6, s >> 1));
    return dye(join(parts), bone);
  }
  const knuckle = (lo) => dye(sweep((t, o) => o.set(0.12 * Math.sin(t * PI), 0, mixN(-0.98, 0.98, t)), (t, a) => {
    const e = Math.abs(t * 2 - 1);
    return (0.3 + 0.32 * ss(0.5, 0.86, e) * (1 + 0.28 * Math.cos(a * 2))) * Math.sqrt(1 - Math.max(0, (e - 0.82) / 0.18) ** 2 + 1e-4);
  }, lo ? 12 : 30, lo ? 7 : 16), bone);
  function island(lo, k) {
    const g = lump(lo ? 4 : 16, (p) => {
      const e = n3(p.x * 2.2 + k * 7, 3, p.z * 2.2) * 0.45 + 0.75;
      if (p.y > 0) { const h = Math.hypot(p.x, p.z); p.x *= e; p.z *= e; p.y = 0.16 * Math.sqrt(Math.max(0, 1 - h * h)) + 0.3 * ss(0.5, 0.85, n3(p.x * 2.4 + k, 0, p.z * 2.4)) * (1 - h); }
      else { const d = -p.y, w = (1 - d ** 1.5 * 0.86) * e, q = n3(p.x * 5 + k, p.y * 2, p.z * 5) * 0.3 + 0.85; p.x *= w * q; p.z *= w * q; p.y = -d * (0.75 + 0.5 * n3(p.x * 3, k, p.z * 3)); }
    }),
      list = [dye(g, (p, n) => {
        const top = ss(0.45, 0.75, n.y) * ss(-0.15, 0.02, p.y), b = 0.55 + 0.5 * n3(p.x * 3, p.y * 12, p.z * 3), s = n3(p.x * 9, 1, p.z * 9);
        return [mixN(0.62 * b, 0.16 + s * 0.16, top), mixN(0.45 * b, 0.42 + s * 0.2, top), mixN(0.36 * b, 0.13, top), 0];
      })];
    if (!lo) for (let i = 0; i < 16; i++) {
      const a = rr(0, TAU), r = rr(0.1, 0.62), s = rr(0.07, 0.15);
      list.push(dye(lump(2, (p) => p.multiplyScalar(s * (0.8 + 0.4 * n3(p.x * 3 + i, p.y * 3, p.z * 3))).add(v3(Math.cos(a) * r, 0.2 + s * 0.5, Math.sin(a) * r))), (p, n) => { const c = 0.6 + 0.5 * n.y; return i % 4 ? [0.14 * c, 0.46 * c, 0.2 * c, 0] : [0.95 * c, 0.42 * c, 0.42 * c, 0]; }));
    }
    return join(list);
  }
  const hexP = (r, h, r2 = r) => flat(new T.CylinderGeometry(r2, r, h, 6, 1));
  function basalt(n, R, h0, h1) {
    const L = [], c = R / n;
    for (let q = -n; q <= n; q++)
      for (let s = -n; s <= n; s++) {
        const x = c * 1.5 * q * 0.68, z = c * Math.sqrt(3) * (s + q / 2) * 0.68, d = Math.hypot(x, z) / R;
        if (d > 0.72 + rnd() * 0.18) continue;
        const t = h1 * (1 - d * d * 0.7) * rr(0.65, 1.1), b = h0 * (1 - d * 0.75) * rr(0.55, 1.25), g = hexP(c * 0.66, t + b);
        g.rotateY(PI / 6).translate(x, (t - b) / 2, z);
        const u = 0.8 + rnd() * 0.5, hot = rnd() < 0.2 ? 1 : 0;
        L.push(dye(g, (p, m) => { const k = (p.y + b) / (t + b); return [0.42 * u, 0.36 * u, 0.4 * u, (m.y < -0.5 ? 0.8 : 0) + ss(0.4, 0, k) ** 2 * 0.7 * (m.y < 0.5 ? 1 : 0) + (hot && m.y > 0.5 ? 0.3 : 0)]; }));
      }
    return join(L);
  }
  const gem = (r, h, c, g0) => {
    const g = flat(join([new T.CylinderGeometry(r, r * 0.72, h * 0.72, 6, 1).translate(0, h * 0.36, 0), new T.ConeGeometry(r, h * 0.28, 6, 1).translate(0, h * 0.86, 0)]));
    return dye(g, (p, n) => { const k = 0.8 + 0.4 * h3(Math.round(n.x * 9), Math.round(n.y * 9), Math.round(n.z * 9)); return [c[0] * k, c[1] * k, c[2] * k, g0 * ss(0.75, 0, p.y / h) ** 2]; });
  };
  const GEMS = [[0.62, 0.09, 0.4], [0.06, 0.45, 0.5], [0.3, 0.14, 0.72], [0.75, 0.36, 0.1]];
  function cluster(n) {
    const L = [], c = GEMS[(rnd() * 4) | 0];
    for (let i = 0; i < n; i++) L.push(gem(rr(0.13, 0.27), rr(0.7, 1.1), c, 1).applyMatrix4(M(v3(0, 0, 0), aim(v3(rr(-1, 1), rr(-1, 1), rr(-1, 1))))));
    return join(L);
  }
  function shroom(lo, k) {
    const a = lo ? 8 : 22,
      P = [[0.02, 0.72], [0.35, 0.68], [0.68, 0.5], [0.92, 0.22], [1, 0.02], [0.93, -0.06], [0.6, 0.02], [0.2, 0.04]].map(([x, y]) => new T.Vector2(x, y * (0.8 + k * 0.14))),
      c = [[0.95, 0.25, 0.42], [0.98, 0.55, 0.2], [0.55, 0.3, 0.95], [0.2, 0.75, 0.6], [0.95, 0.4, 0.75]][k],
      capG = flat(new T.LatheGeometry(P.reverse(), a));
    return join([
      dye(capG, (p, n) => { const u = Math.hypot(p.x, p.z), s = ss(0.62, 0.7, n3(p.x * 5 + k * 3, p.y * 5, p.z * 5)); return n.y < -0.1 ? [0.95, 0.8, 0.6, 0.9 * (1 - u * 0.6)] : [mixN(c[0], 1, s), mixN(c[1], 0.95, s), mixN(c[2], 0.8, s), s * 0.35]; }),
      dye(sweep((t, o) => o.set(0.14 * Math.sin(t * 3 + k), -1 + t * 1.1, 0.1 * Math.cos(t * 4)), (t) => mixN(0.26, 0.17, t) * (t < 0.02 ? 0.05 : 1), 8, lo ? 6 : 12), (p) => [0.85, 0.8, 0.62, 0.12 * ss(-1, 0, p.y)]),
    ]);
  }
  function wreck(k) {
    const L = [], b = (x, y, z, w, h, d, rz = 0) => L.push(dye(flat(new T.BoxGeometry(w, h, d)).applyMatrix4(M(v3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rz * 0.6, rz, rz)))), (p, n) => { const u = 0.32 + 0.12 * h3(x * 9, y * 9, z * 9); return [u * 0.8, u * 0.88, u * 1.1, Math.abs(n.y) < 0.6 && rnd() < 0.09 ? 1 : 0]; }));
    for (let y = -0.8; y < 0.8; y += 0.23) b(rr(-0.06, 0.06), y, 0, rr(0.75, 1.15) * (1 - Math.abs(y) * 0.25), 0.15, rr(0.7, 1), rr(-0.05, 0.05));
    for (let i = 0; i < 4; i++) b(i & 1 ? 0.32 : -0.32, rr(-0.1, 0.1), i & 2 ? 0.3 : -0.3, 0.1, 1.8, 0.1, rr(-0.06, 0.06));
    for (let i = 0; i < 5 + k; i++) b(rr(-0.7, 0.7), rr(-0.8, 0.8), rr(-0.6, 0.6), rr(0.05, 0.12), rr(0.4, 0.9), rr(0.05, 0.12), rr(-1.2, 1.2));
    return join(L);
  }
  const SHAPES = [
    (k, lo) => (k < 2 ? skullGeo(lo ? 26 : 84, lo ? 18 : 56, 1 + k * 1.5).scale(1.02, 1.02, 1.02) : k < 4 ? vertebra(lo) : knuckle(lo)),
    (k, lo) => island(lo, k),
    (k) => basalt(3, 1.05, 0.62 + k * 0.06, 0.62),
    (k) => cluster(9 + k * 2),
    (k, lo) => shroom(lo, k),
    (k) => wreck(k),
  ];
  const cache = [];
  /* returns the five near and five far shapes plus the material for a map */
  function debris(i) {
    if (cache[i]) return cache[i];
    const o = { near: [], far: [] };
    for (let k = 0; k < 5; k++) for (const lo of [0, 1]) {
      sd = 900 + i * 100 + k;
      (lo ? o.far : o.near).push(boxUV(SHAPES[i](k, lo), 1.1));
    }
    o.mat = rockMat(i);
    return (cache[i] = o);
  }
  const hazeOf = (i) => (DEF[i].haze ? { haze: DEF[i].haze, fog: DEF[i].fog } : {});
  const rockMat = (i, o = {}) => terra({
    ...[
      { glow: [3.2, 0.9, 0.25] }, {}, { glow: [2.6, 0.5, 0.04], roughness: 0.8 },
      { tex: 0, flatShading: true, roughness: 0.2, metalness: 0.3, glow: [0.85, 0.2, 0.95], rim: [0.42, 0.26, 0.75] },
      { color: new T.Color(2.1, 2.1, 2.1), roughness: 0.75, glow: [1.3, 1, 0.32], rim: [0.05, 0.1, 0.06] }, { roughness: 0.6, metalness: 0.4, glow: [4, 2.6, 0.9] },
    ][i], ...hazeOf(i), ...o,
  });

  /* ---------- moving surfaces ---------- */
  const SKYF = 'uniform samplerCube sky;uniform vec3 sunD,hz,zen;uniform float t,fl,fog;';
  const floorMat = (i, skyo) => new T.ShaderMaterial({
    defines: { OCT: 5 },
    uniforms: { sky: { value: skyo.cube }, sunD: { value: sun }, t: time, fl: flash, hz: { value: v3(...DEF[i].haze) }, zen: { value: v3(...DEF[i].zen) }, fog: { value: DEF[i].fog }, pc: { value: v3() }, pr: { value: 0 }, pk: { value: v3() } },
    vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: GN + SKYF + (i === 1
      ? `varying vec3 w;uniform vec3 pc,pk;uniform float pr;
      float wv(vec2 p){float a=0.,k=.5;for(int i=0;i<4;i++){a+=k*(1.-abs(vn(vec3(p,t*.5+float(i)*3.))*2.-1.));p=mat2(1.6,1.2,-1.2,1.6)*p+t*.12;k*=.48;}return a;}
      void main(){vec3 v=w-cameraPosition;float d=length(v);v/=d;vec2 p=w.xz*.011;float e=.06+d*.00006;float h=wv(p),hx=wv(p+vec2(e,0.)),hy=wv(p+vec2(0.,e));
      float a=exp(-d/2600.);vec3 n=normalize(vec3((h-hx)/e*.17*(a+.12),1.,(h-hy)/e*.17*(a+.12)));vec3 r=reflect(v,n);r.y=abs(r.y);
      vec3 c=textureCube(sky,vec3(-r.x,r.yz),2.).rgb*.6;c=mix(c,mix(hz,zen,smoothstep(0.,.42,r.y)),.8);
      vec3 oc=w-cameraPosition-pc;float b=dot(oc,r),q=b*b-dot(oc,oc)+pr*pr;if(q>0.&&b<0.){vec3 pn=normalize(oc+r*(-b-sqrt(q)));c=mix(c,pk*(.06+max(dot(pn,sunD)+.15,0.)*1.1),smoothstep(0.,pr*pr*.08,q)*.8);}
      float fr=.03+.97*pow(1.-max(dot(-v,n),0.),5.);vec3 deep=mix(vec3(.0,.05,.075),vec3(.01,.26,.25),smoothstep(.45,.95,h)*.7);
      c=mix(deep,c,fr);float s=max(dot(r,sunD),0.);c+=vec3(3.4,1.9,1.)*(pow(s,420.)*2.2+pow(s,40.)*.16);
      c+=vec3(.8,.9,.88)*smoothstep(.8,.93,h)*.4*a;
      gl_FragColor=vec4(mix(hz*.92,c,exp(-max(d-900.,0.)/fog)),1.);}`
      : `varying vec3 w;
      void main(){vec3 v=w-cameraPosition;float d=length(v);vec2 p=w.xz*.0021;vec3 q=vec3(p,t*.02);float a=fbm(q*1.3+fbm(q*2.+t*.015)*1.3),b=fbm((q+vec3(sunD.x,sunD.z,0.)*.07)*1.3+fbm(q*2.+t*.015)*1.3);
      float l=clamp((a-b)*5.+.45,0.,1.);vec3 c=mix(vec3(.028,.032,.062),vec3(.3,.33,.5),l*smoothstep(.28,.72,a));
      vec2 g=floor(p*.55+.5);float k=h31(vec3(g,floor(t*1.3)));float bl=step(.86,k)*pow(fract(-t*1.3),3.)*exp(-pow(length(p*.55-g)*2.7,2.));
      c+=vec3(1.1,1.2,2.3)*(bl*1.7+fl*.35)*smoothstep(.25,.75,a);
      gl_FragColor=vec4(mix(hz,c,exp(-d/fog)),1.);}`),
  });
  /* waterfalls and lavafalls */
  const fallMat = (c) => new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { t: time, c: { value: v3(...c) } },
    vertexShader: 'varying vec2 u;varying float k;void main(){u=uv;vec3 n=normalize(mat3(modelViewMatrix)*normal);vec4 q=modelViewMatrix*vec4(position,1.);k=abs(dot(n,normalize(q.xyz)));gl_Position=projectionMatrix*q;}',
    fragmentShader: GN.replace(/float fbm[^]*/, '') + 'varying vec2 u;varying float k;uniform float t;uniform vec3 c;void main(){float a=vn(vec3(u.x*34.,u.y*7.+t*1.5,1.))*.6+vn(vec3(u.x*80.,u.y*16.+t*2.6,5.))*.5;gl_FragColor=vec4(c*smoothstep(.3,.95,a)*k*smoothstep(0.,.25,u.y)*smoothstep(1.,.97,u.y),1.);}',
  });
  /* the sky gradient that gives a map its own air */
  const airMat = (i) => new T.ShaderMaterial({
    side: T.BackSide, blending: T.CustomBlending, depthWrite: false, depthTest: false, // drawn with the solid things, so it stays behind them
    uniforms: { hz: { value: v3(...DEF[i].haze) }, zen: { value: v3(...DEF[i].zen) }, sunD: { value: sun }, fl: flash },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 hz,zen,sunD;uniform float fl;void main(){vec3 n=normalize(d);float h=max(n.y,0.);float s=max(dot(n,sunD),0.);
    vec3 c=mix(hz,zen,1.-exp(-h*${i === 1 ? '5.5' : '3.2'}))+hz*pow(s,6.)*.7;gl_FragColor=vec4(c*(1.+fl*1.4),mix(${i === 1 ? '.9' : '1.'},${i === 1 ? '.42' : '.72'},smoothstep(.02,.65,h)));}`,
  });

  /* ---------- the icon on each horizon (moves with the camera, like the planet it replaces) ---------- */
  const R = 3300,
    ICON = [
      (g, pc, q) => {
        const m = new T.Mesh(boxUV(skullGeo([150, 260, 360][q], [100, 180, 250][q], 1), 0.42), terra({ glow: [5, 1.05, 0.16], rim: [0.1, 0.06, 0.14], normalScale: new T.Vector2(0.55, 0.55) }));
        m.scale.setScalar(R * 0.98);
        m.position.copy(pc);
        m.quaternion.setFromUnitVectors(v3(0, 0, 1), v3(0.24, -0.06, 1).normalize());
        g.add(m);
      },
      () => {},
      (g, pc, q) => {
        const mat = terra({ glow: [3.4, 0.7, 0.06] }), d = [16, 36, 56][q];
        for (const s of [1, -1]) {
          const h = lump(d, (p) => {
            const e = 0.05 * (n3(p.x * 7 + s, p.y * 7, p.z * 7) - 0.5) * 2 + 0.1 * (n3(p.x * 2.4, p.y * 2.4 + s * 4, p.z * 2.4) - 0.5) * 2, lim = 0.06 + e;
            if (p.y < lim) { const r = Math.hypot(p.x, p.z), k = Math.min(1, r / 0.98); p.y = lim - 0.34 * (1 - k * k) * (0.7 + 0.6 * n3(p.x * 5, 2, p.z * 5)); }
            else p.multiplyScalar(1 + 0.035 * (n3(p.x * 6, p.y * 6, p.z * 6) - 0.5));
          });
          dye(h, (p, n) => {
            const r = p.length(), cut = 1 - ss(0.86, 0.97, r), w = 1 - Math.abs(n3(p.x * 5, p.y * 5, p.z * 5) * 2 - 1), v = ss(0.88, 0.99, w) * ss(0.4, 0.6, n3(p.x * 2, p.y * 2 + 9, p.z * 2)), u = 0.6 + 0.7 * n3(p.x * 9, p.y * 9, p.z * 9);
            return [0.5 * u, 0.38 * u, 0.42 * u, cut * (0.12 + 0.95 * ss(0.78, 0.12, r) * (0.55 + 0.7 * n3(p.x * 8, p.y * 8, p.z * 8))) + v * 0.75 * ss(0.75, 0.1, Math.abs(p.y))];
          });
          const m = new T.Mesh(boxUV(h, 0.4), mat);
          m.scale.setScalar(R);
          m.quaternion.copy(aim(v3(0.78, 0.5, 0.37).multiplyScalar(s).addScaledVector(pc.clone().normalize(), 0.5)));
          m.position.copy(pc).addScaledVector(v3(0, 1, 0).applyQuaternion(m.quaternion), R * 0.42);
          g.add(m);
        }
        const core = new T.Mesh(lump(5, (p) => p.multiplyScalar(1 + 0.12 * n3(p.x * 4, p.y * 4, p.z * 4))), new T.MeshBasicMaterial({ color: new T.Color(4.5, 1.25, 0.18) }));
        core.scale.setScalar(R * 0.3);
        core.position.copy(pc);
        g.add(core);
        const bits = dye(rockGeo(3.3, 5), (p) => { const u = 0.7 + 0.4 * n3(p.x * 4, p.y * 4, p.z * 4); return [0.5 * u, 0.38 * u, 0.42 * u, 0.7 * ss(0.94, 1, 1 - Math.abs(n3(p.x * 3, p.y * 3, p.z * 3) * 2 - 1)) * 0.6]; }),
          I = new T.InstancedMesh(bits, mat, 70);
        for (let i = 0; i < 70; i++) {
          const a = rr(0, TAU), r = R * rr(0.25, 1.75), up = v3(-0.62, 0.78, 0.2).multiplyScalar(Math.cos(a) * r).add(v3(-0.37, -0.06, 0.93).multiplyScalar(Math.sin(a) * r * 0.5)).add(v3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(R * 0.14));
          I.setMatrixAt(i, M(up.add(pc), aim(v3(rr(-1, 1), rr(-1, 1), rr(-1, 1))), R * 0.02 + R * 0.15 * rnd() ** 4));
        }
        g.add(I);
      },
      (g, pc) => {
        const b = new T.IcosahedronGeometry(1, 2), p = b.attributes.position, a = v3();
        for (let i = 0; i < p.count; i++) {
          a.fromBufferAttribute(p, i);
          const k = 0.9 + 0.2 * h3(Math.round(a.x * 50), Math.round(a.y * 50), Math.round(a.z * 50));
          p.setXYZ(i, a.x * k, a.y * k, a.z * k);
        }
        const m = new T.Mesh(boxUV(dye(flat(b), (p, n, i) => { const f = (i / 3) | 0, c = GEMS[f % 7 ? 0 : 2], k = 0.65 + 0.6 * h3(f, 3, 1), u = h3(f, 1, 8); return [mixN(c[0], 0.08, u * 0.8) * k, mixN(c[1], 0.4, u * 0.7) * k, c[2] * k, u > 0.86 ? 0.35 : 0.03]; }), 1), rockMat(3, { roughness: 0.34, glow: [1.3, 0.4, 1.2], rim: [0.32, 0.2, 0.5] }));
        m.scale.setScalar(R * 0.86);
        m.position.copy(pc);
        g.add(m);
        const L = [];
        for (let i = 0; i < 26; i++) { const d = v3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(); L.push(gem(rr(0.05, 0.12), rr(0.35, 0.8), GEMS[i % 4], 0.6).applyMatrix4(M(d.clone().multiplyScalar(0.8), aim(d.add(v3(rr(-0.25, 0.25), rr(-0.25, 0.25), rr(-0.25, 0.25))))))); }
        const s = new T.Mesh(boxUV(join(L), 1), m.material);
        s.scale.copy(m.scale);
        s.position.copy(pc);
        g.add(s);
      },
      (g, pc) => {
        const L = [], tips = [], base = v3(0, R * 0.95, 0),
          bark = (p, n) => { const k = 0.6 + 0.6 * n3(p.x * 0.012, p.y * 0.002, p.z * 0.012), m = ss(0.55, 0.75, n3(p.x * 0.002, p.y * 0.002, p.z * 0.002)); return [mixN(0.4, 0.2, m) * k, mixN(0.27, 0.42, m) * k, mixN(0.19, 0.16, m) * k, 0]; },
          limb = (p, d, len, r, lv) => {
            const b = v3(rr(-1, 1), rr(-0.3, 1), rr(-1, 1)).multiplyScalar(len * 0.3), f = (t, o) => o.copy(p).addScaledVector(d, len * t).addScaledVector(b, t * t);
            L.push(dye(sweep(f, (t, a) => r * (1 - t * 0.62) * (lv ? 1 : 1 + 0.55 * (1 - t) ** 5 + 0.1 * Math.sin(a * 5 + t * 5)), lv ? 7 : 18, lv ? 6 : 16), bark));
            if (lv > 2) return void tips.push(f(1, v3()), f(0.6, v3()));
            const n = lv ? 3 : 7;
            for (let i = 0; i < n; i++) {
              const t = lv ? rr(0.6, 1) : mixN(0.5, 1, i / (n - 1)), a = i * 2.4 + rr(0, 0.6), q = d.clone().multiplyScalar(rr(0.45, 0.8)).add(v3(Math.cos(a), rr(-0.05, 0.4), Math.sin(a)).multiplyScalar(lv ? 0.75 : 0.95)).normalize();
              limb(f(t, v3()), q, len * rr(0.42, 0.6), r * (1 - t * 0.62) * 0.62, lv + 1);
            }
          };
        limb(base, v3(0.06, 1, 0.02).normalize(), 5600, 560, 0);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU + rr(-0.2, 0.2), ln = rr(0.7, 1.25);
          L.push(dye(sweep((t, o) => { const b = 0.05 + t * ln, w = a + 0.35 * Math.sin(t * 5 + i); return o.set(Math.sin(b) * Math.cos(w), Math.cos(b), Math.sin(b) * Math.sin(w)).multiplyScalar(R * (1.06 - t * 0.05)); }, (t) => 250 * (1 - t * 0.86), 16, 8), bark));
        }
        const m = new T.Mesh(boxUV(join(L), 700), terra({ color: new T.Color(1.9, 1.9, 1.9), rim: [0.02, 0.05, 0.03] }));
        m.position.copy(pc);
        g.add(m);
        const puff = boxUV(dye(lump(5, (p) => p.multiplyScalar(0.72 + 0.5 * n3(p.x * 2.6, p.y * 2.6, p.z * 2.6) + 0.16 * n3(p.x * 8, p.y * 8, p.z * 8))), (p, n) => { const k = 0.45 + 0.65 * cl(n.y * 0.5 + 0.5), s = ss(0.42, 0.6, n3(p.x * 4, p.y * 4 + 3, p.z * 4)), f = n3(p.x * 13, p.y * 13, p.z * 13); return [mixN(0.3, 1.7, s) * k, mixN(1.05, 0.6, s) * k, mixN(0.3, 0.95, s) * k, f > 0.86 ? 0.5 : 0]; }), 0.6),
          I = new T.InstancedMesh(puff, terra({ color: new T.Color(1.7, 1.7, 1.7), glow: [2.2, 1.7, 0.5], rim: [0.05, 0.13, 0.06] }), tips.length);
        tips.forEach((p, i) => { const s = rr(480, 900); I.setMatrixAt(i, M(p.add(pc), aim(v3(rr(-0.4, 0.4), 1, rr(-0.4, 0.4))), v3(s, s * 0.62, s))); });
        g.add(I);
      },
      (g, pc, q) => {
        const P = [];
        for (let i = 0; i <= 40; i++) { const t = i / 40; P.push(new T.Vector2(380 + 520 * t + 3800 * t ** 5 + 500 * (1 - t) ** 6, -1200 + t * 6600)); }
        const f = new T.Mesh(new T.LatheGeometry(P, 64), new T.ShaderMaterial({
          transparent: true, depthWrite: false, defines: { OCT: 5 }, uniforms: { t: time, fl: flash },
          vertexShader: 'varying vec3 p,n;varying float k;uniform float t;void main(){p=position;float y=(p.y+1200.)/6600.;vec3 q=p;q.x+=sin(y*5.+t*.35)*420.*y*(1.-y)*2.;q.z+=cos(y*4.+t*.3)*300.*y*(1.-y)*2.;n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(q,1.);k=abs(dot(normalize(w.xyz-cameraPosition),n));gl_Position=projectionMatrix*viewMatrix*w;}',
          fragmentShader: GN + 'varying vec3 p,n;varying float k;uniform float t,fl;void main(){float y=(p.y+1200.)/6600.,a=atan(p.z,p.x)+t*.9*(1.4-y)+y*7.;float s=fbm(vec3(cos(a)*2.,sin(a)*2.,y*9.-t*.25)),r=fbm(vec3(cos(a)*5.,sin(a)*5.,y*26.));vec3 c=mix(vec3(.03,.035,.07),vec3(.36,.38,.52),smoothstep(.3,.75,s*.7+r*.4)*.62);float b=step(.82,h31(vec3(floor(t*2.3),floor(y*5.),2.)))*fract(-t*2.3)*pow(sin(3.1416*fract(y*5.)),2.);c+=vec3(.8,.9,1.8)*(b*.8+fl*.6)*s;gl_FragColor=vec4(c,smoothstep(.02,.4,k)*smoothstep(.2,.42,s+.12)*smoothstep(1.,.72,y)*.96);}',
        }));
        f.position.set(-3300, 300, -10200);
        g.add(f);
        const I = new T.InstancedMesh(tower(0), cityMat(), 190);
        for (let i = 0; i < 190; i++) { const a = rr(0, TAU), r = rr(3600, 8200), s = rr(1, 2.1); I.setMatrixAt(i, M(v3(Math.cos(a) * r, -1050, Math.sin(a) * r), aim(v3(0, 1, 0)), v3(s, rr(0.55, 1.5) * (1.7 - r / 9000), s))); }
        g.add(I);
      },
    ];

  /* ---------- terrain you fly through. Each piece has a mesh and a list of solid spheres [x, y, z, r] ---------- */
  let cm;
  const cityMat = () => (cm ||= terra({ tex: 0, roughness: 0.42, metalness: 0.5, win: 15, glow: [3.4, 2.1, 0.75], haze: DEF[5].haze, fog: DEF[5].fog, fy: DEF[5].floor }));
  const TW = [];
  function tower(k) {
    if (TW[k]) return TW[k];
    const L = [], b = (w, h, d, y) => L.push(dye(flat(new T.BoxGeometry(w, h, d)).translate(0, y + h / 2, 0), () => [0.13, 0.15, 0.21, 1]));
    b(130, 620, 130, 0);
    b(100, 300, 100, 620);
    b(64, 180, 64, 920);
    if (k & 1) b(150, 26, 150, 600);
    else b(26, 700, 146, 0);
    L.push(dye(flat(new T.CylinderGeometry(2, 7, 240, 6)).translate(0, 1220, 0), () => [0.2, 0.2, 0.25, 0]));
    return (TW[k] = boxUV(join(L), 60));
  }
  const along = (f, r, n) => Array.from({ length: n + 1 }, (_, i) => { const p = f(i / n, v3()); return [p.x, p.y, p.z, r(i / n) / 0.86]; });
  const PIECES = [
    () => {
      /* a dead leviathan: spine overhead, ribs all around */
      const out = [], mat = rockMat(0), C = (t) => v3(170 + 260 * Math.sin(t * 2.6), -200 + 120 * Math.sin(t * 3), -900 - t * 2500), Rr = (t) => 250 + 330 * Math.sin(PI * (0.16 + t * 0.78));
      for (let i = 0; i < 10; i++) {
        const t = i / 9, c = C(t), q = Rr(t), L = [], col = [], len = 0.74 + 0.1 * (h3(i, 1, 1) - 0.5) - (i === 6 ? 0.34 : 0);
        for (const s of [1, -1]) {
          const ln = i === 3 && s > 0 ? 0.34 : len, f = (u, o) => { const a = PI / 2 - s * (0.12 + u * ln * PI * 1.12); return o.set(c.x + Math.cos(a) * q * (1 + 0.1 * Math.sin(u * PI)), c.y + Math.sin(a) * q, c.z - 190 * Math.sin(u * 1.7)); }, r = (u) => mixN(36, 13, u);
          L.push(dye(sweep(f, (u) => (u > 0.985 || u < 0.01 ? 0.1 : r(u) * (1 + 0.35 * (1 - u) ** 8)), 34, 10), (p) => bone(p.clone().multiplyScalar(0.012))));
          col.push(...along(f, r, Math.round((ln * q) / 26)));
        }
        out.push({ g: boxUV(join(L), 90), mat, col });
      }
      const S = [], sc = [];
      for (let i = 0; i < 21; i++) {
        const t = -0.06 + (i / 20) * 1.16, c = C(t), y = c.y + Rr(cl(t)) + 34, s = 92 * (1 - Math.abs(t - 0.45) * 0.55);
        S.push(vertebra(0).applyMatrix4(M(v3(c.x, y, c.z), new T.Quaternion().setFromUnitVectors(v3(0, 0, 1), C(t + 0.02).sub(C(t - 0.02)).normalize()), s)));
        sc.push([c.x, y, c.z, s * 0.75]);
      }
      out.push({ g: boxUV(join(S), 90), mat, col: sc });
      return out;
    },
    () => {
      const out = [], mat = rockMat(1), F = DEF[1].floor,
        stone = (p, n) => { const y = p.y - F, b = 0.6 + 0.45 * n3(p.x * 0.012, p.y * 0.05, p.z * 0.012), g = ss(0.35, 0.7, n.y) * ss(70, 160, y), w = ss(46, 14, y); return [mixN(0.72 * b, 0.2, g) * (1 - w * 0.6), mixN(0.52 * b, 0.46, g) * (1 - w * 0.5), mixN(0.4 * b, 0.17, g) * (1 - w * 0.4), 0]; };
      [[-1050, 0, 640], [-2350, 60, 700], [-3600, -40, 620], [-4800, 20, 740]].forEach(([z, x, w], i) => {
        const f = (t, o) => { const a = PI * (1.06 - t * 1.12); return o.set(x + Math.cos(a) * w, F - 60 + Math.max(0, Math.sin(a)) ** 0.75 * (940 + i * 40) + Math.min(0, Math.sin(a)) * 300, z + 170 * Math.sin(t * 3 + i)); },
          r = (t) => 92 + 62 * Math.abs(t * 2 - 1) ** 2;
        const g = sweep(f, (t, a) => r(t) * (0.8 + 0.45 * n3(Math.cos(a) * 1.4 + i * 5, t * 11, Math.sin(a) * 1.4)), 60, 20);
        out.push({ g: boxUV(dye(g, stone), 130), mat, col: along(f, r, 20) });
      });
      for (let i = 0; i < 16; i++) {
        const s = i & 1 ? 1 : -1, x = s * rr(800, 2100), z = 900 - i * 390 + rr(-140, 140), r = rr(70, 150), h = rr(240, 820), f = (t, o) => o.set(x + 40 * Math.sin(t * 4 + i), F - 60 + t * (h + 60), z + 40 * Math.cos(t * 3 + i)), k = (t) => r * (1.25 - 0.5 * t);
        out.push({ g: boxUV(dye(sweep(f, (t, a) => k(t) * (t > 0.985 ? 0.05 : 0.8 + 0.5 * n3(Math.cos(a) * 1.5 + i * 3, t * 5, Math.sin(a) * 1.5)), 18, 14), stone), 130), mat, col: along(f, k, Math.max(2, Math.round(h / 130))) });
      }
      const fm = fallMat([0.75, 1.05, 1.15]);
      [[-1150, 330, -1500, 250], [1180, 460, -2300, 300], [-900, 520, -3300, 230], [980, 280, -600, 190], [-1500, 480, 500, 280], [1250, 420, -4100, 260]].forEach(([x, y, z, s], i) => {
        const g = boxUV(island(0, i % 5).scale(s, s, s).translate(x, y, z), 130), fall = new T.CylinderGeometry(s * 0.2, s * 0.34, y - F + s * 0.1, 16, 1, true).translate(x + s * 0.62, (y + F) / 2 + s * 0.02, z);
        out.push({ g, mat, extra: [fall, fm], col: [[x, y - s * 0.25, z, s * 0.95]] });
      });
      return out;
    },
    () => {
      const out = [], mat = rockMat(2), fm = fallMat([2.6, 0.62, 0.07]);
      [[-1000, 260, -900], [1050, -260, -1500], [-950, -420, -2300], [820, 620, -2700], [-1250, 520, -3000], [1300, 180, -300], [-300, 1000, -1700], [250, -980, -1300], [1500, -500, -3000]].forEach(([x, y, z], i) => {
        const s = rr(300, 430), q = aim(v3(rr(-0.3, 0.3), 1, rr(-0.3, 0.3))), g = boxUV(basalt(7, 1, 0.55, 0.3).applyMatrix4(M(v3(x, y, z), q, s)), 90), h = rr(500, 900), col = [[x, y - s * 0.12, z, s * 0.4]];
        for (let a = 0; a < 6; a++) { const p = v3(Math.cos(a * 1.047) * 0.52, 0, Math.sin(a * 1.047) * 0.52).applyQuaternion(q).multiplyScalar(s); col.push([x + p.x, y + p.y, z + p.z, s * 0.3]); }
        out.push({ g, mat, extra: [new T.CylinderGeometry(s * 0.1, s * 0.04, h, 14, 1, true).translate(x, y - s * 0.4 - h / 2, z), fm], col });
      });
      return out;
    },
    () => {
      const out = [], mat = rockMat(3);
      /* a cathedral of crystal: stalagmites below, stalactites above, a clear nave between them */
      for (let i = 0; i < 34; i++) {
        const up = i & 1 ? 1 : -1, a = i * 2.39996, w = 360 + 330 * Math.sqrt(i), base = v3(Math.cos(a) * w, -up * rr(1150, 1400), -900 + Math.sin(a) * w), len = rr(800, 1500), r = rr(75, 165), q = v3(rr(-0.3, 0.3), up, rr(-0.3, 0.3)).normalize(), col = GEMS[i % 4], L = [gem(r, len, col, 1).applyMatrix4(M(base, aim(q)))];
        for (let k = 0; k < 6; k++) L.push(gem(r * rr(0.3, 0.6), len * rr(0.25, 0.5), k % 3 ? col : GEMS[(i + 1) % 4], 1).applyMatrix4(M(base, aim(q.clone().add(v3(rr(-0.7, 0.7), 0, rr(-0.7, 0.7)))))));
        const f = (t, o) => o.copy(base).addScaledVector(q, t * len * 0.95);
        out.push({ g: boxUV(join(L), 100), mat, col: along(f, (t) => r * (t > 0.85 ? 0.55 : 0.9), Math.round(len / 95)) });
      }
      return out;
    },
    () => {
      const out = [], mat = rockMat(4);
      [[-900, -500, 500, 700, 500, -2400], [1000, 500, 300, -650, -350, -2600], [-1500, 350, -900, 1500, 60, -1500], [500, -900, -300, -350, 950, -1300], [-600, 800, -2500, 1300, -500, -700], [1500, -500, -1900, 300, 800, -3000]].forEach(([a, b, c, d, e, g], i) => {
        const A = v3(a, b, c), B = v3(d, e, g), L = [], f = (t, o) => o.lerpVectors(A, B, t).add(v3(230 * Math.sin(t * 7 + i), 190 * Math.cos(t * 6 + i * 2), 120 * Math.sin(t * 5))), r = (t) => mixN(20, 52, Math.sin(t * PI) ** 0.6), n = 70;
        for (const h of [0, PI]) L.push(dye(sweep((t, o) => { f(t, o); const w = t * 42 + h; return o.add(v3(Math.cos(w), Math.sin(w), Math.sin(w * 0.7)).multiplyScalar(r(t) * 0.62)); }, (t) => r(t) * 0.62 * (t < 0.01 || t > 0.99 ? 0.05 : 1), n * 2, 9), (p) => { const k = 0.6 + 0.6 * n3(p.x * 0.02, p.y * 0.02, p.z * 0.02); return [0.26 * k, 0.5 * k, 0.17 * k, 0]; }));
        for (let k = 0; k < 15; k++) {
          const t = (k + 0.5) / 15, p = f(t, v3()), o = v3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(), q = aim(o), s = rr(42, 84);
          if (k % 3 === 1) {
            const c = [[1, 0.35, 0.6], [1, 0.62, 0.25], [0.75, 0.45, 1]][(i + k) % 3], at = M(p.clone().addScaledVector(o, r(t) * 1.1), q, s);
            for (let j = 0; j < 7; j++) { const w = (j / 7) * TAU; L.push(dye(lump(3, (u) => u.multiply(v3(0.36, 0.09, 0.66)).add(v3(0, 0.12 + 0.3 * (u.z + 0.66) ** 2, 0.72))).rotateY(w), (u) => { const z = Math.hypot(u.x, u.z); return [mixN(1, c[0], ss(0.1, 0.8, z)), mixN(0.9, c[1], ss(0.1, 0.8, z)), mixN(0.5, c[2], ss(0.1, 0.8, z)), 0.3 * ss(0.9, 0.1, z)]; }).applyMatrix4(at)); }
            L.push(dye(lump(3, (u) => u.multiplyScalar(0.26).add(v3(0, 0.16, 0))), () => [1, 0.85, 0.35, 1]).applyMatrix4(at));
          } else L.push(dye(lump(3, (u) => u.multiply(v3(0.42, 0.05, 1)).add(v3(0, 0.2 - 0.25 * u.z * u.z, 1))), (u) => { const v = ss(0.06, 0, Math.abs(u.x)); return [0.2 + v * 0.3, 0.55 + v * 0.3, 0.2 + v * 0.1, 0]; }).applyMatrix4(M(p.clone().addScaledVector(o, r(t) * 0.6), new T.Quaternion().setFromUnitVectors(v3(0, 0, 1), o), s * 1.5)));
        }
        out.push({ g: boxUV(join(L), 80), mat, col: along(f, (t) => r(t) * 1.05, 22) });
      });
      return out;
    },
    () => {
      const out = [], F = DEF[5].floor, geos = [tower(0), tower(1)];
      for (let i = 0; i < 34; i++) {
        const a = i * 2.39996, r = 330 + 330 * Math.sqrt(i) * 1.02, x = Math.cos(a) * r, z = -800 + Math.sin(a) * r, s = rr(0.8, 1.35), h = rr(0.5, 1.12), lean = i % 7 === 3 ? 0.16 : 0, q = aim(v3(lean, 1, lean * 0.6)).multiply(new T.Quaternion().setFromUnitVectors(v3(0, 0, 1), v3(Math.sin(a), 0, Math.cos(a)))), b = v3(x, F - 120, z), S = v3(s, h, s), col = [];
        for (let y = 80; y < 1180 * h; y += 92 * s) { const u = y / h, w = (u < 620 ? 74 : u < 920 ? 58 : u < 1100 ? 38 : 12) * s, p = v3(0, y, 0).applyQuaternion(q).add(b); if (w > 14) col.push([p.x, p.y, p.z, w / 0.86]); }
        out.push({ g: geos[i & 1], mat: cityMat(), at: M(b, q, S), col });
      }
      return out;
    },
  ];

  /* ---------- putting a map together ---------- */
  let scene, sky, q, cur = -1, floorM = null, icon = null, air = null, place3 = null, pieces = [];
  const near = new T.Group();
  const api = {
    floor: null,
    debris,
    init(s, k, quality) {
      scene = s;
      sky = k;
      q = quality;
      scene.add(near);
    },
    drop(g) {
      if (!g) return;
      g.parent?.remove(g);
      g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); });
    },
    set(i) {
      if (i === cur) return;
      cur = i;
      const d = DEF[i], pc = v3(...THEMES[i].planet.pos);
      for (const o of [icon, air, floorM]) this.drop(o);
      this.clearNear();
      place3 = null;
      icon = new T.Group();
      sd = 4000 + i * 77;
      ICON[i](icon, pc, q);
      icon.traverse((o) => (o.frustumCulled = false));
      sky.group.add(icon);
      sky.planet.visible = sky.atm.visible = !d.own;
      if (i === 2 || i === 5) sky.ring.visible = false;
      sky.starM.visible = !d.haze;
      for (const m of [sky.planet, ...sky.moons]) m.renderOrder = -8;
      this.floor = d.floor ?? null;
      air = floorM = null;
      if (d.haze) {
        air = new T.Mesh(new T.SphereGeometry(19000, 24, 32), airMat(i));
        air.renderOrder = -7; // over the planet, so it sinks into the haze
        air.frustumCulled = false;
        sky.group.add(air);
        floorM = new T.Mesh(new T.PlaneGeometry(56000, 56000).rotateX(-PI / 2), floorMat(i, sky));
        const u = floorM.material.uniforms;
        u.pc.value.copy(pc);
        u.pr.value = R * THEMES[i].planet.k;
        u.pk.value.set(0.2, 0.42, 0.5);
        floorM.frustumCulled = false;
        scene.add(floorM);
      }
    },
    clearNear() {
      for (const o of [...near.children]) this.drop(o);
      pieces = [];
    },
    /* put the terrain in, leaving clear every [x, y, z, r] in keep, and return its solid spheres */
    fill(keep, free) {
      if (!place3) {
        sd = 7000 + cur * 91;
        place3 = 1;
        this.clearNear();
        pieces = PIECES[cur]();
        for (const p of pieces) {
          p.o = new T.Mesh(p.g, p.mat);
          if (p.at) p.at.decompose(p.o.position, p.o.quaternion, p.o.scale);
          near.add(p.o);
          if (p.extra) p.o.add(new T.Mesh(...p.extra));
        }
      }
      const out = [];
      for (const p of pieces) {
        p.o.visible = !free && !p.col.some((c) => keep.some((k) => Math.hypot(c[0] - k[0], c[1] - k[1], c[2] - k[2]) < c[3] + k[3]));
        if (p.o.visible) out.push(...p.col);
      }
      return out;
    },
    upright: () => !!DEF[cur].up,
    tick(t, cam, fl) {
      time.value = t % 3600;
      flash.value = fl || 0;
      if (floorM) floorM.position.set(cam.x, api.floor, cam.z);
    },
  };
  return api;
})();

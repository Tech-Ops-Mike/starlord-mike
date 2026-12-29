'use strict';
/* Adventures of Starlord Mike: procedural textures, models, sky and cockpit. Everything is generated in code. */
const W = (() => {
  const T = THREE,
    V = T.Vector3,
    TAU = Math.PI * 2;
  let seed = 7;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rr = (a, b) => a + (b - a) * rnd();

  /* ---------- textures ---------- */
  const N = 512;
  function noiseMap(oct, base) {
    // tileable value fbm, 0..1
    const out = new Float32Array(N * N);
    let amp = 1,
      tot = 0;
    for (let o = 0; o < oct; o++) {
      const g = base << o,
        grid = new Float32Array(g * g).map(rnd);
      for (let y = 0; y < N; y++) {
        const fy = (y / N) * g,
          y0 = fy | 0,
          ty = fy - y0,
          sy = ty * ty * (3 - 2 * ty),
          a = y0 * g,
          b = ((y0 + 1) % g) * g;
        for (let x = 0; x < N; x++) {
          const fx = (x / N) * g,
            x0 = fx | 0,
            tx = fx - x0,
            sx = tx * tx * (3 - 2 * tx),
            x1 = (x0 + 1) % g;
          const p = grid[a + x0] + (grid[a + x1] - grid[a + x0]) * sx,
            q = grid[b + x0] + (grid[b + x1] - grid[b + x0]) * sx;
          out[y * N + x] += (p + (q - p) * sy) * amp;
        }
      }
      tot += amp;
      amp *= 0.5;
    }
    return out.map((v) => v / tot);
  }
  function tex(fn, srgb) {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d'),
      im = g.createImageData(N, N),
      d = im.data;
    for (let i = 0; i < N * N; i++) {
      const p = fn(i);
      d[i * 4] = p[0];
      d[i * 4 + 1] = p[1];
      d[i * 4 + 2] = p[2];
      d[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  const normalTex = (h, k) =>
    tex((i) => {
      const x = i % N,
        y = (i / N) | 0;
      const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * k,
        dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      return [(-dx * l * 0.5 + 0.5) * 255, (dy * l * 0.5 + 0.5) * 255, (l * 0.5 + 0.5) * 255];
    });
  function hullMaps() {
    const h = new Float32Array(N * N),
      tone = new Float32Array(N * N),
      grime = noiseMap(6, 4),
      fine = noiseMap(3, 64);
    const panel = (x, y, w, hh, d) => {
      if (d > 0 && (w > 150 || hh > 150 || rnd() < 0.72) && Math.max(w, hh) > 34) {
        if (w > hh) {
          const s = Math.round(w * rr(0.3, 0.7));
          panel(x, y, s, hh, d - 1);
          panel(x + s, y, w - s, hh, d - 1);
        } else {
          const s = Math.round(hh * rr(0.3, 0.7));
          panel(x, y, w, s, d - 1);
          panel(x, y + s, w, hh - s, d - 1);
        }
        return;
      }
      const lift = rnd() < 0.25 ? 0.35 : 0,
        t = rr(0.78, 1.06),
        vent = rnd() < 0.1 && w > 26;
      for (let j = 0; j < hh; j++)
        for (let i = 0; i < w; i++) {
          const e = Math.min(i, j, w - 1 - i, hh - 1 - j),
            k = (y + j) * N + x + i;
          h[k] = e < 1 ? -0.7 : lift;
          tone[k] = e < 1 ? 0.5 : t;
          if (vent && e > 4 && j % 6 < 3) {
            h[k] -= 0.7;
            tone[k] *= 0.45;
          }
          if (e === 5 && (i + j) % 14 === 0) {
            h[k] += 0.5;
            tone[k] *= 1.15;
          }
        }
    };
    panel(0, 0, N, N, 9);
    return {
      map: tex((i) => {
        const g = Math.pow(grime[i], 1.6) * 1.5 + 0.35,
          v = Math.min(1, tone[i] * (0.45 + g * 0.55)) * 205 + fine[i] * 22;
        return [v, v * 0.985, v * 0.96];
      }, 1),
      normalMap: normalTex(
        h.map((v, i) => v + fine[i] * 0.22),
        1.3,
      ),
      roughnessMap: tex((i) => {
        const v = Math.max(0.25, Math.min(1, 0.28 + grime[i] * 0.75 - (tone[i] - 0.9) * 0.5)) * 255;
        return [v, v, v];
      }),
    };
  }
  function rockMaps() {
    const a = noiseMap(7, 4),
      b = noiseMap(5, 16),
      h = a.map((v, i) => v * 3 + b[i] * 1.4);
    for (let n = 0; n < 70; n++) {
      const cx = (rnd() * N) | 0,
        cy = (rnd() * N) | 0,
        r = 4 + 34 * rnd() ** 3;
      for (let y = (-r * 1.4) | 0; y < r * 1.4; y++)
        for (let x = (-r * 1.4) | 0; x < r * 1.4; x++) {
          const d = Math.hypot(x, y) / r;
          if (d > 1.4) continue;
          h[((cy + y + N) % N) * N + ((cx + x + N) % N)] +=
            (d < 1 ? (d * d - 1) * 0.9 + 0.25 : 0.25 * (1 - (d - 1) / 0.4)) * Math.min(1, r / 14);
        }
    }
    return {
      map: tex((i) => {
        const v = 40 + a[i] * 95 + b[i] * 50,
          w = Math.max(0, a[i] - 0.55) * 160;
        return [v + w * 0.35, v * 0.95 + w * 0.22, v * 0.9 + w * 0.1];
      }, 1),
      normalMap: normalTex(h, 3.2),
    };
  }

  /* ---------- geometry helpers ---------- */
  function boxUV(geo, s) {
    // project a texture along the dominant axis of each face
    const g = geo.index ? geo.toNonIndexed() : geo,
      p = g.attributes.position,
      uv = new Float32Array(p.count * 2);
    const a = new V(),
      b = new V(),
      c = new V(),
      n = new V();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      n.copy(b).sub(a).cross(c.clone().sub(a));
      const x = Math.abs(n.x),
        y = Math.abs(n.y),
        z = Math.abs(n.z);
      [a, b, c].forEach((q, k) => {
        const u = x > y && x > z ? [q.z, q.y] : y > z ? [q.x, q.z] : [q.x, q.y];
        uv[(i + k) * 2] = u[0] / s;
        uv[(i + k) * 2 + 1] = u[1] / s;
      });
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return g;
  }
  const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) =>
    new T.Matrix4().compose(
      new V(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
      Array.isArray(s) ? new V(...s) : new V(s, s, s),
    );
  function merge(list, uv) {
    const gs = list.map(([g, m]) => {
      const q = g.index ? g.toNonIndexed() : g.clone();
      if (m) q.applyMatrix4(m);
      for (const k in q.attributes) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
      return q;
    });
    return boxUV(T.mergeGeometries(gs), uv);
  }
  const box = (x, y, z) => new T.BoxGeometry(x, y, z);
  const cyl = (a, b, h, n = 20) => new T.CylinderGeometry(a, b, h, n);
  const lathe = (pts, n = 28) =>
    new T.LatheGeometry(
      pts.map((p) => new T.Vector2(p[0], p[1])),
      n,
    ).rotateX(Math.PI / 2); // y becomes z
  const std = (o) => new T.MeshStandardMaterial(o);
  const glow = (hex, k) => new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k) });

  /* 3D noise used to shape asteroids */
  const hash3 = (x, y, z) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  function n3(x, y, z) {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z);
    let u = x - i,
      v = y - j,
      w = z - k;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    w = w * w * (3 - 2 * w);
    const L = (a, b, t) => a + (b - a) * t,
      h = hash3;
    return L(
      L(L(h(i, j, k), h(i + 1, j, k), u), L(h(i, j + 1, k), h(i + 1, j + 1, k), u), v),
      L(L(h(i, j, k + 1), h(i + 1, j, k + 1), u), L(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v),
      w,
    );
  }
  function rockGeo(sd, detail) {
    const keep = seed;
    seed = Math.floor(sd * 1000 + 77);
    const g = T.mergeVertices(new T.IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv')),
      p = g.attributes.position,
      v = new V();
    const cr = Array.from({ length: 9 }, () => [new V(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(), rr(0.18, 0.5)]),
      sq = new V(rr(0.75, 1.1), rr(0.65, 1), rr(0.8, 1.15));
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      let r =
        0.72 +
        0.42 * n3(v.x * 1.5 + sd, v.y * 1.5, v.z * 1.5) +
        0.16 * n3(v.x * 4 + sd, v.y * 4, v.z * 4) +
        0.06 * n3(v.x * 10, v.y * 10 + sd, v.z * 10);
      for (const [c, s] of cr) {
        const d = v.distanceTo(c) / s;
        if (d < 1.25) r += d < 1 ? (d * d - 1) * 0.3 * s + 0.03 : 0.03 * (1.25 - d) * 4;
      }
      v.multiplyScalar(r).multiply(sq);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    seed = keep;
    g.computeVertexNormals();
    return boxUV(g, 1.1);
  }

  /* ---------- shared GLSL ---------- */
  const GN = `float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<OCT;i++){s+=a*vn(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}`;

  /* Paint a fragment shader into a texture once, so it never has to be computed again while flying. */
  function paintOnce(renderer, rt, frag, uniforms = {}, defines = {}) {
    const quad = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        defines,
        uniforms,
        vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: frag,
      }),
    );
    quad.frustumCulled = false;
    const sc = new T.Scene();
    sc.add(quad);
    const cam = new T.PerspectiveCamera(),
      prev = renderer.getRenderTarget();
    return () => {
      renderer.setRenderTarget(rt);
      renderer.render(sc, cam);
      renderer.setRenderTarget(prev);
    };
  }
  const sphereMap =
    'vec3 dirOf(vec2 u){float a=(u.x-.5)*6.2831853,b=(u.y-.5)*3.1415927;return vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a));}';
  const mapSphere = 'vec2 uvOf(vec3 q){return vec2(atan(q.z,q.x)/6.2831853+.5,asin(clamp(q.y,-1.,1.))/3.1415927+.5);}';
  const target = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, ...o });
  function smudgeMap(renderer) {
    const rt = target(1024, 512);
    paintOnce(
      renderer,
      rt,
      GN +
        sphereMap +
        'varying vec2 u;void main(){vec3 d=dirOf(u);gl_FragColor=vec4(vec3(fbm(d*5.)*fbm(d*vec3(30.,8.,30.))),1.);}',
      {},
      { OCT: 4 },
    )();
    return rt.texture;
  }

  /* ---------- the universes: one per mission. Colors are linear RGB. ---------- */
  const THEMES = [
    {
      name: 'Violet Shoals',
      sky: [
        [0.17, 0.045, 0.46],
        [0.62, 0.05, 0.36],
        [0.03, 0.24, 0.58],
        [1, 0.42, 0.1],
      ],
      fil: [0.5, 0.22, 0.95],
      base: [0.01, 0.006, 0.026],
      freq: 1,
      amt: 0.62,
      seed: 0,
      sun: [0.62, 0.34, -0.5],
      light: '#ffe3c6',
      fill: '#8f74ff',
      planet: {
        kind: 0,
        pos: [-6200, -1500, -9200],
        k: 1,
        ax: [0.28, 0.92, -0.2],
        c: [
          [0.05, 0.17, 0.16],
          [0.5, 0.62, 0.5],
          [0.72, 0.5, 0.36],
          [0.82, 0.42, 0.3],
        ],
        air: [0.16, 0.6, 0.58],
        ring: [
          [0.62, 0.72, 0.66],
          [0.85, 0.62, 0.48],
        ],
      },
      moons: [[[7000, 3400, -8600], 420, [0.62, 0.5, 0.62]]],
      rock: [
        [0.52, 0.14, 0.5, 0.3],
        [0.07, 0.2, 0.42, 0.3],
      ],
      motes: ['#b58cff', '#ffb765'],
    },
    {
      name: 'Lagoon Reach',
      sky: [
        [0.01, 0.2, 0.3],
        [0.02, 0.46, 0.36],
        [0.02, 0.3, 0.62],
        [1, 0.42, 0.4],
      ],
      fil: [0.25, 0.95, 0.85],
      base: [0.002, 0.014, 0.024],
      freq: 0.85,
      amt: 0.6,
      seed: 11,
      sun: [0.72, 0.3, 0.3],
      light: '#fff0d8',
      fill: '#38d6c8',
      planet: {
        kind: 1,
        pos: [-7400, 1100, -8600],
        k: 1.12,
        ax: [-0.2, 0.95, 0.1],
        c: [
          [0.01, 0.1, 0.3],
          [0.03, 0.42, 0.5],
          [0.55, 0.5, 0.26],
          [0.9, 0.95, 1],
        ],
        air: [0.2, 0.65, 0.95],
      },
      moons: [
        [[3600, 3900, -9800], 620, [0.85, 0.55, 0.5]],
        [[6400, 2300, -9000], 260, [0.6, 0.75, 0.8]],
      ],
      rock: [
        [0.5, 0.3, 0.62, 0.25],
        [0.47, 0.16, 0.5, 0.3],
      ],
      motes: ['#c9fff4', '#7fe6ff'],
    },
    {
      name: 'Ember Cradle',
      sky: [
        [0.3, 0.025, 0.06],
        [0.7, 0.1, 0.02],
        [0.1, 0.03, 0.3],
        [1, 0.6, 0.1],
      ],
      fil: [1, 0.35, 0.1],
      base: [0.02, 0.005, 0.012],
      freq: 1.15,
      amt: 0.5,
      seed: 23,
      sun: [-0.6, 0.36, -0.45],
      light: '#ffd2a0',
      fill: '#a04dff',
      planet: {
        kind: 2,
        pos: [5600, -3600, -9000],
        k: 1.25,
        ax: [0.1, 0.95, 0.3],
        c: [
          [0.035, 0.022, 0.03],
          [0.13, 0.08, 0.09],
          [1, 0.3, 0.04],
          [1, 0.7, 0.2],
        ],
        air: [0.85, 0.22, 0.06],
      },
      moons: [[[-6900, 3000, -8800], 520, [0.5, 0.28, 0.24]]],
      rock: [
        [0.03, 0.22, 0.3, 0.2],
        [0.75, 0.1, 0.34, 0.2],
      ],
      motes: ['#ff8a3c', '#ffd27a'],
    },
    {
      name: 'Sugarglass Expanse',
      sky: [
        [0.62, 0.1, 0.5],
        [0.95, 0.16, 0.42],
        [0.05, 0.55, 0.62],
        [0.95, 0.8, 0.14],
      ],
      fil: [0.5, 1, 0.55],
      base: [0.022, 0.008, 0.036],
      freq: 0.72,
      amt: 0.58,
      seed: 37,
      sun: [-0.55, 0.42, 0.25],
      light: '#fff3e0',
      fill: '#ff6fd0',
      planet: {
        kind: 0,
        pos: [5400, 900, -9800],
        k: 0.86,
        ax: [-0.45, 0.86, 0.15],
        c: [
          [0.55, 0.1, 0.36],
          [0.98, 0.62, 0.6],
          [0.25, 0.72, 0.66],
          [1, 0.85, 0.35],
        ],
        air: [0.95, 0.4, 0.75],
        ring: [
          [0.55, 0.95, 0.85],
          [1, 0.6, 0.8],
        ],
      },
      moons: [
        [[-7600, 2700, -8000], 760, [0.45, 0.85, 0.7]],
        [[-3900, 4300, -9900], 330, [0.98, 0.8, 0.4]],
      ],
      rock: [
        [0.88, 0.3, 0.58, 0.22],
        [0.48, 0.28, 0.55, 0.25],
      ],
      motes: ['#ff9ae6', '#b6ff9c'],
    },
    {
      name: 'Nightbloom Garden',
      sky: [
        [0.01, 0.16, 0.09],
        [0.42, 0.03, 0.2],
        [0.05, 0.34, 0.16],
        [0.95, 0.74, 0.22],
      ],
      fil: [0.55, 1, 0.3],
      base: [0.003, 0.013, 0.01],
      freq: 1.3,
      amt: 0.6,
      seed: 51,
      sun: [0.4, 0.5, -0.55],
      light: '#fff2c4',
      fill: '#ff5fae',
      planet: {
        kind: 0,
        pos: [-5200, 2100, -9800],
        k: 0.95,
        ax: [0.5, 0.8, 0.3],
        c: [
          [0.02, 0.1, 0.07],
          [0.16, 0.42, 0.2],
          [0.85, 0.3, 0.42],
          [0.98, 0.85, 0.45],
        ],
        air: [0.35, 0.95, 0.4],
        ring: [
          [0.95, 0.55, 0.7],
          [0.7, 0.95, 0.55],
        ],
      },
      moons: [
        [[6400, -1500, -8800], 560, [0.95, 0.82, 0.55]],
        [[5100, 3600, -9600], 280, [0.75, 0.45, 0.6]],
      ],
      rock: [
        [0.33, 0.3, 0.34, 0.22],
        [0.92, 0.22, 0.46, 0.25],
      ],
      motes: ['#c8ff7a', '#ff9ac8'],
    },
    {
      name: 'Stormglass Deep',
      storm: true,
      sky: [
        [0.055, 0.075, 0.17],
        [0.17, 0.15, 0.34],
        [0.1, 0.19, 0.32],
        [0.8, 0.84, 1],
      ],
      fil: [0.75, 0.85, 1.3],
      base: [0.006, 0.008, 0.016],
      freq: 0.95,
      amt: 0.55,
      seed: 67,
      sun: [-0.45, 0.55, -0.5],
      light: '#dfe8ff',
      fill: '#7f8cff',
      planet: {
        kind: 0,
        pos: [4900, -2600, -9300],
        k: 1.3,
        ax: [0.05, 0.99, 0.1],
        c: [
          [0.05, 0.06, 0.14],
          [0.24, 0.27, 0.44],
          [0.52, 0.55, 0.72],
          [0.95, 0.93, 0.7],
        ],
        air: [0.45, 0.55, 1],
      },
      moons: [[[-6700, 3300, -9000], 480, [0.6, 0.64, 0.8]]],
      rock: [
        [0.64, 0.16, 0.36, 0.2],
        [0.6, 0.06, 0.5, 0.25],
      ],
      motes: ['#ffe97a', '#bcd0ff'],
    },
  ];
  const col3 = () => ({ value: new V() });

  /* ---------- sky, sun, planets ---------- */
  const sun = new V(0.62, 0.34, -0.5).normalize();
  function sky(renderer, q) {
    const g = new T.Group(),
      size = [512, 1024, 1536][q];
    const mat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      depthTest: false,
      defines: { OCT: 7 },
      uniforms: {
        sun: { value: sun },
        vio: col3(),
        mag: col3(),
        blu: col3(),
        gold: col3(),
        filc: col3(),
        basec: col3(),
        fr: { value: 1 },
        sd: { value: 0 },
      },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        GN +
        `varying vec3 d;uniform vec3 sun,vio,mag,blu,gold,filc,basec;uniform float fr,sd;
    float cloud(vec3 p,vec3 w){return fbm(p*2.2+w*2.2+2.);}
    float ridge(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*(1.-abs(vn(p)*2.-1.));p=p*2.1+vec3(4.1,1.3,7.7);a*=.5;}return s;}
    void main(){vec3 dir=normalize(d);vec3 p=dir*fr+sd;
    vec3 w=vec3(fbm(p*1.9+4.),fbm(p*1.9+17.),fbm(p*1.9+31.))-.5;
    float den=cloud(p,w),lit=clamp((den-cloud(p+sun*.07,w))*5.+.5,0.,1.);          // cheap relief: thinner toward the sun is brighter
    float hue=fbm(p*1.25+w*1.5+40.),hue2=fbm(p*1.7-w*2.+70.),dk=fbm(p*4.5+w*4.+20.);
    float body=smoothstep(.36,.68,den),fil=pow(ridge(p*3.+w*3.),5.);
    vec3 c=mix(vio,blu,smoothstep(.36,.6,hue));c=mix(c,mag,smoothstep(.46,.64,hue2));
    float core=smoothstep(.56,.74,den)*smoothstep(.4,.62,hue2+.08);c=mix(c,gold,core*.8);
    c*=body*(.25+1.35*lit);
    c+=fil*body*mix(filc,gold+vec3(0.,.18,.2),core)*.42;
    c*=1.-.82*smoothstep(.45,.66,dk)*(1.-core*.5);
    c+=basec;
    float s=max(dot(dir,sun),0.);c+=mix(vec3(1.,.66,.42),gold,.4)*(pow(s,14.)*.10+pow(s,240.)*.5);
    gl_FragColor=vec4(c,1.);}`,
    });
    const s2 = new T.Scene(),
      dome = new T.Mesh(new T.SphereGeometry(10, 32, 16), mat);
    s2.add(dome);
    const rt = new T.WebGLCubeRenderTarget(size, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    const ccube = new T.CubeCamera(0.1, 100, rt);
    // brighter version with a sun disc lights the metal
    const disc = new T.Mesh(new T.SphereGeometry(0.45, 12, 8), glow('#ffe2c4', 60));
    disc.position.copy(sun).multiplyScalar(6);
    s2.add(disc);
    const pm = new T.PMREMGenerator(renderer),
      amt = { value: 0.62 };
    let env = null;

    // visible sky: the baked cube drawn on a dome behind everything
    const back = new T.Mesh(
      new T.SphereGeometry(20000, 32, 20),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: { c: { value: rt.texture }, amt },
        vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec3 d;uniform samplerCube c;uniform float amt;void main(){vec3 n=normalize(d);gl_FragColor=vec4(textureCube(c,vec3(-n.x,n.yz)).rgb*amt,1.);}',
      }),
    );
    back.renderOrder = -10;
    g.add(back);

    // stars
    const n = [2500, 5000, 8000][q],
      pos = new Float32Array(n * 3),
      col = new Float32Array(n * 3),
      sz = new Float32Array(n),
      v = new V(),
      c = new T.Color();
    for (let i = 0; i < n; i++) {
      v.set(rr(-1, 1), rr(-1, 1), rr(-1, 1));
      if (v.lengthSq() > 1) {
        i--;
        continue;
      }
      v.normalize();
      if (rnd() < 0.5) {
        const ax = new V(0.3, 0.9, 0.25).normalize();
        v.addScaledVector(ax, -v.dot(ax) * rr(0.5, 1)).normalize();
      }
      pos.set([v.x * 15000, v.y * 15000, v.z * 15000], i * 3);
      const m = rnd() ** 22;
      c.setHSL(rnd() < 0.4 ? rr(0.03, 0.1) : rr(0.5, 0.62), rr(0.2, 0.8), 0.75).multiplyScalar(0.12 + rnd() * 0.3 + m * 3);
      col.set([c.r, c.g, c.b], i * 3);
      sz[i] = 1.1 + m * 2.4;
    }
    const sg = new T.BufferGeometry();
    sg.setAttribute('position', new T.BufferAttribute(pos, 3));
    sg.setAttribute('col', new T.BufferAttribute(col, 3));
    sg.setAttribute('sz', new T.BufferAttribute(sz, 1));
    const starM = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { pr: { value: 1 } },
      vertexShader:
        'attribute vec3 col;attribute float sz;uniform float pr;varying vec3 c;void main(){c=col;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=sz*pr*1.5;}',
      fragmentShader:
        'varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*(1.-smoothstep(0.,1.,d)),1.);}',
    });
    const st = new T.Points(sg, starM);
    st.frustumCulled = false;
    g.add(st);

    // planet: its surface is painted once per universe
    const surf = target([1024, 2048, 2048][q], [512, 1024, 1024][q]),
      band = target(4096, 1, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    surf.texture.wrapS = T.RepeatWrapping;
    const R = 3300,
      pc = new V(-6200, -1500, -9200),
      ax = new V(0.28, 0.92, -0.2).normalize(),
      qz = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), ax);
    const uni = {
      sun: { value: sun },
      pc: { value: pc },
      ax: { value: ax },
      R: { value: R },
      p1: col3(),
      p2: col3(),
      p3: col3(),
      p4: col3(),
      air: col3(),
      r1: col3(),
      r2: col3(),
      kind: { value: 0 },
      rg: { value: 1 },
      surf: { value: surf.texture },
      band: { value: band.texture },
    };
    const paintSurface = paintOnce(
      renderer,
      surf,
      GN +
        sphereMap +
        `varying vec2 u;uniform vec3 p1,p2,p3,p4;uniform float kind;
    void main(){vec3 q=dirOf(u);float t=fbm(q*vec3(3.,9.,3.)+3.);float t2=fbm(q*vec3(9.,30.,9.)+t*3.);
    float y=q.y+(t-.5)*.11+(t2-.5)*.025;float b=vn(vec3(0.,y*13.,2.))*.6+vn(vec3(4.,y*34.,1.))*.4;
    vec3 c=mix(p1,p2,smoothstep(.2,.75,b));c=mix(c,p3,smoothstep(.55,.85,vn(vec3(9.,y*8.,5.)))*.6);
    c*=.7+.6*t2;
    vec2 sp=vec2(atan(q.z,q.x)-1.35,q.y+.28);float sd=length(sp*vec2(2.6,7.));float sw=fbm(vec3(sp*14.,sd*3.));c=mix(p4*(.6+.7*sw),c,smoothstep(.55,1.,sd+sw*.25));
    float lava=0.;
    if(kind>.5&&kind<1.5){float ld=fbm(q*2.6+5.),dt=fbm(q*11.+2.);float land=smoothstep(.52,.56,ld+dt*.12-.06);c=mix(mix(p1,p2,smoothstep(.36,.54,ld)),p3*(.5+dt),land);float cl=smoothstep(.5,.74,fbm(q*vec3(4.,7.,4.)+vec3(t*2.5)));c=mix(c,p4,cl*.9);}
    if(kind>1.5){float ck=0.,am=1.;vec3 z=q*3.+t;for(int i=0;i<4;i++){ck=max(ck,am*pow(1.-abs(vn(z)*2.-1.),9.));z=z*2.1+3.;am*=.72;}c=mix(p1,p2,t2);lava=smoothstep(.35,.95,ck)*smoothstep(.3,.6,t+.12);}
    gl_FragColor=vec4(c,lava);}`,
      uni,
      { OCT: 6 },
    );
    const paintRing = paintOnce(
      renderer,
      band,
      GN +
        `varying vec2 u;uniform vec3 r1,r2;void main(){float r=1.35+u.x;float a=fbm(vec3(r*9.,1.,0.))+vn(vec3(r*70.,3.,0.))*.4+vn(vec3(r*210.,5.,0.))*.2;
    a=smoothstep(.45,1.2,a)*smoothstep(1.35,1.42,r)*(1.-smoothstep(2.2,2.35,r))*(1.-.92*(1.-smoothstep(.012,.03,abs(r-1.94))));gl_FragColor=vec4(mix(r1,r2,vn(vec3(r*9.,8.,0.))),a);}`,
      uni,
      { OCT: 5 },
    );
    const pv =
      'varying vec3 n,l,w;void main(){l=normalize(position);n=normalize(mat3(modelMatrix)*normal);w=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
    const planet = new T.Mesh(
      new T.SphereGeometry(R, 96, 64),
      new T.ShaderMaterial({
        defines: { OCT: 6 },
        uniforms: uni,
        vertexShader: pv,
        fragmentShader:
          GN +
          mapSphere +
          `varying vec3 n,l,w;uniform vec3 sun,ax,p3,p4,air;uniform float R,rg;uniform sampler2D surf;
    void main(){vec4 m=texture2D(surf,uvOf(l));vec3 c=m.rgb;vec3 glowc=mix(p3,p4,smoothstep(.45,1.,m.a))*m.a*2.2;
    float nl=dot(n,sun);float d=smoothstep(-.12,.35,nl)*max(nl+.1,0.);
    vec3 P=n*R;float k=-dot(P,ax)/dot(sun,ax);vec3 hit=P+sun*k;float rr=length(hit)/R;float sh=rg>.5&&k>0.&&rr>1.35&&rr<2.35?.35+.5*vn(vec3(rr*40.,0.,0.)):1.;
    float f=pow(1.-max(dot(n,normalize(-w)),0.),3.);
    gl_FragColor=vec4(c*d*sh*1.15+glowc+air*.7*f*smoothstep(-.25,.5,nl)*1.3,1.);}`,
      }),
    );
    planet.position.copy(pc);
    planet.quaternion.copy(qz);
    g.add(planet);
    const atm = new T.Mesh(
      new T.SphereGeometry(R * 1.035, 64, 48),
      new T.ShaderMaterial({
        side: T.BackSide,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        uniforms: uni,
        vertexShader: pv,
        fragmentShader:
          'varying vec3 n,l,w;uniform vec3 sun,air;void main(){float f=max(dot(n,normalize(w)),0.);gl_FragColor=vec4(air*pow(f*3.6,2.)*.5*smoothstep(-.3,.6,dot(n,sun)),1.);}',
      }),
    );
    atm.position.copy(pc);
    g.add(atm);
    const ring = new T.Mesh(
      new T.RingGeometry(R * 1.35, R * 2.35, 160, 1).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        defines: { OCT: 5 },
        uniforms: uni,
        vertexShader:
          'varying vec3 p;uniform vec3 pc;void main(){vec4 w=modelMatrix*vec4(position,1.);p=mat3(modelMatrix)*position;gl_Position=projectionMatrix*viewMatrix*w;}',
        fragmentShader: `varying vec3 p;uniform vec3 sun;uniform float R;uniform sampler2D band;void main(){vec4 m=texture2D(band,vec2(length(p)/R-1.35,.5));if(m.a<.004)discard;
    float b=dot(p,sun);float s=b<0.&&length(p-sun*b)<R?.03:1.;gl_FragColor=vec4(m.rgb*s*.85,m.a*.95);}`,
      }),
    );
    ring.position.copy(pc);
    ring.quaternion.copy(qz);
    g.add(ring);

    // moons
    const moons = [0, 1].map((i) => {
      const m = new T.Mesh(
        new T.SphereGeometry(1, 48, 32),
        new T.ShaderMaterial({
          defines: { OCT: 6 },
          uniforms: { sun: { value: sun }, c: col3() },
          vertexShader:
            'varying vec3 n,l;void main(){l=normalize(position);n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            GN +
            'varying vec3 n,l;uniform vec3 sun,c;void main(){float a=fbm(l*4.+c*9.),b=fbm(l*13.);float g=smoothstep(-.05,.5,dot(n,sun)+(b-.5)*.22);gl_FragColor=vec4(c*(.35+.9*a)*(.6+.8*b)*g*1.1+c*.012,1.);}',
        }),
      );
      g.add(m);
      return m;
    });

    // sun glare
    const gl = document.createElement('canvas');
    gl.width = gl.height = 256;
    const x = gl.getContext('2d'),
      im = x.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) {
      const a = ((i % 256) - 127.5) / 128,
        b = ((i >> 8) - 127.5) / 128,
        r = Math.hypot(a, b),
        k = Math.max(0, 1 - r);
      const t = Math.atan2(b, a),
        ray = 0.5 + 0.5 * Math.sin(t * 7 + Math.sin(t * 5) * 2),
        v2 = Math.min(1, (0.012 / (r * r + 0.004)) * k + k ** 4 * 0.25 * (0.6 + ray * 0.5));
      im.data.set([255, 225 + 30 * k, 190 + 60 * k, v2 * 255], i * 4);
    }
    x.putImageData(im, 0, 0);
    const gt = new T.CanvasTexture(gl);
    gt.colorSpace = T.SRGBColorSpace;
    const sp = new T.Sprite(
      new T.SpriteMaterial({ map: gt, blending: T.AdditiveBlending, depthWrite: false, color: new T.Color(5, 4.3, 3.6) }),
    );
    sp.position.copy(sun).multiplyScalar(14000);
    sp.scale.setScalar(5200);
    g.add(sp);
    g.traverse((o) => {
      o.frustumCulled = false;
    });
    let old = null;
    const bake = (i) => {
      // repaint the sky, planet and moons, and return matching light for the ships
      const h = THEMES[i],
        u = mat.uniforms,
        P = h.planet,
        set = (o, a) => o.value.set(...a);
      sun.set(...h.sun).normalize();
      [u.vio, u.mag, u.blu, u.gold].forEach((o, j) => set(o, h.sky[j]));
      set(u.filc, h.fil);
      set(u.basec, h.base);
      u.fr.value = h.freq;
      u.sd.value = h.seed;
      amt.value = h.amt;
      pc.set(...P.pos);
      ax.set(...P.ax).normalize();
      qz.setFromUnitVectors(new V(0, 1, 0), ax);
      uni.R.value = R * P.k;
      uni.kind.value = P.kind;
      uni.rg.value = P.ring ? 1 : 0;
      [uni.p1, uni.p2, uni.p3, uni.p4].forEach((o, j) => set(o, P.c[j]));
      set(uni.air, P.air);
      if (P.ring) {
        set(uni.r1, P.ring[0]);
        set(uni.r2, P.ring[1]);
      }
      for (const m of [planet, atm, ring]) {
        m.position.copy(pc);
        m.scale.setScalar(P.k);
      }
      planet.quaternion.copy(qz);
      ring.quaternion.copy(qz);
      ring.visible = !!P.ring;
      moons.forEach((m, j) => {
        const d = h.moons[j];
        m.visible = !!d;
        if (d) {
          m.position.set(...d[0]);
          m.scale.setScalar(d[1]);
          set(m.material.uniforms.c, d[2]);
        }
      });
      sp.position.copy(sun).multiplyScalar(14000);
      disc.position.copy(sun).multiplyScalar(6);
      paintSurface();
      if (P.ring) paintRing();
      const ac = renderer.autoClear;
      renderer.autoClear = true;
      disc.visible = false;
      ccube.update(renderer, s2);
      disc.visible = true;
      const e = pm.fromScene(s2, 0.01);
      renderer.autoClear = ac;
      if (old) old.dispose();
      old = e;
      return e.texture;
    };
    return { rt, amt, group: g, cube: rt.texture, bake, starM, glare: gt, planet, atm, ring, moons };
  }

  /* ---------- ships ---------- */
  let mats;
  function materials(q) {
    const h = hullMaps(),
      r = rockMaps();
    const base = (c, o = {}) =>
      std({ ...h, color: c, metalness: 0.55, roughness: 0.8, normalScale: new T.Vector2(0.8, 0.8), ...o });
    const grain = noiseMap(3, 64),
      wear = noiseMap(6, 4),
      gt = {
        normalMap: normalTex(grain, 0.35),
        map: tex((i) => {
          const v = 205 + wear[i] * 24 + grain[i] * 10;
          return [v, v, v];
        }, 1),
        roughnessMap: tex((i) => {
          const v = 120 + wear[i] * 120;
          return [v, v, v];
        }),
      },
      coat = (c, r, m) => std({ ...gt, color: c, roughness: r, metalness: m });
    mats = {
      murmur: base('#4b4550', { metalness: 0.85, roughness: 0.6 }),
      hauler: base('#b9b2a4'),
      orange: base('#c65a36'),
      loom: base('#5a5560', { metalness: 0.7, roughness: 0.85 }),
      dark: base('#3b4342'),
      cock: coat('#56403f', 0.65, 0.5),
      cock2: coat('#241b1e', 0.85, 0.35),
      nose: new T.MeshPhysicalMaterial({
        ...gt,
        color: '#b9b4cc',
        metalness: 0.3,
        roughness: 0.46,
        clearcoat: 0.5,
        clearcoatRoughness: 0.38,
        iridescence: 0.55,
        iridescenceIOR: 1.6,
        normalScale: new T.Vector2(0.25, 0.25),
      }),
      stripe: new T.MeshPhysicalMaterial({
        ...gt,
        color: '#35246e',
        metalness: 0.6,
        roughness: 0.55,
        clearcoat: 0.5,
        clearcoatRoughness: 0.38,
      }),
      ivory: new T.MeshPhysicalMaterial({ ...gt, color: '#efe3cb', metalness: 0.15, roughness: 0.5, clearcoat: 0.4 }),
      gold: glow('#ffb765', 3),
      canopy: new T.MeshPhysicalMaterial({ color: '#4a2a0c', metalness: 0.9, roughness: 0.08, clearcoat: 1 }),
      strip: glow('#8effe0', 1.35),
      jet: glow('#8effe0', 1.9),
      rock: std({ ...r, color: '#b3a79b', metalness: 0.02, roughness: 0.97, normalScale: new T.Vector2(1.3, 1.3) }),
      ice: std({ map: r.map, normalMap: r.normalMap, color: '#cdeef2', metalness: 0, roughness: 0.22, emissive: '#0d2a2e' }),
      coral: glow('#ff3d3a', 5),
      violet: glow('#a24dff', 4.5),
      pink: glow('#ff5f8a', 4),
      mint: glow('#8effe0', 4),
      warm: glow('#ffd9a0', 2.2),
    };
    return mats;
  }
  function claw(len, w, th) {
    // curved blade in the XY plane, root at the origin
    const s = new T.Shape();
    s.moveTo(-w * 0.5, 0);
    s.bezierCurveTo(-w * 0.9, len * 0.5, -w * 0.1, len * 0.85, w * 1.3, len);
    s.bezierCurveTo(w * 0.5, len * 0.75, w * 0.45, len * 0.4, w * 0.6, 0);
    s.closePath();
    return new T.ExtrudeGeometry(s, {
      depth: th,
      bevelEnabled: true,
      bevelThickness: th * 0.5,
      bevelSize: w * 0.12,
      bevelSegments: 2,
      curveSegments: 10,
    }).translate(0, 0, -th / 2);
  }
  const cache = {};
  function thorn() {
    // three hooked blades around a seed-shaped pod
    if (!cache.thorn) {
      const p = [
          [
            lathe([
              [0, -5.2],
              [0.7, -4.4],
              [1.5, -2.6],
              [1.9, -0.4],
              [1.6, 1.8],
              [1.1, 3.2],
              [1.3, 3.6],
              [0, 3.6],
            ]),
            M4(0, 0, 0),
          ],
        ],
        gl = [
          [new T.SphereGeometry(0.62, 16, 12), M4(0, 0, -4.7)],
          [cyl(0.95, 0.95, 0.3, 20), M4(0, 0, 3.6, Math.PI / 2)],
        ];
      for (let i = 0; i < 3; i++) {
        const a = (i * TAU) / 3,
          m = new T.Matrix4().makeRotationZ(a);
        p.push([claw(6.8, 1.7, 0.5), m.clone().multiply(M4(0, 1, 0.6, -0.42))]);
        p.push([box(0.5, 2.6, 2.4), m.clone().multiply(M4(0, 2, 0.4))]);
        p.push([cyl(0.16, 0.24, 3.4, 8), m.clone().multiply(M4(0.55, 3.3, -1.8, Math.PI / 2))]);
        gl.push([box(0.1, 2.6, 0.12), m.clone().multiply(M4(0.1, 4.2, 2.35, -0.42))]);
      }
      cache.thorn = [merge(p, 5), merge(gl, 5)];
    }
    const g = new T.Group();
    g.add(new T.Mesh(cache.thorn[0], mats.murmur), new T.Mesh(cache.thorn[1], mats.coral));
    return g;
  }
  function burr() {
    // slow torpedo carrier: crown of forward spines
    if (!cache.burr) {
      const p = [
          [
            lathe(
              [
                [0, -5],
                [2.4, -5.5],
                [4.6, -3],
                [5.4, 0],
                [4.8, 3.5],
                [3, 6],
                [3.3, 7],
                [0, 7],
              ],
              32,
            ),
          ],
          [new T.TorusGeometry(6.2, 0.7, 10, 40), M4(0, 0, 0.5)],
        ],
        gl = [
          [cyl(2.6, 2.6, 0.4, 24), M4(0, 0, 7, Math.PI / 2)],
          [new T.TorusGeometry(2.7, 0.2, 8, 32), M4(0, 0, -5.4)],
        ];
      for (let i = 0; i < 7; i++) {
        const m = new T.Matrix4().makeRotationZ((i * TAU) / 7);
        p.push([claw(9.5, 1.9, 0.8), m.clone().multiply(M4(0, 5.2, 0.5, -1.05))]);
        gl.push([box(0.5, 0.16, 2.2), m.clone().multiply(M4(0, 5.15, 1.6))]);
      }
      cache.burr = [merge(p, 8), merge(gl, 8)];
    }
    const g = new T.Group();
    g.add(new T.Mesh(cache.burr[0], mats.murmur), new T.Mesh(cache.burr[1], mats.pink));
    return g;
  }
  function hauler() {
    if (!cache.hauler) {
      const p = [
          [box(7, 7, 120), M4(0, 0, 0)],
          [box(20, 13, 20), M4(0, 5, -66)],
          [box(14, 8, 12), M4(0, 14, -62)],
          [box(26, 22, 18), M4(0, 0, 62)],
        ],
        or = [
          [box(20.4, 3, 20.4), M4(0, 8, -66)],
          [box(26.4, 4, 5), M4(0, 5, 60)],
        ],
        ice = [],
        gl = [],
        w = [];
      for (let i = 0; i < 3; i++) {
        const z = -36 + i * 34;
        for (const s of [-1, 1]) {
          ice.push([rockGeo(i * 3 + s, 12), M4(s * 15, 0, z, i, s, 0, [11, 12, 15])]);
          p.push(
            [new T.TorusGeometry(13, 1, 8, 28), M4(s * 15, 0, z - 6)],
            [new T.TorusGeometry(13, 1, 8, 28), M4(s * 15, 0, z + 6)],
          );
        }
        p.push([box(34, 2.4, 3), M4(0, 5, z)]);
      }
      for (const [x, y] of [
        [-8, 6],
        [8, 6],
        [-8, -6],
        [8, -6],
      ]) {
        p.push([cyl(4.2, 5.4, 12, 24), M4(x, y, 74, Math.PI / 2)]);
        gl.push([cyl(3.2, 3.2, 0.5, 24), M4(x, y, 80.1, Math.PI / 2)]);
      }
      for (let i = 0; i < 9; i++) w.push([box(1, 0.7, 0.3), M4(-5.4 + i * 1.35, 15, -68.1)]);
      for (let i = 0; i < 16; i++) w.push([box(0.3, 0.8, 0.8), M4(rnd() < 0.5 ? -10.1 : 10.1, rr(1, 7), rr(-74, -58))]);
      cache.hauler = [merge(p, 22), merge(or, 22), merge(ice, 1), merge(gl, 9), merge(w, 9)];
      cache.hauler[2] = boxUV(cache.hauler[2], 14);
    }
    const g = new T.Group();
    ['hauler', 'orange', 'ice', 'jet', 'warm'].forEach((m, i) => g.add(new T.Mesh(cache.hauler[i], mats[m])));
    return g;
  }
  function gate() {
    const p = [],
      gl = [];
    for (let i = 0; i < 12; i++) {
      const m = new T.Matrix4().makeRotationZ((i * TAU) / 12);
      p.push([box(112, 26, 46), m.clone().multiply(M4(0, 200, 0))], [box(40, 40, 24), m.clone().multiply(M4(0, 214, 0))]);
      gl.push([box(80, 3, 4), m.clone().multiply(M4(0, 186, -14))], [box(80, 3, 4), m.clone().multiply(M4(0, 186, 14))]);
    }
    const g = new T.Group();
    g.add(new T.Mesh(merge(p, 60), mats.hauler), new T.Mesh(merge(gl, 60), mats.mint));
    return g;
  }
  /* the Loom: a 1.8 km spindle; the bow (-Z) hides its heart behind six petals */
  const loomProfile = [
    [0, -820],
    [70, -815],
    [105, -740],
    [92, -600],
    [120, -480],
    [150, -300],
    [132, -160],
    [158, 0],
    [140, 180],
    [150, 330],
    [104, 480],
    [118, 600],
    [70, 760],
    [30, 880],
    [0, 900],
  ];
  const loomR = (z) => {
    for (let i = 1; i < loomProfile.length; i++)
      if (z <= loomProfile[i][1]) {
        const a = loomProfile[i - 1],
          b = loomProfile[i];
        return a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]);
      }
    return 0;
  };
  function loom(q) {
    const g = new T.Group(),
      p = [[lathe(loomProfile, 48)]],
      gl = [];
    for (const z of [-600, -160, 180, 480]) {
      p.push([new T.TorusGeometry(loomR(z) + 6, 11, 10, 60), M4(0, 0, z)]);
      gl.push([new T.TorusGeometry(loomR(z) + 12, 2.2, 6, 80), M4(0, 0, z + 15)]);
    }
    for (let i = 0; i < 9; i++) {
      const m = new T.Matrix4().makeRotationZ((i * TAU) / 9);
      p.push([claw(300, 40, 14), m.clone().multiply(M4(0, 60, 640, 0.95))]);
    }
    g.add(new T.Mesh(merge(p, 90), mats.loom), new T.Mesh(merge(gl, 90), mats.violet));
    const n = [700, 1500, 2600][q],
      im = new T.InstancedMesh(boxUV(box(1, 1, 1), 1), mats.loom, n),
      w = new T.InstancedMesh(box(1, 1, 1), glow('#c79bff', 2.4), n >> 1);
    for (let i = 0; i < n; i++) {
      const z = rr(-780, 740),
        a = rnd() * TAU,
        r = loomR(z),
        s = rnd() ** 3;
      im.setMatrixAt(
        i,
        new T.Matrix4().makeRotationZ(a).multiply(M4(0, r + 1, z, 0, 0, 0, [4 + 22 * s, 4 + 16 * rnd() ** 2, 6 + 46 * s])),
      );
      if (i < n >> 1) {
        const z2 = rr(-740, 700);
        w.setMatrixAt(
          i,
          new T.Matrix4().makeRotationZ(rnd() * TAU).multiply(M4(0, loomR(z2) + 1.5, z2, 0, 0, 0, [rr(1, 2), 2, rr(2, 9)])),
        );
      }
    }
    im.computeBoundingSphere();
    w.computeBoundingSphere();
    g.add(im, w);
    const rings = [];
    for (const [z, d] of [
      [-420, 1],
      [60, -1],
      [420, 1],
    ]) {
      const r = new T.Group(),
        a = [];
      a.push([new T.TorusGeometry(290, 8, 10, 90)]);
      for (let i = 0; i < 4; i++)
        a.push([box(12, 180, 18), new T.Matrix4().makeRotationZ((i * TAU) / 4).multiply(M4(0, 205, 0))]);
      r.add(new T.Mesh(merge(a, 60), mats.murmur));
      r.position.z = z;
      r.userData.d = d;
      g.add(r);
      rings.push(r);
    }
    const petals = [];
    for (let i = 0; i < 6; i++) {
      const s = new T.Mesh(boxUV(claw(125, 60, 8), 60), mats.loom),
        h = new T.Group(),
        o = new T.Group();
      o.rotation.z = (i * TAU) / 6;
      h.position.set(0, 98, -770);
      h.add(s);
      s.rotation.x = Math.PI + 0.28;
      s.position.z = -14;
      o.add(h);
      g.add(o);
      petals.push(h);
    }
    const heart = new T.Mesh(new T.IcosahedronGeometry(52, 3), glow('#b03dff', 5));
    heart.position.z = -835;
    g.add(heart);
    return { group: g, rings, petals, heart };
  }
  function vane() {
    const g = new T.Group(),
      p = [],
      n = 5;
    if (!cache.vane)
      for (let i = 0; i < n; i++) {
        const m = new T.Matrix4().makeRotationZ((i * TAU) / n);
        p.push(
          [claw(34, 9, 3), m.clone().multiply(M4(0, 10, 8, -0.7))],
          [claw(34, 9, 3), m.clone().multiply(M4(0, 10, -8, 0.7))],
        );
      }
    cache.vane ||= [merge(p, 14), new T.IcosahedronGeometry(14, 2)];
    g.add(new T.Mesh(cache.vane[0], mats.murmur), new T.Mesh(cache.vane[1], mats.violet));
    return g;
  }
  function turret() {
    const g = new T.Group();
    cache.turret ||= [
      merge(
        [
          [new T.SphereGeometry(7, 20, 14)],
          [cyl(1.2, 1.6, 20, 10), M4(-2.6, 0, -11, Math.PI / 2)],
          [cyl(1.2, 1.6, 20, 10), M4(2.6, 0, -11, Math.PI / 2)],
        ],
        8,
      ),
      box(6, 1, 1.5).translate(0, 5, -5),
    ];
    g.add(new T.Mesh(cache.turret[0], mats.murmur), new T.Mesh(cache.turret[1], mats.violet));
    return g;
  }
  const missile = () => {
    const g = new T.Group();
    cache.missile ||= [
      merge(
        [
          [cyl(0.22, 0.22, 2.6, 10), M4(0, 0, 0, Math.PI / 2)],
          [box(1.2, 0.06, 0.5), M4(0, 0, 1)],
          [box(0.06, 1.2, 0.5), M4(0, 0, 1)],
        ],
        2,
      ),
      new T.SphereGeometry(0.34, 8, 6).translate(0, 0, 1.5),
    ];
    g.add(new T.Mesh(cache.missile[0], mats.hauler), new T.Mesh(cache.missile[1], mats.mint));
    return g;
  };

  /* The Manta: one broad curved wing. u runs tip to tip (-1..1), v runs front to back (0..1). */
  function mantaAt(u, v, side) {
    const k = Math.abs(u),
      le = -5.2 + 7.4 * k ** 1.7 + 0.9 * Math.exp(-((k / 0.1) ** 2)),
      te = 3.5 - 1.1 * Math.cos(k * Math.PI * 1.5) * (1 - k) + 1.2 * k * k,
      z = le + (te - le) * v;
    const th = (1.25 * Math.exp(-((k / 0.3) ** 2)) + 0.34 * (1 - k)) * Math.sqrt(Math.max(0, v)) * (1 - v) * 2.1 + 0.03 * (1 - k);
    return new V(u * 9, -1.9 * k ** 2.3 + (side > 0 ? th : -th * 0.5), z);
  }
  function mantaPaint() {
    // hand-painted look: crimson, ivory sweeps, pinlines, chips and scuffs
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 1024;
    const g = c.getContext('2d'),
      X = (u) => (u + 1) * 1024;
    g.fillStyle = '#8e1226';
    g.fillRect(0, 0, 2048, 1024);
    const sweep = (a, b, col) => {
      for (const s of [-1, 1]) {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(X(s * a), 0);
        g.bezierCurveTo(X(s * a), 420, X(s * (a + 0.2)), 640, X(s * (a + 0.34)), 1024);
        g.lineTo(X(s * (b + 0.34)), 1024);
        g.bezierCurveTo(X(s * (b + 0.2)), 640, X(s * b), 420, X(s * b), 0);
        g.fill();
      }
    };
    sweep(0.1, 0.27, '#efe3cb');
    sweep(0.3, 0.325, '#efe3cb');
    sweep(0.35, 0.36, '#d99a3c');
    g.fillStyle = '#4b0a18';
    g.fillRect(X(-0.055), 0, 113, 1024);
    g.fillStyle = '#d99a3c';
    g.fillRect(X(-0.062), 0, 7, 1024);
    g.fillRect(X(0.055), 0, 7, 1024);
    g.fillStyle = '#efe3cb';
    g.fillRect(0, 0, 130, 1024);
    g.fillRect(1918, 0, 130, 1024);
    g.fillStyle = '#4b0a18';
    g.fillRect(142, 0, 16, 1024);
    g.fillRect(1890, 0, 16, 1024);
    g.strokeStyle = '#1c0508aa';
    g.lineWidth = 3;
    for (const u of [0.14, 0.24, 0.42, 0.56, 0.7, 0.84])
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(X(s * u), 0);
        g.lineTo(X(s * u), 1024);
        g.stroke();
      }
    for (const y of [170, 430, 690, 880]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(2048, y);
      g.stroke();
    }
    for (let i = 0; i < 900; i++) {
      const x = rnd() * 2048,
        y = rnd() < 0.5 ? rnd() * 60 : rnd() * 1024,
        r = rnd() ** 4 * 9 + 1;
      g.fillStyle = rnd() < 0.6 ? '#8d8a88' : '#2a1012';
      g.globalAlpha = 0.35 + rnd() * 0.5;
      g.beginPath();
      g.ellipse(x, y, r * 0.6, r, rnd() * 3, 0, TAU);
      g.fill();
    }
    for (let i = 0; i < 260; i++) {
      g.globalAlpha = 0.05 + rnd() * 0.1;
      g.fillStyle = '#14060a';
      g.fillRect(rnd() * 2048, 300 + rnd() * 500, 2 + rnd() * 10, 100 + rnd() * 400);
    }
    g.globalAlpha = 1;
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const wave = { t: { value: 0 }, k: { value: 0 } }; // the light that ripples along the back edge
  function manta(inside) {
    if (!cache.manta) {
      const nu = 120,
        nv = 26,
        pos = [],
        uv = [],
        idx = [];
      for (const sd of [1, -1]) {
        const o = pos.length / 3;
        for (let i = 0; i <= nu; i++)
          for (let j = 0; j <= nv; j++) {
            const u = (i / nu) * 2 - 1,
              v = (j / nv) ** 1.5,
              p = mantaAt(u, v, sd);
            pos.push(p.x, p.y, p.z);
            uv.push(i / nu, 1 - v);
          }
        for (let i = 0; i < nu; i++)
          for (let j = 0; j < nv; j++) {
            const q = o + i * (nv + 1) + j,
              r = q + nv + 1;
            sd > 0 ? idx.push(q, q + 1, r, r, q + 1, r + 1) : idx.push(q, r, q + 1, r, r + 1, q + 1);
          }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const rp = [],
        ru = [],
        ri = [];
      for (let i = 0; i <= 90; i++) {
        const u = ((i / 90) * 2 - 1) * 0.93,
          p = mantaAt(u, 1, 1);
        rp.push(p.x, p.y + 0.13, p.z + 0.03, p.x, p.y - 0.16, p.z + 0.03);
        ru.push(u, 0, u, 1);
        if (i < 90) ri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
      }
      const r = new T.BufferGeometry();
      r.setAttribute('position', new T.Float32BufferAttribute(rp, 3));
      r.setAttribute('uv', new T.Float32BufferAttribute(ru, 2));
      r.setIndex(ri);
      const horns = [],
        mach = [],
        lamp = [];
      for (const s of [-1, 1]) {
        const c = new T.CatmullRomCurve3([
            new V(s * 1.15, 0.02, -3.9),
            new V(s * 1.5, 0.16, -5.3),
            new V(s * 1.25, 0.2, -6.5),
            new V(s * 0.8, 0.12, -7.1),
          ]),
          tb = new T.TubeGeometry(c, 24, 0.27, 12),
          p = tb.attributes.position;
        for (let i = 0; i <= 24; i++) {
          const o = c.getPointAt(i / 24),
            k = 1 - (i / 24) ** 2 * 0.85;
          for (let j = 0; j <= 12; j++) {
            const n = i * 13 + j;
            p.setXYZ(n, o.x + (p.getX(n) - o.x) * k, o.y + (p.getY(n) - o.y) * k * 0.6, o.z + (p.getZ(n) - o.z) * k);
          }
        }
        tb.computeVertexNormals();
        horns.push([tb]);
        lamp.push([new T.SphereGeometry(0.09, 10, 8), M4(s * 0.8, 0.12, -7.12)]);
        mach.push(
          [cyl(0.13, 0.13, 2.5, 12), M4(s * 0.42, 1.02, 1.35, Math.PI / 2 + 0.16)],
          [box(0.5, 0.16, 0.9), M4(s * 1.3, 0.74, 0.9, 0.14, 0, -s * 0.3)],
          [cyl(0.3, 0.36, 0.8, 18), M4(s * 0.95, 0.62, 2.1, Math.PI / 2 + 0.2)],
        );
      }
      for (let i = 0; i < 5; i++) mach.push([box(0.62, 0.2, 0.24), M4(0, 1.16 - i * 0.1, 0.55 + i * 0.42, 0.16)]);
      cache.manta = [
        g,
        r,
        merge(horns, 3),
        merge(mach, 2),
        merge(lamp, 1),
        new T.SphereGeometry(1, 36, 22).applyMatrix4(M4(0, 1.02, -0.85, 0.1, 0, 0, [0.62, 0.56, 1.35])),
      ];
      const nm = mats.nose.normalMap.clone();
      nm.repeat.set(9, 5);
      nm.needsUpdate = true;
      mats.manta = new T.MeshPhysicalMaterial({
        map: mantaPaint(),
        normalMap: nm,
        normalScale: new T.Vector2(0.35, 0.35),
        metalness: 0.25,
        roughness: 0.48,
        clearcoat: 0.5,
        clearcoatRoughness: 0.35,
        side: T.DoubleSide,
      });
      mats.ripple = new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: wave,
        vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 q;uniform float t,k;void main(){float a=abs(q.x);float w=.5+.5*sin(a*16.-t*7.);float cell=smoothstep(.06,.16,abs(fract(q.x*13.+.5)-.5));vec3 c=mix(vec3(1.,.08,.45),vec3(1.,.42,.08),smoothstep(.2,1.,w));gl_FragColor=vec4(c*cell*(.3+.9*w*w+k*1.1)*(1.-.45*a),1.);}',
      });
    }
    const c = cache.manta,
      g = new T.Group();
    g.add(new T.Mesh(c[0], mats.manta), new T.Mesh(c[2], mats.ivory), new T.Mesh(c[4], mats.gold));
    if (!inside) g.add(new T.Mesh(c[1], mats.ripple), new T.Mesh(c[3], mats.cock2), new T.Mesh(c[5], mats.canopy));
    return g;
  }

  /* flat plate cut from an outline of [x, z] points */
  function slab(pts, th, bev = 0.12) {
    return new T.ExtrudeGeometry(new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1]))), {
      depth: th,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 2,
    })
      .translate(0, 0, -th / 2)
      .rotateX(Math.PI / 2);
  }
  const tube = (pts, r, n = 20) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new V(...p))), n, r, 8);
  const paint = (c, o = {}) =>
    new T.MeshPhysicalMaterial({
      map: mats.nose.map,
      normalMap: mats.nose.normalMap,
      roughnessMap: mats.nose.roughnessMap,
      color: c,
      metalness: 0.3,
      roughness: 0.72,
      clearcoat: 0.15,
      clearcoatRoughness: 0.5,
      normalScale: new T.Vector2(0.3, 0.3),
      ...o,
    });
  const build = (key, fn) => (inside) => {
    const parts = (cache[key] ||= fn());
    const g = new T.Group();
    for (const [geo, m, rear] of parts) if (!(inside && rear)) g.add(new T.Mesh(geo, m));
    return g;
  };

  /* Lopside: a racer with the pilot on one side and a single giant blade on the other */
  const lopside = build('lopside', () => {
    const white = paint('#eef3f0'),
      teal = paint('#0c8f86', { metalness: 0.5 }),
      gl = glow('#7dfff0', 1.05);
    const flat = (m) => m.multiply(M4(0, 0, 0, -Math.PI / 2));
    return [
      [
        merge(
          [
            [
              lathe(
                [
                  [0, -4.4],
                  [0.7, -4.2],
                  [1.2, -2.9],
                  [1.35, -0.6],
                  [1.15, 2.2],
                  [0.7, 3.6],
                  [0, 3.7],
                ],
                32,
              ),
              M4(-2.4, 0, 0, 0, 0, 0, [1, 0.78, 1]),
            ],
            [claw(12.5, 3, 0.42), flat(M4(3.6, -0.1, 5.2, 0, 0, 0.16))],
          ],
          3,
        ),
        white,
      ],
      [
        merge(
          [
            [
              slab(
                [
                  [-2.2, -0.6],
                  [3.4, -1.6],
                  [4.2, 2.6],
                  [-2.2, 1.7],
                ],
                0.42,
              ),
              M4(0, 0, 0.5),
            ],
            [claw(9.5, 1.1, 0.5), flat(M4(4.1, -0.02, 4.4, 0, 0, 0.16))],
            [box(0.24, 0.5, 5), M4(-2.4, 1, 0.6, 0.03)],
            [claw(3.4, 1.5, 0.16), M4(-3.4, 0.2, 2.4, 0.5, 0, 0.9)],
          ],
          3,
        ),
        teal,
      ],
      [
        merge(
          [
            [cyl(1.15, 1.35, 3.4, 28), M4(0.7, 0.35, 2.8, Math.PI / 2)],
            [cyl(0.5, 0.5, 4.2, 16), M4(2.3, 0.3, 1.8, Math.PI / 2)],
            [box(1.3, 0.3, 1.4), M4(0.7, 1.45, 2.4)],
          ],
          2,
        ),
        mats.cock2,
        1,
      ],
      [new T.SphereGeometry(1, 32, 20).applyMatrix4(M4(-2.4, 0.72, -1.1, 0.08, 0, 0, [0.72, 0.62, 1.7])), mats.canopy, 1],
      [
        merge(
          [
            [cyl(1.02, 1.02, 0.2, 28), M4(0.7, 0.35, 4.6, Math.PI / 2)],
            [cyl(0.36, 0.36, 0.2, 16), M4(2.3, 0.3, 4, Math.PI / 2)],
          ],
          2,
        ),
        gl,
        1,
      ],
      [
        merge(
          [
            [
              tube(
                [
                  [4.1, 0.2, 3.8],
                  [3.6, 0.15, -1],
                  [4.5, -0.1, -5.4],
                  [6.6, -0.4, -7],
                ],
                0.06,
              ),
            ],
            [box(0.05, 0.05, 4.4), M4(-1.2, 0.35, -0.4)],
          ],
          2,
        ),
        gl,
      ],
    ];
  });
  /* Anvil: broad armored front, exposed machinery, built to take hits */
  const anvil = build('anvil', () => {
    const gun = paint('#4a5257', { metalness: 0.65 }),
      lime = paint('#a6d619', { metalness: 0.1 }),
      gl = glow('#c8ff4a', 1.2),
      hull = [],
      str = [],
      mach = [],
      lit = [];
    hull.push(
      [
        slab(
          [
            [-5.4, -3],
            [-4.4, -4.5],
            [4.4, -4.5],
            [5.4, -3],
            [4.9, -1.4],
            [2.2, -0.6],
            [-2.2, -0.6],
            [-4.9, -1.4],
          ],
          1.15,
          0.28,
        ),
      ],
      [
        slab(
          [
            [-1.7, -1.4],
            [1.7, -1.4],
            [2.1, 2.8],
            [1.2, 4.4],
            [-1.2, 4.4],
            [-2.1, 2.8],
          ],
          1.5,
          0.25,
        ),
      ],
    );
    for (const s of [-1, 1]) {
      str.push(
        [box(0.7, 0.08, 3.2), M4(s * 2.9, 0.9, -2.9, 0, s * 0.25)],
        [box(0.24, 0.08, 3.2), M4(s * 3.7, 0.9, -2.8, 0, s * 0.25)],
      );
      hull.push([box(1.7, 1.7, 3.8), M4(s * 3, -0.2, 2.5)], [box(1.6, 0.5, 1.6), M4(s * 2, 0, 1)]);
      mach.push(
        [cyl(0.28, 0.34, 3, 14), M4(s * 3.9, -0.7, -4.4, Math.PI / 2)],
        [cyl(0.2, 0.2, 3.6, 10), M4(s * 0.8, 1.15, 1.2, Math.PI / 2)],
        [cyl(0.75, 0.9, 0.8, 6), M4(s * 3, -0.2, 4.6, Math.PI / 2)],
      );
      lit.push([cyl(0.62, 0.62, 0.12, 6), M4(s * 3, -0.2, 5.02, Math.PI / 2)], [box(1.1, 0.1, 0.08), M4(s * 3.1, 0.1, -4.82)]);
      for (let i = 0; i < 4; i++) mach.push([box(1.3, 0.14, 0.22), M4(s * 3, 0.74, 1.3 + i * 0.75)]);
    }
    for (let i = 0; i < 4; i++) mach.push([box(0.9, 0.5, 0.4), M4(0, 1.1, 0.8 + i * 0.9)]);
    return [
      [merge(hull, 3), gun],
      [merge(str, 3), lime],
      [merge(mach, 2), mats.cock2, 1],
      [merge(lit, 2), gl, 1],
      [new T.SphereGeometry(1, 28, 18).applyMatrix4(M4(0, 0.95, -1.1, 0.05, 0, 0, [0.85, 0.55, 1.25])), mats.canopy, 1],
    ];
  });
  /* Lantern: a glass bell with a light inside, petals behind it and a halo in front */
  const lantern = build('lantern', () => {
    const pearl = paint('#d9c7f2', { iridescence: 0.9, iridescenceIOR: 1.7 }),
      glass = new T.MeshPhysicalMaterial({
        color: '#ffc6ee',
        transparent: true,
        opacity: 0.34,
        metalness: 0.1,
        roughness: 0.06,
        clearcoat: 1,
        depthWrite: false,
      }),
      gl = glow('#ff9df0', 1.1),
      pet = [],
      fil = [];
    for (let i = 0; i < 8; i++) {
      const m = new T.Matrix4().makeRotationZ((i * TAU) / 8 + 0.39);
      pet.push([claw(5.4, 1.5, 0.14), m.clone().multiply(M4(0, 1.3, 0.9, 0.85))]);
      if (i % 2)
        fil.push([
          tube(
            [
              [0, 1, 2],
              [0.3, 1.5, 4.4],
              [-0.3, 1.2, 6.8],
              [0.2, 1.6, 9],
            ],
            0.05,
          ),
          m,
        ]);
    }
    const st = [];
    for (let i = 0; i < 3; i++)
      st.push([
        tube(
          [
            [0, 1.9, 0.2],
            [0, 2.7, -1.6],
            [0, 2.75, -3.4],
          ],
          0.09,
        ),
        new T.Matrix4().makeRotationZ((i * TAU) / 3 + Math.PI),
      ]);
    return [
      [
        merge(
          [
            ...pet,
            [
              lathe(
                [
                  [0, 2.6],
                  [1.1, 2.2],
                  [1.95, 0.9],
                  [2.12, 0.1],
                  [1.9, 0.1],
                  [0, 0.6],
                ],
                40,
              ),
            ],
            ...st,
          ],
          3,
        ),
        pearl,
        1,
      ],
      [new T.TorusGeometry(2.75, 0.035, 10, 96).translate(0, 0, -3.4), gl],
      [merge([[new T.SphereGeometry(0.75, 24, 16), M4(0, -0.2, 0.4)], ...fil], 2), gl, 1],
      [new T.SphereGeometry(2, 40, 26).applyMatrix4(M4(0, 0, 0, 0, 0, 0, [1, 0.92, 1.25])), glass, 1],
    ];
  });
  /* seat = where the hull sits relative to the pilot's eye in cockpit view */
  /* Tumbler: a ball cockpit hung inside two gyroscope rings */
  const tumbler = build('tumbler', () => {
    const cop = paint('#c0713a', { metalness: 0.8, roughness: 0.45 }),
      cream = paint('#f1e6d0'),
      gl = glow('#ffb36b', 1.2);
    return [
      [
        merge(
          [
            [new T.SphereGeometry(1.75, 36, 24), M4(0, 0, 0, 0, 0, 0, [1, 0.9, 1.15])],
            [cyl(0.5, 0.9, 2.2, 20), M4(0, 0, 2.4, Math.PI / 2)],
          ],
          3,
        ),
        cream,
      ],
      [
        merge(
          [
            [new T.TorusGeometry(4.1, 0.34, 12, 72), M4(0, 0, 0.3, 0.42, 0, 0)],
            [new T.TorusGeometry(3.1, 0.24, 12, 64), M4(0, 0, 0.3, -0.9, 0.5, 0)],
            [box(6.4, 0.26, 0.5), M4(0, 0, 0.3)],
          ],
          3,
        ),
        cop,
        1,
      ],
      [
        merge(
          [
            [new T.SphereGeometry(0.42, 16, 12), M4(4.1, 0, 0.3)],
            [new T.SphereGeometry(0.42, 16, 12), M4(-4.1, 0, 0.3)],
            [cyl(0.62, 0.62, 0.15, 20), M4(0, 0, 3.55, Math.PI / 2)],
          ],
          2,
        ),
        gl,
        1,
      ],
      [new T.SphereGeometry(1, 28, 18).applyMatrix4(M4(0, 0.72, -0.75, 0.25, 0, 0, [1, 0.95, 1.05])), mats.canopy, 1],
      [new T.TorusGeometry(1.5, 0.07, 8, 48).translate(0, 0, -1.55), gl],
    ];
  });
  /* Sawtooth: a toothed crescent that throws its own edge */
  const sawtooth = build('sawtooth', () => {
    const ink = paint('#27264a', { metalness: 0.6 }),
      coral = paint('#ff6f61'),
      gl = glow('#ff8a7a', 1.3),
      hull = [],
      teeth = [],
      lit = [];
    for (let i = 0; i <= 12; i++) {
      const a = -0.15 + (i / 12) * (Math.PI + 0.3),
        x = Math.cos(a) * 5.4,
        z = 1.8 - Math.sin(a) * 5.4;
      hull.push([box(1.75, 0.5 - Math.abs(i - 6) * 0.03, 1.9), M4(x, 0, z, 0, a + Math.PI / 2, 0)]);
      teeth.push([
        claw(2.3, 1.2, 0.14),
        new T.Matrix4().compose(
          new V(Math.cos(a) * 6.1, 0, 1.8 - Math.sin(a) * 6.1),
          new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), new V(Math.cos(a), 0, -Math.sin(a))),
          new V(1, 1, 1),
        ),
      ]);
      if (i % 2) lit.push([box(0.7, 0.06, 0.12), M4(Math.cos(a) * 5.1, 0.3, 1.8 - Math.sin(a) * 5.1, 0, a + Math.PI / 2, 0)]);
    }
    return [
      [
        merge(
          [
            ...hull,
            [
              lathe(
                [
                  [0, -4.4],
                  [0.8, -3.6],
                  [1.25, -1.4],
                  [1.1, 1.6],
                  [0.6, 2.8],
                  [0, 2.9],
                ],
                26,
              ),
              M4(0, 0.1, 0.4, 0, 0, 0, [1, 0.7, 1]),
            ],
            [box(9.6, 0.3, 0.8), M4(0, 0, 1.4)],
          ],
          3,
        ),
        ink,
      ],
      [merge(teeth, 2), coral],
      [merge(lit, 2), gl],
      [
        merge(
          [
            [cyl(0.5, 0.5, 0.15, 18), M4(0, 0.1, 3.35, Math.PI / 2)],
            [cyl(0.3, 0.3, 0.15, 14), M4(4.6, 0, 2.6, Math.PI / 2)],
            [cyl(0.3, 0.3, 0.15, 14), M4(-4.6, 0, 2.6, Math.PI / 2)],
          ],
          2,
        ),
        gl,
        1,
      ],
      [new T.SphereGeometry(1, 28, 18).applyMatrix4(M4(0, 0.72, -0.9, 0.08, 0, 0, [0.62, 0.5, 1.3])), mats.canopy, 1],
    ];
  });
  /* Resonator: two long prongs with a live arc humming between them */
  const resonator = build('resonator', () => {
    const cob = paint('#1f4fd1', { metalness: 0.5 }),
      iv = paint('#f4efe2'),
      gl = glow('#a9c8ff', 1.5),
      p = [],
      arc = [];
    for (const s of [-1, 1]) {
      p.push(
        [box(0.7, 0.95, 8.4), M4(s * 2.3, 0, -2.6, 0, s * 0.03)],
        [new T.SphereGeometry(0.62, 18, 12), M4(s * 2.45, 0, -6.9, 0, 0, 0, [0.8, 1, 1.3])],
      );
      arc.push([box(0.06, 0.5, 7.2), M4(s * 1.93, 0, -2.8, 0, s * 0.03)]);
    }
    arc.push(
      [
        tube(
          [
            [-2.1, 0, -6.5],
            [-0.9, 0.35, -6.8],
            [0.3, -0.3, -6.4],
            [1.1, 0.25, -6.8],
            [2.1, 0, -6.5],
          ],
          0.07,
          40,
        ),
      ],
      [
        tube(
          [
            [-2, 0, -4.6],
            [-0.6, -0.3, -4.9],
            [0.7, 0.3, -4.4],
            [2, 0, -4.6],
          ],
          0.05,
          30,
        ),
      ],
    );
    return [
      [merge(p, 3), cob],
      [
        merge(
          [
            [
              lathe(
                [
                  [0, -1.6],
                  [1.1, -1.2],
                  [1.9, 0.4],
                  [2.1, 1.9],
                  [1.3, 3.6],
                  [0, 3.8],
                ],
                30,
              ),
              M4(0, 0, 0.7, 0, 0, 0, [1.25, 0.75, 1]),
            ],
            [box(0.24, 1.9, 2), M4(0, 1.4, 2.7, -0.35)],
            [box(0.2, 1.4, 1.6), M4(1.7, 0.9, 2.8, -0.3, 0, -0.7)],
            [box(0.2, 1.4, 1.6), M4(-1.7, 0.9, 2.8, -0.3, 0, 0.7)],
          ],
          3,
        ),
        iv,
        1,
      ],
      [merge(arc, 2), gl],
      [cyl(0.8, 0.8, 0.15, 24).applyMatrix4(M4(0, 0, 4.5, Math.PI / 2)), gl, 1],
      [new T.SphereGeometry(1, 28, 18).applyMatrix4(M4(0, 1, 0.7, 0.1, 0, 0, [0.85, 0.55, 1.2])), mats.canopy, 1],
    ];
  });
  const SHIPS = [
    {
      id: 'manta',
      name: 'Manta',
      make: manta,
      seat: [0, -1.98, -1.7],
      text: 'The all-rounder. No weak spots.',
      sp: { cd: 14, id: 'lance', name: 'Sunlance', text: 'a burning beam that cuts through everything ahead', c: '#ffc65a' },
      spd: 1,
      turn: 1,
      armor: 1,
      ms: 6,
      dmg: 11,
      rate: 0.1,
      en: 1,
      gun: 2.7,
      ex: [
        [-2.8, -0.2],
        [-1, -0.2],
        [1, -0.2],
        [2.8, -0.2],
      ],
      exz: 3.3,
      trail: [0.8, 0.26, 0.3],
      bars: [3, 3, 3, 3],
    },
    {
      id: 'lopside',
      name: 'Lopside',
      make: lopside,
      seat: [2.4, -1.75, -1.6],
      text: 'A lopsided racer. Fastest of the four, and the thinnest skin.',
      sp: { cd: 10, id: 'slip', name: 'Slipstream', text: 'the world slows to a crawl while you keep moving', c: '#7dfff0' },
      spd: 1.28,
      turn: 1.1,
      armor: 1.45,
      ms: 4,
      dmg: 11,
      rate: 0.1,
      en: 1.3,
      gun: 2.4,
      ex: [
        [0.6, 0.3],
        [1.9, 0.25],
      ],
      exz: 3.9,
      trail: [0.2, 0.8, 0.74],
      bars: [5, 4, 1, 3],
    },
    {
      id: 'anvil',
      name: 'Anvil',
      make: anvil,
      seat: [0, -2.35, -1.5],
      text: 'A flying brick with ten missiles. Slow, tough, hits hard.',
      sp: {
        cd: 11,
        id: 'hammer',
        name: 'Hammerfall',
        text: 'a close-range shockwave that smashes ships, shots and torpedoes',
        c: '#c8ff4a',
      },
      spd: 0.86,
      turn: 0.8,
      armor: 0.55,
      ms: 10,
      dmg: 15,
      rate: 0.115,
      en: 0.8,
      gun: 3.3,
      ex: [
        [-2.5, -0.2],
        [2.5, -0.2],
      ],
      exz: 4.2,
      trail: [0.6, 0.85, 0.16],
      bars: [2, 2, 5, 5],
    },
    {
      id: 'lantern',
      name: 'Lantern',
      make: lantern,
      seat: [0, -0.05, -1.2],
      text: 'Light as glass. Turns on a coin and fires the fastest.',
      sp: {
        cd: 17,
        id: 'swarm',
        name: 'Firefly Swarm',
        text: 'twelve living lights that hunt down their own targets',
        c: '#ff9df0',
      },
      spd: 1.05,
      turn: 1.32,
      armor: 1.2,
      ms: 5,
      dmg: 8.5,
      rate: 0.068,
      en: 1.5,
      gun: 1.7,
      ex: [[0, 0]],
      exz: 3,
      trail: [0.9, 0.4, 0.85],
      bars: [3, 5, 2, 3],
    },
    {
      id: 'tumbler',
      name: 'Tumbler',
      make: tumbler,
      seat: [0, -0.35, -1.9],
      text: 'A ball in a gyroscope. Never quite where they aimed.',
      sp: { cd: 7, id: 'blink', name: 'Blinkstep', text: 'jump far ahead and leave a bomb where you were', c: '#ffb36b' },
      spd: 1.1,
      turn: 1.25,
      armor: 1.1,
      ms: 5,
      dmg: 10,
      rate: 0.09,
      en: 1.3,
      gun: 1.6,
      ex: [[0, 0]],
      exz: 3.6,
      trail: [1, 0.5, 0.2],
      bars: [4, 5, 2, 3],
    },
    {
      id: 'sawtooth',
      name: 'Sawtooth',
      make: sawtooth,
      seat: [0, -1.5, 0.3],
      text: 'A flying blade. Best up close, where it is dangerous.',
      sp: { cd: 8, id: 'saw', name: 'Riptide', text: 'throw a spinning blade that cuts out and back', c: '#ff8a7a' },
      spd: 1.08,
      turn: 1.05,
      armor: 0.9,
      ms: 6,
      dmg: 13,
      rate: 0.115,
      en: 1,
      gun: 4.2,
      ex: [
        [-3.8, 0],
        [0, 0.1],
        [3.8, 0],
      ],
      exz: 3,
      trail: [1, 0.35, 0.3],
      bars: [4, 3, 3, 4],
    },
    {
      id: 'resonator',
      name: 'Resonator',
      make: resonator,
      seat: [0, -1.15, -0.5],
      text: 'A tuning fork full of lightning. Made for crowds.',
      sp: {
        cd: 16,
        id: 'chain',
        name: 'Chain Lightning',
        text: 'a bolt that leaps between eight enemies and stuns them',
        c: '#a9c8ff',
      },
      spd: 0.96,
      turn: 0.95,
      armor: 0.85,
      ms: 7,
      dmg: 12,
      rate: 0.1,
      en: 1.1,
      gun: 2,
      ex: [[0, 0]],
      exz: 4.5,
      trail: [0.35, 0.5, 1.2],
      bars: [3, 3, 4, 4],
    },
  ];

  /* ---------- the other enemy factions. userData.anim(t, e) moves their parts. ---------- */
  let fm;
  const foeMats = () =>
    (fm ||= {
      eel: std({ map: mats.hauler.map, normalMap: mats.hauler.normalMap, color: '#ff7a3d', metalness: 0.2, roughness: 0.5 }),
      eelG: glow('#ffd166', 3),
      bell: new T.MeshPhysicalMaterial({
        color: '#ff9b6b',
        transparent: true,
        opacity: 0.55,
        roughness: 0.12,
        clearcoat: 1,
        side: T.DoubleSide,
        emissive: '#5a1a08',
      }),
      slag: std({ color: '#2c2438', metalness: 0.7, roughness: 0.3, flatShading: true }),
      slagG: glow('#a24dff', 4.5),
      beam: new T.MeshBasicMaterial({
        color: new T.Color(3.4, 1.2, 8),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
      shard: new T.MeshPhysicalMaterial({
        color: '#ffe14d',
        metalness: 0.15,
        roughness: 0.08,
        clearcoat: 1,
        flatShading: true,
        emissive: '#5a4200',
        iridescence: 1,
      }),
      shardG: glow('#fff27a', 1.7),
      facet: std({ color: '#f5f0ff', metalness: 1, roughness: 0.06, flatShading: true }),
      line: new T.LineBasicMaterial({ color: new T.Color(2.2, 1.8, 0.4) }),
    });
  function eel() {
    // Lagoon: a swimming chain of armored segments
    const M = foeMats();
    cache.eel ||= [
      merge(
        [
          [
            lathe(
              [
                [0, -1.7],
                [0.8, -1.4],
                [1.25, -0.2],
                [0.95, 1.2],
                [0.4, 1.6],
                [0, 1.6],
              ],
              18,
            ),
          ],
          [claw(2.4, 1, 0.16), M4(0, 0.7, 0.4, 0.5)],
        ],
        3,
      ),
      new T.TorusGeometry(1.2, 0.13, 8, 24).translate(0, 0, -0.1),
      merge(
        [
          [
            lathe(
              [
                [0, -2.8],
                [0.5, -2.6],
                [1.3, -1.2],
                [1.5, 0.3],
                [0.9, 1.5],
                [0, 1.6],
              ],
              20,
            ),
            M4(0, 0, 0, 0, 0, 0, [1.25, 0.8, 1]),
          ],
          [claw(4.4, 1.6, 0.16), M4(1.1, 0, 0.3, 0.9, 0, -1.25)],
          [claw(4.4, 1.6, 0.16), M4(-1.1, 0, 0.3, 0.9, 0, 1.25)],
        ],
        3,
      ),
      merge(
        [
          [new T.SphereGeometry(0.26, 10, 8), M4(0.75, 0.45, -1.7)],
          [new T.SphereGeometry(0.26, 10, 8), M4(-0.75, 0.45, -1.7)],
        ],
        2,
      ),
    ];
    const c = cache.eel,
      g = new T.Group(),
      seg = [];
    for (let i = 0; i < 7; i++) {
      const o = new T.Group();
      o.add(new T.Mesh(i ? c[0] : c[2], M.eel), new T.Mesh(i ? c[1] : c[3], M.eelG));
      o.scale.setScalar(i ? 1.15 - i * 0.12 : 1.2);
      g.add(o);
      seg.push(o);
    }
    g.userData.anim = (t) =>
      seg.forEach((o, i) => {
        const a = t * 4.4 - i * 0.75;
        o.position.set(Math.sin(a) * i * 0.5, Math.cos(t * 2.4 - i * 0.5) * i * 0.16, i * 2.35 - 5);
        o.rotation.y = -Math.cos(a) * 0.45 * Math.min(1, i * 0.4);
      });
    g.userData.anim(0);
    return g;
  }
  function bell() {
    // Lagoon: a huge drifting jelly that seeds homing polyps
    const M = foeMats();
    if (!cache.bell) {
      const t = [];
      for (let i = 0; i < 9; i++)
        t.push([
          tube(
            [
              [0, 4.6, 0],
              [0.8, 4.2, 5],
              [-0.8, 3.4, 10],
              [0.5, 4, 16],
            ],
            0.22,
            24,
          ),
          new T.Matrix4().makeRotationZ((i * TAU) / 9),
        ]);
      cache.bell = [
        new T.SphereGeometry(7, 40, 20, 0, TAU, 0, Math.PI * 0.56).rotateX(-Math.PI / 2),
        merge(t, 4),
        merge(
          [
            [new T.TorusGeometry(6.7, 0.3, 8, 60), M4(0, 0, 1.2)],
            [new T.IcosahedronGeometry(2.3, 2), M4(0, 0, -1.6)],
          ],
          4,
        ),
      ];
    }
    const c = cache.bell,
      g = new T.Group(),
      b = new T.Mesh(c[0], M.bell),
      t = new T.Mesh(c[1], M.eel),
      l = new T.Mesh(c[2], M.eelG);
    g.add(b, t, l);
    g.userData.anim = (q) => {
      const p = Math.sin(q * 2.2);
      b.scale.set(1 + p * 0.1, 1 + p * 0.1, 1 - p * 0.14);
      l.scale.set(1 + p * 0.1, 1 + p * 0.1, 1);
      t.scale.set(1 - p * 0.16, 1 - p * 0.16, 1 + p * 0.16);
      t.rotation.z = q * 0.3;
    };
    return g;
  }
  function slag() {
    // Ember: obsidian plates floating around a violet core
    const M = foeMats();
    if (!cache.slag) {
      const p = [];
      for (let i = 0; i < 6; i++)
        p.push([
          new T.TetrahedronGeometry(3.3),
          new T.Matrix4().makeRotationZ((i * TAU) / 6).multiply(M4(0, 3.3, (i % 2) * 2.2 - 1, 0.5, i, 0.3, [0.8, 1.1, 1.7])),
        ]);
      p.push([new T.ConeGeometry(1.9, 6, 5), M4(0, 0, -5, -Math.PI / 2)]);
      cache.slag = [merge(p, 4), new T.IcosahedronGeometry(2.3, 1)];
    }
    const g = new T.Group(),
      a = new T.Mesh(cache.slag[0], M.slag),
      k = new T.Mesh(cache.slag[1], M.slagG);
    g.add(a, k);
    g.userData.anim = (t) => {
      a.rotation.z = t * 0.5;
      k.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
    };
    return g;
  }
  function crucible() {
    // Ember: counter-turning hexagon rings that focus a beam
    const M = foeMats();
    cache.crucible ||= [
      new T.TorusGeometry(10, 1.7, 5, 6),
      new T.TorusGeometry(6.6, 1.2, 5, 6),
      merge([[cyl(1.2, 2.6, 9, 6), M4(0, 0, -5, Math.PI / 2)], [box(20, 0.9, 1.6)], [box(0.9, 20, 1.6)]], 4),
      new T.IcosahedronGeometry(3.1, 1),
      cyl(1, 1, 1, 12)
        .rotateX(Math.PI / 2)
        .translate(0, 0, -0.5),
    ];
    const c = cache.crucible,
      g = new T.Group(),
      a = new T.Mesh(c[0], M.slag),
      b = new T.Mesh(c[1], M.slag),
      beam = new T.Mesh(c[4], M.beam);
    beam.visible = false;
    beam.position.z = -10;
    beam.frustumCulled = false;
    g.add(a, b, new T.Mesh(c[2], M.slag), new T.Mesh(c[3], M.slagG), beam);
    g.userData.beam = beam;
    g.userData.anim = (t) => {
      a.rotation.z = t * 0.7;
      b.rotation.z = -t * 1.2;
      b.rotation.x = Math.sin(t) * 0.3;
    };
    return g;
  }
  function shard() {
    // Sugarglass: a crystal burst that blinks from place to place
    const M = foeMats();
    if (!cache.shard) {
      const p = [];
      for (let i = 0; i < 9; i++) {
        const y = 1 - (i / 8) * 2,
          a = i * 2.4,
          r = Math.sqrt(1 - y * y),
          d = new V(Math.cos(a) * r, y, Math.sin(a) * r);
        p.push([
          new T.OctahedronGeometry(1),
          new T.Matrix4().compose(
            d.clone().multiplyScalar(2.6),
            new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), d),
            new V(0.75, 3 + (i % 3), 0.75),
          ),
        ]);
      }
      cache.shard = [merge(p, 3), new T.OctahedronGeometry(1.5)];
    }
    const g = new T.Group(),
      a = new T.Mesh(cache.shard[0], M.shard),
      k = new T.Mesh(cache.shard[1], M.shardG);
    g.add(a, k);
    g.userData.anim = (t) => {
      a.rotation.set(t * 0.9, t * 1.3, 0);
    };
    return g;
  }
  function facet() {
    // Sugarglass: a mirrored gem that lays mines and shatters into splinters
    const M = foeMats();
    cache.facet ||= [
      new T.IcosahedronGeometry(8.5, 1),
      new T.EdgesGeometry(new T.IcosahedronGeometry(8.7, 1)),
      new T.TorusGeometry(12.5, 0.35, 6, 60),
    ];
    const c = cache.facet,
      g = new T.Group(),
      a = new T.Group(),
      r = new T.Mesh(c[2], M.shardG);
    a.add(new T.Mesh(c[0], M.facet), new T.LineSegments(c[1], M.line));
    g.add(a, r);
    g.userData.anim = (t) => {
      a.rotation.set(t * 0.3, t * 0.45, 0);
      r.rotation.set(Math.PI / 2 + Math.sin(t * 0.6) * 0.5, t * 0.4, 0);
    };
    return g;
  }
  /* Nightbloom: flutterers, healers and a boss in flower */
  let gm;
  const gardenMats = () =>
    (gm ||= {
      leaf: std({ map: mats.hauler.map, normalMap: mats.hauler.normalMap, color: '#3f8f4a', metalness: 0.15, roughness: 0.55 }),
      wing: new T.MeshPhysicalMaterial({
        color: '#ff5fa8',
        transparent: true,
        opacity: 0.72,
        roughness: 0.25,
        iridescence: 1,
        side: T.DoubleSide,
        emissive: '#5a0830',
      }),
      petal: std({ color: '#ff7fb8', roughness: 0.5, side: T.DoubleSide, emissive: '#4a0a26' }),
      lime: glow('#d8ff5a', 2.4),
      steel: std({ map: mats.loom.map, normalMap: mats.loom.normalMap, color: '#8b98b8', metalness: 0.85, roughness: 0.4 }),
      volt: glow('#ffe95a', 2.6),
      arc: glow('#bcd0ff', 2.6),
    });
  function moth() {
    const M = gardenMats();
    cache.moth ||= [
      merge(
        [
          [
            lathe(
              [
                [0, -3.4],
                [0.6, -2.8],
                [0.9, -1],
                [0.7, 1.4],
                [0.25, 3.6],
                [0, 3.7],
              ],
              18,
            ),
          ],
          [claw(2.6, 0.4, 0.1), M4(0.3, 0.4, -2.8, -1.1, 0, -0.5)],
          [claw(2.6, 0.4, 0.1), M4(-0.3, 0.4, -2.8, -1.1, 0, 0.5)],
        ],
        3,
      ),
      merge(
        [
          [
            slab(
              [
                [0, -1.6],
                [2.4, -3.4],
                [6.6, -3.6],
                [7.4, -1.6],
                [5.6, 0.2],
                [2, 0.8],
                [0, 0.9],
              ],
              0.05,
              0.03,
            ),
          ],
          [
            slab(
              [
                [0, 0.4],
                [2.6, 1],
                [4.8, 2.6],
                [4.2, 4.8],
                [2, 3.8],
                [0, 1.6],
              ],
              0.05,
              0.03,
            ),
          ],
        ],
        3,
      ),
      merge(
        [
          [new T.SphereGeometry(0.34, 12, 8), M4(0.42, 0.25, -2.9)],
          [new T.SphereGeometry(0.34, 12, 8), M4(-0.42, 0.25, -2.9)],
          [new T.SphereGeometry(0.5, 12, 8), M4(0, 0, 3.3)],
        ],
        2,
      ),
    ];
    const c = cache.moth,
      g = new T.Group(),
      a = new T.Group(),
      b = new T.Group();
    a.add(new T.Mesh(c[1], M.wing));
    const w = new T.Mesh(c[1], M.wing);
    w.scale.x = -1;
    b.add(w);
    g.add(new T.Mesh(c[0], M.leaf), a, b, new T.Mesh(c[2], M.lime));
    g.userData.anim = (t) => {
      const f = Math.sin(t * 11) * 0.75;
      a.rotation.z = f;
      b.rotation.z = -f;
    };
    return g;
  }
  function nurse() {
    const M = gardenMats();
    if (!cache.nurse) {
      const p = [],
        l = [[cyl(0.5, 1.1, 9, 12), M4(0, 0, 6, Math.PI / 2)]];
      for (let i = 0; i < 9; i++)
        p.push([claw(8, 4.4, 0.3), new T.Matrix4().makeRotationZ((i * TAU) / 9).multiply(M4(0, 1.6, 0, 0.55))]);
      for (let i = 0; i < 4; i++)
        l.push([claw(6, 2, 0.3), new T.Matrix4().makeRotationZ((i * TAU) / 4).multiply(M4(0, 0.5, 7, 0.8))]);
      cache.nurse = [merge(p, 5), merge(l, 5), new T.IcosahedronGeometry(3, 3)];
    }
    const c = cache.nurse,
      g = new T.Group(),
      a = new T.Mesh(c[0], M.petal),
      k = new T.Mesh(c[2], M.lime);
    g.add(a, new T.Mesh(c[1], M.leaf), k);
    g.userData.anim = (t) => {
      a.rotation.z = t * 0.5;
      k.scale.setScalar(1 + Math.sin(t * 5) * 0.12);
    };
    return g;
  }
  const orchidPetal = () => {
    const M = gardenMats(),
      g = new T.Group();
    g.add(
      new T.Mesh((cache.opet ||= boxUV(claw(46, 22, 2), 14)), M.petal),
      new T.Mesh((cache.opetG ||= new T.IcosahedronGeometry(5.5, 2).translate(0, 26, 0)), M.lime),
    );
    g.children.forEach((m) => (m.position.y = -26));
    return g;
  };
  const orchidCore = () => {
    const g = new T.Group();
    g.add(new T.Mesh((cache.ocore ||= new T.IcosahedronGeometry(15, 3)), gardenMats().lime));
    return withShell(g, 24, '#d8ff5a');
  };
  /* Stormglass: living coils */
  function arclet() {
    const M = gardenMats();
    if (!cache.arclet) {
      const p = [[new T.TorusGeometry(2, 0.5, 10, 28), M4(0, 0, 1)]];
      for (let i = 0; i < 3; i++)
        p.push([
          tube(
            [
              [0, 2, 1],
              [0, 3.6, -1.2],
              [0, 2.6, -4.2],
              [0, 0.9, -5.4],
            ],
            0.28,
          ),
          new T.Matrix4().makeRotationZ((i * TAU) / 3),
        ]);
      cache.arclet = [merge(p, 3), new T.IcosahedronGeometry(1.35, 2)];
    }
    const g = new T.Group(),
      a = new T.Mesh(cache.arclet[0], M.steel),
      k = new T.Mesh(cache.arclet[1], M.volt);
    g.add(a, k);
    g.userData.anim = (t) => {
      a.rotation.z = t * 3;
      k.scale.setScalar(1 + Math.sin(t * 31) * 0.18);
    };
    return g;
  }
  function thunder() {
    const M = gardenMats();
    cache.thunder ||= [
      merge(
        [0, 1, 2, 3, 4]
          .map((i) => [new T.TorusGeometry(8.4 - i * 1.25, 1.15, 10, 44), M4(0, 0, 6 - i * 3.2)])
          .concat([[cyl(1.4, 3, 18, 14), M4(0, 0, 0, Math.PI / 2)]]),
        6,
      ),
      new T.IcosahedronGeometry(3, 2).translate(0, 0, -10.5),
      merge(
        [0, 1, 2, 3].map((i) => [new T.TorusGeometry(7.6 - i * 1.25, 0.22, 6, 44), M4(0, 0, 4.4 - i * 3.2)]),
        4,
      ),
    ];
    const c = cache.thunder,
      g = new T.Group(),
      k = new T.Mesh(c[1], M.volt);
    g.add(new T.Mesh(c[0], M.steel), k, new T.Mesh(c[2], M.arc));
    g.userData.anim = (t) => k.scale.setScalar(1 + Math.sin(t * 23) * 0.05);
    return g;
  }
  const pylon = () => {
    const M = gardenMats(),
      g = new T.Group();
    g.add(
      new T.Mesh(
        (cache.pylon ||= merge(
          [
            [cyl(3, 6, 30, 8)],
            [new T.TorusGeometry(7, 1.2, 8, 30), M4(0, 9, 0, Math.PI / 2)],
            [new T.TorusGeometry(5.6, 1, 8, 30), M4(0, 14, 0, Math.PI / 2)],
          ],
          8,
        )),
        M.steel,
      ),
      new T.Mesh((cache.pylonG ||= new T.IcosahedronGeometry(6, 2).translate(0, 19, 0)), M.volt),
    );
    return g;
  };
  const engineCore = () => {
    const g = thunder();
    g.children.forEach((m) => m.scale.setScalar(2.6));
    g.userData.anim = null;
    return withShell(g, 34, '#bcd0ff');
  };
  /* rescue pods, storm rods */
  const pod = () => {
    const g = new T.Group();
    g.add(
      new T.Mesh(
        (cache.pod ||= merge(
          [[new T.CapsuleGeometry(2.2, 3.4, 8, 20), M4(0, 0, 0, Math.PI / 2)], [box(6.4, 0.3, 1.4)], [box(0.3, 6.4, 1.4)]],
          3,
        )),
        mats.hauler,
      ),
      new T.Mesh((cache.podG ||= new T.TorusGeometry(2.35, 0.2, 8, 30)), mats.mint),
    );
    return g;
  };
  const rod = () => {
    const M = gardenMats(),
      g = new T.Group();
    if (!cache.rod) {
      const p = [[cyl(3, 10, 120, 10)]];
      for (let i = 0; i < 5; i++) p.push([new T.TorusGeometry(16 - i * 2, 1.8, 8, 40), M4(0, -34 + i * 19, 0, Math.PI / 2)]);
      cache.rod = [merge(p, 20), new T.IcosahedronGeometry(9, 2).translate(0, 66, 0)];
    }
    const z = new T.Mesh((cache.shell ||= new T.IcosahedronGeometry(1, 5)), (mats.zone ||= shellMat('#2c3868')));
    z.material.side = T.DoubleSide;
    z.scale.setScalar(170);
    const k = new T.Mesh(cache.rod[1], glow('#6a78a8', 0.7));
    g.add(new T.Mesh(cache.rod[0], M.steel), k, z);
    g.userData = { k, z };
    return g;
  };
  const sawBlade = () => {
    const g = new T.Group();
    if (!cache.blade) {
      const p = [[new T.TorusGeometry(7, 0.9, 6, 40), M4(0, 0, 0, Math.PI / 2)]];
      for (let i = 0; i < 10; i++)
        p.push([claw(5, 2.4, 0.4), new T.Matrix4().makeRotationY((i * TAU) / 10).multiply(M4(0, 0, -7, -Math.PI / 2))]);
      cache.blade = merge(p, 3);
    }
    g.add(new T.Mesh(cache.blade, (mats.blade ||= glow('#ff8a7a', 1.6))));
    return g;
  };
  const polyp = () => {
    const M = foeMats(),
      g = new T.Group();
    g.add(
      new T.Mesh((cache.polyp ||= new T.SphereGeometry(1.7, 18, 10, 0, TAU, 0, 1.9).rotateX(-Math.PI / 2)), M.bell),
      new T.Mesh((cache.polypG ||= new T.SphereGeometry(0.7, 10, 8)), M.eelG),
    );
    return g;
  };
  const mine = () => {
    const M = foeMats(),
      g = new T.Group();
    g.add(
      new T.Mesh(
        (cache.mine ||= merge(
          [0, 1, 2].map((i) => [
            new T.OctahedronGeometry(1),
            M4(0, 0, 0, i === 1 ? Math.PI / 2 : 0, 0, i === 2 ? Math.PI / 2 : 0, [0.6, 3, 0.6]),
          ]),
          2,
        )),
        M.shard,
      ),
      new T.Mesh((cache.mineG ||= new T.OctahedronGeometry(1.1)), M.shardG),
    );
    return g;
  };

  /* ---------- bosses, pickups, practice pieces ---------- */
  const shellMat = (c) =>
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { c: { value: new T.Color(c) } },
      vertexShader:
        'varying float f;void main(){vec4 m=modelViewMatrix*vec4(position,1.);f=1.-abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}',
      fragmentShader: 'varying float f;uniform vec3 c;void main(){gl_FragColor=vec4(c*(pow(f,2.5)*1.6+.05),1.);}',
    });
  const withShell = (g, r, c) => {
    const m = new T.Mesh((cache.shell ||= new T.IcosahedronGeometry(1, 5)), (mats['sh' + c] ||= shellMat(c)));
    m.scale.setScalar(r);
    g.add(m);
    g.userData.shell = m;
    return g;
  };
  const bud = () => {
    const g = new T.Group(),
      p = [];
    if (!cache.bud) {
      for (let i = 0; i < 5; i++)
        p.push([claw(13, 5, 1), new T.Matrix4().makeRotationZ((i * TAU) / 5).multiply(M4(0, 4, 4, -0.75))]);
      cache.bud = [merge(p, 8), new T.IcosahedronGeometry(6, 2)];
    }
    g.add(new T.Mesh(cache.bud[0], mats.murmur), new T.Mesh(cache.bud[1], mats.coral));
    return g;
  };
  function briar() {
    const g = new T.Group();
    if (!cache.briar) {
      const p = [[new T.TorusKnotGeometry(31, 4.2, 200, 10, 2, 5)]];
      for (let i = 0; i < 14; i++) {
        const y = 1 - (i / 13) * 2,
          a = i * 2.4,
          r = Math.sqrt(1 - y * y),
          d = new V(Math.cos(a) * r, y, Math.sin(a) * r);
        p.push([
          claw(44, 6, 2),
          new T.Matrix4().compose(
            d.clone().multiplyScalar(26),
            new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), d),
            new V(1, 1, 1),
          ),
        ]);
      }
      cache.briar = [merge(p, 20)];
    }
    g.add(new T.Mesh(cache.briar[0], mats.murmur));
    return g;
  }
  const briarCore = () => {
    const g = new T.Group();
    g.add(new T.Mesh((cache.bcore ||= new T.IcosahedronGeometry(14, 3)), mats.coral));
    return withShell(g, 23, '#ff5a6a');
  };
  function fathomPart(head) {
    eel();
    const M = foeMats(),
      c = cache.eel,
      g = new T.Group();
    g.add(new T.Mesh(head ? c[2] : c[0], M.eel), new T.Mesh(head ? c[3] : c[1], M.eelG));
    g.children.forEach((m) => m.scale.setScalar(head ? 11 : 8.5));
    return head ? withShell(g, 27, '#ffb04a') : g;
  }
  const prismCore = () => {
    const g = facet();
    g.children.forEach((m) => m.scale.setScalar(2.7));
    return withShell(g, 36, '#fff27a');
  };
  const prismOrb = () => {
    const g = shard();
    g.children.forEach((m) => m.scale.setScalar(1.7));
    return g;
  };
  const goldBeam = () => {
    const m = new T.Mesh(
      (cache.gbeam ||= cyl(1, 1, 1, 12)
        .rotateX(Math.PI / 2)
        .translate(0, 0, -0.5)),
      (mats.gbeam ||= new T.MeshBasicMaterial({
        color: new T.Color(7, 5.6, 1.2),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      })),
    );
    m.frustumCulled = false;
    m.visible = false;
    return m;
  };
  const PICK = {
    repair: ['#7dffb0', 'Repair'],
    ammo: ['#ffb45a', 'Missiles'],
    over: ['#ff5f8a', 'Overdrive'],
    surge: ['#6ac8ff', 'Shield surge'],
  };
  function pickup(k) {
    const g = new T.Group(),
      m = (mats['pk' + k] ||= glow(PICK[k][0], 2.4));
    const geo = (cache['pk' + k] ||= {
      repair: () => merge([[box(4.2, 1.3, 1.3)], [box(1.3, 4.2, 1.3)]], 2),
      ammo: () =>
        merge(
          [-1.4, 0, 1.4].map((x) => [cyl(0.12, 0.55, 3.6, 10), M4(x, 0, 0)]),
          2,
        ),
      over: () =>
        merge(
          [
            [new T.OctahedronGeometry(1.5), M4(0, 0.9, 0, 0, 0, 0, [0.8, 1.5, 0.8])],
            [new T.OctahedronGeometry(1.5), M4(0, -0.9, 0, 0, 0, 0, [0.8, 1.5, 0.8])],
          ],
          2,
        ),
      surge: () => new T.TorusGeometry(1.7, 0.5, 8, 6),
    }[k]());
    g.add(new T.Mesh(geo, m), new T.Mesh((cache.pring ||= new T.TorusGeometry(4.4, 0.16, 8, 48)), m));
    return withShell(g, 4.4, PICK[k][0]);
  }
  const lance = () => {
    const g = new T.Group(),
      geo = cyl(1, 1, 1, 18)
        .rotateX(Math.PI / 2)
        .translate(0, 0, -0.5),
      m = (c, o) =>
        new T.MeshBasicMaterial({
          color: new T.Color(...c),
          transparent: true,
          opacity: o,
          blending: T.AdditiveBlending,
          depthWrite: false,
        });
    for (const [c, o, r] of [
      [[2.6, 1.9, 0.9], 0.9, 0.4],
      [[1.1, 0.46, 0.08], 0.5, 1],
    ]) {
      const b = new T.Mesh(geo, m(c, o));
      b.scale.set(r, r, 1);
      b.frustumCulled = false;
      g.add(b);
    }
    g.visible = false;
    return g;
  };
  const wavefront = () => {
    const m = new T.Mesh((cache.shell ||= new T.IcosahedronGeometry(1, 5)), shellMat('#c8ff4a'));
    m.material.side = T.DoubleSide;
    m.frustumCulled = false;
    m.visible = false;
    return m;
  };
  const firefly = () => {
    const g = new T.Group();
    g.add(new T.Mesh((cache.ffly ||= new T.IcosahedronGeometry(0.55, 2)), (mats.ffly ||= glow('#ff9df0', 2.2))));
    return g;
  };
  const hoop = () => {
    const g = new T.Group();
    g.add(new T.Mesh((cache.hoop ||= new T.TorusGeometry(30, 1.3, 10, 72)), mats.jet));
    return g;
  };
  const dummy = () => {
    const g = mine();
    g.children.forEach((m) => m.scale.setScalar(2.6));
    return g;
  };
  /* geometry that is shared between missions and must survive clean-up */
  const kept = () =>
    new Set(
      Object.values(cache)
        .flat(4)
        .filter((x) => x && x.isBufferGeometry),
    );

  /* ---------- cockpit ---------- */
  function cockpit(q) {
    const g = new T.Group(),
      shell = [],
      dark = [],
      trim = [];
    const rib = (pts, w, d, list = shell) => {
      // flattened tube that follows a curve
      const c = new T.CatmullRomCurve3(pts.map((a) => new V(...a))),
        n = 40,
        fr = c.computeFrenetFrames(n),
        pos = [],
        idx = [],
        prof = [
          [-1, -0.55],
          [-0.7, -1],
          [0.7, -1],
          [1, -0.55],
          [1, 0.55],
          [0.7, 1],
          [-0.7, 1],
          [-1, 0.55],
        ];
      for (let i = 0; i <= n; i++) {
        const o = c.getPointAt(i / n),
          t = fr.tangents[i],
          out = o
            .clone()
            .sub(new V(0, -0.15, 0.15))
            .normalize(),
          side = new V().crossVectors(t, out).normalize(),
          up = new V().crossVectors(side, t);
        for (const [a, b] of prof) {
          const v = o
            .clone()
            .addScaledVector(side, a * w)
            .addScaledVector(up, b * d);
          pos.push(v.x, v.y, v.z);
        }
      }
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 8; j++) {
          const a = i * 8 + j,
            b = i * 8 + ((j + 1) % 8);
          idx.push(a, b, a + 8, b, b + 8, a + 8);
        }
      const e = new T.BufferGeometry();
      e.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      e.setIndex(idx);
      const f = e.toNonIndexed();
      f.computeVertexNormals();
      f.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(f.attributes.position.count * 2), 2));
      list.push([f]);
    };
    for (const s of [-1, 1]) {
      rib(
        [
          [s * 0.52, -0.46, -0.98],
          [s * 0.7, -0.1, -0.9],
          [s * 0.72, 0.32, -0.68],
          [s * 0.5, 0.62, -0.34],
          [s * 0.3, 0.72, 0.1],
        ],
        0.026,
        0.032,
      );
      rib(
        [
          [s * 0.52, -0.44, -0.97],
          [s * 0.85, -0.34, -0.62],
          [s * 1.02, -0.28, -0.1],
          [s * 1.02, -0.26, 0.3],
        ],
        0.05,
        0.05,
      );
      rib(
        [
          [s * 0.93, -0.34, -0.48],
          [s * 1.04, 0.1, -0.36],
          [s * 0.9, 0.5, -0.16],
          [s * 0.55, 0.74, 0.02],
        ],
        0.02,
        0.028,
      );
      trim.push([box(0.005, 0.13, 0.01), M4(s * 0.668, -0.2, -0.888, 0.2, 0, -s * 0.36)]);
    }
    rib(
      [
        [-0.53, 0.6, -0.36],
        [-0.2, 0.69, -0.44],
        [0.2, 0.69, -0.44],
        [0.53, 0.6, -0.36],
      ],
      0.035,
      0.025,
    );
    // dashboard: extruded brow with three instrument bays
    const br = new T.Shape();
    br.moveTo(-0.74, -0.56);
    br.lineTo(-0.7, -0.36);
    br.quadraticCurveTo(-0.5, -0.3, -0.3, -0.285);
    br.lineTo(-0.2, -0.25);
    br.lineTo(0.2, -0.25);
    br.lineTo(0.3, -0.285);
    br.quadraticCurveTo(0.5, -0.3, 0.7, -0.36);
    br.lineTo(0.74, -0.56);
    br.closePath();
    dark.push([
      new T.ExtrudeGeometry(br, { depth: 0.16, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 3 }),
      M4(0, -0.06, -0.98),
    ]);
    const edge = [];
    shell.push([box(1.36, 0.3, 0.05), M4(0, -0.5, -0.8, -0.42)], [box(2.2, 0.08, 1.3), M4(0, -0.86, -0.4)]);
    for (const s of [-1, 1]) {
      shell.push([box(0.3, 0.16, 0.8), M4(s * 0.78, -0.52, -0.34, 0, 0, s * 0.22)]);
      dark.push([box(0.24, 0.03, 0.6), M4(s * 0.75, -0.43, -0.36, 0, 0, s * 0.22)]);
      for (let i = 0; i < 10; i++)
        shell.push([
          i % 3 ? cyl(0.01, 0.012, 0.02, 10) : box(0.03, 0.02, 0.014),
          M4(s * (0.69 + (i % 2) * 0.1), -0.415 + (i % 2) * 0.02, -0.58 + i * 0.05, 0, 0, s * 0.22),
        ]);
    }
    for (let i = 0; i < 4; i++) dark.push([box(0.05, 0.022, 0.02), M4(-0.09 + i * 0.06, -0.292, -0.79, -0.42)]);
    // nose of the ship ahead of the canopy, offset sensor boom on the right
    const seat = new T.Group();
    g.add(seat);
    const setHull = (k) => {
      seat.clear();
      const h = SHIPS[k],
        o = h.make(true);
      o.position.set(...h.seat);
      seat.add(o);
    };
    for (const s of [-1, 1]) edge.push([box(0.28, 0.006, 0.006), M4(s * 0.47, -0.4, -0.815, 0, s * 0.1, -s * 0.17)]);
    edge.push([box(0.36, 0.005, 0.005), M4(0, -0.302, -0.835)]);
    const lit = new T.Mesh(merge(edge, 2), glow('#ffb765', 1.3));
    g.add(lit);
    const a = new T.Mesh(merge(shell, 0.9), mats.cock),
      b = new T.Mesh(merge(dark, 0.7), mats.cock2),
      t = new T.Mesh(merge(trim, 1), glow('#ffb765', 0.9));
    g.add(a, b, t);
    [a, b].forEach((m) => {
      m.castShadow = m.receiveShadow = true;
    });
    // instrument screens
    const screens = [
      [-0.28, 0.225],
      [0, 0.245],
      [0.28, 0.225],
    ].map(([x, w], i) => {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 256;
      const tx = new T.CanvasTexture(c);
      tx.colorSpace = T.SRGBColorSpace;
      tx.anisotropy = 4;
      const f = new T.Mesh(box(w + 0.03, w * 0.8 + 0.03, 0.03), mats.cock2),
        m = new T.Mesh(
          new T.PlaneGeometry(w, w * 0.8),
          new T.MeshBasicMaterial({ map: tx, color: new T.Color(1.15, 1.15, 1.15) }),
        );
      const h = new T.Group();
      h.add(f, m);
      m.position.z = 0.0165;
      h.position.set(x, -0.385, -0.775 + Math.abs(x) * 0.12);
      h.rotation.set(-0.3, -x * 0.75, 0);
      g.add(h);
      f.castShadow = f.receiveShadow = true;
      return { ctx: c.getContext('2d'), tex: tx, mesh: m };
    });
    // control stick
    const st = new T.Group();
    st.add(
      new T.Mesh(
        merge(
          [
            [cyl(0.014, 0.02, 0.2, 14), M4(0, 0, 0)],
            [new T.CapsuleGeometry(0.026, 0.08, 6, 14), M4(0, 0.13, 0, -0.2)],
            [box(0.03, 0.02, 0.03), M4(0, 0.19, -0.02)],
          ],
          0.3,
        ),
        mats.cock2,
      ),
      new T.Mesh(cyl(0.008, 0.008, 0.012, 10).translate(0, 0.205, -0.015), mats.coral),
    );
    st.position.set(0.0, -0.74, -0.5);
    g.add(st);
    // canopy glass: smudges and reflections, plus cracks that appear with hull damage
    const glass = new T.Mesh(
      new T.SphereGeometry(1.25, 48, 32, 0, TAU, 0, Math.PI * 0.62),
      new T.ShaderMaterial({
        side: T.BackSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        defines: { OCT: 4 },
        uniforms: {
          sun: { value: new V() },
          crack: { value: 0 },
          env: { value: null },
          smudge: { value: null },
          rot: { value: new T.Matrix3() },
        },
        vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          GN +
          mapSphere +
          `varying vec3 p;uniform sampler2D smudge;uniform vec3 sun;uniform float crack;uniform samplerCube env;uniform mat3 rot;
    float cr(vec2 u,float s){float d=9.;vec2 i=floor(u),f=fract(u);vec2 a=vec2(9.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 o=vec2(h31(vec3(i+g,s)),h31(vec3(i+g,s+5.)));float e=length(g+o-f);if(e<a.x){a.y=a.x;a.x=e;}else a.y=min(a.y,e);}return a.y-a.x;}
    void main(){vec3 d=normalize(p);float sm=texture2D(smudge,uvOf(d)).r;float s=max(dot(d,sun),0.);
    vec3 c=vec3(1.,.86,.7)*(pow(s,5.)*sm*.16+pow(s,60.)*sm*.7);
    vec3 r=rot*reflect(d,normalize(d+vec3(0.,.35,.1)));c+=textureCube(env,r,3.).rgb*.05;
    if(crack>0.){vec2 u=d.xy/max(-d.z,.2);vec2 q=u-vec2(.62,.34);float R=length(q);float m=1.-smoothstep(crack*.3,crack*.75,R);float e=cr(vec2(atan(q.y,q.x)*2.2,R*5.),2.);float l=(1.-smoothstep(0.,.035,e))*m;c+=l*(vec3(.28,.34,.34)+s*.8);}
    gl_FragColor=vec4(c,1.);}`,
      }),
    );
    glass.renderOrder = 5;
    g.add(glass);
    return { setHull, group: g, screens, stick: st, glass };
  }
  return {
    smudgeMap,
    THEMES,
    T,
    V,
    TAU,
    rnd,
    rr,
    sun,
    materials,
    sky,
    thorn,
    burr,
    hauler,
    gate,
    loom,
    loomR,
    vane,
    turret,
    missile,
    SHIPS,
    kept,
    bud,
    briar,
    briarCore,
    fathomPart,
    prismCore,
    prismOrb,
    goldBeam,
    pickup,
    PICK,
    lance,
    wavefront,
    firefly,
    hoop,
    dummy,
    foes: { thorn, burr, eel, bell, slag, crucible, shard, facet, moth, nurse, arclet, thunder },
    orchidPetal,
    orchidCore,
    pylon,
    engineCore,
    pod,
    rod,
    sawBlade,
    polyp,
    mine,
    wave,
    cockpit,
    rockGeo,
    boxUV,
    box,
    GN,
    get mats() {
      return mats;
    },
  };
})();

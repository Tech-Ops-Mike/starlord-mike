'use strict';
/* Adventures of Starlord Mike: flight, combat, missions, HUD, audio and input. */
(() => {
  const { T, V, TAU, sun } = W,
    $ = (id) => document.getElementById(id),
    R = Math.random;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
    lerp = (a, b, t) => a + (b - a) * t,
    ease = (r, dt) => 1 - Math.exp(-r * dt);
  const rv = (s = 1) => new V(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize().multiplyScalar(s);
  const touchy = matchMedia('(pointer:coarse)').matches;

  /* ---------- settings ---------- */
  let S = {
    q: 'auto',
    diff: 1,
    vol: 0.7,
    mus: 0.6,
    aim: 1,
    taught: false,
    inv: false,
    view: 0,
    ship: 0,
    calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
    best: {},
  };
  try {
    S = { ...S, ...JSON.parse(localStorage.getItem('cinder-reach') || '{}') };
  } catch {}
  const save = () => {
    try {
      localStorage.setItem('cinder-reach', JSON.stringify(S));
    } catch {}
  };
  const chip = (() => {
    try {
      const c = document.createElement('canvas').getContext('webgl'),
        x = c.getExtension('WEBGL_debug_renderer_info'),
        n = String(c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER));
      const l = c.getExtension('WEBGL_lose_context');
      if (l) l.loseContext();
      return n;
    } catch {
      return '';
    }
  })();
  const Q =
    S.q === 'auto'
      ? touchy
        ? 0
        : /intel|iris|uhd|swiftshader|llvmpipe|basic render|mali|adreno|radeon\(tm\) graphics|vega \d/i.test(chip)
          ? 1
          : 2
      : +S.q;

  /* ---------- renderer ---------- */
  const gl = $('gl'),
    hud = $('hud'),
    hx = hud.getContext('2d');
  let ren;
  try {
    ren = new T.WebGLRenderer({ canvas: gl, antialias: false, powerPreference: 'high-performance' });
  } catch {
    $('loadmsg').textContent = 'This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.';
    return;
  }
  ren.toneMapping = T.NoToneMapping;
  ren.autoClear = false;
  ren.info.autoReset = false;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(70, 1, 0.5, 30000),
    cscene = new T.Scene(),
    ccam = new T.PerspectiveCamera(70, 1, 0.02, 20);
  cam.rotation.order = 'YXZ';
  let comp,
    bloom,
    fin,
    scale = 1,
    w = 1,
    h = 1,
    dpr = 1;
  const FINAL = {
    uniforms: {
      glow: { value: null },
      glowOn: { value: 1 },
      tDiffuse: { value: null },
      t: { value: 0 },
      boost: { value: 0 },
      hurt: { value: 0 },
      flash: { value: 0 },
      gf: { value: 0 },
      asp: { value: 1 },
    },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse,glow;uniform float glowOn,t,boost,hurt,flash,asp,gf;
  vec3 aces(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c;}
  float n(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453);}
  void main(){vec2 c=u-.5;float r=dot(c*vec2(asp,1.),c*vec2(asp,1.));float bm=boost*smoothstep(.16,.42,u.y)*(1.-.0*r);float ab=.0004+.003*hurt+.0012*bm;vec3 o=vec3(0.);
  if(bm>.02){for(int i=0;i<6;i++){vec2 q=u-c*bm*.07*r*(float(i)+n(u))/6.*2.;o+=vec3(texture2D(tDiffuse,q+c*r*ab*8.).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q-c*r*ab*8.).b);}o/=6.;}
  else o=vec3(texture2D(tDiffuse,u+c*r*ab*8.).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-c*r*ab*8.).b);
  o+=texture2D(glow,u).rgb*glowOn;
  o*=1.12*(1.-r*.62)*(1.-gf*smoothstep(.12,.62,r)*.72);o+=vec3(1.,.8,.6)*flash;o=clamp(aces(o),0.,1.);
  o=mix(o*12.92,1.055*pow(o,vec3(1./2.4))-.055,step(.0031308,o));
  o=mix(o,vec3(.95,.13,.09),hurt*smoothstep(.16,.9,r)*.5);o+=(n(u*3.1)-.5)*.022;gl_FragColor=vec4(o,1.);}`,
  };
  function buildComposer() {
    const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: S.q === '2' ? 4 : Q ? 2 : 0 }); // full smoothing only when the player picks High
    comp = new THREE.EffectComposer(ren, rt);
    comp.renderTarget1.samples = 0;
    comp.addPass(new THREE.RenderPass(scene, cam));
    const p2 = new THREE.RenderPass(cscene, ccam);
    p2.clear = false;
    p2.clearDepth = true;
    comp.addPass(p2);
    comp.p2 = p2;
    bloom = new THREE.UnrealBloomPass(new T.Vector2(256, 256), 0.42, 0.55, 1.1);
    comp.addPass(bloom);
    bloom.blendMaterial.visible = false; // the last pass adds the glow instead, which is much cheaper
    fin = new THREE.ShaderPass(FINAL);
    fin.uniforms.glow.value = bloom.renderTargetsHorizontal[0].texture;
    fin.needsSwap = false;
    comp.addPass(fin); // always draw the scene into the smoothed buffer
  }
  function resize() {
    w = innerWidth || 1;
    h = innerHeight || 1;
    dpr = Math.min(devicePixelRatio || 1, [1, 1.25, 1.75][Q]);
    const pr = dpr * scale;
    ren.setPixelRatio(pr);
    ren.setSize(w, h, false);
    comp.setPixelRatio(pr);
    comp.setSize(w, h);
    bloom.setSize((w * pr) / 2, (h * pr) / 2);
    const hd = Math.min(devicePixelRatio || 1, 1.5);
    hud.width = w * hd;
    hud.height = h * hd;
    hx.setTransform(hd, 0, 0, hd, 0, 0);
    cam.aspect = ccam.aspect = w / h;
    baseFov = w < h ? 88 : 70;
    ccam.fov = baseFov;
    ccam.updateProjectionMatrix();
    fin.uniforms.asp.value = w / h;
    if (skyo) skyo.starM.uniforms.pr.value = pr;
    if (FX.mat) FX.mat.uniforms.px.value = h * pr;
  }
  let ship,
    SH = W.SHIPS[0];
  const setShip = (i) => {
    S.ship = i = W.SHIPS[i] ? i : 0;
    SH = W.SHIPS[i];
    const o = SH.make(false);
    o.scale.setScalar(0.82);
    if (ship) scene.remove(ship);
    ship = o;
    scene.add(o);
    ck.setHull(i);
    $('ship1').firstElementChild.textContent = 'Ship: ' + SH.name;
  };
  let baseFov = 70,
    dl,
    bl,
    theme = -1,
    menuTheme = 0,
    skyo,
    ck,
    cSun;

  /* ---------- audio: all synthesized ---------- */
  const A = {
    on() {
      if (this.c) {
        this.sync();
        return;
      }
      const C = self.AudioContext || self.webkitAudioContext;
      if (!C) return;
      const c = (this.c = new C()),
        m = (this.m = c.createGain()),
        cp = c.createDynamicsCompressor();
      m.gain.value = S.vol;
      m.connect(cp).connect(c.destination);
      const len = c.sampleRate * 2,
        b = (this.nb = c.createBuffer(1, len, c.sampleRate)),
        d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = R() * 2 - 1;
      const e = (this.eng = c.createGain());
      e.gain.value = 0;
      e.connect(m);
      const f = (this.ef = c.createBiquadFilter());
      f.type = 'lowpass';
      f.frequency.value = 200;
      f.connect(e);
      this.eo = [41, 61.7, 82.6].map((q, i) => {
        const o = c.createOscillator();
        o.type = i ? 'triangle' : 'sawtooth';
        o.frequency.value = q;
        const g = c.createGain();
        g.gain.value = [0.22, 0.2, 0.12][i];
        o.connect(g).connect(f);
        o.start();
        return [o, q];
      });
      const ns = c.createBufferSource();
      ns.buffer = b;
      ns.loop = true;
      const ng = (this.ng = c.createGain());
      ng.gain.value = 0.2;
      ns.connect(ng).connect(f);
      ns.start();
      // music: slow drone chords plus a pulse that rises with danger
      const mu = (this.mu = c.createGain());
      mu.gain.value = S.mus * 1.45;
      mu.connect(cp);
      this.la = c.createGain();
      this.lb = c.createGain();
      this.la.gain.value = 0.8;
      this.lb.gain.value = 0;
      this.la.connect(mu);
      this.lb.connect(mu);
      this.heat = 0;
      this.song(this.want ?? 7);
    },
    tone(f0, f1, dur, vol, type = 'sine', pan = 0, dst, at = 0) {
      const c = this.c;
      if (!c) return;
      const t = c.currentTime + at,
        o = c.createOscillator(),
        g = c.createGain(),
        p = c.createStereoPanner();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      p.pan.value = clamp(pan, -1, 1);
      o.connect(g)
        .connect(p)
        .connect(dst || this.m);
      o.start(t);
      o.stop(t + dur + 0.02);
    },
    noise(dur, vol, f0, f1, pan = 0, type = 'lowpass', dst, at = 0) {
      const c = this.c;
      if (!c) return;
      const t = c.currentTime + at,
        s = c.createBufferSource(),
        g = c.createGain(),
        f = c.createBiquadFilter(),
        p = c.createStereoPanner();
      s.buffer = this.nb;
      s.loop = true;
      f.type = type;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      p.pan.value = clamp(pan, -1, 1);
      s.connect(f)
        .connect(g)
        .connect(p)
        .connect(dst || this.m);
      s.start(t, R());
      s.stop(t + dur);
    },
    at(pos) {
      const d = pos.clone().sub(P.pos),
        l = d.length();
      d.applyQuaternion(P.q.clone().invert());
      return [1 / (1 + l / 160), clamp(d.x / (l + 1), -1, 1)];
    },
    shot() {
      this.tone(980 + R() * 80, 150, 0.16, 0.13, 'square');
      this.tone(300, 60, 0.13, 0.28, 'triangle');
      this.noise(0.07, 0.12, 5200, 1200);
    },
    eshot(p, k = 0) {
      const [v, q] = this.at(p);
      if (v < 0.1) return;
      if (k === 0) this.tone(520, 90, 0.22, 0.22 * v, 'sawtooth', q);
      else if (k === 1) {
        this.tone(180, 620, 0.2, 0.4 * v, 'sine', q);
        this.tone(140, 420, 0.22, 0.25 * v, 'sine', q, null, 0.07);
      } else if (k === 2) {
        this.tone(110, 38, 0.4, 0.6 * v, 'triangle', q);
        this.noise(0.25, 0.3 * v, 700, 120, q);
      } else if (k === 3) {
        this.tone(2300, 1700, 0.2, 0.1 * v, 'triangle', q);
        this.tone(3450, 2900, 0.12, 0.06 * v, 'sine', q, null, 0.03);
      } else if (k === 4) {
        this.tone(70, 95, 1.05, 0.5 * v, 'sawtooth', q);
        this.noise(1, 0.25 * v, 2600, 900, q, 'bandpass');
      } else if (k === 6) {
        this.noise(0.22, 0.6 * v, 9000, 1800, q, 'highpass');
        this.tone(2400, 160, 0.16, 0.3 * v, 'sawtooth', q);
      } else this.tone(700, 2600, 0.13, 0.1 * v, 'sine', q);
    },
    death(p, k) {
      const [v, q] = this.at(p);
      if (v < 0.05) return;
      if (k === 1) {
        this.tone(700, 90, 0.7, 0.35 * v, 'sine', q);
        this.tone(420, 60, 0.9, 0.3 * v, 'sine', q, null, 0.08);
      }
      if (k === 2) this.tone(60, 22, 1.2, 0.8 * v, 'square', q);
      if (k === 3)
        for (let i = 0; i < 7; i++)
          this.tone(1500 + R() * 2600, 1200, 0.25 + R() * 0.4, 0.09 * v, 'triangle', q + (R() - 0.5) * 0.4, null, i * 0.035);
    },
    boom(p, s = 1) {
      const [v, q] = this.at(p);
      if (v < 0.04) return;
      this.noise(1.1 + s * 0.7, Math.min(1.1, 0.95 * v * s), 1500, 45, q);
      this.tone(95, 24, 0.8 + s * 0.3, Math.min(1, 0.8 * v * s), 'sine', q);
      this.noise(0.12, 0.4 * v, 7000, 900, q);
    },
    hit() {
      this.noise(0.3, 0.6, 2600, 140);
      this.tone(130, 45, 0.3, 0.6);
    },
    ping() {
      const n = this.c ? this.c.currentTime : 0;
      if (n - (this.lp || 0) < 0.05) return;
      this.lp = n;
      this.tone(1500, 1250, 0.06, 0.09);
    },
    kill() {
      this.tone(660, 660, 0.09, 0.12);
      this.tone(990, 990, 0.16, 0.12, 'sine', 0, null, 0.08);
    },
    whoosh() {
      this.noise(1.1, 0.5, 500, 3800, 0, 'bandpass');
    },
    alarm() {
      this.tone(760, 760, 0.09, 0.14, 'square');
      this.tone(570, 570, 0.09, 0.14, 'square', 0, null, 0.11);
    },
    radio() {
      this.noise(0.05, 0.1, 3000, 2500, 0, 'bandpass');
      this.tone(1250, 1250, 0.05, 0.05, 'sine', 0, null, 0.05);
    },
    tick(thr, boost, danger, active) {
      const c = this.c;
      if (!c) return;
      const t = c.currentTime;
      this.weave();
      this.eng.gain.setTargetAtTime(active ? 0.3 + thr * 0.14 + boost * 0.2 : 0, t, 0.15);
      this.ef.frequency.setTargetAtTime(150 + thr * 260 + boost * 900, t, 0.2);
      for (const [o, q] of this.eo) o.frequency.setTargetAtTime(q * (0.8 + thr * 0.4 + boost * 0.45), t, 0.25);
      this.ng.gain.setTargetAtTime(0.14 + boost * 0.5, t, 0.2);
      this.heat = lerp(this.heat, danger, danger > this.heat ? 0.03 : 0.006);
      const duck = G.mode === 'pause' ? 0.35 : 1,
        a = (this.cur > 5 ? 1 : 0.85) * duck,
        b = active ? clamp(0.5 + this.heat * 0.8, 0, 1.05) * duck : G.mode === 'pause' ? 0.12 : 0;
      this.la.gain.setTargetAtTime(a, t, 0.4);
      this.lb.gain.setTargetAtTime(b, t, 0.5);
      if (this.els) {
        this.els[0].volume = clamp(a * S.mus, 0, 1);
        if (this.els[1]) this.els[1].volume = clamp(b * S.mus, 0, 1);
      }
    },
    LEN: [
      (32 * 4 * 60) / 132,
      (16 * 4 * 60) / 74,
      (24 * 4 * 60) / 100,
      (64 * 3 * 60) / 172,
      (32 * 4 * 60) / 152,
      (64 * 4 * 60) / 264,
      (32 * 6 * 60) / 400,
      (16 * 4 * 60) / 76,
    ],
    /* Endless music. Each track is one clip, but it never plays to its end and starts over. It glides from one bar to another
       that sounds alike, in time, and leans towards parts not heard lately. [bars, shortest stay, fade in seconds, glides as from, to] */
    GLIDE: [
      [32, 5, 0.45, [8, 24, 12, 16, 12, 20, 16, 0, 16, 24, 20, 4, 30, 6, 32, 8]],
      [16, 4, 2.9, [9, 4, 12, 3, 13, 5, 13, 6, 14, 7, 15, 9, 16, 1, 16, 8]],
      [24, 4, 0.6, [7, 15, 9, 1, 9, 13, 10, 14, 11, 3, 11, 15, 12, 14, 13, 5, 15, 7, 17, 19, 18, 10, 21, 13, 22, 12, 23, 15, 24, 2, 24, 14]],
      [64, 9, 0.35, [16, 24, 16, 32, 16, 36, 26, 34, 32, 0, 32, 48, 42, 10, 42, 18, 46, 22, 58, 22, 60, 12, 60, 20, 62, 10, 62, 18, 64, 16, 64, 32]],
      [32, 6, 0.39, [6, 10, 6, 14, 14, 22, 26, 2, 26, 10, 26, 14, 28, 4, 30, 10, 30, 14, 32, 4]],
      [64, 10, 0.23, [18, 50, 22, 46, 24, 0, 30, 6, 34, 50, 36, 44, 38, 50, 46, 22, 48, 16, 50, 54, 52, 20, 54, 22, 56, 16, 62, 18, 62, 22, 64, 24]],
      [32, 10, 0.15, [10, 18, 12, 20, 14, 2, 16, 0, 16, 20, 18, 2, 20, 4, 22, 6, 24, 0, 26, 10, 26, 14, 30, 2, 30, 6, 30, 14, 32, 8, 32, 16]],
      [16, 4, 2.9, [11, 4, 12, 5, 12, 6, 14, 5, 14, 6, 15, 7, 15, 8, 16, 7, 16, 8]],
    ],
    /* where the music is in its clip at audio time t, slow motion included */
    where(t) {
      const m = this.mu2,
        x = t - m.t;
      return m.p + m.r1 * x + (m.r0 - m.r1) * 0.12 * (1 - Math.exp(-Math.max(0, x) / 0.12));
    },
    warp(r) {
      const m = this.mu2;
      if (!m || m.r1 === r) return;
      const t = this.c.currentTime,
        now = m.r1 + (m.r0 - m.r1) * Math.exp(-Math.max(0, t - m.t) / 0.12);
      m.p = this.where(t);
      m.t = t;
      m.r0 = now;
      m.r1 = r;
      for (const v of m.on) for (const s of v.s) s.playbackRate.setTargetAtTime(r, t, 0.12);
    },
    /* start the clip at song time p, fading in over f seconds */
    voice(m, at, p, f, trim = 1, ease = 1) {
      const c = this.c,
        L = this.LEN[m.i],
        g = c.createGain(),
        h = c.createGain();
      const v = { g: [g, h], s: [], o: [this.la, this.lb].map((d) => c.createGain()) };
      v.o.forEach((o, j) => {
        o.gain.setValueAtTime(trim, at + f);
        o.gain.linearRampToValueAtTime(1, at + f + ease);
        v.g[j].connect(o);
        o.connect(j ? this.lb : this.la);
      });
      for (const o of v.o) o.gain.setValueAtTime(trim, 0);
      this.fade(v, at, f, 1);
      m.bufs.forEach((b, j) => {
        const s = c.createBufferSource();
        s.buffer = b;
        s.loop = true;
        s.loopStart = 0.25;
        s.loopEnd = 0.25 + L;
        s.connect(v.g[j]);
        s.start(at, 0.25 + (p < 0 ? p + L : p));
        v.s.push(s);
      });
      m.on.push(v);
    },
    fade(v, at, f, up) {
      const q = Float32Array.from({ length: 33 }, (_, i) => Math.sin(((up ? i : 32 - i) / 32) * (Math.PI / 2)));
      for (const g of v.g) g.gain.setValueCurveAtTime(q, at, f);
      if (!up) for (const s of v.s) s.stop(at + f + 0.05);
    },
    /* loudness of a stretch of the clip, both layers together */
    loud(m, a, b) {
      let q = 0,
        n = 0;
      for (const f of m.bufs) {
        const d = f.getChannelData(0),
          e = Math.min(d.length, (0.25 + b) * f.sampleRate);
        for (let i = Math.max(0, (0.25 + a) * f.sampleRate) | 0; i < e; i += 7) {
          q += d[i] * d[i];
          n++;
        }
      }
      return Math.sqrt(q / n) + 1e-4;
    },
    /* choose the next glide: any exit far enough ahead, weighted by how long ago its landing was last heard and how well the loudness matches */
    plan(m) {
      const [n, stay, f, e] = this.GLIDE[m.i],
        bar = this.LEN[m.i] / n,
        o = [];
      let sum = 0;
      for (let i = 0; i < e.length; i += 2) {
        if (e[i] < m.bar + stay) continue;
        let age = 0;
        for (let k = e[i + 1]; k < e[i + 1] + stay; k++) age += k >= m.bar && k < e[i] ? 0 : Math.min(120, m.clock + (e[i] - m.bar) * bar - (m.heard[k] ?? -120));
        const w = Math.min(1.2, stay * bar),
          lv = this.loud(m, e[i] * bar - f - w, e[i] * bar - f) / this.loud(m, e[i + 1] * bar, e[i + 1] * bar + w),
          db = 20 * Math.log10(lv);
        sum += (0.05 + age / stay / 120) ** 2 / (1 + (db / 4) ** 2);
        o.push([sum, e[i], e[i + 1], clamp(lv, 0.6, 1.8)]);
      }
      const x = Math.random() * sum;
      m.next = o.find((q) => q[0] >= x) || null;
    },
    weave() {
      const m = this.mu2,
        c = this.c;
      if (!m || !m.next || c.state !== 'running' || m.r1 !== 1) return;
      const [n, , f] = this.GLIDE[m.i],
        bar = this.LEN[m.i] / n,
        t = c.currentTime,
        lead = m.next[1] * bar - f - this.where(t);
      if (lead > 0.3 || Math.abs(m.r0 - 1) * Math.exp(-(t - m.t) / 0.12) > 0.002) return;
      const [, a, b, trim] = m.next;
      if (lead > 0.01) {
        const at = t + lead;
        this.fade(m.on[m.on.length - 1], at, f, 0);
        m.on = m.on.slice(-1);
        this.voice(m, at, b * bar - f, f, trim, Math.max(6, bar * 3));
        m.p = b * bar - f;
        m.t = at;
        m.r0 = 1;
        for (let k = m.bar; k < a; k++) m.heard[k] = m.clock + (k - m.bar) * bar;
        m.clock += (a - m.bar) * bar;
        m.bar = b;
      } else m.bar = Math.max(m.bar, a - this.GLIDE[m.i][1] + 1); // slow motion carried us past it: take the next one
      this.plan(m);
      if (!m.next) {
        /* ran off the last exit: the clip wraps by itself, so carry on from its start */
        m.p -= this.LEN[m.i];
        m.bar = 0;
        this.plan(m);
      }
    },
    sync() {
      const off = (this.off = document.hidden || !document.hasFocus()),
        c = this.c;
      if (c && off !== (c.state !== 'running')) (off ? c.suspend() : c.resume()).catch(() => {});
      if (this.els) for (const e of this.els) if (off !== e.paused) off ? e.pause() : e.play().catch(() => {});
    },
    hushOld(m, at, f) {
      for (const v of m.on)
        for (const g of v.g) {
          const o = this.c.createGain(), // its own fader, because a glide may still be moving the others
            j = v.g.indexOf(g);
          o.gain.setValueAtTime(1, at);
          o.gain.linearRampToValueAtTime(0, at + f);
          v.o[j].disconnect();
          v.o[j].connect(o);
          o.connect(j ? this.lb : this.la);
        }
      for (const v of m.on)
        for (const s of v.s)
          try {
            s.stop(at + f + 0.05);
          } catch {}
    },
    async song(i) {
      this.want = i;
      const c = this.c;
      if (!c || this.cur === i) return;
      this.cur = i;
      if (this.els) {
        this.els.forEach((e) => e.pause());
        this.els = null;
      }
      try {
        const bufs = await Promise.all(
          (i > 5 ? ['a'] : ['a', 'b']).map(async (k) => {
            const r = await fetch(`music${i}${k}.mp3`);
            if (!r.ok) throw new Error(r.status);
            return c.decodeAudioData(await r.arrayBuffer());
          }),
        );
        if (this.cur !== i) return;
        /* the old piece plays on until the new one is ready, then they cross over */
        const at = c.currentTime + 0.1,
          f = i === 6 ? 0.6 : 1.6,
          old = this.mu2,
          [n, , , e] = this.GLIDE[i],
          seen = (this.seen ||= {}),
          bar = seen[i] ? e[1 + 2 * ((Math.random() * e.length) >> 1)] : 0; // a piece you have heard before comes back somewhere new
        seen[i] = 1;
        if (old) this.hushOld(old, at, f);
        const m = (this.mu2 = { i, bufs, on: [], p: (bar * this.LEN[i]) / n, t: at, r0: 1, r1: 1, bar, clock: 0, heard: [], next: null });
        this.voice(m, at, m.p, old ? f : 0.05);
        this.plan(m);
      } catch {
        if (this.cur !== i) return;
        if (this.mu2) this.hushOld(this.mu2, c.currentTime, 0.3);
        this.mu2 = null;
        this.els = (i > 5 ? ['a'] : ['a', 'b']).map((k) => {
          const e = new Audio(`music${i}${k}.mp3`);
          e.loop = true;
          e.volume = 0;
          if (!this.off) e.play().catch(() => {});
          return e;
        });
      } // opened straight from disk
    },
  };

  /* ---------- GPU particles ---------- */
  const FX = {
    n: [2500, 5000, 9000][Q],
    i: 0,
    t: 0,
    init() {
      const g = (this.g = new T.BufferGeometry()),
        n = this.n,
        a = (k, s) => {
          const b = new T.BufferAttribute(new Float32Array(n * s), s);
          b.setUsage(T.DynamicDrawUsage);
          g.setAttribute(k, b);
          return b;
        };
      this.p = a('position', 3);
      this.v = a('vel', 3);
      this.m = a('meta', 4);
      this.c = a('col', 4);
      this.mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        defines: { OCT: Math.max(3, Q + 3) },
        uniforms: { t: { value: 0 }, px: { value: 800 } },
        vertexShader: `attribute vec3 vel;attribute vec4 meta;attribute vec4 col;uniform float t,px;varying vec4 c;varying float k,sd;void main(){float a=t-meta.x;k=a/meta.y;c=col;sd=fract(meta.x*7.31+meta.z);
      vec3 q=position+vel*(1.-exp(-a*1.4))/1.4;vec4 m=modelViewMatrix*vec4(q,1.);float s=mix(meta.z,meta.w,1.-pow(1.-clamp(k,0.,1.),2.5));gl_Position=(k<0.||k>=1.||meta.y<=0.)?vec4(2.,2.,2.,1.):projectionMatrix*m;gl_PointSize=clamp(s*px*projectionMatrix[1][1]*.5/max(-m.z,.1),0.,px*.9);}`,
        fragmentShader:
          W.GN +
          `varying vec4 c;varying float k,sd;uniform float t;void main(){vec2 u=gl_PointCoord*2.-1.;float r=length(u);if(r>1.)discard;float f=1.-k;
      if(c.a<.5){float g=pow(1.-r,2.2);gl_FragColor=vec4(c.rgb*g*f*f*1.6,0.);}
      else if(c.a<1.5){vec2 wq=u*2.1+sd*40.;wq+=.7*vec2(vn(vec3(wq*1.6,k*2.)),vn(vec3(wq*1.6+9.,k*2.)));float n=fbm(vec3(wq*mat2(.8,.6,-.6,.8),k*1.6+sd*9.));float d=smoothstep(.0,.5,(1.-r)*1.3-(1.-n)*(.3+k*.8));float hot=clamp(n*1.7-k*1.5-r*.25,0.,1.);vec3 fire=mix(vec3(.045,.035,.035),mix(c.rgb*.35,c.rgb*3.+vec3(1.2),hot),smoothstep(.02,.35,hot));float a=d*(1.-smoothstep(.55,1.,k));gl_FragColor=vec4(fire*a,a*.9);}
      else{float g=pow(max(1.-abs(r-.9)/.1,0.),2.)*f*f*f*(.4+.9*vn(vec3(u*3.,sd*9.)));gl_FragColor=vec4(c.rgb*g*.5,0.);}}`,
      });
      const m = new T.Points(g, this.mat);
      m.frustumCulled = false;
      m.renderOrder = 4;
      scene.add(m);
    },
    add(p, v, life, s0, s1, r, g, b, type = 0) {
      const i = this.i;
      this.i = (i + 1) % this.n;
      this.p.setXYZ(i, p.x, p.y, p.z);
      this.v.setXYZ(i, v.x, v.y, v.z);
      this.m.setXYZW(i, this.t, life, s0, s1);
      this.c.setXYZW(i, r, g, b, type);
      this.lo = Math.min(this.lo ?? i, i);
      this.hi = Math.max(this.hi ?? i, i);
    },
    flush() {
      this.mat.uniforms.t.value = this.t;
      if (this.lo === undefined) return;
      for (const a of [this.p, this.v, this.m, this.c]) {
        a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize);
        a.needsUpdate = true;
      }
      this.lo = this.hi = undefined;
    },
    reset() {
      this.m.array.fill(0);
      this.lo = 0;
      this.hi = this.n - 1;
    },
  };
  const zero = new V(),
    tv = new V(),
    tv2 = new V(),
    tv3 = new V(),
    tm = new T.Matrix4(),
    tq = new T.Quaternion(),
    UP = new V(0, 1, 0),
    ONE = new V(1, 1, 1);
  const look = (dir, up = UP, out = new T.Quaternion()) =>
    out.setFromRotationMatrix(tm.lookAt(zero, dir, Math.abs(dir.y) > 0.99 * dir.length() && up === UP ? tv3.set(0, 0, 1) : up));
  const fwd = (q) => new V(0, 0, -1).applyQuaternion(q);

  /* explosion lights: a fixed pool so shaders never recompile mid-fight */
  const lights = Array.from({ length: Q ? 3 : 1 }, () => {
    const l = new T.PointLight('#ff9a5c', 0, 0, 1.6);
    scene.add(l);
    return l;
  });
  let li = 0;
  /* tumbling wreckage */
  const DB = {
    n: 140,
    i: 0,
    d: [],
    init() {
      this.m = new T.InstancedMesh(W.boxUV(W.box(1, 1, 1), 1.4), W.mats.murmur, this.n);
      this.m.frustumCulled = false;
      for (let i = 0; i < this.n; i++) {
        this.d.push({ p: new V(), v: new V(), r: new T.Quaternion(), a: new V(), w: 0, s: new V(), l: 0 });
        this.m.setMatrixAt(i, tm.makeScale(0, 0, 0));
      }
      scene.add(this.m);
    },
    add(p, v, s) {
      const o = this.d[this.i];
      this.i = (this.i + 1) % this.n;
      o.p.copy(p);
      o.v.copy(v).add(rv(12 + R() * 45));
      o.a.copy(rv());
      o.w = R() * 7;
      o.s.set(s * (0.3 + R()), s * (0.1 + R() * 0.3), s * (0.3 + R() * 1.3));
      o.l = 3 + R() * 4;
      o.r.identity();
    },
    tick(dt) {
      for (let i = 0; i < this.n; i++) {
        const o = this.d[i];
        if (o.l <= 0) continue;
        o.l -= dt;
        o.p.addScaledVector(o.v, dt);
        o.r.premultiply(tq.setFromAxisAngle(o.a, o.w * dt));
        const k = Math.max(0, Math.min(1, o.l));
        this.m.setMatrixAt(i, tm.compose(o.p, o.r, tv.copy(o.s).multiplyScalar(k)));
        if (R() < dt * 9 && o.l > 2) FX.add(o.p, zero, 0.7, 0.6, 1.6, 1.4, 0.5, 0.15);
      }
      this.m.instanceMatrix.needsUpdate = true;
    },
  };
  function boom(p, s, v = zero, quiet, c = [1.9, 0.72, 0.2]) {
    FX.add(p, v, 0.16, s * 6, s * 11, 5, 3.6, 2.6);
    FX.add(p, v, 0.75, s, s * 13, c[0] * 0.6, c[1] * 0.9, c[2] * 1.1, 2);
    const n = Math.round((Q ? 13 : 7) * Math.min(2, 0.6 + s / 10));
    for (let i = 0; i < n; i++)
      FX.add(
        tv2.copy(p).add(rv(s * 0.45 * R())),
        rv(s * R() * 2.4).add(v),
        0.8 + R() * 1.3,
        s * 0.9,
        s * (2.4 + R() * 2.6),
        ...c,
        1,
      );
    for (let i = 0; i < n * 3; i++)
      FX.add(p, rv(s * (4 + R() * 13)).add(v), 0.5 + R() * 1.2, s * 0.13, s * 0.04, c[0] * 2.6, c[1] * 3, c[2] * 3.4);
    const l = lights[li++ % lights.length];
    l.position.copy(p);
    l.intensity = s * s * 160;
    l.userData.l = s * s * 160;
    if (!quiet) A.boom(p, clamp(s / 7, 0.3, 1.6));
    const d = p.distanceTo(P.pos);
    P.shake = Math.max(P.shake, clamp((s * 5) / (d + 12), 0, 1));
  }
  const spark = (p, v, r, g, b, n = 7) => {
    FX.add(p, zero, 0.12, 2, 5, r, g, b);
    for (let i = 0; i < n; i++) FX.add(p, rv(10 + R() * 45).add(v), 0.2 + R() * 0.45, 0.35, 0.08, r, g, b);
  };

  /* ---------- bolts ---------- */
  const BN = 260,
    bolts = Array.from({ length: BN }, () => ({ l: 0, p: new V(), v: new V(), q: new T.Quaternion(), team: 0, dmg: 0, c: 0 }));
  let bi = 0,
    bm;
  function initBolts() {
    bm = new T.InstancedMesh(
      new T.CapsuleGeometry(0.16, 6.4, 3, 6).rotateX(Math.PI / 2),
      new T.MeshBasicMaterial({ color: '#fff' }),
      BN,
    );
    bm.frustumCulled = false;
    const c = new T.Color();
    for (let i = 0; i < BN; i++) {
      bm.setMatrixAt(i, tm.makeScale(0, 0, 0));
      bm.setColorAt(i, c);
    }
    scene.add(bm);
  }
  const BC = [new T.Color(1.2, 6.5, 4.6), new T.Color(5, 0.7, 0.75)];
  function shoot(p, dir, speed, team, dmg, base, o = {}) {
    const i = bi;
    bi = (bi + 1) % BN;
    const b = bolts[i];
    b.p.copy(p);
    b.v
      .copy(dir)
      .multiplyScalar(speed)
      .add(base || zero);
    look(b.v, UP, b.q);
    b.l = o.life || 1500 / speed;
    b.team = team;
    b.dmg = dmg;
    b.fresh = 1;
    b.o = o;
    b.near = 0;
    bm.setColorAt(i, o.c || BC[team]);
    bm.instanceColor.needsUpdate = true;
  }
  const segHit = (a, d, len, c, r) => {
    tv.copy(c).sub(a);
    const t = clamp(tv.dot(d), 0, len);
    return tv.addScaledVector(d, -t).lengthSq() < r * r ? t : -1;
  };

  /* ---------- game state ---------- */
  const P = {
    pos: new V(),
    vel: new V(),
    q: new T.Quaternion(),
    av: new V(),
    thr: 0.55,
    sh: 100,
    hu: 100,
    en: 100,
    ms: 6,
    msT: 0,
    cd: 0,
    regen: 0,
    shake: 0,
    hurt: 0,
    boost: 0,
    drift: 0,
    r: 4,
    team: 0,
    type: 'player',
    over: false,
  };
  const inp = { x: 0, y: 0, roll: 0, thr: 0, fire: 0, missile: 0, boost: 0, drift: 0 };
  let E = [],
    rocks = [],
    rockM = [],
    rockF = [],
    msl = [],
    G = { mode: 'load', t: 0, score: 0, kills: 0, shots: 0, hits: 0, streak: 0, msg: [], cap: null },
    mission = null,
    world = new T.Group(),
    target = null,
    cryst,
    demo = true;
  scene.add(world);
  /* hulls you can hit: the mission's own, then the sea or cloud floor of the map */
  function solid(p, r) {
    const s = mission.solid && mission.solid(p, r),
      y = W.land.floor;
    if (s || y === null || p.y - r > y) return s || null;
    return new V(0, y + r - p.y, 0);
  }
  const foes = () => E.filter((e) => e.team === 1 && !e.dead),
    say = (who, s) => G.msg.push([who, s]);
  const hpk = () => [0.7, 1, 1.35][S.diff];
  function add(type, obj, pos, o) {
    const e = {
      type,
      obj,
      pos: pos.clone(),
      vel: new V(),
      q: new T.Quaternion(),
      r: 8,
      hp: 50,
      team: 1,
      t: R() * 9,
      cd: 1 + R() * 2,
      st: 'hunt',
      stT: 0,
      slot: rv(1),
      hurt: 0,
      bob: R() * TAU,
      ...o,
    };
    e.max = e.hp;
    obj.position.copy(e.pos);
    world.add(obj);
    E.push(e);
    return e;
  }
  /* ---------- enemy factions: two kinds per universe ---------- */
  const gap = (d) => d * [1.35, 1, 0.8][S.diff],
    jit = () => rv([0.05, 0.032, 0.022][S.diff]);
  const KIND = {
    // Violet Shoals: quick fighters with burst guns, and torpedo carriers
    thorn: {
      r: 8,
      hp: 42,
      name: 'Thorn',
      pts: 100,
      spd: 1,
      turn: 1,
      boom: 8,
      dodge: 1,
      snd: 0,
      fx: [1.9, 0.72, 0.2],
      trail: [3, 0.5, 0.6],
      tz: 4,
      spin: 0.9,
      bolt: { c: new T.Color(5, 0.7, 0.75) },
      fire(e, tg, d, f) {
        if (d > 720) return;
        const L = aimAt(e, tg, 380);
        if (L.dot(f) < 0.965) return;
        e.n = (e.n || 0) + 1;
        e.cd = e.n % 4 ? 0.13 : gap(1.9 + R());
        shoot(muz(e, f, 7), L.add(jit()).normalize(), 380, 1, 7, e.vel, this.bolt);
        A.eshot(e.pos, 0);
      },
    },
    burr: {
      heavy: 1,
      r: 13,
      hp: 150,
      name: 'Burr',
      pts: 300,
      spd: 0.8,
      turn: 0.5,
      boom: 15,
      dodge: 1,
      snd: 0,
      fx: [1.9, 0.72, 0.2],
      trail: [2, 0.5, 1],
      tz: 8,
      near: 330,
      fire(e, tg, d, f, to) {
        if (d > 1100 || to.dot(f) < 0.6) return;
        e.cd = gap(8 + R() * 2);
        fire(muz(e, f, 12), f.clone().multiplyScalar(80), tg, 1);
      },
    },
    // Lagoon Reach: swimmers that spit fans of slow orbs, and jellies that seed homing polyps
    eel: {
      r: 8.5,
      hp: 50,
      name: 'Ribbon Eel',
      pts: 120,
      spd: 1,
      turn: 1.1,
      boom: 9,
      dodge: 0.6,
      snd: 1,
      fx: [0.25, 1.3, 1.9],
      trail: [0.4, 1.6, 1.8],
      tz: 10,
      bolt: { c: new T.Color(6, 2.1, 0.35), w: 5, len: 0.2, hr: 6 },
      steer(e, want, f) {
        want
          .addScaledVector(tv.set(1, 0, 0).applyQuaternion(e.q), Math.sin(e.t * 2.1 + e.bob) * 1.1)
          .addScaledVector(tv.set(0, 1, 0).applyQuaternion(e.q), Math.cos(e.t * 1.3 + e.bob) * 0.5);
      },
      fire(e, tg, d, f) {
        if (d > 620) return;
        const L = aimAt(e, tg, 230);
        if (L.dot(f) < 0.8) return;
        e.cd = gap(2.8 + R());
        const s = tv2.set(1, 0, 0).applyQuaternion(e.q).clone();
        for (const a of [-0.09, 0, 0.09])
          shoot(muz(e, f, 8), L.clone().addScaledVector(s, a).add(jit()).normalize(), 230, 1, 9, zero, this.bolt);
        A.eshot(e.pos, 1);
      },
    },
    bell: {
      heavy: 1,
      r: 14,
      hp: 170,
      name: 'Bellwether',
      pts: 320,
      spd: 0.6,
      turn: 0.4,
      boom: 16,
      dodge: 0,
      snd: 1,
      fx: [0.25, 1.3, 1.9],
      trail: [0.3, 1, 1.2],
      tz: 12,
      near: 260,
      steer(e, want) {
        want.y += Math.sin(e.t * 0.8 + e.bob) * 0.5;
      },
      fire(e, tg, d, f) {
        if (d > 1000) return;
        e.cd = gap(9 + R() * 2);
        for (const a of [-1, 1])
          fire(
            muz(e, f, 9),
            f
              .clone()
              .multiplyScalar(30)
              .addScaledVector(tv2.set(a, 0.4, 0).applyQuaternion(e.q), 50),
            tg,
            1,
            { make: W.polyp, sp: 98, grip: 1.3, life: 10, dmg: 20, name: 'Polyp', c: [2.4, 1.1, 0.3] },
          );
        A.eshot(e.pos, 1);
      },
    },
    // Ember Cradle: armored brutes that never dodge and lob bursting shells, and ring furnaces with a beam
    slag: {
      r: 9,
      hp: 82,
      name: 'Slagjaw',
      pts: 150,
      spd: 0.85,
      turn: 0.75,
      boom: 11,
      dodge: 0,
      snd: 2,
      fx: [1.1, 0.45, 2.1],
      trail: [1.2, 0.4, 2.4],
      tz: 5,
      bolt: { c: new T.Color(3.2, 1.1, 8), w: 7, len: 0.28, flak: 17 },
      fire(e, tg, d, f) {
        if (d > 760) return;
        const L = aimAt(e, tg, 270);
        if (L.dot(f) < 0.94) return;
        e.cd = gap(2.5 + R());
        shoot(muz(e, f, 9), L.add(jit()).normalize(), 270, 1, 13, zero, this.bolt);
        A.eshot(e.pos, 2);
      },
    },
    crucible: {
      heavy: 1,
      r: 14,
      hp: 190,
      name: 'Crucible',
      pts: 350,
      spd: 0.5,
      turn: 0.42,
      boom: 17,
      dodge: 0,
      snd: 2,
      fx: [1.1, 0.45, 2.1],
      trail: [1, 0.4, 2],
      tz: 4,
      near: 240,
      fire(e, tg, d, f, to) {
        if (d < 720 && to.dot(f) > 0.965) {
          e.ch = 2.4;
          e.cd = gap(6.5 + R() * 2);
          A.eshot(e.pos, 2);
        }
      },
      always(e, f, dt) {
        const b = e.obj.userData.beam;
        if (!(e.ch > 0)) {
          b.visible = false;
          return;
        }
        e.ch -= dt;
        const on = e.ch < 1.1;
        b.visible = true;
        const w = on ? 1.5 + Math.sin(e.t * 50) * 0.3 : 0.12;
        b.scale.set(w, w, 740);
        if (on) {
          if (!e.lit) {
            e.lit = 1;
            A.eshot(e.pos, 4);
          }
          e.bt = (e.bt || 0) - dt;
          if (e.bt < 0 && !P.over && segHit(e.pos, f, 740, P.pos, 7) >= 0) {
            e.bt = 0.22;
            hurtP(7, e.pos);
          }
        } else e.lit = 0;
      },
    },
    // Sugarglass Expanse: crystals that blink sideways and fire rings of needles, and gems that lay mines and split
    shard: {
      r: 8,
      hp: 38,
      name: 'Shard',
      pts: 120,
      spd: 1,
      turn: 1,
      boom: 8,
      dodge: 0,
      snd: 3,
      fx: [1.9, 1.5, 0.3],
      trail: [1.8, 1.5, 0.3],
      tz: 0,
      bolt: { c: new T.Color(6, 5, 0.5), w: 0.7, len: 0.55 },
      always(e, f, dt) {
        e.bl = (e.bl ?? 2 + R() * 3) - dt;
        if (e.bl < 0) {
          e.bl = gap(3.4 + R() * 2);
          FX.add(e.pos, zero, 0.45, 14, 1, 2.4, 2, 0.4);
          e.pos.add(
            tv
              .set(R() < 0.5 ? -1 : 1, (R() - 0.5) * 1.2, 0)
              .applyQuaternion(e.q)
              .multiplyScalar(38 + R() * 16),
          );
          FX.add(e.pos, zero, 0.5, 2, 34, 1.6, 1.4, 0.4, 2);
          A.eshot(e.pos, 5);
        }
      },
      fire(e, tg, d, f) {
        if (d > 700) return;
        const L = aimAt(e, tg, 440);
        if (L.dot(f) < 0.9) return;
        e.cd = gap(2.6 + R());
        const sx = tv2.set(1, 0, 0).applyQuaternion(e.q).clone(),
          sy = tv2.set(0, 1, 0).applyQuaternion(e.q).clone();
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6 + e.t;
          shoot(
            muz(e, f, 7),
            L.clone()
              .addScaledVector(sx, Math.cos(a) * 0.035)
              .addScaledVector(sy, Math.sin(a) * 0.035)
              .normalize(),
            440,
            1,
            4,
            zero,
            this.bolt,
          );
        }
        A.eshot(e.pos, 3);
      },
    },
    splinter: {
      make: () => {
        const o = W.foes.shard();
        o.scale.setScalar(0.5);
        const g = new T.Group();
        g.userData = o.userData;
        g.add(o);
        return g;
      },
      r: 5,
      hp: 16,
      name: 'Splinter',
      pts: 50,
      spd: 1,
      turn: 1.4,
      boom: 5,
      dodge: 0.5,
      snd: 3,
      fx: [1.9, 1.5, 0.3],
      trail: [1.4, 1.2, 0.3],
      tz: 0,
      bolt: { c: new T.Color(6, 5, 0.5), w: 0.7, len: 0.5 },
      fire(e, tg, d, f) {
        if (d > 520) return;
        const L = aimAt(e, tg, 420);
        if (L.dot(f) < 0.95) return;
        e.cd = gap(1.6 + R());
        shoot(muz(e, f, 4), L.add(jit()).normalize(), 420, 1, 4, zero, this.bolt);
        A.eshot(e.pos, 3);
      },
    },
    facet: {
      heavy: 1,
      r: 13,
      hp: 150,
      name: 'Facet',
      pts: 300,
      spd: 0.7,
      turn: 0.5,
      boom: 14,
      dodge: 0,
      snd: 3,
      fx: [1.9, 1.5, 0.3],
      trail: [1, 0.9, 0.4],
      tz: 0,
      near: 300,
      split: 3,
      fire(e, tg, d, f) {
        if (d > 900 || msl.filter((m) => m.mine).length > 14) return;
        e.cd = gap(3.2 + R());
        fire(e.pos.clone(), f.clone().multiplyScalar(70).add(rv(25)), tg, 1, {
          make: W.mine,
          mine: 1,
          sp: 0,
          life: 16,
          dmg: 26,
          name: 'Mine',
          c: [2.4, 2, 0.3],
        });
        A.eshot(e.pos, 3);
      },
    },
  };
  Object.assign(KIND, {
    // Nightbloom Garden: moths that leave clouds of burning pollen, and nurses that heal everyone near them
    moth: {
      r: 8,
      hp: 40,
      name: 'Duskmoth',
      pts: 120,
      spd: 1,
      turn: 1.3,
      boom: 7,
      dodge: 0.8,
      snd: 4,
      fx: [1.7, 0.5, 1.2],
      trail: [1.4, 0.4, 0.9],
      tz: 4,
      bolt: { c: new T.Color(3.6, 0.8, 2.2), w: 10, len: 0.4, hr: 9, life: 5 },
      steer(e, want) {
        want.addScaledVector(tv.set(Math.sin(e.t * 2.9 + e.bob), Math.sin(e.t * 4.3 + e.bob * 2), Math.cos(e.t * 2.3)), 0.65);
      },
      fire(e, tg, d, f) {
        if (d > 480) return;
        e.cd = gap(2.4 + R());
        for (let i = 0; i < 4; i++)
          shoot(muz(e, f, 7), aimAt(e, tg, 95).add(rv(0.16)).normalize(), 70 + R() * 45, 1, 8, zero, this.bolt);
        A.eshot(e.pos, 1);
      },
    },
    nurse: {
      heavy: 1,
      r: 13,
      hp: 130,
      name: 'Nursebloom',
      pts: 350,
      spd: 0.7,
      turn: 0.5,
      boom: 14,
      dodge: 0,
      snd: 4,
      fx: [1.7, 0.5, 1.2],
      trail: [0.7, 1.2, 0.3],
      tz: 9,
      near: 340,
      bolt: { c: new T.Color(2.6, 3.4, 0.4), w: 0.8, len: 0.7 },
      always(e, f, dt) {
        e.hl = (e.hl || 0) - dt;
        if (e.hl < 0) {
          e.hl = 0.55;
          for (const o of E)
            if (o !== e && o.team === 1 && !o.dead && !o.shield && o.hp < o.max && o.pos.distanceTo(e.pos) < 340) {
              o.hp = Math.min(o.max, o.hp + 9);
              zap(e.pos, o.pos, 0.9, 1.5, 0.25, 9, 3);
            }
        }
      },
      fire(e, tg, d, f) {
        if (d > 700) return;
        const L = aimAt(e, tg, 330);
        if (L.dot(f) < 0.85) return;
        e.cd = gap(2.6 + R());
        for (let i = 0; i < 3; i++) shoot(muz(e, f, 9), L.clone().add(rv(0.03)).normalize(), 330, 1, 6, zero, this.bolt);
        A.eshot(e.pos, 3);
      },
    },
    // Stormglass Deep: coils that zap at close range, and drums that pulse a shockwave
    arclet: {
      r: 7.5,
      hp: 44,
      name: 'Arclet',
      pts: 130,
      spd: 1,
      turn: 1.5,
      boom: 8,
      dodge: 1,
      snd: 6,
      fx: [0.9, 1.2, 2.1],
      trail: [1.8, 1.6, 0.4],
      tz: 3,
      near: 60,
      always(e, f, dt) {
        if (!(e.zc > 0)) return;
        e.zc -= dt;
        if (R() < dt * 40) FX.add(e.pos.clone().add(rv(7)), zero, 0.2, 2.4, 0.4, 2, 1.8, 0.5);
        if (e.zc <= 0 && !P.over) {
          const d = e.pos.distanceTo(P.pos);
          if (d < 250) {
            zap(e.pos, P.pos, 1.6, 2, 3, 26, 7);
            hurtP(13, e.pos);
          }
          A.eshot(e.pos, 6);
        }
      },
      fire(e, tg, d, f, to) {
        if (d > 215 || to.dot(f) < 0.5) return;
        e.cd = gap(2.3 + R());
        e.zc = 0.75;
      },
    },
    thunder: {
      heavy: 1,
      r: 13,
      hp: 185,
      name: 'Thunderdrum',
      pts: 340,
      spd: 0.7,
      turn: 0.5,
      boom: 16,
      dodge: 0,
      snd: 6,
      fx: [0.9, 1.2, 2.1],
      trail: [0.6, 0.7, 1.4],
      tz: 7,
      near: 120,
      always(e, f, dt) {
        if (!(e.pc > 0)) return;
        e.pc -= dt;
        if (R() < dt * 50) {
          const v = rv(120);
          FX.add(e.pos.clone().add(v), v.clone().multiplyScalar(-1.4), 0.7, 1, 3, 1, 1.1, 1.8);
        }
        if (e.pc <= 0) pulse(e.pos, 235, 22);
      },
      fire(e, tg, d) {
        if (d > 330) return;
        e.cd = gap(5 + R());
        e.pc = 1.4;
        A.eshot(e.pos, 4);
      },
    },
    // a rival pilot in one of your own ships (duel mode)
    rival: {
      heavy: 0,
      r: 8,
      hp: 260,
      name: 'Rival',
      pts: 1500,
      spd: 1.7,
      turn: 2,
      boom: 18,
      dodge: 1,
      snd: 0,
      fx: [1.9, 0.72, 0.2],
      trail: [3, 0.5, 0.6],
      tz: 4,
      bolt: { c: new T.Color(6, 0.9, 0.7) },
      always(e, f, dt) {
        if (e.obj.userData.beam) KIND.crucible.always(e, f, dt);
        e.sc = (e.sc ?? 6) - dt;
        if (e.sc > 0 || P.over) return;
        const d = e.pos.distanceTo(P.pos),
          id = e.ship.sp.id;
        if (d > 650) return;
        e.sc = gap(8);
        if (id === 'lance') {
          e.ch = 2.2;
          A.eshot(e.pos, 2);
        } else if (id === 'hammer') {
          if (d < 330) pulse(e.pos, 270, 26);
          else e.sc = 1;
        } else if (id === 'swarm')
          for (let i = 0; i < 4; i++)
            fire(e.pos.clone(), rv(90), P, 1, {
              make: W.polyp,
              sp: 120,
              grip: 1.4,
              life: 8,
              dmg: 14,
              name: 'Firefly',
              c: [1.6, 0.5, 1.4],
            });
        else if (id === 'chain') {
          if (d < 330) {
            zap(e.pos, P.pos, 1, 1.4, 3, 30, 9);
            hurtP(20, e.pos);
            A.eshot(e.pos, 6);
          } else e.sc = 1;
        } else if (id === 'saw')
          for (let i = -2; i < 3; i++)
            shoot(
              muz(e, f, 9),
              aimAt(e, P, 300)
                .addScaledVector(tv2.set(1, 0, 0).applyQuaternion(e.q), i * 0.1)
                .normalize(),
              300,
              1,
              10,
              zero,
              { c: new T.Color(6, 1.6, 1.2), w: 6, len: 0.25, hr: 7 },
            );
        else {
          FX.add(e.pos, zero, 0.5, 14, 1, 1.5, 0.8, 0.4);
          e.pos.copy(P.pos).addScaledVector(fwd(P.q), -170).add(rv(40));
          FX.add(e.pos, zero, 0.5, 2, 40, 1.5, 0.8, 0.4, 2);
          A.eshot(e.pos, 5);
        }
      },
      fire(e, tg, d, f) {
        if (d > 800 || e.ch > 0) return;
        const L = aimAt(e, tg, 460);
        if (L.dot(f) < 0.95) return;
        e.n = (e.n || 0) + 1;
        e.cd = e.n % 7 ? 0.11 : gap(1.2 + R());
        shoot(muz(e, f, 8), L.add(jit()).normalize(), 460, 1, 5, zero, this.bolt);
        A.eshot(e.pos, 0);
      },
    },
  });
  /* a crackling line from a to b */
  function zap(a, b, r, gg, bb, n = 20, wob = 6) {
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      FX.add(
        tv2
          .copy(a)
          .lerp(b, k)
          .add(rv(wob * Math.sin(k * Math.PI) * R())),
        zero,
        0.16 + R() * 0.16,
        2.6,
        0.8,
        r,
        gg,
        bb,
      );
    }
  }
  /* an enemy shockwave: get out of the ring */
  function pulse(p, r, dmg) {
    FX.add(p, zero, 0.6, 10, r * 2.2, 1.2, 1.5, 2.6, 2);
    FX.add(p, zero, 0.3, r * 0.3, r * 0.7, 0.5, 0.6, 1.1);
    A.boom(p, 0.8);
    const d = p.distanceTo(P.pos);
    if (d < r && !P.over) {
      hurtP(dmg * (1.2 - (d / r) * 0.6), p);
      P.vel.addScaledVector(tv2.copy(P.pos).sub(p).normalize(), 140);
      P.thrown = Math.max(P.thrown || 0, 0.4);
    }
  }
  const FACTION = [
      ['thorn', 'burr'],
      ['eel', 'bell'],
      ['slag', 'crucible'],
      ['shard', 'facet'],
      ['moth', 'nurse'],
      ['arclet', 'thunder'],
    ],
    BOSSOF = ['briar', 'fathom', 'briar', 'prism', 'orchid', 'engine'];
  const aimAt = (e, tg, sp) => lead(e.pos, zero, tg, sp).sub(e.pos).normalize(),
    muz = (e, f, n) => e.pos.clone().addScaledVector(f, n);
  const spawn = (type, p) => {
    const k = KIND[type];
    if (W.land.floor !== null) p.y = Math.max(p.y, W.land.floor + 90);
    FX.add(p, zero, 0.55, k.r * 0.5, k.r * 6, k.fx[0] * 0.5, k.fx[1] * 0.5, k.fx[2] * 0.5, 2);
    return add(type, (k.make || W.foes[type])(), p, {
      r: k.r,
      hp: k.hp * hpk(),
      name: k.name,
      pts: k.pts,
      spd: k.spd,
      turn: k.turn * [0.85, 1.05, 1.4][S.diff],
      k,
      cd: k.heavy ? 3 + R() * 2 : 1 + R() * 2,
    });
  };
  const ring = (c, d) => {
    const v = rv(d);
    v.y *= 0.4;
    return v.add(c);
  };
  function wave(n, burrs, c, d = 1100) {
    const at = ring(c, d);
    const F = FACTION[demo ? menuTheme : (mission.map ?? mission.idx)];
    for (let i = 0; i < n + burrs; i++) spawn(F[i < n ? 0 : 1], at.clone().add(rv(90)));
  }

  function makeRocks(n, spread, keep, center = zero) {
    const count = Math.round(n * [0.55, 0.8, 1][Q]),
      per = rockM.map(() => []);
    for (let i = 0; i < count; i++) {
      let p,
        r = i % 9 === 0 ? 60 + R() * 110 : 7 + 34 * R() ** 2;
      do {
        p = rv(spread * Math.cbrt(R()));
        p.y *= 0.45;
      } while (p.length() < keep + r);
      const o = {
        p: p.add(center),
        r,
        k: i % rockM.length,
        a: rv(),
        w: ((R() - 0.5) * 8) / r,
        q: new T.Quaternion().setFromAxisAngle(rv(), R() * 6),
        hp: r < 17 ? 30 : 1e9,
        on: true,
      };
      o.i = per[o.k].length;
      per[o.k].push(o);
      rocks.push(o);
    }
    lod();
  }
  /* two detail levels per rock shape; lists are rebuilt a few times a second */
  const setRock = (o) => {
    if (!o.m) return;
    o.m.setMatrixAt(o.i, tm.compose(o.p, o.q, tv.setScalar(o.r)));
    o.m.setColorAt(o.i, (o.tint ||= rockTint()));
    o.m.instanceMatrix.needsUpdate = o.m.instanceColor.needsUpdate = true;
  };
  const camF = new V();
  function lod() {
    rockM.forEach((m) => (m.count = 0));
    rockF.forEach((m) => (m.count = 0));
    cam.getWorldDirection(camF);
    for (const o of rocks) {
      if (!o.on || o.hid) continue;
      tv.copy(o.p).sub(cam.position);
      const far = tv.length();
      if (!manual || self.CR.cull)
        if (far > o.r + 90 && tv.dot(camF) < far * 0.12) {
          o.m = null;
          continue;
        }
      const near = far < 260 + o.r * 7,
        m = (near ? rockM : rockF)[o.k];
      if (m.count >= 80) {
        o.m = null;
        continue;
      }
      o.m = m;
      o.i = m.count++;
      setRock(o);
    }
  }
  let picks = [];
  function clear() {
    const keep = W.kept();
    world.traverse((o) => {
      if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    picks = [];
    for (const e of E) world.remove(e.obj);
    for (const m of msl) world.remove(m.obj);
    while (world.children.length) world.remove(world.children[0]);
    E = [];
    msl = [];
    rocks = [];
    rockM.forEach((m) => (m.count = 0));
    rockF.forEach((m) => (m.count = 0));
    bolts.forEach((b) => (b.l = 0));
    DB.d.forEach((d, i) => {
      d.l = 0;
      DB.m.setMatrixAt(i, tm.makeScale(0, 0, 0));
    });
    lights.forEach((l) => (l.intensity = 0));
    target = null;
  }

  /* ---------- missions ---------- */
  const MIS = [
    {
      id: 'field',
      name: 'Shatterfield',
      brief: 'Clear three waves from the leviathan bones',
      init() {
        makeRocks(330, 2300, 190);
        this.w = 0;
        this.wait = 3;
        say('Control', 'Kestrel, Thorns in the bones. Clear them out.');
      },
      tick(dt) {
        const n = foes().length;
        if (n && !G.boss) {
          G.obj = `Wave ${this.w} of 3: ${n} left`;
          return;
        }
        if (this.w === 3) {
          if (G.downed) return win('The Briar Queen is dead.');
          if (G.boss) {
            G.obj = G.boss.core.shield
              ? `Destroy the buds: ${G.boss.parts.filter((e) => !e.dead).length} left`
              : 'Destroy the core';
            return;
          }
          this.wait -= dt;
          G.obj = 'Something big is coming';
          if (this.wait < 0) {
            summon('briar', P.pos.clone().addScaledVector(fwd(P.q), 900));
            say('Control', 'That is what they were guarding. Shoot the buds off the Briar Queen!');
          }
          return;
        }
        this.wait -= dt;
        G.obj = `Wave ${this.w + 1} incoming`;
        if (this.wait < 0) {
          this.w++;
          this.wait = 4;
          wave([4, 5, 6][this.w - 1], [0, 1, 2][this.w - 1], P.pos);
          P.ms = Math.min(SH.ms, P.ms + 2);
          say(
            'Control',
            [
              'Four Thorns closing. Lead your shots.',
              'A Burr is with them. Shoot its torpedoes down or outrun them.',
              'Last wave, and it is the big one.',
            ][this.w - 1],
          );
        }
      },
    },
    {
      id: 'convoy',
      name: 'Slow Water',
      brief: 'Escort the haulers across the sea to the gate',
      init() {
        this.h = [0, 1, 2].map((i) =>
          add('hauler', W.hauler(), new V((i - 1) * 190, -40 + (i % 2) * 60, -260 - i * 170), {
            team: 0,
            r: 42,
            hp: [3000, 1500, 850][S.diff],
            name: 'Hauler ' + 'ABC'[i],
            len: 70,
          }),
        );
        this.g = W.gate();
        this.gz = -5400;
        this.g.position.set(0, 0, this.gz);
        world.add(this.g);
        makeRocks(230, 1500, 0, new V(0, 0, -2700));
        for (const o of rocks) {
          const d = Math.hypot(o.p.x, o.p.y);
          if (d < 420 + o.r) {
            const k = (440 + o.r + R() * 500) / (d || 1);
            o.p.x = (o.p.x || 1) * k;
            o.p.y *= k;
          }
        }
        lod();
        this.n = 0;
        this.next = 7;
        say('Hauler A', 'Three haulers full of water, and Ribbon Eels on the scope. Stay close, Kestrel.');
      },
      tick(dt) {
        const alive = this.h.filter((e) => !e.dead);
        if (!alive.length) return lose('All three haulers were lost.');
        for (const e of alive) {
          const hold = !G.downed && e.pos.z < this.gz + 430 + this.h.indexOf(e) * 60;
          e.vel.set(0, 0, hold ? 0 : -36);
          if (e.pos.z < this.gz && !e.safe) {
            e.safe = true;
            e.team = 2;
            FX.add(e.pos, zero, 1, 20, 420, 1, 4, 3, 2);
            e.obj.visible = false;
            e.gone = true;
            A.whoosh();
            say(e.name, 'Through the gate. Thank you, Kestrel.');
          }
        }
        const lead = alive.filter((e) => !e.gone);
        if (!lead.length) {
          G.score += alive.length * 500;
          return win(`${alive.length} of 3 haulers made it through.`);
        }
        const z = Math.min(...lead.map((e) => e.pos.z));
        if (!this.b && z < this.gz + 1000) {
          this.b = 1;
          summon('fathom', new V(260, 160, this.gz - 200));
          say('Hauler A', 'Something is wrapped around the gate! We cannot go through!');
        }
        G.obj = `Haulers safe: ${alive.length} of 3. ${G.boss ? (G.boss.core.shield ? "Break Old Fathom's body" : 'Hit the head') : `Gate in ${Math.max(0, Math.round((z - this.gz) / 36))} s`}`;
        G.center = lead[0].pos;
        this.next -= dt;
        const f = foes().length;
        if ((this.next < 0 || (f === 0 && this.next > 5 && this.n)) && z > this.gz + 1300) {
          if (f === 0 && this.next > 5) {
            this.next = 5;
            return;
          }
          if (f > 7) {
            this.next = 4;
            return;
          }
          const k = this.n++;
          wave(2 + Math.min(4, k), k % 2, lead[0].pos, 1100);
          this.next = 25;
          if (k % 2 === 1) {
            say('Hauler B', 'Bellwether! Shoot the polyps before they reach us!');
          }
          if (k === 3) P.ms = SH.ms;
        }
      },
    },
    {
      id: 'loom',
      name: 'Break the Loom',
      brief: 'Burn six vanes, then shoot out its heart',
      init() {
        const L = (this.L = W.loom(Q));
        this.o = new T.Group();
        this.o.add(L.group);
        this.o.position.set(0, 0, -2300);
        world.add(this.o);
        this.open = 0;
        this.next = 16;
        this.phase = 0;
        this.v = [];
        L.rings.forEach((r, i) => {
          for (const s of [0, 1]) {
            const e = add('vane', W.vane(), zero, {
              r: 26,
              hp: 150 * hpk(),
              name: 'Vane',
              pts: 400,
              ring: r,
              a: s * Math.PI + i,
            });
            this.v.push(e);
          }
        });
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4,
            z = -640 + i * 140,
            r = W.loomR(z) + 9;
          add('turret', W.turret(), new V(Math.sin(a) * r, Math.cos(a) * r, z - 2300), {
            r: 11,
            hp: 45 * hpk(),
            name: 'Turret',
            pts: 150,
            up: new V(Math.sin(a), Math.cos(a), 0),
          });
        }
        makeRocks(150, 3000, 1000, new V(0, 0, -2300));
        wave(3, 0, new V(420, 60, -1250), 300);
        say('Control', 'There it is. Burn all six vanes. Slagjaw shells burst, and stay out of Crucible beams.');
      },
      tick(dt) {
        const L = this.L;
        for (const r of L.rings) r.rotation.z += dt * 0.07 * r.userData.d;
        for (const e of this.v)
          if (!e.dead) {
            const a = e.a + e.ring.rotation.z;
            e.pos.set(Math.sin(-a) * 290, Math.cos(a) * 290, e.ring.position.z - 2300);
            e.obj.rotation.z = a;
          }
        const n = this.v.filter((e) => !e.dead).length;
        this.next -= dt;
        if (this.next < 0 && foes().filter((e) => e.spd).length < 4) {
          this.next = 24;
          wave(2, 1, P.pos, 900);
        }
        if (n) {
          G.obj = `Vanes left: ${n}`;
          L.heart.scale.setScalar(0.9 + Math.sin(G.t * 2) * 0.04);
          return;
        }
        if (!this.phase) {
          this.phase = 1;
          P.ms = SH.ms;
          this.heart = add('heart', new T.Group(), new V(0, 0, -3135), { r: 56, hp: 620 * hpk(), name: 'Heart', pts: 3000 });
          say('Control', 'It is venting at the bow! Get around front and hit the heart.');
          A.boom(P.pos.clone().add(new V(200, 0, 0)), 1.5);
        }
        this.open = Math.min(1, this.open + dt * 0.4);
        L.petals.forEach((p) => (p.rotation.x = -this.open * 1.5));
        L.heart.scale.setScalar(1 + Math.sin(G.t * 7) * 0.06 + (1 - this.heart.hp / this.heart.max) * 0.15);
        G.obj = `Destroy the heart: ${Math.max(0, Math.ceil((this.heart.hp / this.heart.max) * 100))}%`;
        if (this.heart.dead) {
          this.boomT = (this.boomT || 0) + dt;
          L.heart.visible = false;
          G.obj = 'Get clear';
          this.bn = this.bn || 0;
          if (this.boomT > this.bn * 0.22) {
            this.bn++;
            const z = -800 + this.bn * 75;
            for (let i = 0; i < 3; i++) boom(rv(W.loomR(z)).setZ(z - 2300), 26 + R() * 30);
          }
          if (this.boomT > 4.6 && !this.fin) {
            this.fin = 1;
            for (let i = 0; i < 9; i++) boom(new V(0, 0, -3000 + i * 180).add(rv(60)), 95, zero, i % 4);
            P.flash = 1;
            this.o.visible = false;
            for (const e of E)
              if (e.team === 1) {
                if (!e.dead) kill(e, 1);
              }
            for (let i = 0; i < 80; i++) DB.add(new V((R() - 0.5) * 200, (R() - 0.5) * 200, -3000 + R() * 1500), zero, 30);
          }
          if (this.boomT > 7.5) win('The Loom is gone.');
        }
      },
      solid(p, r) {
        if (this.fin) return null;
        const z = p.z + 2300;
        if (z < -800 || z > 900) return null;
        const d = Math.hypot(p.x, p.y),
          k = W.loomR(z) + 14 + r;
        return d < k ? new V(p.x / (d || 1), p.y / (d || 1), 0).multiplyScalar(k - d) : null;
      },
    },
    {
      id: 'endless',
      name: 'Long Watch',
      brief: 'Endless waves inside a giant geode',
      init() {
        makeRocks(260, 2400, 200);
        this.w = 0;
        this.wait = 3;
        say(
          'Control',
          (mission.map ?? 3) === 3
            ? 'Shards blink sideways, and a Facet splits when it dies. Hold as long as you can.'
            : 'No relief is coming, Kestrel. Hold as long as you can.',
        );
      },
      tick(dt) {
        const n = foes().length;
        G.obj = G.boss
          ? `Wave ${this.w}: ${G.boss.core.shield ? 'break its glowing parts' : 'destroy the core'}`
          : n
            ? `Wave ${this.w}: ${n} left`
            : `Wave ${this.w + 1} incoming`;
        if (n || G.boss) return;
        this.wait -= dt;
        if (this.wait < 0) {
          if (this.w) {
            G.score += this.w * 100;
            P.hu = Math.min(100, P.hu + 20);
            P.ms = Math.min(SH.ms, P.ms + 2);
          }
          this.w++;
          this.wait = 3.5;
          if (this.w % 5 === 0) {
            summon(BOSSOF[mission.map ?? 3], P.pos.clone().addScaledVector(fwd(P.q), 900), 0.8 + this.w * 0.06);
            say('Control', `${G.boss.name}! Break the glowing parts first.`);
          } else wave(Math.min(9, 2 + this.w), Math.floor(this.w / 3), P.pos);
        }
      },
    },
    {
      id: 'school',
      name: 'Flight school',
      brief: 'Two minutes to learn the ropes',
      map: 0,
      safe: true,
      init() {
        makeRocks(110, 2000, 620);
        this.s = -1;
        this.next();
      },
      ahead(d, x = 0, y = 0) {
        return new V(x, y, -d).applyQuaternion(P.q).add(P.pos);
      },
      next() {
        for (const e of foes()) {
          e.dead = true;
          world.remove(e.obj);
        }
        if (this.r) {
          world.remove(this.r);
          this.r = null;
        }
        picks.forEach((q) => (q.t = 0));
        target = null;
        this.s++;
        this.n = 0;
        this.t = 0;
        this.set();
        if (this.s > 0) {
          A.tone(660, 660, 0.1, 0.14);
          A.tone(990, 990, 0.2, 0.14, 'sine', 0, null, 0.1);
        }
      },
      set() {
        const K = touchy;
        this.tip =
          [
            K ? 'Drag on the left side to steer through the rings' : 'Steer through the rings with the arrow keys or the mouse',
            (K ? 'Hold Fire' : 'Hold Space to fire') + '. Aim at the small circle, not the target',
            K ? 'Hold Boost to go faster' : 'Hold Shift to boost',
            'Keep the target centered until the red ring closes, then ' + (K ? 'tap Missile' : 'press F'),
            'Destroyed enemies drop pickups. Fly into the glowing one',
            'A real Thorn. Shoot it down, or ' + (K ? 'tap Special' : 'press E') + ' for your special move',
          ][this.s] || '';
        if (this.s === 0) this.hoop();
        if (this.s === 1) for (const x of [-60, 0, 60]) this.dummy(420, x, x / 3, 20);
        if (this.s === 3) {
          P.ms = SH.ms;
          this.dummy(520, 40, 20, 60);
        }
        if (this.s === 4) drop(this.ahead(330, 40, -20), 'over');
        if (this.s === 5) P.sp = 100;
        if (this.s === 5) spawn('thorn', this.ahead(700, 80, 40));
      },
      hoop() {
        this.r = W.hoop();
        const a = this.n;
        this.r.position.copy(this.ahead(330, [0, 90, -110][a], [0, 40, -30][a]));
        look(tv.copy(this.r.position).sub(P.pos), UP, this.r.quaternion);
        world.add(this.r);
      },
      dummy(d, x, y, hp) {
        const e = add('part', W.dummy(), this.ahead(d, x, y), {
          r: 11,
          hp,
          name: 'Target',
          pts: 50,
          k: { ...PART, boom: 8, fx: KIND.shard.fx, snd: 3 },
        });
        e.vel.copy(rv(5));
      },
      tick(dt) {
        this.t += dt;
        G.obj = `Step ${Math.min(6, this.s + 1)} of 6`;
        G.mark = null;
        const far = (p) => p.distanceTo(P.pos) > 1100;
        if (this.s === 0) {
          G.mark = this.r.position;
          const d = this.r.position.distanceTo(P.pos);
          if (d < 36) {
            world.remove(this.r);
            A.tone(880, 1320, 0.15, 0.14);
            if (++this.n > 2) this.next();
            else this.hoop();
          } else if (d > 620) {
            world.remove(this.r);
            this.hoop();
          }
        } else if (this.s === 1 || this.s === 3) {
          const f = foes();
          if (!f.length) this.next();
          else if (f.every((e) => far(e.pos))) {
            f.forEach((e, i) => {
              e.pos.copy(this.ahead(450, i * 50 - 40, 0));
            });
          }
          if (this.s === 3 && !P.ms) P.ms = SH.ms;
        } else if (this.s === 2) {
          if (P.boost > 0.5) this.n += dt;
          if (this.n > 1.2) this.next();
        } else if (this.s === 4) {
          const q = picks[0];
          if (P.od > 0) this.next();
          else if (!q || far(q.pos)) {
            picks.forEach((q) => (q.t = 0));
            drop(this.ahead(330), 'over');
          } else G.mark = q.pos;
        } else if (this.s === 5) {
          if (!foes().length) {
            S.taught = true;
            save();
            this.s = 6;
            this.tip = '';
            win('You are ready.');
          }
        }
      },
    },
    {
      id: 'rescue',
      name: 'Seeds of Light',
      brief: 'Save the pods lost in the great vines',
      map: 4,
      init() {
        makeRocks(210, 2000, 170);
        this.saved = 0;
        this.next = 6;
        this.h = [];
        for (let i = 0; i < 8; i++) {
          const e = add('pod', W.pod(), rv(420 + i * 95), {
            team: 0,
            r: 7,
            hp: [150, 105, 80][S.diff],
            name: 'Pod',
            k: { boom: 9, fx: [1.9, 0.72, 0.2], snd: 0 },
          });
          e.pos.y *= 0.45;
          e.vel.copy(rv(5));
          this.h.push(e);
        }
        for (let k = 0; k < 3; k++)
          for (const o of rocks)
            for (const e of this.h)
              if (o.p.distanceTo(e.pos) < o.r + 125)
                o.p
                  .sub(e.pos)
                  .setLength(o.r + 130)
                  .add(e.pos);
        lod();
        say('Control', 'Eight escape pods adrift in the garden. Fly close to pick them up. We need five.');
      },
      tick(dt) {
        const left = this.h.filter((e) => !e.dead && !e.gone);
        G.mark = null;
        if (left.length) {
          left.sort((a, b) => a.pos.distanceToSquared(P.pos) - b.pos.distanceToSquared(P.pos));
          G.mark = left[0].pos;
          for (const e of left) {
            e.obj.rotation.y += dt * 0.4;
            if (e.pos.distanceTo(P.pos) < 48 && !P.over) {
              e.gone = true;
              e.obj.visible = false;
              this.saved++;
              G.score += 300;
              G.pop = { s: `Pod aboard, ${this.saved} saved`, t: 1.8 };
              A.tone(660, 990, 0.16, 0.16);
              A.tone(990, 1320, 0.2, 0.14, 'sine', 0, null, 0.1);
              FX.add(P.pos, P.vel, 0.5, 3, 26, 0.6, 1.8, 1.2, 2);
            }
          }
          G.obj = `Pods saved: ${this.saved} of 5. ${left.length} still adrift`;
          if (this.saved + left.length < 5) return lose('Too many pods were lost.');
          this.next -= dt;
          if (this.next < 0) {
            this.next = 19;
            if (foes().length < 7) {
              const k = (this.n = (this.n || 0) + 1);
              wave(2 + Math.min(3, k), k % 2, left[left.length - 1].pos, 650);
              if (k === 1) say('Control', 'Duskmoths. Do not fly through the pollen.');
              if (k === 2) say('Control', 'That big flower is healing them. Kill the Nursebloom first.');
            }
          }
          return;
        }
        if (!this.b) {
          this.b = 1;
          summon('orchid', P.pos.clone().addScaledVector(fwd(P.q), 850));
          say('Control', 'Pods are away. And something just opened behind you.');
          return;
        }
        if (G.boss) {
          G.obj = G.boss.core.shield ? `Cut the petals: ${G.boss.parts.filter((e) => !e.dead).length} left` : 'Destroy the core';
          return;
        }
        win(`${this.saved} of 8 pods saved.`);
      },
    },
    {
      id: 'beacons',
      name: 'Call Down Thunder',
      brief: 'Hold three storm rods above a drowned city',
      map: 5,
      init() {
        makeRocks(190, 2300, 260);
        this.next = 9;
        this.c = 0;
        this.rods = [
          [0, 0, -620],
          [760, 160, -1250],
          [-620, -140, -1750],
        ].map((p) => {
          const o = W.rod();
          o.position.set(...p);
          world.add(o);
          return { o, p: o.position, v: 0 };
        });
        for (const o of rocks)
          for (const r of this.rods)
            if (o.p.distanceTo(r.p) < o.r + 190)
              o.p
                .sub(r.p)
                .setLength(o.r + 200)
                .add(r.p);
        lod();
        say('Control', 'Three rods, Kestrel. Stay inside the glow until each one charges.');
      },
      tick(dt) {
        const r = this.rods[this.c];
        G.mark = null;
        this.next -= dt;
        if (this.next < 0 && !this.b) {
          this.next = 21;
          if (foes().length < 7) {
            const k = (this.n = (this.n || 0) + 1);
            wave(2 + Math.min(3, k), k % 2, r.p, 800);
            if (k === 1) say('Control', 'Arclets. They zap up close, so kill them before they reach you.');
            if (k === 2) say('Control', 'Thunderdrum. When it hums, get clear of the ring.');
          }
        }
        this.rods.forEach((q, i) => {
          q.o.userData.z.visible = i === this.c && !this.b;
          if (i < this.c && R() < dt * 2.5)
            zap(
              q.p.clone().add(tv.set(0, 66, 0)),
              q.p
                .clone()
                .add(rv(420))
                .add(tv.set(0, 500, 0)),
              0.7,
              0.9,
              2,
              40,
              40,
            );
        });
        if (r) {
          const inside = r.p.distanceTo(P.pos) < 170,
            foe = foes().some((e) => e.spd && !e.k.heavy && e.pos.distanceTo(r.p) < 170);
          if (inside && !foe) r.v = Math.min(1, r.v + dt / 13);
          r.o.userData.k.material.color.setRGB(0.4 + r.v * 3, 0.47 + r.v * 2.8, 0.66 + r.v * 0.6);
          G.mark = inside ? null : r.p;
          G.obj = `Rod ${this.c + 1} of 3: ${Math.round(r.v * 100)}%${inside ? (foe ? '. Blocked: clear the Arclets' : ', charging') : '. Fly to it'}`;
          if (r.v >= 1) {
            this.c++;
            A.eshot(P.pos, 6);
            A.boom(P.pos, 1);
            FX.add(r.p, zero, 1, 30, 520, 1, 1.2, 2.2, 2);
            hitAll(r.p, 420, 160);
            P.hu = Math.min(100, P.hu + 20);
            P.ms = SH.ms;
            G.score += 500;
          }
          return;
        }
        if (!this.b) {
          this.b = 1;
          summon('engine', P.pos.clone().addScaledVector(fwd(P.q), 850));
          say('Control', 'You called down something, all right. Take out its pylons!');
          return;
        }
        if (G.boss) {
          G.obj = G.boss.core.shield ? `Pylons left: ${G.boss.parts.filter((e) => !e.dead).length}` : 'Destroy the core';
          return;
        }
        win('The Thunder Engine is silent.');
      },
    },
    {
      id: 'race',
      mode: 1,
      name: 'Ring Race',
      brief: 'Sixteen rings against the clock',
      safe: true,
      init() {
        const m = this.map ?? 0;
        let sd = 1234 + m * 777;
        const q = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
        makeRocks(230, 1500, 90, new V(0, 0, -2700));
        this.r = [];
        let p = new V(0, 0, -60),
          a = 0,
          b = 0,
          len = 0;
        for (let i = 0; i < 16; i++) {
          a += (q() - 0.5) * 1.5;
          b = clamp(b + (q() - 0.5) * 0.9, -0.6, 0.6);
          a = clamp(a, -1.15, 1.15);
          const d = new V(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)),
            L = 300 + q() * 170;
          p = p.clone().addScaledVector(d, L);
          len += L;
          const o = W.hoop();
          o.position.copy(p);
          look(d, UP, o.quaternion);
          o.visible = i < 3;
          world.add(o);
          this.r.push(o);
          for (const k of rocks)
            if (k.p.distanceTo(p) < k.r + 85)
              k.p
                .sub(p)
                .setLength(k.r + 90)
                .add(p);
        }
        lod();
        this.n = 0;
        this.gold = len / 262;
        this.time = 0;
        this.go = 3;
        P.thr = 1;
      },
      tick(dt) {
        if (this.go > 0) {
          this.go -= dt;
          P.pos.set(0, 0, 0);
          P.vel.set(0, 0, 0);
          G.title = { s: this.go > 0 ? String(Math.ceil(this.go)) : 'Go!', t: this.go > 0 ? 0.3 : 0.8 };
          if (Math.ceil(this.go) !== this.lc) {
            this.lc = Math.ceil(this.go);
            A.tone(this.lc ? 520 : 1040, this.lc ? 520 : 1040, 0.2, 0.2);
          }
          return;
        }
        const o = this.r[this.n];
        if (!o) return;
        this.time += dt;
        G.mark = o.position;
        G.center = P.pos;
        G.obj = `Ring ${this.n + 1} of 16. Time ${clock(this.time)}. Gold ${clock(this.gold)}`;
        if (o.position.distanceTo(P.pos) < 40) {
          o.visible = false;
          this.n++;
          P.en = Math.min(100, P.en + 30);
          G.pop = { s: `Ring ${this.n}`, t: 0.8 };
          A.tone(700 + this.n * 45, 1000 + this.n * 45, 0.16, 0.16);
          FX.add(P.pos, P.vel, 0.5, 4, 50, 0.7, 2, 1.6, 2);
          for (let i = this.n; i < this.n + 3 && i < 16; i++) this.r[i].visible = true;
          if (this.n > 15) {
            G.mark = null;
            G.over = 1;
            G.won = true;
          }
        }
      },
    },
    {
      id: 'rush',
      mode: 1,
      name: 'Boss Rush',
      brief: 'All five bosses, one hull',
      map: 0,
      init() {
        this.i = 0;
        this.wait = 3;
        makeRocks(130, 2400, 420);
        say('Control', 'Five of them, one of you. Good luck, Kestrel.');
      },
      tick(dt) {
        if (G.boss) {
          G.obj = `Boss ${this.i} of 5: ${G.boss.core.shield ? 'break its glowing parts' : 'destroy the core'}`;
          return;
        }
        if (this.i > 4 && G.downed > 4) return win('All five bosses are down.');
        this.wait -= dt;
        G.obj = `Boss ${this.i + 1} of 5 is coming`;
        if (this.wait < 0) {
          const k = ['briar', 'fathom', 'orchid', 'prism', 'engine'][this.i],
            m = [0, 1, 4, 3, 5][this.i];
          if (this.i) {
            P.hu = Math.min(100, P.hu + 35);
            P.ms = SH.ms;
          }
          P.flash = 1;
          setTheme(m);
          this.i++;
          this.wait = 5;
          summon(k, P.pos.clone().addScaledVector(fwd(P.q), 850), 0.8 + this.i * 0.06);
        }
      },
    },
    {
      id: 'duel',
      mode: 1,
      name: 'Duel',
      brief: 'Rival pilots in the other ships, one at a time',
      init() {
        this.i = 0;
        this.wait = 3;
        makeRocks(200, 1500, 200);
        this.l = W.SHIPS.filter((s) => s !== SH);
        say('Control', 'Six rivals. They fly what you fly, and they are quicker than the drones.');
      },
      tick(dt) {
        const f = foes();
        if (f.length) {
          G.obj = `Rival ${this.i} of ${this.l.length}: ${f[0].name}`;
          return;
        }
        if (this.i >= this.l.length) return win('Nobody left to challenge you.');
        this.wait -= dt;
        G.obj = `Rival ${this.i + 1} of ${this.l.length} approaching`;
        if (this.wait < 0) {
          const sh = this.l[this.i++];
          this.wait = 3.5;
          if (this.i > 1) {
            P.hu = Math.min(100, P.hu + 40);
            P.ms = Math.min(SH.ms, P.ms + 2);
          }
          const e = spawnRival(sh, P.pos.clone().addScaledVector(fwd(P.q), 800));
          e.hp = e.max = ((520 + this.i * 70) * hpk()) / sh.armor ** 0.5;
          G.title = { s: sh.name, t: 2.2 };
        }
      },
    },
  ];
  const spawnRival = (sh, p) => {
    const k = KIND.rival;
    k.make = () => {
      const o = sh.make(false),
        w2 = new T.Group();
      o.scale.setScalar(0.82);
      w2.add(o);
      if (sh.sp.id === 'lance') {
        const b = W.goldBeam();
        w2.add(b);
        w2.userData.beam = b;
      }
      return w2;
    };
    k.trail = sh.trail.map((v) => v * 2.4);
    const e = spawn('rival', p);
    e.ship = sh;
    e.name = 'Rival ' + sh.name;
    return e;
  };
  const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`,
    IX = (id) => MIS.findIndex((m) => m.id === id),
    CAMPAIGN = ['field', 'convoy', 'loom', 'rescue', 'beacons'],
    mapOf = (i) => MIS[i].map ?? i;
  const rockTint = () => {
    const a = W.THEMES[Math.max(0, theme)].rock[R() < 0.5 ? 0 : 1];
    return new T.Color().setHSL(a[0] + (R() - 0.5) * 0.03, a[1] * (0.6 + R() * 0.8), a[2] + R() * a[3]).multiplyScalar(1.5);
  };
  /* the map's own terrain and debris, kept clear of everything the mission needs */
  function terrain() {
    const L = W.land,
      keep = [[0, 0, 0, 230]],
      far = (m) => [m.x, m.y, m.z];
    rocks = rocks.filter((o) => !o.hid);
    if (P.pos.lengthSq() > 1) keep.push([...far(P.pos), 230]);
    if (mission.rods) mission.rods.forEach((r) => keep.push([...far(r.p), 230]));
    if (mission.r && mission.r.forEach) mission.r.forEach((r) => keep.push([...far(r.position), 85]));
    if (mission.id === 'convoy') for (let z = 500; z > -5800; z -= 150) keep.push([0, 0, z, 330]);
    if (mission.o) for (let z = -1200; z > -3400; z -= 200) keep.push([0, 0, z, 760]);
    const S = L.fill(keep, mission.id === 'school');
    if (mission.id === 'rescue')
      for (let k = 0; k < 6; k++)
        for (const e of mission.h)
          for (const c of S) {
            tv.set(c[0], c[1], c[2]);
            if (e.pos.distanceTo(tv) < c[3] + 60) e.pos.sub(tv).setLength(c[3] + 65).add(tv);
          }
    if (L.floor !== null) {
      for (const o of rocks) if (o.p.y < L.floor + o.r * 1.2 + 30) o.p.y = L.floor + o.r * 1.2 + 30 + R() * 420;
      for (const e of E) if (e.pos.y < L.floor + 60) e.pos.y = L.floor + 60;
    }
    for (const o of rocks) {
      if (o.on && S.some((c) => (o.p.x - c[0]) ** 2 + (o.p.y - c[1]) ** 2 + (o.p.z - c[2]) ** 2 < (o.r + c[3] * 0.9) ** 2)) o.on = false;
      if (L.upright()) {
        o.a = UP.clone();
        o.w *= 0.4;
        o.q.setFromAxisAngle(UP, R() * TAU);
      }
    }
    for (const c of S) rocks.push({ p: new V(c[0], c[1], c[2]), r: c[3], k: 0, a: UP, w: 0, q: new T.Quaternion(), hp: 1e9, on: true, hid: true });
    lod();
  }
  function setTheme(i) {
    if (i === theme) return;
    theme = i;
    const h = W.THEMES[i];
    scene.environment = cscene.environment = skyo.bake(i);
    W.land.set(i);
    const db = W.land.debris(i);
    rockM.forEach((m, k) => ((m.geometry = db.near[k]), (m.material = db.mat)));
    rockF.forEach((m, k) => ((m.geometry = db.far[k]), (m.material = db.mat)));
    dl.position.copy(sun);
    dl.color.set(h.light);
    cSun.color.set(h.light);
    bl.color.set(h.fill);
    motes.material.uniforms.a.value.set(h.motes[0]);
    motes.material.uniforms.b.value.set(h.motes[1]);
    for (const o of rocks) o.tint = null;
    if (mission && G.mode !== 'load' && rocks.length) terrain();
  }
  function start(i, asDemo, opt) {
    const th = asDemo ? menuTheme : (opt?.map ?? MIS[i].map ?? i);
    setTheme(th);
    A.song(asDemo ? 7 : th);
    if (!asDemo) fetch('music6a.mp3').catch(() => {});
    clear();
    FX.reset();
    demo = !!asDemo;
    mission = Object.create(MIS[i]);
    mission.idx = i;
    mission.opt = opt;
    if (opt?.map !== undefined) mission.map = opt.map;
    G = {
      mode: demo ? 'demo' : 'play',
      t: 0,
      score: 0,
      kills: 0,
      shots: 0,
      hits: 0,
      streak: 0,
      streakT: 0,
      msg: [],
      cap: null,
      obj: '',
      center: zero,
      over: 0,
    };
    Object.assign(P, {
      thr: 0.6,
      sh: 100,
      hu: 100,
      en: 100,
      ms: SH.ms,
      msT: 0,
      cd: 0,
      regen: 0,
      shake: 0,
      hurt: 0,
      boost: 0,
      drift: 0,
      over: false,
      flash: 0,
      mark: 0,
      sp: 100,
      bomb: null,
      saw: null,
      thrown: 0,
      lance: 0,
      slip: 0,
      nova: 0,
      od: 0,
      sv: 0,
      lock: 0,
      from: null,
    });
    P.pos.set(0, 0, 0);
    P.vel.set(0, 0, -90);
    P.q.identity();
    P.av.set(0, 0, 0);
    mission.init();
    if (mission.id === 'race' && W.land.floor !== null) {
      const lift = Math.max(0, W.land.floor + 130 - Math.min(...mission.r.map((r) => r.position.y)));
      mission.r.forEach((r, i) => (r.position.y += lift * Math.min(1, (i + 1) / 4)));
    }
    terrain();
    if (mission.id === 'convoy') {
      P.pos.set(330, 90, 60);
      look(new V(-0.42, -0.1, -1).normalize(), UP, P.q);
    }
    if (mission.o) {
      P.pos.set(560, 120, 250);
      look(new V(-0.06, -0.02, -1).normalize(), UP, P.q);
    }
    inp.x = inp.y = 0;
  }
  function win(s) {
    if (G.over) return;
    G.over = 1;
    G.won = true;
    G.note = s;
    G.score += Math.round(P.hu * 10) + Math.max(0, Math.round((300 - G.t) * 5));
    say('Control', 'Outstanding, Kestrel. Come home.');
  }
  function lose(s) {
    if (G.over) return;
    G.over = 1;
    G.won = false;
    G.note = s;
  }
  function hurtP(d, from) {
    if (P.over || G.won) return;
    if (mission.safe) {
      P.shake = Math.max(P.shake, 0.2);
      return;
    }
    if (P.sv > 0) {
      A.ping();
      return;
    }
    d *= clamp(0.35 + G.t / 22, 0.35, 1);
    d *= SH.armor * [0.38, 0.85, 1.35][S.diff] * (demo ? 0.1 : 1);
    P.regen = 3.5;
    const s = Math.min(P.sh, d);
    P.sh -= s;
    const b = d - s;
    P.hu -= b * 0.8;
    P.shake = Math.max(P.shake, clamp(d / 22, 0.25, 1));
    P.hurt = Math.max(P.hurt, b > 0 ? 0.7 : 0.2);
    if (from) P.from = { p: from.clone(), t: 1.4 };
    A.hit();
    if (P.hu <= 0) {
      P.hu = 0;
      P.over = true;
      boom(P.pos.clone().add(fwd(P.q).multiplyScalar(9)), 9);
      P.flash = 0.8;
      lose(mission.w > 0 && mission.id === 'endless' ? `You held through wave ${mission.w}.` : 'Your Kestrel was destroyed.');
    }
  }
  function kill(e, silent) {
    e.dead = true;
    world.remove(e.obj);
    if (target === e) target = null;
    const s = { thorn: 8, burr: 15, hauler: 46, vane: 26, turret: 11, heart: 60 }[e.type] || e.k.boom,
      vio = mission.o && !e.k;
    boom(e.pos, s, e.vel.clone().multiplyScalar(0.5), silent, e.k ? e.k.fx : vio ? KIND.slag.fx : undefined);
    if (e.k && !silent) {
      A.death(e.pos, e.k.snd);
      if (e.k.split) for (let i = 0; i < e.k.split; i++) spawn('splinter', e.pos.clone().add(rv(16)));
    }
    for (let i = 0; i < (e.k && !e.k.heavy ? 9 : 18); i++) DB.add(e.pos, e.vel, s * 0.22);
    if (e.type === 'hauler') {
      say('Control', `${e.name} is gone. Protect the rest.`);
      return;
    }
    if (silent) return;
    if (e.byP) {
      G.kills++;
      G.streak++;
      G.streakT = 8;
      const m = 1 + Math.min(4, G.streak - 1) * 0.25;
      G.score += Math.round(e.pts * m);
      G.pop = { s: `${e.name} down  +${Math.round(e.pts * m)}`, t: 1.8 };
      A.kill();
      if (mission.id !== 'school' && R() < (e.k && e.k.heavy ? 0.8 : e.type === 'turret' ? 0.35 : 0.2)) drop(e.pos);
    }
    if (e.type === 'vane') {
      P.hu = Math.min(100, P.hu + [30, 20, 10][S.diff]);
      P.ms = Math.min(SH.ms, P.ms + 1);
    }
  }
  const drop = (p, k) => {
    k = k || (P.hu < 55 && R() < 0.6 ? 'repair' : ['repair', 'ammo', 'over', 'surge'][(R() * 4) | 0]);
    const o = W.pickup(k);
    o.position.copy(p);
    world.add(o);
    picks.push({ k, o, pos: p.clone(), t: 28 });
  };
  function pickTick(dt) {
    P.od = Math.max(0, P.od - dt);
    P.sv = Math.max(0, P.sv - dt);
    for (const q of picks) {
      q.t -= dt;
      const d = q.pos.distanceTo(P.pos);
      if (d < 170 && !P.over) q.pos.lerp(P.pos, ease(d < 60 ? 9 : 2.4, dt));
      q.o.position.copy(q.pos);
      q.o.rotation.set(0, G.t * 1.6, 0);
      q.o.visible = q.t > 5 || ((q.t * 6) | 0) % 2 === 0;
      if (d < 15 && !P.over) {
        q.t = 0;
        q.got = 1;
        const n = W.PICK[q.k][1];
        if (q.k === 'repair') P.hu = Math.min(100, P.hu + 35);
        if (q.k === 'ammo') P.ms = Math.min(SH.ms, P.ms + 3);
        if (q.k === 'over') P.od = 9;
        if (q.k === 'surge') {
          P.sv = 7;
          P.sh = 100;
        }
        G.pop = {
          s: {
            repair: 'Hull repaired',
            ammo: '+3 missiles',
            over: 'Overdrive: faster, stronger guns',
            surge: 'Shield surge: nothing can hurt you',
          }[q.k],
          t: 2,
        };
        G.score += 25;
        A.tone(660, 990, 0.16, 0.16);
        A.tone(990, 1480, 0.22, 0.14, 'sine', 0, null, 0.1);
        FX.add(P.pos, P.vel, 0.5, 3, 26, 0.5, 1.6, 1.1, 2);
      }
      if (q.t <= 0) world.remove(q.o);
    }
    picks = picks.filter((q) => q.t > 0);
  }
  function damage(e, d, byP) {
    if (e.dead || e.gone) return;
    if (G.won || (e.type === 'heart' && mission.open < 0.8)) return;
    if (e.shield) {
      if (byP && G.t - (e.sm || -9) > 5) {
        e.sm = G.t;
        G.pop = { s: e.hint, t: 2 };
      }
      return;
    }
    e.hp -= d;
    e.hurt = 1;
    if (byP) {
      e.byP = 1;
      P.mark = 1;
      A.ping();
      if (e.st === 'hunt' && e.spd && R() < [0.12, 0.22, 0.45][S.diff] * e.k.dodge) {
        e.st = 'evade';
        e.stT = 1.2 + R();
      }
    }
    if (e.hp <= 0) kill(e);
  }

  /* ---------- player ---------- */
  const lead = (from, vel, e, sp) => {
    const d = e.pos.clone().sub(from),
      rel = e.vel.clone().sub(vel);
    let t = d.length() / sp;
    for (let i = 0; i < 3; i++) t = d.clone().addScaledVector(rel, t).length() / sp;
    return e.pos.clone().addScaledVector(rel, t);
  };
  const PB = 820,
    OD = new T.Color(7, 1.6, 3.4);
  function setView(v) {
    S.view = v;
    save();
    cq.copy(P.q);
    const n = v ? 'Third person' : 'Cockpit';
    $('view').value = v;
    $('view2').firstElementChild.textContent = 'View: ' + n;
    if (G.mode === 'play') G.pop = { s: n + ' view', t: 1.4 };
  }
  function nextTarget() {
    const f = fwd(P.q),
      l = foes()
        .filter((e) => !e.shield && (e.type !== 'turret' || e.pos.distanceTo(P.pos) < 900))
        .map((e) => {
          const d = e.pos.clone().sub(P.pos),
            n = d.length();
          return [e, n * (1.6 - d.dot(f) / n) * (e === target ? 9 : 1)];
        })
        .sort((a, b) => a[1] - b[1]);
    target = l[0] ? l[0][0] : null;
    P.lock = 0;
  }
  /* ---------- special moves: one per ship, each on its own cooldown (SHIPS in world.js) ---------- */
  let beamM, waveM;
  const LC = [2.6, 1.4, 0.35];
  function special() {
    const id = SH.sp.id;
    if (P.sp < 100 || P.over) return;
    const live = foes().filter((e) => !e.shield);
    if (id === 'swarm' && !live.length) {
      G.pop = { s: 'No targets for the swarm', t: 1.4 };
      return;
    }
    if (
      id === 'chain' &&
      !live.some((e) => e.pos.distanceTo(P.pos) - e.r < 780 && tv.copy(e.pos).sub(P.pos).angleTo(fwd(P.q)) < 0.75)
    ) {
      G.pop = { s: 'Point at an enemy within 780 m', t: 1.4 };
      return;
    }
    P.sp = 0;
    G.rd = 0;
    specialExtra(id);
    G.title = { s: SH.sp.name, t: 1.3 };
    if (id === 'lance') {
      P.lance = 2.6;
      P.lt = 0;
      A.tone(110, 440, 0.35, 0.5, 'sawtooth');
      A.tone(82, 78, 2.6, 0.55, 'sawtooth');
      A.noise(2.6, 0.5, 3200, 1400, 0, 'bandpass');
    }
    if (id === 'slip') {
      P.slip = 5;
      A.tone(900, 70, 0.9, 0.4, 'sine');
      A.noise(0.9, 0.4, 4000, 200, 0, 'bandpass');
      A.warp(0.62);
    }
    if (id === 'hammer') {
      P.nova = 0.001;
      P.nh = new Set();
      P.shake = 1;
      P.flash = 0.28;
      A.tone(75, 20, 1.6, 1.1);
      A.tone(160, 32, 0.7, 0.7, 'square');
      A.noise(1.5, 1, 2400, 50);
      for (let i = 0; i < 40; i++) FX.add(P.pos, rv(170).add(P.vel), 0.9 + R() * 0.5, 5, 1, 1.6, 2.4, 0.5);
    }
    if (id === 'swarm') {
      live.sort((a, b) => a.pos.distanceToSquared(P.pos) - b.pos.distanceToSquared(P.pos));
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12,
          v = tv2
            .set(Math.cos(a) * 95, Math.sin(a) * 95, -40)
            .applyQuaternion(P.q)
            .add(P.vel)
            .clone();
        fire(P.pos.clone().addScaledVector(v, 0.03), v, live[i % Math.min(live.length, 12)], 0, {
          make: W.firefly,
          sp: 330,
          own: 34,
          life: 7,
          c: [1.1, 0.3, 0.95],
        });
        A.tone(900 + i * 130, 1500 + i * 130, 0.22, 0.07, 'sine', Math.cos(a), null, i * 0.03);
      }
    }
  }
  const hitAll = (p, r, dmg) => {
    for (const e of foes()) {
      const d = e.pos.distanceTo(p) - e.r;
      if (d < r) damage(e, dmg * (1.1 - (0.5 * Math.max(0, d)) / r) * (e.big ? 0.6 : 1), 2);
    }
    for (const m of msl) if (m.team && m.pos.distanceTo(p) < r) m.hp = 0;
    for (const b of bolts) if (b.team && b.l > 0 && b.p.distanceTo(p) < r) b.l = 0;
  };
  function specialExtra(id) {
    if (id === 'blink') {
      const f = fwd(P.q);
      let go = 300;
      for (const o of rocks)
        if (o.on) {
          const t = segHit(P.pos, f, go + 20, o.p, o.r + 9);
          if (t >= 0) go = Math.min(go, Math.max(0, t - o.r - 14));
        }
      while (go > 0 && solid(tv.copy(P.pos).addScaledVector(f, go), 14)) go -= 20;
      P.bomb = { p: P.pos.clone(), t: 0.45 };
      for (let i = 0; i < 14; i++)
        FX.add(P.pos.clone().addScaledVector(f, (Math.max(0, go) * i) / 14), zero, 0.5, 5, 0.5, 1.3, 0.7, 0.25);
      P.pos.addScaledVector(f, Math.max(0, go));
      FX.add(P.pos, P.vel, 0.4, 2, 34, 1.4, 0.8, 0.3, 2);
      P.flash = 0.05;
      P.sv = Math.max(P.sv, 0.5);
      A.tone(300, 2400, 0.16, 0.35);
      A.tone(2400, 500, 0.22, 0.2, 'sine', 0, null, 0.1);
    }
    if (id === 'saw') {
      const o = W.sawBlade();
      world.add(o);
      P.saw = { o, p: P.pos.clone().addScaledVector(fwd(P.q), 12), v: fwd(P.q).multiplyScalar(620).add(P.vel), t: 0, h: 0 };
      A.tone(180, 520, 1.1, 0.4, 'sawtooth');
      A.noise(1.4, 0.35, 1500, 5200, 0, 'bandpass');
    }
    if (id === 'chain') {
      const f = fwd(P.q);
      let from = P.pos.clone().addScaledVector(f, 8),
        dmg = 105;
      const done = new Set();
      A.eshot(P.pos, 6);
      A.noise(0.6, 0.8, 8000, 300, 0, 'highpass');
      for (let i = 0; i < 8; i++) {
        let best = null,
          bd = i ? 400 : 780;
        for (const e of foes()) {
          if (e.shield || done.has(e)) continue;
          const d = e.pos.distanceTo(from) - e.r;
          if (d < bd && (i || tv.copy(e.pos).sub(P.pos).angleTo(f) < 0.75)) {
            bd = d;
            best = e;
          }
        }
        if (!best) break;
        done.add(best);
        zap(from, best.pos, 1.2, 1.7, 3.2, 34, 13);
        zap(from, best.pos, 0.6, 0.8, 2, 22, 22);
        from = best.pos.clone();
        if (best.spd) best.stun = 1.6;
        damage(best, dmg * (best.big ? 0.8 : 1), 2);
        dmg *= 0.9;
      }
    }
  }
  function specialTick(dt) {
    if (P.bomb && (P.bomb.t -= dt) <= 0) {
      boom(P.bomb.p, 22, zero, 0, [1.9, 0.9, 0.25]);
      FX.add(P.bomb.p, zero, 0.6, 10, 340, 1, 0.6, 0.25, 2);
      hitAll(P.bomb.p, 180, 120);
      P.bomb = null;
    }
    if (P.saw) {
      const q = P.saw;
      q.t += dt;
      if (q.t > 0.75) {
        tv.copy(P.pos).sub(q.p);
        const d = tv.length();
        q.v.lerp(tv.normalize().multiplyScalar(720), ease(4.5, dt));
        if (d < 22 || q.t > 4) {
          world.remove(q.o);
          P.saw = null;
        }
      } else q.v.multiplyScalar(1 - ease(0.7, dt));
      q.p.addScaledVector(q.v, dt);
      q.o.position.copy(q.p);
      q.o.rotation.y -= dt * 26;
      FX.add(q.p.clone().add(rv(6)), zero, 0.3, 3.4, 0.5, 1.3, 0.5, 0.4);
      if ((q.h -= dt) < 0) {
        q.h = 0.07;
        for (const e of foes())
          if (e.pos.distanceTo(q.p) < e.r + 15) {
            damage(e, e.big ? 13 : 24, 2);
            spark(e.pos, zero, 2, 0.9, 0.7, 5);
          }
        for (const m of msl) if (m.team && m.pos.distanceTo(q.p) < 24) m.hp = 0;
      }
    }
    if (inp.special) special();
    inp.special = 0;
    if (P.over) P.lance = P.slip = 0;
    if (!P.lance && !P.slip) P.sp = Math.min(100, P.sp + (dt * 100) / SH.sp.cd); // cooldown starts once the move ends
    beamM ||= scene.add(W.lance()).children.at(-1);
    waveM ||= scene.add(W.wavefront()).children.at(-1);
    if (P.lance > 0) {
      // Sunlance
      P.lance = Math.max(0, P.lance - dt);
      const f = fwd(P.q),
        o = tv2.set(0, -2.4, -7).applyQuaternion(P.q).add(P.pos).clone();
      P.shake = Math.max(P.shake, 0.28);
      P.lt -= dt;
      if (P.lt <= 0) {
        P.lt = 0.08;
        for (const e of foes())
          if (segHit(o, f, 1500, e.pos, e.r + 5) >= 0) {
            damage(e, e.big || e.type === 'heart' ? 8 : 15, 2);
            FX.add(e.pos.clone().addScaledVector(f, -e.r * 0.7), rv(30), 0.4, 5, 1, ...LC);
          }
        for (const m of msl) if (m.team && segHit(o, f, 1500, m.pos, 9) >= 0) m.hp = 0;
        for (const r of rocks)
          if (r.on && r.r < 17 && segHit(o, f, 1200, r.p, r.r) >= 0) {
            r.on = false;
            boom(r.p, r.r * 0.5);
            lod();
          }
      }
      for (let i = 0; i < 2; i++) FX.add(o.clone().addScaledVector(f, R() * 260), rv(14), 0.5, 1.6, 0.3, ...LC);
    }
    if (P.slip > 0) {
      P.slip -= dt;
      FX.add(
        tv
          .set((R() - 0.5) * 9, (R() - 0.5) * 2, 3)
          .applyQuaternion(P.q)
          .add(P.pos),
        zero,
        0.7,
        2.6,
        0.4,
        0.3,
        1.5,
        1.4,
      );
      if (P.slip <= 0) {
        P.slip = 0;
        A.warp(1);
        A.tone(120, 700, 0.5, 0.3, 'sine');
      }
    }
    if (P.nova > 0) {
      // Hammerfall
      P.nova += dt / 0.62;
      const r = 280 * Math.min(1, P.nova) ** 0.6;
      for (const e of foes())
        if (!P.nh.has(e) && e.pos.distanceTo(P.pos) < r + e.r) {
          P.nh.add(e);
          const n = e.pos.clone().sub(P.pos).normalize();
          if (e.spd) {
            e.vel.addScaledVector(n, 190);
            e.st = 'evade';
            e.stT = 1.6;
            e.brk = n;
          }
          damage(e, (e.big ? 90 : 150) * (1.15 - e.pos.distanceTo(P.pos) / 560), 2);
        }
      for (const b of bolts)
        if (b.team && b.l > 0 && b.p.distanceTo(P.pos) < r) {
          b.l = 0;
          spark(b.p, zero, 1.6, 2.6, 0.5, 2);
        }
      for (const m of msl) if (m.team && m.pos.distanceTo(P.pos) < r) m.hp = 0;
      for (const o of rocks)
        if (o.on && o.r < 17 && o.p.distanceTo(P.pos) < r) {
          o.on = false;
          boom(o.p, o.r * 0.5);
          lod();
        }
      if (P.nova >= 1.25) P.nova = 0;
    }
  }
  function drawSpecial() {
    if (!beamM) return;
    beamM.visible = P.lance > 0;
    if (P.lance > 0) {
      beamM.position.set(0, -2.4, -7).applyQuaternion(P.q).add(P.pos);
      beamM.quaternion.copy(P.q);
      const w = 1.5 * Math.min(1, P.lance * 5, (2.65 - P.lance) * 9) * (1 + Math.sin(ft * 70) * 0.12);
      beamM.scale.set(w, w, 1500);
    }
    waveM.visible = P.nova > 0;
    if (P.nova > 0) {
      waveM.position.copy(P.pos);
      waveM.scale.setScalar(280 * Math.min(1, P.nova) ** 0.6);
      const k = Math.max(0, 1.25 - P.nova) * 1.5;
      waveM.material.uniforms.c.value.setRGB(0.55 * k, 1.1 * k, 0.14 * k);
    }
  }
  function player(dt) {
    if (P.over) {
      P.pos.addScaledVector(P.vel, dt * 0.4);
      P.q.multiply(tq.setFromAxisAngle(tv.set(0.2, 0.1, 1).normalize(), dt));
      return;
    }
    const k = (P.boost > 0.3 ? 0.8 : P.drift ? 1.3 : 1) * SH.turn * (P.lance > 0 ? 0.5 : 1);
    let wx = -inp.y * 2.1 * k,
      wy = -inp.x * 1.7 * k;
    if (S.aim && P.kb && P.leadP && target && !target.dead && !demo && !G.bot) {
      tv.copy(P.leadP).sub(P.pos);
      const d = tv.length();
      tv.divideScalar(d || 1).applyQuaternion(tq.copy(P.q).invert());
      const a = Math.hypot(tv.x, tv.y);
      const full = S.aim === 2,
        zone = full ? [0.5, 0.42, 0.26][S.diff] : 0.2;
      if (tv.z < 0 && a < zone && d < 1100) {
        const fr = full ? 0.22 + 0.78 * (a / zone) ** 1.3 : 0.5 + (0.5 * a) / zone,
          m = full ? [4.6, 3.6, 1.6][S.diff] : 0;
        wx = wx * fr + tv.y * m;
        wy = wy * fr - tv.x * m;
      }
    }
    P.av.x = lerp(P.av.x, wx, ease(9, dt));
    P.av.y = lerp(P.av.y, wy, ease(9, dt));
    P.av.z = lerp(P.av.z, -inp.roll * 3.3 - inp.x * 0.6, ease(8, dt));
    P.q.multiply(tq.setFromEuler(new T.Euler(P.av.x * dt, P.av.y * dt, P.av.z * dt))).normalize();
    P.thr = clamp(P.thr + inp.thr * dt * 0.8, 0, 1);
    const bo = inp.boost && P.en > 2 && !P.dry;
    if (inp.boost && P.en <= 2) P.dry = 1;
    if (!inp.boost) P.dry = 0;
    if (bo && !P.bw) A.whoosh();
    P.bw = bo;
    P.boost = lerp(P.boost, bo ? 1 : 0, ease(4, dt));
    P.drift = inp.drift ? 1 : 0;
    P.en = clamp(P.en + (bo ? -24 : 13 * SH.en) * dt, 0, 100);
    const f = fwd(P.q);
    P.vel.lerp(
      tv.copy(f).multiplyScalar((35 + P.thr * 110) * SH.spd * (P.slip > 0 ? 1.3 : 1) + P.boost * 170),
      ease(P.thrown > 0 ? 0.5 : P.drift ? 0.22 : 3.6, dt),
    );
    P.pos.addScaledVector(P.vel, dt);
    if (outside())
      for (const [x, y] of SH.ex)
        FX.add(
          tv.set(x, y, SH.exz).applyQuaternion(P.q).add(P.pos),
          tv2.copy(P.vel).multiplyScalar(0.75),
          0.14 + P.boost * 0.18,
          0.8 + P.boost * 0.7,
          0.2,
          ...SH.trail,
        );
    P.regen -= dt;
    P.thrown = Math.max(0, (P.thrown || 0) - dt);
    if (P.regen < 0) P.sh = Math.min(100, P.sh + 14 * dt);
    // weapons
    if (!target || target.dead || target.gone) nextTarget();
    P.cd -= dt;
    P.msT -= dt;
    let aim = null;
    if (target) {
      const L = lead(P.pos, P.vel, target, PB);
      tv.copy(L).sub(P.pos);
      P.leadP = L;
      const a = tv.angleTo(f);
      if (
        a <
          (S.aim === 2 ? (P.kb ? [0.22, 0.18, 0.11] : [0.12, 0.1, 0.075])[S.diff] : S.aim ? [0.055, 0.035, 0.015][S.diff] : 0) &&
        tv.length() < 1400
      )
        aim = tv.normalize().clone();
      const td = target.pos.clone().sub(P.pos),
        on = td.angleTo(f) < (S.aim === 2 ? 0.3 : 0.16) && td.length() < 1500;
      const was = P.lock || 0;
      P.lock = on ? Math.min(1, was + dt * (S.aim === 2 ? 0.9 : 0.6)) : 0;
      if (P.lock === 1 && was < 1) A.tone(1800, 1800, 0.15, 0.06);
    } else P.leadP = null;
    if (inp.fire && P.cd <= 0 && !(P.lance > 0)) {
      P.cd = SH.rate * (P.od > 0 ? 0.6 : 1) * (P.slip > 0 ? 0.7 : 1);
      P.gun = -(P.gun || 1);
      G.shots++;
      const m = new V(P.gun * SH.gun, -1.5, -5).applyQuaternion(P.q).add(P.pos),
        far = P.pos.clone().addScaledVector(aim || f, aim ? P.leadP.distanceTo(P.pos) : 700);
      shoot(m, far.sub(m).normalize(), PB, 0, SH.dmg * (P.od > 0 ? 1.5 : 1), P.vel, P.od > 0 ? { c: OD, w: 1.5 } : undefined);
      if (outside()) FX.add(m, P.vel, 0.06, 1, 1.8, 0.8, 3, 2.3);
      else FX.add(m, P.vel, 0.05, 0.3, 0.7, 0.4, 1.5, 1.2);
      P.kick = 1;
      A.shot();
    }
    if (inp.missile && P.ms > 0 && P.msT <= 0 && target && P.lock === 1) {
      P.ms--;
      P.msT = 0.7;
      fire(
        new V((P.ms % 2 ? 1 : -1) * 3, -2, -2).applyQuaternion(P.q).add(P.pos),
        P.vel.clone().addScaledVector(f, 60),
        target,
        0,
      );
    }
    inp.missile = 0;
    // collisions
    for (const o of rocks)
      if (o.on) {
        tv.copy(P.pos).sub(o.p);
        const d = tv.length(),
          m = o.r * 0.86 + P.r;
        if (d < m) bump(tv.divideScalar(d || 1), m - d);
      }
    const cu = solid(P.pos, 55);
    if (cu) P.vel.addScaledVector(cu, dt * [3.2, 2.4, 1][S.diff]);
    const s = solid(P.pos, P.r);
    if (s) bump(tv.copy(s).normalize(), s.length());
    for (const e of E)
      if (!e.dead && !e.gone) {
        const d = P.pos.distanceTo(e.pos);
        if (e.type === 'hauler') {
          const z = clamp(P.pos.z, e.pos.z - 70, e.pos.z + 80);
          tv.set(P.pos.x - e.pos.x, P.pos.y - e.pos.y, P.pos.z - z);
          const q = tv.length();
          if (q < 28) bump(tv.divideScalar(q || 1), 28 - q);
        } else if (e.type !== 'heart' && !e.big && e.team === 1 && d < e.r * 0.8 + P.r) {
          if (G.t - (G.rt ?? -9) > 1) {
            G.rt = G.t;
            hurtP(30);
            damage(e, 80, 1);
          }
          P.vel.addScaledVector(tv.copy(P.pos).sub(e.pos).normalize(), 60 + Math.max(0, -P.vel.dot(tv)));
          P.pos.addScaledVector(tv, 1.5);
        } else if ((e.type === 'heart' || e.big) && d < e.r + 6) {
          if (G.t - (G.rt ?? -9) > 1) {
            G.rt = G.t;
            hurtP(18);
          }
          const n = tv.copy(P.pos).sub(e.pos).normalize().clone();
          P.pos.addScaledVector(n, e.r + 7 - d);
          P.vel.copy(n).multiplyScalar(230);
          P.thrown = 0.9;
        }
      }
  }
  function bump(n, dep) {
    P.pos.addScaledVector(n, dep + 0.2);
    const v = P.vel.dot(n);
    if (v < 0) {
      P.vel.addScaledVector(n, -1.6 * v);
      if (G.t - (G.ct ?? -9) > 1.1) {
        G.ct = G.t;
        hurtP(clamp(-v * [0.1, 0.15, 0.28][S.diff], 3, [18, 28, 50][S.diff]));
      }
      spark(P.pos.clone().addScaledVector(n, -4), P.vel, 4, 2.4, 1, 20);
    }
  }

  /* ---------- missiles and torpedoes ---------- */
  function fire(p, v, tg, team, x) {
    const o = x ? x.make() : W.missile();
    if (x) o.scale.setScalar(1.6);
    else if (team) {
      o.children[1].material = W.mats.pink;
      o.scale.setScalar(2.4);
    }
    o.position.copy(p);
    world.add(o);
    msl.push({
      name: 'Torpedo',
      grip: 0.95,
      life: 8,
      dmg: 38,
      c: [2.6, 0.5, 0.9],
      ...x,
      obj: o,
      pos: p.clone(),
      vel: v,
      tg,
      team,
      t: 0,
      r: 5,
      hp: 12,
    });
    if (!team) {
      A.noise(0.9, 0.5, 900, 3500, 0, 'bandpass');
    } else A.eshot(p);
  }
  function missiles(DT) {
    for (const m of msl) {
      const dt = m.team && P.slip > 0 ? DT * 0.28 : DT;
      m.t += dt;
      const sp = m.sp ?? (m.team ? 135 : 390);
      if (m.mine) {
        m.vel.multiplyScalar(1 - ease(1.6, dt));
        m.pos.addScaledVector(m.vel, dt);
        m.obj.position.copy(m.pos);
        m.obj.rotation.set(m.t, m.t * 1.4, 0);
        if (R() < dt * 6) FX.add(m.pos, zero, 0.5, 2.5, 1, ...m.c);
        if (!P.over && m.pos.distanceTo(P.pos) < 19) {
          m.dead = 1;
          boom(m.pos, 7, zero, 0, KIND.shard.fx);
          hurtP(m.dmg, m.pos);
        }
        if (m.t > m.life || m.hp <= 0) {
          if (m.hp <= 0) {
            G.score += 30;
            G.pop = { s: 'Mine cleared  +30', t: 1.2 };
          }
          if (!m.dead) boom(m.pos, 5, zero, 0, KIND.shard.fx);
          m.dead = 1;
        }
        if (m.dead) world.remove(m.obj);
        continue;
      }
      if (m.tg.dead || m.tg.gone)
        m.tg = m.team ? P : foes().sort((a, b) => a.pos.distanceToSquared(m.pos) - b.pos.distanceToSquared(m.pos))[0] || m.tg;
      tv.copy(m.tg.pos)
        .addScaledVector(m.tg.vel, (m.tg.pos.distanceTo(m.pos) / sp) * 0.7)
        .sub(m.pos)
        .normalize()
        .multiplyScalar(sp);
      m.vel.lerp(tv, ease(m.team ? m.grip : m.t < 0.25 ? 0.6 : 4.2, dt));
      const step = m.vel.length() * dt,
        d = m.vel.clone().normalize();
      FX.add(m.pos, zero, m.team ? 1.1 : 0.8, 1.1, 2.6, ...(m.team || m.own ? m.c : [0.8, 1.8, 1.5]));
      if (m.own) FX.add(tv3.copy(m.pos).addScaledVector(m.vel, -dt * 0.5), zero, 0.45, 1.5, 0.3, ...m.c);
      else if (Q) FX.add(m.pos, rv(2), 1.3, 1, 4.5, 0.4, 0.4, 0.4, 1);
      const hr = m.tg.type === 'hauler' ? 30 : (m.tg.r || 8) + 3;
      if (segHit(m.pos, d, step, m.tg.pos, hr) >= 0) {
        m.dead = 1;
        boom(m.pos, m.own ? 3 : 6, zero, 0, m.own ? [1.9, 0.7, 1.7] : undefined);
        if (m.tg === P) hurtP(m.dmg, m.pos.clone().sub(m.vel));
        else damage(m.tg, m.team ? 90 : m.own || 85, m.own ? 2 : !m.team);
      }
      m.pos.addScaledVector(m.vel, dt);
      m.obj.position.copy(m.pos);
      look(m.vel, UP, m.obj.quaternion);
      for (const o of rocks)
        if (o.on && m.pos.distanceToSquared(o.p) < (o.r * 0.85) ** 2) {
          m.dead = 1;
          boom(m.pos, 5);
          break;
        }
      if (m.t > (m.team || m.own ? m.life : 7) || m.hp <= 0) {
        if (!m.dead) boom(m.pos, 5);
        if (m.hp <= 0) {
          G.score += 50;
          G.pop = { s: `${m.name} intercepted  +50`, t: 1.5 };
        }
        m.dead = 1;
      }
      if (m.dead) world.remove(m.obj);
    }
    msl = msl.filter((m) => !m.dead);
  }

  /* ---------- enemies ---------- */
  const ENEMY_SPEED = 0.5; // 1 would match the player's speed
  function ai(dt) {
    let tokens = [2, 3, 4][S.diff];
    const conv = mission.h && mission.h.filter((e) => !e.dead && !e.gone);
    for (const e of E) {
      if (e.dead) continue;
      e.t += dt;
      e.hurt = Math.max(0, e.hurt - dt * 5);
      if (e.stun > 0) {
        e.stun -= dt;
        e.vel.multiplyScalar(1 - ease(3, dt));
        e.pos.addScaledVector(e.vel, dt);
        e.obj.position.copy(e.pos);
        if (R() < dt * 16) FX.add(e.pos.clone().add(rv(e.r)), zero, 0.2, 2.5, 0.5, 0.9, 1.2, 2.4);
        continue;
      }
      if (e.type === 'turret') {
        const d = P.pos.distanceTo(e.pos);
        tv.copy(P.pos).sub(e.pos);
        look(tv, e.up, tq);
        e.obj.quaternion.slerp(tq, ease(2, dt));
        e.cd -= dt;
        if (d < 780 && e.cd < 0 && !P.over && tv.dot(e.up) > -d * 0.15) {
          e.n = (e.n || 0) + 1;
          e.cd = e.n % 4 ? 0.16 : gap(3 + R());
          const f = lead(e.pos, zero, P, 340).sub(e.pos).normalize().add(rv(0.03)).normalize();
          shoot(e.pos.clone().addScaledVector(f, 22), f, 340, 1, [2.5, 4, 6][S.diff], zero, { c: KIND.slag.bolt.c });
          A.eshot(e.pos, 0);
        }
        continue;
      }
      if (e.spd) {
        const f = fwd(e.q);
        let tg = P;
        if (conv && conv.length && (e.k.heavy || e.bob > 2.3)) tg = conv[Math.floor(e.bob * 7) % conv.length];
        const to = tg.pos.clone().sub(e.pos),
          d = to.length();
        to.divideScalar(d);
        e.stT -= dt;
        e.jk = (e.jk || 0) - dt;
        if (!e.k.heavy && e.k.dodge > 0 && e.st === 'hunt' && e.jk < 0 && !demo && mission.id !== 'school') {
          tv.copy(e.pos).sub(P.pos);
          const q = tv.length();
          if (q < 480 && tv.angleTo(fwd(P.q)) < 0.1) {
            e.st = 'evade';
            e.stT = 1 + R() * 0.8;
            e.jk = [7, 4.2, 2.6][S.diff] + R() * 2;
            e.brk = new V().crossVectors(tv, rv(1)).normalize();
          }
        }
        let want;
        const spd = e.spd * ENEMY_SPEED * (35 + P.thr * 110) * SH.spd; // share of the player's speed, boost not counted

        if (e.st === 'break') {
          want = e.away;
          if (e.stT < 0) {
            e.st = 'hunt';
            e.slot = rv(1);
          }
        } else if (e.st === 'evade') {
          want = e.brk
            ? e.brk.clone().addScaledVector(to, -0.25)
            : to
                .clone()
                .multiplyScalar(-0.3)
                .add(new V(Math.sin(e.t * 2 + e.bob), Math.cos(e.t * 1.6 + e.bob), Math.sin(e.t * 1.1)));
          if (e.stT < 0) {
            e.st = 'hunt';
            e.brk = null;
          }
        } else {
          const shy = tg === P && tokens <= 0;
          want = lead(e.pos, e.vel, tg, 380)
            .addScaledVector(e.slot, shy ? 320 : Math.min(150, d * 0.16))
            .sub(e.pos)
            .normalize();
          const near = tg.type === 'hauler' ? 240 : e.k.near || 130;
          if (d < near) {
            e.st = 'break';
            e.stT = 1.5 + R() * 1.4;
            e.away = f.clone().add(rv(1.1)).addScaledVector(to, -0.7).normalize();
          }
        }
        if (e.k.steer && e.st !== 'break') e.k.steer(e, want, f);
        // steer around rocks, friends and hulls
        for (const o of rocks) {
          if (!o.on) continue;
          tv.copy(o.p).sub(e.pos);
          const q = tv.length(),
            lim = o.r + e.r + 75;
          if (q < lim && tv.dot(f) > -o.r)
            want.addScaledVector(tv, ((-2.6 * (lim - q)) / lim / q) * (q < o.r + e.r + 20 ? 3 : 1));
          if (q < o.r * 0.86 + e.r * 0.5) {
            e.pos.addScaledVector(tv, -(o.r * 0.86 + e.r * 0.5 - q) / q);
          }
        }
        for (const o of E)
          if (o !== e && o.spd && !o.dead) {
            tv.copy(o.pos).sub(e.pos);
            const q = tv.lengthSq();
            if (q < 1600 && q > 0.1) want.addScaledVector(tv, -0.7 / Math.sqrt(q));
          }
        const s = solid(e.pos, 60);
        if (s) {
          want.add(s.normalize().multiplyScalar(2.5));
        }
        const hard = solid(e.pos, 4);
        if (hard) e.pos.add(hard);
        want.normalize();
        const ang = f.angleTo(want);
        look(want, UP, tq);
        const st = Math.min(1, (e.turn * (e.brk ? 2.1 : 1) * dt) / (ang + 0.001));
        e.q.slerp(tq, st);
        e.bank = lerp(e.bank || 0, clamp(ang * 1.4, 0, 1.2) * Math.sign(e.slot.x), ease(3, dt));
        e.vel.lerp(tv.copy(fwd(e.q)).multiplyScalar(spd), ease(2.4, dt));
        e.obj.quaternion
          .copy(e.q)
          .multiply(tq.setFromAxisAngle(tv.set(0, 0, 1), e.k.spin ? e.bank + e.t * e.k.spin : e.bank * 0.5));
        e.cd -= dt;
        if (e.obj.userData.anim) e.obj.userData.anim(e.t, e);
        if (e.k.always) e.k.always(e, f, dt);
        if (!P.over || tg !== P) {
          if (!e.k.heavy && tg === P && e.st === 'hunt' && d < 800) tokens--;
          if (e.cd < 0 && (e.k.heavy || (tokens >= 0 && e.st === 'hunt'))) e.k.fire(e, tg, d, f, to);
        }
        {
          const c = e.k.trail,
            z = e.k.heavy ? 3.4 : 1.5;
          FX.add(tv.set(0, 0, e.k.tz).applyQuaternion(e.q).add(e.pos), zero, 0.6, z, z * 0.3, ...c);
        }
        if (e.hp < e.max * 0.45 && R() < dt * 14) FX.add(e.pos, rv(4), 1.1, 1.5, 6, 1.4, 0.5, 0.2, 1);
      } else if (e.type === 'hauler') {
        for (const [x, y] of [
          [-8, 6],
          [8, -6],
        ])
          if (R() < dt * 30 && !e.gone) FX.add(tv.set(x, y, 81).add(e.pos), new V(0, 0, 40), 0.5, 7, 2, 0.5, 2, 1.6);
        if (e.hp < e.max * 0.5 && R() < dt * 8 && !e.gone)
          FX.add(tv.set(R() * 20 - 10, 8, R() * 80 - 40).add(e.pos), new V(0, 12, 0), 2, 4, 16, 1.4, 0.5, 0.2, 1);
      }
      e.pos.addScaledVector(e.vel, dt);
      e.obj.position.copy(e.pos);
    }
    E = E.filter((e) => !e.dead || e.type === 'heart' || e.type === 'hauler' || e.type === 'vane');
  }
  function boltsTick(dt) {
    const d = new V();
    for (let i = 0; i < BN; i++) {
      const b = bolts[i];
      if (b.l <= 0) {
        if (!b.off) {
          bm.setMatrixAt(i, tm.makeScale(0, 0, 0));
          b.off = 1;
        }
        continue;
      }
      b.off = 0;
      const bd = b.team && P.slip > 0 ? dt * 0.28 : dt,
        len = b.v.length() * bd;
      d.copy(b.v).normalize();
      let hit = 0;
      if (b.team) {
        if (!P.over && segHit(b.p, d, len, P.pos, b.o.flak || b.o.hr || 4.4) >= 0) {
          if (b.o.flak) boom(b.p, 4, zero, 0, KIND.slag.fx);
          hurtP(b.dmg, b.p.clone().addScaledVector(d, -200));
          hit = 1;
        } else if (b.l > 0.1 && !b.near && b.p.distanceTo(P.pos) < 16) {
          b.near = 1;
          A.noise(0.18, 0.16, 3000, 500, R() * 2 - 1, 'bandpass');
        }
      } else
        for (const m of msl)
          if (m.team && segHit(b.p, d, len, m.pos, 6) >= 0) {
            m.hp -= b.dmg;
            P.mark = 1;
            hit = 1;
            break;
          }
      if (!hit)
        for (const e of E) {
          if (e.dead || e.gone || e.team === b.team) continue;
          let t = -1;
          if (e.type === 'hauler') {
            const z = clamp(b.p.z, e.pos.z - 70, e.pos.z + 80);
            t = Math.hypot(b.p.x - e.pos.x, b.p.y - e.pos.y, b.p.z - z) < 20 ? 0 : -1;
          } else t = segHit(b.p, d, len, e.pos, e.r * (b.team ? 1 : 1.12));
          if (t >= 0) {
            damage(e, b.dmg * (b.team && e.type === 'hauler' ? [0.7, 1.5, 2.8][S.diff] : 1), !b.team);
            if (!b.team) G.hits++;
            b.p.addScaledVector(d, t);
            hit = 1;
            break;
          }
        }
      if (!hit)
        for (const o of rocks)
          if (o.on && segHit(b.p, d, len, o.p, o.r * 0.9) >= 0) {
            hit = 1;
            if (!b.team) {
              o.hp -= b.dmg;
              if (o.hp <= 0) {
                o.on = false;
                lod();
                boom(o.p, o.r * 0.55);
                for (let k = 0; k < 6; k++) DB.add(o.p, zero, o.r * 0.3);
                if (!b.team) G.score += 10;
              }
            }
            break;
          }
      if (!hit && solid(b.p, -6)) hit = 1;
      if (hit) {
        b.l = 0;
        b.near = 0;
        spark(b.p, zero, ...(b.team && b.o.c ? b.o.c.toArray() : [1.4, 5, 3.6]));
        continue;
      }
      b.p.addScaledVector(b.v, bd);
      b.l -= bd;
      if (b.l <= 0) b.near = 0;
      {
        const k = b.team ? clamp(b.p.distanceTo(P.pos) / 60, 0.12, 1) : 1;
        bm.setMatrixAt(i, tm.compose(b.p, b.q, tv.set(k * (b.o.w || 1), k * (b.o.w || 1), b.o.len || 1)));
      }
    }
    bm.instanceMatrix.needsUpdate = true;
  }

  /* ---------- bosses: break the glowing parts, then the core ---------- */
  const PART = { boom: 14, heavy: 1, snd: 0, fx: [1.9, 0.72, 0.2] };
  const BOSS = {
    briar: {
      name: 'The Briar Queen',
      fx: KIND.thorn.fx,
      snd: 0,
      hint: 'Destroy the glowing buds first',
      make(B, m) {
        B.obj = W.briar();
        world.add(B.obj);
        B.core = part(B, W.briarCore(), 24, 460 * m, B.name, 2500);
        for (let i = 0; i < 5; i++) B.parts.push(part(B, W.bud(), 13, 80 * m, 'Bud', 300));
      },
      tick(B, dt, sp) {
        const d = B.pos.distanceTo(P.pos);
        tv.copy(P.pos)
          .sub(B.pos)
          .normalize()
          .multiplyScalar(d > 430 ? sp * 0.8 : d < 280 ? -sp * 0.8 : 0);
        B.vel.lerp(tv, ease(0.8, dt));
        B.obj.rotation.z += dt * 0.3;
        B.obj.rotation.y += dt * 0.14;
        B.obj.position.copy(B.pos);
        B.parts.forEach((e, i) => {
          const a = (i * TAU) / 5;
          place(
            e,
            tv2
              .set(Math.cos(a) * 52, Math.sin(a) * 52, 0)
              .applyQuaternion(B.obj.quaternion)
              .add(B.pos),
            dt,
          );
          e.obj.quaternion.copy(B.obj.quaternion);
        });
        B.a -= dt;
        B.b -= dt;
        B.c -= dt;
        if (d < 1000 && B.a < 0) {
          if ((B.n = (B.n || 0) + 1) > 15) {
            B.n = 0;
            B.a = gap(3.4);
          } else {
            B.a = 0.11;
            const L = lead(B.pos, zero, P, 250).sub(B.pos).normalize(),
              s = new V().crossVectors(L, UP).normalize(),
              u = new V().crossVectors(s, L);
            for (const o of [0, Math.PI]) {
              const a = B.n * 0.5 + o;
              shoot(
                B.pos.clone().addScaledVector(L, 30),
                L.clone()
                  .addScaledVector(s, Math.cos(a) * 0.15 * (1 - B.n / 22))
                  .addScaledVector(u, Math.sin(a) * 0.15 * (1 - B.n / 22))
                  .normalize(),
                250,
                1,
                6,
                zero,
                KIND.thorn.bolt,
              );
            }
            A.eshot(B.pos, 0);
          }
        }
        if (B.b < 0) {
          B.b = gap(9);
          fire(B.pos.clone(), rv(70), P, 1);
        }
        if (B.c < 0) {
          B.c = gap(17);
          if (E.filter((e) => e.spd).length < 3) for (let i = 0; i < 2; i++) spawn('thorn', B.pos.clone().add(rv(80)));
        }
      },
    },
    fathom: {
      name: 'Old Fathom',
      fx: KIND.eel.fx,
      snd: 1,
      hint: 'Break its body first, then the head',
      make(B, m) {
        B.core = part(B, W.fathomPart(true), 25, 380 * m, B.name, 2500);
        for (let i = 0; i < 8; i++) B.parts.push(part(B, W.fathomPart(false), 17, 62 * m, 'Segment', 250));
        B.q = look(tv.copy(P.pos).sub(B.pos));
        B.tr = Array.from({ length: 130 }, (_, i) => B.pos.clone().addScaledVector(fwd(B.q), -i * 2.4));
      },
      tick(B, dt, sp) {
        const ships = (mission.h || []).filter((e) => !e.dead && !e.gone);
        B.sw = (B.sw || 0) - dt;
        if (B.sw < 0) {
          B.sw = 9;
          B.tg = ships.length && R() < 0.6 ? ships[(R() * ships.length) | 0] : P;
        }
        if (!B.tg || B.tg.dead || B.tg.gone) B.tg = P;
        const f = fwd(B.q),
          w = B.tg.pos
            .clone()
            .add(tv.set(Math.sin(B.t * 0.5) * 190, Math.cos(B.t * 0.37) * 110, Math.cos(B.t * 0.5) * 190))
            .sub(B.pos)
            .normalize()
            .add(tv.set(0, Math.sin(B.t * 1.6) * 0.35, 0))
            .normalize();
        look(w, UP, tq);
        B.q.slerp(tq, Math.min(1, (0.75 * dt) / (f.angleTo(w) + 0.001)));
        B.vel.copy(fwd(B.q)).multiplyScalar(sp);
        if (B.tr[0].distanceTo(B.pos) > 2.4) {
          B.tr.pop();
          B.tr.unshift(B.pos.clone());
        }
        B.core.obj.quaternion.copy(B.q);
        B.parts.forEach((e, i) => {
          if (e.dead) return;
          const k = 10 + i * 9,
            p = B.tr[Math.min(k, 126)];
          place(e, p, dt);
          look(
            tv2
              .copy(B.tr[Math.max(0, k - 3)])
              .sub(p)
              .lengthSq() > 0.01
              ? tv2
              : f,
            UP,
            e.obj.quaternion,
          );
        });
        B.a -= dt;
        B.b -= dt;
        const d = B.pos.distanceTo(B.tg.pos);
        if (B.a < 0 && d < 900) {
          B.a = gap(3);
          const L = lead(B.pos, zero, B.tg, 220).sub(B.pos).normalize(),
            s = new V().crossVectors(L, UP).normalize(),
            u = new V().crossVectors(s, L);
          for (let i = 0; i < 7; i++) {
            const a = (i * TAU) / 6,
              r = i === 6 ? 0 : 0.09;
            shoot(
              B.pos.clone().addScaledVector(L, 32),
              L.clone()
                .addScaledVector(s, Math.cos(a) * r)
                .addScaledVector(u, Math.sin(a) * r)
                .normalize(),
              220,
              1,
              9,
              zero,
              KIND.eel.bolt,
            );
          }
          A.eshot(B.pos, 1);
        }
        if (B.b < 0) {
          B.b = gap(10);
          for (const x of [-1, 1])
            fire(B.pos.clone(), rv(50), B.tg, 1, {
              make: W.polyp,
              sp: 98,
              grip: 1.3,
              life: 10,
              dmg: 20,
              name: 'Polyp',
              c: [2.4, 1.1, 0.3],
            });
        }
      },
    },
    prism: {
      name: 'The Chandelier',
      fx: KIND.shard.fx,
      snd: 3,
      hint: 'Shatter the orbiting crystals first',
      make(B, m) {
        B.core = part(B, W.prismCore(), 27, 460 * m, B.name, 3000);
        for (let i = 0; i < 6; i++) B.parts.push(part(B, W.prismOrb(), 13, 66 * m, 'Crystal', 300));
        B.beams = [0, 1, 2].map(() => {
          const b = W.goldBeam();
          world.add(b);
          return b;
        });
      },
      tick(B, dt, sp) {
        const d = B.pos.distanceTo(P.pos);
        tv.copy(P.pos)
          .sub(B.pos)
          .normalize()
          .multiplyScalar(d > 460 ? sp * 0.8 : d < 300 ? -sp * 0.8 : 0);
        B.vel.lerp(tv, ease(0.8, dt));
        B.core.obj.userData.anim(B.t);
        B.parts.forEach((e, i) => {
          if (e.dead) return;
          const a = (i * TAU) / 6 + B.t * 0.55;
          place(e, tv2.set(Math.cos(a) * 66, Math.sin(a * 2 + B.t * 0.3) * 20, Math.sin(a) * 66).add(B.pos), dt);
          e.obj.userData.anim(B.t + i);
        });
        B.a -= dt;
        B.b -= dt;
        B.c -= dt;
        if (B.a < 0 && d < 850) {
          B.a = gap(3.2);
          const L = lead(B.pos, zero, P, 420).sub(B.pos).normalize(),
            s = new V().crossVectors(L, UP).normalize(),
            u = new V().crossVectors(s, L);
          for (let i = 0; i < 10; i++) {
            const a = (i * TAU) / 10;
            shoot(
              B.pos.clone().addScaledVector(L, 32),
              L.clone()
                .addScaledVector(s, Math.cos(a) * 0.06)
                .addScaledVector(u, Math.sin(a) * 0.06)
                .normalize(),
              420,
              1,
              4,
              zero,
              KIND.shard.bolt,
            );
          }
          A.eshot(B.pos, 3);
        }
        if (B.b < 0) {
          B.b = gap(4.5);
          if (msl.filter((m) => m.mine).length < 9) KIND.facet.fire({ pos: B.pos, cd: 0 }, P, 1, rv(1));
        }
        if (B.c < 0) {
          B.c = gap(9) + 3.2;
          B.ch = 3.2;
          B.dir = P.pos.clone().sub(B.pos).normalize();
          A.eshot(B.pos, 2);
        }
        const on = B.ch < 1.9;
        if (B.ch > 0) B.ch -= dt;
        if (on && B.ch > 0 && !B.lit) {
          B.lit = 1;
          A.eshot(B.pos, 4);
        }
        if (!(B.ch > 0)) B.lit = 0;
        B.bt = (B.bt || 0) - dt;
        B.beams.forEach((b, i) => {
          b.visible = B.ch > 0;
          if (!b.visible) return;
          const D = tv2
              .copy(B.dir)
              .applyAxisAngle(UP, (i - 1) * 0.3 + (1.9 - B.ch) * 0.11)
              .clone(),
            w = on ? 2.4 : 0.15;
          b.position.copy(B.pos);
          look(D, UP, b.quaternion);
          b.scale.set(w, w, 900);
          if (on && B.bt < 0 && !P.over && segHit(B.pos, D, 900, P.pos, 7.5) >= 0) {
            B.bt = 0.22;
            hurtP(7, B.pos);
          }
        });
      },
    },
  };
  Object.assign(BOSS, {
    orchid: {
      name: 'The Night Orchid',
      fx: KIND.moth.fx,
      snd: 4,
      hint: 'Cut away the petals first',
      make(B, m) {
        B.core = part(B, W.orchidCore(), 25, 470 * m, B.name, 3000);
        for (let i = 0; i < 6; i++) B.parts.push(part(B, W.orchidPetal(), 17, 74 * m, 'Petal', 300));
        B.q = new T.Quaternion();
      },
      tick(B, dt, sp) {
        const d = B.pos.distanceTo(P.pos);
        tv.copy(P.pos)
          .sub(B.pos)
          .normalize()
          .multiplyScalar(d > 420 ? sp * 0.8 : d < 260 ? -sp * 0.8 : 0);
        B.vel.lerp(tv, ease(0.8, dt));
        look(tv.copy(P.pos).sub(B.pos), UP, tq);
        B.q.slerp(tq, ease(0.9, dt));
        const open = 0.5 + 0.5 * Math.sin(B.t * 0.6);
        B.parts.forEach((e, i) => {
          if (e.dead) return;
          const a = (i * TAU) / 6 + B.t * 0.22,
            r = 34 + open * 16;
          place(
            e,
            tv2
              .set(Math.cos(a) * r, Math.sin(a) * r, -12 + open * 16)
              .applyQuaternion(B.q)
              .add(B.pos),
            dt,
          );
          e.obj.quaternion.copy(B.q).multiply(tq.setFromAxisAngle(tv.set(0, 0, 1), a - Math.PI / 2));
        });
        B.a -= dt;
        B.b -= dt;
        B.c -= dt;
        if (B.a < 0 && d < 800) {
          B.a = gap(2.8);
          const L = lead(B.pos, zero, P, 120).sub(B.pos).normalize(),
            s = new V().crossVectors(L, UP).normalize(),
            u = new V().crossVectors(s, L);
          for (let i = 0; i < 12; i++) {
            const a = (i * TAU) / 12 + B.t,
              r = i % 2 ? 0.32 : 0.14;
            shoot(
              B.pos.clone().addScaledVector(L, 30),
              L.clone()
                .addScaledVector(s, Math.cos(a) * r)
                .addScaledVector(u, Math.sin(a) * r)
                .normalize(),
              120,
              1,
              9,
              zero,
              KIND.moth.bolt,
            );
          }
          A.eshot(B.pos, 1);
        }
        if (B.b < 0) {
          B.b = gap(5);
          const L = lead(B.pos, zero, P, 330).sub(B.pos).normalize();
          for (let i = 0; i < 8; i++)
            shoot(B.pos.clone().addScaledVector(L, 30), L.clone().add(rv(0.05)).normalize(), 330, 1, 6, zero, KIND.nurse.bolt);
          A.eshot(B.pos, 3);
        }
        if (B.c < 0) {
          B.c = gap(16);
          if (E.filter((e) => e.spd).length < 3) for (let i = 0; i < 2; i++) spawn('moth', B.pos.clone().add(rv(80)));
        }
      },
    },
    engine: {
      name: 'The Thunder Engine',
      fx: KIND.arclet.fx,
      snd: 6,
      hint: 'Knock out the four pylons first',
      make(B, m) {
        B.core = part(B, W.engineCore(), 28, 500 * m, B.name, 3200);
        for (let i = 0; i < 4; i++) B.parts.push(part(B, W.pylon(), 18, 110 * m, 'Pylon', 400));
        B.q = new T.Quaternion();
      },
      tick(B, dt, sp) {
        const d = B.pos.distanceTo(P.pos);
        tv.copy(P.pos)
          .sub(B.pos)
          .normalize()
          .multiplyScalar(d > 400 ? sp * 0.8 : d < 250 ? -sp * 0.8 : 0);
        B.vel.lerp(tv, ease(0.8, dt));
        look(tv.copy(P.pos).sub(B.pos), UP, tq);
        B.q.slerp(tq, ease(0.8, dt));
        B.core.obj.quaternion.copy(B.q);
        const alive = B.parts.filter((e) => !e.dead);
        B.parts.forEach((e, i) => {
          if (e.dead) return;
          const a = (i * TAU) / 4 + B.t * 0.35;
          place(
            e,
            tv2
              .set(Math.cos(a) * 72, Math.sin(a) * 72, 0)
              .applyQuaternion(B.q)
              .add(B.pos),
            dt,
          );
          e.obj.quaternion.copy(B.q).multiply(tq.setFromAxisAngle(tv.set(0, 0, 1), a - Math.PI / 2));
          if (R() < dt * 5) zap(e.pos, B.pos, 0.5, 0.65, 1.6, 12, 9);
        });
        B.a -= dt;
        B.b -= dt;
        B.c -= dt;
        if (B.a < 0 && d < 520) {
          B.a = gap(2.6);
          B.zc = 0.8;
        }
        if (B.zc > 0) {
          B.zc -= dt;
          if (R() < dt * 50) FX.add(B.pos.clone().add(rv(34)), zero, 0.25, 5, 1, 2, 1.8, 0.5);
          if (B.zc <= 0 && !P.over) {
            if (B.pos.distanceTo(P.pos) < 430) {
              zap(B.pos, P.pos, 1.6, 2, 3, 40, 12);
              hurtP(14, B.pos);
            }
            A.eshot(B.pos, 6);
          }
        }
        if (B.b < 0) {
          B.b = gap(7.5);
          B.pc = 1.6;
          A.eshot(B.pos, 4);
        }
        if (B.pc > 0) {
          B.pc -= dt;
          if (R() < dt * 70) {
            const v = rv(200);
            FX.add(B.pos.clone().add(v), v.clone().multiplyScalar(-1.4), 0.7, 1, 5, 1, 1.1, 1.8);
          }
          if (B.pc <= 0) pulse(B.pos, 330, 26);
        }
        if (B.c < 0) {
          B.c = gap(4.6);
          const L = lead(B.pos, zero, P, 300).sub(B.pos).normalize(),
            s = new V().crossVectors(L, UP).normalize();
          for (let i = -3; i < 4; i++)
            shoot(
              B.pos.clone().addScaledVector(L, 34),
              L.clone()
                .addScaledVector(s, i * 0.055)
                .normalize(),
              300,
              1,
              7,
              zero,
              { c: new T.Color(4.6, 4.2, 0.8), w: 3, len: 0.5, hr: 6 },
            );
          A.eshot(B.pos, 0);
        }
      },
    },
  });
  const part = (B, obj, r, hp, name, pts) => {
    const e = add('part', obj, B.pos, { r, hp: hp * hpk(), name, pts, k: { ...PART, fx: B.def.fx, snd: B.def.snd } });
    e.boss = B;
    return e;
  };
  const place = (e, p, dt) => {
    if (e.dead) return;
    e.vel
      .copy(p)
      .sub(e.last || p)
      .divideScalar(dt);
    (e.last ||= new V()).copy(p);
    e.pos.copy(p);
  };
  function summon(kind, at, m = 1) {
    if (W.land.floor !== null) at.y = Math.max(at.y, W.land.floor + 280);
    const def = BOSS[kind],
      B = (G.boss = { kind, def, name: def.name, pos: at.clone(), vel: new V(), t: 0, a: 3, b: 6, c: 9, parts: [] });
    def.make(B, m);
    Object.assign(B.core, { shield: true, big: true, hint: def.hint, k: { ...B.core.k, boom: 40 } });
    B.max = B.core.max + B.parts.reduce((s, e) => s + e.max, 0);
    if (!demo) A.song(6);
    FX.add(at, zero, 1.4, 20, 420, ...def.fx.map((x) => x * 0.6), 2);
    A.tone(55, 41, 2.2, 0.7, 'sawtooth');
    A.noise(2, 0.5, 900, 60);
    P.shake = 1;
    G.title = { s: def.name, t: 4 };
  }
  function bossTick(dt) {
    const B = G.boss;
    if (!B) return;
    B.t += dt;
    if (B.core.dead) {
      B.die = (B.die || 0) + dt;
      if (B.beams) B.beams.forEach((b) => (b.visible = false));
      for (const e of B.parts) if (!e.dead) kill(e, 1);
      if (B.die > (B.dn || 0) * 0.16) {
        B.dn = (B.dn || 0) + 1;
        boom(B.pos.clone().add(rv(R() * 45)), 14 + R() * 18, zero, B.dn % 2, B.def.fx);
      }
      if (B.die > 2.2) {
        boom(B.pos, 70, zero, 0, B.def.fx);
        if (B.obj) world.remove(B.obj);
        if (B.beams) B.beams.forEach((b) => world.remove(b));
        P.flash = 0.5;
        for (const k of ['repair', 'ammo', 'surge']) drop(B.pos.clone().add(rv(30)), k);
        for (const m of msl) if (m.team) m.t = 99;
        G.boss = null;
        if (!demo && mission.id !== 'rush') A.song(theme);
        G.downed = (G.downed || 0) + 1;
      }
      return;
    }
    B.def.tick(B, dt, 0.5 * (35 + P.thr * 110) * SH.spd);
    B.pos.addScaledVector(B.vel, dt);
    if (W.land.floor !== null) B.pos.y = Math.max(B.pos.y, W.land.floor + (B.kind === 'fathom' ? 40 : 170));
    place(B.core, B.pos, dt);
    if (B.core.shield && B.parts.every((e) => e.dead)) {
      B.core.shield = false;
      B.core.obj.userData.shell.visible = false;
      target = null;
      say('Control', `${B.name} is open. Hit the core!`);
      A.alarm();
    }
  }

  /* ---------- autopilot: flies the menu background and the automated tests ---------- */
  const bot = { t: 0 };
  function autopilot(dt) {
    bot.t += dt;
    if (!target || target.dead) nextTarget();
    let want = fwd(P.q);
    const to = target && target.pos.clone().sub(P.pos),
      d = to ? to.length() : 1e9;
    bot.br = (bot.br || 0) - dt;
    inp.boost = 0;
    const near = target ? target.r * 2 + ({ vane: 110, heart: 190, turret: 120, part: 95 }[target.type] || 45) : 0;
    if (target && d < near && bot.br < 0) {
      bot.br = 1.7;
      bot.aw = to.clone().normalize().negate().add(rv(1.2)).normalize();
    }
    if (bot.br > 0) want.copy(bot.aw);
    else if (target) {
      want
        .copy(P.leadP || target.pos)
        .sub(P.pos)
        .normalize();
      if (d > 900) inp.boost = P.en > 30 ? 1 : 0;
    }
    {
      const r = mission.rods && mission.rods[mission.c],
        goal = r && r.p.distanceTo(P.pos) > 110 ? r.p : G.mark;
      if (goal && bot.br < 0 && (mission.id === 'race' || d > 230 || (r && r.p.distanceTo(P.pos) > 160))) {
        want.copy(goal).sub(P.pos).normalize();
        const an = want.angleTo(fwd(P.q)),
          gd = goal.distanceTo(P.pos);
        bot.slow = an > 0.3 && gd < 420;
        inp.boost = mission.id === 'race' && P.en > 15 && an < 0.12 ? 1 : 0;
      } else bot.slow = false;
    }
    if (target && target.type === 'heart' && P.pos.z > -3250) {
      want
        .set(P.pos.x > 0 ? 420 : -420, 200, -3900)
        .sub(P.pos)
        .normalize();
      if (Math.hypot(P.pos.x, P.pos.y) < 380 && P.pos.z > -3200)
        want.add(new V(P.pos.x, P.pos.y, 0).normalize().multiplyScalar(1.5));
    }
    const f = fwd(P.q);
    for (const o of rocks)
      if (o.on) {
        tv.copy(o.p).sub(P.pos);
        const q = tv.length(),
          lim = o.r + 100;
        if (q < lim && tv.dot(f) > 0) want.addScaledVector(tv, (-2.5 * (lim - q)) / lim / q);
      }
    const s = solid(P.pos, 90);
    if (s) want.addScaledVector(s.normalize(), 1.6);
    if (mission.h)
      for (const o of mission.h)
        if (!o.dead && !o.gone && o.pos.distanceTo(P.pos) < 130) want.addScaledVector(tv.copy(P.pos).sub(o.pos).normalize(), 1.4);
    const l = want.normalize().applyQuaternion(P.q.clone().invert());
    if (l.z > 0) {
      const m = Math.hypot(l.x, l.y) || 1;
      l.x /= m;
      l.y /= m;
    }
    inp.x = clamp(l.x * 4, -1, 1);
    inp.y = clamp(-l.y * 4, -1, 1);
    inp.roll = clamp(l.x * 1.2, -1, 1);
    inp.thr = bot.slow || (d < 220 && bot.br < 0 && mission.id !== 'race') ? -1 : 1;
    const L = P.leadP && P.leadP.clone().sub(P.pos);
    inp.fire = L && L.angleTo(f) < 0.07 && d < 1000 ? 1 : 0;
    inp.special =
      !demo &&
      P.sp >= 100 &&
      d < (SH.sp.id === 'hammer' ? 230 : SH.sp.id === 'blink' ? 150 : 600) &&
      (!['lance', 'saw', 'chain'].includes(SH.sp.id) || to.angleTo(f) < 0.16)
        ? 1
        : 0;
    inp.missile = P.lock === 1 && P.ms > 0 && R() < dt * 0.5 ? 1 : 0;
    inp.drift = 0;
  }

  /* ---------- one simulation step ---------- */
  function tick(dt) {
    G.t += dt;
    FX.t += dt;
    if (demo || G.bot) autopilot(dt);
    player(dt);
    specialTick(dt);
    const sd = dt * (P.slip > 0 ? 0.28 : 1);
    mission.tick(dt);
    bossTick(sd);
    ai(sd);
    pickTick(dt);
    missiles(dt);
    boltsTick(dt);
    DB.tick(dt);
    for (const o of rocks)
      if (o.on && o.r > 12 && o.p.distanceToSquared(P.pos) < 1.4e6) {
        o.q.premultiply(tq.setFromAxisAngle(o.a, o.w * dt));
        setRock(o);
      }
    if ((G.lod = (G.lod || 0) - dt) < 0) {
      G.lod = 0.12;
      lod();
    }
    if (W.THEMES[theme].storm) {
      G.fl = Math.max(0, (G.fl || 0) - dt * 3.2);
      if (R() < dt * 0.16) {
        G.fl = 1;
        A.noise(2.4, 0.22, 500, 50, R() * 2 - 1, 'lowpass', null, 0.3 + R());
      }
      bl.intensity = 1.5 + (S.calm ? 1 : 7) * G.fl * (R() < 0.3 ? 0.4 : 1);
      skyo.amt.value = W.THEMES[theme].amt * (1 + (S.calm ? 0.15 : 0.9) * G.fl);
    } else if (bl.intensity !== 1.5) bl.intensity = 1.5;
    for (const l of lights) l.intensity = Math.max(0, l.intensity - l.userData.l * dt * 2.2 || 0);
    P.shake = Math.max(0, P.shake - dt * 1.9);
    P.hurt = Math.max(0, P.hurt - dt * 2.6);
    P.flash = Math.max(0, (P.flash || 0) - dt * 0.8);
    P.kick = Math.max(0, (P.kick || 0) - dt * 12);
    P.mark = Math.max(0, P.mark - dt * 6);
    if (P.from && (P.from.t -= dt) < 0) P.from = null;
    if (G.pop && (G.pop.t -= dt) < 0) G.pop = null;
    if (G.streakT > 0 && (G.streakT -= dt) <= 0) G.streak = 0;
    if (G.cap && (G.cap.t -= dt) < 0) G.cap = null;
    if (!G.cap && G.msg.length) {
      const m = G.msg.shift();
      G.cap = { who: m[0], s: m[1], t: 2.6 + m[1].length * 0.045 };
      if (!demo) A.radio();
    }
    const c = mission.o ? tv2.set(0, 0, -2300) : G.center || zero;
    G.far = P.pos.distanceTo(c) > 3200;
    if (P.pos.distanceTo(c) > 4600) P.pos.sub(c).setLength(4600).add(c);
    if (!demo && !P.over) {
      if ((G.pc = (G.pc || 0) + 1) % 8 === 0) {
        tv3.copy(P.vel).normalize();
        G.pull =
          rocks.some((o) => o.on && o.r > 16 && segHit(P.pos, tv3, P.vel.length() * 1.1, o.p, o.r) >= 0) ||
          !!(solid(P.pos.clone().addScaledVector(P.vel, 1.3), 4));
      }
      G.six = E.some(
        (e) =>
          e.spd &&
          !e.k.heavy &&
          !e.dead &&
          (tv3.copy(e.pos).sub(P.pos),
          tv3.length() < 420 && tv3.angleTo(fwd(P.q)) > 2.2 && tv3.negate().angleTo(fwd(e.q)) < 0.45),
      );
      G.warn = false;
      G.al = (G.al || 0) - dt;
      for (const m of msl)
        if (m.team && m.tg === P && !m.dead && !m.mine) {
          if (m.pos.distanceTo(P.pos) < 380) G.warn = m.name;
          if (!m.rung) {
            m.rung = 1;
            if (G.al < 0) {
              G.al = 6;
              A.alarm();
            }
          }
        }
      const low = P.hu < 30;
      if (low && !G.low) A.alarm();
      G.low = low;
    }
    if (G.over) {
      G.over += dt;
      if (G.over > (G.won ? 3.6 : 3.2)) demo ? start(0, true) : finish();
    } else if (demo && G.t > 75) start(0, true);
  }

  /* ---------- drawing ---------- */
  const MINT = '#d3f7ea',
    CORAL = '#ff6353',
    proj = (p) => {
      const v = p.clone().project(cam);
      return { x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2, f: v.z < 1 };
    };
  const txt = (s, x, y, z = 18, a = 'left', c = MINT, b) => {
    hx.font = `${b ? 800 : 500} ${z}px Sofia,"Arial Narrow",sans-serif`;
    hx.textAlign = a;
    const lw = hx.lineWidth,
      ss = hx.strokeStyle;
    hx.lineWidth = 3;
    hx.strokeStyle = '#000a';
    hx.lineJoin = 'round';
    hx.strokeText(s, x, y);
    hx.lineWidth = lw;
    hx.strokeStyle = ss;
    hx.fillStyle = c;
    hx.fillText(s, x, y);
  };
  function drawHud() {
    hx.clearRect(0, 0, w, h);
    if (G.mode !== 'play' || P.over) return;
    const u = clamp(Math.min(w / 1100, h / 640), 0.72, 1.25),
      cx = w / 2,
      cy = h / 2;
    hx.lineWidth = 2;
    // boresight, steering cue
    const b = proj(P.pos.clone().addScaledVector(fwd(P.q), 700));
    hx.strokeStyle = P.mark > 0 ? CORAL : MINT;
    hx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 3;
      hx.moveTo(b.x + Math.cos(a) * 9 * u, b.y + Math.sin(a) * 9 * u);
      hx.lineTo(b.x + Math.cos(a) * 20 * u, b.y + Math.sin(a) * 20 * u);
    }
    hx.stroke();
    hx.fillStyle = hx.strokeStyle;
    hx.fillRect(b.x - 1.5, b.y - 1.5, 3, 3);
    if (!touchy && Math.abs(inp.x) + Math.abs(inp.y) > 0.05) {
      const s = Math.min(w, h) * 0.2;
      hx.fillStyle = '#d3f7ea99';
      hx.beginPath();
      hx.arc(cx + inp.x * s, cy + inp.y * s * (S.inv ? -1 : 1), 4, 0, TAU);
      hx.fill();
    }
    // contacts
    for (const e of [...E, ...msl.filter((m) => m.team)]) {
      if (e.dead || e.gone) continue;
      const t = e === target,
        tor = !e.type,
        c = e.team === 0 ? MINT : CORAL,
        p = proj(e.pos),
        d = e.pos.distanceTo(P.pos),
        on = p.f && p.x > 0 && p.x < w && p.y > 0 && p.y < h;
      if (on) {
        const s = clamp(((e.r * h) / d / Math.tan((cam.fov * Math.PI) / 360)) * 0.62, t ? 14 : 5, h * 0.3);
        hx.strokeStyle = c;
        if (t) {
          hx.beginPath();
          for (let i = 0; i < 4; i++) {
            const a = (i * TAU) / 4 + TAU / 8;
            hx.moveTo(p.x + Math.cos(a - 0.3) * s * 1.3, p.y + Math.sin(a - 0.3) * s * 1.3);
            hx.arc(p.x, p.y, s * 1.3, a - 0.3, a + 0.3);
          }
          hx.stroke();
          txt(`${e.name}  ${Math.round(d)} m`, p.x, p.y - s * 1.3 - 9, 16 * u, 'center', c);
          hx.fillStyle = '#ff635344';
          hx.fillRect(p.x - 26, p.y + s * 1.3 + 8, 52, 4);
          hx.fillStyle = CORAL;
          hx.fillRect(p.x - 26, p.y + s * 1.3 + 8, 52 * Math.max(0, e.hp / e.max), 4);
          if (P.lock > 0 && P.ms) {
            hx.beginPath();
            hx.arc(p.x, p.y, s * 1.3 + 7 + (1 - P.lock) * 40, -Math.PI / 2, -Math.PI / 2 + TAU * P.lock);
            hx.stroke();
          }
          if (P.leadP && d < 1400) {
            const l = proj(P.leadP);
            if (l.f) {
              hx.strokeStyle = MINT;
              hx.beginPath();
              hx.arc(l.x, l.y, 8 * u, 0, TAU);
              hx.stroke();
              hx.globalAlpha = 0.4;
              hx.beginPath();
              hx.moveTo(p.x, p.y);
              hx.lineTo(l.x, l.y);
              hx.stroke();
              hx.globalAlpha = 1;
            }
          }
        } else if (tor) {
          hx.beginPath();
          hx.moveTo(p.x, p.y - 9);
          hx.lineTo(p.x + 9, p.y);
          hx.lineTo(p.x, p.y + 9);
          hx.lineTo(p.x - 9, p.y);
          hx.closePath();
          hx.stroke();
        } else if (e.team === 0) {
          hx.fillStyle = '#d3f7ea44';
          hx.fillRect(p.x - 24, p.y - s - 10, 48, 3);
          hx.fillStyle = MINT;
          hx.fillRect(p.x - 24, p.y - s - 10, (48 * e.hp) / e.max, 3);
        } else {
          hx.beginPath();
          hx.moveTo(p.x - 5, p.y - s - 12);
          hx.lineTo(p.x, p.y - s - 6);
          hx.lineTo(p.x + 5, p.y - s - 12);
          hx.stroke();
        }
      } else if (t || tor) {
        const l = e.pos.clone().sub(P.pos).applyQuaternion(P.q.clone().invert()),
          a = Math.atan2(-l.y, l.x),
          r = Math.min(w, h) * 0.33,
          x = cx + Math.cos(a) * r,
          y = cy + Math.sin(a) * r;
        hx.save();
        hx.translate(x, y);
        hx.rotate(a);
        hx.fillStyle = c;
        hx.beginPath();
        hx.moveTo(14, 0);
        hx.lineTo(-6, -8);
        hx.lineTo(-1, 0);
        hx.lineTo(-6, 8);
        hx.fill();
        hx.restore();
      }
    }
    for (const q of picks) {
      const p = proj(q.pos),
        d = q.pos.distanceTo(P.pos);
      if (!p.f || d > 1500) continue;
      const c = W.PICK[q.k][0];
      hx.strokeStyle = c;
      hx.beginPath();
      hx.arc(p.x, p.y, clamp((900 / d) * u, 8, 26), 0, TAU);
      hx.stroke();
      txt(W.PICK[q.k][1], p.x, p.y - clamp((900 / d) * u, 8, 26) - 7, 15 * u, 'center', c);
    }
    if (G.mark) {
      const p = proj(G.mark),
        l = G.mark.clone().sub(P.pos),
        on = p.f && p.x > 30 && p.x < w - 30 && p.y > 30 && p.y < h - 30;
      if (on) txt(Math.round(l.length()) + ' m', p.x, p.y - 26, 16 * u, 'center');
      else {
        l.applyQuaternion(P.q.clone().invert());
        const a = Math.atan2(-l.y, l.x),
          r = Math.min(w, h) * 0.3;
        hx.save();
        hx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        hx.rotate(a);
        hx.fillStyle = MINT;
        hx.beginPath();
        hx.moveTo(18, 0);
        hx.lineTo(-8, -11);
        hx.lineTo(-2, 0);
        hx.lineTo(-8, 11);
        hx.fill();
        hx.restore();
      }
    }
    {
      const B = G.boss,
        H = !B && mission.heart && !mission.heart.dead ? mission.heart : null;
      if ((B && !B.core.dead) || H) {
        const v = B ? (Math.max(0, B.core.hp) + B.parts.reduce((s, e) => s + (e.dead ? 0 : e.hp), 0)) / B.max : H.hp / H.max,
          W2 = Math.min(420, w * 0.5),
          y = (w < 900 ? 150 : 104) * u;
        txt(B ? B.name : 'The Heart', cx, y - 8, 20 * u, 'center', CORAL, 1);
        hx.fillStyle = '#ff635333';
        hx.fillRect(cx - W2 / 2, y, W2, 7);
        hx.fillStyle = B && B.core.shield ? '#ffc27a' : CORAL;
        hx.fillRect(cx - W2 / 2, y, W2 * v, 7);
      }
    }
    if (G.title && (G.title.t -= 1 / 60) > 0) {
      hx.globalAlpha = Math.min(1, G.title.t);
      txt(G.title.s, cx, h * 0.32, 52 * u, 'center', MINT, 1);
      hx.globalAlpha = 1;
    }
    if (mission.tip) {
      const m = Math.min(w - 40, 760);
      let z = 26 * u;
      hx.font = `800 ${z}px Sofia`;
      const wd = hx.measureText(mission.tip).width;
      if (wd > m) z *= m / wd;
      txt(mission.tip, cx, h * 0.27, z, 'center', MINT, 1);
      if (!touchy) txt('N: skip this step', cx, h * 0.27 + 26 * u, 16 * u, 'center');
    }
    {
      let y = 84 * u;
      if (P.od > 0) {
        txt(`Overdrive ${Math.ceil(P.od)}`, touchy ? 82 : 24, y, 18 * u, 'left', '#ff8fb0', 1);
        y += 24 * u;
      }
      if (P.sv > 0.6) txt(`Shield surge ${Math.ceil(P.sv)}`, touchy ? 82 : 24, y, 18 * u, 'left', '#8fd6ff', 1);
    }
    if (P.from) {
      const l = P.from.p.clone().sub(P.pos).applyQuaternion(P.q.clone().invert()),
        a = Math.atan2(-l.y, l.x);
      hx.globalAlpha = Math.min(1, P.from.t);
      hx.strokeStyle = CORAL;
      hx.lineWidth = 6;
      hx.beginPath();
      hx.arc(cx, cy, Math.min(w, h) * 0.25, a - 0.3, a + 0.3);
      hx.stroke();
      hx.globalAlpha = 1;
    }
    // words
    const lx = touchy ? 82 : 24;
    txt(mission.name, lx, 36 * u, 22 * u, 'left', MINT, 1);
    txt(G.obj, lx, 60 * u, 18 * u);
    txt(G.score.toLocaleString(), w - 24, 38 * u, 28 * u, 'right', MINT, 1);
    if (G.streak > 1) txt(`Streak ${G.streak}`, w - 24, 62 * u, 18 * u, 'right', CORAL);
    {
      const ok = P.sp >= 100,
        on = P.lance > 0 || P.slip > 0,
        c = SH.sp.c,
        x = touchy ? 82 : 24,
        y = touchy ? 112 * u : h - 26,
        v = P.lance > 0 ? P.lance / 2.6 : P.slip > 0 ? P.slip / 5 : P.sp / 100,
        W3 = 170 * u;
      txt(
        ok
          ? (touchy ? '' : 'E: ') + SH.sp.name + ' ready'
          : on
            ? SH.sp.name
            : `${SH.sp.name}  ${Math.ceil((1 - P.sp / 100) * SH.sp.cd)} s`,
        x,
        y - 9,
        (ok ? 20 : 17) * u,
        'left',
        ok || on ? c : MINT,
        ok,
      );
      hx.fillStyle = '#d3f7ea33';
      hx.fillRect(x, y, W3, 6);
      hx.fillStyle = c;
      hx.globalAlpha = ok ? 0.7 + 0.3 * Math.sin(G.t * 7) : 1;
      hx.fillRect(x, y, W3 * v, 6);
      hx.globalAlpha = 1;
      if (ok && !G.rd) {
        G.rd = 1;
        A.tone(700, 1050, 0.18, 0.12);
        A.tone(1050, 1400, 0.25, 0.1, 'sine', 0, null, 0.1);
      }
      if (!ok) G.rd = 0;
    }
    if (G.pop) {
      hx.globalAlpha = Math.min(1, G.pop.t * 2);
      txt(G.pop.s, cx, cy + 82 * u, 20 * u, 'center', MINT, 1);
      hx.globalAlpha = 1;
    }
    const wa = G.warn
      ? G.warn + ' inbound'
      : G.pull
        ? 'Pull up'
        : G.six
          ? 'On your tail'
          : G.far
            ? 'Leaving the area. Turn back'
            : P.hu < 30
              ? 'Hull critical'
              : '';
    if (wa) txt(wa, cx, cy - 92 * u, 18 * u, 'center', CORAL, 1);
    if (!touchy && G.t < 9) txt(`V: ${S.view ? 'cockpit' : 'third person'} view`, w - 24, 88 * u, 17 * u, 'right');
    if (G.cap) {
      const s = `${G.cap.who}: ${G.cap.s}`;
      hx.font = `500 ${19 * u}px Sofia`;
      const words = s.split(' '),
        L = [''];
      for (const q of words) {
        if (hx.measureText(L[L.length - 1] + q).width > Math.min(w - (touchy ? 260 : 60), 620)) L.push('');
        L[L.length - 1] += q + ' ';
      }
      L.forEach((q, i) => txt(q, cx, 34 * u + i * 24 * u + (w < 900 ? 62 * u : 0), 19 * u, 'center'));
    }
    if (S.view)
      txt(`${Math.round(P.vel.length())} m/s    Missiles ${P.ms}    Boost ${Math.round(P.en)}`, cx, h - 40, 17 * u, 'center');
    if (w < 700 || h < 460 || S.view) {
      const y = h - 14;
      [
        ['Shield', P.sh, MINT],
        ['Hull', P.hu, P.hu < 35 ? CORAL : MINT],
      ].forEach(([n, v, c], i) => {
        const x = cx - 100 + i * 106;
        hx.fillStyle = '#d3f7ea33';
        hx.fillRect(x, y, 94, 5);
        hx.fillStyle = c;
        hx.fillRect(x, y, (94 * v) / 100, 5);
        txt(n, x, y - 5, 14);
      });
    }
  }
  function drawScreens(only) {
    const f = (i, fn) => {
      if (i !== only) return;
      const s = ck.screens[i],
        g = s.ctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#04110f';
      g.fillRect(0, 0, 320, 256);
      g.lineWidth = 3;
      g.lineCap = 'butt';
      fn(g);
      g.fillStyle = '#00000038';
      for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 320, 1);
      s.tex.needsUpdate = true;
    };
    const t = (g, s, x, y, z, a = 'left', c = '#a8f0da', b) => {
        g.font = `${b ? 800 : 500} ${z}px Sofia,sans-serif`;
        g.textAlign = a;
        g.fillStyle = c;
        g.fillText(s, x, y);
      },
      red = '#ff6353';
    f(0, (g) => {
      for (const [n, v, y] of [
        ['Shield', P.sh, 60],
        ['Hull', P.hu, 132],
        ['Boost', P.en, 204],
      ]) {
        const c = v < 30 ? red : '#a8f0da';
        t(g, n, 20, y, 30, 'left', c);
        t(g, Math.round(v), 300, y, 34, 'right', c, 1);
        for (let i = 0; i < 20; i++) {
          g.fillStyle = i < v / 5 ? c : '#17332d';
          g.fillRect(20 + i * 14, y + 11, 11, 18);
        }
      }
    });
    f(1, (g) => {
      g.translate(160, 128);
      g.strokeStyle = '#2d6a5c';
      for (const r of [38, 76, 114]) {
        g.beginPath();
        g.ellipse(0, 0, r * 1.28, r, 0, 0, TAU);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-72, -96);
      g.moveTo(0, 0);
      g.lineTo(72, -96);
      g.stroke();
      const a = G.t * 2.2;
      g.strokeStyle = '#a8f0da66';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * 146, Math.sin(a) * 114);
      g.stroke();
      const iq = P.q.clone().invert();
      for (const e of [...E, ...msl]) {
        if (e.dead || e.gone) continue;
        const l = e.pos.clone().sub(P.pos).applyQuaternion(iq),
          d = Math.hypot(l.x, l.z),
          k = Math.min(1, Math.sqrt(d / 1800)) / (d || 1),
          x = l.x * k * 140,
          y = l.z * k * 108;
        g.fillStyle = e.team ? red : '#a8f0da';
        if (e === target) {
          g.strokeStyle = red;
          g.beginPath();
          g.arc(x, y, 11, 0, TAU);
          g.stroke();
        }
        if (e.type) {
          g.beginPath();
          g.moveTo(x, y - 7);
          g.lineTo(x + 6, y + 5);
          g.lineTo(x - 6, y + 5);
          g.fill();
        } else g.fillRect(x - 3, y - 3, 6, 6);
        if (Math.abs(l.y) > 60) g.fillRect(x + 8, y - (l.y > 0 ? 8 : -2), 3, 7);
      }
      g.fillStyle = '#fff';
      g.fillRect(-3, -3, 6, 6);
    });
    f(2, (g) => {
      t(g, Math.round(P.vel.length()), 20, 78, 72, 'left', '#a8f0da', 1);
      t(g, 'm/s', 142, 78, 28);
      g.fillStyle = '#17332d';
      g.fillRect(270, 24, 30, 208);
      g.fillStyle = P.boost > 0.3 ? red : '#a8f0da';
      g.fillRect(270, 232 - 208 * P.thr, 30, 208 * P.thr);
      t(g, 'Missiles', 20, 124, 28);
      for (let i = 0, n = SH.ms, W2 = 216 / Math.max(6, n), q = W2 * 0.28; i < n; i++) {
        const x = 26 + i * W2;
        g.fillStyle = i < P.ms ? '#a8f0da' : '#17332d';
        g.beginPath();
        g.moveTo(x, 138);
        g.lineTo(x + q, 152);
        g.lineTo(x + q, 176);
        g.lineTo(x - q, 176);
        g.lineTo(x - q, 152);
        g.fill();
      }
      t(
        g,
        target ? `${target.name} ${Math.round(Math.max(0, target.hp / target.max) * 100)}%` : 'No target',
        20,
        222,
        30,
        'left',
        target ? red : '#a8f0da',
        1,
      );
    });
  }
  /* speed dust that wraps around the ship */
  let dust;
  const DN = [120, 240, 380][Q];
  function initDust() {
    const g = new T.BufferGeometry(),
      p = new Float32Array(DN * 6),
      e = new Float32Array(DN * 2);
    for (let i = 0; i < DN; i++) {
      const a = [R() * 160, R() * 160, R() * 160];
      p.set([...a, ...a], i * 6);
      e[i * 2 + 1] = 1;
    }
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    g.setAttribute('e', new T.BufferAttribute(e, 1));
    dust = new T.LineSegments(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { c: { value: new V() }, v: { value: new V() }, a: { value: 1 } },
        vertexShader:
          'attribute float e;uniform vec3 c,v;varying float k;void main(){vec3 q=mod(position-c,160.)-80.;float d=length(q);k=(1.-smoothstep(45.,80.,d))*smoothstep(4.,14.,d)*(1.-e);vec4 m=viewMatrix*vec4(q+c+v*e,1.);gl_Position=projectionMatrix*m;}',
        fragmentShader: 'varying float k;uniform float a;void main(){gl_FragColor=vec4(vec3(.62,.78,.75)*k*a,1.);}',
      }),
    );
    dust.frustumCulled = false;
    scene.add(dust);
  }
  /* glowing motes that drift past: spores, snow or embers, depending on the universe */
  let motes;
  function initMotes() {
    const n = [140, 260, 420][Q],
      g = new T.BufferGeometry(),
      p = new Float32Array(n * 3).map(() => R() * 260);
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    motes = new T.Points(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: {
          c: { value: new V() },
          t: { value: 0 },
          px: FX.mat.uniforms.px,
          a: { value: new T.Color() },
          b: { value: new T.Color() },
        },
        vertexShader:
          'uniform vec3 c,a,b;uniform float t,px;varying vec3 k;void main(){float s=fract(position.x*7.31+position.y*3.7);vec3 q=mod(position+vec3(sin(t*.3+s*40.),cos(t*.23+s*17.),sin(t*.27+s*9.))*5.-c,260.)-130.;float d=length(q);k=mix(a,b,step(.6,s))*(1.-smoothstep(80.,130.,d))*smoothstep(8.,26.,d)*(.55+.45*sin(t*(1.+s*3.)+s*50.));gl_Position=projectionMatrix*viewMatrix*vec4(q+c,1.);gl_PointSize=min((.5+s*.9)*px*.7/max(d,1.),px*.03);}',
        fragmentShader:
          'varying vec3 k;void main(){float r=length(gl_PointCoord*2.-1.);gl_FragColor=vec4(k*pow(max(1.-r,0.),2.)*1.6,1.);}',
      }),
    );
    motes.frustumCulled = false;
    scene.add(motes);
  }
  let ft = 0,
    lag = new V(),
    kn = 0;
  const cq = new T.Quaternion(),
    outside = () => G.mode === 'demo' || demo || S.view === 1;
  function render(dt) {
    if (!comp) return;
    ft += dt;
    ren.info.reset();
    FX.flush();
    const s = P.shake ** 2 * (S.calm ? 0.2 : 1),
      jt = ft * 31,
      sx = (Math.sin(jt * 1.3) + Math.sin(jt * 2.1)) * s * 0.011,
      sy = (Math.sin(jt * 1.7 + 2) + Math.sin(jt * 2.7)) * s * 0.011;
    cam.position.copy(P.pos);
    cam.quaternion.copy(P.q).multiply(tq.setFromEuler(new T.Euler(sy, sx, sx * 0.8)));
    const out = outside();
    ship.visible = out && !P.over;
    W.wave.t.value = ft % 1000;
    W.wave.k.value = P.boost;
    if (out) {
      if (cq.angleTo(P.q) > 1.5) cq.copy(P.q);
      else cq.slerp(P.q, ease(demo ? 1.6 : 7, dt));
      ship.position.copy(P.pos);
      ship.quaternion.copy(P.q).multiply(tq.setFromAxisAngle(tv.set(0, 0, 1), P.av.y * 0.28));
      if (demo) {
        const a = 0.75 + Math.sin(ft * 0.11) * 0.55,
          nar = w < 760;
        tv.set(Math.sin(a) * 21, 14 + Math.sin(ft * 0.17) * 3, Math.cos(a) * -21)
          .multiplyScalar(nar ? 1.6 : 1)
          .applyQuaternion(cq);
        cam.position.add(tv);
        tv2.copy(P.pos).sub(cam.position);
        const up = tv3.set(0, 1, 0).applyQuaternion(cq).clone();
        look(tv2, up, cam.quaternion);
        if (!nar) cam.quaternion.multiply(tq.setFromAxisAngle(tv.set(0, 1, 0), 0.33));
      } else {
        cam.position.add(tv.set(0, 9.2, 19 - P.boost * 2).applyQuaternion(cq));
        cam.quaternion.copy(cq).multiply(tq.setFromEuler(new T.Euler(sy - 0.12, sx, sx * 0.8)));
      }
    }
    const fov = baseFov + (P.slip > 0 && !S.calm ? 9 : 0) + P.boost * (S.calm ? 4 : 13);
    if (Math.abs(cam.fov - fov) > 0.02) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    drawSpecial();
    skyo.group.position.copy(cam.position);
    if (W.land.floor !== null && cam.position.y < W.land.floor + 6) cam.position.y = W.land.floor + 6;
    W.land.tick(ft, cam.position, W.THEMES[theme].storm ? G.fl * (S.calm ? 0.15 : 1) : 0);
    dust.material.uniforms.c.value.copy(cam.position);
    motes.material.uniforms.c.value.copy(cam.position);
    motes.material.uniforms.t.value = ft % 5000;
    dust.material.uniforms.v.value.copy(P.vel).multiplyScalar(0.012 + P.boost * 0.035);
    dust.material.uniforms.a.value = demo ? 0.3 : 0.5 + P.boost;
    // cockpit sways against the turn
    const L = S.calm ? 0.4 : 1;
    lag.lerp(tv.copy(P.av), ease(7, dt));
    ck.group.position.set(lag.y * 0.016 * L + sx * 0.8, -lag.x * 0.014 * L + sy * 0.8 - 0.02, P.boost * 0.035 + P.kick * 0.004);
    ck.group.rotation.set(-lag.x * 0.012 * L, -lag.y * 0.014 * L, -lag.z * 0.012 * L);
    ck.stick.rotation.set(P.av.x * -0.18, 0, P.av.z * 0.1 + P.av.y * 0.12);
    const iq = P.q.clone().invert();
    cSun.position.copy(sun).applyQuaternion(iq).multiplyScalar(4);
    ck.glass.material.uniforms.sun.value.copy(cSun.position).normalize();
    ck.glass.material.uniforms.rot.value.setFromMatrix4(tm.makeRotationFromQuaternion(P.q));
    ck.glass.material.uniforms.crack.value = lerp(
      ck.glass.material.uniforms.crack.value,
      P.hu < 65 ? (1 - P.hu / 100) * 1.5 : 0,
      0.1,
    );
    cscene.environmentRotation.setFromQuaternion(iq);
    glowL.intensity = 0.35 + P.kick * 0.5 + P.hurt;
    glowL.color.set(P.hurt > 0.1 ? CORAL : '#8effe0');
    kn++;
    comp.p2.enabled = !out;
    if (!out) {
      if (Q && kn % 2 === 0) ren.shadowMap.needsUpdate = true;
      if (manual) [0, 1, 2].forEach(drawScreens);
      else if (kn % 2 === 0) drawScreens((kn >> 1) % 3);
    }
    const u = fin.uniforms;
    u.t.value = ft % 10;
    u.boost.value = demo ? 0 : P.boost * (S.calm ? 0.3 : 1);
    u.hurt.value = P.hurt;
    P.g = lerp(P.g || 0, S.calm || demo ? 0 : clamp((Math.hypot(P.av.x, P.av.y) - 1.25) / 1.1, 0, 1), ease(2.2, dt));
    u.gf.value = P.g;
    u.flash.value = P.flash || 0;
    ck.group.visible = !out;
    comp.render(dt);
    drawHud();
  }

  /* ---------- input ---------- */
  const keys = {},
    stick = { x: 0, y: 0 };
  let mfire = 0,
    locked = false;
  const live = () => G.mode === 'play';
  addEventListener('keydown', (e) => {
    if (e.target.matches && e.target.matches('select,input')) return;
    const k = e.code;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(k) && live()) e.preventDefault();
    if (e.repeat) return;
    keys[k] = 1;
    if (live()) {
      if (k === 'KeyT' || k === 'Tab') nextTarget();
      if (k === 'KeyF') inp.missile = 1;
      if (k === 'KeyE') inp.special = 1;
      if (k === 'KeyN' && mission.id === 'school' && mission.s < 5) mission.next();
      if (k === 'KeyV') setView(S.view ? 0 : 1);
    }
    if (k === 'Escape' && !$('help').hidden) {
      show(from);
      return;
    }
    if (k === 'Escape' && (!$('hangar').hidden || !$('modes').hidden)) {
      save();
      show('menu');
      return;
    }
    if (k === 'KeyP' || k === 'Escape') {
      if (live()) pause();
      else if (G.mode === 'pause' && k === 'KeyP') resume();
    }
  });
  addEventListener('keyup', (e) => (keys[e.code] = 0));
  addEventListener('blur', () => {
    for (const k in keys) keys[k] = 0;
    mfire = 0;
    if (live() && !manual) pause();
  });
  addEventListener('mousemove', (e) => {
    if (!live() || touchy) return;
    if (locked) {
      const s = 1 / (Math.min(w, h) * 0.34);
      stick.x += e.movementX * s;
      stick.y += e.movementY * s;
      const l = Math.hypot(stick.x, stick.y);
      if (l > 1) {
        stick.x /= l;
        stick.y /= l;
      }
    } else {
      const s = Math.min(w, h) * 0.4;
      stick.x = clamp((e.clientX - w / 2) / s, -1, 1);
      stick.y = clamp((e.clientY - h / 2) / s, -1, 1);
    }
  });
  addEventListener('mousedown', (e) => {
    if (!live() || touchy) return;
    if (!locked) lock();
    if (e.button === 0) mfire = 1;
    if (e.button === 2) inp.missile = 1;
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0) mfire = 0;
  });
  addEventListener('contextmenu', (e) => e.preventDefault());
  function lock() {
    if (touchy) return;
    try {
      const r = gl.requestPointerLock();
      if (r && r.catch) r.catch(() => {});
    } catch {}
  }
  document.addEventListener('pointerlockchange', () => {
    const was = locked;
    locked = document.pointerLockElement === gl;
    if (was && !locked && live()) pause();
  });
  document.addEventListener('visibilitychange', () => {
    A.sync();
    if (document.hidden && live()) pause();
  });
  for (const k of ['blur', 'focus', 'pagehide', 'pageshow', 'pointerdown']) addEventListener(k, () => A.sync());
  setInterval(() => A.sync(), 400);
  const tb = {};
  let sid = null,
    so = [0, 0];
  if (touchy) {
    const el = $('touch'),
      st = $('stick');
    el.addEventListener('pointerdown', (e) => {
      const k = e.target.dataset.k;
      if (k) {
        e.target.setPointerCapture(e.pointerId);
        if (k === 'pause') pause();
        else if (k === 'missile') inp.missile = 1;
        else if (k === 'target') nextTarget();
        else if (k === 'special') inp.special = 1;
        else if (k === 'view') setView(S.view ? 0 : 1);
        else tb[k] = 1;
      } else if (e.clientX < w * 0.55) {
        sid = e.pointerId;
        so = [e.clientX, e.clientY];
        st.style.cssText = `display:block;left:${so[0]}px;top:${so[1]}px`;
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      stick.x = clamp((e.clientX - so[0]) / 58, -1, 1);
      stick.y = clamp((e.clientY - so[1]) / 58, -1, 1);
      st.firstElementChild.style.transform = `translate(${stick.x * 40}px,${stick.y * 40}px)`;
    });
    const up = (e) => {
      if (e.target.dataset.k) tb[e.target.dataset.k] = 0;
      if (e.pointerId === sid) {
        sid = null;
        stick.x = stick.y = 0;
        st.style.display = 'none';
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  let pm = {};
  const curve = (v) => (Math.abs(v) < 0.06 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.06) / 0.94) ** 1.45);
  const kr = { x: 0, y: 0 },
    ramp = (v, t, dt) => (!t ? 0 : Math.sign(v) !== t ? t * 0.3 : clamp(v + t * dt * 2.6, -1, 1));
  function input(dt = 1 / 60) {
    let x = stick.x,
      y = stick.y,
      r = (keys.KeyD ? 1 : 0) - (keys.KeyA || keys.KeyQ ? 1 : 0),
      th = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0),
      f = mfire || tb.fire || keys.Space || keys.Enter,
      b = keys.ShiftLeft || keys.ShiftRight || tb.boost,
      d = keys.KeyX || tb.drift;
    const ax = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0),
      ay = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
    kr.x = ramp(kr.x, ax, dt);
    kr.y = ramp(kr.y, ay, dt);
    if (ax || ay) {
      stick.x = stick.y = 0;
      x = kr.x;
      y = kr.y;
      P.kb = 1;
    } else if (Math.abs(stick.x) + Math.abs(stick.y) > 0.02) P.kb = touchy ? 1 : 0;
    const p = navigator.getGamepads && [...navigator.getGamepads()].find((q) => q && q.connected && q.mapping === 'standard');
    if (p) {
      const a = p.axes,
        B = (i) => p.buttons[i] && p.buttons[i].pressed,
        hit = (i) => B(i) && !pm[i];
      if (Math.hypot(a[0], a[1]) > 0.12) {
        x = a[0];
        y = a[1];
      }
      if (Math.abs(a[2]) > 0.15) r = a[2];
      if (Math.abs(a[3]) > 0.2) th = -a[3];
      f = f || B(7) || B(0);
      b = b || B(6) || B(10);
      d = d || B(4);
      if (hit(5) || hit(2)) inp.missile = 1;
      if (hit(3)) nextTarget();
      if (hit(1)) inp.special = 1;
      if (hit(8)) setView(S.view ? 0 : 1);
      if (hit(9)) pause();
      pm = p.buttons.map((q) => q.pressed);
    }
    inp.x = curve(x);
    inp.y = curve(y) * (S.inv ? -1 : 1);
    inp.roll = r;
    inp.thr = th;
    inp.fire = f;
    inp.boost = b;
    inp.drift = d;
  }

  /* ---------- screens ---------- */
  const show = (id) => {
    for (const s of ['load', 'menu', 'modes', 'hangar', 'pause', 'help', 'end']) $(s).hidden = s !== id;
    if (id === 'modes') modes();
    if (id === 'hangar') info();
    $('touch').classList.toggle('on', touchy && !id);
    document.body.style.cursor = id ? '' : 'none';
    navAt = performance.now() + (id === 'end' ? 900 : 0);
    if (id && id !== 'load')
      setTimeout(
        () => {
          if (!$(id).hidden) {
            pick(
              id === 'help'
                ? $('back')
                : id === 'menu' && !S.taught
                  ? $('school1')
                  : id === 'hangar'
                    ? items(id)[S.ship]
                    : items(id)[0],
            );
          }
        },
        id === 'end' ? 900 : 0,
      );
    else if (document.activeElement) document.activeElement.blur();
  };
  /* arrow keys move through any open menu; left and right change a setting; Enter or Space selects */
  let navAt = 0,
    qNew = false,
    cur = null,
    tT = 0;
  const pick = (el) => {
    if (!el) return;
    if (cur && cur !== el) cur.classList.remove('sel');
    cur = el;
    el.classList.add('sel');
    if (el.dataset.s && +el.dataset.s !== S.ship) {
      setShip(+el.dataset.s);
      info();
    }
    clearTimeout(tT);
    if (document.activeElement !== el) el.focus({ preventScroll: true });
  };
  addEventListener('focusin', (e) => {
    if (e.target.matches('.screen button,.screen select,.screen input')) pick(e.target);
  });
  addEventListener('mousemove', (e) => {
    if (!e.movementX && !e.movementY) return;
    const b = e.target.closest && e.target.closest('.list button');
    if (b && b !== cur && performance.now() > navAt) pick(b);
  });
  const items = (id) => [...$(id).querySelectorAll('button,select,input')].filter((e) => e.offsetParent);
  const applyQ = () => {
    if (qNew) {
      qNew = false;
      $('q').dispatchEvent(new Event('change'));
    }
  };
  addEventListener(
    'keydown',
    (e) => {
      const id = ['menu', 'modes', 'hangar', 'pause', 'help', 'end'].find((s) => !$(s).hidden);
      if (!id) return;
      const k = e.code,
        act = k === 'Enter' || k === 'Space',
        d = { ArrowDown: 1, KeyS: 1, ArrowUp: -1, KeyW: -1 }[k],
        s = { ArrowRight: 1, KeyD: 1, ArrowLeft: -1, KeyA: -1 }[k];
      if ((act && e.repeat) || ((act || d || s) && performance.now() < navAt)) {
        e.preventDefault();
        return;
      }
      const l = items(id),
        i = l.indexOf(cur),
        el = l[i];
      if (d) {
        e.preventDefault();
        applyQ();
        const two = (el) => el && el.closest('.grid') && innerWidth > 640,
          gl = two(el) ? l.filter(two) : null;
        let n = l[i < 0 ? 0 : (i + d + l.length) % l.length];
        if (gl) {
          const q = gl.indexOf(el) + d * 2,
            a = l.indexOf(gl[0]);
          n = gl[q] || l[(d > 0 ? a + gl.length : a - 1 + l.length) % l.length];
        }
        pick(n);
        n.scrollIntoView({ block: 'nearest' });
      } else if (s) {
        e.preventDefault();
        if (!el) return;
        if (el.tagName === 'BUTTON') {
          const n = l[i + s];
          if (n && n.tagName === 'BUTTON' && Math.abs(n.getBoundingClientRect().top - el.getBoundingClientRect().top) < 8)
            pick(n);
        } else if (el.tagName === 'SELECT') {
          el.selectedIndex = clamp(el.selectedIndex + s, 0, el.options.length - 1);
          if (el.id === 'q') qNew = el.value !== S.q;
          else el.dispatchEvent(new Event('change'));
        } else if (el.type === 'range') {
          el.value = +el.value + s * 0.1;
          el.dispatchEvent(new Event('input'));
        } else if (el.type === 'checkbox') el.click();
      } else if (act && el && el.tagName === 'SELECT') {
        e.preventDefault();
        applyQ();
      } else if (act && el && (el.type === 'checkbox' || el.tagName === 'BUTTON')) {
        e.preventDefault();
        el.click();
      }
    },
    true,
  );
  function menu() {
    if (document.exitPointerLock) document.exitPointerLock();
    $('missions').innerHTML = [...CAMPAIGN, 'endless']
      .map((id) => {
        const i = IX(id),
          m = MIS[i];
        return `<button data-i="${i}"><b>${m.name}</b><i>${S.best[id] ? (+S.best[id]).toLocaleString() : ''}</i><small>${m.brief}</small></button>`;
      })
      .join('');
    start(0, true);
    show('menu');
  }
  function modes() {
    const mp = +$('mapsel').value;
    $('modelist').innerHTML = [
      ['endless', 'Survival', 'Endless waves on the map you pick. A boss every fifth wave'],
      ['race'],
      ['duel'],
      ['rush'],
    ]
      .map(([id, n, b]) => {
        const m = MIS[IX(id)],
          key = id === 'rush' ? id : id === 'endless' && mp === 3 ? 'endless' : id + mp,
          v = S.best[key];
        return `<button data-m="${id}"><b>${n || m.name}</b><i>${v ? (id === 'race' ? clock(v) : (+v).toLocaleString()) : ''}</i><small>${b || m.brief}</small></button>`;
      })
      .join('');
  }
  function play(i, opt) {
    A.on();
    stick.x = stick.y = 0;
    mfire = 0;
    start(i, false, opt);
    show(null);
    lock();
  }
  function info() {
    const s = SH;
    $('shipinfo').innerHTML =
      `<p>${s.text}</p><p style="color:${s.sp.c}"><b>${s.sp.name}</b>, every ${s.sp.cd} s: ${s.sp.text}</p><span>${['Speed', 'Turning', 'Armor', 'Firepower'].map((n, j) => `<em>${n}<u style="--v:${s.bars[j]}"></u></em>`).join('')}</span>`;
  }
  function pause() {
    if (!live()) return;
    G.mode = 'pause';
    mfire = 0;
    for (const k in tb) tb[k] = 0;
    show('pause');
    if (document.exitPointerLock) document.exitPointerLock();
  }
  function resume() {
    A.on();
    G.mode = 'play';
    show(null);
    lock();
  }
  function finish() {
    G.mode = 'end';
    if (document.exitPointerLock) document.exitPointerLock();
    const id = mission.id,
      mp = mission.opt?.map,
      key = mission.mode && id !== 'rush' ? id + mp : id === 'endless' && mp !== undefined && mp !== 3 ? 'endless' + mp : id,
      race = id === 'race';
    let nb = false,
      head = G.won ? 'Mission complete' : id === 'endless' ? 'Watch over' : 'Mission failed',
      text;
    if (race) {
      const t = mission.time;
      nb = !S.best[key] || t < S.best[key];
      if (nb) {
        S.best[key] = +t.toFixed(2);
        save();
      }
      const g = mission.gold;
      head = t <= g ? 'Gold!' : t <= g * 1.15 ? 'Silver!' : t <= g * 1.35 ? 'Bronze!' : 'Finished';
      text = `Time ${clock(t)}${nb ? ', a new best' : `. Best ${clock(S.best[key])}`}. Gold is ${clock(g)}, silver ${clock(g * 1.15)}, bronze ${clock(g * 1.35)}.`;
    } else {
      nb = id !== 'school' && G.score > (S.best[key] || 0) && (G.won || id === 'endless');
      if (nb) {
        S.best[key] = G.score;
        save();
      }
      text = `${G.note ? G.note + ' ' : ''}Score ${G.score.toLocaleString()}${nb ? ', a new best' : ''}. ${G.kills} kills, ${G.shots ? Math.round((G.hits / G.shots) * 100) : 0}% of shots on target, ${Math.floor(G.t / 60)} min ${Math.floor(G.t % 60)} s.`;
    }
    $('endh').textContent = head;
    $('endp').textContent = text;
    const c = CAMPAIGN.indexOf(id),
      nx = G.won && (id === 'school' ? 'field' : c >= 0 && c < 4 ? CAMPAIGN[c + 1] : null);
    $('next').hidden = !nx;
    if (nx) {
      $('next').firstElementChild.textContent = 'Next: ' + MIS[IX(nx)].name;
      $('next').onclick = () => play(IX(nx));
    }
    show('end');
  }
  $('missions').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) play(+b.dataset.i);
  };
  $('resume').onclick = resume;
  $('restart').onclick = $('again').onclick = () => play(mission.idx, mission.opt);
  $('quit').onclick = $('home').onclick = menu;
  const KEYS = touchy
    ? [
        ['Steer', 'Drag on the left side'],
        ['Fire', 'Hold Fire'],
        ['Missile', 'Tap Missile once the ring closes'],
        ['Speed burst', 'Hold Boost'],
        ['Drift', 'Hold Drift'],
        ['Special move', 'Tap Special when it is ready'],
        ['Switch target', 'Tap Target'],
        ['Cockpit or third person', 'Tap View'],
      ]
    : [
        ['Steer', 'Arrow keys or mouse'],
        ['Fire', 'Space or left click'],
        ['Missile', 'F or right click'],
        ['Speed up, slow down', 'W, S'],
        ['Roll left, right', 'A, D'],
        ['Boost', 'Shift'],
        ['Special move', 'E, when it is ready'],
        ['Drift', 'X'],
        ['Switch target', 'T'],
        ['Cockpit or third person', 'V'],
        ['Pause', 'P or Esc'],
      ];
  $('keys').innerHTML = KEYS.map((k) => `<dt>${k[0]}</dt><dd>${k[1]}</dd>`).join('');
  $('tip').textContent =
    'Aim at the small circle ahead of an enemy. Missiles need the ring around the target to close first.' +
    (touchy
      ? ' Turn your phone sideways for the best view.'
      : ' Overshooting? Press S to slow down and stay behind them. Gamepads work too.');
  let from = 'menu';
  const help = (f) => {
    from = f;
    show('help');
  };
  $('help1').onclick = () => help('menu');
  $('help2').onclick = () => help('pause');
  $('back').onclick = () => show(from);
  $('ships').innerHTML = W.SHIPS.map((s, i) => `<button data-s="${i}"><b>${s.name}</b><i>${s.sp.name}</i></button>`).join('');
  $('ships').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) {
      setShip(+b.dataset.s);
      save();
      show('menu');
    }
  };
  $('school1').onclick = () => play(IX('school'));
  $('modes1').onclick = () => show('modes');
  $('mapsel').innerHTML = W.THEMES.map((t, i) => `<option value="${i}">${t.name}</option>`).join('');
  $('mapsel').onchange = () => {
    modes();
    clearTimeout(tT);
    tT = setTimeout(() => {
      if (demo) {
        menuTheme = +$('mapsel').value;
        setTheme(menuTheme);
      }
    }, 260);
  };
  $('modelist').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) play(IX(b.dataset.m), b.dataset.m === 'rush' ? undefined : { map: +$('mapsel').value });
  };
  $('modeback').onclick = () => show('menu');
  $('ship1').onclick = () => show('hangar');
  $('view').onchange = (e) => setView(+e.target.value);
  $('view2').onclick = () => setView(S.view ? 0 : 1);
  $('q').value = S.q;
  $('diff').value = S.diff;
  $('vol').value = S.vol;
  $('inv').checked = S.inv;
  $('mus').value = S.mus;
  $('aim').value = S.aim;
  $('aim').onchange = (e) => {
    S.aim = +e.target.value;
    save();
  };
  $('mus').oninput = (e) => {
    S.mus = +e.target.value;
    save();
    if (A.mu) A.mu.gain.value = S.mus * 1.45;
  };
  for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => A.on(), { once: true });
  $('calm').checked = S.calm;
  $('q').onchange = (e) => {
    S.q = e.target.value;
    save();
    location.reload();
  };
  $('diff').onchange = (e) => {
    S.diff = +e.target.value;
    save();
  };
  $('vol').oninput = (e) => {
    S.vol = +e.target.value;
    save();
    if (A.m) A.m.gain.value = S.vol;
  };
  $('inv').onchange = (e) => {
    S.inv = e.target.checked;
    save();
  };
  $('calm').onchange = (e) => {
    S.calm = e.target.checked;
    save();
  };

  /* ---------- loop, with automatic resolution scaling ---------- */
  /* draw one of everything while loading, so nothing stutters the first time it appears */
  function warm() {
    const g = new T.Group(),
      all = [
        ...Object.values(W.foes).map((f) => f()),
        W.briar(),
        W.briarCore(),
        W.bud(),
        W.fathomPart(true),
        W.fathomPart(false),
        W.prismCore(),
        W.goldBeam(),
        W.polyp(),
        W.mine(),
        W.missile(),
        W.firefly(),
        W.orchidPetal(),
        W.orchidCore(),
        W.pylon(),
        W.engineCore(),
        W.pod(),
        W.rod(),
        W.sawBlade(),
        W.lance(),
        W.wavefront(),
        W.vane(),
        W.turret(),
        W.hauler(),
        W.hoop(),
        ...Object.keys(W.PICK).map(W.pickup),
      ];
    all.forEach((o, i) => {
      o.position.set((i % 6) * 40 - 100, ((i / 6) | 0) * 40 - 60, 0);
      g.add(o);
    });
    g.traverse((o) => {
      o.visible = true;
      o.frustumCulled = false;
    });
    g.position.copy(cam.position).addScaledVector(fwd(cam.quaternion), 500);
    scene.add(g);
    const v = ck.group.visible;
    comp.render(0.016);
    ck.group.visible = v;
    g.traverse((o) => {
      if (!(o.geometry && o.material === W.mats.beam)) o.frustumCulled = true;
    });
    scene.remove(g);
  }
  let last = 0,
    acc = 0,
    fr = 0,
    frT = 0,
    manual = false,
    glowL;
  function loop(t) {
    if (manual) return;
    requestAnimationFrame(loop);
    const raw = (t - last) / 1000,
      dt = Math.min(0.05, raw || 0.016);
    last = t;
    if (G.mode === 'play' || G.mode === 'demo') {
      if (G.mode === 'play') input(dt);
      const n = dt > 0.024 ? 2 : 1;
      for (let i = 0; i < n && (G.mode === 'play' || G.mode === 'demo'); i++) tick(dt / n);
    }
    A.tick(P.thr, P.boost, live() ? clamp(foes().filter((e) => e.pos.distanceTo(P.pos) < 1200).length / 4, 0, 1) : 0, live());
    /* match the resolution to the machine. This runs before drawing: changing it wipes the canvas, so doing it after flashes black */
    let sized = false;
    if (raw < 0.25 && G.t > 4 && G.mode !== 'pause' && !A.off) {
      fr++;
      frT += raw;
    }
    if (frT > 1.5) {
      const fps = fr / frT,
        o = scale;
      fr = frT = 0;
      if (fps < 48) {
        if (scale <= 0.5 && fps < 40) glows(false);
        scale = cap = Math.max(0.5, scale - 0.12);
        good = 0;
      } else if (fps > 57) {
        good++;
        if (good > 2 && !bloom.enabled) glows(true);
        if (good > 6) {
          cap = Math.min(1, cap + 0.12);
          good = 0;
        }
        scale = cap;
      }
      if (o !== scale) {
        resize();
        sized = true;
      }
    }
    if (G.mode !== 'pause' || sized || ++idle % 6 === 0) render(dt);
  }
  let cap = 1,
    good = 0,
    idle = 0;
  const glows = (on) => {
    bloom.enabled = motes.visible = on;
    fin.uniforms.glowOn.value = on ? 1 : 0;
  };
  const wait = () => new Promise((r) => setTimeout(r, 20));
  (async () => {
    try {
      const say2 = async (s) => {
        $('loadmsg').textContent = s;
        await wait();
      };
      await say2('Pressing hull plates');
      W.materials(Q);
      await say2('Painting the nebula');
      skyo = W.sky(ren, Q);
      scene.add(skyo.group);
      W.land.init(scene, skyo, Q);
      scene.environmentIntensity = 2.1;
      dl = new T.DirectionalLight('#ffe3c6', 4.6);
      scene.add(dl);
      bl = new T.DirectionalLight('#8f74ff', 1.5);
      bl.position.set(-0.6, -0.15, -0.9);
      scene.add(bl);
      await say2('Carving six worlds');
      for (let i = 0; i < 5; i++) {
        const m = new T.InstancedMesh(W.box(1, 1, 1), W.mats.rock, 80);
        m.frustumCulled = false;
        m.count = 0;
        scene.add(m);
        rockM.push(m);
        const f = new T.InstancedMesh(W.box(1, 1, 1), W.mats.rock, 80);
        f.frustumCulled = false;
        f.count = 0;
        scene.add(f);
        rockF.push(f);
      }
      await say2('Strapping you in');
      FX.init();
      DB.init();
      initBolts();
      initDust();
      initMotes();
      ck = W.cockpit(Q);
      setShip(S.ship | 0);
      cscene.add(ck.group);
      cscene.environmentIntensity = 2.8;
      ck.glass.material.uniforms.env.value = skyo.cube.texture;
      ck.glass.material.uniforms.smudge.value = W.smudgeMap(ren);
      cSun = new T.DirectionalLight('#ffe3c6', 4.2);
      if (Q) {
        ren.shadowMap.enabled = true;
        ren.shadowMap.type = T.PCFShadowMap;
        ren.shadowMap.autoUpdate = false;
        ren.shadowMap.needsUpdate = true;
        cSun.castShadow = true;
        cSun.shadow.mapSize.setScalar(1024);
        Object.assign(cSun.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.5, far: 8 });
        cSun.shadow.bias = -0.002;
        cSun.shadow.normalBias = 0.01;
      }
      cscene.add(cSun, cSun.target);
      cSun.target.position.set(0, -0.3, -0.5);
      glowL = new T.PointLight('#8effe0', 0.1, 3, 1.5);
      glowL.position.set(0, -0.1, -0.6);
      cscene.add(glowL);
      buildComposer();
      setView(S.view ? 1 : 0);
      resize();
      addEventListener('resize', () => {
        resize();
        render(0);
      });
      await Promise.race([document.fonts.load('800 20px Sofia'), wait()]);
      menu();
      await say2('Warming up the engines');
      warm();
      render(0.016);
      requestAnimationFrame(loop);
    } catch (e) {
      console.error(e);
      $('loadmsg').textContent = 'The game could not start on this device: ' + e.message;
    }
  })();
  self.CR = {
    get comp() {
      return comp;
    },
    get bloom() {
      return bloom;
    },
    get ck() {
      return ck;
    },
    get rocks() {
      return rocks;
    },
    IX,
    setTheme,
    zap,
    spawn,
    keys,
    A,
    summon,
    drop,
    damage,
    get picks() {
      return picks;
    },
    MIS,
    get sky() {
      return skyo;
    },
    get G() {
      return G;
    },
    get E() {
      return E;
    },
    get m() {
      return mission;
    },
    get target() {
      return target;
    },
    get msl() {
      return msl;
    },
    P,
    S,
    inp,
    scene,
    cscene,
    ren,
    T,
    start,
    tick,
    render,
    play,
    show,
    menu,
    boom,
    kill,
    stop() {
      manual = true;
    },
    input,
    resize,
  };
})();

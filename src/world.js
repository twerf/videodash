// The 3D world: sky (behind the giant type) and objects (in front of it).
// Everything is a pure function of scroll except flame flicker and smoke, so scrolling back plays it in reverse.
import {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Mesh, PlaneGeometry, ShaderMaterial, Color, Vector2,
  Group, LatheGeometry, MeshStandardMaterial, MeshBasicMaterial, ConeGeometry, CylinderGeometry, TorusGeometry, CircleGeometry,
  Shape, ExtrudeGeometry, ShapeGeometry, SphereGeometry, IcosahedronGeometry, BoxGeometry, InstancedMesh, Object3D,
  HemisphereLight, DirectionalLight, PointLight, CanvasTexture, SRGBColorSpace, LineSegments, BufferGeometry, Float32BufferAttribute,
  LineBasicMaterial, RingGeometry, DoubleSide, AdditiveBlending,
} from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const VH = 12.6, CAM = 20; // world height visible at z = 0, camera distance

const SKY = `
precision highp float;
varying vec2 vUv; uniform vec3 uA,uB,uC; uniform float uStars,uNeb,uSun,uT,uY; uniform vec2 uR;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
float layer(vec2 p,float d){vec2 g=floor(p),f=fract(p)-.5;float r=h(g);if(r<d)return 0.;vec2 o=vec2(h(g+3.1),h(g+7.7))-.5;float s=length(f-o*.7);float tw=.65+.35*sin(uT*(1.+r*3.)+r*40.);return smoothstep(.07,.0,s)*tw;}
void main(){
  vec2 uv=vUv; float asp=uR.x/uR.y; vec2 q=vec2(uv.x*asp,uv.y);
  vec3 c=uv.y>.5?mix(uB,uA,smoothstep(.5,1.,uv.y)):mix(uC,uB,smoothstep(0.,.5,uv.y));
  if(uNeb>.01){vec2 p=q*1.6+vec2(uT*.008,uY*.9);float f=fbm(p+fbm(p*1.7+uT*.012)*1.4);c+=uNeb*(uC*1.1*smoothstep(.45,.95,f)+uB*.7*smoothstep(.35,.8,fbm(p*1.3+9.)));}
  if(uSun>.01){float d=length((uv-vec2(.5,.16))*vec2(asp,1.));c+=uSun*(vec3(1.,.72,.38)*exp(-d*3.2)*.75+vec3(1.,.93,.75)*smoothstep(.17,.155,d)*.55);}
  if(uStars>.01){float s=layer(q*16.+vec2(0.,uY*5.),.82)+.7*layer(q*30.+vec2(3.,uY*9.),.86)+.5*layer(q*52.+vec2(9.,uY*14.),.9);c+=uStars*s;}
  c+=(h(gl_FragCoord.xy+fract(uT))-.5)/200.; gl_FragColor=vec4(c,1.);
}`;

const FLAME = `
precision highp float; varying vec2 vUv; uniform float uT,uP; uniform vec3 uCol;
float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float y=1.-vUv.y;float k=n(vec2(vUv.x*9.,y*4.-uT*9.));float a=smoothstep(1.,.05,y+k*.45)*clamp(uP*1.4,0.,1.);
vec3 c=mix(vec3(1.,.97,.82),uCol,smoothstep(.0,.55,y+k*.2));gl_FragColor=vec4(c,a);}`;

const pass = 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

function buildRocket() {
  const g = new Group(), body = new Group(); g.add(body);
  const cream = new MeshStandardMaterial({ color: 0xfff1d8, roughness: .38, metalness: .05 });
  const red = new MeshStandardMaterial({ color: 0xff3d3d, roughness: .35 });
  const steel = new MeshStandardMaterial({ color: 0x3a3170, roughness: .3, metalness: .5 });
  const prof = [[.34, -1.2], [.46, -.9], [.54, -.35], [.55, .15], [.48, .65], [.36, 1.0]].map(([x, y]) => new Vector2(x, y));
  body.add(new Mesh(new LatheGeometry(prof, 40), cream));
  const nose = [[.362, 1.0], [.25, 1.28], [.12, 1.5], [0.001, 1.62]].map(([x, y]) => new Vector2(x, y));
  body.add(new Mesh(new LatheGeometry(nose, 40), red));
  const band = new Mesh(new CylinderGeometry(.553, .545, .16, 40, 1, true), red); band.position.y = -.28; body.add(band);
  const bell = new Mesh(new CylinderGeometry(.24, .36, .26, 28, 1, true), steel); bell.material.side = DoubleSide; bell.position.y = -1.32; body.add(bell);
  const rim = new Mesh(new TorusGeometry(.2, .05, 14, 36), steel); rim.position.set(0, .42, .5); body.add(rim);
  const glass = new Mesh(new CircleGeometry(.185, 32), new MeshStandardMaterial({ color: 0x7be9ff, emissive: 0x2bb6ff, emissiveIntensity: .7, roughness: .1 })); glass.position.set(0, .42, .515); body.add(glass);
  const s = new Shape(); s.moveTo(0, 0); s.quadraticCurveTo(.55, -.12, .62, -.95); s.quadraticCurveTo(.35, -.72, -.08, -.72); s.lineTo(0, 0);
  const fin = new ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }); fin.translate(0, 0, -.035);
  for (let i = 0; i < 4; i++) { const h = new Group(), m = new Mesh(fin, red); m.position.set(.45, -.5, 0); h.add(m); h.rotation.y = i * Math.PI / 2 + .35; body.add(h); }
  const flames = [];
  for (const [r, l, col] of [[.36, 2.3, 0xff5a1f], [.2, 1.5, 0xffc23d]]) {
    const geo = new ConeGeometry(r, l, 24, 1, true); geo.rotateX(Math.PI); geo.translate(0, -l / 2, 0);
    // cone was flipped, so v = 0 at the bell: flip it back for the shader
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const m = new Mesh(geo, new ShaderMaterial({ uniforms: { uT: { value: 0 }, uP: { value: 0 }, uCol: { value: new Color(col) } }, vertexShader: pass, fragmentShader: FLAME, transparent: true, depthWrite: false, side: DoubleSide }));
    m.position.y = -1.42; body.add(m); flames.push(m);
  }
  const glow = new PointLight(0xff8a3d, 0, 9); glow.position.y = -2; body.add(glow);
  return { g, body, flames, glow };
}

function planetTexture(hex, seed, moon) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), r = rng(seed * 7919 + 13), base = new Color(hex), hsl = {}; base.getHSL(hsl);
  const tone = (dl, dh = 0) => '#' + new Color().setHSL((hsl.h + dh + 1) % 1, clamp(hsl.s * 1.05), clamp(hsl.l + dl, .08, .94)).getHexString();
  x.fillStyle = tone(-.04); x.fillRect(0, 0, 512, 256);
  if (moon) {
    for (let i = 0; i < 70; i++) { const px = r() * 512, py = 20 + r() * 216, s = 3 + r() * r() * 26; x.fillStyle = tone(-.12); x.beginPath(); x.ellipse(px, py, s, s * .8, 0, 0, 7); x.fill(); x.fillStyle = tone(.05); x.beginPath(); x.ellipse(px + s * .14, py + s * .14, s * .8, s * .62, 0, 0, 7); x.fill(); }
  } else {
    let y = 0;
    while (y < 256) { const h = 8 + r() * 30, a = 2 + r() * 7, f = 1 + Math.floor(r() * 3), ph = r() * 7; x.fillStyle = tone(-.2 + r() * .34, (r() - .5) * .09); x.beginPath(); x.moveTo(0, 256); for (let i = 0; i <= 512; i += 8) x.lineTo(i, y + Math.sin(i / 512 * Math.PI * 2 * f + ph) * a); x.lineTo(512, 256); x.fill(); y += h; }
    for (let i = 0; i < 5; i++) { x.fillStyle = tone(.16, .03); x.globalAlpha = .75; x.beginPath(); x.ellipse(60 + r() * 390, 50 + r() * 156, 10 + r() * 26, 4 + r() * 9, 0, 0, 7); x.fill(); } x.globalAlpha = 1;
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

export function createWorld(skyCanvas, glCanvas) {
  const phone = Math.min(innerWidth, innerHeight) < 600, dpr = Math.min(devicePixelRatio || 1, phone ? 1.75 : 2);
  const skyR = new WebGLRenderer({ canvas: skyCanvas, antialias: false, powerPreference: 'high-performance' });
  const r = new WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  skyR.setPixelRatio(phone ? 1 : Math.min(dpr, 1.25)); r.setPixelRatio(dpr); r.setClearColor(0, 0);

  const U = { uA: { value: new Color() }, uB: { value: new Color() }, uC: { value: new Color() }, uStars: { value: 0 }, uNeb: { value: 0 }, uSun: { value: 0 }, uT: { value: 0 }, uY: { value: 0 }, uR: { value: new Vector2(1, 1) } };
  const skyS = new Scene(), skyC = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  skyS.add(new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: SKY, depthTest: false })));

  const scene = new Scene(), cam = new PerspectiveCamera(2 * Math.atan(VH / 2 / CAM) * 180 / Math.PI, 1, .1, 200); cam.position.z = CAM;
  const hemi = new HemisphereLight(0xfff2e0, 0x5a2d8f, 1.9), sun = new DirectionalLight(0xffe2b8, 2.6), back = new DirectionalLight(0xff4fa3, 1.6);
  sun.position.set(-5, 7, 9); back.position.set(7, -3, -4); scene.add(hemi, sun, back);

  // --- launch site
  const ground = new Group(); scene.add(ground);
  const hill = (col, z, amp, base, seed) => { const q = rng(seed), s = new Shape(), W = 46; s.moveTo(-W, -14); const ph = q() * 9; for (let x = -W; x <= W; x += 1) s.lineTo(x, base + Math.sin(x * .21 + ph) * amp + Math.sin(x * .53 + ph * 2) * amp * .4); s.lineTo(W, -14); const m = new Mesh(new ShapeGeometry(s), new MeshBasicMaterial({ color: col })); m.position.z = z; ground.add(m); };
  hill(0xb5386b, -9, 1.1, -3.6, 5); hill(0x742460, -5, .8, -4.4, 11); hill(0x3d154f, -1.6, .35, -5.05, 23);
  const dark = new MeshStandardMaterial({ color: 0x4b2470, roughness: .7 }), hot = new MeshStandardMaterial({ color: 0xff6a4d, roughness: .5 });
  const box = (w, h, d, x, y, z, m = dark) => { const b = new Mesh(new BoxGeometry(w, h, d), m); b.position.set(x, y, z); ground.add(b); return b; };
  box(4.4, .34, 2.4, 0, -5.06, 0); box(3.0, .16, 1.8, 0, -4.82, 0, hot);
  const arms = [];
  for (const sx of [1.75, 2.25]) box(.1, 5, .1, sx, -2.6, -.5, hot);
  for (let i = 0; i < 8; i++) { const b = box(.72, .07, .07, 2, -4.7 + i * .62, -.5, hot); b.rotation.z = i % 2 ? .75 : -.75; }
  for (const y of [-3.4, -2.2]) { const h = new Group(); h.position.set(1.75, y, -.4); const b = new Mesh(new BoxGeometry(1.25, .13, .13), hot); b.position.x = -.62; h.add(b); ground.add(h); arms.push(h); }

  // --- clouds: puffs at fixed heights the rocket climbs past
  const cc = new Color(), o = new Object3D(), q = rng(77), puffs = [];
  for (let i = 0; i < 24; i++) { const side = i % 2 ? 1 : -1, x = side * (2.2 + q() * 8.5), y = 9 + i * 2.35 + q() * 2, z = -7 + q() * 9.5, s = .7 + q() * 1.1; for (let k = 0; k < 5; k++) puffs.push([x + (side < 0 ? -1 : 0) + (k - 2) * .85 * s, y + (k === 2 ? .35 : k % 2 ? .12 : -.05) * s, z + q() * .5, s * (k === 2 ? 1.05 : k % 2 ? .82 : .52)]); }
  const clouds = new InstancedMesh(new IcosahedronGeometry(1, 3), new MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x8f7bd9, emissiveIntensity: .2 }), puffs.length); clouds.frustumCulled = false; scene.add(clouds);
  puffs.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.scale.set(p[3], p[3] * .72, p[3]); o.updateMatrix(); clouds.setMatrixAt(i, o.matrix); clouds.setColorAt(i, cc.set(p[0] < 0 ? 0x5f86f2 : 0xffffff)); }); // left side stays blue so the counter reads over it

  // --- smoke
  const NS = phone ? 90 : 150, smoke = new InstancedMesh(new IcosahedronGeometry(1, 2), new MeshStandardMaterial({ color: 0xfff0e2, roughness: 1, emissive: 0xff8f6b, emissiveIntensity: .25 }), NS); smoke.frustumCulled = false; scene.add(smoke);
  const S = Array.from({ length: NS }, () => ({ l: 0, m: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0 })); let si = 0, acc = 0;
  const emit = (x, y, z, vx, vy, vz, s, m) => Object.assign(S[si = (si + 1) % NS], { l: m, m, x, y, z, vx, vy, vz, s });

  // --- rocket, planets, warp lines, moon
  const rk = buildRocket(); scene.add(rk.g);
  const planets = new Group(); scene.add(planets); let PL = [];
  const warpN = phone ? 160 : 320, wp = new Float32Array(warpN * 6), wr = rng(5), wd = Array.from({ length: warpN }, () => { const a = wr() * 6.283, d = 3.4 + wr() * 13; return [Math.cos(a) * d, Math.sin(a) * d, wr() * 90, 1 + wr() * 3]; });
  const wg = new BufferGeometry(); wg.setAttribute('position', new Float32BufferAttribute(wp, 3)); const wm = new LineBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
  const warp = new LineSegments(wg, wm); warp.frustumCulled = false; scene.add(warp);
  const moon = new Mesh(new SphereGeometry(16, 64, 48), new MeshStandardMaterial({ map: planetTexture(0xc9b8f5, 3, true), roughness: 1 })); scene.add(moon);

  let w = 1, h = 1, asp = 1;
  const px = () => VH / h;
  const cur = { x: 0, y: 0, s: 0, rz: 0, rx: 0, p: 0 }; let first = true;

  return {
    low() { skyR.setPixelRatio(.75); r.setPixelRatio(1); this.size(); },
    size() { w = innerWidth; h = innerHeight; asp = w / h; skyR.setSize(w, h, false); r.setSize(w, h, false); cam.aspect = asp; cam.updateProjectionMatrix(); U.uR.value.set(w, h); },
    planetX: (i, pos) => (i - pos) * Math.max(VH * asp * .62, 7.5),
    setPlanets(list) {
      planets.clear(); PL = list.map((a, i) => {
        const g = new Group(), m = new Mesh(new SphereGeometry(1, 48, 36), new MeshStandardMaterial({ map: planetTexture(a.color, i + 2), roughness: .85 })); g.add(m); g.rotation.z = .28;
        if (a.ring) { const ring = new Mesh(new RingGeometry(1.35, 1.95, 72), new MeshBasicMaterial({ color: 0xffe3a8, side: DoubleSide, transparent: true, opacity: .75 })); ring.rotation.x = 1.25; g.add(ring); }
        planets.add(g); return { g, m, size: a.size };
      });
    },
    burst(n = 26) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; emit(cur.x, cur.y - 1, 0, Math.cos(a) * 3, Math.sin(a) * 3, Math.random() * 2, .3 + Math.random() * .4, .9); } },
    frame(st, t, dt) {
      const k = px(), wx = (x) => (x - w / 2) * k, wy = (y) => (h / 2 - y) * k;
      U.uA.value.copy(st.sky[0]); U.uB.value.copy(st.sky[1]); U.uC.value.copy(st.sky[2]); U.uStars.value = st.stars; U.uNeb.value = st.neb; U.uSun.value = st.sun; U.uT.value = t; U.uY.value = st.depth;
      skyR.render(skyS, skyC);

      ground.visible = st.travel < 16; ground.position.y = -st.travel * .9; for (const a of arms) a.rotation.y = -st.arms * 1.7;
      clouds.visible = st.travel > .2 && st.travel < 74; clouds.position.y = -st.travel;
      hemi.intensity = lerp(1.9, 1.15, st.space); back.intensity = lerp(1.2, 3, st.space);

      // rocket eases toward where the story wants it
      const R = st.rocket, f = first ? 1 : 1 - Math.exp(-dt * R.k); first = false;
      const tx = wx(R.x), ty = wy(R.y), ts = R.h * k / 3.05;
      cur.x = lerp(cur.x, tx, f); cur.y = lerp(cur.y, ty, f); cur.s = lerp(cur.s, ts, f); cur.rz = lerp(cur.rz, R.rz, f); cur.rx = lerp(cur.rx, R.rx, f); cur.p = lerp(cur.p, R.p, 1 - Math.exp(-dt * 7));
      rk.g.visible = cur.s > .02; const sh = R.shake * .05;
      rk.g.position.set(cur.x + (Math.random() - .5) * sh, cur.y + (Math.random() - .5) * sh, R.z || 0); rk.g.scale.setScalar(Math.max(cur.s, .001)); rk.g.rotation.set(cur.rx, 0, cur.rz); rk.body.rotation.y = .3 + Math.sin(t * .5) * .35 + st.travel * .06;
      for (const m of rk.flames) { m.material.uniforms.uT.value = t; m.material.uniforms.uP.value = cur.p; m.scale.set(1, .25 + cur.p * (.85 + Math.sin(t * 31) * .08), 1); m.visible = cur.p > .02; }
      rk.glow.intensity = cur.p * 22;

      // smoke: billows off the pad, then a trail behind the engine
      acc += dt * (st.pad > .02 ? 70 * st.pad : st.trail * 34); const sc = cur.s;
      const ex = cur.x + Math.sin(cur.rz) * 1.7 * sc, ey = cur.y - Math.cos(cur.rz) * 1.7 * sc;
      while (acc > 1) { acc--; if (st.pad > .02) { const d = Math.random() < .5 ? -1 : 1; emit(d * .3, -4.75 - st.travel * .9, .7 + Math.random(), d * (2 + Math.random() * 5.5), .3 + Math.random() * 1.1, Math.random() * 1.5, .3 + Math.random() * .55, 1.7); } else emit(ex, ey, -.2, Math.sin(cur.rz) * 3 + (Math.random() - .5) * .7, -Math.cos(cur.rz) * 3 + (Math.random() - .5) * .7, 0, (.12 + Math.random() * .2) * sc * 1.3, .8); }
      S.forEach((p, i) => { if (p.l > 0) { p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 1 - dt * 1.4; } const a = clamp(p.l / p.m), z = p.l > 0 ? p.s * Math.sin(Math.sqrt(1 - a) * Math.PI * .5 + .35) * Math.min(1, a * 3) * 1.3 : 0; o.position.set(p.x, p.y, p.z); o.scale.setScalar(Math.max(z, .0001)); o.updateMatrix(); smoke.setMatrixAt(i, o.matrix); }); smoke.instanceMatrix.needsUpdate = true;

      planets.visible = st.crew > -.9 && st.crewOn > .001;
      if (planets.visible) PL.forEach((p, i) => { const s = p.size * Math.min(1, asp * 1.25 + .1); p.g.position.set(this.planetX(i, st.crew) + (asp > 1 ? asp * 1.9 : 0), (asp > 1 ? .3 : 1.5) + (1 - st.crewOn) * -13, -1.5); p.g.scale.setScalar(s); p.m.rotation.y = t * .14 + i; });

      wm.opacity = st.warp * .75; warp.visible = st.warp > .01;
      if (warp.visible) { wd.forEach((d, i) => { const z = ((d[2] + st.warpZ * 60 + t * 9) % 90) - 72, j = i * 6; wp[j] = wp[j + 3] = d[0]; wp[j + 1] = wp[j + 4] = d[1]; wp[j + 2] = z; wp[j + 5] = z - d[3] * (1 + st.vel * 5); }); wg.attributes.position.array.set(wp); wg.attributes.position.needsUpdate = true; }

      moon.visible = st.moon > .001; moon.position.set(0, -VH / 2 - 16 + st.moon * 3.1, -3); moon.rotation.y = .4 + st.moon * .25; moon.rotation.x = .5;
      r.render(scene, cam);
    },
  };
}

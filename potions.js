/* ════════════════════════════════════════════════════════════
   물약 효과 : 마을과 3D 문이 함께 쓰는 파일.
   마을의 솥에서 얻은 효과(localStorage 'door.potions'의 wear)를 어느 문에서나 캐릭터에게 입힘.

   쓰는 법 (snow-forest-01.html 참고)
     const kit = makePotionKit(THREE, scene);                      빛 알갱이와 재료 (장면마다 하나)
     const fx  = kit.wear(캐릭터, { audio, yaw, light });          캐릭터마다 하나
     fx.set('LW');  fx.set(null);                                  효과 걸기, 풀기
     fx.update(dt, clock);  kit.update(dt, 화면 높이 배율);          매 프레임
   캐릭터에게 필요한 값 : x, y, z, face, move, root(Group). lift, scale, turn은 여기서 채움
   눈높이 시점이면 inside를 true로 두면 반짝이가 눈앞을 가리지 않음
   ════════════════════════════════════════════════════════════ */
export const TRAIT_COLOR = { L: '#ffd45e', W: '#62c8f5', S: '#ff93b8', D: '#b79bff', M: '#ff9465' };
export const POTION_KEYS = ['LL', 'LW', 'LS', 'LD', 'LM', 'WW', 'WS', 'WD', 'WM', 'SS', 'SD', 'SM', 'DD', 'DM', 'MM'];
// 이 기기에서 지금 걸고 있는 효과
export const wornPotion = () => { try { const k = JSON.parse(localStorage.getItem('door.potions'))?.wear; return POTION_KEYS.includes(k) ? k : null; } catch { return null; } };

export const makePotionKit = (THREE, scene, BITS = 900) => {
let stage = scene; const worn = new Set();               // 지금 그려지는 장면, 만들어 둔 효과들
const col = (hex) => new THREE.Color(hex), V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz).translate(x, y, z);
const merge = (parts) => {                               // 여러 도형을 색을 입혀 하나로 합침 (둥근 음영)
  const pos = [], nor = [], clr = [];
  for (const [geo, color] of parts) { const g = geo.index ? geo.toNonIndexed() : geo.clone(), c = col(color); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) clr.push(c.r, c.g, c.b); geo.dispose(); g.dispose(); }
  const out = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', clr]]) out.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return out;
};
const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const glowTex = paint(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [at, a] of [[0, 1], [.18, .55], [.5, .13], [1, 0]]) r.addColorStop(at, `rgba(255,255,255,${a})`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const glow = (color, size, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size); return s;
};
// 네 갈래 별
const starTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.translate(32, 32); g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 5;
  g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, R = i % 2 ? 4.5 : 27; g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.fill();
  return new THREE.CanvasTexture(c);
})();

/* ───────────── 빛 알갱이 : 김, 연기, 불꽃, 효과가 모두 이 한 묶음을 나눠 씀 ───────────── */
const bits = { i: 0, pos: new Float32Array(BITS * 3).fill(-99), clr: new Float32Array(BITS * 3), size: new Float32Array(BITS), all: Array.from({ length: BITS }, () => ({ t: 1, life: 1, v: [0, 0, 0], c: null, s: 0, g: 0 })) };
const bitMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: { value: 800 }, map: { value: glowTex } },
  vertexShader: 'attribute float size; attribute vec3 clr; uniform float px; varying vec3 c; void main(){ c = clr; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = size * px / -m.z; }',
  fragmentShader: 'uniform sampler2D map; varying vec3 c; void main(){ gl_FragColor = vec4(c * texture2D(map, gl_PointCoord).a, 1.); }',
});
{
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(bits.pos, 3)); g.setAttribute('clr', new THREE.BufferAttribute(bits.clr, 3)); g.setAttribute('size', new THREE.BufferAttribute(bits.size, 1));
  bits.mesh = new THREE.Points(g, bitMat); bits.mesh.frustumCulled = false; bits.mesh.renderOrder = 5; scene.add(bits.mesh);
}
const bit = (x, y, z, vx, vy, vz, color, size = .2, life = 1.2, grav = 0) => {
  const i = bits.i = (bits.i + 1) % BITS, b = bits.all[i]; b.t = 0; b.life = life; b.v[0] = vx; b.v[1] = vy; b.v[2] = vz; b.c = color; b.s = size; b.g = grav; bits.pos.set([x, y, z], i * 3);
};
const burst = (x, y, z, n, power, colors, size = .22, life = 1.3, grav = 2) => {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, h = Math.random() * 2 - 1, r = Math.sqrt(1 - h * h), p = power * (.5 + Math.random() * .5); bit(x, y, z, Math.cos(a) * r * p, h * p, Math.sin(a) * r * p, colors[i % colors.length], size, life * (.6 + Math.random() * .6), grav); }
};
const updateBits = (dt) => {
  bits.all.forEach((b, i) => {
    if (b.t >= 1) return; b.t = Math.min(1, b.t + dt / b.life); const j = i * 3, k = Math.sin(Math.PI * Math.min(1, .25 + b.t * .75)) * 1.1;
    b.v[1] -= b.g * dt; for (let a = 0; a < 3; a++) bits.pos[j + a] += b.v[a] * dt;
    bits.clr.set([b.c.r * k, b.c.g * k, b.c.b * k], j); bits.size[i] = b.t < 1 ? b.s : 0;
  });
  for (const k of ['position', 'clr', 'size']) bits.mesh.geometry.attributes[k].needsUpdate = true;
};
const TINT = Object.fromEntries(Object.entries(TRAIT_COLOR).map(([k, c]) => [k, col(c)]));
const RAINBOW = ['#ff6b6b', '#ffab5c', '#ffe26b', '#7fdc8a', '#69bdf5', '#b48bf2'].map(col);
const plain = (color, o = {}) => new THREE.MeshBasicMaterial({ color, fog: false, ...o });
const starSprite = (color, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color, transparent: true, depthWrite: false, fog: false })); m.scale.setScalar(s); return m; };
const cloudGeo = (w) => merge([[-.42, 0, .26], [-.14, .1, .33], [.2, .08, .3], [.46, -.02, .23], [.02, -.06, .34]].map(([x, y, r], i) => [ball(r * w, x * w, y * w, (i % 2 ? .12 : -.06) * w, 1, .8, 1), '#f7f1ff']), true);
const softMat = () => new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#8a7ab0', emissiveIntensity: .45 });
const printGeo = new THREE.CircleGeometry(.12, 12).rotateX(-Math.PI / 2).scale(.72, 1, 1.45);
let clock = 0;

/* ───────────── 캐릭터 하나에게 효과 입히기 ─────────────
   만드는 함수가 돌려주는 것 : tick(dt) 매 프레임, step(left) 발을 디딜 때.
   size(몸 크기), lift(떠 있는 높이), glide(발을 구르지 않고 미끄러짐), spin(도는 빠르기)은 값만 적으면 부드럽게 바뀜 */
const wear = (me, { audio = null, yaw = () => 0, light = false, onStomp = null } = {}) => {
Object.assign(me, { lift: 0, scale: 1, turn: 0 }); const size = me.root.scale.x;
const base = () => me.y + me.lift, top = () => base() + (me.top ? me.top * me.scale : 1.42 * me.root.scale.y);     // 발밑, 머리 꼭대기 높이
const sfx = {                                             // audio가 없으면(마을 주민) 소리 없이
  get ready() { return !!audio?.ready; }, tone(...a) { audio.tone(...a); }, puff(...a) { audio.puff(...a); },
  pop() { if (this.ready) { this.puff(420, .16, .12, 0, .8); for (let i = 0; i < 4; i++) this.puff(3000 + Math.random() * 2000, .035, .04, .06 + i * .05, 3); } },
  drip(n) { if (this.ready) this.tone([1046.5, 1318.5, 1174.7, 1568, 1318.5, 1760][n % 6], .022, .35); },
  stomp() { if (this.ready) { this.puff(90, 1, .3, 0, .8); this.tone(58, .4, .28); } },
  melody(n) { if (this.ready) { const f = [523.3, 587.3, 659.3, 784, 880, 784, 659.3, 587.3, 523.3, 659.3, 784, 1046.5, 880, 784, 659.3, 784][n % 16]; this.tone(f, .1, .9); this.tone(f * 2, .025, .5); } },
  musicbox(n) { if (this.ready) { const f = [1046.5, 1318.5, 1568, 1318.5, 1174.7, 1396.9, 1760, 1396.9, 987.8, 1174.7, 1568, 1174.7, 1046.5, 1318.5, 1568, 2093][n % 16]; this.tone(f, .035, .8); this.tone(f * 3, .006, .25); } },
  shrink() { if (this.ready) [1046.5, 880, 784, 659.3, 1318.5, 1760].forEach((f, i) => this.tone(f, .06, .25, i * .08)); },
};
const behind = (p, dt, back, y, lag = 3) => {              // 뒤에서 부드럽게 따라오기
  const k = Math.min(1, dt * lag); p.x += (me.x - Math.sin(me.face) * back - p.x) * k; p.z += (me.z - Math.cos(me.face) * back - p.z) * k; p.y += (y - p.y) * k;
};
const EFFECTS = {
  LL: () => ({ aura: 9, tick(dt) { if (Math.random() < dt * 34) { const a = Math.random() * 6.3, r = (me.inside ? 1.5 : .3) + Math.random() * .5; bit(me.x + Math.cos(a) * r, base() + Math.random() * 1.4, me.z + Math.sin(a) * r, -Math.sin(a) * .4, .25, Math.cos(a) * .4, TINT.L, .16, 1.8); } } }),
  LW: (add) => {
    const g = add(new THREE.Group()); RAINBOW.forEach((c, i) => g.add(new THREE.Mesh(new THREE.TorusGeometry(1.42 - i * .1, .052, 8, 40, Math.PI), plain(c, { transparent: true, opacity: .85 }))));
    const puffs = new THREE.Mesh(merge([-1, 1].flatMap((k) => [-.16, .1, .3].map((x, i) => [ball(.2 + (i === 1 ? .07 : 0), k * (1.17 + x * .8), .02, 0), '#fff']))), softMat()); g.add(puffs); g.position.set(me.x, me.y, me.z);
    return { tick(dt) { behind(g.position, dt, .75, base() + .15 + Math.sin(clock * 1.6) * .06); g.rotation.y += wrap(me.face - g.rotation.y) * Math.min(1, dt * 4); if (Math.random() < dt * 6) bit(g.position.x + (Math.random() - .5) * 2.4, me.y + .4 + Math.random() * 1.2, g.position.z, 0, .2, 0, RAINBOW[Math.floor(Math.random() * 6)], .12, 1.2); } };
  },
  LS: () => { let t = .2; return { tick(dt) { if ((t -= dt) > 0) return; t = .75 + Math.random() * .7; const c = RAINBOW[Math.floor(Math.random() * 6)]; burst(me.x + (Math.random() - .5) * 1.5, top() + .65 + Math.random() * .6, me.z + (Math.random() - .5) * 1.1, 26, 1.9, [c, TINT.L, c], .2, 1, 1.6); sfx.pop(); } }; },
  LD: (add) => {
    const s = Array.from({ length: 8 }, (_, i) => add(starSprite(i % 2 ? '#ffe89a' : '#cdbcff', .3)));
    return { tick() { s.forEach((m, i) => { const a = clock * 1.3 + i * Math.PI / 4, k = me.root.scale.x; m.position.set(me.x + Math.cos(a) * .72 * k, top() + .02 + Math.sin(clock * 2 + i * 1.7) * .12, me.z + Math.sin(a) * .72 * k); m.scale.setScalar(.26 + Math.sin(clock * 4 + i * 2) * .07); }); } };
  },
  LM: (add) => {
    const list = Array.from({ length: 26 }, () => { const g = add(new THREE.Group()), m = new THREE.Mesh(printGeo, plain('#fff1b0', { transparent: true, opacity: 0, depthWrite: false })), h = glow(TINT.L, .75, 0); h.position.y = .08; g.add(m, h); g.userData.t = 1; return g; }); let n = 0;
    return { step(left) { const g = list[n = (n + 1) % list.length], k = left ? .12 : -.12; g.position.set(me.x + Math.cos(me.face) * k, me.y + .035, me.z - Math.sin(me.face) * k); g.rotation.y = me.face; g.userData.t = 0; for (let i = 0; i < 5; i++) bit(g.position.x, me.y + .1, g.position.z, (Math.random() - .5) * .7, .6 + Math.random() * .6, (Math.random() - .5) * .7, TINT.L, .13, 1, .6); },
      tick(dt) { for (const g of list) { g.userData.t = Math.min(1, g.userData.t + dt / 9); const k = 1 - g.userData.t; g.children[0].material.opacity = k; g.children[1].material.opacity = k * (.75 + Math.sin(clock * 5 + g.position.x * 9) * .2); } } };
  },
  WW: (add) => {
    const m = add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 22), new THREE.MeshPhongMaterial({ color: '#8fdcff', specular: '#fff', shininess: 120, emissive: '#2a7fb0', emissiveIntensity: .35, transparent: true, opacity: .26, depthWrite: false }))), h = add(glow('#fff', .5, .8));
    return { lift: 1, glide: 1, tick(dt) { const w = Math.sin(clock * 3) * .035, y = base() + .66; m.position.set(me.x, y, me.z); m.scale.set(1 + w, 1 - w, 1 + w); h.position.set(me.x - Math.cos(yaw()) * .45 + Math.sin(yaw()) * .7, y + .5, me.z + Math.sin(yaw()) * .45 + Math.cos(yaw()) * .7); if (Math.random() < dt * 5) bit(me.x + (Math.random() - .5) * 1.2, y - .9, me.z + (Math.random() - .5) * 1.2, 0, -.1, 0, TINT.W, .16, 1, 1); } };
  },
  WS: (add) => {
    const m = add(new THREE.Mesh(cloudGeo(.85), new THREE.MeshLambertMaterial({ vertexColors: true, color: '#b9c6e6', emissive: '#5a6a96', emissiveIntensity: .35 }))); m.position.set(me.x, me.y + 3, me.z); let t = 0, n = 0;
    return { tick(dt) { behind(m.position, dt, .05, top() + .62 + Math.sin(clock * 1.7) * .05, 4); m.rotation.y = yaw(); if (Math.random() < dt * 40) bit(m.position.x + (Math.random() - .5) * .85, m.position.y - .15, m.position.z + (Math.random() - .5) * .45, 0, -1.6, 0, TINT.W, .11, .75, 5); if ((t -= dt) < 0) { t = .28 + (n % 3 === 2 ? .28 : 0); sfx.drip(n++); } } };
  },
  WD: (add) => {
    const f = Array.from({ length: 6 }, (_, i) => { const c = ['#ff9a5c', '#62c8f5', '#ffd45e', '#ff93b8', '#7fe0b0', '#b79bff'][i], g = add(new THREE.Group()); g.add(new THREE.Mesh(merge([[ball(.13, 0, 0, 0, .55, .85, 1.5), c], [new THREE.ConeGeometry(.12, .2, 4).rotateX(Math.PI / 2).scale(.3, 1, 1).translate(0, 0, -.26), c], [ball(.022, .062, .03, .11), '#1c1420'], [ball(.022, -.062, .03, .11), '#1c1420']], true), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: c, emissiveIntensity: .3 }))); g.position.set(me.x, me.y + 1, me.z); return g; });
    return { tick(dt) { f.forEach((g, i) => { const a = clock * (.8 + i * .06) + i * 1.05, r = .95 + (i % 3) * .2, x = me.x - Math.sin(me.face) * .3 * me.move * i + Math.cos(a) * r, z = me.z - Math.cos(me.face) * .3 * me.move * i + Math.sin(a) * r, y = base() + .55 + (i % 3) * .38 + Math.sin(clock * 2 + i) * .1, dx = x - g.position.x, dz = z - g.position.z, k = Math.min(1, dt * 3.2); g.position.x += dx * k; g.position.z += dz * k; g.position.y += (y - g.position.y) * k; g.rotation.y = Math.atan2(dx, dz) + Math.sin(clock * 11 + i * 2) * .25; if (Math.random() < dt * .8) bit(g.position.x, g.position.y + .1, g.position.z, 0, .5, 0, TINT.W, .1, 1.2); }); } };
  },
  WM: (add) => {
    const geo = ['#ff93b8', '#ffd45e', '#fff', '#b79bff'].map((c) => merge([[new THREE.CylinderGeometry(.013, .016, .26, 5).translate(0, .13, 0), '#6fa35a'], [ball(.05, .06, .09, 0, 1.4, .35, .7), '#7fb868'], ...[0, 1, 2, 3, 4].map((i) => [ball(.052, Math.cos(i * 1.257) * .06, .28, Math.sin(i * 1.257) * .06, 1, .45, 1), c]), [ball(.035, 0, .295, 0), c === '#ffd45e' ? '#c9703a' : '#ffc84a']], true)), mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#fff', emissiveIntensity: .06 });
    const list = Array.from({ length: 48 }, (_, i) => { const m = add(new THREE.Mesh(geo[i % 4], mat)); m.scale.setScalar(0); m.userData.t = 99; return m; }); let n = 0;
    const sow = (r) => { const m = list[n = (n + 1) % list.length], a = Math.random() * 6.3; m.position.set(me.x + Math.cos(a) * r, me.y, me.z + Math.sin(a) * r); m.rotation.set((Math.random() - .5) * .4, a, 0); m.userData.t = 0; }; for (let i = 0; i < 10; i++) sow(.5 + Math.random() * .4);
    return { step() { sow(.16); sow(.3); }, tick(dt) { for (const m of list) { const t = m.userData.t += dt; m.scale.setScalar(t > 13 ? 0 : (smooth(0, .5, t) * (1 + Math.sin(Math.min(1, t / .8) * Math.PI) * .35)) * (1 - smooth(11, 13, t)) * 1.25); } } };
  },
  SS: () => ({ size: 1.85, step() { sfx.stomp(); onStomp?.(); for (let i = 0; i < 10; i++) { const a = i * .63; bit(me.x, me.y + .1, me.z, Math.cos(a) * 1.6, .35, Math.sin(a) * 1.6, TINT.S, .22, .7, .6); } }, tick() {} }),
  SD: (add) => {
    const tex = paint(64, 64, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(22, 48, 11, 8, -.4, 0, 7); g.fill(); g.fillRect(29, 10, 5, 38); g.beginPath(); g.moveTo(32, 10); g.quadraticCurveTo(52, 18, 46, 34); g.quadraticCurveTo(46, 22, 32, 21); g.fill(); });
    const list = Array.from({ length: 14 }, () => { const m = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, fog: false }))); m.userData = { t: 1, x: 0 }; return m; }); let n = 0;
    const note = () => { const m = list[n % list.length]; m.material.color.copy(RAINBOW[n % 6]); m.userData.t = 0; m.position.set(me.x, top() - .15, me.z); m.userData.x = (n % 2 ? 1 : -1) * .35; sfx.melody(n++); };
    return { step: note, start: note, end() { tex.dispose(); }, tick(dt) { for (const m of list) { const u = m.userData; if (u.t >= 1) continue; u.t = Math.min(1, u.t + dt / 2.2); m.position.y += dt * .55; m.position.x += u.x * dt * Math.cos(clock * 3); m.scale.setScalar(.42 * smooth(0, .1, u.t)); m.material.opacity = 1 - smooth(.55, 1, u.t); } } };
  },
  SM: () => { let t = 0, n = 0; return { spin: 2.6, tick(dt) { if ((t -= dt) < 0) { t = .3; sfx.musicbox(n++); bit(me.x + Math.sin(clock * 2.6) * .5, top() - .3, me.z + Math.cos(clock * 2.6) * .5, 0, .7, 0, n % 2 ? TINT.S : TINT.M, .26, 1.4); } } }; },
  DD: (add) => { const m = add(new THREE.Mesh(cloudGeo(1.25), softMat())); m.position.set(me.x, me.y, me.z); return { lift: 1.25, glide: 1, seat: 1, tick(dt) { m.position.set(me.x, base() + .02, me.z); m.rotation.y = me.face; if (Math.random() < dt * 7) bit(me.x + (Math.random() - .5) * 1.1, base(), me.z + (Math.random() - .5) * .8, 0, -.35, 0, TINT.D, .24, 1.3); } }; },
  DM: () => ({ size: .36, start() { sfx.shrink(); }, tick(dt) { if (Math.random() < dt * 5) bit(me.x + (Math.random() - .5) * .4, me.y + .1 + Math.random() * .4, me.z + (Math.random() - .5) * .4, 0, .3, 0, TINT.D, .09, 1); } }),
  MM: (add) => {
    const g = add(new THREE.Group()), dark = '#4a3a5c', m = new THREE.Mesh(merge([[ball(.3, 0, .5, 0, 1, 1.05, .95), '#fff'], [new THREE.CylinderGeometry(.3, .36, .36, 18).translate(0, .3, 0), '#fff'], ...[0, 1, 2, 3, 4, 5].map((i) => [ball(.115, Math.cos(i * 1.047) * .25, .13, Math.sin(i * 1.047) * .25), '#fff']), [ball(.04, -.1, .54, .275, .9, 1.4, .5), dark], [ball(.04, .1, .54, .275, .9, 1.4, .5), dark], [ball(.03, 0, .43, .29, 1.2, .9, .5), dark], [ball(.045, -.19, .45, .235, 1.1, .7, .4), '#ffb3a1'], [ball(.045, .19, .45, .235, 1.1, .7, .4), '#ffb3a1'], [ball(.075, -.32, .34, .1), '#fff'], [ball(.075, .32, .34, .1), '#fff']], true), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#cbb8ff', emissiveIntensity: .3 }));
    const bow = new THREE.Mesh(merge([[new THREE.ConeGeometry(.075, .13, 8).rotateZ(-1.57).translate(-.06, .83, .04), '#ff9465'], [new THREE.ConeGeometry(.075, .13, 8).rotateZ(1.57).translate(.06, .83, .04), '#ff9465']], true), new THREE.MeshLambertMaterial({ vertexColors: true })); g.add(m, bow, glow('#cbb8ff', 1.8, .3)); g.children[2].position.y = .45; g.position.set(me.x - 1, me.y, me.z);
    return { tick(dt) { const p = g.position, k = Math.min(1, dt * 2.2), s = me.face - 1; p.x += (me.x - Math.sin(s) * 1.05 - p.x) * k; p.z += (me.z - Math.cos(s) * 1.05 - p.z) * k; p.y = base() + .3 + Math.sin(clock * 2.2) * .13; g.rotation.y += wrap((me.move > .3 ? me.face : Math.atan2(me.x - p.x, me.z - p.z) + .9 * Math.sin(clock * .6)) - g.rotation.y) * Math.min(1, dt * 4); g.rotation.z = Math.sin(clock * 1.7) * .1; } };
  },
};
const aura = light ? new THREE.PointLight(TINT.L, 0, 7, 1.6) : null; if (aura) scene.add(aura);
const fx = { key: null, now: null, group: null, aura }; worn.add(fx);
const clear = () => {
  if (!fx.group) return; fx.now.end?.(); fx.group.removeFromParent();
  fx.group.traverse((o) => { if (!o.isSprite && o.geometry !== printGeo) o.geometry?.dispose(); o.material?.dispose(); }); fx.key = fx.now = fx.group = null;
};
return {
  get key() { return fx.key; }, get now() { return fx.now; },
  set(key) { clear(); if (!EFFECTS[key]) return; fx.key = key; fx.group = new THREE.Group(); stage.add(fx.group); fx.now = EFFECTS[key]((o) => { fx.group.add(o); return o; }); fx.now.start?.(); },
  show(on) { if (fx.group) fx.group.visible = on; },
  update(dt, now) {
    clock = now; const e = fx.now || {}, k = Math.min(1, dt * 3); e.tick?.(dt);
    me.lift += ((e.lift ? e.lift + Math.sin(clock * 1.7) * .1 : 0) - me.lift) * k; me.scale += ((e.size || 1) - me.scale) * k; me.root.scale.setScalar(size * me.scale);
    me.turn = e.spin ? me.turn + dt * e.spin * (1 - me.move * .4) : me.turn + wrap(-me.turn) * k; if (aura) { aura.intensity += ((e.aura || 0) - aura.intensity) * k; aura.position.set(me.x, base() + 1, me.z); }
  },
};
};
return { bit, burst, TINT, starSprite, starTex, wear, px: bitMat.uniforms.px,
  // 캐릭터가 다른 장면(집 안 등)으로 옮겨 갈 때 효과도 함께 옮김
  home(to) { if (stage === to) return; stage = to; to.add(bits.mesh); for (const fx of worn) { if (fx.group) to.add(fx.group); if (fx.aura) to.add(fx.aura); } },
   update(dt, px) { if (px) bitMat.uniforms.px.value = px; updateBits(dt); }, dispose() { glowTex.dispose(); starTex.dispose(); } };
};

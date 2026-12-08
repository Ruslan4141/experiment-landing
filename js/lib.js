// Shared helpers for all chapters. World coordinates are math coordinates: z is up.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

export const PALETTE = {
  curve: 0xffd166,
  accent: 0x4cc9f0,
  accent2: 0xf72585,
  positive: 0x3ddc97,
  negative: 0xff5d73,
  white: 0xf5f7ff,
  axis: 0x8a93b8,
  field: 0xff9f43,
};

// ---------- colour maps ----------
const SEQ = [ // deep blue -> teal -> yellow
  [0.10, 0.12, 0.45], [0.13, 0.35, 0.72], [0.15, 0.62, 0.78], [0.30, 0.80, 0.62], [0.72, 0.88, 0.35], [1.0, 0.85, 0.30],
];
export function seqColor(t, out = new THREE.Color()) {
  t = Math.min(1, Math.max(0, t));
  const s = t * (SEQ.length - 1); const i = Math.min(SEQ.length - 2, Math.floor(s)); const f = s - i;
  const a = SEQ[i], b = SEQ[i + 1];
  return out.setRGB(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, THREE.SRGBColorSpace);
}
// diverging: negative -> red/pink, 0 -> pale, positive -> blue/cyan
export function divColor(t, out = new THREE.Color()) {
  t = Math.min(1, Math.max(-1, t));
  const neg = [1.0, 0.36, 0.45], mid = [0.92, 0.92, 0.98], pos = [0.20, 0.72, 1.0];
  const a = mid, b = t < 0 ? neg : pos, f = Math.abs(t);
  return out.setRGB(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, THREE.SRGBColorSpace);
}

// ---------- labels ----------
export function label(text, pos, cls = '') {
  const el = document.createElement('div');
  el.className = 'lbl ' + cls;
  el.innerHTML = text;
  const obj = new CSS2DObject(el);
  obj.position.copy(pos);
  return obj;
}

// ---------- axes ----------
export function axes({ x = [-3, 3], y = [-3, 3], z = [-0.5, 3], labels = true, ticks = true } = {}) {
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: PALETTE.axis, transparent: true, opacity: 0.85 });
  const coneGeo = new THREE.ConeGeometry(0.045, 0.16, 12);
  const coneMat = new THREE.MeshBasicMaterial({ color: PALETTE.axis });
  const defs = [
    ['x', x, new THREE.Vector3(1, 0, 0)],
    ['y', y, new THREE.Vector3(0, 1, 0)],
    ['z', z, new THREE.Vector3(0, 0, 1)],
  ];
  for (const [name, r, d] of defs) {
    if (!r) continue;
    const geo = new THREE.BufferGeometry().setFromPoints([d.clone().multiplyScalar(r[0]), d.clone().multiplyScalar(r[1])]);
    g.add(new THREE.Line(geo, mat));
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.copy(d).multiplyScalar(r[1]);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    g.add(cone);
    if (labels) g.add(label(name, d.clone().multiplyScalar(r[1] + 0.25), 'axis'));
    if (ticks) {
      const pts = [];
      for (let k = Math.ceil(r[0]); k <= Math.floor(r[1] - 0.2); k++) {
        if (k === 0) continue;
        const p = d.clone().multiplyScalar(k);
        const off = name === 'z' ? new THREE.Vector3(0.06, 0, 0) : new THREE.Vector3(0, 0, 0.06);
        pts.push(p.clone().sub(off), p.clone().add(off));
        if (labels) g.add(label(String(k), p.clone().add(name === 'z' ? new THREE.Vector3(-0.18, 0, 0) : new THREE.Vector3(0, 0, -0.2)), 'tick'));
      }
      if (pts.length) g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat));
    }
  }
  return g;
}

export function floorGrid(size = 8, divisions = 16, z = 0) {
  const grid = new THREE.GridHelper(size, divisions, 0x2c3566, 0x1c2347);
  grid.rotation.x = Math.PI / 2;
  grid.position.z = z - 0.002;
  grid.material.transparent = true;
  grid.material.opacity = 0.7;
  return grid;
}

// ---------- geometry ----------
// Parametric surface: fn(u, v, target:Vector3) with u,v in [0,1]
export function paramSurface(fn, nu, nv) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const p = new THREE.Vector3();
  let k = 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    fn(i / nu, j / nv, p);
    pos[3 * k] = p.x; pos[3 * k + 1] = p.y; pos[3 * k + 2] = p.z;
    uv[2 * k] = i / nu; uv[2 * k + 1] = j / nv; k++;
  }
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// colour every vertex with fn(position) -> THREE.Color
export function colorVertices(geo, fn) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    fn(p, c, i);
    col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// Wireframe lines along parameter grid lines of a parametric surface
export function paramGridLines(fn, nu, nv, samples = 40, color = 0xffffff, opacity = 0.35) {
  const pts = [];
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) for (let s = 0; s < samples; s++) {
    fn(i / nu, s / samples, p); fn(i / nu, (s + 1) / samples, q); pts.push(p.clone(), q.clone());
  }
  for (let j = 0; j <= nv; j++) for (let s = 0; s < samples; s++) {
    fn(s / samples, j / nv, p); fn((s + 1) / samples, j / nv, q); pts.push(p.clone(), q.clone());
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}

export function tube(points, radius = 0.03, color = PALETTE.curve, closed = false, segs) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, segs || Math.max(64, points.length * 2), radius, 10, closed);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.4 }));
}

export function sampleCurve(fn, a, b, n = 200) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(fn(a + (b - a) * i / n));
  return pts;
}

// ---------- arrows ----------
// Instanced arrows: shaft cylinder + cone head, each arrow (origin, vector, color)
export class ArrowSet {
  constructor(max, { shaft = 0.018, head = 0.055, headLen = 0.14, color = PALETTE.field, opacity = 1 } = {}) {
    this.max = max; this.headLen = headLen;
    const sg = new THREE.CylinderGeometry(shaft, shaft, 1, 8); sg.translate(0, 0.5, 0);
    const hg = new THREE.ConeGeometry(head, 1, 12); hg.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, transparent: opacity < 1, opacity, emissive: 0x111111 });
    this.shafts = new THREE.InstancedMesh(sg, mat, max);
    this.heads = new THREE.InstancedMesh(hg, mat, max);
    this.group = new THREE.Group(); this.group.add(this.shafts, this.heads);
    this.defaultColor = new THREE.Color(color);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._d = new THREE.Vector3(); this._p = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this.count = 0;
    for (const m of [this.shafts, this.heads]) { m.count = 0; m.frustumCulled = false; }
  }
  begin() { this.count = 0; }
  add(origin, vec, color) {
    if (this.count >= this.max) return;
    const i = this.count++;
    const len = vec.length();
    if (len < 1e-6) { this._m.makeScale(0, 0, 0); this.shafts.setMatrixAt(i, this._m); this.heads.setMatrixAt(i, this._m); }
    else {
      this._d.copy(vec).divideScalar(len);
      this._q.setFromUnitVectors(this._up, this._d);
      const hl = Math.min(this.headLen, len * 0.45);
      const hs = Math.min(1, len / (this.headLen * 2.2)) ;
      this._s.set(1, Math.max(1e-4, len - hl), 1);
      this._m.compose(origin, this._q, this._s); this.shafts.setMatrixAt(i, this._m);
      this._p.copy(origin).addScaledVector(this._d, len - hl);
      this._s.set(Math.max(0.35, hs), hl, Math.max(0.35, hs));
      this._m.compose(this._p, this._q, this._s); this.heads.setMatrixAt(i, this._m);
    }
    const c = color || this.defaultColor;
    this.shafts.setColorAt(i, c); this.heads.setColorAt(i, c);
  }
  end() {
    for (const m of [this.shafts, this.heads]) {
      m.count = this.count; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

// ---------- particles advected by a field ----------
export class FlowParticles {
  // field(p:Vector3, out:Vector3); spawn(out:Vector3)
  constructor(count, field, spawn, { size = 0.06, color = 0xffffff, life = [2, 5], speed = 1 } = {}) {
    this.n = count; this.field = field; this.spawn = spawn; this.lifeRange = life; this.speed = speed;
    this.pos = new Float32Array(count * 3); this.age = new Float32Array(count); this.life = new Float32Array(count);
    this.alpha = new Float32Array(count);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uSize: { value: size * 300 } },
      vertexShader: `attribute float alpha; varying float vA; uniform float uSize;
        void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize / -mv.z; }`,
      fragmentShader: `uniform vec3 uColor; varying float vA;
        void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if(d>0.5) discard; float a = smoothstep(0.5,0.1,d)*vA; gl_FragColor = vec4(uColor, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this._p = new THREE.Vector3(); this._v = new THREE.Vector3();
    for (let i = 0; i < count; i++) this.respawn(i, Math.random());
  }
  respawn(i, ageFrac = 0) {
    this.spawn(this._p);
    this.pos[3 * i] = this._p.x; this.pos[3 * i + 1] = this._p.y; this.pos[3 * i + 2] = this._p.z;
    const [a, b] = this.lifeRange;
    this.life[i] = a + Math.random() * (b - a); this.age[i] = ageFrac * this.life[i];
  }
  update(dt) {
    dt = Math.min(dt, 0.05);
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] > this.life[i]) { this.respawn(i); continue; }
      this._p.set(this.pos[3 * i], this.pos[3 * i + 1], this.pos[3 * i + 2]);
      // midpoint step
      this.field(this._p, this._v);
      const mx = this._p.x + this._v.x * dt * 0.5 * this.speed, my = this._p.y + this._v.y * dt * 0.5 * this.speed, mz = this._p.z + this._v.z * dt * 0.5 * this.speed;
      this._p.set(mx, my, mz); this.field(this._p, this._v);
      this.pos[3 * i] += this._v.x * dt * this.speed; this.pos[3 * i + 1] += this._v.y * dt * this.speed; this.pos[3 * i + 2] += this._v.z * dt * this.speed;
      const t = this.age[i] / this.life[i];
      this.alpha[i] = Math.min(1, t * 6) * Math.min(1, (1 - t) * 4);
      if (!isFinite(this.pos[3 * i]) || Math.abs(this.pos[3 * i]) > 20 || Math.abs(this.pos[3 * i + 1]) > 20 || Math.abs(this.pos[3 * i + 2]) > 20) this.respawn(i);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.alpha.needsUpdate = true;
  }
}

// ---------- numerics ----------
export function simpson(f, a, b, n = 2000) {
  if (n % 2) n++;
  const h = (b - a) / n; let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return s * h / 3;
}

export const fmt = (x, d = 4) => {
  if (!isFinite(x)) return '—';
  const v = Math.abs(x) < 1e-12 ? 0 : x;
  return v.toFixed(d);
};

export function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    if (o.isCSS2DObject && o.element && o.element.parentNode) o.element.parentNode.removeChild(o.element);
  });
}

// Smooth approach helper for animated values
export function approach(cur, target, dt, rate = 8) {
  return cur + (target - cur) * (1 - Math.exp(-rate * dt));
}

export function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05, ...opts });
}

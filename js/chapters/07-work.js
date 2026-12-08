import * as THREE from 'three';
import { axes, floorGrid, fmt, label, PALETTE, ArrowSet, divColor } from '../lib.js';

const PA = new THREE.Vector3(-2, -1.2, 0.4), PB = new THREE.Vector3(1.8, 1.4, 2.2);
const CURVES = {
  straight: { r: (s, o) => o.lerpVectors(PA, PB, s) },
  arch: { r: (s, o) => o.lerpVectors(PA, PB, s).add(new THREE.Vector3(1.1 * Math.sin(Math.PI * s), -1.3 * Math.sin(2 * Math.PI * s), 1.1 * Math.sin(Math.PI * s))) },
  loop: { r: (s, o) => o.set(1.8 * Math.cos(2 * Math.PI * s), 1.8 * Math.sin(2 * Math.PI * s), 1.3 + 0.6 * Math.sin(4 * Math.PI * s)) },
};
const FIELDS = {
  swirl: { F: (p, o) => o.set(-p.y * 0.6, p.x * 0.6, 0.25), phi: null },
  gradient: { F: (p, o) => o.set(p.y * 0.5, p.x * 0.5, 0.6 * p.z), phi: (p) => 0.5 * p.x * p.y + 0.3 * p.z * p.z },
  shear: { F: (p, o) => o.set(0.5 * p.z, 0, -0.5 * p.x), phi: null },
};

class ParamCurve extends THREE.Curve {
  constructor(r) { super(); this.r = r; }
  getPoint(t, o = new THREE.Vector3()) { return this.r(t, o); }
}

export default {
  id: 'work',
  short: 'Work',
  title: 'Line integrals of vector fields: work',
  kicker: 'Vector calculus',
  intro: `<p>Now the thing we integrate along a curve is a <em>vector field</em> \\(\\mathbf F\\), say a force. At each point only the part of \\(\\mathbf F\\) along the direction of motion \\(\\mathbf T\\) does work.</p>
<p>The curve is coloured by \\(\\mathbf F\\cdot\\mathbf T\\): blue where the field pushes you along, red where it pushes back. Adding up \\(\\mathbf F\\cdot d\\mathbf r\\) gives the total work.</p>`,
  formula: 'W=\\int_C \\mathbf F\\cdot d\\mathbf r=\\int_a^b \\mathbf F(\\mathbf r(t))\\cdot\\mathbf r\'(t)\\,dt',
  tip: 'Choose the gradient field and compare the straight path with the arch. Same endpoints, same work: the field is conservative, so \\(W=\\varphi(B)-\\varphi(A)\\).',
  camera: { pos: [6.5, -7, 5.2], target: [0, 0, 1.2] },
  controls: [
    { key: 's', type: 'range', label: 'Position along curve', min: 0, max: 1, step: 0.002, value: 0, format: (v) => Math.round(v * 100) + '%', play: { duration: 7, mode: 'loop', auto: true } },
    { key: 'curve', type: 'select', label: 'Path \\(C\\)', options: [['straight', 'Straight A→B'], ['arch', 'Arch A→B'], ['loop', 'Closed loop']], value: 'arch' },
    { key: 'field', type: 'select', label: 'Field \\(\\mathbf F\\)', options: [['swirl', 'Swirl'], ['gradient', 'Gradient'], ['shear', 'Shear']], value: 'swirl' },
    { key: 'grid', type: 'toggle', label: 'Show field everywhere', value: true },
  ],
  build({ root, params }) {
    root.add(axes({ x: [-3, 3], y: [-3, 3], z: [-0.2, 3.4] }));
    root.add(floorGrid(8, 16));
    const N = 600;
    const fieldArrows = new ArrowSet(400, { shaft: 0.012, head: 0.04, headLen: 0.1, opacity: 0.55 });
    root.add(fieldArrows.group);
    const live = new ArrowSet(3, { shaft: 0.028, head: 0.08, headLen: 0.2 });
    root.add(live.group);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    root.add(bead);
    const lblF = label('F', new THREE.Vector3(), 'gold'), lblT = label('T', new THREE.Vector3());
    root.add(lblF, lblT);
    let curveMesh, ends = [], cum = new Float64Array(N + 1), pts = [], dots = new Float64Array(N + 1);
    const tmp = new THREE.Vector3(), F = new THREE.Vector3(), T = new THREE.Vector3(), c = new THREE.Color();

    function rebuild() {
      if (curveMesh) { root.remove(curveMesh); curveMesh.geometry.dispose(); }
      ends.forEach((e) => root.remove(e)); ends = [];
      const r = CURVES[params.curve].r, fld = FIELDS[params.field].F;
      pts = []; for (let i = 0; i <= N; i++) pts.push(r(i / N, new THREE.Vector3()));
      cum[0] = 0; let maxDot = 1e-6;
      for (let i = 0; i <= N; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)];
        T.subVectors(b, a).normalize(); fld(pts[i], F); dots[i] = F.dot(T); maxDot = Math.max(maxDot, Math.abs(dots[i]));
        if (i > 0) { tmp.addVectors(pts[i], pts[i - 1]).multiplyScalar(0.5); fld(tmp, F); cum[i] = cum[i - 1] + F.dot(T.subVectors(pts[i], pts[i - 1])); }
      }
      const geo = new THREE.TubeGeometry(new ParamCurve(r), N, 0.05, 10, params.curve === 'loop');
      const col = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i <= N; i++) { divColor(dots[i] / maxDot, c); for (let j = 0; j <= 10; j++) col.set([c.r, c.g, c.b], 3 * (i * 11 + j)); }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      curveMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0x222222 }));
      root.add(curveMesh);
      if (params.curve !== 'loop') {
        for (const [p, n] of [[PA, 'A'], [PB, 'B']]) { const l = label(n, p.clone().add(new THREE.Vector3(0, 0, 0.3)), 'tag'); ends.push(l); root.add(l); }
      }
      // field lattice
      fieldArrows.begin();
      for (let x = -2.5; x <= 2.51; x += 0.833) for (let y = -2.5; y <= 2.51; y += 0.833) for (let z = 0.25; z <= 3.3; z += 0.75) {
        tmp.set(x, y, z); fld(tmp, F); const m = F.length();
        fieldArrows.add(tmp, F.clone().multiplyScalar(0.42 / Math.max(0.6, Math.sqrt(m)) ), new THREE.Color(PALETTE.field));
      }
      fieldArrows.end();
      fieldArrows.group.visible = params.grid;
      place();
    }

    function place() {
      const s = params.s, i = Math.min(N, Math.round(s * N));
      const p = pts[i]; bead.position.copy(p);
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)];
      T.subVectors(b, a).normalize(); FIELDS[params.field].F(p, F);
      const proj = T.clone().multiplyScalar(F.dot(T));
      live.begin();
      live.add(p, F.clone().multiplyScalar(0.8), new THREE.Color(PALETTE.field));
      live.add(p, T.clone().multiplyScalar(0.9), new THREE.Color(0xffffff));
      live.add(p, proj.multiplyScalar(0.8), new THREE.Color(F.dot(T) >= 0 ? 0x3ddc97 : 0xff5d73));
      live.end();
      lblF.position.copy(p).addScaledVector(F, 0.8).add(new THREE.Vector3(0, 0, 0.15));
      lblT.position.copy(p).addScaledVector(T, 1.05);
    }

    rebuild();
    return {
      onChange(key) { if (key === 's') place(); else if (key === 'grid') fieldArrows.group.visible = params.grid; else rebuild(); },
      readouts() {
        const i = Math.min(N, Math.round(params.s * N));
        const fl = FIELDS[params.field];
        const rows = [
          ['\\(\\mathbf F\\cdot\\mathbf T\\) here', fmt(dots[i], 3), dots[i] >= 0 ? 'good' : ''],
          ['Work so far', fmt(cum[i], 4), 'hi'],
          ['Total \\(\\int_C \\mathbf F\\cdot d\\mathbf r\\)', fmt(cum[N], 4), 'cyan'],
        ];
        if (fl.phi && params.curve !== 'loop') rows.push(['\\(\\varphi(B)-\\varphi(A)\\)', fmt(fl.phi(PB) - fl.phi(PA), 4), 'good']);
        return rows;
      },
    };
  },
};

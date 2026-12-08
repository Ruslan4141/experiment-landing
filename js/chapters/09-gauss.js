import * as THREE from 'three';
import { axes, floorGrid, fmt, label, divColor, FlowParticles } from '../lib.js';

const ZC = 1.6;
const CONFIGS = {
  single: [{ q: 2, p: [0, 0] }],
  dipole: [{ q: 1.5, p: [-1.1, 0] }, { q: -1.5, p: [1.1, 0] }],
  trio: [{ q: 2, p: [-1.3, -0.5] }, { q: 1, p: [0.2, 1.3] }, { q: -1.5, p: [1.3, -0.4] }],
};

export default {
  id: 'gauss',
  short: 'Gauss’s law',
  title: 'Electric flux and Gauss’s law',
  kicker: 'Physics · Electromagnetism',
  intro: `<p>Flux, from step 5, is one of the core ideas of physics. Point charges create an electric field \\(\\mathbf E\\). Field lines leave positive charges (red) and end on negative ones (blue).</p>
<p>Wrap any closed surface around the charges and measure the flux of \\(\\mathbf E\\) through it. The answer depends <em>only</em> on the charge enclosed, not on the size or position of the surface. Slide the sphere across the charges and watch the flux jump by exactly \\(q\\) each time one crosses the surface.</p>`,
  formula: '\\oint_S \\mathbf E\\cdot d\\mathbf S=\\frac{Q_{\\text{enc}}}{\\varepsilon_0},\\qquad \\mathbf E(\\mathbf r)=\\sum_i \\frac{q_i}{4\\pi\\varepsilon_0}\\frac{\\mathbf r-\\mathbf r_i}{|\\mathbf r-\\mathbf r_i|^3}',
  tip: 'Press ▶ on “Sphere position” to sweep the Gaussian sphere through the dipole, then turn on “Spin charges”. The flux stays locked to the enclosed charge.',
  camera: { pos: [5.5, -7.5, 5.5], target: [0, 0, ZC] },
  controls: [
    { key: 'cx', type: 'range', label: 'Sphere position \\(x\\)', min: -3, max: 3, step: 0.01, value: -1.1, play: { duration: 6, mode: 'bounce' } },
    { key: 'R', type: 'range', label: 'Sphere radius \\(R\\)', min: 0.3, max: 3.2, step: 0.01, value: 1 },
    { key: 'cfg', type: 'select', label: 'Charges', options: [['single', 'Single'], ['dipole', 'Dipole'], ['trio', 'Three charges']], value: 'dipole' },
    { key: 'spin', type: 'toggle', label: 'Spin charges', value: false },
    { key: 'flow', type: 'toggle', label: 'Show flowing charge carriers', value: true },
  ],
  build({ root, params }) {
    root.add(axes({ x: [-3.5, 3.5], y: [-3.5, 3.5], z: [-0.2, 3.6] }));
    root.add(floorGrid(10, 20));
    // units with eps0 = 1: flux through closed surface = Q_enc
    let charges = [];
    const P = new THREE.Vector3(), D = new THREE.Vector3();
    function E(p, out) {
      out.set(0, 0, 0);
      for (const c of charges) {
        D.subVectors(p, c.pos); const r2 = Math.max(1e-4, D.lengthSq()), r = Math.sqrt(r2);
        out.addScaledVector(D, c.q / (4 * Math.PI * r2 * r));
      }
      return out;
    }
    const chargeGroup = new THREE.Group(); root.add(chargeGroup);
    const linesGroup = new THREE.Group(); root.add(linesGroup);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.75 });
    let angle = 0;

    function setCharges() {
      for (const o of [...chargeGroup.children]) { chargeGroup.remove(o); o.geometry && o.geometry.dispose(); }
      charges = CONFIGS[params.cfg].map((c) => {
        const col = c.q > 0 ? 0xff4d5e : 0x3d8bff;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.1 + 0.04 * Math.abs(c.q), 32, 20), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.7 }));
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.3 + 0.06 * Math.abs(c.q), 24, 16), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18, depthWrite: false }));
        m.add(glow);
        m.add(label((c.q > 0 ? '+' : '−') + Math.abs(c.q), new THREE.Vector3(0, 0, 0.45), 'tag'));
        chargeGroup.add(m);
        return { q: c.q, base: c.p, pos: new THREE.Vector3(), mesh: m };
      });
      placeCharges();
    }
    function placeCharges() {
      const ca = Math.cos(angle), sa = Math.sin(angle);
      for (const c of charges) { c.pos.set(c.base[0] * ca - c.base[1] * sa, c.base[0] * sa + c.base[1] * ca, ZC); c.mesh.position.copy(c.pos); }
    }

    function traceLines() {
      for (const o of [...linesGroup.children]) { linesGroup.remove(o); o.geometry.dispose(); }
      const v = new THREE.Vector3();
      for (const c of charges) {
        if (c.q <= 0 && charges.some((o) => o.q > 0)) continue;
        const sign = c.q > 0 ? 1 : -1, n = Math.round(16 * Math.abs(c.q));
        for (let i = 0; i < n; i++) { // fibonacci directions
          const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), th = i * 2.39996;
          P.set(Math.cos(th) * r, y, Math.sin(th) * r).multiplyScalar(0.12).add(c.pos);
          const pts = [P.clone()];
          for (let s = 0; s < 500; s++) {
            E(P, v); const m = v.length(); if (m < 1e-9) break;
            P.addScaledVector(v, sign * 0.04 / m);
            pts.push(P.clone());
            if (P.length() > 9 || charges.some((o) => o !== c && o.pos.distanceToSquared(P) < 0.012)) break;
          }
          if (pts.length > 3) linesGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.min(300, pts.length), 0.011, 5), lineMat));
        }
      }
    }

    // Gaussian sphere coloured by E . n
    const sphGeo = new THREE.SphereGeometry(1, 72, 48);
    sphGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sphGeo.attributes.position.count * 3), 3));
    const sphere = new THREE.Mesh(sphGeo, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, roughness: 0.4 }));
    const wire = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 24, 16)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 }));
    root.add(sphere, wire);
    let flux = 0, qenc = 0;
    function updateSphere() {
      const R = params.R, C = new THREE.Vector3(params.cx, 0, ZC);
      sphere.scale.setScalar(R); sphere.position.copy(C); wire.scale.setScalar(R); wire.position.copy(C);
      const pos = sphGeo.attributes.position, col = sphGeo.attributes.color, n = new THREE.Vector3(), e = new THREE.Vector3(), c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        n.fromBufferAttribute(pos, i); P.copy(n).multiplyScalar(R).add(C);
        const en = E(P, e).dot(n) * 4 * Math.PI * R * R; // normalise roughly by sphere area
        divColor(Math.tanh(en * 0.6), c); col.setXYZ(i, c.r, c.g, c.b);
      }
      col.needsUpdate = true;
      // numeric flux
      const NT = 80, NP = 160; flux = 0;
      for (let i = 0; i < NT; i++) {
        const th = (i + 0.5) * Math.PI / NT, st = Math.sin(th), ct = Math.cos(th);
        for (let j = 0; j < NP; j++) {
          const ph = (j + 0.5) * 2 * Math.PI / NP;
          n.set(st * Math.cos(ph), st * Math.sin(ph), ct); P.copy(n).multiplyScalar(R).add(C);
          flux += E(P, e).dot(n) * R * R * st * (Math.PI / NT) * (2 * Math.PI / NP);
        }
      }
      qenc = charges.reduce((s, ch) => s + (ch.pos.distanceTo(C) < R ? ch.q : 0), 0);
    }

    setCharges(); traceLines(); updateSphere();
    const parts = new FlowParticles(1600, (p, o) => { E(p, o); const m = o.length(); return m > 1e-9 ? o.multiplyScalar(1.4 / Math.sqrt(m + 0.02) / Math.max(1, Math.sqrt(m))) : o; },
      (o) => {
        const pos = charges.filter((c) => c.q > 0); const c = pos[Math.floor(Math.random() * pos.length)] || charges[0];
        const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
        return o.set(Math.cos(t) * r, Math.sin(t) * r, u).multiplyScalar(0.2).add(c.pos);
      }, { size: 0.05, color: 0xffe9a8, life: [1.5, 3.5], speed: 1 });
    root.add(parts.points);
    let since = 0;
    return {
      onChange(key) {
        if (key === 'cfg') { setCharges(); traceLines(); }
        if (key === 'flow') parts.points.visible = params.flow;
        updateSphere();
      },
      update(dt) {
        if (params.spin) {
          angle += dt * 0.5; placeCharges(); since += dt;
          if (since > 0.12) { since = 0; traceLines(); }
          updateSphere();
        }
        if (params.flow) parts.update(dt);
      },
      readouts() {
        return [
          ['Flux \\(\\oint_S \\mathbf E\\cdot d\\mathbf S\\) (numeric)', fmt(flux, 4), 'hi'],
          ['Enclosed charge \\(Q_{\\text{enc}}/\\varepsilon_0\\)', fmt(qenc, 4), 'good'],
          ['Total charge in scene', fmt(charges.reduce((s, c) => s + c.q, 0), 2)],
        ];
      },
    };
  },
};

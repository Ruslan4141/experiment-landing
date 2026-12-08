import * as THREE from 'three';
import { axes, floorGrid, tube, sampleCurve, simpson, fmt, label, PALETTE, seqColor, mat } from '../lib.js';

const A = 0, B = 4;
const SHAPES = {
  vase: { f: (x) => 1.1 + 0.45 * Math.sin(1.6 * x), g: null },
  horn: { f: (x) => 0.35 + 0.75 * Math.sqrt(x), g: null },
  washer: { f: (x) => 1.7 - 0.1 * (x - 2) ** 2, g: (x) => 0.55 + 0.25 * Math.cos(1.5 * x) },
};

// Lathe around the x-axis: profile r(x), swept by angle phi from the xz-plane.
function latheX(r, phiLen, nx = 120, nphi = 96) {
  const pts = [];
  for (let i = 0; i <= nx; i++) { const x = A + (B - A) * i / nx; pts.push(new THREE.Vector2(r(x), x)); }
  const g = new THREE.LatheGeometry(pts, nphi, 0, Math.max(1e-3, phiLen));
  g.rotateZ(-Math.PI / 2);
  return g;
}

export default {
  id: 'revolution',
  short: 'Volumes',
  title: 'Volumes of revolution',
  kicker: 'Single variable → 3D',
  intro: `<p>Spin the region under \\(f\\) around the \\(x\\)-axis and it sweeps out a solid. The same slicing idea still works, but each slice is now a <em>disk</em> of radius \\(f(x)\\) and thickness \\(\\Delta x\\), with volume \\(\\pi f(x)^2\\Delta x\\).</p>
<p>If the region has a hole (an inner curve \\(g\\)), each slice becomes a washer: \\(\\pi(f^2-g^2)\\Delta x\\).</p>`,
  formula: 'V=\\int_a^b \\pi\\big(f(x)^2-g(x)^2\\big)\\,dx \\approx \\sum_{i=1}^n \\pi\\big(f(x_i)^2-g(x_i)^2\\big)\\Delta x',
  tip: 'Sweep the angle to 360°, then turn on the disks and raise \\(n\\). The stack of disks converges to the solid, just like the rectangles did in step 1.',
  camera: { pos: [6.2, -6.8, 4.4], target: [2, 0, 0] },
  controls: [
    { key: 'phi', type: 'range', label: 'Rotation angle', min: 0, max: 360, step: 1, value: 0, format: (v) => v + '°', play: { duration: 4, auto: true } },
    { key: 'n', type: 'range', label: 'Disks \\(n\\)', min: 1, max: 60, step: 1, value: 8, play: { duration: 6 } },
    { key: 'shape', type: 'select', label: 'Profile', options: [['vase', 'Vase'], ['horn', 'Horn \\(\\sqrt{x}\\)'], ['washer', 'Washer \\(f,g\\)']], value: 'vase' },
    { key: 'disks', type: 'toggle', label: 'Show disks', value: false },
    { key: 'solid', type: 'toggle', label: 'Show swept surface', value: true },
  ],
  build({ root, params }) {
    root.add(axes({ x: [-0.8, 5], y: [-2.4, 2.4], z: [-2.4, 2.6] }));
    root.add(floorGrid(10, 20, -2.2));
    const dyn = new THREE.Group(); root.add(dyn);
    const diskGroup = new THREE.Group(); root.add(diskGroup);
    let solidOuter, solidInner, region, profileTubes = [], ghost = new THREE.Group(); root.add(ghost);
    let exact = 0, sum = 0;

    const solidMat = new THREE.MeshStandardMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.42, side: THREE.DoubleSide, roughness: 0.35, metalness: 0.1, depthWrite: false });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0xf72585, transparent: true, opacity: 0.38, side: THREE.DoubleSide, roughness: 0.35, depthWrite: false });

    function clearGroup(g) { for (const o of [...g.children]) { g.remove(o); o.traverse((c) => c.geometry && c.geometry.dispose()); } }

    function buildStatic() {
      clearGroup(dyn); clearGroup(ghost);
      const { f, g } = SHAPES[params.shape];
      // flat region
      const shape = new THREE.Shape();
      shape.moveTo(A, g ? g(A) : 0);
      for (let i = 0; i <= 160; i++) { const x = A + (B - A) * i / 160; shape.lineTo(x, f(x)); }
      if (g) for (let i = 160; i >= 0; i--) { const x = A + (B - A) * i / 160; shape.lineTo(x, g(x)); }
      else shape.lineTo(B, 0);
      const rg = new THREE.ShapeGeometry(shape); rg.rotateX(Math.PI / 2);
      region = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: PALETTE.curve, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      dyn.add(region);
      dyn.add(tube(sampleCurve((x) => new THREE.Vector3(x, 0, f(x)), A, B, 160), 0.03, PALETTE.curve));
      if (g) dyn.add(tube(sampleCurve((x) => new THREE.Vector3(x, 0, g(x)), A, B, 160), 0.03, PALETTE.accent2));
      dyn.add(label('f(x)', new THREE.Vector3(B + 0.2, 0, f(B) + 0.1), 'gold'));
      if (g) dyn.add(label('g(x)', new THREE.Vector3(B + 0.2, 0, g(B)), 'pink'));
      // rotating ghost copy of the profile
      ghost.add(tube(sampleCurve((x) => new THREE.Vector3(x, 0, f(x)), A, B, 160), 0.025, 0xffffff));
      if (g) ghost.add(tube(sampleCurve((x) => new THREE.Vector3(x, 0, g(x)), A, B, 160), 0.025, 0xffffff));
      exact = simpson((x) => Math.PI * (f(x) ** 2 - (g ? g(x) ** 2 : 0)), A, B, 4000);
      buildSolid(); buildDisks();
    }

    function buildSolid() {
      for (const m of [solidOuter, solidInner]) if (m) { root.remove(m); m.geometry.dispose(); }
      const { f, g } = SHAPES[params.shape];
      const phi = params.phi * Math.PI / 180;
      solidOuter = new THREE.Mesh(latheX(f, phi), solidMat); root.add(solidOuter);
      solidInner = g ? new THREE.Mesh(latheX(g, phi), innerMat) : null;
      if (solidInner) root.add(solidInner);
      solidOuter.visible = params.solid; if (solidInner) solidInner.visible = params.solid;
      ghost.rotation.x = -phi; // lathe sweeps toward -y
      ghost.visible = params.phi > 0 && params.phi < 360;
    }

    function buildDisks() {
      clearGroup(diskGroup);
      const { f, g } = SHAPES[params.shape];
      const n = params.n, dx = (B - A) / n, gap = n > 30 ? 0.004 : 0.02;
      sum = 0;
      const col = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const xm = A + (i + 0.5) * dx, R = f(xm), r = g ? g(xm) : 0;
        sum += Math.PI * (R * R - r * r) * dx;
        const x0 = A + i * dx + gap, x1 = A + (i + 1) * dx - gap;
        const prof = r > 0
          ? [new THREE.Vector2(r, x0), new THREE.Vector2(R, x0), new THREE.Vector2(R, x1), new THREE.Vector2(r, x1), new THREE.Vector2(r, x0)]
          : [new THREE.Vector2(0, x0), new THREE.Vector2(R, x0), new THREE.Vector2(R, x1), new THREE.Vector2(0, x1)];
        const geo = new THREE.LatheGeometry(prof, 64); geo.rotateZ(-Math.PI / 2);
        const m = new THREE.Mesh(geo, mat(seqColor(0.2 + 0.7 * i / Math.max(1, n - 1), col).getHex(), { flatShading: true }));
        diskGroup.add(m);
      }
      diskGroup.visible = params.disks;
    }

    buildStatic();
    return {
      onChange(key) {
        if (key === 'shape') buildStatic();
        else if (key === 'phi' || key === 'solid') buildSolid();
        else if (key === 'n') buildDisks();
        else if (key === 'disks') diskGroup.visible = params.disks;
      },
      readouts() {
        return [
          ['Disks \\(n\\)', String(params.n)],
          ['\\(\\sum \\pi (f^2-g^2)\\,\\Delta x\\)', fmt(sum, 5), 'hi'],
          ['Exact volume', fmt(exact, 5), 'good'],
          ['Error', (sum - exact >= 0 ? '+' : '') + fmt(sum - exact, 5)],
        ];
      },
    };
  },
};

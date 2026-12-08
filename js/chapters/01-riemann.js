import * as THREE from 'three';
import { axes, floorGrid, tube, sampleCurve, simpson, fmt, label, approach, mat, PALETTE, seqColor } from '../lib.js';

const A = 0, B = 4, DEPTH = 0.5;
const FUNCS = {
  wave: { f: (x) => 1 + 0.6 * Math.sin(1.5 * x) + 0.15 * x, tex: '1+0.6\\sin 1.5x+0.15x' },
  parab: { f: (x) => 0.18 * x * x + 0.3, tex: '0.18x^2+0.3' },
  bell: { f: (x) => 2.6 * Math.exp(-((x - 2) ** 2) / 0.8) + 0.2, tex: '2.6e^{-(x-2)^2/0.8}+0.2' },
};

export default {
  id: 'riemann',
  short: 'Riemann sums',
  title: 'Area as a limit of rectangles',
  kicker: 'Single variable',
  intro: `<p>We want the area under \\(z=f(x)\\) between \\(x=0\\) and \\(x=4\\). Chop the interval into \\(n\\) pieces of width \\(\\Delta x\\), stand a rectangle on each piece, and add up their areas.</p>
<p>The rectangles overshoot in some places and undershoot in others. As \\(n\\) grows the error shrinks to zero, and the limit of the sums <em>is</em> the definite integral.</p>`,
  formula: '\\int_a^b f(x)\\,dx \\;=\\; \\lim_{n\\to\\infty}\\sum_{i=1}^{n} f(x_i^*)\\,\\Delta x',
  tip: 'Press ▶ on the slider to watch the rectangles refine, then switch between left, midpoint and right sample points and compare the error.',
  camera: { pos: [2, -7.6, 3.2], target: [2, 0, 1.2] },
  controls: [
    { key: 'n', type: 'range', label: 'Rectangles \\(n\\)', min: 1, max: 120, step: 1, value: 6, play: { duration: 8 } },
    { key: 'rule', type: 'select', label: 'Sample point \\(x_i^*\\)', options: [['left', 'Left'], ['mid', 'Midpoint'], ['right', 'Right']], value: 'left' },
    { key: 'fn', type: 'select', label: 'Function', options: [['wave', 'Wave'], ['parab', 'Parabola'], ['bell', 'Bell']], value: 'wave' },
  ],
  build({ root, params }) {
    root.add(axes({ x: [-0.4, 4.8], y: null, z: [-0.2, 3.6] }));
    const grid = floorGrid(10, 20); root.add(grid);

    const MAX = 120;
    const boxGeo = new THREE.BoxGeometry(1, 1, 1); boxGeo.translate(0, 0, 0.5);
    const boxes = new THREE.InstancedMesh(boxGeo, mat(0xffffff, { transparent: true, opacity: 0.78 }), MAX);
    boxes.count = 0; root.add(boxes);
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 24 * 3), 3));
    const edges = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    edges.frustumCulled = false;
    root.add(edges);

    const samples = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 14, 10), new THREE.MeshBasicMaterial({ color: PALETTE.accent2 }), MAX);
    samples.count = 0; root.add(samples);

    let curveMesh = null, areaMesh = null, fLabel = null;
    let heights = new Float32Array(MAX), targets = new Float32Array(MAX), xs = new Float32Array(MAX);
    let exact = 0, sum = 0;
    const fnOf = () => FUNCS[params.fn].f;

    function buildCurve() {
      for (const o of [curveMesh, areaMesh, fLabel]) if (o) { root.remove(o); o.geometry && o.geometry.dispose(); }
      const f = fnOf();
      const pts = sampleCurve((x) => new THREE.Vector3(x, -DEPTH / 2 - 0.01, f(x)), A, B, 200);
      curveMesh = tube(pts, 0.035, PALETTE.curve); root.add(curveMesh);
      const shape = new THREE.Shape();
      shape.moveTo(A, 0);
      for (let i = 0; i <= 200; i++) { const x = A + (B - A) * i / 200; shape.lineTo(x, f(x)); }
      shape.lineTo(B, 0);
      const g = new THREE.ShapeGeometry(shape); g.rotateX(Math.PI / 2); g.translate(0, DEPTH / 2 + 0.02, 0);
      areaMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: PALETTE.curve, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
      root.add(areaMesh);
      fLabel = label(`z = f(x)`, new THREE.Vector3(B + 0.15, 0, f(B) + 0.2), 'gold');
      root.add(fLabel);
      exact = simpson(f, A, B, 4000);
    }

    function computeTargets() {
      const f = fnOf(), n = params.n, dx = (B - A) / n;
      const off = params.rule === 'left' ? 0 : params.rule === 'mid' ? 0.5 : 1;
      sum = 0;
      for (let i = 0; i < n; i++) {
        xs[i] = A + (i + off) * dx;
        targets[i] = f(xs[i]);
        sum += targets[i] * dx;
      }
    }

    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    function layout() {
      const n = params.n, dx = (B - A) / n, gap = n > 60 ? 0 : Math.min(0.04, dx * 0.08);
      const ep = edgeGeo.attributes.position.array;
      let k = 0;
      const push = (x, y, z) => { ep[k++] = x; ep[k++] = y; ep[k++] = z; };
      for (let i = 0; i < n; i++) {
        const h = Math.max(1e-4, heights[i]);
        const x0 = A + i * dx + gap / 2, x1 = A + (i + 1) * dx - gap / 2, cx = (x0 + x1) / 2;
        m4.makeScale(x1 - x0, DEPTH, h).setPosition(cx, 0, 0);
        boxes.setMatrixAt(i, m4);
        boxes.setColorAt(i, seqColor(0.15 + 0.75 * (heights[i] / 3.6), col));
        m4.makeScale(1, 1, 1).setPosition(xs[i], -DEPTH / 2 - 0.01, heights[i]);
        samples.setMatrixAt(i, m4);
        const y0 = -DEPTH / 2, y1 = DEPTH / 2;
        // 12 edges
        const c = [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], [x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]];
        const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
        if (n <= 80) for (const [a, b] of E) { push(...c[a]); push(...c[b]); }
      }
      boxes.count = n; samples.count = n;
      boxes.instanceMatrix.needsUpdate = true; boxes.instanceColor.needsUpdate = true; samples.instanceMatrix.needsUpdate = true;
      edgeGeo.setDrawRange(0, k / 3); edgeGeo.attributes.position.needsUpdate = true;
    }

    buildCurve(); computeTargets();
    for (let i = 0; i < MAX; i++) heights[i] = 0;
    layout();

    return {
      onChange(key) {
        if (key === 'fn') buildCurve();
        computeTargets();
        if (key === 'n') { // new boxes start at the curve height at their centre, so the change reads smoothly
          const f = fnOf();
          for (let i = 0; i < params.n; i++) heights[i] = f(A + (i + 0.5) * (B - A) / params.n);
        }
      },
      update(dt) {
        let moving = false;
        for (let i = 0; i < params.n; i++) {
          const h = approach(heights[i], targets[i], dt, 10);
          if (Math.abs(h - heights[i]) > 1e-5) moving = true;
          heights[i] = h;
        }
        if (moving || boxes.count !== params.n) layout();
      },
      readouts() {
        const dx = (B - A) / params.n;
        return [
          ['\\(n\\)', String(params.n)],
          ['\\(\\Delta x = (b-a)/n\\)', fmt(dx, 4)],
          ['Riemann sum \\(\\sum f(x_i^*)\\Delta x\\)', fmt(sum, 5), 'hi'],
          ['Exact \\(\\int_0^4 f\\,dx\\)', fmt(exact, 5), 'good'],
          ['Error', (sum - exact >= 0 ? '+' : '') + fmt(sum - exact, 5)],
        ];
      },
    };
  },
};

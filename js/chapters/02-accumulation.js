import * as THREE from 'three';
import { axes, floorGrid, tube, sampleCurve, fmt, label, PALETTE } from '../lib.js';

const A = 0, B = 5, BACK = 2.6, N = 1000;
const FUNCS = {
  wave: (x) => 1.1 * Math.sin(1.25 * x) + 0.25,
  decay: (x) => 2.2 * Math.exp(-0.45 * x) * Math.cos(1.8 * x),
  ramp: (x) => 0.6 * (x - 2),
};

export default {
  id: 'accumulation',
  short: 'Accumulation',
  title: 'Accumulated area and the Fundamental Theorem',
  kicker: 'Single variable',
  intro: `<p>Now let the right endpoint move. The <em>area so far</em>, \\(A(x)=\\int_0^x f(t)\\,dt\\), is a new function, drawn on the back wall. Area below the axis counts as negative (red).</p>
<p>Watch the slope of \\(A\\) as the sweep moves: wherever \\(f\\) is big, \\(A\\) climbs steeply; where \\(f<0\\), \\(A\\) falls. The slope of the accumulated area is exactly the height of \\(f\\).</p>`,
  formula: 'A(x)=\\int_0^x f(t)\\,dt \\quad\\Longrightarrow\\quad A\'(x)=f(x)',
  tip: 'Pause the sweep where \\(f\\) crosses zero. That is exactly where \\(A(x)\\) has a peak or a valley.',
  camera: { pos: [6.5, -7.5, 4.2], target: [2.5, 1.3, 0.4] },
  controls: [
    { key: 'x', type: 'range', label: 'Upper limit \\(x\\)', min: 0, max: 5, step: 0.01, value: 0, play: { duration: 7, mode: 'loop', auto: true } },
    { key: 'fn', type: 'select', label: 'Function', options: [['wave', 'Wave'], ['decay', 'Damped'], ['ramp', 'Line']], value: 'wave' },
    { key: 'tangent', type: 'toggle', label: 'Show tangent to \\(A\\) (slope \\(=f(x)\\))', value: true },
  ],
  build({ root, params }) {
    root.add(axes({ x: [-0.3, 5.6], y: [-0.3, 3.2], z: [-2.2, 3] , ticks: true}));
    root.add(floorGrid(12, 24, 0));
    // back wall axis
    const wallMat = new THREE.LineBasicMaterial({ color: PALETTE.axis, transparent: true, opacity: 0.6 });
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.2, BACK, 0), new THREE.Vector3(5.4, BACK, 0)]), wallMat));
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, BACK, -2), new THREE.Vector3(0, BACK, 2.8)]), wallMat));
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5), new THREE.MeshBasicMaterial({ color: 0x1a2150, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    wall.rotation.x = Math.PI / 2; wall.position.set(2.6, BACK + 0.01, 0.4); root.add(wall);

    let f, Avals = new Float64Array(N + 1);
    const dyn = new THREE.Group(); root.add(dyn);
    let aFull, fCurve, labels = [];

    // fill geometry: strip between axis and curve, from 0 to x
    const fillGeo = new THREE.BufferGeometry();
    const fillPos = new Float32Array((N + 1) * 2 * 3), fillCol = new Float32Array((N + 1) * 2 * 3);
    fillGeo.setAttribute('position', new THREE.BufferAttribute(fillPos, 3));
    fillGeo.setAttribute('color', new THREE.BufferAttribute(fillCol, 3));
    const idx = [];
    for (let i = 0; i < N; i++) { const a = 2 * i, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
    fillGeo.setIndex(idx);
    const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    fill.frustumCulled = false; root.add(fill);

    // traced A curve on back wall
    const traceGeo = new THREE.BufferGeometry();
    const tracePos = new Float32Array((N + 1) * 3); traceGeo.setAttribute('position', new THREE.BufferAttribute(tracePos, 3));
    const trace = new THREE.Line(traceGeo, new THREE.LineBasicMaterial({ color: PALETTE.accent, linewidth: 2 }));
    trace.frustumCulled = false; root.add(trace);

    // moving things
    const sweepPlane = new THREE.Mesh(new THREE.PlaneGeometry(BACK + 0.4, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }));
    sweepPlane.rotation.set(Math.PI / 2, Math.PI / 2, 0); root.add(sweepPlane);
    const dotF = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), new THREE.MeshBasicMaterial({ color: PALETTE.curve }));
    const dotA = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), new THREE.MeshBasicMaterial({ color: PALETTE.accent }));
    root.add(dotF, dotA);
    const stickGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const stick = new THREE.Line(stickGeo, new THREE.LineBasicMaterial({ color: PALETTE.curve })); root.add(stick);
    const tanGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const tan = new THREE.Line(tanGeo, new THREE.LineBasicMaterial({ color: 0xffffff })); root.add(tan);
    const linkGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const link = new THREE.Line(linkGeo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0.5 })); root.add(link);
    const lblA = label('A(x)', new THREE.Vector3(), 'cyan'); root.add(lblA);

    const xAt = (i) => A + (B - A) * i / N;
    const pos = new THREE.Color(0x3ddc97), neg = new THREE.Color(0xff5d73);

    function rebuild() {
      f = FUNCS[params.fn];
      for (const o of [fCurve, aFull, ...labels]) if (o) { root.remove(o); o.geometry && o.geometry.dispose(); }
      Avals[0] = 0;
      const h = (B - A) / N;
      for (let i = 1; i <= N; i++) { const x0 = xAt(i - 1); Avals[i] = Avals[i - 1] + h / 6 * (f(x0) + 4 * f(x0 + h / 2) + f(x0 + h)); }
      fCurve = tube(sampleCurve((x) => new THREE.Vector3(x, 0, f(x)), A, B, 300), 0.032, PALETTE.curve); root.add(fCurve);
      aFull = new THREE.Line(new THREE.BufferGeometry().setFromPoints(sampleCurve((x) => new THREE.Vector3(x, BACK, Avals[Math.round((x - A) / h)]), A, B, N)),
        new THREE.LineBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.18 }));
      root.add(aFull);
      labels = [label('f(x)', new THREE.Vector3(B + 0.2, 0, f(B)), 'gold')];
      labels.forEach((l) => root.add(l));
      for (let i = 0; i <= N; i++) {
        const x = xAt(i), y = f(x);
        fillPos.set([x, 0, 0, x, 0, y], 6 * i);
        const c = y >= 0 ? pos : neg;
        fillCol.set([c.r, c.g, c.b, c.r, c.g, c.b], 6 * i);
        tracePos.set([x, BACK, Avals[i]], 3 * i);
      }
      fillGeo.attributes.position.needsUpdate = true; fillGeo.attributes.color.needsUpdate = true;
      traceGeo.attributes.position.needsUpdate = true;
      place();
    }

    function Aof(x) { const s = (x - A) / (B - A) * N; const i = Math.min(N - 1, Math.floor(s)); const t = s - i; return Avals[i] * (1 - t) + Avals[i + 1] * t; }

    function place() {
      const x = params.x, fx = f(x), Ax = Aof(x);
      const k = Math.round((x - A) / (B - A) * N);
      fillGeo.setIndex(fillGeo.index); fillGeo.setDrawRange(0, k * 6);
      traceGeo.setDrawRange(0, k + 1);
      sweepPlane.position.set(x, BACK / 2, 0.4);
      dotF.position.set(x, 0, fx); dotA.position.set(x, BACK, Ax);
      stick.geometry.attributes.position.setXYZ(0, x, 0, 0); stick.geometry.attributes.position.setXYZ(1, x, 0, fx); stick.geometry.attributes.position.needsUpdate = true;
      link.geometry.attributes.position.setXYZ(0, x, 0, fx); link.geometry.attributes.position.setXYZ(1, x, BACK, Ax); link.geometry.attributes.position.needsUpdate = true; link.computeLineDistances();
      const L = 0.7 / Math.sqrt(1 + fx * fx);
      tan.geometry.attributes.position.setXYZ(0, x - L, BACK, Ax - L * fx); tan.geometry.attributes.position.setXYZ(1, x + L, BACK, Ax + L * fx); tan.geometry.attributes.position.needsUpdate = true;
      tan.visible = !!params.tangent;
      lblA.position.set(x + 0.15, BACK, Ax + 0.3);
    }

    rebuild();
    return {
      onChange(key) { if (key === 'fn') rebuild(); else place(); },
      readouts() {
        const x = params.x;
        return [
          ['\\(x\\)', fmt(x, 2)],
          ['Height \\(f(x)\\)', fmt(f(x), 4), 'hi'],
          ['Area so far \\(A(x)\\)', fmt(Aof(x), 4), 'cyan'],
          ['Slope of \\(A\\) at \\(x\\)', fmt((Aof(Math.min(B, x + 1e-3)) - Aof(Math.max(A, x - 1e-3))) / ((Math.min(B, x + 1e-3)) - Math.max(A, x - 1e-3)), 4), 'good'],
        ];
      },
    };
  },
};

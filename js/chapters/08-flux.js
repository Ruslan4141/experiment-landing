import * as THREE from 'three';
import { axes, floorGrid, fmt, paramSurface, paramGridLines, colorVertices, divColor, ArrowSet, FlowParticles, PALETTE } from '../lib.js';

const SURFS = {
  dome: { r: (u, v, o) => { const R = 2 * u, t = 2 * Math.PI * v; return o.set(R * Math.cos(t), R * Math.sin(t), 2.4 - 0.55 * R * R); }, up: true },
  hemi: { r: (u, v, o) => { const p = u * Math.PI / 2, t = 2 * Math.PI * v; return o.set(2 * Math.sin(p) * Math.cos(t), 2 * Math.sin(p) * Math.sin(t), 2 * Math.cos(p)); }, up: true },
  sheet: { r: (u, v, o) => { const x = -2 + 4 * u, y = -2 + 4 * v; return o.set(x, y, 1.3 + 0.45 * Math.sin(1.6 * x) * Math.cos(1.4 * y)); }, up: true },
};
const FIELDS = {
  swirl: (p, o) => o.set(-p.y, p.x, 0.7),
  spread: (p, o) => o.set(0.5 * p.x, 0.5 * p.y, 0.5 * p.z),
  wind: (p, o) => o.set(1, 0.2 * p.y, 0.35 * Math.sin(p.x * 1.5)),
};

// returns {point, normal (r_u x r_v, oriented), dA scale}
function frame(r, u, v, up, P, N) {
  const h = 1e-4, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  r(u, v, P);
  r(Math.min(1, u + h), v, a); r(Math.max(0, u - h), v, b); const du = a.sub(b).divideScalar(Math.min(1, u + h) - Math.max(0, u - h));
  r(u, Math.min(1, v + h), c); r(u, Math.max(0, v - h), d); const dv = c.sub(d).divideScalar(Math.min(1, v + h) - Math.max(0, v - h));
  N.crossVectors(du, dv);
  if (up && N.z < 0) N.negate();
  return N;
}

export default {
  id: 'flux',
  short: 'Flux',
  title: 'Surface integrals and flux',
  kicker: 'Vector calculus',
  intro: `<p>Line integrals measured flow <em>along</em> a curve. Flux measures flow <em>through</em> a surface: how much of the field crosses it per unit time.</p>
<p>Split the surface into small patches. On each patch only the normal component \\(\\mathbf F\\cdot\\mathbf n\\) passes through, so the patch contributes \\(\\mathbf F\\cdot\\mathbf n\\,\\Delta S\\). The colour shows that local rate: blue flows out the top, red flows back in.</p>`,
  formula: '\\iint_S \\mathbf F\\cdot d\\mathbf S=\\iint_D \\mathbf F(\\mathbf r(u,v))\\cdot(\\mathbf r_u\\times\\mathbf r_v)\\,du\\,dv',
  tip: 'Pick the wind field on the wavy sheet: air blows sideways, so flux is positive on slopes facing the wind and negative on the others, and they nearly cancel.',
  camera: { pos: [6.2, -6.4, 5.4], target: [0, 0, 1.1] },
  controls: [
    { key: 'n', type: 'range', label: 'Patches per side \\(n\\)', min: 2, max: 30, step: 1, value: 8, play: { duration: 6 } },
    { key: 'surf', type: 'select', label: 'Surface \\(S\\)', options: [['dome', 'Paraboloid cap'], ['hemi', 'Hemisphere'], ['sheet', 'Wavy sheet']], value: 'hemi' },
    { key: 'field', type: 'select', label: 'Field \\(\\mathbf F\\)', options: [['swirl', 'Swirl + rise'], ['spread', 'Spreading'], ['wind', 'Wind']], value: 'swirl' },
    { key: 'normals', type: 'toggle', label: 'Show normals \\(\\mathbf n\\)', value: true },
    { key: 'arrows', type: 'toggle', label: 'Show \\(\\mathbf F\\) on patches', value: true },
    { key: 'flow', type: 'toggle', label: 'Show flowing particles', value: true },
  ],
  build({ root, params }) {
    root.add(axes({ x: [-3, 3], y: [-3, 3], z: [-0.2, 3.4] }));
    root.add(floorGrid(8, 16));
    const normals = new ArrowSet(1000, { shaft: 0.01, head: 0.035, headLen: 0.09 });
    const farrows = new ArrowSet(1000, { shaft: 0.014, head: 0.045, headLen: 0.12 });
    root.add(normals.group, farrows.group);
    let surf, lines, parts;
    let exact = 0, sum = 0, area = 0;
    const P = new THREE.Vector3(), Nv = new THREE.Vector3(), F = new THREE.Vector3();

    function integrate(n) {
      const { r, up } = SURFS[params.surf], fld = FIELDS[params.field];
      let s = 0, a = 0; const du = 1 / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        frame(r, (i + 0.5) * du, (j + 0.5) * du, up, P, Nv); fld(P, F);
        s += F.dot(Nv) * du * du; a += Nv.length() * du * du;
      }
      return [s, a];
    }

    function rebuildSurface() {
      for (const o of [surf, lines]) if (o) { root.remove(o); o.geometry.dispose(); }
      const { r, up } = SURFS[params.surf], fld = FIELDS[params.field];
      [exact, area] = integrate(300);
      const geo = paramSurface(r, 90, 90);
      // colour by F . n_hat
      let maxv = 1e-6; const uvA = geo.attributes.uv, vals = new Float32Array(uvA.count);
      for (let i = 0; i < uvA.count; i++) {
        frame(r, Math.min(0.999, Math.max(0.001, uvA.getX(i))), uvA.getY(i), up, P, Nv); fld(P, F);
        vals[i] = F.dot(Nv.normalize()); maxv = Math.max(maxv, Math.abs(vals[i]));
      }
      colorVertices(geo, (p, c, i) => divColor(vals[i] / maxv, c));
      surf = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.88, roughness: 0.5 }));
      root.add(surf);
      if (parts) root.remove(parts.points);
      parts = new FlowParticles(1400, fld, (o) => o.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, Math.random() * 3.4), { size: 0.05, color: 0xbfe6ff, life: [1.5, 3.5], speed: 0.8 });
      root.add(parts.points);
      parts.points.visible = params.flow;
      rebuildPatches();
    }

    function rebuildPatches() {
      if (lines) { root.remove(lines); lines.geometry.dispose(); }
      const { r, up } = SURFS[params.surf], fld = FIELDS[params.field], n = params.n;
      lines = paramGridLines(r, n, n, 48, 0xffffff, 0.45);
      root.add(lines);
      [sum] = integrate(n);
      normals.begin(); farrows.begin();
      const du = 1 / n, scale = Math.min(0.6, 2.4 / n + 0.12);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        frame(r, (i + 0.5) * du, (j + 0.5) * du, up, P, Nv); fld(P, F);
        const nh = Nv.clone().normalize();
        normals.add(P, nh.clone().multiplyScalar(scale * 1.1), new THREE.Color(0xffffff));
        farrows.add(P, F.clone().multiplyScalar(scale * 0.7), new THREE.Color(PALETTE.field));
      }
      normals.end(); farrows.end();
      normals.group.visible = params.normals; farrows.group.visible = params.arrows;
    }

    rebuildSurface();
    return {
      onChange(key) {
        if (key === 'n') rebuildPatches();
        else if (key === 'normals') normals.group.visible = params.normals;
        else if (key === 'arrows') farrows.group.visible = params.arrows;
        else if (key === 'flow') parts.points.visible = params.flow;
        else rebuildSurface();
      },
      update(dt) { if (params.flow) parts.update(dt); },
      readouts() {
        return [
          ['Patches', String(params.n * params.n)],
          ['\\(\\sum \\mathbf F\\cdot\\mathbf n\\,\\Delta S\\)', fmt(sum, 4), 'hi'],
          ['Flux \\(\\iint_S \\mathbf F\\cdot d\\mathbf S\\)', fmt(exact, 4), 'good'],
          ['Surface area', fmt(area, 4)],
        ];
      },
    };
  },
};

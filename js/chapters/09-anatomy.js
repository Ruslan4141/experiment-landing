import * as THREE from 'three';
import { floorGrid, label } from '../lib.js';

// Simplified procedural human body (z up, facing -y), height ~3.6 units.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const J = {
  head: V(0, 0, 3.32), neck: V(0, 0, 3.02), chest: V(0, 0, 2.5), pelvis: V(0, 0, 1.8),
  shL: V(-0.42, 0, 2.78), shR: V(0.42, 0, 2.78), elL: V(-0.56, 0.02, 2.2), elR: V(0.56, 0.02, 2.2),
  wrL: V(-0.64, -0.06, 1.7), wrR: V(0.64, -0.06, 1.7), haL: V(-0.66, -0.08, 1.5), haR: V(0.66, -0.08, 1.5),
  hipL: V(-0.18, 0, 1.75), hipR: V(0.18, 0, 1.75), knL: V(-0.2, -0.02, 0.95), knR: V(0.2, -0.02, 0.95),
  anL: V(-0.2, 0.04, 0.12), anR: V(0.2, 0.04, 0.12), toeL: V(-0.22, -0.22, 0.03), toeR: V(0.22, -0.22, 0.03),
};
const SIDES = [['L', -1], ['R', 1]];

function mat(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.05, ...o }); }
function between(a, b, r, m, rb = r) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = rb === r ? new THREE.CapsuleGeometry(r, Math.max(0.001, len), 6, 16) : new THREE.CylinderGeometry(rb, r, len, 16);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return mesh;
}
function blob(p, s, m, seg = 24) { const g = new THREE.SphereGeometry(1, seg, seg * 0.75); const o = new THREE.Mesh(g, m); o.position.copy(p); o.scale.set(...s); return o; }
function tubeThrough(pts, r, m, segs = 64) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, r, 8), m); }

function buildSkeleton() {
  const g = new THREE.Group(), bone = mat(0xf1ead8, { roughness: 0.7 });
  g.add(blob(V(0, 0.01, 3.34), [0.19, 0.22, 0.22], bone)); // skull
  g.add(blob(V(0, -0.1, 3.18), [0.12, 0.09, 0.07], bone)); // jaw
  for (let i = 0; i < 24; i++) { // vertebrae
    const t = i / 23, z = 1.85 + t * 1.15, y = 0.1 + 0.05 * Math.sin(t * Math.PI * 2);
    g.add(blob(V(0, y, z), [0.045, 0.04, 0.022], bone, 10));
  }
  for (let i = 0; i < 11; i++) { // ribs
    const z = 2.85 - i * 0.075, w = 0.2 + 0.1 * Math.sin(Math.min(1, (i + 2) / 8) * Math.PI / 2) - i * 0.008;
    const t = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 32, Math.PI * 1.75), bone);
    t.scale.set(w, w * 0.7, 0.15); t.position.set(0, 0.02, z); t.rotation.set(-0.25, 0, Math.PI * 0.375 + Math.PI);
    g.add(t);
  }
  g.add(between(V(0, -0.15, 2.85), V(0, -0.16, 2.35), 0.025, bone)); // sternum
  for (const [s, k] of SIDES) {
    g.add(between(V(0.05 * k, -0.08, 2.88), J['sh' + s], 0.025, bone)); // clavicle
    g.add(blob(V(0.28 * k, 0.15, 2.65), [0.12, 0.03, 0.16], bone)); // scapula
    g.add(between(J['sh' + s], J['el' + s], 0.04, bone)); // humerus
    g.add(between(J['el' + s], J['wr' + s], 0.028, bone)); // radius/ulna
    g.add(between(J['el' + s].clone().add(V(0.03 * k, 0.03, 0)), J['wr' + s].clone().add(V(0.03 * k, 0.03, 0)), 0.022, bone));
    for (let f = 0; f < 5; f++) g.add(between(J['wr' + s], J['ha' + s].clone().add(V((f - 2) * 0.03 * k, -0.02 + f * 0.01, -0.05 + Math.abs(f - 2) * 0.02)), 0.012, bone));
    g.add(between(J['hip' + s], J['kn' + s], 0.05, bone)); // femur
    g.add(blob(J['kn' + s].clone().add(V(0, -0.05, 0)), [0.05, 0.03, 0.05], bone)); // patella
    g.add(between(J['kn' + s], J['an' + s], 0.035, bone)); // tibia
    g.add(between(J['kn' + s].clone().add(V(0.05 * k, 0.03, 0)), J['an' + s].clone().add(V(0.05 * k, 0.03, 0)), 0.02, bone)); // fibula
    g.add(between(J['an' + s], J['toe' + s], 0.04, bone)); // foot
  }
  const pel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 10, 32), bone);
  pel.scale.set(1, 0.7, 0.9); pel.position.set(0, 0.03, 1.82); pel.rotation.x = 0.5; g.add(pel);
  return g;
}

function buildMuscles() {
  const g = new THREE.Group(), m = mat(0xb5332e, { roughness: 0.6 }), m2 = mat(0x9c2724, { roughness: 0.6 });
  g.add(blob(V(0, 0, 2.48), [0.33, 0.2, 0.5], m)); // trunk
  for (const [, k] of SIDES) {
    g.add(blob(V(0.15 * k, -0.15, 2.65), [0.16, 0.07, 0.12], m2)); // pectorals
    g.add(blob(V(0.4 * k, 0, 2.72), [0.11, 0.11, 0.12], m2)); // deltoids
  }
  for (let r = 0; r < 3; r++) for (const [, k] of SIDES) g.add(blob(V(0.065 * k, -0.17, 2.32 - r * 0.13), [0.055, 0.03, 0.055], m2)); // abs
  g.add(between(J.neck, J.head.clone().add(V(0, 0, -0.15)), 0.08, m));
  for (const [s, k] of SIDES) {
    g.add(between(J['sh' + s], J['el' + s], 0.075, m, 0.06));
    g.add(blob(J['sh' + s].clone().lerp(J['el' + s], 0.5).add(V(0, -0.04, 0)), [0.06, 0.06, 0.16], m2)); // biceps
    g.add(between(J['el' + s], J['wr' + s], 0.065, m, 0.035));
    g.add(between(J['hip' + s].clone().add(V(0.02 * k, 0, 0.05)), J['kn' + s], 0.12, m, 0.075)); // thigh
    g.add(between(J['kn' + s], J['an' + s], 0.08, m, 0.045)); // calf
    g.add(blob(J['kn' + s].clone().lerp(J['an' + s], 0.3).add(V(0, 0.05, 0)), [0.07, 0.07, 0.17], m2)); // gastrocnemius
    g.add(blob(V(0.13 * k, 0.12, 1.75), [0.13, 0.1, 0.12], m2)); // glutes
  }
  return g;
}

function buildOrgans() {
  const g = new THREE.Group();
  for (const [, k] of SIDES) {
    g.add(blob(V(0.13 * k, 0, 2.6), [0.11, 0.1, 0.2], mat(0xf29bb0, { roughness: 0.8 }))); // lungs
    g.add(blob(V(0.12 * k, 0.1, 2.05), [0.04, 0.03, 0.06], mat(0x8e3b46))); // kidneys
  }
  g.add(blob(V(-0.08, -0.05, 2.2), [0.17, 0.11, 0.08], mat(0x7a2f22))); // liver
  g.add(blob(V(0.12, -0.06, 2.18), [0.1, 0.07, 0.07], mat(0xd9a074))); // stomach
  g.add(blob(V(0.0, -0.06, 2.62), [0.025, 0.02, 0.12], mat(0xd98f9e))); // trachea
  const pts = []; // small intestine coil
  for (let i = 0; i <= 160; i++) { const t = i / 160, a = t * Math.PI * 10; pts.push(V(Math.cos(a) * (0.05 + 0.1 * Math.abs(Math.sin(t * 9))), -0.08 + 0.03 * Math.sin(a * 0.5), 2.05 - t * 0.22)); }
  g.add(tubeThrough(pts, 0.022, mat(0xe8a5a0), 400));
  const colon = [V(0.17, -0.05, 1.85), V(0.18, -0.05, 2.08), V(0, -0.07, 2.1), V(-0.18, -0.05, 2.08), V(-0.17, -0.05, 1.85), V(-0.05, -0.02, 1.8)];
  g.add(tubeThrough(colon, 0.035, mat(0xc98a7e)));
  g.add(blob(V(0, -0.06, 1.72), [0.06, 0.05, 0.05], mat(0xe0c070))); // bladder
  return g;
}

function buildCirculatory() {
  const g = new THREE.Group(), art = mat(0xe0262b, { emissive: 0x500000 }), vein = mat(0x2d5bd8, { emissive: 0x0a1550 });
  const heart = blob(V(0.04, -0.06, 2.48), [0.08, 0.07, 0.09], mat(0xd11f2c, { emissive: 0x600000 }));
  heart.name = 'heart'; g.add(heart);
  const aorta = [V(0.04, -0.04, 2.5), V(0.03, -0.02, 2.68), V(-0.02, 0.06, 2.7), V(-0.02, 0.08, 2.4), V(0, 0.06, 2.0), V(0, 0.03, 1.85)];
  g.add(tubeThrough(aorta, 0.022, art));
  g.add(tubeThrough([V(0.1, 0, 2.5), V(0.08, 0, 2.9), V(0.04, 0.02, 3.4)], 0.018, vein)); // vena cava/jugular
  for (const [s, k] of SIDES) {
    g.add(tubeThrough([V(0.01, 0.0, 2.68), V(0.05 * k, -0.04, 3.0), V(0.08 * k, -0.02, 3.25), V(0.06 * k, 0.02, 3.45)], 0.013, art)); // carotids
    const arm = [V(0.0, 0.02, 2.69), V(0.25 * k, 0.0, 2.8), J['sh' + s].clone().add(V(0.02 * k, -0.02, -0.05)), J['el' + s].clone().add(V(-0.01 * k, -0.05, 0)), J['wr' + s].clone().add(V(-0.01 * k, -0.04, 0)), J['ha' + s]];
    g.add(tubeThrough(arm, 0.013, art));
    g.add(tubeThrough(arm.map((p) => p.clone().add(V(0.03 * k, 0.03, 0))), 0.012, vein));
    const leg = [V(0, 0.03, 1.85), V(0.15 * k, -0.04, 1.7), J['kn' + s].clone().add(V(0, 0.05, 0.1)), J['an' + s].clone().add(V(0, 0.02, 0.05)), J['toe' + s]];
    g.add(tubeThrough(leg, 0.018, art));
    g.add(tubeThrough(leg.map((p) => p.clone().add(V(0.035 * k, 0.02, 0))), 0.016, vein));
  }
  return g;
}

function buildNervous() {
  const g = new THREE.Group(), nerve = mat(0xffd166, { emissive: 0x806010 });
  const bg = new THREE.IcosahedronGeometry(1, 5), p = bg.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + 0.05 * Math.sin(v.x * 18) * Math.sin(v.y * 15) * Math.sin(v.z * 17); v.multiplyScalar(n); p.setXYZ(i, v.x, v.y, v.z); }
  bg.computeVertexNormals();
  const brain = new THREE.Mesh(bg, mat(0xf4b6c2, { emissive: 0x401020, roughness: 0.8 }));
  brain.position.set(0, 0.02, 3.38); brain.scale.set(0.16, 0.19, 0.14); brain.name = 'brain'; g.add(brain);
  const cord = []; for (let i = 0; i <= 20; i++) { const t = i / 20; cord.push(V(0, 0.08 + 0.05 * Math.sin(t * Math.PI * 2), 3.25 - t * 1.4)); }
  g.add(tubeThrough(cord, 0.016, nerve));
  for (let i = 0; i < 10; i++) for (const [, k] of SIDES) { // intercostal nerves
    const z = 2.85 - i * 0.075;
    g.add(tubeThrough([V(0, 0.09, z), V(0.2 * k, 0.05, z - 0.02), V(0.27 * k, -0.08, z - 0.04), V(0.12 * k, -0.17, z - 0.06)], 0.005, nerve, 24));
  }
  for (const [s, k] of SIDES) {
    g.add(tubeThrough([V(0, 0.1, 2.8), V(0.3 * k, 0.02, 2.75), J['sh' + s].clone().add(V(0, 0.02, -0.08)), J['el' + s].clone().add(V(0, 0.04, 0)), J['wr' + s].clone().add(V(0, 0.02, 0)), J['ha' + s]], 0.008, nerve));
    g.add(tubeThrough([V(0, 0.12, 1.9), V(0.12 * k, 0.12, 1.75), J['kn' + s].clone().add(V(0, 0.08, 0.1)), J['an' + s].clone().add(V(0, 0.06, 0.05)), J['toe' + s]], 0.011, nerve));
    g.add(tubeThrough([V(0.05 * k, -0.02, 3.3), V(0.12 * k, -0.1, 3.2), V(0.1 * k, -0.15, 3.1)], 0.005, nerve, 16)); // facial
  }
  return g;
}

function buildSkin() {
  const g = new THREE.Group();
  const m = new THREE.MeshPhysicalMaterial({ color: 0xe8b796, roughness: 0.55, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide });
  g.add(blob(V(0, 0, 3.3), [0.21, 0.24, 0.27], m, 32));
  g.add(between(J.neck.clone().add(V(0, 0, -0.1)), J.head.clone().add(V(0, 0, -0.15)), 0.1, m));
  g.add(blob(V(0, 0, 2.45), [0.38, 0.23, 0.58], m, 32));
  g.add(blob(V(0, 0.02, 1.85), [0.33, 0.22, 0.2], m, 32));
  for (const [s, k] of SIDES) {
    g.add(blob(J['sh' + s], [0.13, 0.13, 0.13], m));
    g.add(between(J['sh' + s], J['el' + s], 0.09, m));
    g.add(between(J['el' + s], J['wr' + s], 0.07, m, 0.05));
    g.add(blob(J['ha' + s].clone().add(V(0, 0, 0.05)), [0.05, 0.035, 0.12], m));
    g.add(between(J['hip' + s].clone().add(V(0.02 * k, 0, 0.05)), J['kn' + s], 0.14, m, 0.09));
    g.add(between(J['kn' + s], J['an' + s], 0.09, m, 0.055));
    g.add(blob(J['an' + s].clone().lerp(J['toe' + s], 0.5), [0.06, 0.14, 0.05], m));
  }
  return { g, m };
}

const LAYERS = [
  ['skeleton', 'Skeleton', 'Skeletal'],
  ['muscles', 'Muscles', 'Muscular'],
  ['organs', 'Organs', 'Organs'],
  ['circulatory', 'Heart and vessels', 'Circulatory'],
  ['nervous', 'Brain and nerves', 'Nervous'],
];

export default {
  id: 'anatomy',
  short: 'Human body',
  title: 'Human body, layer by layer',
  kicker: 'Bonus · 3D anatomy',
  intro: `<p>A simplified 3D model of the human body. Each system is its own layer: switch layers on and off, fade the skin, or pull the layers apart side by side to compare them.</p>
<p>Shapes are stylised for clarity, not medically accurate.</p>`,
  formula: '',
  tip: 'Drag “Separate layers” to the right to line up all systems next to each other, then press R to rotate.',
  camera: { pos: [3.2, -6.2, 3.2], target: [0, 0, 1.85] },
  controls: [
    { key: 'spread', type: 'range', label: 'Separate layers', min: 0, max: 1, step: 0.01, value: 0, format: (v) => Math.round(v * 100) + '%', play: { duration: 3, mode: 'bounce' } },
    { key: 'skin', type: 'range', label: 'Skin opacity', min: 0, max: 1, step: 0.01, value: 0.2, format: (v) => Math.round(v * 100) + '%' },
    ...LAYERS.map(([key, lab]) => ({ key, type: 'toggle', label: lab, value: true })),
  ],
  build({ root, params }) {
    root.add(floorGrid(12, 24));
    const groups = {
      skeleton: buildSkeleton(), muscles: buildMuscles(), organs: buildOrgans(), circulatory: buildCirculatory(), nervous: buildNervous(),
    };
    const skin = buildSkin();
    root.add(skin.g);
    const tags = {};
    LAYERS.forEach(([key, , tag]) => {
      root.add(groups[key]);
      tags[key] = label(tag, V(0, 0, 3.85), 'tag'); groups[key].add(tags[key]);
    });
    const heart = groups.circulatory.getObjectByName('heart'), brain = groups.nervous.getObjectByName('brain');
    const heartScale = heart.scale.clone();
    let spread = params.spread;

    function apply() {
      const visible = LAYERS.filter(([k]) => params[k]).map(([k]) => k);
      LAYERS.forEach(([k]) => {
        const g = groups[k]; g.visible = params[k];
        const i = visible.indexOf(k);
        g.userData.targetX = i < 0 ? 0 : (i - (visible.length - 1) / 2) * 1.15;
      });
      skin.m.opacity = params.skin; skin.g.visible = params.skin > 0.01;
    }
    apply();

    return {
      onChange() { apply(); },
      update(dt, t) {
        spread += (params.spread - spread) * (1 - Math.exp(-10 * dt));
        LAYERS.forEach(([k]) => {
          const g = groups[k]; g.position.x = (g.userData.targetX || 0) * spread;
          tags[k].visible = spread > 0.25 && g.visible;
        });
        skin.g.visible = params.skin > 0.01 && spread < 0.15;
        const beat = Math.pow(Math.max(0, Math.sin(t * 7.5)), 6) * 0.18;
        heart.scale.copy(heartScale).multiplyScalar(1 + beat);
        brain.material.emissiveIntensity = 0.6 + 0.4 * Math.sin(t * 3);
      },
      readouts() {
        const on = LAYERS.filter(([k]) => params[k]).length;
        return [['Systems shown', `${on} of ${LAYERS.length}`]];
      },
    };
  },
};

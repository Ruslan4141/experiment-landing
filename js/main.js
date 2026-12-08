import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { disposeTree } from './lib.js';

import riemann from './chapters/01-riemann.js';
import accumulation from './chapters/02-accumulation.js';
import revolution from './chapters/03-revolution.js';
import work from './chapters/07-work.js';
import flux from './chapters/08-flux.js';
import gauss from './chapters/09-gauss.js';
import riemannBlog from './chapters/10-riemann-blog.js';

const CHAPTERS = [riemann, accumulation, revolution, work, flux, gauss, riemannBlog];
const HERO_BG = 'flux';

// ---------- math rendering ----------
function tex(src, display = false) {
  try { return window.katex.renderToString(src, { displayMode: display, throwOnError: false }); }
  catch { return src; }
}
function renderMathIn(html) {
  return html
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, s) => tex(s, true))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, s) => tex(s, false));
}

// ---------- three setup ----------
const viewport = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
viewport.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'label-layer';
viewport.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e1f);
scene.fog = new THREE.Fog(0x0b0e1f, 18, 40);

const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
camera.up.set(0, 0, 1);
camera.position.set(6, -8, 5);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.autoRotateSpeed = 0.8;

scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x1a1c33, 1.6));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(5, -6, 10); scene.add(key);
const rim = new THREE.DirectionalLight(0x88aaff, 0.9); rim.position.set(-6, 8, 4); scene.add(rim);

const root = new THREE.Group();
scene.add(root);

function resize() {
  const w = viewport.clientWidth, h = viewport.clientHeight;
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  labelRenderer.setSize(w, h);
  camera.aspect = w / Math.max(1, h);
  // In blog layout the scene is full-bleed behind the text: shift its centre into the free space on the left.
  const blog = document.body.classList.contains('blog-mode') && !document.body.classList.contains('clean') && window.innerWidth > 860;
  if (blog) camera.setViewOffset(w, h, (document.getElementById('panel').offsetWidth || 0) * 0.5, 0, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewport);

// ---------- UI ----------
const $ = (s) => document.querySelector(s);
const rail = $('#rail');
const panel = $('#panel');
const hero = $('#hero');

CHAPTERS.forEach((c, i) => {
  const a = document.createElement('a');
  a.href = '#/' + c.id; a.className = 'rail-step'; a.dataset.id = c.id;
  a.innerHTML = `<span class="num">${i + 1}</span><span class="name">${c.short}</span>`;
  rail.appendChild(a);
});
const heroList = $('#hero-list');
CHAPTERS.forEach((c, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<a href="#/${c.id}"><span class="num">${String(i + 1).padStart(2, '0')}</span><span><b>${c.title}</b><small>${c.kicker}</small></span></a>`;
  heroList.appendChild(li);
});

let current = null; // { chapter, inst, params, players }
let tweenCam = null;

function fmtVal(spec, v) {
  if (spec.format) return spec.format(v);
  const step = spec.step || 1;
  const d = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
  return Number(v).toFixed(d);
}

function buildControls(ch, params) {
  const wrap = $('#controls');
  wrap.innerHTML = '';
  const players = [];
  for (const spec of ch.controls) {
    const row = document.createElement('div');
    row.className = 'ctl ctl-' + spec.type;
    if (spec.type === 'range') {
      row.innerHTML = `<label><span class="ctl-label">${renderMathIn(spec.label)}</span><output></output></label>
        <div class="range-row">${spec.play ? '<button class="play" title="Animate">▶</button>' : ''}<input type="range" min="${spec.min}" max="${spec.max}" step="${spec.step || 1}"></div>`;
      const input = row.querySelector('input'), out = row.querySelector('output');
      input.value = params[spec.key];
      out.textContent = fmtVal(spec, params[spec.key]);
      const set = (v, fromPlayer) => {
        params[spec.key] = v; input.value = v; out.textContent = fmtVal(spec, v);
        current.inst.onChange && current.inst.onChange(spec.key, params);
        if (!fromPlayer && player) player.stop();
      };
      input.addEventListener('input', () => set(parseFloat(input.value), false));
      let player = null;
      if (spec.play) {
        const btn = row.querySelector('.play');
        player = {
          running: false, dir: 1, value: params[spec.key],
          start() { this.running = true; btn.textContent = '❚❚'; btn.classList.add('on'); this.value = params[spec.key]; if (this.value >= spec.max - 1e-9) this.value = spec.min; },
          stop() { this.running = false; btn.textContent = '▶'; btn.classList.remove('on'); },
          tick(dt) {
            if (!this.running) return;
            const span = spec.max - spec.min;
            this.value += this.dir * span * dt / (spec.play.duration || 5);
            if (this.value >= spec.max) {
              if (spec.play.mode === 'bounce') { this.value = spec.max; this.dir = -1; }
              else if (spec.play.mode === 'loop') this.value = spec.min;
              else { this.value = spec.max; this.stop(); }
            } else if (this.value <= spec.min && this.dir < 0) { this.value = spec.min; this.dir = 1; }
            let v = this.value;
            if ((spec.step || 1) >= 1) v = Math.round(v);
            if (v !== params[spec.key]) set(v, true);
          },
        };
        btn.addEventListener('click', () => (player.running ? player.stop() : player.start()));
        players.push(player);
        if (spec.play.auto) setTimeout(() => player.start(), 600);
      }
    } else if (spec.type === 'select') {
      row.innerHTML = `<label><span class="ctl-label">${renderMathIn(spec.label)}</span></label><div class="seg"></div>`;
      const seg = row.querySelector('.seg');
      for (const [val, lab] of spec.options) {
        const b = document.createElement('button');
        b.innerHTML = renderMathIn(lab); b.dataset.val = val;
        if (params[spec.key] === val) b.classList.add('on');
        b.addEventListener('click', () => {
          params[spec.key] = val;
          seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
          current.inst.onChange && current.inst.onChange(spec.key, params);
        });
        seg.appendChild(b);
      }
    } else if (spec.type === 'toggle') {
      row.innerHTML = `<label class="toggle"><input type="checkbox"><span class="sw"></span><span class="ctl-label">${renderMathIn(spec.label)}</span></label>`;
      const input = row.querySelector('input');
      input.checked = !!params[spec.key];
      input.addEventListener('change', () => { params[spec.key] = input.checked; current.inst.onChange && current.inst.onChange(spec.key, params); });
    }
    wrap.appendChild(row);
  }
  return players;
}

function setCamera(cam, instant) {
  const pos = new THREE.Vector3(...cam.pos), target = new THREE.Vector3(...(cam.target || [0, 0, 0]));
  if (instant) { camera.position.copy(pos); controls.target.copy(target); controls.update(); tweenCam = null; return; }
  tweenCam = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, k: 0 };
}

function loadChapter(id, { asHero = false } = {}) {
  const idx = Math.max(0, CHAPTERS.findIndex((c) => c.id === id));
  const ch = CHAPTERS[idx];
  if (current) {
    current.inst.dispose && current.inst.dispose();
    for (const o of [...root.children]) { root.remove(o); disposeTree(o); }
  }
  const params = {};
  for (const s of ch.controls) params[s.key] = s.value;
  const inst = ch.build({ root, params, camera, controls, renderer, scene });
  current = { chapter: ch, inst, params, players: [] };
  current.players = asHero ? [] : buildControls(ch, params);
  setCamera(ch.camera, !document.body.classList.contains('ready'));

  if (!asHero) {
    $('#kicker').textContent = `Step ${idx + 1} of ${CHAPTERS.length} · ${ch.kicker}`;
    $('#title').textContent = ch.title;
    $('#intro').innerHTML = renderMathIn(ch.intro);
    $('#formula').innerHTML = ch.formula ? tex(ch.formula, true) : '';
    $('#formula').hidden = !ch.formula;
    $('#tip').innerHTML = ch.tip ? renderMathIn('<b>Try this.</b> ' + ch.tip) : '';
    $('#tip').hidden = !ch.tip;
    $('#after').innerHTML = ch.after ? renderMathIn(ch.after) : '';
    document.body.classList.toggle('blog-mode', ch.layout === 'blog');
    resize();
    const prev = CHAPTERS[idx - 1], next = CHAPTERS[idx + 1];
    $('#prev').hidden = !prev; $('#next').hidden = !next;
    if (prev) { $('#prev').href = '#/' + prev.id; $('#prev').querySelector('span').textContent = prev.short; }
    if (next) { $('#next').href = '#/' + next.id; $('#next').querySelector('span').textContent = next.short; }
    rail.querySelectorAll('.rail-step').forEach((a, i) => {
      a.classList.toggle('active', i === idx);
      a.classList.toggle('done', i < idx);
    });
    document.title = `${ch.title} · Integration, visualized`;
    panel.scrollTop = 0;
    updateReadouts(true);
  }
}

let lastReadout = 0;
function updateReadouts(force) {
  if (!current || !current.inst.readouts) return;
  const now = performance.now();
  if (!force && now - lastReadout < 90) return;
  lastReadout = now;
  const rows = current.inst.readouts();
  const box = $('#readouts');
  if (box.children.length !== rows.length) {
    box.innerHTML = rows.map(() => '<div class="ro"><span class="k"></span><span class="v"></span></div>').join('');
  }
  rows.forEach(([k, v, cls], i) => {
    const el = box.children[i];
    const kk = el.querySelector('.k');
    if (kk.dataset.src !== k) { kk.dataset.src = k; kk.innerHTML = renderMathIn(k); }
    el.querySelector('.v').textContent = v;
    el.className = 'ro' + (cls ? ' ' + cls : '');
  });
}

function route() {
  const id = location.hash.replace(/^#\/?/, '');
  const known = CHAPTERS.some((c) => c.id === id);
  if (!known) {
    document.body.classList.add('hero-mode');
    document.body.classList.remove('blog-mode');
    resize();
    controls.autoRotate = true;
    loadChapter(HERO_BG, { asHero: true });
  } else {
    document.body.classList.remove('hero-mode');
    controls.autoRotate = $('#btn-rotate').classList.contains('on');
    loadChapter(id);
  }
}
window.addEventListener('hashchange', route);

// toolbar
$('#btn-rotate').addEventListener('click', (e) => { e.currentTarget.classList.toggle('on'); controls.autoRotate = e.currentTarget.classList.contains('on'); });
$('#btn-reset').addEventListener('click', () => current && setCamera(current.chapter.camera));
$('#btn-clean').addEventListener('click', () => { document.body.classList.toggle('clean'); resize(); });
$('#btn-shot').addEventListener('click', () => {
  renderer.render(scene, camera);
  const a = document.createElement('a');
  a.download = `${current ? current.chapter.id : 'integration'}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
});
window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea')) return;
  if (e.key === 'h' || e.key === 'H') { document.body.classList.toggle('clean'); resize(); }
  if (e.key === 'r' || e.key === 'R') $('#btn-rotate').click();
  if (e.key === ' ' && current && current.players[0]) { e.preventDefault(); const p = current.players[0]; p.running ? p.stop() : p.start(); }
  if (e.key === 'ArrowRight' && !$('#next').hidden && !document.body.classList.contains('hero-mode')) location.hash = $('#next').getAttribute('href');
  if (e.key === 'ArrowLeft' && !$('#prev').hidden && !document.body.classList.contains('hero-mode')) location.hash = $('#prev').getAttribute('href');
  if (e.key === 'Escape') { document.body.classList.remove('clean'); resize(); }
});

// ---------- loop ----------
const clock = new THREE.Clock();
let elapsed = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  elapsed += dt;
  if (tweenCam) {
    tweenCam.k = Math.min(1, tweenCam.k + dt / 1.1);
    const e = tweenCam.k < 0.5 ? 4 * tweenCam.k ** 3 : 1 - (-2 * tweenCam.k + 2) ** 3 / 2;
    camera.position.lerpVectors(tweenCam.p0, tweenCam.p1, e);
    controls.target.lerpVectors(tweenCam.t0, tweenCam.t1, e);
    if (tweenCam.k >= 1) tweenCam = null;
  }
  if (current) {
    for (const p of current.players) p.tick(dt);
    current.inst.update && current.inst.update(dt, elapsed);
    if (!document.body.classList.contains('hero-mode')) updateReadouts();
  }
  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  requestAnimationFrame(frame);
}

resize();
route();
requestAnimationFrame(() => document.body.classList.add('ready'));
frame();

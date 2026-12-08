import riemann from './01-riemann.js';
import { fmt } from '../lib.js';

const f = (x) => 0.18 * x * x + 0.3;

export default {
  ...riemann,
  id: 'riemann-explained',
  short: 'Riemann, explained',
  title: 'Riemann sums, explained',
  kicker: 'Blog · A slow walk through the idea',
  layout: 'blog',
  intro: `
<p class="lede">How do you measure the area under a curve when nothing about the shape is a rectangle, a triangle or a circle? You cheat, carefully. You replace the curve with shapes you <em>can</em> measure, and then you make the cheat smaller and smaller until it disappears. That is the whole idea behind the definite integral.</p>

<h2>1. The question</h2>
<p>Take a function \\(f(x)\\) that stays above the axis on an interval \\([a,b]\\). We want the area of the region between the curve and the axis. In the 3D scene the curve is the gold line and the region we are after is the faint gold sheet behind the bars.</p>

<h2>2. Slice it into rectangles</h2>
<p>Cut \\([a,b]\\) into \\(n\\) equal pieces. Each piece has width</p>
$$\\Delta x = \\frac{b-a}{n}.$$
<p>On each piece, stand up one rectangle. Its width is \\(\\Delta x\\). For its height we pick one point \\(x_i^*\\) inside the piece and use \\(f(x_i^*)\\). The area of that rectangle is \\(f(x_i^*)\\,\\Delta x\\), and adding them all up gives the <strong>Riemann sum</strong>:</p>
$$S_n = \\sum_{i=1}^{n} f(x_i^*)\\,\\Delta x.$$

<h2>3. Where do we measure the height?</h2>
<p>That choice of \\(x_i^*\\) is the only freedom we have, and there are three common rules:</p>
<ul>
  <li><b>Left rule:</b> use the left edge of each piece, \\(x_i^* = a + (i-1)\\Delta x\\).</li>
  <li><b>Right rule:</b> use the right edge, \\(x_i^* = a + i\\,\\Delta x\\).</li>
  <li><b>Midpoint rule:</b> use the middle, \\(x_i^* = a + (i-\\tfrac12)\\Delta x\\).</li>
</ul>
<p>The pink dots in the scene show exactly where each height is measured. Switch between the rules below and watch the dots slide along the top edges of the bars.</p>

<h2>4. A worked example</h2>
<p>Let's do one by hand. Take \\(f(x)=0.18x^2+0.3\\) on \\([0,4]\\) with \\(n=4\\), so \\(\\Delta x = 1\\).</p>
<table class="calc">
  <tr><th>Rule</th><th>Heights used</th><th>Sum \\(S_4\\)</th></tr>
  <tr><td>Left</td><td>\\(f(0),f(1),f(2),f(3)\\) = 0.30, 0.48, 1.02, 1.92</td><td>3.72</td></tr>
  <tr><td>Right</td><td>\\(f(1),f(2),f(3),f(4)\\) = 0.48, 1.02, 1.92, 3.18</td><td>6.60</td></tr>
  <tr><td>Midpoint</td><td>\\(f(0.5),\\dots,f(3.5)\\) = 0.345, 0.705, 1.425, 2.505</td><td>4.98</td></tr>
</table>
<p>The true area is \\(\\int_0^4 (0.18x^2+0.3)\\,dx = 0.06\\cdot 4^3 + 0.3\\cdot 4 = 5.04\\). Because this function is increasing, the left rule always comes in low (every bar sits under the curve) and the right rule always comes in high. The midpoint rule lands much closer, at 4.98, because the overshoot and undershoot inside each bar nearly cancel.</p>

<h2>5. Try it yourself</h2>
<p>The controls below drive the 3D scene. The table under them is the same worked example, recomputed live for whatever \\(n\\) and rule you choose (it lists every rectangle while \\(n \\le 8\\)).</p>`,
  formula: '\\int_a^b f(x)\\,dx \\;=\\; \\lim_{n\\to\\infty} \\sum_{i=1}^{n} f(x_i^*)\\,\\Delta x',
  after: `
<h2>6. Why the sums converge</h2>
<p>Press ▶ next to the slider and watch \\(n\\) grow. Each bar gets thinner, so the little sliver of error on top of each bar shrinks. There are more slivers, but they shrink faster than they multiply.</p>
<p>You can see it in the error readout. For the left and right rules the error is roughly proportional to \\(1/n\\): double \\(n\\) and the error halves. For the midpoint rule it is proportional to \\(1/n^2\\): double \\(n\\) and the error drops to a quarter. Try \\(n=10\\) and then \\(n=20\\) with each rule.</p>
<p>Whatever rule you pick, the sums all head to the same number as \\(n\\to\\infty\\). That shared limit is what we <em>define</em> as the definite integral.</p>

<h2>Takeaway</h2>
<p>An integral is a sum of tiny pieces, \\(f(x)\\,dx\\), taken to the limit. Every step later on this site uses the same move: volumes stack disks, line integrals add up \\(\\mathbf F\\cdot d\\mathbf r\\) along a curve, and flux adds up \\(\\mathbf F\\cdot\\mathbf n\\,dS\\) over little patches. Once you trust the rectangles, you can trust all of them.</p>`,
  tip: '',
  camera: { pos: [2, -7.6, 3.2], target: [2, 0, 1.2] },
  controls: riemann.controls.map((c) => (c.key === 'fn' ? { ...c, value: 'parab' } : c.key === 'n' ? { ...c, value: 4 } : c)),
  build(ctx) {
    const inst = riemann.build(ctx);
    const { params } = ctx;
    const base = inst.readouts;
    inst.readouts = () => {
      const rows = base();
      if (params.fn !== 'parab' || params.n > 8) return rows;
      const n = params.n, dx = 4 / n, off = params.rule === 'left' ? 0 : params.rule === 'mid' ? 0.5 : 1;
      const parts = [];
      for (let i = 0; i < n; i++) { const x = (i + off) * dx; parts.push([`Rectangle ${i + 1}: \\(f(${fmt(x, 2)})\\cdot${fmt(dx, 2)}\\)`, fmt(f(x) * dx, 4)]); }
      return [...parts, ...rows];
    };
    return inst;
  },
};

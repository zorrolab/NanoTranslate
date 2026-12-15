import { byId } from './dom.js';

const root = document.documentElement;

// The illustration belongs only to an empty result. Draw once per appearance.
function lake() {
  const canvas = byId('lake'),
    ctx = canvas.getContext('2d');
  const night = root.dataset.theme === 'dark';
  const paint = night
    ? ['#566c6b', '#486966', '#38605b', '#326158', '#1c423d', '#112e2b', '#0e2424']
    : ['#d5e4e2', '#c5dcd7', '#afd1ca', '#94bcb3', '#7ba79c', '#558b7f', '#356a5e'];
  const paper = night ? '#1d2324' : '#f8faf9',
    bright = night ? '#b7e5cd' : '#58a993';
  let seed = 31415;
  function rnd() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function fill(c, a = 1) {
    ctx.globalAlpha = a;
    ctx.fillStyle = c;
  }
  function polygon(points, c, a) {
    fill(c, a);
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }
  function line(points, c, a = 1, width = 0.6) {
    ctx.lineWidth = width;
    ctx.strokeStyle = c;
    ctx.globalAlpha = a;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, 740, 350);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 740, 270);
  ctx.clip();
  const sunX = 472,
    sunY = 86;
  const box = canvas.getBoundingClientRect();
  const aspect = box.width ? (box.width * 350) / (740 * box.height) : 1;
  const sun = aspect < 0.85 ? 29 : 26;
  if (night)
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 740,
        y = 18 + rnd() * 128;
      fill(bright, 0.2 + rnd() * 0.52);
      ctx.beginPath();
      ctx.arc(x, y, 0.29 + rnd() * 0.81, 0, Math.PI * 2);
      ctx.fill();
    }
  fill(bright, night ? 0.82 : 0.69);
  ctx.beginPath();
  ctx.ellipse(sunX, sunY, sun, sun * aspect, 0, 0, Math.PI * 2);
  ctx.fill();
  // Across the valley, haze reduces contrast on distant ridges.
  for (let i = 0; i < 19; i++) {
    const y = 121 + rnd() * 43,
      x = 350 + rnd() * 360,
      w = rnd() * 74;
    line(
      [
        [x, y],
        [x + w, y],
      ],
      paper,
      0.68,
      0.35 + rnd() * 1.4,
    );
  }
  function pine(x, y, h, color, alpha) {
    const tree = [[x, y - h]];
    for (let side of [-1, 1]) {
      const points = [];
      for (let i = 1; i <= 13; i++) {
        const dy = i / 14,
          w = h * (0.12 + rnd() * 0.16) * dy;
        points.push(
          [x + side * w, y - h * (1 - dy)],
          [x + side * w * 0.31, y - h * (1 - dy + 0.025)],
        );
      }
      if (side === 1) {
        tree.push([x, y]);
        points.reverse();
      }
      tree.push(...points);
    }
    polygon(tree, color, alpha);
  }
  function ridge(nodes, c, opacity, rough, trees = 0) {
    const trace = [];
    function step(x0, y0, x1, y1, r) {
      if (x1 - x0 < 1.6) {
        trace.push([x0, y0]);
        return;
      }
      const m = (x0 + x1) / 2,
        my = (y0 + y1) / 2 + (rnd() - 0.5) * r;
      step(x0, y0, m, my, r * 0.63);
      step(m, my, x1, y1, r * 0.63);
    }
    for (let i = 1; i < nodes.length; i++) step(...nodes[i - 1], ...nodes[i], rough);
    const end = nodes.at(-1);
    trace.push(end);
    polygon([...trace, [end[0], 258], [nodes[0][0], 258]], c, opacity);
    if (trees)
      for (const [x, y] of trace) {
        if (rnd() < 0.8) pine(x, y + 3, 3 + rnd() * trees, c, 0.75);
      }
    for (let i = 0; i < 460; i++) {
      const [x, y] = trace[Math.floor(rnd() * trace.length)],
        l = rnd() * rnd() * 20;
      line(
        [
          [x, y + 2],
          [x - l * 0.65, y + 2 + l],
        ],
        paper,
        0.085,
        0.45,
      );
    }
  }
  ridge(
    [
      [-2, 140],
      [63, 169],
      [96, 153],
      [136, 175],
      [186, 140],
      [228, 153],
      [265, 132],
      [296, 144],
      [360, 110],
      [391, 119],
      [443, 162],
      [509, 134],
      [554, 113],
      [614, 135],
      [665, 88],
      [742, 131],
    ],
    paint[0],
    0.36,
    17,
  );
  ridge(
    [
      [-2, 166],
      [44, 155],
      [100, 194],
      [163, 170],
      [233, 125],
      [265, 157],
      [301, 151],
      [326, 165],
      [371, 157],
      [426, 187],
      [481, 167],
      [550, 141],
      [615, 160],
      [694, 109],
      [742, 92],
    ],
    paint[1],
    0.59,
    15,
  );
  ridge(
    [
      [-2, 130],
      [42, 151],
      [97, 161],
      [160, 193],
      [200, 176],
      [271, 188],
      [320, 166],
      [365, 181],
      [412, 207],
      [447, 203],
      [527, 172],
      [579, 184],
      [636, 139],
      [671, 150],
      [746, 101],
    ],
    paint[2],
    0.76,
    13,
    4,
  );
  ridge(
    [
      [-1, 162],
      [62, 195],
      [91, 187],
      [151, 199],
      [225, 211],
      [274, 214],
      [401, 224],
      [485, 207],
      [551, 205],
      [608, 165],
      [663, 172],
      [707, 139],
      [743, 138],
    ],
    paint[3],
    0.84,
    9,
    7,
  );
  // Thin mist above the lake, reflected by broken horizontal strokes.
  for (let i = 0; i < 1000; i++) {
    const x = rnd() * 740,
      y = 177 + rnd() * 58,
      w = rnd() * 128;
    line(
      [
        [x - w, y],
        [x + w, y],
      ],
      paper,
      (y - 174) / 740,
      rnd() * 1.4,
    );
  }
  ridge(
    [
      [-1, 169],
      [32, 182],
      [95, 213],
      [126, 206],
      [186, 230],
      [243, 235],
      [285, 242],
      [342, 243],
      [350, 245],
    ],
    paint[4],
    0.93,
    8,
    11,
  );
  ridge(
    [
      [441, 246],
      [525, 234],
      [567, 216],
      [608, 203],
      [667, 190],
      [716, 171],
      [743, 159],
    ],
    paint[4],
    0.95,
    8,
    13,
  );
  fill(paper, 1);
  ctx.fillRect(0, 246, 740, 200);
  for (let i = 0; i < 280; i++) {
    const x = rnd() * 740,
      y = 246 + Math.pow(rnd(), 2) * 23,
      l = 1 + rnd() * 53;
    line(
      [
        [x - l, y],
        [x + l, y],
      ],
      paint[3],
      0.13 + rnd() * 0.12,
      0.25 + rnd() * 0.65,
    );
  }
  ctx.restore();
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 740,
      y = 250 + Math.pow(rnd(), 2) * 40,
      l = 1 + rnd() * 23;
    line(
      [
        [x - l, y],
        [x + l, y],
      ],
      paint[3],
      0.18,
      0.4 + rnd() * 0.5,
    );
  }
  for (const [x, y, w, dir] of [
    [304, 103, 13, -1],
    [327, 92, 9, 1],
    [345, 87, 6, -1],
    [287, 90, 7, 1],
    [245, 118, 6, -1],
  ]) {
    const col = night ? bright : paint[6];
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w * 0.5, y - 1, x, y + w * 0.27);
    ctx.quadraticCurveTo(x + w / 2, y - w * 0.25, x + w, y - w * 0.16 * dir);
    ctx.strokeStyle = col;
    ctx.lineWidth = w * 0.135;
    ctx.globalAlpha = 0.9;
    ctx.stroke();
  }
  function bank(points, c) {
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1],
        [x1, y1] = points[i];
      for (let x = x0; x < x1; x += 1 + rnd() * 3) {
        const y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
        pine(x, y + 3, (0.35 + rnd() * 0.8) * (256 - y) * 0.77, c, 0.78 + rnd() * 0.2);
      }
    }
    polygon(points, c, 1);
  }
  bank(
    [
      [-1, 209],
      [57, 236],
      [107, 244],
      [147, 245],
      [187, 253],
      [0, 253],
    ],
    paint[5],
  );
  bank(
    [
      [563, 254],
      [604, 246],
      [645, 235],
      [676, 229],
      [708, 215],
      [742, 205],
      [742, 254],
    ],
    paint[5],
  );
  for (const [x, y, h] of [
    [8, 237, 65],
    [30, 243, 43],
    [44, 241, 72],
    [59, 249, 59],
    [68, 249, 35],
    [644, 250, 28],
    [669, 251, 37],
    [690, 247, 52],
    [704, 247, 33],
    [725, 247, 89],
    [739, 248, 62],
  ])
    pine(x, y, h, paint[6], 1);
  polygon(
    [
      [0, 224],
      [68, 248],
      [101, 255],
      [0, 255],
    ],
    paint[6],
    1,
  );
  polygon(
    [
      [606, 256],
      [684, 246],
      [742, 216],
      [742, 256],
    ],
    paint[6],
    1,
  );
  // A single skiff, mast and sail.
  for (let i = 0; i < 29; i++) {
    const y = 247 + rnd() * 35,
      x = sunX + rnd() * 32 - 16;
    line(
      [
        [x - 4 - rnd() * 9, y],
        [x + 3 + rnd() * 6, y],
      ],
      bright,
      night ? 0.21 : 0.32,
      0.74,
    );
  }
  const boat = night ? '#101f20' : paint[6];
  polygon(
    [
      [367, 262],
      [412, 262],
      [404, 266],
      [376, 266],
    ],
    boat,
    1,
  );
  polygon(
    [
      [391, 223],
      [391, 260],
      [372, 260],
    ],
    night ? '#bbdbcb' : '#fcfffd',
    0.94,
  );
  polygon(
    [
      [393, 238],
      [406, 260],
      [393, 260],
    ],
    bright,
    0.88,
  );
  line(
    [
      [392, 221],
      [392, 263],
    ],
    boat,
    1,
    1.1,
  );
  for (let i = 0; i < 11; i++) {
    const y = 268 + rnd() * 12,
      x = 390 + rnd() * 18 - 9;
    line(
      [
        [x - 7, y],
        [x + 7, y],
      ],
      paint[4],
      0.46,
      0.6,
    );
  }
  ctx.globalAlpha = 1;
}

let frame = 0;

function paintLake() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (byId('result').dataset.view === 'empty') lake();
  });
}
new ResizeObserver(paintLake).observe(byId('lake'));
new MutationObserver(paintLake).observe(root, {
  attributes: true,
  attributeFilter: ['data-theme'],
});

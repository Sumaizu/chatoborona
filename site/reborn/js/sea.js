import { SIZE, inside } from './field.js';
import { CELL, EDGE, MOUTH, mouthsOf, roadLines } from './terrain.js';

const HALF = 0.4;
const PLANK = 5;
const GAP = 0.55;
const POST_STEP = 1;
const SHORE = 74;
const SHADOW = [5.2, 8.2];
const SWELL = 160;
const WRECK = { margin: 6, front: 4, bow: 0.28, rim: 4, hold: 18, ramp: 9 };
const WAVE_RATE = 15;
const WATER = { foam: [244, 251, 255], sand: [106, 245, 208], shallow: [10, 186, 174], middle: [5, 117, 146],
  deep: [9, 65, 99], abyss: [6, 33, 65], under: [2, 17, 38] };
const WOOD = { road: ['#d69551', '#e1a45b', '#d89b54', '#ecb56c', '#dfa05a'],
  lower: ['#5a412a', '#634830', '#523b26', '#6a4d33'], pier: ['#8f6c45', '#9a774d', '#86643f', '#a07c52'],
  beam: '#2b1c10', grain: 'rgba(52, 30, 12, .3)', shine: 'rgba(255, 236, 200, .16)', nail: '#2a2018' };
const HULL = { deck: ['#6e4f30', '#775535', '#664829', '#80603c'], rope: '#c2a878' };

const field = (v) => EDGE + v * CELL;
const local = (v) => v * CELL;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const step = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function hash(a, b, c) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise(x, y, seed, period = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), tx = x - ix, ty = y - iy;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const wrap = (v) => (period ? ((v % period) + period) % period : v);
  const a = hash(wrap(ix), wrap(iy), seed), b = hash(wrap(ix + 1), wrap(iy), seed);
  const c = hash(wrap(ix), wrap(iy + 1), seed), d = hash(wrap(ix + 1), wrap(iy + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

const ridge = (x, y, seed) => Math.pow(1 - Math.abs(2 * noise(x, y, seed) - 1), 7);
export const fbm = (x, y, seed) => 0.5 * noise(x / 46, y / 46, seed) + 0.3 * noise(x / 19, y / 19, seed + 1)
  + 0.2 * noise(x / 7, y / 7, seed + 2);

export function centerline(points, place, sharp = null) {
  const p = [];
  for (const [x, y] of points) {
    const q = [place(x), place(y)], a = p[p.length - 2], b = p[p.length - 1];
    if (a && Math.abs((b[0] - a[0]) * (q[1] - b[1]) - (b[1] - a[1]) * (q[0] - b[0])) < 1e-6) p[p.length - 1] = q;
    else p.push(q);
  }
  const out = [p[0]], line = (to) => {
    const from = out[out.length - 1], n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.5));
    for (let i = 1; i <= n; i++) out.push([from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n]);
  };
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]], ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const flat = sharp && Math.abs(b[0] - place(sharp[0])) < 1e-6 && Math.abs(b[1] - place(sharp[1])) < 1e-6;
    const bc = Math.hypot(c[0] - b[0], c[1] - b[1]), r = flat ? 0 : Math.min(CELL * 0.9, ab / 2, bc / 2);
    const u = [(b[0] - a[0]) / ab, (b[1] - a[1]) / ab], v = [(c[0] - b[0]) / bc, (c[1] - b[1]) / bc];
    line([b[0] - u[0] * r, b[1] - u[1] * r]);
    const center = [b[0] - u[0] * r + v[0] * r, b[1] - u[1] * r + v[1] * r], n = Math.ceil(r * 1.6 / 0.5);
    for (let k = 1; k <= n; k++) {
      const f = k / n * Math.PI / 2;
      out.push([center[0] - v[0] * r * Math.cos(f) + u[0] * r * Math.sin(f),
        center[1] - v[1] * r * Math.cos(f) + u[1] * r * Math.sin(f)]);
    }
  }
  line(p[p.length - 1]);
  const s = [0];
  for (let i = 1; i < out.length; i++) {
    s.push(s[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  }
  return { points: out, s, length: s[s.length - 1] };
}

export function pointAt(line, d) {
  const { points, s } = line;
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid] <= d) lo = mid;
    else hi = mid;
  }
  const a = points[lo], b = points[hi], span = s[hi] - s[lo] || 1, t = clamp((d - s[lo]) / span);
  const tx = (b[0] - a[0]) / span, ty = (b[1] - a[1]) / span, l = Math.hypot(tx, ty) || 1;
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, tx: tx / l, ty: ty / l };
}

function trail(g, line) {
  g.beginPath();
  line.points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
}

function junction(ctx, battle, lines) {
  if (lines.length < 2) return;
  const [mx, my] = battle.path[battle.merge], [nx, ny] = battle.path[battle.merge + 1] || battle.path[battle.merge];
  const cx = field(mx + 0.5), cy = field(my + 0.5), half = CELL / 2, span = Math.hypot(nx - mx, ny - my) || 1;
  const t = [(nx - mx) / span, (ny - my) / span], n = [-t[1], t[0]], rail = CELL * HALF + RAIL.off;
  const entries = [battle.path[battle.merge - 1], battle.path[battle.merge + 1],
    battle.branch && battle.branch[battle.branch.length - 1]].filter(Boolean).map(([x, y]) => (x - mx) + ',' + (y - my));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.rect(-half, -half, half * 2, half * 2);
  ctx.clip();
  ctx.fillStyle = WOOD.beam;
  ctx.fillRect(-half, -half, half * 2, half * 2);
  for (let k = -7, i = 0; k <= 7; k++, i++) {
    const o = k * PLANK, a = [t[0] * (o + GAP / 2), t[1] * (o + GAP / 2)], b = [t[0] * (o + PLANK - GAP / 2),
      t[1] * (o + PLANK - GAP / 2)];
    ctx.beginPath();
    ctx.moveTo(a[0] + n[0] * half, a[1] + n[1] * half);
    ctx.lineTo(b[0] + n[0] * half, b[1] + n[1] * half);
    ctx.lineTo(b[0] - n[0] * half, b[1] - n[1] * half);
    ctx.lineTo(a[0] - n[0] * half, a[1] - n[1] * half);
    ctx.closePath();
    plankFill(ctx, WOOD.road[Math.floor(hash(i, mx * 31 + my, 67) * WOOD.road.length)], { x: a[0], y: a[1] }, { x: b[0], y: b[1] });
    grainAcross(ctx, a, b, n, 7000 + i);
    ctx.fillStyle = WOOD.nail;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse((a[0] + b[0]) / 2 + n[0] * side * (half - 3), (a[1] + b[1]) / 2 + n[1] * side * (half - 3), 0.45,
        0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.lineCap = 'round';
  const open = (dx, dy) => entries.includes(dx + ',' + dy);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (open(dx, dy)) continue;
    const ex = dx * rail, ey = dy * rail;
    railLine(ctx, [ex - dy * half, ey - dx * half], [ex + dy * half, ey + dx * half], RAIL.width);
  }
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    if (!open(sx, 0) || !open(0, sy)) continue;
    for (const [dx, dy, w, color] of [[0.7, 1.1, RAIL.width + 0.8, 'rgba(0, 0, 0, .35)'], [0, 0, RAIL.width + 0.6, '#3a2412'],
      [0, 0, RAIL.width, '#80562f'], [-0.3, -0.4, RAIL.width * 0.42, '#b98a54']]) {
      ctx.beginPath();
      ctx.moveTo(sx * rail + dx, sy * half + dy);
      ctx.quadraticCurveTo(sx * rail + dx, sy * rail + dy, sx * half + dx, sy * rail + dy);
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function linesOf(battle, place) {
  const lines = roadLines(battle).map((points) => points.slice()), branch = lines[1];
  if (branch) {
    const [x1, y1] = branch[branch.length - 1], [x0, y0] = branch[branch.length - 2];
    const span = Math.hypot(x1 - x0, y1 - y0), cut = Math.min(span * 0.9, HALF - 0.02);
    branch[branch.length - 1] = [x1 - (x1 - x0) / span * cut, y1 - (y1 - y0) / span * cut];
  }
  const [mx, my] = battle.path[battle.merge];
  return lines.map((points, k) => centerline(points, place, k || !branch ? null : [mx + 0.5, my + 0.5])).reverse();
}

export function canvasOf(side) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  return canvas;
}

function deckMaskOf(battle, res, W) {
  const shape = canvasOf(W), sg = shape.getContext('2d');
  sg.scale(res, res);
  sg.fillStyle = '#000';
  deckShape(sg, battle, 0, 0);
  const alpha = sg.getImageData(0, 0, W, W).data, covered = new Uint8Array(W * W), r = DECK.smooth * res;
  for (let i = 0; i < W * W; i++) covered[i] = alpha[i * 4 + 3] > 127 ? 1 : 0;
  const flip = (mask) => mask.map((v) => 1 - v);
  const grow = (mask) => distances(mask, W).map((v) => (v <= r ? 1 : 0));
  const shrink = (mask) => distances(flip(mask), W).map((v) => (v > r ? 1 : 0));
  return Uint8Array.from(grow(shrink(shrink(grow(covered)))));
}

function structureMask(battle, res, W, lines, covered) {
  const canvas = canvasOf(W), g = canvas.getContext('2d');
  g.scale(res, res);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = CELL * HALF * 2 + 1.2;
  g.strokeStyle = '#000';
  for (const line of lines) {
    trail(g, line);
    g.stroke();
  }
  g.fillStyle = '#000';
  const w = wreckOf(battle);
  if (w) {
    g.translate(-EDGE, -EDGE);
    g.translate(w.x, w.y);
    g.rotate(w.angle);
    hullPath(g, w);
    g.fill();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const data = g.getImageData(0, 0, W, W).data, solid = new Uint8Array(W * W);
  for (let i = 0; i < W * W; i++) solid[i] = data[i * 4 + 3] > 250 || covered[i] ? 1 : 0;
  return solid;
}

export function distances(solid, W) {
  const d = new Float32Array(W * W), far = 1e6, diag = Math.SQRT2;
  for (let i = 0; i < W * W; i++) d[i] = solid[i] ? 0 : far;
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!d[i]) continue;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) {
        v = Math.min(v, d[i - W] + 1);
        if (x > 0) v = Math.min(v, d[i - W - 1] + diag);
        if (x < W - 1) v = Math.min(v, d[i - W + 1] + diag);
      }
      d[i] = v;
    }
  }
  for (let y = W - 1; y >= 0; y--) {
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      if (!d[i]) continue;
      let v = d[i];
      if (x < W - 1) v = Math.min(v, d[i + 1] + 1);
      if (y < W - 1) {
        v = Math.min(v, d[i + W] + 1);
        if (x < W - 1) v = Math.min(v, d[i + W + 1] + diag);
        if (x > 0) v = Math.min(v, d[i + W - 1] + diag);
      }
      d[i] = v;
    }
  }
  return d;
}

function depthColor(t) {
  const stops = [WATER.sand, WATER.shallow, WATER.middle, WATER.deep, WATER.abyss], f = clamp(t) * (stops.length - 1);
  const lo = Math.floor(f), hi = Math.min(stops.length - 1, lo + 1);
  return mix(stops[lo], stops[hi], step(0, 1, f - lo));
}

function paintWater(res, W, solid, d) {
  const canvas = canvasOf(W), g = canvas.getContext('2d'), image = g.createImageData(W, W), data = image.data;
  const [sx, sy] = SHADOW.map((v) => Math.round(v * res));
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, k = i * 4, fx = x / res, fy = y / res;
      let color;
      if (solid[i]) color = mix(depthColor(0.3), WATER.under, 0.62 + 0.18 * noise(fx / 6, fy / 6, 21));
      else {
        const dist = d[i] / res, broad = fbm(fx, fy, 11), depth = clamp((dist + (broad - 0.5) * 34) / SHORE);
        color = depthColor(0.08 + depth * 0.92);
        const along = fx * 0.82 + fy * 0.57, across = -fx * 0.57 + fy * 0.82;
        const wave = Math.sin(along / 5.2 + noise(fx / 17, fy / 17, 12) * 7 + noise(across / 9, along / 30, 13) * 3);
        const crest = Math.pow(clamp(wave), 6) * (0.35 + 0.65 * noise(fx / 11, fy / 11, 14));
        const trough = Math.pow(clamp(-wave), 3) * 0.09;
        color = mix(color, [210, 240, 250], crest * (0.16 + 0.1 * (1 - depth)));
        color = mix(color, WATER.under, trough + (1 - broad) * 0.08);
        if (depth < 1) {
          const bend = noise(fx / 9, fy / 9, 22) * 3;
          const caustic = ridge(fx / 3.6 + bend, fy / 3.6, 23) + ridge(fx / 2.7, fy / 2.7 + bend, 24) * 0.7;
          color = mix(color, [214, 252, 246], clamp(caustic) * Math.pow(1 - depth, 1.35) * 0.46);
        }
        const sun = noise(fx / 2.3, fy / 1.4, 16);
        const glint = clamp(1.08 - Math.abs(fx - 0.38 * fy - 55) / 163 - fy / 490);
        const shine = glint * glint * crest;
        if (shine > 0.004) color = mix(color, [255, 240, 189], clamp(shine * (0.25 + 4 * step(0.48, 0.9, sun))));
        if (sun > 0.82 && crest > 0.2) color = mix(color, WATER.foam, (sun - 0.82) * 4 * crest);
        if (dist < 16) {
          const ox = x - sx, oy = y - sy;
          if (ox >= 0 && oy >= 0) {
            const shade = step(4.2 * res, -0.6 * res, d[oy * W + ox]) * 0.69;
            color = mix(color, WATER.under, shade);
          }
          const lace = noise(fx / 2.4, fy / 2.4, 20);
          const lip = 0.8 + lace * 3.3;
          const foam = step(lip + 1.1, lip - 0.7, dist) * (0.26 + 0.74 * sun);
          const ring = 3 + noise(fx / 8, fy / 8, 19) * 5.8 + lace * 1.4;
          const second = step(1.6, 0, Math.abs(dist - ring)) * step(0.33, 0.76, lace) * 0.76;
          color = mix(color, WATER.foam, Math.max(foam, second));
        }
      }
      data[k] = color[0];
      data[k + 1] = color[1];
      data[k + 2] = color[2];
      data[k + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

function openMask(solid, W) {
  const canvas = canvasOf(W), g = canvas.getContext('2d'), image = g.createImageData(W, W), data = image.data;
  for (let i = 0; i < W * W; i++) data[i * 4 + 3] = solid[i] ? 0 : 255;
  g.putImageData(image, 0, 0);
  return canvas;
}

const seas = new WeakMap();

function seaOf(battle, res) {
  const kept = seas.get(battle);
  if (kept && Math.abs(kept.res - res) < 0.01) return kept;
  const W = Math.round(SIZE * CELL * res), lines = linesOf(battle, local);
  const covered = deckMaskOf(battle, res, W), solid = structureMask(battle, res, W, lines, covered);
  const d = distances(solid, W);
  const open = openMask(solid, W), w = wreckOf(battle);
  const fresh = { res, W, surf: surfOf(d, W, res), blank: canvasOf(W), water: paintWater(res, W, solid, d), open, wreck: w,
    hull: w && hullTexture(battle, w, res, W), foam: w && foamOf(w, res, W, open),
    deck: paintDeck(battle, res, W, covered) };
  seas.set(battle, fresh);
  return fresh;
}

const scaleOf = (ctx) => Math.max(1, Math.abs(ctx.getTransform().a));

function plankFill(g, color, a, b) {
  g.fillStyle = color;
  g.fill();
  g.save();
  g.clip();
  const light = g.createLinearGradient(a.x, a.y, b.x, b.y);
  const forward = b.x - a.x + 1.4 * (b.y - a.y) > 0;
  const bright = 'rgba(255, 240, 172, .64)', dark = 'rgba(79, 31, 17, .48)';
  light.addColorStop(0, forward ? bright : dark);
  light.addColorStop(0.2, 'rgba(255, 221, 159, .09)');
  light.addColorStop(0.82, 'rgba(255, 221, 159, .05)');
  light.addColorStop(1, forward ? dark : bright);
  g.fillStyle = light;
  g.fill();
  g.restore();
}

function grainAcross(g, a, b, n, seed) {
  g.strokeStyle = WOOD.grain;
  g.lineWidth = 0.3;
  for (let k = 0; k < 3; k++) {
    const f = 0.28 + 0.44 * hash(seed, k, 71), wob = (hash(seed, k, 72) - 0.5) * 0.9;
    const x0 = a[0] + (b[0] - a[0]) * f, y0 = a[1] + (b[1] - a[1]) * f;
    g.beginPath();
    const start = 11 - 12 * hash(seed, k, 76);
    g.moveTo(x0 - n[0] * start, y0 - n[1] * start);
    g.quadraticCurveTo(x0 + wob * n[1], y0 - wob * n[0], x0 + n[0] * 11, y0 + n[1] * 11);
    g.stroke();
  }
}

const DECK = { round: 7, under: 4, inset: 0.6, fillet: 7, ragged: 2.2, band: 7, smooth: 4, light: [-0.6, -0.8], width: [[4.2, 5.2],
  [5.4, 6.6], [6.8, 8]], length: [9, 24], knots: 0.5 };
const REACH = { pier: 0, under: DECK.under, water: -DECK.inset };
const TONES = [
  [[142, 99, 71], [154, 112, 81], [132, 91, 65], [161, 116, 84]],
  [[124, 82, 57], [140, 94, 67], [117, 78, 59], [154, 103, 71]],
  [[114, 88, 77], [133, 102, 83], [111, 79, 68], [141, 106, 85]],
  [[143, 89, 56], [153, 101, 67], [130, 84, 60], [158, 105, 71]],
];

function decked(battle) {
  const cells = new Set(battle.road.map(([x, y]) => y * SIZE + x));
  battle.tiles.forEach((tile, cell) => {
    if (tile === 'pier') cells.add(cell);
  });
  return cells;
}

function quartersOf(battle) {
  const deck = decked(battle), road = new Set(battle.road.map(([x, y]) => y * SIZE + x)), linked = new Set();
  const at = ([x, y]) => y * SIZE + x, full = new Set();
  for (const line of [battle.path, battle.branch || []]) {
    if (!line.length) continue;
    full.add(at(line[0]));
    full.add(at(line[line.length - 1]));
    for (let i = 1; i < line.length; i++) {
      linked.add(at(line[i - 1]) + ':' + at(line[i]));
      linked.add(at(line[i]) + ':' + at(line[i - 1]));
    }
  }
  if (battle.branch && battle.branch.length) {
    const end = at(battle.branch[battle.branch.length - 1]), merge = at(battle.path[battle.merge]);
    linked.add(end + ':' + merge);
    linked.add(merge + ':' + end);
    full.add(merge);
  }
  const solid = (from, x, y) => !inside(x, y) || deck.has(y * SIZE + x) && !linked.has(from + ':' + (y * SIZE + x));
  const quarters = new Map();
  for (const cell of deck) {
    const x = cell % SIZE, y = Math.floor(cell / SIZE);
    const keep = !road.has(cell) || full.has(cell);
    const lonely = (nx, ny) => solid(cell, nx, ny) && [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .every(([dx, dy]) => (nx + dx === x && ny + dy === y) || !inside(nx + dx, ny + dy)
        || !deck.has((ny + dy) * SIZE + nx + dx));
    quarters.set(cell, [[-1, -1], [1, -1], [-1, 1], [1, 1]].filter(([sx, sy]) => {
      const a = solid(cell, x + sx, y), b = solid(cell, x, y + sy);
      return keep || a && b || (a || b) && solid(cell, x + sx, y + sy) || lonely(x + sx, y) || lonely(x, y + sy);
    }).map(([sx, sy]) => sx + ',' + sy));
  }
  return quarters;
}

function regionsOf(battle) {
  const deck = decked(battle), list = [], quarters = quartersOf(battle);
  const filled = (x, y, sx, sy) => inside(x, y) && (quarters.get(y * SIZE + x) || []).includes(sx + ',' + sy);
  const kind = (x, y) => {
    if (!inside(x, y)) return 'under';
    if (deck.has(y * SIZE + x)) return 'pier';
    return battle.tiles[y * SIZE + x] === 'lake' ? 'water' : 'under';
  };
  battle.tiles.forEach((tile, cell) => {
    const x = cell % SIZE, y = Math.floor(cell / SIZE);
    if (deck.has(cell)) {
      const l = kind(x - 1, y), r = kind(x + 1, y), t = kind(x, y - 1), b = kind(x, y + 1);
      const own = quarters.get(cell);
      if (own.length === 4) {
        const box = [x * CELL - REACH[l], y * CELL - REACH[t], (x + 1) * CELL + REACH[r], (y + 1) * CELL + REACH[b]];
        const corners = [];
        if (l === 'water' && t === 'water') corners.push([-1, -1]);
        if (r === 'water' && t === 'water') corners.push([1, -1]);
        if (l === 'water' && b === 'water') corners.push([-1, 1]);
        if (r === 'water' && b === 'water') corners.push([1, 1]);
        list.push({ cell, box, corners, water: { l, r, t, b } });
        return;
      }
      for (const key of own) {
        const [sx, sy] = key.split(',').map(Number), side = sx < 0 ? l : r, end = sy < 0 ? t : b, mid = CELL / 2;
        const box = [x * CELL + (sx < 0 ? -REACH[side] : mid), y * CELL + (sy < 0 ? -REACH[end] : mid),
          x * CELL + (sx < 0 ? mid : CELL + REACH[side]), y * CELL + (sy < 0 ? mid : CELL + REACH[end])];
        const water = { l: sx < 0 ? side : 'pier', r: sx > 0 ? side : 'pier', t: sy < 0 ? end : 'pier',
          b: sy > 0 ? end : 'pier' };
        list.push({ cell, box, corners: side === 'water' && end === 'water' ? [[sx, sy]] : [], water });
      }
    } else if (tile === 'lake') {
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (!filled(x + dx, y, -dx, dy) || !filled(x, y + dy, dx, -dy)) continue;
        const cx = (dx < 0 ? x : x + 1) * CELL, cy = (dy < 0 ? y : y + 1) * CELL, F = DECK.fillet;
        list.push({ cell, fillet: true, corner: [cx, cy], center: [cx - dx * F, cy - dy * F] });
      }
    }
  });
  return list;
}

function regionPath(g, region, ox, oy) {
  if (region.fillet) {
    const [cx, cy] = region.corner, [mx, my] = region.center;
    const a0 = Math.atan2(cy - my, 0), a1 = Math.atan2(0, cx - mx);
    let turn = a1 - a0;
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn <= -Math.PI) turn += Math.PI * 2;
    g.moveTo(ox + cx, oy + cy);
    g.lineTo(ox + mx, oy + cy);
    g.arc(ox + mx, oy + my, DECK.fillet, a0, a1, turn < 0);
    g.closePath();
    return;
  }
  const [x0, y0, x1, y1] = region.box;
  const r = (sx, sy) => (region.corners.some(([a, b]) => a === sx && b === sy) ? DECK.round : 0);
  g.moveTo(ox + x0 + r(-1, -1), oy + y0);
  g.arcTo(ox + x1, oy + y0, ox + x1, oy + y1, r(1, -1));
  g.arcTo(ox + x1, oy + y1, ox + x0, oy + y1, r(1, 1));
  g.arcTo(ox + x0, oy + y1, ox + x0, oy + y0, r(-1, 1));
  g.arcTo(ox + x0, oy + y0, ox + x1, oy + y0, r(-1, -1));
  g.closePath();
}

function deckShape(g, battle, ox, oy) {
  g.beginPath();
  for (const region of regionsOf(battle)) regionPath(g, region, ox, oy);
  g.fill();
  g.save();
  g.translate(ox, oy);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = CELL * HALF * 2 + DECK.band;
  g.strokeStyle = g.fillStyle;
  for (const line of linesOf(battle, local)) {
    trail(g, line);
    g.stroke();
  }
  g.restore();
}

function layoutOf(cell) {
  const along = hash(cell, 1, 220) < 0.5 ? 'x' : 'y', [low, high] = DECK.width[Math.floor(hash(cell, 2, 221) * 3)];
  const tone = TONES[Math.floor(hash(cell, 3, 222) * TONES.length)], rows = [];
  for (let a = -DECK.under - 1, i = 0; a < CELL + DECK.under + 1; i++) {
    const w = low + hash(cell, i, 223) * (high - low), joints = [];
    for (let u = -DECK.under - 1 - hash(cell, i, 224) * DECK.length[1], k = 0; u < CELL + DECK.under + 1; k++) {
      const len = DECK.length[0] + hash(cell * 31 + i, k, 225) * (DECK.length[1] - DECK.length[0]);
      joints.push([u, u + len, k]);
      u += len;
    }
    rows.push({ a0: a, a1: a + w, i, joints, color: tone[Math.floor(hash(cell, i, 226) * tone.length)] });
    a += w;
  }
  return { along, rows };
}

function ownerOf(deck, fx, fy) {
  const cx = Math.floor(fx / CELL), cy = Math.floor(fy / CELL);
  if (inside(cx, cy) && deck.has(cy * SIZE + cx)) return cy * SIZE + cx;
  let best = -1, gap = Infinity;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy;
      if (!inside(x, y) || !deck.has(y * SIZE + x)) continue;
      const ex = Math.max(x * CELL - fx, 0, fx - (x + 1) * CELL), ey = Math.max(y * CELL - fy, 0, fy - (y + 1) * CELL);
      if (ex + ey < gap) {
        gap = ex + ey;
        best = y * SIZE + x;
      }
    }
  }
  return best;
}

function plankColor(row, seg, cell, u, a, depth) {
  const seed = cell * 97 + row.i * 13 + seg[2], across = a - (row.a0 + row.a1) / 2, half = (row.a1 - row.a0) / 2;
  const base = row.color.map((v) => v * (0.92 + 0.16 * hash(seed, 0, 230)));
  let warp = noise(u / 13, across / 2 + seed * 0.7, 231) * 2.2 + noise(u / 4, across * 1.5 + seed, 232) * 0.5;
  let knot = 0;
  for (let k = 0; k < 2; k++) {
    if (hash(seed, k, 233) > DECK.knots) continue;
    const ku = seg[0] + 3 + hash(seed, k, 234) * (seg[1] - seg[0] - 6), ka = (hash(seed, k, 235) - 0.5) * half * 1.2;
    const r = Math.hypot((u - ku) / 1.5, across - ka), size = 0.7 + hash(seed, k, 236) * 0.7;
    warp += 2.4 * Math.exp(-r * r / (size * size * 9)) * Math.sign(across - ka || 1);
    knot = Math.max(knot, step(size * 1.3, size * 0.5, r) + 0.35 * step(size * 2.6, size * 1.2, r)
      * (0.5 + 0.5 * Math.sin(r * 6)));
  }
  const ring = 0.5 + 0.5 * Math.sin((across * 1.9 + warp) * 2.6), grain = ring * ring * ring * ring;
  let color = mix(base, base.map((v) => v * 0.66), grain * 0.55);
  color = mix(color, [255, 240, 214], (noise(u / 0.9, across * 3, 237) - 0.5) * 0.14);
  color = mix(color, [92, 56, 28], Math.min(1, knot) * 0.75);
  const side = across / half, edge = step(0.72, 1, Math.abs(side));
  const lit = (rowLight) => (rowLight > 0 ? mix(color, [255, 242, 220], edge * rowLight * 0.3)
    : mix(color, [40, 24, 12], edge * -rowLight * 0.55));
  return { color, lit, side, seed, end: Math.min(u - seg[0], seg[1] - u), depth };
}

function paintDeck(battle, res, W, covered) {
  const outside = covered.map((v) => 1 - v);
  const depthOf = distances(outside, W), canvas = canvasOf(W), g = canvas.getContext('2d');
  const image = g.createImageData(W, W), data = image.data, layouts = new Map(), deck = decked(battle);
  const layout = (cell) => layouts.get(cell) || layouts.set(cell, layoutOf(cell)).get(cell);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, k = i * 4;
      if (!covered[i]) continue;
      const fx = x / res, fy = y / res, cell = ownerOf(deck, fx, fy);
      if (cell < 0) continue;
      const plan = layout(cell), x0 = cell % SIZE * CELL, y0 = Math.floor(cell / SIZE) * CELL;
      const u = plan.along === 'x' ? fx - x0 : fy - y0, a = plan.along === 'x' ? fy - y0 : fx - x0;
      const row = plan.rows.find((r) => a >= r.a0 && a < r.a1), depth = depthOf[i] / res;
      if (!row) continue;
      const seg = row.joints.find((j) => u >= j[0] && u < j[1]);
      if (!seg || depth < hash(cell * 97 + row.i, seg[2], 238) * DECK.ragged) continue;
      const wood = plankColor(row, seg, cell, u, a, depth);
      const facing = plan.along === 'x' ? -DECK.light[1] : -DECK.light[0];
      let color = wood.lit(Math.sign(wood.side) * facing);
      const seam = Math.min(Math.abs(a - row.a0), Math.abs(row.a1 - a));
      color = mix(color, [34, 20, 10], step(0.55, 0.1, seam) * 0.85);
      color = mix(color, [34, 20, 10], step(0.6, 0.1, wood.end) * 0.8);
      const lip = Math.min(Math.abs(fx - x0 - CELL * Math.round((fx - x0) / CELL)),
        Math.abs(fy - y0 - CELL * Math.round((fy - y0) / CELL)));
      color = mix(color, [30, 18, 8], step(0.5, 0.05, lip) * 0.7);
      for (const end of [seg[0] + 1.6, seg[1] - 1.6]) {
        for (const off of [-0.5, 0.5]) {
          const r = Math.hypot(u - end, a - ((row.a0 + row.a1) / 2 + off * (row.a1 - row.a0) * 0.55));
          if (r < 0.55) color = mix(color, r < 0.22 ? [170, 166, 156] : [46, 36, 28], step(0.55, 0.3, r));
        }
      }
      color = mix(color, [58, 50, 34], step(3.2, 0, depth) * 0.4);
      data[k] = color[0];
      data[k + 1] = color[1];
      data[k + 2] = color[2];
      data[k + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

const FENCES = ['rail', 'double', 'picket', 'broken', 'stubs', 'plain'];

function railLine(g, p, q, width = 2.8) {
  for (const [dx, dy, w, color] of [[0.7, 1.1, width + 0.8, 'rgba(0, 0, 0, .35)'], [0, 0, width + 0.6, '#3a2412'],
    [0, 0, width, '#80562f'], [-0.3, -0.4, width * 0.42, '#b98a54']]) {
    g.beginPath();
    g.moveTo(p[0] + dx, p[1] + dy);
    g.lineTo(q[0] + dx, q[1] + dy);
    g.lineWidth = w;
    g.strokeStyle = color;
    g.stroke();
  }
}

function postCap(g, x, y, angle, w, h) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = 'rgba(0, 0, 0, .4)';
  g.fillRect(-w / 2 + 0.7, -h / 2 + 1, w, h);
  const wood = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  wood.addColorStop(0, '#c0915a');
  wood.addColorStop(1, '#5e3e20');
  g.fillStyle = wood;
  g.fillRect(-w / 2, -h / 2, w, h);
  g.strokeStyle = '#2e1c0e';
  g.lineWidth = 0.5;
  g.strokeRect(-w / 2 + 0.25, -h / 2 + 0.25, w - 0.5, h - 0.5);
  g.restore();
}

function fence(g, edge) {
  const { a, b, out, kind, seed } = edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (kind === 'plain' || len < 6) return;
  const t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], angle = Math.atan2(t[1], t[0]);
  const at = (d, inset) => [a[0] + t[0] * d - out[0] * inset, a[1] + t[1] * d - out[1] * inset];
  g.save();
  g.lineCap = 'butt';
  if (kind === 'stubs') {
    for (let d = 4 + hash(seed, 1, 490) * 4; d < len - 3; d += 7 + hash(seed, Math.round(d), 491) * 7) {
      const reach = 4 + hash(seed, Math.round(d), 492) * 7, tilt = (hash(seed, Math.round(d), 493) - 0.5) * 0.5;
      const [x, y] = at(d, -reach / 2 + 2), turn = Math.atan2(out[1], out[0]) + tilt;
      plankAt(g, x, y, reach + 4, 3 + hash(seed, Math.round(d), 494) * 1.2, turn,
        WOOD.road[Math.floor(hash(seed, Math.round(d), 495) * WOOD.road.length)]);
      shards(g, x + out[0] * reach / 2, y + out[1] * reach / 2, 3, 2.5, seed + Math.round(d));
    }
  } else if (kind === 'picket') {
    railLine(g, at(1, 2.2), at(len - 1, 2.2), 1.6);
    for (let d = 1.6; d < len - 1; d += 3.4) postCap(g, ...at(d, 1.6), angle, 2.2, 4.4);
  } else if (kind === 'double') {
    railLine(g, at(0, 1), at(len, 1));
    railLine(g, at(0, 4.2), at(len, 4.2));
    for (let d = 0; d <= len + 0.1; d += len / Math.max(1, Math.round(len / 12))) postCap(g, ...at(d, 2.6), angle, 2.8, 6);
  } else if (kind === 'broken') {
    const cut = len * (0.3 + hash(seed, 2, 496) * 0.25), gap = 5 + hash(seed, 3, 497) * 5;
    railLine(g, at(0, 1.2), at(cut, 1.2));
    railLine(g, at(Math.min(len, cut + gap), 1.2), at(len, 1.2));
    shards(g, ...at(cut, 1.2), 4, 2, seed);
    shards(g, ...at(Math.min(len, cut + gap), 1.2), 4, 2, seed + 1);
    postCap(g, ...at(0, 1.2), angle, 3, 3);
    postCap(g, ...at(len, 1.2), angle, 3, 3);
  } else {
    railLine(g, at(0, 1.2), at(len, 1.2));
    for (let d = 0; d <= len + 0.1; d += len / Math.max(1, Math.round(len / 12))) postCap(g, ...at(d, 1.2), angle, 3.2, 3.2);
  }
  g.restore();
}

function paintPiers(ctx, battle, deck) {
  const ox = EDGE, oy = EDGE, regions = regionsOf(battle), side = SIZE * CELL;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(deck, ox, oy, side, side);
  ctx.imageSmoothingEnabled = smooth;
  const edges = [];
  const kindOf = (along, line, dir) => FENCES[Math.floor(hash(Math.floor(along / 3), line * 4 + dir, 485) * FENCES.length)];
  for (const region of regions) {
    if (region.fillet) continue;
    const [x0, y0, x1, y1] = region.box, w = region.water, R = DECK.round * 0.75, cx = region.cell % SIZE;
    const cy = Math.floor(region.cell / SIZE), corner = (sx, sy) => region.corners.some(([a, b]) => a === sx && b === sy);
    const add = (a, b, out, kind) => {
      edges.push({ a: [ox + a[0], oy + a[1]], b: [ox + b[0], oy + b[1]], out, kind, seed: region.cell * 4 + edges.length });
    };
    if (w.t === 'water') add([x0 + (corner(-1, -1) ? R : 3), y0], [x1 - (corner(1, -1) ? R : 3), y0], [0, -1], kindOf(cx, cy, 0));
    if (w.b === 'water') add([x0 + (corner(-1, 1) ? R : 3), y1], [x1 - (corner(1, 1) ? R : 3), y1], [0, 1], kindOf(cx, cy, 1));
    if (w.l === 'water') add([x0, y0 + (corner(-1, -1) ? R : 3)], [x0, y1 - (corner(-1, 1) ? R : 3)], [-1, 0], kindOf(cy, cx, 2));
    if (w.r === 'water') add([x1, y0 + (corner(1, -1) ? R : 3)], [x1, y1 - (corner(1, 1) ? R : 3)], [1, 0], kindOf(cy, cx, 3));
  }
  for (const edge of edges) fence(ctx, edge);
  for (const { a, b, out } of edges) {
    const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
    const drop = out[1] < 0 ? 1 : 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(4, 16, 28, .46)';
    ctx.beginPath();
    ctx.ellipse(3, 4, 3, 7.2, -0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38212a';
    ctx.fillRect(-2.6, -3, 5.2, drop + 3);
    ctx.fillStyle = '#91512d';
    ctx.fillRect(-2.2, -3, 1.6, drop + 3);
    ctx.fillStyle = '#deb877';
    ctx.fillRect(-2.8, -1.2, 5.6, 0.85);
    ctx.fillRect(-2.8, 0.2, 5.6, 0.65);
    for (const [r, fill] of [[3.1, '#37202a'], [2.55, '#ffda92'], [1.8, '#aa6338'], [0.8, '#653b28']]) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, -3, r, r * 0.79, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

const RAIL = { off: 0.9, width: 3.6, joint: 26 };

function rails(ctx, line, half, seed) {
  for (const side of [-1, 1]) {
    const points = [];
    for (let d = 0; d <= line.length; d += 1) {
      const p = pointAt(line, Math.min(d, line.length));
      points.push([p.x - p.ty * side * (half + RAIL.off), p.y + p.tx * side * (half + RAIL.off)]);
    }
    const path = (dx, dy) => {
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
    };
    for (const [dx, dy, width, color] of [[0.7, 1.1, RAIL.width + 0.8, 'rgba(0, 0, 0, .38)'],
      [0, 0, RAIL.width + 0.6, '#3a2412'], [0, 0, RAIL.width, '#824424'], [-0.25, -0.35, RAIL.width * 0.45, '#e7a659'],
      [-0.45, -0.6, 0.5, 'rgba(255, 228, 186, .55)']]) {
      path(dx, dy);
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    const shift = hash(seed, side + 2, 470) * RAIL.joint;
    for (let d = shift; d < line.length; d += RAIL.joint * (0.8 + hash(seed, Math.round(d), 471) * 0.4)) {
      const p = pointAt(line, d), x = p.x - p.ty * side * (half + RAIL.off), y = p.y + p.tx * side * (half + RAIL.off);
      ctx.strokeStyle = '#2a190c';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x - p.ty * RAIL.width / 2, y + p.tx * RAIL.width / 2);
      ctx.lineTo(x + p.ty * RAIL.width / 2, y - p.tx * RAIL.width / 2);
      ctx.stroke();
      ctx.fillStyle = '#cfc6b4';
      for (const k of [-2.2, 2.2]) {
        ctx.beginPath();
        ctx.arc(x + p.tx * k, y + p.ty * k, 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function paintBoardwalk(ctx, battle, lines) {
  const half = CELL * HALF;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.translate(2.4, 4.2);
  for (const line of lines) {
    trail(ctx, line);
    ctx.lineWidth = half * 2 + 6;
    ctx.strokeStyle = 'rgba(16, 10, 24, .49)';
    ctx.stroke();
  }
  ctx.restore();
  for (const line of lines) {
    trail(ctx, line);
    ctx.lineWidth = half * 2 + 1.6;
    ctx.strokeStyle = WOOD.beam;
    ctx.stroke();
  }
  lines.forEach((line, r) => {
    for (let s = 0, i = 0; s < line.length; s += PLANK, i++) {
      const a = pointAt(line, s + GAP / 2), b = pointAt(line, Math.min(line.length, s + PLANK - GAP / 2));
      const seed = r * 997 + i, wa = half - 0.3 + hash(seed, 3, 64) * 0.7, wb = half - 0.3 + hash(seed, 4, 64) * 0.7;
      const na = [-a.ty, a.tx], nb = [-b.ty, b.tx];
      ctx.beginPath();
      ctx.moveTo(a.x + na[0] * wa, a.y + na[1] * wa);
      ctx.lineTo(b.x + nb[0] * wa, b.y + nb[1] * wa);
      ctx.lineTo(b.x - nb[0] * wb, b.y - nb[1] * wb);
      ctx.lineTo(a.x - na[0] * wb, a.y - na[1] * wb);
      ctx.closePath();
      plankFill(ctx, WOOD.road[Math.floor(hash(seed, 5, 65) * WOOD.road.length)], a, b);
      grainAcross(ctx, [a.x, a.y], [b.x, b.y], na, seed);
      const m = pointAt(line, s + PLANK / 2);
      ctx.fillStyle = WOOD.nail;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(m.x - m.ty * side * (half - 2.4), m.y + m.tx * side * (half - 2.4), 0.45, 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  for (const line of lines) {
    trail(ctx, line);
    ctx.lineWidth = half * 1.38;
    ctx.strokeStyle = 'rgba(255, 215, 140, .16)';
    ctx.stroke();
  }
  lines.forEach((line, r) => rails(ctx, line, half, r));
  junction(ctx, battle, lines);
  ctx.restore();
}

function wreckOf(battle) {
  const spawns = mouthsOf(battle).filter((mouth) => mouth.spawn);
  if (!spawns.length) return null;
  const angle = spawns[0].angle, u = [Math.cos(angle), Math.sin(angle)], v = [-u[1], u[0]];
  const ox = spawns.reduce((sum, m) => sum + m.x, 0) / spawns.length;
  const oy = spawns.reduce((sum, m) => sum + m.y, 0) / spawns.length;
  let low = Infinity, high = -Infinity, back = 0;
  battle.tiles.forEach((tile, cell) => {
    if (tile !== 'mountain' && tile !== 'tunnel') return;
    const cx = field(cell % SIZE + 0.5) - ox, cy = field(Math.floor(cell / SIZE) + 0.5) - oy;
    const along = cx * v[0] + cy * v[1], depth = cx * u[0] + cy * u[1];
    low = Math.min(low, along - CELL / 2);
    high = Math.max(high, along + CELL / 2);
    back = Math.min(back, depth - CELL / 2);
  });
  const holes = spawns.map((m) => (m.x - ox) * v[0] + (m.y - oy) * v[1]);
  const light = [-0.6 * u[0] - 0.8 * u[1], -0.6 * v[0] - 0.8 * v[1]];
  return { x: ox, y: oy, angle, low: low - WRECK.margin, high: high + WRECK.margin, back: back - CELL * 0.4,
    front: WRECK.front, holes, spawns, light, seed: Math.round(ox * 3 + oy * 5) };
}

function hullPath(g, w, grow = 0) {
  const {low, high, front} = w, left = w.back + 5 - grow;
  const nose = (left + front) / 2 - 6, right = front + grow;
  const neck = Math.min(42, (high-low)*0.26);
  g.beginPath();
  g.moveTo(nose, low-grow);
  g.bezierCurveTo(nose+20,low+6,right-5,low+neck*0.47,right-2,low+neck);
  g.bezierCurveTo(right+1,low+neck+17,right+1,high-51,right-3,high-30);
  g.quadraticCurveTo(right-5,high-12,right-14,high-2);
  for (let i=1;i<12;i++) {
    const f=i/12, x=right-14+(left+13-right+14)*f;
    const end=high+grow+hash(i,1,414)*9-3-6*Math.abs(2*f-1);
    g.lineTo(x+1.6,end-6);
    g.lineTo(x,end);
  }
  g.lineTo(left+13,high-7);
  g.bezierCurveTo(left-3,high-30,left+1,low+65,left+3,low+neck);
  g.quadraticCurveTo(left+5,low+11,nose,low-grow);
  g.closePath();
}

function plankAt(g, x, y, len, wide, turn, color) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = 'rgba(2, 18, 38, .4)';
  g.fillRect(-len / 2 + 1.2, -wide / 2 + 1.6, len, wide);
  g.beginPath();
  g.moveTo(-len / 2, -wide / 2);
  g.lineTo(len / 2 - 1.5, -wide / 2);
  g.lineTo(len / 2, -wide / 2 + wide * 0.4);
  g.lineTo(len / 2 - 0.8, wide / 2);
  g.lineTo(-len / 2 + 0.6, wide / 2);
  g.closePath();
  const wood = g.createLinearGradient(0, -wide / 2, 0, wide / 2);
  wood.addColorStop(0, shadeOf(color, 0.25));
  wood.addColorStop(1, shadeOf(color, -0.35));
  g.fillStyle = wood;
  g.fill();
  g.strokeStyle = 'rgba(20, 12, 6, .6)';
  g.lineWidth = 0.4;
  g.stroke();
  g.restore();
}

function shadeOf(color, amount) {
  const n = parseInt(color.slice(1), 16), parts = [n >> 16, (n >> 8) & 255, n & 255];
  const out = parts.map((v) => Math.round(amount > 0 ? v + (255 - v) * amount : v * (1 + amount)));
  return 'rgb(' + out.join(', ') + ')';
}

function crate(g, x, y, size, turn, seed) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = 'rgba(0, 0, 0, .4)';
  g.fillRect(-size / 2 + 1.4, -size / 2 + 1.8, size, size);
  const top = g.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
  top.addColorStop(0, hash(seed, 1, 311) < 0.5 ? '#b08654' : '#a07a4a');
  top.addColorStop(1, '#6e4f30');
  g.fillStyle = top;
  g.fillRect(-size / 2, -size / 2, size, size);
  g.strokeStyle = '#3b2716';
  g.lineWidth = 0.8;
  g.strokeRect(-size / 2 + 0.5, -size / 2 + 0.5, size - 1, size - 1);
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(-size / 2 + 0.8, -size / 2 + 0.8);
  g.lineTo(size / 2 - 0.8, size / 2 - 0.8);
  g.stroke();
  g.restore();
}

function keg(g, x, y, r, turn) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = 'rgba(0, 0, 0, .4)';
  g.beginPath();
  g.ellipse(1.2, 1.6, r * 1.3, r, 0, 0, Math.PI * 2);
  g.fill();
  const wood = g.createLinearGradient(0, -r, 0, r);
  wood.addColorStop(0, '#c08c52');
  wood.addColorStop(0.5, '#8a5f34');
  wood.addColorStop(1, '#3e2714');
  g.fillStyle = wood;
  g.beginPath();
  g.ellipse(0, 0, r * 1.3, r, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2e2e34';
  for (const x0 of [-r * 0.75, r * 0.6]) g.fillRect(x0, -r, 0.9, r * 2);
  g.restore();
}

const HULL_WOOD = [[118, 84, 50], [128, 92, 56], [108, 76, 46], [134, 100, 62], [112, 86, 60], [100, 74, 50]];

function clearOfDoors(w, u, v, pad) {
  return !w.holes.some((h) => Math.abs(v - h) < CELL * HALF + pad && u > -WRECK.hold - pad);
}

function breachesOf(w) {
  const roll = (k, i = 0) => hash(w.seed, k * 7 + i, 321), list = [];
  for (let k = 0; k < 3; k++) {
    const v = w.low + (w.high - w.low) * (0.22 + k * 0.27 + roll(k, 3) * 0.08);
    if (w.holes.some((h) => Math.abs(v - h) < MOUTH.across + 10)) continue;
    list.push({ u: w.back + (w.front - w.back) * (0.35 + roll(k, 4) * 0.25), v, ru: 5 + roll(k, 5) * 3,
      rv: 6 + roll(k, 6) * 4, seed: w.seed + k * 17 });
  }
  return list;
}

function hullTexel(w, u, v, d, lit, breaches) {
  const rim = WRECK.rim;
  if (d < rim) {
    const across = d / rim, raise = Math.sin(across * Math.PI);
    const warp = noise(v / 11, d * 0.6, 371) * 2.4 + noise(v / 3, d * 2, 372) * 0.4;
    const ring = 0.5 + 0.5 * Math.sin((d * 2.4 + warp) * 2.6);
    let color = mix([96, 64, 36], [58, 38, 20], ring * ring * 0.6);
    color = mix(color, [14, 8, 4], (1 - raise) * 0.55);
    color = mix(color, [255, 232, 196], clamp(lit) * raise * 0.35);
    color = mix(color, [20, 12, 6], clamp(-lit) * 0.4);
    const bolt = Math.hypot(((v % 9) + 9) % 9 - 4.5, d - rim * 0.5);
    if (bolt < 0.7) color = mix(color, bolt < 0.3 ? [180, 176, 164] : [34, 34, 38], 0.85);
    color = mix(color, [70, 92, 70], step(0.62, 0.85, noise(u / 6, v / 6, 373)) * (1 - across) * 0.5);
    return color;
  }
  for (const b of breaches) {
    const du = (u - b.u) / b.ru, dv = (v - b.v) / b.rv, a = Math.atan2(dv, du);
    const r = Math.hypot(du, dv) / (0.78 + 0.32 * noise(Math.cos(a) * 2 + 3, Math.sin(a) * 2 + 3, b.seed));
    if (r < 1) {
      const beam = Math.abs(((v - b.v + 40) % 7) - 3.5) < 1.1;
      let color = beam ? mix([74, 50, 28], [24, 15, 8], r) : mix([6, 4, 2], [26, 17, 9], r * r);
      if (beam) color = mix(color, [150, 110, 66], clamp(lit) * 0.3 * (1 - r));
      return color;
    }
    if (r < 1.22) {
      const splinter = noise(a * 9, r * 5, b.seed + 1);
      if (splinter > 0.45) return mix([170, 128, 80], [92, 62, 34], (r - 1) / 0.22);
    }
  }
  const t = (v-w.low)/(w.high-w.low);
  u += 12*(t-0.32)**2 - 2.2*Math.sin(t*5) + 0.33*noise(v/6,u/9,82);
  const row = Math.floor((u - w.back) / 4.4), across = (u - w.back) / 4.4 - row - 0.5, px = across * 4.4;
  const len = 15 + hash(row, w.seed, 374) * 20, shift = hash(row, w.seed, 375) * len;
  const seg = Math.floor((v + shift) / len);
  const along = (v + shift) - seg * len, seed = row * 131 + seg;
  if (hash(seed, w.seed, 392) < 0.07 && clearOfDoors(w, u, v, 8) && d > rim + 3) {
    const ragged = 1.4 + noise(px * 2, seed, 393) * 2.2, end = Math.min(along, len - along);
    if (end > ragged) {
      const beam = Math.abs(((v - w.low) % 26 + 26) % 26 - 13) > 11.4;
      let color = beam ? [62, 42, 24] : mix([8, 5, 2], [30, 20, 11], step(2.2, 0, Math.abs(Math.abs(px) - 2.2)));
      if (beam) color = mix(color, [150, 110, 66], clamp(lit) * 0.3);
      return mix(color, [10, 6, 3], step(ragged + 1.6, ragged, end) * 0.5);
    }
    if (end > ragged - 0.9) return mix([176, 134, 84], [96, 64, 36], (end - ragged + 0.9) / 0.9);
  }
  const base = HULL_WOOD[Math.floor(hash(seed, w.seed, 376) * HULL_WOOD.length)];
  const tone = 1.04 + 0.41 * hash(seed, 1, 377);
  let warp = noise(v / 12, px / 1.6 + seed, 378) * 2.2 + noise(v / 4, px * 1.4 + seed, 379) * 0.5;
  let knot = 0;
  if (hash(seed, 2, 380) < 0.45) {
    const kv = 4 + hash(seed, 3, 381) * (len - 8), ka = (hash(seed, 4, 382) - 0.5) * 2.4;
    const r = Math.hypot((along - kv) / 1.5, px - ka);
    warp += 2.2 * Math.exp(-r * r / 4) * Math.sign(px - ka || 1);
    knot = step(1.1, 0.4, r) + 0.35 * step(2.4, 1.1, r) * (0.5 + 0.5 * Math.sin(r * 6));
  }
  const ring = 0.5 + 0.5 * Math.sin((px * 1.9 + warp) * 2.6);
  let color = mix(base.map((c) => c * tone), base.map((c) => c * 0.62), ring * ring * ring * 0.6);
  color = mix(color, [255, 238, 210], (noise(v / 0.9, px * 3, 383) - 0.5) * 0.14);
  color = mix(color, [60, 36, 18], Math.min(1, knot) * 0.7);
  if (hash(seed, 5, 384) < 0.3) {
    const c = (hash(seed, 6, 385) - 0.5) * 2.4 + (noise(v / 3, seed, 386) - 0.5) * 1.2;
    const start = hash(seed, 7, 387) * len * 0.5, end = start + len * (0.3 + hash(seed, 8, 388) * 0.4);
    if (Math.abs(px - c) < 0.32 && along > start && along < end) color = mix(color, [16, 9, 4], 0.8);
  }
  color = mix(color, [126, 124, 110], step(0.5, 0.82, fbm(u * 1.3, v * 1.3, 389)) * 0.38);
  color = mix(color, [74, 96, 66], step(0.68, 0.9, noise(u / 7, v / 7, 390)) * 0.4);
  if (noise(u / 0.8, v / 0.8, 391) > 0.92) color = mix(color, [226, 228, 214], 0.45);
  const seam = Math.min(Math.abs(Math.abs(across) - 0.5) * 4.4, along, len - along);
  color = mix(color, [24, 14, 6], step(0.55, 0.1, seam) * 0.85);
  const beam = Math.abs(((v - w.low) % 26 + 26) % 26 - 13);
  if (beam > 12.2 && Math.abs(px) < 0.5) color = mix(color, [36, 32, 30], 0.8);
  color = mix(color, [10, 6, 3], step(rim + 7, rim, d) * 0.6);
  color = mix(color, [255, 236, 204], clamp(lit) * step(rim + 2.5, rim, d) * 0.15);
  return color;
}

function hullTexture(battle, w, res, W) {
  const mask = canvasOf(W), mg = mask.getContext('2d');
  mg.setTransform(res, 0, 0, res, -EDGE * res, -EDGE * res);
  mg.translate(w.x, w.y);
  mg.rotate(w.angle);
  hullPath(mg, w);
  mg.fillStyle = '#000';
  mg.fill();
  const alpha = mg.getImageData(0, 0, W, W).data, outside = new Uint8Array(W * W);
  let x0 = W, y0 = W, x1 = 0, y1 = 0;
  for (let i = 0; i < W * W; i++) {
    outside[i] = alpha[i * 4 + 3] > 127 ? 0 : 1;
    if (outside[i]) continue;
    const x = i % W, y = Math.floor(i / W);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const depth = distances(outside, W), canvas = canvasOf(W), g = canvas.getContext('2d');
  const image = g.createImageData(W, W), data = image.data, breaches = breachesOf(w);
  const cos = Math.cos(w.angle), sin = Math.sin(w.angle), [lx, ly] = [-0.6, -0.8], reach = Math.round(1.5 * res);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (outside[i]) continue;
      const fx = x / res + EDGE - w.x, fy = y / res + EDGE - w.y;
      const u = fx * cos + fy * sin, v = -fx * sin + fy * cos, d = depth[i] / res;
      const sx = Math.min(W - 1, Math.max(0, x + Math.round(lx * reach)));
      const sy = Math.min(W - 1, Math.max(0, y + Math.round(ly * reach)));
      const lit = (depth[i] - depth[sy * W + sx]) / reach;
      const color = hullTexel(w, u, v, d, d < WRECK.rim ? -lit * 1.4 : -lit, breaches), k = i * 4;
      data[k] = color[0];
      data[k + 1] = color[1];
      data[k + 2] = color[2];
      data[k + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

function shards(g, x, y, count, spread, seed) {
  for (let k = 0; k < count; k++) {
    const a = hash(seed, k, 410) * Math.PI * 2, r = hash(seed, k, 411) * spread, len = 1.6 + hash(seed, k, 412) * 3;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r, turn = hash(seed, k, 413) * Math.PI;
    const dx = Math.cos(turn) * len, dy = Math.sin(turn) * len, nx = -dy / len * 0.45, ny = dx / len * 0.45;
    g.fillStyle = 'rgba(0, 0, 0, .35)';
    g.beginPath();
    g.moveTo(px - dx / 2 + 0.6, py - dy / 2 + 0.8);
    g.lineTo(px + dx / 2 + 0.6, py + dy / 2 + 0.8);
    g.lineTo(px + nx + 0.6, py + ny + 0.8);
    g.closePath();
    g.fill();
    g.fillStyle = hash(seed, k, 414) < 0.5 ? '#c49a62' : '#9a7044';
    g.beginPath();
    g.moveTo(px - dx / 2, py - dy / 2);
    g.lineTo(px + dx / 2, py + dy / 2);
    g.lineTo(px + nx, py + ny);
    g.lineTo(px - nx * 0.6, py - ny * 0.6);
    g.closePath();
    g.fill();
  }
}

function coil(g, x, y, r, seed) {
  g.fillStyle = 'rgba(0, 0, 0, .35)';
  g.beginPath();
  g.ellipse(x + 1.2, y + 1.6, r + 0.8, r * 0.85 + 0.8, 0, 0, Math.PI * 2);
  g.fill();
  g.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const rr = r * (1 - k * 0.28);
    for (const [width, color] of [[1.6, '#6e5a3a'], [0.9, HULL.rope]]) {
      g.beginPath();
      g.ellipse(x, y, rr, rr * 0.85, hash(seed, k, 420), 0, Math.PI * 2);
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke();
    }
  }
  g.beginPath();
  g.moveTo(x + r, y);
  g.quadraticCurveTo(x + r + 4, y + 3 + hash(seed, 1, 421) * 3, x + r + 7 + hash(seed, 2, 422) * 4, y + 1);
  g.lineWidth = 0.9;
  g.strokeStyle = HULL.rope;
  g.stroke();
}

function wreckage(g, w, roll) {
  const { low, high, back, front } = w, placed = [], breaches = breachesOf(w);
  for (let k = 0; k < 40 && placed.length < 13; k++) {
    const x = back + 10 + (front - 8 - back - 10) * roll(k, 430), y = low + 10 + (high - 16 - low - 10) * roll(k, 431);
    if (!clearOfDoors(w, x, y, 10)) continue;
    if (breaches.some((b) => Math.hypot(x - b.u, y - b.v) < b.rv + 6)) continue;
    if (placed.some(([px, py]) => Math.hypot(x - px, y - py) < 10)) continue;
    placed.push([x, y]);
    const kind = roll(k, 432), seed = w.seed * 7 + k, color = HULL.deck[Math.floor(roll(k, 433) * HULL.deck.length)];
    if (kind < 0.35) {
      const count = 2 + Math.floor(roll(k, 434) * 2);
      for (let j = 0; j < count; j++) {
        plankAt(g, x + (roll(k, 435 + j) - 0.5) * 6, y + (roll(k, 438 + j) - 0.5) * 6, 9 + roll(k, 441 + j) * 8,
          2.4 + roll(k, 444 + j), roll(k, 447 + j) * Math.PI, HULL.deck[(j + k) % HULL.deck.length]);
      }
      shards(g, x, y, 4, 6, seed);
    } else if (kind < 0.6) {
      shards(g, x, y, 7 + Math.floor(roll(k, 450) * 5), 5, seed);
    } else if (kind < 0.75) {
      coil(g, x, y, 2.6 + roll(k, 451) * 1.2, seed);
    } else {
      const turn = roll(k, 452) * Math.PI, len = 12 + roll(k, 453) * 8;
      plankAt(g, x, y, len, 4.2, turn, color);
      shards(g, x + Math.cos(turn) * len / 2, y + Math.sin(turn) * len / 2, 5, 3, seed);
    }
  }
}

function doorways(g, w) {
  const half = CELL * HALF + 1.5, deep = WRECK.hold, rim = WRECK.rim;
  for (const h of w.holes) {
    const seed = w.seed + Math.round(h), roll = (k, i = 0) => hash(seed, k * 5 + i, 360), edge = [];
    edge.push([w.front + 3, h - half - 1]);
    for (let k = 0; k <= 6; k++) {
      const f = k / 6, x = w.front - rim - (deep - rim) * f;
      edge.push([x, h - half + (roll(k, 1) - 0.5) * 5 + (k % 2 ? 1.5 : -0.9)]);
    }
    for (let k = 1; k < 6; k++) {
      const f = k / 6, y = h - half + half * 2 * f;
      edge.push([-deep - 2 - roll(k, 2) * 5 - Math.sin(f * Math.PI) * 4, y]);
    }
    for (let k = 6; k >= 0; k--) {
      const f = k / 6, x = w.front - rim - (deep - rim) * f;
      edge.push([x, h + half + (roll(k, 3) - 0.5) * 5 + (k % 2 ? -1.5 : 0.9)]);
    }
    edge.push([w.front + 3, h + half + 1]);
    const outline = () => {
      g.beginPath();
      edge.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
    };
    g.save();
    outline();
    g.clip();
    g.clearRect(-deep - 14, h - half - 5, deep + w.front + 20, half * 2 + 10);
    const hold = g.createLinearGradient(w.front + 2, 0, -deep - 8, 0);
    hold.addColorStop(0, 'rgba(46, 30, 16, .1)');
    hold.addColorStop(0.55, 'rgba(20, 12, 20, .28)');
    hold.addColorStop(1, 'rgba(8, 6, 17, .98)');
    g.fillStyle = hold;
    g.fillRect(-deep - 12, h - half - 4, deep + w.front + 16, half * 2 + 8);
    for (const side of [-1, 1]) {
      const wall = g.createLinearGradient(0, h + side * (half + 1), 0, h + side * (half - 5));
      wall.addColorStop(0, 'rgba(12, 7, 3, .75)');
      wall.addColorStop(1, 'rgba(12, 7, 3, 0)');
      g.fillStyle = wall;
      g.fillRect(-deep - 12, Math.min(h + side * (half + 1), h + side * (half - 5)), deep + w.front + 16, 6);
    }
    g.restore();
    for (let j=1;j<edge.length-2;j++) {
      const [x,y]=edge[j], [u,v]=edge[j+1];
      const top = y<h-half+3;
      g.beginPath();
      g.moveTo(x,y);
      g.lineTo(u,v);
      g.strokeStyle=top ? '#4b2d1a' : '#c68a47';
      g.lineWidth=0.75;
      g.stroke();
      if (j%2===0) {
        g.fillStyle='#e7b975';
        g.fillRect(x-0.6,y-0.6,1.1,1.2);
      }
    }
    for (const side of [-1, 1]) {
      const y0 = h + side * (half + 0.5);
      for (let k = 0; k < 3; k++) {
        const x = w.front - 0.8 - k * (rim / 2.4), len = 2.5 + roll(k, 10 + side) * 3.5;
        g.fillStyle = k === 1 ? '#a77b4a' : '#7a5530';
        g.beginPath();
        g.moveTo(x - 0.9, y0);
        g.lineTo(x + 0.9, y0);
        g.lineTo(x + (roll(k, 12 + side) - 0.5) * 1.6, y0 - side * len);
        g.closePath();
        g.fill();
      }
      g.fillStyle = 'rgba(255, 226, 176, .45)';
      g.fillRect(w.front - rim, y0 - (side > 0 ? 0 : 0.6), rim, 0.6);
    }
  }
}

function shipDetails(g, w) {
  const { low, high, back, front } = w, mid = (back+5+front)/2;
  const nose = mid-6, roll = (i,j) => hash(i,j,w.seed+768);
  const timber = (x,y,u,v,r,light = '#ddaa65') => {
    for (const [dx,dy,width,c] of [[1,2,r+1,'rgba(16,9,7,.66)'],[0,0,r,'#452a1b'],
      [-0.2,-0.35,r*0.73,'#9a6034'],[-0.55,-0.8,r*0.28,light]]) {
      g.beginPath();
      g.moveTo(x+dx,y+dy);
      g.lineTo(u+dx,v+dy);
      g.lineWidth=width;
      g.strokeStyle=c;
      g.stroke();
    }
  };
  g.save();
  g.lineCap='butt';
  timber(nose+4,low+11,nose-6,low-13,3.3);
  for(let i=0;i<3;i++) timber(nose-6+i*0.7,low-7+i*2,nose-2+i*0.7,low-8+i*2,0.9);
  for(let i=-2;i<=2;i++){
    const x=mid+i*8;
    timber(x+4,high-20,x-4,high+10+roll(i,9)*9-Math.abs(i)*4,3.4);
  }
  hullPath(g,w);
  g.clip();
  const sun=g.createLinearGradient(back,low,front,low+22);
  sun.addColorStop(0,'rgba(255,205,110,.04)');
  sun.addColorStop(0.32,'rgba(255,191,90,.26)');
  sun.addColorStop(0.64,'rgba(62,26,7,.07)');
  sun.addColorStop(1,'rgba(13,14,24,.58)');
  g.fillStyle=sun;
  g.fillRect(back,low,front-back+4,high-low+6);
  for(let i=0;i<4;i++){
    const x=mid-11+roll(i,8)*15, y=low+(high-low)*[0.18,0.38,0.61,0.79][i];
    for(let j=-1;j<=1;j++){
      const a=x+4*j, v=y-5-roll(i,j)*6, b=y+3+roll(i,j+5)*7;
      g.fillStyle='#241710';
      g.fillRect(a,v,4.1,b-v);
      g.fillStyle='#110f0e';
      g.fillRect(a,v+2,4.1,b-v-3);
      timber(a,v-2,a+0.4,v+2+roll(j,i)*4,1.1);
      timber(a+3,b+2,a+3,b-3*roll(i,j),1.25);
    }
    timber(x-6,y+1,x+9,y-1,1.7,'#966339');
  }
  for(let i=0;i<3;i++){
    const x=front-1-i*3.5;
    for(const [off,width,color] of [[1.5,3.6,'#241819'],[0,2.6,'#754226'],[-0.8,0.85,'#d79b51']]){
      g.beginPath();
      g.moveTo(nose,low+2+i*2);
      g.bezierCurveTo(nose+28,low+12,x+off,low+32,x+off,low+56);
      g.quadraticCurveTo(x+off+3,high-23,x+off-17,high+2);
      g.strokeStyle=color;
      g.lineWidth=width;
      g.stroke();
    }
  }
  for(let i=0;i<12;i++){
    const v=low+18+(high-low-39)*i/11;
    const x=mid-19+roll(i,7)*9;
    timber(x,v,x+4+roll(i,3)*6,v+roll(i,4)*3-1,1.8);
    if(i%3===1) timber(x+3,v-4,x+6,v+10,2.4);
  }
  timber(nose,low+1,mid+5,low+28,3);
  timber(mid-18,low+23,mid+19,low+18,2.4);
  timber(mid-8,low+27,mid+21,low+25,2.5);
  for (const h of w.holes) {
    for(const side of [-1,1]) for(let i=0;i<7;i++){
      const x=-4-i*3.8, v=h+side*(10+roll(i,side)*5);
      const length=4+roll(i,side+5)*7;
      timber(x,v+side*length,x+0.7,v,2.8,'#f4be74');
      g.fillStyle='#51301a';
      g.fillRect(x-0.3,v+side*3,0.85,0.92);
    }
  }
  g.restore();
}

function ribs(g,w) {
  const {back,high,front}=w;
  for(let j=0;j<3;j++){
    const y=high-23+6*j, x=back+8+j*2;
    for(const [dy,width,c] of [[1.8,4.5,'rgba(15,10,12,.75)'],[0,3.4,'#623c24'],[-0.8,1.3,'#c89150']]){
      g.beginPath();
      g.moveTo(x,y+dy-4);
      g.quadraticCurveTo((back+front)/2,y+dy+7,front-6-j*3,y+dy-5);
      g.lineWidth=width;
      g.strokeStyle=c;
      g.stroke();
    }
  }
}

function wreck(g, w, sea) {
  const roll = (k, i = 0) => hash(w.seed, k * 7 + i, 321), side = SIZE * CELL;
  g.save();
  g.translate(w.x, w.y);
  g.rotate(w.angle);

  for (const [dx, alpha] of [[6, 0.18], [4, 0.22], [2, 0.3]]) {
    g.save();
    g.translate(dx * 0.6, dx * 0.9);
    hullPath(g, w, 1.5);
    g.fillStyle = 'rgba(2, 16, 34, ' + alpha + ')';
    g.fill();
    g.restore();
  }
  g.restore();
  const smooth = g.imageSmoothingEnabled;
  g.imageSmoothingEnabled = true;
  g.drawImage(sea.foam, EDGE, EDGE, side, side);
  g.drawImage(sea.hull, EDGE, EDGE, side, side);
  g.imageSmoothingEnabled = smooth;
  g.save();
  g.translate(w.x, w.y);
  g.rotate(w.angle);

  g.save();
  hullPath(g, w);
  g.clip();
  for (let k = 0; k < 5; k++) {
    const y = w.low + (w.high - w.low) * (0.3 + roll(k, 40) * 0.55);
    const x = w.back + (w.front - w.back) * (0.15 + roll(k, 41) * 0.4);
    if (!clearOfDoors(w, x, y, 8)) continue;
    if (breachesOf(w).some((b) => Math.hypot(x - b.u, y - b.v) < b.rv + 4)) continue;
    if (roll(k, 42) < 0.5) crate(g, x, y, 5 + roll(k, 43) * 3, roll(k, 44), w.seed + k);
    else keg(g, x, y, 2.3 + roll(k, 45), roll(k, 46));
  }
  wreckage(g, w, roll);
  g.restore();
  shipDetails(g, w);
  ribs(g,w);
  doorways(g, w);
  g.restore();
}

function foamOf(w, res, W, open) {
  const canvas = canvasOf(W), g = canvas.getContext('2d');
  g.setTransform(res, 0, 0, res, -EDGE * res, -EDGE * res);
  g.translate(w.x, w.y);
  g.rotate(w.angle);
  hullPath(g, w, 1.8);
  g.strokeStyle = 'rgba(238, 249, 255, .75)';
  g.lineWidth = 1.5;
  g.setLineDash([3.4, 1.6, 1.2, 2.6]);
  g.stroke();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(open, 0, 0);
  return canvas;
}

function gangways(ctx, battle) {
  const w = wreckOf(battle);
  if (!w) return;
  const half = CELL * HALF + 1, from = -WRECK.hold - 6, to = w.front + WRECK.ramp;
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.rotate(w.angle);
  for (const h of w.holes) {
    ctx.fillStyle = 'rgba(0, 0, 0, .3)';
    ctx.fillRect(from, h - half + 1.5, to - from + 2, half * 2);
    for (let x = from, i = 0; x < to; x += 3.4, i++) {
      const color = WOOD.pier[Math.floor(hash(i, w.seed, 350) * WOOD.pier.length)];
      const down = clamp((w.front - x) / (w.front - from));
      const plank = ctx.createLinearGradient(x, 0, x + 3, 0);
      plank.addColorStop(0, shadeOf(color, 0.18 - down * 0.7));
      plank.addColorStop(1, shadeOf(color, -0.25 - down * 0.55));
      ctx.fillStyle = plank;
      ctx.fillRect(x + 0.3, h - half, 2.9, half * 2);
    }
    for (const side of [-1, 1]) {
      const rail = ctx.createLinearGradient(from, 0, to, 0);
      rail.addColorStop(0, '#120a05');
      rail.addColorStop(1, '#4a321c');
      ctx.fillStyle = rail;
      ctx.fillRect(from, h + side * (half - 1) - 1, to - from, 2);
    }
  }
  ctx.restore();
}

function paintWreck(ctx, battle) {
  const sea = seaOf(battle, scaleOf(ctx));
  if (sea.wreck) wreck(ctx, sea.wreck, sea);
}

const DRIFT = ['kelp', 'crate', 'reef', 'barrel', 'log', 'buoy'];

function drifts(battle) {
  const list = [], road = new Set(battle.road.map(([x, y]) => y * SIZE + x)), busy = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (inside(x + dx, y + dy) && road.has((y + dy) * SIZE + x + dx)) return true;
      }
    }
    return false;
  };
  battle.tiles.forEach((tile, cell) => {
    const x = cell % SIZE, y = Math.floor(cell / SIZE);
    if (tile !== 'lake' || busy(x, y) || hash(x, y, 120) > 0.2) return;
    list.push({ kind: hash(x, y, 199) < 0.22 ? 'kelp' : DRIFT[Math.floor(hash(x, y, 121) * DRIFT.length)], x: field(x + 0.25 + hash(x, y, 122) * 0.5),
      y: field(y + 0.25 + hash(x, y, 123) * 0.5), turn: hash(x, y, 124) * Math.PI * 2, seed: cell });
  });
  return list;
}

function wobble(g, count, rx, ry, seed, amount) {
  g.beginPath();
  for (let k = 0; k < count; k++) {
    const a = k / count * Math.PI * 2, r = 1 + (hash(seed, k, 131) - 0.5) * amount;
    g.lineTo(Math.cos(a) * rx * r, Math.sin(a) * ry * r);
  }
  g.closePath();
}

function ripple(g, rx, ry, seed) {
  g.strokeStyle = 'rgba(236, 250, 255, .55)';
  g.lineWidth = 0.6;
  for (let k = 0; k < 3; k++) {
    const a = hash(seed, k, 132) * Math.PI * 2;
    g.beginPath();
    g.ellipse(0, 0, rx + 1.6, ry + 1.4, 0, a, a + 0.9 + hash(seed, k, 133));
    g.stroke();
  }
}

function drift(g, item) {
  const { seed } = item;
  g.save();
  g.translate(item.x, item.y);
  g.rotate(item.turn);
  if (item.kind === 'kelp') {
    for (let k = 0; k < 6; k++) {
      const a = hash(seed, k, 141) * Math.PI * 2, len = 6 + hash(seed, k, 142) * 7;
      g.strokeStyle = k % 2 ? 'rgba(52, 96, 54, .55)' : 'rgba(92, 120, 48, .5)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(Math.cos(a) * len * 0.4 + 2, Math.sin(a) * len * 0.4 - 2, Math.cos(a + 0.5) * len * 0.7,
        Math.sin(a + 0.5) * len * 0.7, Math.cos(a + 0.2) * len, Math.sin(a + 0.2) * len);
      g.stroke();
    }
  } else if (item.kind === 'reef') {
    g.fillStyle = 'rgba(4, 24, 46, .4)';
    g.save();
    g.translate(1, 1.4);
    wobble(g, 9, 5.5, 4, seed, 0.5);
    g.fill();
    g.restore();
    wobble(g, 9, 5, 3.6, seed, 0.5);
    const stone = g.createLinearGradient(-4, -4, 4, 4);
    stone.addColorStop(0, '#9aa6b2');
    stone.addColorStop(0.5, '#505c6a');
    stone.addColorStop(1, '#232b35');
    g.fillStyle = stone;
    g.fill();
    g.strokeStyle = 'rgba(240, 250, 255, .75)';
    g.lineWidth = 0.9;
    g.setLineDash([2, 1.4, 0.8, 1.8]);
    g.stroke();
    g.setLineDash([]);
  } else if (item.kind === 'crate') {
    crate(g,0,0,10,0,seed);
    g.strokeStyle='#e9b570';
    g.lineWidth=1;
    g.strokeRect(-4,-4,8,8);
    g.beginPath();
    g.moveTo(-4,4);
    g.lineTo(4,-4);
    g.moveTo(-4,-4);
    g.lineTo(4,4);
    g.stroke();
    ripple(g,6,6,seed);
  } else if (item.kind === 'barrel') {
    g.fillStyle='#20171e';
    g.fillRect(-4.7,-5.8,9.4,11.6);
    const colors=['#744127','#b27038','#ebb76c','#bf7b40','#774022'];
    colors.forEach((color,i)=>{
      g.fillStyle=color;
      g.fillRect(-4.5+i*1.8,-5.5,1.72,11);
    });
    for (const y of [-4,2.4]) {
      g.fillStyle='#222737';
      g.fillRect(-5,y,10,1.8);
      g.fillStyle='#99b3bc';
      g.fillRect(-4.7,y,7,0.7);
      g.fillStyle='#dfedf1';
      g.fillRect(-2,y,2.7,0.8);
    }
    ripple(g,5,6,seed);
  } else if (item.kind === 'log') {
    plankAt(g,0,-1.8,18,3.4,-0.12,'#ad6941');
    plankAt(g,-1,1.65,14,3,0.08,'#cf9150');
    plankAt(g,-3,0,9,1.3,1.32,'#65412b');
    g.fillStyle='#f0c581';
    g.fillRect(-7,-2.2,13,0.54);
    g.fillRect(-7,0.6,8,0.45);
    ripple(g,9,4,seed);
  } else {
    for (const [r,w,c] of [[4.3,3.9,'#41242b'],[4.3,3.1,'#fa4d24'],[4.95,0.7,'#ffae5c']]) {
      g.strokeStyle=c;
      g.lineWidth=w;
      g.beginPath();
      g.arc(0,0,r,0,2*Math.PI);
      g.stroke();
    }
    g.lineWidth=3.25;
    g.strokeStyle='#fff1cd';
    for(let n=0;n<4;n++) {
      g.beginPath();
      g.arc(0,0,4.3,n*Math.PI/2-0.28,n*Math.PI/2+0.28);
      g.stroke();
    }
    ripple(g,6,6,seed);
  }
  g.restore();
}

const flotsamKinds = ['barrel','log','crate','buoy'];
function driftAtlas(battle, k) {
  const size = Math.ceil(30*k), atlas = canvasOf(size*2), g = atlas.getContext('2d');
  flotsamKinds.forEach((kind,i)=>{
    g.setTransform(k,0,0,k,(i%2+0.5)*size,(Math.floor(i/2)+0.5)*size);
    drift(g,{kind,seed:i,x:0,y:0,turn:0});
  });
  const wreck = wreckOf(battle);
  const items = drifts(battle).filter(item=>{
    if (!flotsamKinds.includes(item.kind)) return false;
    if (!wreck) return true;
    const dx=item.x-wreck.x, dy=item.y-wreck.y;
    const u=dx*Math.cos(wreck.angle)+dy*Math.sin(wreck.angle);
    const v=dy*Math.cos(wreck.angle)-dx*Math.sin(wreck.angle);
    return u>8 || u< wreck.back || v< wreck.low-24 || v> wreck.high+29;
  });
  for (const item of items) {
    const i=flotsamKinds.indexOf(item.kind);
    item.sx=i%2*size;
    item.sy=Math.floor(i/2)*size;
    item.phase=hash(item.seed,0,805)*Math.PI*2;
  }
  return {items,atlas,size};
}

function rockDebris(g, driftSet, time, k) {
  const {items,atlas,size} = driftSet;
  for(const item of items) {
    const phase=time*1.72+item.phase;
    const x=item.x-EDGE+Math.sin(phase*0.54)*1.55;
    const y=item.y-EDGE+Math.cos(phase)*1.18;
    const a=item.turn+0.15*Math.sin(phase*0.76);
    const c=Math.cos(a), s=Math.sin(a);
    g.setTransform(c,s,-s,c,x*k,y*k);
    g.drawImage(atlas,item.sx,item.sy,size,size,-size/2,-size/2,size,size);
  }
  g.setTransform(1,0,0,1,0,0);
}


export function seaRelief(ctx, battle) {
  const sea = seaOf(battle, scaleOf(ctx));
  return { hills: null, low: null, high: sea.blank, liquid: battle.liquid };
}

const ICE = { light: '#eef9ff', mid: '#c4e6f7', deep: '#94cbe6', frost: 'rgba(255, 255, 255, .55)',
  crack: 'rgba(255, 255, 255, .8)', vein: 'rgba(70, 130, 170, .45)', shade: 'rgba(30, 70, 110, .45)' };

function paintPondIce(target, battle, sea) {
  const cells = Array.from(battle.ponds);
  if (!cells.length) return;
  const at = (i) => [i % SIZE, Math.floor(i / SIZE)], canvas = canvasOf(sea.W), ctx = canvas.getContext('2d');
  ctx.setTransform(sea.res, 0, 0, sea.res, -EDGE * sea.res, -EDGE * sea.res);
  ctx.save();
  ctx.beginPath();
  for (const i of cells) {
    const [x, y] = at(i);
    ctx.rect(field(x), field(y), CELL, CELL);
  }
  ctx.clip();
  const xs = cells.map((i) => at(i)[0]), ys = cells.map((i) => at(i)[1]);
  const x0 = field(Math.min(...xs)), y0 = field(Math.min(...ys)), x1 = field(Math.max(...xs) + 1), y1 = field(Math.max(...ys) + 1);
  const sheet = ctx.createLinearGradient(x0, y0, x1, y1);
  sheet.addColorStop(0, ICE.light);
  sheet.addColorStop(0.5, ICE.mid);
  sheet.addColorStop(1, ICE.deep);
  ctx.fillStyle = sheet;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (const i of cells) {
    const [x, y] = at(i);
    for (let k = 0; k < 7; k++) {
      const r = 2 + hash(x * 7 + k, y, 801) * 7;
      const glow = ctx.createRadialGradient(field(x + hash(x, y * 5 + k, 802)), field(y + hash(x * 3 + k, y, 803)), 0,
        field(x + hash(x, y * 5 + k, 802)), field(y + hash(x * 3 + k, y, 803)), r);
      glow.addColorStop(0, ICE.frost);
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(field(x) - 8, field(y) - 8, CELL + 16, CELL + 16);
    }
  }
  ctx.lineCap = 'round';
  for (const i of cells) {
    const [x, y] = at(i);
    if (hash(x, y, 804) > 0.7) continue;
    let px = field(x + 0.2 + hash(x, y, 805) * 0.6), py = field(y + 0.2 + hash(x, y, 806) * 0.6);
    let angle = hash(x, y, 807) * Math.PI * 2;
    const points = [[px, py]];
    for (let k = 0; k < 4; k++) {
      angle += (hash(x + k, y, 808) - 0.5) * 1.6;
      px += Math.cos(angle) * (5 + hash(x, y + k, 809) * 7);
      py += Math.sin(angle) * (5 + hash(x, y + k, 809) * 7);
      points.push([px, py]);
    }
    for (const [style, width] of [[ICE.vein, 1.6], [ICE.crack, 0.6]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([cx, cy], k) => (k ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy)));
      ctx.stroke();
    }
  }
  const pond = new Set(cells);
  for (const i of cells) {
    const [x, y] = at(i);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (pond.has((y + dy) * SIZE + x + dx)) continue;
      const edge = dx ? field(x + (dx > 0 ? 1 : 0)) : field(y + (dy > 0 ? 1 : 0));
      const shade = dx ? ctx.createLinearGradient(edge, 0, edge - dx * 7, 0) : ctx.createLinearGradient(0, edge, 0, edge - dy * 7);
      shade.addColorStop(0, ICE.shade);
      shade.addColorStop(1, 'rgba(30, 70, 110, 0)');
      ctx.fillStyle = shade;
      ctx.fillRect(field(x), field(y), CELL, CELL);
    }
  }
  ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(sea.open, 0, 0);
  const smooth = target.imageSmoothingEnabled;
  target.imageSmoothingEnabled = true;
  target.drawImage(canvas, EDGE, EDGE, SIZE * CELL, SIZE * CELL);
  target.imageSmoothingEnabled = smooth;
}

export function paintSeaGround(ctx, battle) {
  const sea = seaOf(battle, scaleOf(ctx)), side = SIZE * CELL;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(sea.water, EDGE, EDGE, side, side);
  ctx.imageSmoothingEnabled = smooth;
  ctx.save();
  ctx.beginPath();
  ctx.rect(EDGE, EDGE, side, side);
  ctx.clip();
  for (const item of drifts(battle)) if (!flotsamKinds.includes(item.kind)) drift(ctx, item);
  if (battle.liquid === 'ice') paintPondIce(ctx, battle, sea);
  paintPiers(ctx, battle, sea.deck);
  paintBoardwalk(ctx, battle, linesOf(battle, field));
  gangways(ctx, battle);
  ctx.restore();
}

export function paintSeaRoof(ctx, battle) {
  const side = SIZE * CELL;
  ctx.save();
  ctx.beginPath();
  ctx.rect(EDGE, EDGE, side, side);
  ctx.clip();
  paintWreck(ctx, battle);
  ctx.restore();
}

const waves = new WeakMap();

function swellTile(res) {
  const T = Math.round(SWELL * res), canvas = canvasOf(T), g = canvas.getContext('2d');
  g.scale(res, res);
  g.lineCap = 'round';
  for (let k = 0; k < 58; k++) {
    const x = hash(k, 1, 151) * SWELL, y = hash(k, 2, 151) * SWELL;
    const angle = hash(k, 3, 151) * 0.53 - 0.47;
    for (let j = 0; j < 4; j++) {
      const px = x + (hash(k, j, 152) - 0.5) * 12, py = y + (hash(k, j, 153) - 0.5) * 5;
      const r = 0.48 + hash(k, j, 154) * (j === 0 ? 5 : 2.5);
      g.lineWidth = 0.42 + hash(k, j, 155) * 0.52;
      g.strokeStyle = 'rgba(215,255,248,' + (0.13 + hash(k, j, 156) * 0.45) + ')';
      for (const dx of [-SWELL, 0, SWELL]) for (const dy of [-SWELL, 0, SWELL]) {
        const u = px + dx, v = py + dy;
        if (u < -7 || u > SWELL + 7 || v < -5 || v > SWELL + 5) continue;
        g.beginPath();
        g.moveTo(u - r, v - angle * r);
        g.quadraticCurveTo(u, v + r * 0.35, u + r, v + angle * r);
        g.stroke();
      }
    }
  }
  return canvas;
}

function surfOf(d, W, k) {
  const points=[], stride=Math.max(1,Math.round(3*k)), r=Math.ceil(k);
  for(let y=r;y<W-r;y+=stride) for(let x=r;x<W-r;x+=stride) {
    const i=y*W+x, depth=d[i]/k;
    if(depth<1 || depth>4.5) continue;
    const dx=d[i+r]-d[i-r], dy=d[i+r*W]-d[i-r*W], len=Math.hypot(dx,dy);
    if(len<0.5) continue;
    const nx=dx/len, ny=dy/len;
    points.push({x:x/k-depth*nx,y:y/k-depth*ny,nx,ny,
      phase:x/k*0.076+y/k*0.052+hash(x,y,664)*1.24, size:0.65+hash(x,y,665)*2.45});
  }
  return points;
}

function wash(g, points, time, k) {
  g.setTransform(k,0,0,k,0,0);
  g.lineCap='round';
  for(let layer=0;layer<2;layer++){
    g.beginPath();
    for(const p of points){
      const phase=p.phase+time*2.8+layer*1.08, pulse=Math.sin(phase);
      if(pulse < -0.28) continue;
      const distance=2.6+layer*2.1+2*Math.cos(phase)+p.size*0.44;
      const x=p.x+p.nx*distance, y=p.y+p.ny*distance, t=(pulse+0.32)*p.size*0.65;
      g.moveTo(x-p.ny*t,y+p.nx*t);
      g.quadraticCurveTo(x+p.nx*0.8,y+p.ny*0.8,x+p.ny*t,y-p.nx*t);
    }
    g.lineWidth=layer ? 0.73 : 1.15;
    g.strokeStyle=layer ? 'rgba(178,255,246,.49)' : 'rgba(244,255,249,.76)';
    g.stroke();
  }
  g.setTransform(1,0,0,1,0,0);
}


export function paintSeaWaves(ctx, battle, clock) {
  const k = scaleOf(ctx), sea = seaOf(battle, k), W = sea.W;
  let kept = waves.get(battle);
  if (!kept || Math.abs(kept.res - k) > 0.01) {
    const canvas = canvasOf(W);
    kept = { res: k, canvas, floating: driftAtlas(battle,k), pattern: canvas.getContext('2d').createPattern(swellTile(k), 'repeat'), at: -1 };
    waves.set(battle, kept);
  }
  const frame = Math.floor(clock * WAVE_RATE);
  if (frame !== kept.at) {
    kept.at = frame;
    const g = kept.canvas.getContext('2d'), time = frame / WAVE_RATE, T = Math.round(SWELL * k);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, W);
    g.fillStyle = kept.pattern;
    for (const [dx, dy, alpha] of [[time * 5.5, time * 2.2, 1], [-time * 3.1, time * 4.4, 0.75]]) {
      const ox = (((dx * k) % T) + T) % T, oy = (((dy * k) % T) + T) % T;
      g.globalAlpha = alpha * (0.75 + 0.25 * Math.sin(time * 0.9 + alpha * 3));
      g.setTransform(1, 0, 0, 1, ox, oy);
      g.fillRect(-ox, -oy, W, W);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    wash(g, sea.surf, time, k);
    rockDebris(g, kept.floating, time, k);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(sea.open, 0, 0);
    if (battle.liquid === 'ice' && battle.ponds.size) {
      g.globalCompositeOperation = 'destination-out';
      g.setTransform(k, 0, 0, k, 0, 0);
      for (const at of battle.ponds) g.fillRect((at % SIZE) * CELL - 1, Math.floor(at / SIZE) * CELL - 1, CELL + 2, CELL + 2);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
    }
  }
  const side = SIZE * CELL;
  ctx.drawImage(kept.canvas, EDGE, EDGE, side, side);
}


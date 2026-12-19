import { SIZE } from './field.js';
import { CELL, EDGE, roadLines } from './terrain.js';
import { canvasOf, centerline, clamp, distances, fbm, hash, mix, noise, pointAt, step } from './sea.js';

const SUN = (() => {
  const l = Math.hypot(0.55, 0.75, 1.1);
  return [-0.55 / l, -0.75 / l, 1.1 / l];
})();
const GRASS = { deep: [52, 116, 38], mid: [86, 156, 50], light: [134, 192, 66], tip: [196, 226, 100], dry: [178, 174, 96],
  shade: [34, 84, 36] };
const DIRT = { edge: [164, 132, 84], mid: [142, 106, 64], deep: [118, 86, 52], rut: [92, 66, 42], mud: [78, 58, 40],
  wet: [58, 46, 38], sky: [150, 186, 212], pebble: [184, 176, 160] };
const WATER = { bank: [98, 84, 54], sand: [214, 196, 138], edge: [118, 200, 196], shallow: [64, 170, 200],
  deep: [30, 104, 162], abyss: [22, 74, 132], shine: [240, 252, 255] };
const ICE = { edge: [214, 236, 246], light: [196, 228, 244], deep: [150, 200, 230], crack: [255, 255, 255],
  vein: [120, 172, 208] };
const STONE = { light: [176, 170, 156], mid: [134, 128, 116], dark: [92, 88, 82], crack: [46, 44, 42], moss: [98, 148, 58],
  mossLight: [140, 186, 78] };
const ROAD = { half: 0.42, ruts: 7.6, rut: 1.1, crown: 10.6 };
const RISE = { hill: 11, rock: 14 };
const WOBBLE = { water: [4.5, 7, 141], hill: [3, 9, 142], rock: [5, 6, 143] };
const FLOWERS = [
  { petal: '#ffffff', heart: '#ffd23c', size: 2 },
  { petal: '#ffe04a', heart: '#e08a12', size: 1.8 },
  { petal: '#ff8fbf', heart: '#ffe46a', size: 1.9 },
  { petal: '#b996ff', heart: '#fff1a0', size: 1.7 },
  { petal: '#78b4ff', heart: '#ffffff', size: 1.5 },
  { petal: '#ff5a46', heart: '#2b1a12', size: 2.2 },
];

const local = (v) => v * CELL;
const field = (v) => EDGE + v * CELL;
const scaleOf = (ctx) => Math.max(1, Math.abs(ctx.getTransform().a));

function maskOf(W, res, paint) {
  const canvas = canvasOf(W), g = canvas.getContext('2d');
  g.scale(res, res);
  g.fillStyle = '#000';
  g.strokeStyle = '#000';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  paint(g);
  const data = g.getImageData(0, 0, W, W).data, mask = new Uint8Array(W * W);
  for (let i = 0; i < W * W; i++) mask[i] = data[i * 4 + 3] > 127 ? 1 : 0;
  return mask;
}

function rounded(mask, W, r) {
  const flip = (m) => m.map((v) => 1 - v);
  const grow = (m) => distances(m, W).map((v) => (v <= r ? 1 : 0));
  const shrink = (m) => distances(flip(m), W).map((v) => (v > r ? 1 : 0));
  return Uint8Array.from(grow(shrink(shrink(grow(mask)))));
}

function cellsOf(battle, kinds) {
  const list = [];
  battle.tiles.forEach((tile, at) => {
    if (kinds.includes(tile)) list.push([at % SIZE, Math.floor(at / SIZE)]);
  });
  return list;
}

function fillCells(g, cells) {
  for (const [x, y] of cells) g.fillRect(local(x), local(y), CELL, CELL);
}

function outward(cells) {
  const points = cells.map(([x, y]) => [x + 0.5, y + 0.5]);
  if (points.length < 2) return points;
  const [a, b] = points, [z, y] = points.slice(-2).reverse();
  return [[2 * a[0] - b[0], 2 * a[1] - b[1]]].concat(points, [[2 * z[0] - y[0], 2 * z[1] - y[1]]]);
}

function stroke(g, line, width) {
  g.lineWidth = width;
  g.beginPath();
  line.points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

function ragged(mask, W, res, [amount, scale, seed]) {
  const out = distances(mask.map((v) => 1 - v), W), into = distances(mask, W), shaped = new Uint8Array(W * W);
  for (let i = 0; i < W * W; i++) {
    const x = i % W, y = (i - x) / W, u = x / res, v = y / res;
    const wave = (noise(u / scale, v / scale, seed) - 0.5) * 2 + (noise(u / (scale / 3), v / (scale / 3), seed + 1) - 0.5) * 0.6;
    shaped[i] = (out[i] - into[i]) / res + wave * amount > 0 ? 1 : 0;
  }
  return shaped;
}

function heightOf(inside, W, rise) {
  const h = new Float32Array(W * W);
  for (let i = 0; i < W * W; i++) h[i] = inside[i] ? step(0, rise, inside[i]) : 0;
  return h;
}

function shading(h, i, W, res, lift) {
  const gx = (h[i + 1] - h[i - 1]) * lift * res, gy = (h[i + W] - h[i - W]) * lift * res;
  const l = Math.hypot(gx, gy, 1);
  return (-gx * SUN[0] - gy * SUN[1] + SUN[2]) / l - SUN[2];
}

function grassAt(u, v, x, y) {
  const big = fbm(u, v, 101), clump = noise(u / 5, v / 5, 102), blade = noise(u / 0.8, v / 2.4, 103);
  let c = mix(GRASS.deep, GRASS.mid, clamp((big - 0.28) * 2.3));
  c = mix(c, GRASS.light, clamp((clump - 0.42) * 1.9) * 0.75);
  c = mix(c, GRASS.tip, clamp(blade * 2.2 - 1.45) * 0.55);
  const lum = 0.86 + 0.24 * blade + (hash(x, y, 104) - 0.5) * 0.08;
  return [c, lum];
}

function roadAt(depth, u, v, x, y, grass) {
  const jag = (noise(u / 3.4, v / 3.4, 106) - 0.5) * 6 + (noise(u / 1.1, v / 1.1, 107) - 0.5) * 2.2, e = depth + jag;
  const trodden = mix(grass, GRASS.dry, 0.6);
  if (e < 2.4) return [trodden, 0.9 + 0.12 * noise(u / 0.7, v / 0.7, 108)];
  const grain = hash(x, y, 109), soil = noise(u / 2.2, v / 2.2, 110);
  let dirt = mix(DIRT.edge, DIRT.mid, clamp(soil * 1.3));
  dirt = mix(dirt, DIRT.deep, clamp((depth - 6) / 6) * 0.6);
  if (e < 5) return grain < 0.55 * (1 - (e - 2.4) / 2.6) ? [trodden, 0.92] : [dirt, 0.92 + 0.14 * grain];
  if (Math.abs(depth - ROAD.ruts) < ROAD.rut + (noise(u / 2, v / 2, 111) - 0.5) * 0.8) dirt = mix(dirt, DIRT.rut, 0.55);
  if (depth > ROAD.crown - 1.5) {
    const tuft = step(0.48, 0.66, noise(u / 3, v / 3, 112)) * step(ROAD.crown - 1.5, ROAD.crown + 0.5, depth);
    dirt = mix(dirt, mix(trodden, GRASS.mid, 0.2), tuft * 0.75);
  }
  const wet = noise(u / 11, v / 11, 113) + (noise(u / 3, v / 3, 114) - 0.5) * 0.2;
  if (wet > 0.8 && depth > 4) {
    const pool = clamp((wet - 0.8) / 0.05);
    const shine = step(0.72, 0.95, noise(u / 2.2, v / 0.8, 115));
    return [mix(DIRT.mud, mix(DIRT.wet, DIRT.edge, shine * 0.5), pool), 0.95 + 0.25 * pool * shine];
  }
  if (wet > 0.66) dirt = mix(dirt, DIRT.mud, clamp((wet - 0.66) / 0.12));
  if (grain > 0.986) return [DIRT.pebble, 1];
  return [dirt, 0.9 + 0.16 * grain];
}

function waterAt(depth, u, v, x, y, frozen) {
  if (frozen) {
    const t = clamp(depth / 16), vein = Math.pow(1 - Math.abs(2 * noise(u / 9, v / 9, 131) - 1), 14);
    let c = mix(ICE.edge, ICE.deep, t * 0.8);
    c = mix(c, ICE.vein, vein * 0.5);
    if (Math.pow(1 - Math.abs(2 * noise(u / 14, v / 14, 132) - 1), 40) > 0.4) c = ICE.crack;
    return [c, 1 + (hash(x, y, 133) - 0.5) * 0.04];
  }
  const t = clamp(depth / 18);
  let c = depth < 1.4 ? mix(WATER.shine, WATER.edge, depth / 1.4) : mix(WATER.edge, WATER.shallow, clamp(t * 2.4));
  if (t > 0.42) c = mix(WATER.shallow, WATER.deep, clamp((t - 0.42) * 2.2));
  if (t > 0.85) c = mix(WATER.deep, WATER.abyss, (t - 0.85) / 0.15);
  const ripple = Math.pow(1 - Math.abs(2 * noise(u / 3.2, v / 1.1, 134) - 1), 9);
  c = mix(c, WATER.shine, ripple * (0.25 + 0.4 * noise(u / 12, v / 12, 135)));
  return [c, 0.97 + 0.06 * noise(u / 6, v / 6, 136)];
}

function paintField(m, frozen) {
  const { W, res } = m, canvas = canvasOf(W), g = canvas.getContext('2d'), image = g.createImageData(W, W);
  const data = image.data, shiftHill = Math.round(6 * res) * (W + 1), rockShadow = [Math.round(5 * res), Math.round(6 * res)];
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, u = (x + 0.5) / res, v = (y + 0.5) / res;
      let [c, lum] = grassAt(u, v, x, y);
      if (x > 0 && y > 0 && x < W - 1 && y < W - 1) {
        const h = m.hill[i];
        if (h > 0) {
          const lit = shading(m.hill, i, W, res, 4.5);
          c = mix(c, GRASS.light, h * 0.35);
          c = lit > 0 ? mix(c, GRASS.tip, clamp(lit * 3.8)) : mix(c, GRASS.shade, clamp(-lit * 2));
        }
        const behind = i - shiftHill >= 0 ? m.hill[i - shiftHill] : 0;
        if (behind > h) c = mix(c, GRASS.shade, 0.18 * (behind - h));
      }
      const sx = x - rockShadow[0], sy = y - rockShadow[1];
      if (!m.rock[i] && sx >= 0 && sy >= 0) {
        const cast = m.rockIn[sy * W + sx] / res;
        if (cast > 0) lum *= 1 - 0.38 * step(0, 3, cast);
      }
      const near = m.roadIn[i] / res;
      if (near > 0 && near < 6) {
        const wear = Math.pow(1 - near / 6, 2) * (0.35 + 0.65 * noise(u / 3, v / 3, 105));
        c = mix(c, GRASS.dry, wear * 0.5);
      }
      const shore = m.waterIn[i] / res;
      if (shore > 0 && shore < 3.5) {
        const bank = Math.pow(1 - shore / 3.5, 1.4);
        c = mix(c, hash(x, y, 120) < 0.3 ? WATER.sand : WATER.bank, bank * 0.8);
      }
      if (m.road[i] && !m.water[i]) [c, lum] = roadAt(m.roadOut[i] / res, u, v, x, y, c);
      if (m.water[i]) {
        const depth = m.waterOut[i] / res;
        [c, lum] = waterAt(depth, u, v, x, y, frozen);
      }
      const o = i * 4;
      data[o] = clamp(c[0] * lum, 0, 255);
      data[o + 1] = clamp(c[1] * lum, 0, 255);
      data[o + 2] = clamp(c[2] * lum, 0, 255);
      data[o + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

function bouldersAt(u, v) {
  const size = 11, cx = Math.floor(u / size), cy = Math.floor(v / size);
  let top = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx, gy = cy + dy, r = size * (0.62 + 0.4 * hash(gx, gy, 231));
      const fx = (gx + 0.2 + 0.6 * hash(gx, gy, 232)) * size, fy = (gy + 0.2 + 0.6 * hash(gx, gy, 233)) * size;
      const d = Math.hypot((u - fx) * (0.85 + 0.3 * hash(gx, gy, 234)), v - fy) / r;
      if (d < 1) top = Math.max(top, Math.sqrt(1 - d * d) * (0.7 + 0.3 * hash(gx, gy, 235)));
    }
  }
  return top;
}

function rockHeight(m) {
  const { W, res } = m, h = new Float32Array(W * W);
  for (let i = 0; i < W * W; i++) {
    const inside = m.rockIn[i] / res;
    if (inside <= 0) continue;
    const x = i % W, y = (i - x) / W, u = x / res, v = y / res;
    h[i] = step(0, RISE.rock, inside) * 0.55 + step(0, 3, inside) * (bouldersAt(u, v) * 0.55 + fbm(u * 3, v * 3, 221) * 0.08);
  }
  return h;
}

function paintRocks(m) {
  const { W, res } = m, canvas = canvasOf(W), g = canvas.getContext('2d'), image = g.createImageData(W, W);
  const data = image.data, h = m.rockH;
  for (let y = 1; y < W - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, inside = m.rockIn[i] / res;
      if (inside <= 0) continue;
      const u = (x + 0.5) / res, v = (y + 0.5) / res;
      const gx = (h[i + 1] - h[i - 1]) * 6 * res / 2, gy = (h[i + W] - h[i - W]) * 6 * res / 2;
      const l = Math.hypot(gx, gy, 1), lit = (-gx * SUN[0] - gy * SUN[1] + SUN[2]) / l - SUN[2], steep = 1 - 1 / l;
      const boulder = bouldersAt(u, v);
      let c = mix(STONE.mid, STONE.light, clamp(noise(u / 8, v / 8, 226) * 1.2 - 0.1));
      c = mix(c, STONE.dark, clamp(1 - boulder * 2.2) * 0.7);
      const moss = fbm(u * 1.4, v * 1.4, 227) + lit * 0.5 - steep * 0.6;
      if (moss > 0.66) c = mix(c, noise(u / 1.2, v / 1.2, 228) > 0.45 ? STONE.mossLight : STONE.moss, clamp((moss - 0.66) * 6));
      if (boulder < 0.12) c = mix(c, STONE.crack, (0.12 - boulder) / 0.12 * 0.8);
      const grain = 0.93 + 0.1 * noise(u / 0.7, v / 0.7, 229) + (hash(x, y, 230) - 0.5) * 0.06;
      const lum = grain * clamp(1 + 2.1 * lit, 0.35, 1.6) * (0.6 + 0.4 * step(0, 3, inside));
      const o = i * 4;
      data[o] = clamp(c[0] * lum, 0, 255);
      data[o + 1] = clamp(c[1] * lum, 0, 255);
      data[o + 2] = clamp(c[2] * lum, 0, 255);
      data[o + 3] = Math.round(255 * clamp(inside / 1.1));
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

const meadows = new WeakMap();

function meadowOf(battle, res) {
  const kept = meadows.get(battle);
  if (kept && Math.abs(kept.res - res) < 0.01) return kept;
  const W = Math.round(SIZE * CELL * res), lines = roadLines(battle).map((points) => centerline(points, local));
  const rivers = (battle.rivers || []).map((cells) => centerline(outward(cells), local));
  const road = maskOf(W, res, (g) => {
    for (const line of lines) stroke(g, line, CELL * ROAD.half * 2);
  });
  const water = ragged(rounded(maskOf(W, res, (g) => {
    fillCells(g, cellsOf(battle, ['lake']));
    for (const line of rivers) stroke(g, line, CELL * 0.74);
  }), W, Math.round(10 * res)), W, res, WOBBLE.water);
  const hills = ragged(rounded(maskOf(W, res, (g) => fillCells(g, cellsOf(battle, ['hill', 'watch']))), W,
    Math.round(10 * res)), W, res, WOBBLE.hill);
  const rock = ragged(rounded(maskOf(W, res, (g) => fillCells(g, cellsOf(battle, ['mountain', 'tunnel']))), W,
    Math.round(8 * res)), W, res, WOBBLE.rock);
  const inside = (mask) => distances(mask.map((v) => 1 - v), W);
  const fresh = { res, W, lines, rivers, road, water, rock, roadOut: inside(road), roadIn: distances(road, W),
    waterOut: inside(water), waterIn: distances(water, W), rockIn: inside(rock) };
  fresh.hill = heightOf(inside(hills), W, RISE.hill * res);
  fresh.rockH = rockHeight(fresh);
  fresh.rocks = paintRocks(fresh);
  fresh.ground = {};
  meadows.set(battle, fresh);
  return fresh;
}

function groundOf(m, frozen) {
  const key = frozen ? 'ice' : 'water';
  if (!m.ground[key]) m.ground[key] = paintField(m, frozen);
  return m.ground[key];
}

function free(m, u, v, pad) {
  const x = Math.floor(u * m.res), y = Math.floor(v * m.res);
  if (x < 0 || y < 0 || x >= m.W || y >= m.W) return false;
  const i = y * m.W + x, gap = pad * m.res;
  return !m.road[i] && !m.water[i] && !m.rock[i] && m.roadIn[i] > gap && m.waterIn[i] > gap
    && distanceToRock(m, x, y) > gap;
}

function distanceToRock(m, x, y) {
  const r = Math.round(4 * m.res);
  for (let dy = -r; dy <= r; dy += 2) {
    for (let dx = -r; dx <= r; dx += 2) {
      const px = x + dx, py = y + dy;
      if (px >= 0 && py >= 0 && px < m.W && py < m.W && m.rock[py * m.W + px]) return Math.hypot(dx, dy);
    }
  }
  return Infinity;
}

function flower(ctx, x, y, kind, size, turn) {
  ctx.fillStyle = 'rgba(20, 50, 16, .28)';
  ctx.beginPath();
  ctx.arc(x + 0.5, y + 0.7, size * 1.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kind.petal;
  for (let k = 0; k < 5; k++) {
    const a = turn + k * Math.PI * 2 / 5;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * size * 0.62, y + Math.sin(a) * size * 0.62, size * 0.58, size * 0.4, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = kind.heart;
  ctx.beginPath();
  ctx.arc(x, y, size * 0.36, 0, Math.PI * 2);
  ctx.fill();
}

function puff(ctx, x, y, size) {
  ctx.fillStyle = 'rgba(20, 50, 16, .22)';
  ctx.beginPath();
  ctx.arc(x + 0.5, y + 0.7, size, 0, Math.PI * 2);
  ctx.fill();
  const fill = ctx.createRadialGradient(x - size * 0.3, y - size * 0.3, 0, x, y, size);
  fill.addColorStop(0, 'rgba(255, 255, 255, .98)');
  fill.addColorStop(0.7, 'rgba(240, 244, 236, .85)');
  fill.addColorStop(1, 'rgba(220, 230, 210, 0)');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, size, 0, Math.PI * 2);
  ctx.fill();
}

function clover(ctx, x, y, size, turn) {
  for (let k = 0; k < 3; k++) {
    const a = turn + k * Math.PI * 2 / 3;
    ctx.fillStyle = k ? '#3f8a2e' : '#4f9a36';
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * size * 0.55, y + Math.sin(a) * size * 0.55, size * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function tuft(ctx, x, y, size, seed) {
  const blades = 5 + Math.floor(hash(seed, 1, 301) * 4);
  ctx.lineCap = 'round';
  for (let k = 0; k < blades; k++) {
    const a = -Math.PI / 2 + (hash(seed, k, 302) - 0.5) * 2.2, len = size * (0.6 + 0.5 * hash(seed, k, 303));
    const bend = (hash(seed, k, 304) - 0.5) * 0.6;
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    ctx.strokeStyle = k % 3 ? 'rgba(46, 104, 34, .9)' : 'rgba(150, 204, 80, .9)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x + (hash(seed, k, 305) - 0.5) * 1.4, y);
    ctx.quadraticCurveTo(x + Math.cos(a + bend) * len * 0.5, y + Math.sin(a + bend) * len * 0.5, ex, ey);
    ctx.stroke();
  }
}

function reed(ctx, x, y, seed) {
  const stems = 3 + Math.floor(hash(seed, 2, 311) * 3);
  ctx.lineCap = 'round';
  for (let k = 0; k < stems; k++) {
    const a = -Math.PI / 2 + (hash(seed, k, 312) - 0.5) * 1.1, len = 5 + 4 * hash(seed, k, 313);
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    ctx.strokeStyle = '#4d7f2a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    if (hash(seed, k, 314) < 0.55) {
      ctx.strokeStyle = '#6b4022';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + (ex - x) * 0.7, y + (ey - y) * 0.7);
      ctx.lineTo(x + (ex - x) * 0.92, y + (ey - y) * 0.92);
      ctx.stroke();
    }
  }
}

function lily(ctx, x, y, size, turn, bloom) {
  ctx.fillStyle = 'rgba(10, 50, 70, .3)';
  ctx.beginPath();
  ctx.arc(x + 0.6, y + 0.8, size, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4f9a3a';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, size, turn + 0.35, turn + Math.PI * 2 - 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30, 80, 30, .6)';
  ctx.lineWidth = 0.5;
  ctx.stroke();
  if (bloom) flower(ctx, x + size * 0.2, y - size * 0.1, { petal: '#ffc2dc', heart: '#ffe46a' }, size * 0.55, turn);
}

function pebble(ctx, x, y, size, turn) {
  ctx.fillStyle = 'rgba(40, 28, 16, .35)';
  ctx.beginPath();
  ctx.ellipse(x + 0.4, y + 0.5, size, size * 0.7, turn, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b8b0a0';
  ctx.beginPath();
  ctx.ellipse(x, y, size, size * 0.7, turn, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, .45)';
  ctx.beginPath();
  ctx.ellipse(x - size * 0.3, y - size * 0.25, size * 0.35, size * 0.22, turn, 0, Math.PI * 2);
  ctx.fill();
}

function details(ctx, battle, m) {
  const blocked = new Set(battle.road.map(([x, y]) => y * SIZE + x));
  battle.tiles.forEach((tile, at) => {
    if (tile && tile !== 'hill') return;
    const cx = at % SIZE, cy = Math.floor(at / SIZE), roll = (k, s) => hash(at, k, s);
    if (blocked.has(at)) return;
    const tufts = 2 + Math.floor(roll(0, 401) * 3);
    for (let k = 0; k < tufts; k++) {
      const u = (cx + roll(k, 402)) * CELL, v = (cy + roll(k, 403)) * CELL;
      if (free(m, u, v, 1.5)) tuft(ctx, EDGE + u, EDGE + v, 4 + 2 * roll(k, 404), at * 7 + k);
    }
    if (roll(1, 405) < 0.35) {
      const u = (cx + 0.2 + 0.6 * roll(2, 406)) * CELL, v = (cy + 0.2 + 0.6 * roll(3, 407)) * CELL;
      for (let k = 0; k < 3; k++) {
        const pu = u + (roll(k, 408) - 0.5) * 7, pv = v + (roll(k, 409) - 0.5) * 7;
        if (free(m, pu, pv, 2)) clover(ctx, EDGE + pu, EDGE + pv, 2.2, roll(k, 410) * 6);
      }
    }
    const clusters = Math.floor(roll(4, 411) * 3.2);
    for (let n = 0; n < clusters; n++) {
      const u = (cx + 0.15 + 0.7 * roll(n, 412)) * CELL, v = (cy + 0.15 + 0.7 * roll(n, 413)) * CELL;
      const pick = roll(n, 414), count = 2 + Math.floor(roll(n, 415) * 5);
      for (let k = 0; k < count; k++) {
        const pu = u + (roll(n * 9 + k, 416) - 0.5) * 11, pv = v + (roll(n * 9 + k, 417) - 0.5) * 11;
        if (!free(m, pu, pv, 2.5)) continue;
        if (pick < 0.12) puff(ctx, EDGE + pu, EDGE + pv, 2.1);
        else {
          const kind = FLOWERS[Math.floor(roll(n, 418) * FLOWERS.length)];
          flower(ctx, EDGE + pu, EDGE + pv, kind, kind.size * (0.8 + 0.35 * roll(n * 9 + k, 419)),
            roll(n * 9 + k, 420) * 6);
        }
      }
    }
  });
}

function shoreline(ctx, battle, m) {
  const step = 4;
  for (let v = 2; v < SIZE * CELL; v += step) {
    for (let u = 2; u < SIZE * CELL; u += step) {
      const x = Math.floor(u * m.res), y = Math.floor(v * m.res), i = y * m.W + x, gap = m.waterIn[i] / m.res;
      const seed = Math.round(u * 31 + v * 17);
      if (gap > 0.3 && gap < 2.6 && !m.road[i] && m.roadIn[i] > 3 * m.res && !m.rock[i] && hash(seed, 0, 501) < 0.16) {
        reed(ctx, EDGE + u + (hash(seed, 1, 502) - 0.5) * 2, EDGE + v + (hash(seed, 2, 503) - 0.5) * 2, seed);
      }
    }
  }
  const lakes = new Set(battle.tiles.map((tile, at) => (tile === 'lake' ? at : -1)).filter((at) => at >= 0));
  for (const at of lakes) {
    if (hash(at, 0, 511) > 0.4) continue;
    const pads = 1 + Math.floor(hash(at, 1, 512) * 3);
    for (let k = 0; k < pads; k++) {
      const u = (at % SIZE + 0.2 + 0.6 * hash(at, k, 513)) * CELL, v = (Math.floor(at / SIZE) + 0.2 + 0.6 * hash(at, k, 514)) * CELL;
      const i = Math.floor(v * m.res) * m.W + Math.floor(u * m.res);
      if (m.waterOut[i] / m.res < 5) continue;
      lily(ctx, EDGE + u, EDGE + v, 2.6 + hash(at, k, 515) * 1.4, hash(at, k, 516) * 6, hash(at, k, 517) < 0.3);
    }
  }
}

function roadside(ctx, m) {
  for (const line of m.lines) {
    for (let d = 3; d < line.length; d += 5) {
      const p = pointAt(line, d), seed = Math.round(d * 13 + p.x * 7);
      if (hash(seed, 0, 601) > 0.22) continue;
      const side = hash(seed, 1, 602) < 0.5 ? -1 : 1, off = CELL * ROAD.half * (0.55 + 0.5 * hash(seed, 2, 603));
      const u = p.x - p.ty * off * side, v = p.y + p.tx * off * side;
      const x = Math.floor(u * m.res), y = Math.floor(v * m.res);
      if (x < 0 || y < 0 || x >= m.W || y >= m.W || m.water[y * m.W + x] || m.rock[y * m.W + x]) continue;
      pebble(ctx, EDGE + u, EDGE + v, 0.9 + 0.9 * hash(seed, 3, 604), hash(seed, 4, 605) * 3);
    }
  }
}

function bridges(ctx, battle) {
  const road = new Set(battle.road.map(([x, y]) => y * SIZE + x));
  battle.tiles.forEach((tile, cell) => {
    if (tile !== 'bridge') return;
    const across = road.has(cell - 1) || road.has(cell + 1), x = field(cell % SIZE + 0.5), y = field(Math.floor(cell / SIZE) + 0.5);
    ctx.save();
    ctx.translate(x, y);
    if (!across) ctx.rotate(Math.PI / 2);
    const long = CELL * 0.82, wide = CELL * 0.62;
    ctx.fillStyle = 'rgba(10, 40, 60, .35)';
    ctx.fillRect(-long / 2 + 1.5, -wide / 2 + 2.5, long, wide);
    ctx.fillStyle = '#5a3b20';
    ctx.fillRect(-long / 2, -wide / 2, long, wide);
    const planks = 8, w = long / planks;
    for (let k = 0; k < planks; k++) {
      const tone = 0.85 + 0.3 * hash(cell, k, 701), sway = (hash(cell, k, 702) - 0.5) * 1.6;
      ctx.fillStyle = 'rgb(' + Math.round(168 * tone) + ',' + Math.round(120 * tone) + ',' + Math.round(70 * tone) + ')';
      ctx.fillRect(-long / 2 + k * w + 0.4, -wide / 2 - 1 + sway, w - 0.8, wide + 2);
      ctx.fillStyle = 'rgba(255, 230, 180, .22)';
      ctx.fillRect(-long / 2 + k * w + 0.4, -wide / 2 - 1 + sway, w - 0.8, 1.2);
    }
    for (const edge of [-1, 1]) {
      ctx.fillStyle = '#4a2f18';
      ctx.fillRect(-long / 2 - 1, edge * wide / 2 - 1.3, long + 2, 2.6);
      ctx.fillStyle = 'rgba(255, 220, 170, .3)';
      ctx.fillRect(-long / 2 - 1, edge * wide / 2 - 1.3, long + 2, 0.8);
      for (const end of [-1, 1]) {
        ctx.fillStyle = '#3a2412';
        ctx.beginPath();
        ctx.arc(end * (long / 2 + 0.5), edge * wide / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  });
}

function grid(ctx) {
  ctx.strokeStyle = 'rgba(18, 52, 14, .13)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let i = 1; i < SIZE; i++) {
    ctx.moveTo(field(i), EDGE);
    ctx.lineTo(field(i), EDGE + CELL * SIZE);
    ctx.moveTo(EDGE, field(i));
    ctx.lineTo(EDGE + CELL * SIZE, field(i));
  }
  ctx.stroke();
}

export function meadowRelief(ctx, battle) {
  const m = meadowOf(battle, scaleOf(ctx));
  return { hills: null, low: null, high: m.rocks, liquid: battle.liquid };
}

export function paintMeadowGround(ctx, battle) {
  const m = meadowOf(battle, scaleOf(ctx)), side = SIZE * CELL, smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(groundOf(m, battle.liquid === 'ice'), EDGE, EDGE, side, side);
  ctx.save();
  ctx.beginPath();
  ctx.rect(EDGE, EDGE, side, side);
  ctx.clip();
  grid(ctx);
  roadside(ctx, m);
  if (battle.liquid !== 'ice') shoreline(ctx, battle, m);
  details(ctx, battle, m);
  bridges(ctx, battle);
  ctx.drawImage(m.rocks, EDGE, EDGE, side, side);
  ctx.restore();
  ctx.imageSmoothingEnabled = smooth;
}

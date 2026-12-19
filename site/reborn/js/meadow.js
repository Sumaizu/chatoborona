import { SIZE } from './field.js';
import { CELL, EDGE, mouthsOf, roadLines } from './terrain.js';
import { canvasOf, centerline, clamp, distances, fbm, hash, mix, noise, pointAt, step } from './sea.js';

const SUN = (() => {
  const l = Math.hypot(0.55, 0.75, 1.1);
  return [-0.55 / l, -0.75 / l, 1.1 / l];
})();
const GRASS = { deep: [30, 86, 62], mid: [98, 150, 69], light: [168, 187, 76], tip: [236, 223, 128], dry: [194, 177, 103],
  shade: [31, 79, 58] };
const DIRT = { edge: [164, 120, 75], mid: [224, 183, 119], deep: [240, 205, 148], rut: [159, 108, 67], mud: [165, 121, 76],
  wet: [144, 105, 72], pebble: [248, 225, 180] };
const WATER = { bank: [89, 79, 49], sand: [230, 204, 147], edge: [159, 225, 186], shallow: [50, 175, 165],
  deep: [24, 119, 143], abyss: [22, 74, 108], shine: [240, 252, 255] };
const ICE = { edge: [214, 236, 246], light: [196, 228, 244], deep: [150, 200, 230], crack: [255, 255, 255],
  vein: [120, 172, 208] };
const STONE = { light: [176, 170, 156], mid: [134, 128, 116], dark: [92, 88, 82], crack: [46, 44, 42], moss: [98, 148, 58],
  mossLight: [140, 186, 78] };
const ROAD = { half: 0.42, ruts: 7.6, rut: 1.1, crown: 10.6 };
const RISE = { hill: 15, rock: 14 };
const WOBBLE = { water: [4.5, 7, 141], hill: [5, 16, 142], rock: [5, 6, 143] };
const FLOWERS = [
  { petal: '#ffffff', heart: '#ffd23c', size: 2 },
  { petal: '#ffe04a', heart: '#e08a12', size: 1.8 },
  { petal: '#ffebc2', heart: '#ffe46a', size: 1.9 },
  { petal: '#a2afff', heart: '#fff1a0', size: 1.7 },
  { petal: '#78b4ff', heart: '#ffffff', size: 1.5 },
  { petal: '#fc7540', heart: '#2b1a12', size: 2.2 },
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
  const patch = noise(u / 62, v / 50, 98), tuft = noise((u + v * .35) / 4, v / 5, 102);
  const blade = noise((u + v * .42) / .85, v / 2.1, 103);
  const sun = patch * .68 + fbm(u, v, 101) * .32 + tuft * .13;
  let c = mix(GRASS.deep, GRASS.mid, step(.18, .57, sun));
  c = mix(c, GRASS.light, step(.49, .81, sun) * .86);
  c = mix(c, GRASS.tip, step(.67, .98, blade) * (.09 + .24 * tuft));
  const lum = .88 + .14 * blade + .1 * tuft + (hash(x, y, 104) - .5) * .06;
  return [c, lum];
}

function roadAt(depth, u, v, x, y, grass) {
  const grain = hash(x,y,109), patch = noise(u/17,v/17,110);
  const grit = noise(u/1.4,v/1.3,111), clay = noise(u/5,v/4,112);
  const eroded = depth + (clay-.5)*4 + (grit-.5)*2.5 + (patch-.5)*3;
  const shoulder = mix(grass, GRASS.dry, .25 + .55*grit);
  let dirt = mix(DIRT.edge, DIRT.deep, .16 + .44*clay + .29*grit);
  dirt = mix(dirt, DIRT.mud, step(.54,.96,patch)*.75);
  const shale = step(.5,.8,noise(u/8,v/8,115));
  const slab = noise(u/2.6,v/2,116);
  if (slab > .55) {
    const rim = noise((u-.48)/2.6,(v-.55)/2,116);
    dirt = mix(dirt, rim < .55 ? [215,187,145] : [184,155,117], shale*.84);
  } else if (noise((u-.58)/2.6,(v-.65)/2,116) > .55) dirt = mix(dirt, DIRT.rut, shale*.75);
  if (grain > .994) dirt = DIRT.pebble;
  return [mix(shoulder,dirt,step(.7,4.3,eroded)), .91+.13*grain+.08*grit];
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
  c = mix(c, WATER.shine, ripple * (0.07 + 0.18 * noise(u / 12, v / 12, 135)));
  return [c, 0.97 + 0.06 * noise(u / 6, v / 6, 136)];
}

function paintField(m, frozen) {
  const { W, res } = m, canvas = canvasOf(W), g = canvas.getContext('2d'), image = g.createImageData(W, W);
  const data = image.data, shiftHill = Math.round(6 * res) * (W + 1);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, u = (x + 0.5) / res, v = (y + 0.5) / res;
      let [c, lum] = grassAt(u, v, x, y);
      if (x > 0 && y > 0 && x < W - 1 && y < W - 1) {
        const h = m.hill[i];
        if (h > 0) {
          const lit = shading(m.hill, i, W, res, 3.2);
          c = mix(c, [187,201,92], h * .68);
          c = lit > 0 ? mix(c, GRASS.tip, clamp(lit * 2.4)) : mix(c, GRASS.shade, clamp(-lit * 1.25));
          const face = step(.12,.35,h)*(1-step(.62,.86,h));
          const seam = noise(u/3,v/4,342);
          const chips = noise((u+v*.4)/1.9,v/1.5,354);
          const cliff = mix([68,57,44],[191,158,104],clamp(seam*.76 + chips*.54-.15));
          c = mix(c, [138,162,57], h * step(.32,.74,noise(u/9,v/11,355)) * .55);
          c = mix(c,cliff,face*(.22+.76*step(.01,.19,-lit)));
          lum *= 1 - .34*step(.04,.3,h)*(1-step(.32,.6,h));
        }
        const behind = i - shiftHill >= 0 ? m.hill[i - shiftHill] : 0;
        if (behind > h) c = mix(c, GRASS.shade, 0.52 * (behind - h));
      }
      const near = m.roadIn[i] / res;
      if (near > 0 && near < 6) {
        const wear = Math.pow(1 - near / 6, 2) * (0.35 + 0.65 * noise(u / 3, v / 3, 105));
        c = mix(c, GRASS.dry, wear * 0.5);
      }
      const shore = m.waterIn[i] / res;
      if (shore > 0 && shore < 6) {
        const bank = Math.pow(1 - shore / 6, 1.2);
        c = mix(c, hash(x, y, 120) < 0.3 ? WATER.sand : WATER.bank, bank * 0.98);
      }
      if (m.road[i] && !m.water[i]) [c, lum] = roadAt(m.roadOut[i] / res, u, v, x, y, c);
      if (m.water[i]) {
        const depth = m.waterOut[i] / res;
        [c, lum] = waterAt(depth, u, v, x, y, frozen);
      }
      if (m.shade[i] && !m.water[i]) {
        const t = m.shade[i]/255;
        c = mix(c,[22,15,9],t*.96);
        lum *= 1-.25*t;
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

function bank(u,v,inside) {
  const grain=noise(u/.9,v/.86,611), chip=noise(u/3,v/4,612);
  const ledge=inside+4*(chip-.5)+1.6*(grain-.5);
  const split=noise(u/5+v*.07,v/10,617);
  const clay=mix([58,40,29],[166,121,74],clamp(.48*split+.45*chip+.26*grain));
  const strata=Math.sin(ledge*1.9+chip*4);
  const earth=mix(clay,[53,39,26],step(.55,.99,strata)*.45);
  const [grass]=grassAt(u,v,Math.floor(u),Math.floor(v));
  const turf=mix([48,83,34],grass,clamp(.5+chip*.7));
  const lip=mix(turf,[210,210,98],step(.58,.94,grain)*.65);
  return mix(earth,lip,step(5,7,ledge));
}

function paintRocks(m,battle) {
  const { W, res } = m, canvas = canvasOf(W), g = canvas.getContext('2d'), image = g.createImageData(W, W);
  const data = image.data;
  for (let y = 1; y < W - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, inside = m.rockIn[i] / res;
      if (inside <= 0) continue;
      const u = (x + 0.5) / res, v = (y + 0.5) / res;
      const slope = m.slope[i]/255;
      const [grass,light] = grassAt(u,v,x,y);
      const c = mix(grass,bank(u,v,inside),slope);
      const h = m.relief;
      const gx = (h[i+1]-h[i-1])*res*.5, gy = (h[i+W]-h[i-W])*res*.5;
      const sun = (.78+.46*gx+.58*gy)/Math.hypot(1,gx,gy);
      const face = step(0,4,h[i]);
      const lum = (light*(1-slope) + slope*(.66+.37*step(0,7,inside))) *
        (1 + face*(.68*(sun-.78)+.18*step(4,16,h[i])));

      const o = i * 4;
      data[o] = clamp(c[0] * lum, 0, 255);
      data[o + 1] = clamp(c[1] * lum, 0, 255);
      data[o + 2] = clamp(c[2] * lum, 0, 255);
      data[o + 3] = Math.round(255 * clamp(inside / 1.1));
    }
  }
  g.putImageData(image, 0, 0);
  g.scale(res,res);
  for (const mouth of mouthsOf(battle)) if (mouth.spawn) cutBank(g,mouth,true);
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
  const rock = ragged(rounded(maskOf(W, res, (g) => fillCells(g, cellsOf(battle, ['mountain', 'tunnel']))), W,
    Math.round(8 * res)), W, res, WOBBLE.rock);
  const relief = new Float32Array(W*W);
  const slope = new Uint8Array(W*W), shade = new Uint8Array(W*W);
  for (const mouth of mouthsOf(battle)) {
    if (!mouth.spawn) continue;
    const cx = mouth.x - EDGE, cy = mouth.y - EDGE;
    const dx = Math.round(Math.cos(mouth.angle)), dy = Math.round(Math.sin(mouth.angle));
    for (let y = Math.max(0,Math.floor((cy-49)*res)); y < Math.min(W,(cy+49)*res); y++) {
      for (let x = Math.max(0,Math.floor((cx-49)*res)); x < Math.min(W,(cx+49)*res); x++) {
        const u = x/res-cx, v = y/res-cy;
        const along = u*dx+v*dy, across = v*dx-u*dy;
        if (along > 17 || Math.abs(across)>48) continue;
        const radius = Math.hypot((along+29)/39, across/46);
        const grit = noise(u/7,v/7,330)*.13 + noise(u/2,v/2,331)*.05;
        const recess = Math.hypot(Math.min(0,along+3)/17,across/14);
        const i = y*W+x;
        const lip = 1-step(1,1.42,recess);
        const base = step(0,.34, .97 + grit*.48 - radius);
        const ridge = Math.hypot((along+24)/31,across/43);
        const crown = 1-step(.08,1,ridge+(grit-.09)*.42);
        relief[i] = (crown*17 + 3.5*lip*base + 7*(1-step(0,1,Math.hypot((along+14)/21,(Math.abs(across)-24)/19)))*base)*step(.86,1.29,recess);
        slope[i] = Math.round(255*Math.max(lip,base));
        const depth = 1-step(-8,14,along + across*across*.018 + 9*(grit-.09));
        shade[i] = Math.round(255*depth*(1-step(.98,1.25,recess)));
        rock[i] = radius < .91+grit && recess > .92+grit ? 1 : 0;
      }
    }
  }
  const inside = (mask) => distances(mask.map((v) => 1 - v), W);
  const fresh = { relief, slope, shade, res, W, lines, rivers, road, water, rock, roadOut: inside(road), roadIn: distances(road, W),
    waterOut: inside(water), waterIn: distances(water, W), rockIn: inside(rock) };
  fresh.hill = new Float32Array(W * W);
  for (const [col,row] of cellsOf(battle,['hill','watch'])) {
    const cx = (col+.5)*CELL, cy = (row+.5)*CELL;
    const rx = 22+hash(col,row,901)*12, ry = 21+hash(col,row,902)*13;
    const sx = (hash(col,row,903)-.5)*13, sy = (hash(col,row,904)-.5)*13;
    for (let y=Math.max(0,Math.floor((cy-44)*res)); y<Math.min(W,(cy+44)*res); y++) {
      for (let x=Math.max(0,Math.floor((cx-44)*res)); x<Math.min(W,(cx+44)*res); x++) {
        const i=y*W+x, u=x/res, v=y/res;
        const a=(u-cx-sx+13*(noise(u/24,v/24,905)-.5))/rx;
        const b=(v-cy-sy+14*(noise(u/21,v/21,906)-.5))/ry;
        const weight=Math.max(0,1-a*a-b*b);
        fresh.hill[i] = fresh.hill[i]+weight*weight;
      }
    }
  }
  for (let i=0;i<W*W;i++) {
    if (!fresh.hill[i]) continue;
    const u=(i%W)/res, v=Math.floor(i/W)/res;
    const rough = .31*(noise(u/9,v/9,907)-.5)+.13*(noise(u/3,v/3,908)-.5);
    fresh.hill[i]=step(.05,.7,fresh.hill[i]+rough);
  }
  fresh.rocks = paintRocks(fresh,battle);
  delete fresh.relief;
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
    const clusters = Math.floor(roll(4, 411) * 2.05);
    for (let n = 0; n < clusters; n++) {
      const u = (cx + 0.15 + 0.7 * roll(n, 412)) * CELL, v = (cy + 0.15 + 0.7 * roll(n, 413)) * CELL;
      const pick = roll(n, 414), count = 2 + Math.floor(roll(n, 415) * 5);
      for (let k = 0; k < count; k++) {
        const pu = u + (roll(n * 9 + k, 416) - 0.5) * 16, pv = v + (roll(n * 9 + k, 417) - 0.5) * 16;
        if (!free(m, pu, pv, 2.5)) continue;
        if (pick < 0.12) puff(ctx, EDGE + pu, EDGE + pv, 2.1);
        else {
          const kind = FLOWERS[Math.floor(roll(n, 418) * FLOWERS.length)];
          flower(ctx, EDGE + pu, EDGE + pv, kind, kind.size * (0.58 + 0.33 * roll(n * 9 + k, 419)),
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
    const long = CELL * 1.04, wide = CELL * 0.62;
    ctx.fillStyle = 'rgba(10, 40, 60, .35)';
    ctx.fillRect(-long / 2 + 1.5, -wide / 2 + 2.5, long, wide);
    ctx.fillStyle = '#5a3b20';
    ctx.fillRect(-long / 2, -wide / 2, long, wide);
    const planks = 8, w = long / planks;
    for (let k = 0; k < planks; k++) {
      const tone = 0.85 + 0.3 * hash(cell, k, 701), sway = (hash(cell, k, 702) - 0.5) * 1.6;
      ctx.fillStyle = 'rgb(' + Math.round(168 * tone) + ',' + Math.round(120 * tone) + ',' + Math.round(70 * tone) + ')';
      ctx.fillRect(-long / 2 + k * w + 0.4, -wide / 2 - 1 + sway, w - 0.8, wide + 2);
      const left = -long / 2 + k * w;
      ctx.fillStyle = '#ffdc9599';
      ctx.fillRect(left + .4, -wide / 2 + sway, .55, wide);
      ctx.fillStyle = '#44251069';
      ctx.fillRect(left + 1.7, -wide / 2 + sway + 4 * hash(k, cell, 705), .45, wide * .68);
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
        const px = end * (long / 2 - 1), py = edge * wide / 2;
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dbad69';
        ctx.beginPath();
        ctx.arc(px - .3, py - .6, 1.87, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#694329';
        ctx.beginPath();
        ctx.arc(px, py - .5, .8, 0, Math.PI * 2);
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
  undergrowth(ctx, m);
  grid(ctx);
  roadside(ctx, m);
  if (battle.liquid !== 'ice') shoreline(ctx, battle, m);
  details(ctx, battle, m);
  bridges(ctx, battle);
  ctx.drawImage(m.rocks, EDGE, EDGE, side, side);
  ctx.restore();
  ctx.imageSmoothingEnabled = smooth;
}

function undergrowth(ctx, m) {
  const side = SIZE * CELL;
  ctx.save();
  ctx.translate(EDGE, EDGE);
  const bushes = [];
  for (let k = 0; k < 480; k++) {
    const x = hash(k, 0, 808) * side, y = hash(k, 1, 808) * side;
    const rim = Math.min(x, y, side - x, side - y);
    const i = Math.floor(y * m.res) * m.W + Math.floor(x * m.res);
    if (rim > 17 && m.waterIn[i] > 17 * m.res && k > 36) continue;
    for (let j = 0; j < 6; j++) {
      const u = x + 25 * (hash(k, j, 809) - .5), v = y + 20 * (hash(k, j, 810) - .5);
      const r = (rim < 17 ? 6 : 3) + 6 * hash(k, j, 811);
      if (free(m, u, v, r * .83)) bushes.push({u, v, r, key:k * 6 + j});
    }
  }
  for (const {u, v, r} of bushes) {
    const g = ctx.createRadialGradient(u + 2, v + 3, 0, u + 2, v + 3, r * 1.63);
    g.addColorStop(0, '#102d27d9');
    g.addColorStop(1, '#102d2700');
    ctx.fillStyle = g;
    ctx.fillRect(u + 2 - r * 2, v + 3 - r * 2, r * 4, r * 4);
  }
  const leaves = ['#163f32','#20543b','#326640','#51863e','#7ca442','#adbf59','#ddda7a'];
  for (const {u, v, r, key} of bushes.sort((a,b) => a.v - b.v)) {
    for (let n = 0; n < 86; n++) {
      const a = hash(key,n,812) * Math.PI * 2, d = Math.sqrt(hash(key,n,813));
      const x = Math.cos(a) * d, y = Math.sin(a) * d;
      const lit = 3.3 - x - y * 2 - d + hash(key,n,814) * 2 + (key % 3 - 1) * .6;
      ctx.fillStyle = leaves[Math.max(0, Math.min(6, Math.floor(lit)))];
      ctx.beginPath();
      const l = r * (n < 26 ? .39 : .21);
      ctx.ellipse(u + r * x, v + r * y * .81, l, l * .61, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function breezeSites(m) {
  const grass = [], ripples = [], side = SIZE * CELL;
  for (let k = 0; k < 3200; k++) {
    const x = hash(k,0,821) * side, y = hash(k,1,821) * side;
    const i = Math.floor(y * m.res) * m.W + Math.floor(x * m.res);
    const phase = hash(k,2,821) * 6.28;
    if (m.waterOut[i] > 5 * m.res && m.roadIn[i] > 6 * m.res && ripples.length < 115)
      ripples.push({x,y,phase});
    else if (k < 430 && free(m,x,y,3))
      grass.push({x,y,phase,h:3 + 3 * hash(k,3,821)});
  }
  return {grass,ripples};
}

export function paintMeadowWind(ctx, battle, time) {
  const m = meadows.get(battle);
  if (!m) return;
  const {grass,ripples} = m.breeze || (m.breeze = breezeSites(m));
  const side = SIZE * CELL;
  ctx.save();
  ctx.translate(EDGE,EDGE);
  ctx.beginPath();
  ctx.rect(0,0,side,side);
  ctx.clip();
  ctx.lineCap = 'round';
  for (let layer = 0; layer < 2; layer++) {
    ctx.strokeStyle = layer ? '#fff3a88c' : '#2349288a';
    ctx.lineWidth = layer ? .68 : 1;
    ctx.beginPath();
    for (const {x,y,h,phase} of grass) {
      const wind = 1 + 1.5 * Math.sin(time * 2.4 - x * .045 - y * .021) + .55 * Math.sin(time * 4 + phase);
      for (let j = -1; j <= 1; j++) {
        const dx = wind + j * 2, dy = h - Math.abs(j);
        ctx.moveTo(x + j + dx * layer * .44, y - dy * layer * .58);
        ctx.quadraticCurveTo(x + j + dx * (layer ? .67 : .21), y - dy * (layer ? .85 : .59), x + j + dx, y - dy);
      }
    }
    ctx.stroke();
  }
  if (battle.liquid !== 'ice') {
    ctx.strokeStyle = '#e1fff6';
    ctx.lineWidth = .84;
    for (const {x,y,phase} of ripples) {
      const t = (time * .46 + phase) % 1;
      ctx.globalAlpha = Math.sin(Math.PI * t) ** 2 * .82;
      ctx.beginPath();
      if (phase < 1) ctx.ellipse(x,y,.5 + t * 4,.3 + t * 2,0,.25,5.7);
      else {
        const u = x + t * 4 - 3, v = y + .6 * Math.sin(time * 3 + phase);
        ctx.moveTo(u - 1,v);
        ctx.quadraticCurveTo(u,v + .8,u + 3,v - .3);
        ctx.moveTo(u + 1,v + 1.5);
        ctx.lineTo(u + 2,v + 1.5);
      }
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#fff5b6';
  for (let k = 0; k < 40; k++) {
    const x = (hash(k,0,823) * side + time * (4 + k % 6)) % side;
    const y = hash(k,1,823) * side + 7 * Math.sin(time * .78 + k);
    ctx.globalAlpha = .77 * Math.sin(time * .83 + k) ** 4;
    ctx.beginPath();
    ctx.arc(x,y,.88,0,Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function cutBank(g, mouth, roots) {
  g.save();
  g.translate(mouth.x-EDGE,mouth.y-EDGE);
  g.rotate(mouth.angle-Math.PI/2);
  const fill = (path,color) => {
    g.fillStyle=color;
    g.fill(new Path2D(path));
  };
  const wash = (a,b,c,d,colors) => {
    const f=g.createLinearGradient(a,b,c,d);
    colors.forEach((color,i)=>f.addColorStop(i/(colors.length-1),color));
    return f;
  };
  const arch = 'M-16 2 Q-13 -1 -13 -7 C-12 -17 -5 -18 1 -18 Q11 -18 13 -9 L15 1';
  fill(arch+' Q23 -11 19 -17 L12 -24 Q1 -27 -13 -24 L-21 -14 Q-23 -6 -16 2Z',
    wash(0,-25,0,2,['#6e4a26','#382114','#24190f','#80532666']));
  fill('M-19 -3 L-16 -13 L-12 -18 L-5 -21 L4 -21 L13 -18 L18 -10 L17 -3 L23 -10 L20 -22 L8 -26 L-14 -26 L-24 -15Z',
    wash(-21,-18,20,-11,['#966737','#654125','#ac743d','#5e402b','#624128']));
  const crown = 'M-32 -10 Q-26 -14 -23 -15 L-21 -14 Q-16 -22 -10 -21 L-8 -23 Q-1 -21 5 -23 L11 -21 L13 -22 Q21 -17 23 -13 L27 -13 L32 -9 L35 -30 L-36 -30Z';
  fill(crown,wash(0,-30,0,-11,['#94ad4700','#abba50ad','#668834','#3c652c00']));
  function chip(x,y,r,t) {
    g.save(); g.translate(x,y); g.scale(r,r*.78);
    fill('M-1 0L-.6 -.8L.36 -1L1 -.25L.75 .55L-.42 .7Z','#38291999');
    fill('M-1 -.18L-.6 -.93L.32 -1.1L.92 -.46L.59 .23L-.46 .44Z',t?'#8d7754':'#706144');
    fill('M-1 -.18L-.6 -.93L.32 -1.1L.52 -.7L-.33 -.29Z',t?'#ceb67b':'#aa9b6e');
    fill('M.52 -.7L.92 -.46L.59 .23L-.46 .44L-.33 -.29Z','#423d2a83');
    g.restore();
  }
  if (roots) {
    for (const [x,y,r] of [[-18,-8,4],[-22,-5,2.8],[-16,-3,2.2],[19,-9,4.8],[16,-4,2.6],[22,-3,1.7],[24,-6,1.6],[-21,-1,1.2],[17,1,1.2]]) chip(x,y,r,x<0);
    for (const [x,y,l] of [[-15,-17,6],[-12,-20,5],[6,-22,5],[12,-18,8],[16,-16,4],[-5,-22,3]]) {
      g.save();g.translate(x,y);g.scale(x<0?-1:1,l/6);
      fill('M-1 -2 Q-1 1 1 3 L.5 6 L2 3 L4 4 L1.5 2 L1 -2Z','#392715');
      fill('M-.7 -2 L-.2 1 L1 3 L1.4 2 L.4 0 L.3 -2Z','#c18643');
      g.restore();
    }
  }
  for(let i=0;i<130;i++) {
    const x=hash(i,1,752)*55-27.5;
    const y=-22.4 + x*x*.016 + (hash(i,2,752)-.68)*5;
    const size=.55+hash(i,3,752)*1.45;
    g.save();g.translate(x,y);g.scale(size,size);
    fill('M-1 0Q-1.5 1 -.2 1.8L1 .8L1 -.2Z','#283f1db3');
    fill('M-1 0Q-1 -1 0 -.7L1 -.5L.7 .4L-.2 .85Z', ['#59772c','#779336','#a4b745','#46652b'][i%4]);
    fill('M0 .2L-1 -1.8L.1 -.5L1 -1.6Z',i%3?'#aec74d':'#d8d46a');
    g.restore();
  }
  g.restore();
}

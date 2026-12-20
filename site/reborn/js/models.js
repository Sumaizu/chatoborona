const OUT = [18, 12, 28];
const SHADE = [44, 26, 86];
const DEEP = [22, 14, 52];
const WARM = [255, 238, 196];
const SHINE = [255, 252, 238];
const SKIN = '#e8b890';
const METAL = '#9aa3ad';
const STEEL = '#5d6670';
const WOOD = '#8a5a2e';
const GOLD = '#e0b43a';
const PAD = 0.3;

const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const LIGHT = unit([-0.42, -0.58, 0.9]);
const mix = (a, b, t) => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t)];
const ramps = new Map();

function ramp(color) {
  if (ramps.has(color)) return ramps.get(color);
  const base = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
  const tones = [mix(base, DEEP, 0.55), mix(base, SHADE, 0.28), base, mix(base, WARM, 0.26), mix(base, SHINE, 0.6)];
  ramps.set(color, tones);
  return tones;
}

class Model {
  constructor(size, k, center = size / 2, centerY = center) {
    this.reload = -1;
    this.w = size;
    this.h = size;
    this.k = k;
    this.center = center;
    this.centerY = centerY;
    this.pad = Math.ceil(size * PAD);
    this.side = size + this.pad * 2;
    const cells = this.side * this.side;
    this.c = new Array(cells).fill(null);
    this.z = new Float32Array(cells).fill(-1e9);
    this.n = new Array(cells).fill(null);
    this.flat = new Uint8Array(cells);
    this.gloss = new Float32Array(cells);
  }

  place(x, y) {
    return [this.pad + this.w / 2 + (x - this.center) * this.k, this.pad + this.h / 2 + (y - this.centerY) * this.k];
  }

  plot(x, y, z, color, n, flat, gloss) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.side || y >= this.side) return;
    const i = y * this.side + x;
    if (z <= this.z[i]) return;
    this.z[i] = z;
    this.c[i] = color;
    this.n[i] = n;
    this.flat[i] = flat;
    this.gloss[i] = gloss;
  }

  egg(cx, cy, cz, rx, ry, rz, color, gloss = 0) {
    [cx, cy] = this.place(cx, cy);
    const k = this.k;
    rx *= k;
    ry *= k;
    rz *= k;
    cz *= k;
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) {
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, q = 1 - dx * dx - dy * dy;
        if (q < 0) continue;
        const dz = Math.sqrt(q);
        this.plot(x, y, cz + dz * rz, color, unit([dx / rx, dy / ry, dz / rz]), 0, gloss);
      }
    }
  }

  ball(cx, cy, cz, r, color, gloss = 0) {
    this.egg(cx, cy, cz, r, r, r, color, gloss);
  }

  limb(x0, y0, z0, x1, y1, z1, r, color, gloss = 0, r1 = r) {
    [x0, y0] = this.place(x0, y0);
    [x1, y1] = this.place(x1, y1);
    const k = this.k;
    r *= k;
    r1 *= k;
    z0 *= k;
    z1 *= k;
    const big = Math.max(r, r1), vx = x1 - x0, vy = y1 - y0, len2 = vx * vx + vy * vy || 1;
    for (let y = Math.floor(Math.min(y0, y1) - big - 1); y <= Math.max(y0, y1) + big + 1; y++) {
      for (let x = Math.floor(Math.min(x0, x1) - big - 1); x <= Math.max(x0, x1) + big + 1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const t = Math.max(0, Math.min(1, ((px - x0) * vx + (py - y0) * vy) / len2)), rr = r + (r1 - r) * t;
        const dx = px - (x0 + vx * t), dy = py - (y0 + vy * t), d2 = dx * dx + dy * dy;
        if (d2 > rr * rr) continue;
        const dz = Math.sqrt(rr * rr - d2);
        this.plot(x, y, z0 + (z1 - z0) * t + dz, color, unit([dx / rr, dy / rr, dz / rr]), 0, gloss);
      }
    }
  }

  sheet(points, z, color, n = [0, 0, 1]) {
    const spots = points.map(([x, y]) => this.place(x, y)), normal = unit(n);
    const xs = spots.map((spot) => spot[0]), ys = spots.map((spot) => spot[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
        const px = x + 0.5, py = y + 0.5;
        let inside = false;
        for (let i = 0, j = spots.length - 1; i < spots.length; j = i++) {
          const [xi, yi] = spots[i], [xj, yj] = spots[j];
          if (yi > py !== yj > py && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.plot(x, y, z * this.k, color, normal, 0, 0);
      }
    }
  }

  dot(x, y, color, z = 99) {
    [x, y] = this.place(x + 0.5, y + 0.5);
    this.plot(x, y, z * this.k, color, [0, 0, 1], 1, 0);
  }

  paint() {
    const w = this.side, h = this.side, canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.fine = 2;
    canvas.span = this.w;
    const g = canvas.getContext('2d'), image = g.createImageData(w, h), data = image.data;
    const put = (x, y, rgb) => {
      const i = (y * w + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, color = this.c[i];
        if (!color) continue;
        const tones = ramp(color);
        if (this.flat[i]) {
          put(x, y, tones[2]);
          continue;
        }
        const n = this.n[i], d = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
        if (this.fieldDetail) {
          let occlusion = 0;
          for (const delta of [-w, -1, 1, w]) {
            if (this.z[i + delta * 2] > this.z[i] + this.k * 0.6) occlusion += 0.09;
            if (this.z[i + delta * 5] > this.z[i] + this.k * 1.3) occlusion += 0.055;
          }
          const diffuse = Math.max(0, Math.min(1, (d + 0.32) * 0.82 - occlusion));
          const specular = Math.pow(Math.max(0, 2 * d * n[2] - LIGHT[2]), 18);
          const shade = mix(tones[0], tones[2], Math.min(1, diffuse * 1.39));
          const lit = mix(shade, WARM, Math.max(0, diffuse - 0.72) * 0.85);
          put(x, y, mix(lit, SHINE, specular * (0.08 + this.gloss[i] * 0.55)));
          continue;
        }
        let tone = d < 0.05 ? 0 : d < 0.42 ? 1 : d < 0.86 ? 2 : 3;
        if (2 * d * n[2] - LIGHT[2] > 0.97 - this.gloss[i] * 0.12 && d > 0.85) tone = 4;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = x + dx, b = y + dy, j = b * w + a;
          if (a >= 0 && b >= 0 && a < w && b < h && this.c[j] && this.z[j] > this.z[i] + 1.5) {
            tone = Math.max(0, Math.min(tone, 2) - 1);
            break;
          }
        }
        put(x, y, tones[tone]);
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (this.c[y * w + x]) continue;
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
          const a = x + dx, b = y + dy;
          if (a < 0 || b < 0 || a >= w || b >= h || !this.c[b * w + a]) continue;
          put(x, y, mix(ramp(this.c[b * w + a])[0], OUT, 0.55));
          break;
        }
      }
    }
    g.putImageData(image, 0, 0);
    return canvas;
  }
}

function legs(m, cx, y, color, f, spread = 3.4, rx = 2.5, ry = 3.2) {
  const step = f ? 1.4 : 0;
  m.egg(cx - spread, y - step, 1, rx, ry, 2.2, color);
  m.egg(cx + spread, y + step, 1, rx, ry, 2.2, color);
}

const RELOAD = { frames: 3, tilt: [0.3, 0.55, 0.7], reach: 4.4, belt: [-6, 8.4] };

function swing(m, cx, cy) {
  return m.reload < 0 ? m : turned(m, cx, cy, RELOAD.tilt[m.reload]);
}

function turned(m, cx, cy, angle, offsetX = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const turn = (x, y) => [cx + (x + offsetX - cx) * c - (y - cy) * s,
    cy + (x + offsetX - cx) * s + (y - cy) * c];
  return {
    at: turn,
    egg: (x, y, ...rest) => m.egg(...turn(x, y), ...rest),
    ball: (x, y, ...rest) => m.ball(...turn(x, y), ...rest),
    limb: (x0, y0, z0, x1, y1, ...rest) => m.limb(...turn(x0, y0), z0, ...turn(x1, y1), ...rest),
    dot: (x, y, ...rest) => m.dot(...turn(x, y), ...rest),
    sheet: (points, ...rest) => m.sheet(points.map(([x, y]) => turn(x, y)), ...rest),
  };
}

function reloadHands(m, [lx, ly, rx, ry]) {
  if (m.reload < 0) return [lx, ly, rx, ry];
  const tilt = RELOAD.tilt[m.reload], s = Math.sin(tilt), c = Math.cos(tilt), k = m.reload / (RELOAD.frames - 1);
  const mx = rx + RELOAD.reach * s, my = ry - RELOAD.reach * c, bx = rx + RELOAD.belt[0], by = ry + RELOAD.belt[1];
  return [bx + (mx - bx) * k, by + (my - by) * k + 1.4, rx, ry];
}

function magazine(m, x, y, z) {
  if (m.reload < 0) return;
  m.limb(x, y - 1.4, z + 1, x + 0.5, y + 1.4, z + 0.8, 1, '#475569', 0.6);
  m.ball(x, y - 1.6, z + 1.6, 0.7, '#facc15', 0.8);
}

function hero(m, o) {
  if (o.slim) legs(m, 16, 23.6, o.boots, 0, 2.6, 1.9, 2.2);
  else legs(m, 16, 26.5, o.boots || '#3b2c22', 0);
  if (o.back) o.back(m);
  m.egg(16, 18.5, 5, 8.6, 6.2, 4.6, o.coat);
  if (o.chest) o.chest(m);
  const [lx, ly, rx, ry] = reloadHands(m, o.hands || [13, 11, 18.5, 12.3]);
  m.limb(9.5, 17, 8, lx, ly + 0.5, 9, 2.3, o.sleeve || o.coat);
  m.limb(22.5, 17, 8, rx, ry + 0.5, 9, 2.3, o.sleeve || o.coat);
  const shoulder = o.slim ? 2.3 : 3.3, pad = o.slim ? o.coat : o.dark;
  m.ball(9, 17.5, 8.5, shoulder, pad);
  m.ball(23, 17.5, 8.5, shoulder, pad);
  if (o.weapon) o.weapon(swing(m, rx, ry));
  magazine(m, lx, ly, 10);
  m.ball(lx, ly, 10, 2, o.glove || SKIN);
  m.ball(rx, ry, 10, 2, o.glove || SKIN);
  o.head(m);
}

function hat(q, color, band, tip) {
  q.egg(16, 17.2, 12, 5.6, 5.2, 0.8, color);
  q.egg(16, 17.2, 12.6, 3.6, 3.4, 0.6, band);
  q.ball(16, 17.4, 13.4, 3, color);
  q.ball(16.3, 18.3, 15.2, 2.1, color);
  q.ball(16.7, 19.3, 16.7, 1.3, color);
  q.ball(17.1, 20.2, 17.8, 0.8, tip);
}

function robed(m, o) {
  const [lx, ly, rx, ry] = o.hands;
  m.egg(16, 22.4, 1.2, 9.4, 8.2, 0.9, o.dark);
  for (const [x, y] of [[8, 26.6], [11.6, 29.4], [16, 30.2], [20.4, 29.4], [24, 26.6]]) {
    m.limb(16, 19.5, 2.4, x, y, 1.6, 0.7, o.robe, 0, 1.2);
  }
  m.limb(16, 20, 4.4, 16, 29.6, 2.4, 0.6, o.trim);
  m.egg(16, 17.8, 3.4, 6.4, 5, 1.8, o.robe);
  m.egg(16, 15.6, 5.2, 6.8, 3.2, 1, o.dark);
  for (const [sx, hx, hy] of [[10, lx, ly], [22, rx, ry]]) {
    m.limb(sx, 16.4, 5.6, hx, hy + 1.6, 7.6, 1.3, o.sleeve, 0, 2.3);
    m.limb(hx, hy + 2.2, 7.8, hx, hy + 1, 8.2, 2.4, o.dark);
  }
  if (o.weapon) o.weapon(m);
  m.ball(lx, ly, 9.4, 1.7, SKIN);
  m.ball(rx, ry, 9.4, 1.7, SKIN);
  o.head(m);
}

const STORM_ROBE = { robe: '#1e2a78', dark: '#141b52', sleeve: '#26338e', hat: '#172066', trim: '#facc15', glow: '#fef08a' };

function stormTip(q, x, y) {
  q.ball(x, y, 12.6, 2.3, '#fde047', 1);
  q.ball(x - 0.6, y - 0.6, 14, 0.9, '#ffffff', 1);
  q.limb(x - 2.6, y - 1.2, 12.4, x - 3.6, y + 0.4, 12.4, 0.35, '#fef9c3');
  q.limb(x + 2.4, y - 1.6, 12.4, x + 3.4, y - 3, 12.4, 0.35, '#fef9c3');
  q.limb(x + 1.6, y + 2.4, 12.4, x + 2.8, y + 3.2, 12.4, 0.35, '#fef9c3');
  for (const [dx, dy] of [[-3, -3], [3, 0], [-1, 3.5]]) q.dot(x + dx, y + dy, '#ffffff', 60);
}

const DRAB = { robe: '#5d6573', dark: '#3d444f', sleeve: '#666e7c', hood: '#4a515d', hair: '#8a7356', tuft: '#a48c68',
  rope: '#9c8558', patch: ['#7a5f42', '#8d9299', '#5b4a3a'] };

function stormRagged(m) {
  const c = DRAB;
  robed(m, {
    robe: c.robe, dark: c.dark, sleeve: c.sleeve, trim: c.dark, hands: [12.5, 14.5, 20.5, 12],
    weapon: (q) => {
      q.ball(20.5, 11, 12, 2.4, '#fde047', 1);
      q.ball(20.2, 10.5, 13.6, 1.2, '#ffffff', 1);
      for (const [dx, dy] of [[-2.2, -1.4], [2.1, -0.6], [0.4, 2.2]]) q.dot(20.5 + dx, 11 + dy, '#fef9c3', 60);
    },
    head: (q) => {
      q.egg(16, 20.6, 9.4, 3.9, 2.4, 1.2, c.hood);
      q.limb(12.6, 20, 9.6, 19.4, 20, 9.6, 0.7, c.dark);
      q.ball(16, 17, 11.2, 4.1, SKIN);
      q.ball(16, 18.2, 12.6, 3.5, c.hair);
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.95 + 1.1 * i / 8) + Math.sin(i * 2.3) * 0.15, long = 1.6 + (i * 5 % 3) * 0.5;
        q.limb(16 + Math.cos(a) * 2.4, 18 + Math.sin(a) * 2.2, 13.6, 16 + Math.cos(a) * (2.4 + long),
          18 + Math.sin(a) * (2.2 + long), 13.2, 0.65, i % 2 ? c.hair : c.tuft, 0.2, 0.15);
      }
      for (const [x, y] of [[15, 16.4], [17.4, 17.6]]) q.dot(x, y, c.tuft, 60);
    },
  });
  for (const [x, y, w, h, tilt, color] of [[10.6, 24.6, 1.8, 1.5, 0.3, c.patch[0]], [20.8, 26.2, 1.6, 1.4, -0.4, c.patch[1]],
    [16.4, 28, 1.4, 1.2, 0.1, c.patch[2]]]) {
    const cs = Math.cos(tilt), sn = Math.sin(tilt), corner = (dx, dy) => [x + dx * cs - dy * sn, y + dx * sn + dy * cs];
    m.sheet([corner(-w, -h), corner(w, -h), corner(w, h), corner(-w, h)], 2.8, color);
    for (const [dx, dy] of [[-w, -h], [w, -h], [w, h], [-w, h]]) {
      const [sx, sy] = corner(dx * 0.75, dy * 0.75);
      m.dot(sx, sy, '#2a2620', 70);
    }
  }
  m.limb(11, 20.6, 4.8, 21, 20.6, 4.8, 0.55, c.rope);
  m.limb(18.6, 20.8, 4.8, 19.6, 23.8, 3.8, 0.4, c.rope, 0, 0.25);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.1 + 0.8 * i / 8), x = 16 + Math.cos(a) * 9, y = 22.4 + Math.sin(a) * 7.8;
    const long = 1.4 + (i * 3 % 4) * 0.5;
    m.limb(x - 0.6, y, 1.9, x + (x < 16 ? -0.4 : 0.4), y + long, 1.5, 0.75, i % 2 ? c.dark : c.robe, 0, 0.1);
  }
  for (const [x, y] of [[12.5, 16.9], [20.5, 14.4]]) {
    for (const dx of [-1.1, 0.2, 1.2]) m.limb(x + dx, y, 8, x + dx * 1.3, y + 1.7, 7.4, 0.4, c.dark, 0, 0.12);
  }
}

const TIDE = { sack: '#8cbfd4', dark: '#5a8aa1', sleeve: '#97c8db', net: '#2f4a55', rope: '#b9a06a', hair: '#c9ccd2',
  shade: '#9aa1ab', twig: '#6d4c2e', bark: '#4e3520', leaf: '#5fa31d', vein: '#bef264' };
const TWIG = { rest: [20.4, 12.6, 21.4, 6.4], flick: [21, 10.8, 23.2, 5.4] };

function tideRagged(m, flick = false) {
  const c = TIDE, [hx, hy, tx, ty] = flick ? TWIG.flick : TWIG.rest;
  robed(m, {
    robe: c.sack, dark: c.dark, sleeve: c.sleeve, trim: c.dark, hands: [11.8, 15.2, hx, hy],
    weapon: (q) => {
      const kx = hx + (tx - hx) * 0.45 - 0.5, ky = hy + (ty - hy) * 0.45;
      q.limb(hx, hy + 0.4, 10.4, kx, ky, 11, 0.5, c.twig, 0, 0.42);
      q.limb(kx, ky, 11, tx, ty, 11.4, 0.42, c.twig, 0, 0.26);
      q.limb(kx, ky, 11, kx - 1.2, ky - 0.9, 11.1, 0.22, c.bark, 0, 0.1);
      q.ball(kx, ky, 11.1, 0.5, c.bark);
      const lx = tx - 0.9, ly = ty + 0.9;
      q.egg(lx - 0.6, ly - 0.2, 11.6, 1.1, 0.6, 0.3, c.leaf, 0.4);
      q.limb(lx + 0.3, ly + 0.1, 11.9, lx - 1.4, ly - 0.4, 11.9, 0.1, c.vein);
      q.limb(lx + 0.3, ly + 0.1, 11.6, tx - 0.2, ty + 0.3, 11.4, 0.12, c.twig);
    },
    head: (q) => {
      q.ball(16, 17, 11.2, 4.1, SKIN);
      q.ball(16, 18, 12.6, 3.6, c.hair);
      for (let k = -4; k <= 4; k++) {
        const sway = Math.sin(k * 1.9) * 0.9, long = 6.4 + (k * 7 % 3) * 0.8 - Math.abs(k) * 0.35;
        q.limb(16 + k * 0.7, 17.6 + Math.abs(k) * 0.25, 13 - Math.abs(k) * 0.3, 16 + k * 1.15 + sway, 17.6 + long,
          8.6, 0.6, k % 2 ? c.hair : c.shade, 0.2, 0.3);
      }
      for (const [x0, y0, x1, y1] of [[13.2, 15.4, 11, 14], [18.6, 15.2, 21.2, 14.4], [12.4, 18.6, 9.8, 19.8],
        [19.8, 18.8, 22.4, 20.4], [15.2, 15, 14.2, 13.4]]) {
        q.limb(x0, y0, 13, x1, y1, 12.2, 0.4, c.hair, 0.2, 0.12);
      }
      q.limb(15.6, 15.2, 14.6, 16.4, 19.6, 14.8, 0.3, c.shade);
    },
  });
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.08 + 0.84 * i / 6), x = 16 + Math.cos(a) * 6.2, y = 18 + Math.sin(a) * 3.6;
    m.limb(16, 18.4, 6.2, x, y + 4.4, 5.6, 0.18, c.net, 0, 0.18);
  }
  for (const r of [4.4, 6]) {
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (0.15 + 0.7 * i / 7), b = Math.PI * (0.15 + 0.7 * (i + 1) / 7);
      m.limb(16 + Math.cos(a) * r, 17.4 + Math.sin(a) * r * 0.75, 6.3, 16 + Math.cos(b) * r, 17.4 + Math.sin(b) * r * 0.75,
        6.3, 0.17, c.net);
    }
  }
  m.limb(10.4, 21.4, 4.6, 21.6, 21.4, 4.6, 0.6, c.rope);
  m.ball(13.2, 21.6, 5, 0.8, c.rope);
  for (let i = 0; i < 11; i++) {
    const a = Math.PI * (0.08 + 0.84 * i / 10), x = 16 + Math.cos(a) * 9.1, y = 22.4 + Math.sin(a) * 7.9;
    const long = 0.8 + (i * 5 % 4) * 0.55;
    m.limb(x, y, 1.9, x + (x < 16 ? -0.5 : 0.5), y + long, 1.4, 0.6, i % 3 ? c.sack : c.dark, 0, 0.12);
  }
  for (const [x, y] of [[23.6, 25], [9.4, 26.6], [18.2, 29.2]]) m.egg(x, y, 2.6, 0.9, 0.7, 0.3, c.dark);
}

function stormCaller(m, strike = false) {
  const lift = strike ? 2.6 : 0;
  robed(m, {
    robe: STORM_ROBE.robe, dark: STORM_ROBE.dark, sleeve: STORM_ROBE.sleeve, trim: STORM_ROBE.trim,
    hands: [12.5, 11.5 - lift, 20, 12.5],
    weapon: (q) => {
      q.limb(12.5, 16.5 - lift, 10, 12.5, 4.5 - lift, 10.8, 1, WOOD);
      stormTip(q, 12.5, 3 - lift);
    },
    head: (q) => hat(q, STORM_ROBE.hat, STORM_ROBE.trim, STORM_ROBE.glow),
  });
}

const RAIJU = { fur: '#c19a48', light: '#e6c983', shade: '#8a6a2a', deep: '#5e4718', belly: '#f1e3bd',
  spike: '#7dd3fc', glint: '#f0f9ff', claw: '#e0f2fe', eye: '#bae6fd', nose: '#1c1408' };

function tuft(m, x, y, z, a, long, r, color) {
  m.limb(x, y, z, x + Math.cos(a) * long, y + Math.sin(a) * long, z - 0.6, r, color, 0.25, r * 0.25);
}

function raiju(m, swipe = false) {
  const c = RAIJU;
  const tail = [];
  for (let k = 0; k <= 10; k++) {
    const f = k / 10;
    tail.push([16 + Math.pow(f, 1.4) * 5.2, 25.6 + Math.sin(f * 1.4) * 6.6, 5.4 - f * 1.2,
      0.55 + 0.95 * Math.sin(Math.min(1, f * 1.2) * Math.PI)]);
  }
  for (let k = 0; k < tail.length - 1; k++) {
    const [x, y, z, r] = tail[k], [nx, ny, nz, nr] = tail[k + 1];
    m.limb(x, y, z, nx, ny, nz, r, k > 7 ? c.light : c.fur, 0.3, nr);
    for (const side of [-1, 1]) {
      tuft(m, x + side * r * 0.5, y, z + 0.3, Math.PI * 0.5 + side * 0.55, 1.2 + r * 0.5, 0.45, k % 2 ? c.light : c.fur);
    }
    if (k > 1) m.limb(x, y, z + r * 0.7, nx, ny, nz + nr * 0.7, 0.3, c.shade, 0.1, 0.25);
  }
  const [tx, ty, tz] = tail[tail.length - 1];
  for (const t of [-0.5, 0, 0.5]) m.limb(tx, ty - 0.4, tz, tx + t, ty + 1.4, tz - 0.3, 0.55, c.belly, 0.2, 0.12);
  m.ball(tx, ty + 0.4, tz + 0.5, 0.45, c.spike, 1);
  for (const side of [-1, 1]) {
    m.egg(16 + side * 2.7, 24.2, 4.4, 1.3, 2.4, 2, c.fur, 0.3);
    m.egg(16 + side * 2.9, 27.2, 0.9, 0.9, 1, 0.7, c.shade, 0.3);
    for (const t of [-0.45, 0, 0.45]) m.limb(16 + side * (2.9 + t), 27.6, 0.9, 16 + side * (3 + t * 1.3), 28.4, 0.6, 0.16, c.claw, 0.8);
  }
  m.egg(16, 23.6, 5.6, 2.9, 3, 2.6, c.fur, 0.3);
  m.egg(16, 19, 6.8, 3.2, 5, 3, c.fur, 0.35);
  for (let i = 0; i < 8; i++) {
    const y = 16 + i * 1.3;
    for (const side of [-1, 1]) tuft(m, 16 + side * 2.8, y, 7.4, Math.PI * 0.5 + side * 0.95, 1.3, 0.4, i % 2 ? c.light : c.fur);
  }
  m.limb(16, 14, 9.6, 16, 25.2, 8.2, 0.7, c.shade, 0.2, 0.45);
  for (const side of [-1, 1]) m.egg(16 + side * 2.9, 14.6, 7.6, 1.3, 2.4, 2, c.fur, 0.35);
  const fore = swipe ? [[13.2, 13.2, 12.6, 9.6], [18.8, 13.2, 22, 6.4]] : [[13.2, 13.2, 12.8, 9.4], [18.8, 13.2, 19.2, 9.4]];
  for (const [sx, sy, hx, hy] of fore) {
    const side = Math.sign(hx - 16), raised = swipe && side > 0;
    m.limb(sx, sy, 5.4, hx, hy, raised ? 6.4 : 1.6, 1.15, c.fur, 0.25, 0.9);
    m.egg(hx, hy, raised ? 6.4 : 1.4, 1.2, 1.3, 0.9, c.shade, 0.2);
    for (const t of [-1, 0, 1]) {
      const spread = raised ? 0.85 : 0.48;
      m.limb(hx + t * spread * 0.6, hy - 0.7, raised ? 6.6 : 1.6, hx + t * spread + side * 0.2, hy - (raised ? 2.4 : 1.5),
        raised ? 7 : 1.3, raised ? 0.26 : 0.2, c.claw, 1, 0.08);
    }
  }
  m.egg(16, 13.6, 8.8, 3.6, 3, 2.8, c.light, 0.35);
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (0.92 + 1.16 * i / 12), x = 16 + Math.cos(a) * 3.9, y = 12.6 + Math.sin(a) * 2.6;
    m.egg(x, y + 0.9, 10.8, 1.5, 1.9, 1.2, i % 2 ? c.belly : '#fff6dc', 0.35);
    m.limb(x, y + 1.4, 11.2, x + Math.cos(a) * 0.9, y + 3, 10.4, 0.55, i % 2 ? c.light : c.belly, 0.3, 0.18);
    m.ball(x + Math.cos(a) * 1, y + 3.1, 10.6, 0.32, c.spike, 1);
  }
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.05 + 0.9 * i / 6), x = 16 + Math.cos(a) * 2.4, y = 12.2 + Math.sin(a) * 1.6;
    m.egg(x, y + 0.7, 11.8, 1.2, 1.4, 1, '#fff6dc', 0.35);
  }
  for (let i = 0; i < 4; i++) {
    const y = 14.8 + i * 2.7, long = 3.4 - i * 0.4;
    m.limb(16, y, 10.6, 16, y + long, 13.4 - i * 0.4, 0.75 - i * 0.08, c.spike, 1, 0.12);
    m.limb(16, y + long * 0.4, 12.4 - i * 0.3, 16, y + long, 13.4 - i * 0.4, 0.3, c.glint, 1, 0.06);
    for (const side of [-1, 1]) {
      m.limb(16 + side * 0.9, y + 0.6, 10.2, 16 + side * 1.6, y + long * 0.8, 11.8 - i * 0.3, 0.45, c.spike, 1, 0.1);
    }
  }
  m.egg(16, 8.8, 11.8, 3, 3.2, 2.5, c.fur, 0.35);
  m.egg(16, 9.4, 12.8, 2.1, 1.9, 1.5, c.light, 0.3);
  for (const side of [-1, 1]) {
    m.limb(16 + side * 1.7, 10.2, 13, 16 + side * 2.8, 12, 15, 0.9, c.fur, 0.3, 0.2);
    m.limb(16 + side * 1.8, 10.5, 13.4, 16 + side * 2.7, 11.8, 14.8, 0.42, c.belly, 0.2, 0.1);
    tuft(m, 16 + side * 2.7, 9.4, 11.6, Math.PI * 0.5 + side * 1.3, 1.8, 0.55, c.light);
    m.egg(16 + side * 1.25, 7.4, 12.4, 0.6, 0.38, 0.3, c.eye, 1);
    m.ball(16 + side * 1.25, 7.3, 12.7, 0.2, '#ffffff', 1);
  }
  m.egg(16, 6.6, 11.6, 1.95, 1.8, 1.4, c.light, 0.3);
  m.egg(16, 5.9, 11.4, 1.55, 1.1, 1, c.belly, 0.25);
  m.limb(16, 7.6, 12.8, 16, 6.4, 12.4, 0.35, c.shade, 0.2, 0.25);
  m.egg(16, 5.2, 12, 0.85, 0.45, 0.4, c.nose, 0.9);
  for (const side of [-1, 1]) m.ball(16 + side * 0.35, 5.05, 12.3, 0.12, '#3b2a1a');
  m.limb(15.2, 5.6, 11, 16.8, 5.6, 11, 0.12, c.deep, 0.2);
}

function howling(m, open) {
  const c = RAIJU, lift = open ? 0.8 : 0;
  const tail = [[16, 24.2, 1.6, 1.3], [18.4, 25, 1.4, 1.4], [20.8, 24, 1.3, 1.3], [22, 21.6, 1.2, 1.1], [21.6, 18.8, 1.1, 0.8],
    [20.4, 16.8, 1, 0.5]];
  for (let k = 0; k < tail.length - 1; k++) {
    const [x, y, z, r] = tail[k], [nx, ny, nz, nr] = tail[k + 1];
    m.limb(x, y, z, nx, ny, nz, r, k > 3 ? c.light : c.fur, 0.3, nr);
    tuft(m, x, y, z + 0.4, Math.atan2(ny - y, nx - x) + 2.2, 1.1 + r * 0.5, 0.42, k % 2 ? c.light : c.fur);
  }
  m.ball(20.2, 16.5, 1.1, 0.4, c.spike, 1);
  for (const side of [-1, 1]) {
    m.egg(16 + side * 3.1, 21.4, 3.2, 1.9, 2.8, 2.4, c.fur, 0.3);
    m.egg(16 + side * 3.3, 20.4, 4.6, 1.2, 1.6, 1.2, c.light, 0.3);
    m.egg(16 + side * 2.9, 18.2, 0.9, 0.9, 1.3, 0.7, c.shade, 0.3);
    for (const t of [-0.45, 0, 0.45]) {
      m.limb(16 + side * (2.9 + t), 17.4, 0.9, 16 + side * (3 + t * 1.3), 16.6, 0.6, 0.16, c.claw, 0.8);
    }
  }
  m.egg(16, 21.2, 4.2, 3.2, 3, 3, c.fur, 0.3);
  m.egg(16, 18.2, 8.2, 3.2, 2.8, 4.6, c.fur, 0.35);
  for (let i = 0; i < 5; i++) {
    const y = 17.6 + i * 1;
    for (const side of [-1, 1]) tuft(m, 16 + side * 2.9, y, 8.6 - i * 0.8, Math.PI * 0.5 + side * 0.95, 1.2, 0.4, i % 2 ? c.light : c.fur);
  }
  for (const side of [-1, 1]) {
    m.limb(16 + side * 1.7, 15.8, 8.4, 16 + side * 1.6, 14.4, 1.4, 1.05, c.fur, 0.25, 0.85);
    m.egg(16 + side * 1.6, 14, 1.2, 1.1, 1.3, 0.8, c.shade, 0.2);
    for (const t of [-1, 0, 1]) {
      m.limb(16 + side * 1.6 + t * 0.3, 13.4, 1.2, 16 + side * 1.6 + t * 0.48 + side * 0.15, 12.4, 1, 0.2, c.claw, 1, 0.08);
    }
  }
  for (let i = 0; i < 3; i++) {
    const y = 18.8 + i * 1.6, z = 12.4 - i * 2.6;
    m.limb(16, y, z, 16, y + 2.4, z + 1.6, 0.7 - i * 0.1, c.spike, 1, 0.12);
    m.limb(16, y + 1, z + 0.6, 16, y + 2.4, z + 1.6, 0.28, c.glint, 1, 0.06);
    for (const side of [-1, 1]) m.limb(16 + side * 0.9, y + 0.4, z - 0.4, 16 + side * 1.9, y + 2, z + 0.6, 0.42, c.spike, 1, 0.1);
  }
  m.egg(16, 15.6, 12.2, 3.4, 2.8, 2.6, c.light, 0.35);
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * 2 * i / 14, x = 16 + Math.cos(a) * 3.6, y = 16.2 + Math.sin(a) * 2.8;
    m.egg(x, y, 13.4, 1.4, 1.4, 1.2, i % 2 ? c.belly : '#fff6dc', 0.35);
    m.limb(x, y, 13.6, x + Math.cos(a) * 1.3, y + Math.sin(a) * 1.3, 12.6, 0.5, i % 2 ? c.light : c.belly, 0.3, 0.16);
    if (i % 2) m.ball(x + Math.cos(a) * 1.4, y + Math.sin(a) * 1.4, 12.8, 0.3, c.spike, 1);
  }
  m.egg(16, 16, 16.4 + lift, 2.7, 2.6, 2.4, c.fur, 0.35);
  for (const side of [-1, 1]) {
    m.limb(16 + side * 1.6, 17, 17 + lift, 16 + side * 2.4, 19, 17.8 + lift, 0.85, c.fur, 0.3, 0.2);
    m.limb(16 + side * 1.6, 17.1, 17.3 + lift, 16 + side * 2.3, 18.8, 17.9 + lift, 0.38, c.belly, 0.2, 0.1);
    m.egg(16 + side * 1.2, 14.6, 17.4 + lift, 0.55, 0.36, 0.3, c.eye, 1);
    m.ball(16 + side * 1.2, 14.5, 17.7 + lift, 0.18, '#ffffff', 1);
  }
  const tip = open ? 11.6 : 12.4, top = open ? 20.2 : 19.4;
  if (open) {
    m.limb(16, 15, 16.4, 16, tip + 1.2, top - 2.6, 0.8, c.belly, 0.25, 0.45);
    m.limb(16, 14.6, 17, 16, tip + 1.4, top - 1.8, 0.55, '#3b1d14', 0.1, 0.35);
  }
  m.limb(16, 15.2, 17.6 + lift, 16, tip, top, 1.25, c.light, 0.3, 0.7);
  m.limb(16, 15.6, 18.6 + lift, 16, tip + 1, top + 0.2, 0.35, c.shade, 0.2, 0.22);
  m.egg(16, tip - 0.2, top + 0.2, 0.8, 0.55, 0.5, c.nose, 0.9);
  for (const side of [-1, 1]) m.ball(16 + side * 0.32, tip - 0.4, top + 0.5, 0.12, '#3b2a1a');
}

const THOR = { cape: '#991b1b', capeDark: '#6b1111', steel: '#4b5563', plate: '#9ca3af', dark: '#1f2937',
  hair: '#e2bd5a', hairDark: '#b48a32', leather: '#5b3a22', head: '#a5c8f0', rune: '#e0f2fe' };

function hammer(q, x, y) {
  const w = 2.6, h = 1.55, b = 0.55, top = 12.2;
  q.limb(x, y + 7.4, 10.2, x, y + h, 11, 0.28, THOR.leather, 0.3, 0.32);
  for (let k = 0; k < 6; k++) q.limb(x - 0.32, y + 2.4 + k * 0.85, 10.9, x + 0.32, y + 2.75 + k * 0.85, 10.9, 0.11, '#3b2414');
  q.ball(x, y + 7.6, 10.1, 0.38, THOR.steel, 0.9);
  q.limb(x, y + 7.9, 10, x - 0.8, y + 9, 9.6, 0.12, THOR.leather);
  q.sheet([[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]], top - 1.2, '#3e5470', [0, 0.6, 1]);
  q.sheet([[x - w, y - h], [x + w, y - h], [x + w - b, y - h + b], [x - w + b, y - h + b]], top - 0.4, '#b7cde8', [0, -1, 1]);
  q.sheet([[x - w, y + h], [x + w, y + h], [x + w - b, y + h - b], [x - w + b, y + h - b]], top - 0.4, '#465d7a', [0, 1, 1]);
  q.sheet([[x - w, y - h], [x - w + b, y - h + b], [x - w + b, y + h - b], [x - w, y + h]], top - 0.4, '#7f9bbd', [-1, 0, 1]);
  q.sheet([[x + w, y - h], [x + w - b, y - h + b], [x + w - b, y + h - b], [x + w, y + h]], top - 0.4, '#56708f', [1, 0, 1]);
  q.sheet([[x - w + b, y - h + b], [x + w - b, y - h + b], [x + w - b, y + h - b], [x - w + b, y + h - b]], top, '#93b0d2');
  for (const side of [-1, 1]) {
    q.sheet([[x + side * (w - b), y - h + b], [x + side * (w - b - 0.5), y - h + b], [x + side * (w - b - 0.5), y + h - b],
      [x + side * (w - b), y + h - b]], top + 0.1, '#6b86a8');
  }
  q.limb(x - 0.9, y - 0.6, top + 0.3, x - 0.2, y + 0.4, top + 0.3, 0.12, THOR.rune, 1);
  q.limb(x - 0.2, y + 0.4, top + 0.3, x + 0.3, y - 0.5, top + 0.3, 0.12, THOR.rune, 1);
  q.limb(x + 0.3, y - 0.5, top + 0.3, x + 0.9, y + 0.5, top + 0.3, 0.12, THOR.rune, 1);
}

function cape(m, c) {
  const top = 15.8, strips = 14, rows = 6, back = 25.6;
  const left = (y) => 10.8 - 0.7 * Math.pow((y - top) / (back - top), 0.7);
  const right = (y) => 21.2 + 0.7 * Math.pow((y - top) / (back - top), 0.7);
  const hem = (u) => back + 0.45 * Math.sin(u * Math.PI * 4.6 + 0.4) - 0.9 * Math.pow(u - 0.5, 2) * 4;
  const at = (u, y) => left(y) + u * (right(y) - left(y));
  const z = (y, u) => 10.7 - (y - top) * 0.32 - 3.2 * Math.pow(Math.abs(u - 0.5) * 2, 1.5);
  for (let i = 0; i < strips; i++) {
    const u0 = i / strips, u1 = (i + 1) / strips, mid = (u0 + u1) / 2, fold = Math.sin(mid * Math.PI * 4.6);
    for (let r = 0; r < rows; r++) {
      const ya0 = top + (hem(u0) - top) * r / rows, ya1 = top + (hem(u0) - top) * (r + 1) / rows;
      const yb0 = top + (hem(u1) - top) * r / rows, yb1 = top + (hem(u1) - top) * (r + 1) / rows;
      const tone = fold > 0.35 ? c.cape : fold < -0.35 ? c.capeDark : '#871515';
      m.sheet([[at(u0, ya0), ya0], [at(u1, yb0), yb0], [at(u1, yb1), yb1], [at(u0, ya1), ya1]], z((ya0 + ya1) / 2, mid), tone,
        [Math.sin((mid - 0.5) * Math.PI) * 0.5 + fold * 0.45, 0.55, 1]);
    }
  }
  m.limb(12.6, top + 0.2, 10.4, 19.4, top + 0.2, 10.4, 0.5, c.capeDark, 0.3, 0.5);
  for (const side of [-1, 1]) {
    m.ball(16 + side * 3.3, top + 0.1, 10.8, 0.7, '#d4a017', 1);
    m.ball(16 + side * 3.3 - 0.2, top - 0.1, 11.4, 0.28, '#fff1b8', 1);
  }
}

function brawn(m, c, sx, ex, ey, hx, hy, hz) {
  m.limb(sx, 17.2, 8.2, ex, ey, 8.8, 2, c.steel, 0.4, 1.6);
  m.ball(ex, ey, 9, 1.55, c.plate, 0.9);
  m.limb(ex, ey, 9, hx, hy + 0.6, hz - 0.4, 1.45, c.leather, 0.3, 1.15);
  for (const k of [0.35, 0.65]) {
    const bx = ex + (hx - ex) * k, by = ey + (hy + 0.6 - ey) * k;
    m.limb(bx - 0.9, by, hz + 0.2, bx + 0.9, by, hz + 0.2, 0.28, '#9ca3af', 0.8);
  }
  m.ball(hx, hy, hz, 1.65, SKIN, 0.2);
}

function thor(m, pose = '') {
  const c = THOR;
  legs(m, 16, 23.8, '#1f2937', 0, 2.6, 1.9, 2.2);
  cape(m, c);
  m.egg(16, 18.6, 5, 6.4, 5, 4.2, c.steel, 0.45);
  m.egg(16, 18.2, 6.4, 4.6, 3.6, 3.2, '#5b6574', 0.5);
  for (let k = 0; k < 4; k++) {
    const y = 16.4 + k * 1.4, half = 4.2 - Math.abs(k - 1) * 0.7;
    m.limb(16 - half, y + 0.5, 9.6 - k * 0.3, 16 + half, y + 0.5, 9.6 - k * 0.3, 0.22, c.plate, 1, 0.22);
  }
  for (const side of [-1, 1]) {
    m.egg(16 + side * 6, 17.2, 8.6, 2.1, 1.9, 1.7, c.steel, 0.8);
    for (let k = 0; k < 2; k++) m.limb(16 + side * 4.6, 16.2 + k * 1.2, 10 - k * 0.3, 16 + side * 7.6, 16.8 + k * 1.2, 9.4 - k * 0.3, 0.42, c.plate, 1, 0.3);
    m.ball(16 + side * 4.8, 16.2, 10.6, 0.5, '#d4a017', 1);
  }
  brawn(m, c, 10.2, 9.2, 17.6, 8.9, 18.2, 4.4);
  const hand = pose === 'throw' ? [20.2, 8.4, 12.2] : pose === 'empty' ? [19.4, 11.4, 10]
    : pose === 'catch' ? [19.6, 9.8, 11.4] : [19.4, 11, 10.4];
  brawn(m, c, 21.8, 22.2, 13.8, hand[0], hand[1], hand[2]);
  if (pose !== 'throw' && pose !== 'empty') hammer(m, hand[0], hand[1] - 4.6);
  m.ball(hand[0], hand[1], hand[2] + 1.4, 1.5, SKIN, 0.2);
  m.egg(16, 14.4, 11.6, 2.4, 1.3, 1.2, SKIN);
  m.egg(16, 16.6, 12.4, 3.5, 3.4, 2.8, c.hairDark, 0.3);
  for (let k = 0; k < 9; k++) {
    const f = k / 8 - 0.5, x0 = 16 + f * 1.4, x1 = 16 + f * 6, y1 = 17.4 + Math.abs(f) * 0.8;
    m.limb(x0, 13.6, 14.6 - Math.abs(f) * 0.4, (x0 + x1) / 2 + f * 0.6, 15.6, 15 - Math.abs(f) * 1.4, 0.75, k % 3 === 1 ? c.hairDark : c.hair, 0.45, 0.7);
    m.limb((x0 + x1) / 2 + f * 0.6, 15.6, 15 - Math.abs(f) * 1.4, x1, y1, 13 - Math.abs(f) * 1.6, 0.7, k % 3 === 1 ? c.hairDark : c.hair, 0.45, 0.55);
    if (k % 2 === 0) m.limb(x0, 13.8, 15.3 - Math.abs(f) * 0.4, (x0 + x1) / 2 + f * 0.6, 15.6, 15.6 - Math.abs(f) * 1.4, 0.18, '#f6e3a4', 1, 0.12);
  }
  for (let k = 0; k < 13; k++) {
    const f = k / 12 - 0.5, x0 = 16 + f * 5.4, y0 = 15.6 + Math.abs(f) * 1.6, sway = Math.sin(k * 1.9) * 0.45;
    const x1 = 16 + f * 7.2 + sway, y1 = 19.2 + Math.abs(f) * 0.6, x2 = 16 + f * 7.8 - sway * 0.6, y2 = 22.4 - Math.abs(f) * 1.2;
    const tone = k % 3 === 0 ? c.hairDark : c.hair;
    m.limb(x0, y0, 13 - Math.abs(f) * 1.6, x1, y1, 11.6 - Math.abs(f), 0.62, tone, 0.4, 0.52);
    m.limb(x1, y1, 11.6 - Math.abs(f), x2, y2, 10.6 - Math.abs(f), 0.52, tone, 0.4, 0.16);
    if (k % 2) m.limb(x0, y0, 13.4 - Math.abs(f) * 1.6, x1 + 0.1, y1 - 0.4, 12 - Math.abs(f), 0.16, '#f6e3a4', 1, 0.1);
  }

}

function ragged(m) {
  robed(m, {
    robe: '#9b2c2c', dark: '#6b1d1d', sleeve: '#a33232', trim: '#7f1d1d', hands: [12.5, 11.5, 20, 12.5],
    weapon: (q) => {
      q.limb(12.5, 16.5, 10, 12.1, 10, 10.4, 0.8, '#6b4a2b');
      q.limb(12.1, 10, 10.4, 12.9, 6.5, 10.6, 0.7, '#7a5a35');
      q.limb(12.9, 6.5, 10.6, 12.4, 3.2, 10.8, 0.6, '#6b4a2b');
      q.ball(12.1, 10, 10.6, 0.9, '#5c3d22');
    },
    head: (q) => {
      q.ball(16, 17, 11.2, 4.3, SKIN);
      q.ball(16, 18.4, 12.4, 3.4, '#3b2a1a');
      for (const [x, y] of [[13.6, 15.6], [18.4, 16], [16, 14.6]]) q.dot(x, y, '#3b2a1a', 60);
    },
  });
  for (const [x, y, c] of [[10.5, 26, '#7c3a1f'], [21, 24.5, '#5c1515'], [14, 28.6, '#6b1d1d']]) {
    m.egg(x, y, 2.6, 1.3, 1, 0.4, c);
  }
  for (const [ax, ay, bx, by] of [[11.2, 23.4, 12.6, 25.2], [19.6, 27, 21.2, 25.6], [15.4, 27.6, 16.4, 29.4],
    [8.8, 21.8, 9.6, 23.6], [22.6, 21.6, 23.4, 23.2]]) {
    m.limb(ax, ay, 2.6, bx, by, 2.6, 0.45, '#3b0d0d');
  }
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (0.06 + 0.88 * i / 12), x = 16 + Math.cos(a) * 9.2, y = 22.4 + Math.sin(a) * 8;
    const length = 1 + (i * 7 % 5) * 0.45, side = x < 16 ? -0.6 : 0.6;
    m.limb(x, y, 1.9, x + side * (i % 3), y + length, 1.4, 0.5, i % 2 ? '#7f1d1d' : '#9b2c2c', 0, 0.2);
  }
  for (const [x, y] of [[12.5, 13.9], [20, 14.9]]) {
    for (const dx of [-1.2, 0, 1.2]) m.limb(x + dx, y, 8, x + dx * 1.4, y + 1.4, 7.4, 0.35, '#7f1d1d', 0, 0.15);
  }
}

function fireballMage(m, fire, core, twin) {
  robed(m, {
    robe: '#b91c1c', dark: '#7f1d1d', sleeve: '#c42828', trim: '#f59e0b',
    hands: twin ? [11.5, 12, 20.5, 12] : [12.5, 14.5, 20.5, 12],
    weapon: (q) => {
      for (const [x, y] of twin ? [[11.5, 11], [20.5, 11]] : [[20.5, 11]]) {
        q.ball(x, y, 12, 2.5, fire, 1);
        q.ball(x - 0.3, y - 0.5, 13.6, 1.3, core, 1);
      }
    },
    head: (q) => hat(q, '#991b1b', '#f59e0b', core),
  });
}

function igniteMage(m, fire, core) {
  robed(m, {
    robe: '#9a3412', dark: '#5c1a0a', sleeve: '#a63b17', trim: '#fbbf24', hands: [12, 13, 20.5, 11],
    weapon: (q) => {
      q.ball(20.5, 9.8, 12, 2.1, fire, 1);
      q.ball(20.6, 8.4, 13.8, 1.4, fire, 1);
      q.ball(20.4, 7.3, 15.2, 0.8, core, 1);
    },
    head: (q) => {
      q.ball(16, 17.5, 11.6, 5, '#7c2d12');
      q.ball(16, 18.6, 13.4, 3.4, '#5c1a0a');
      q.dot(16, 14.4, core, 60);
    },
  });
}

const DRAGONS = {
  red: { scale: '#c2410c', light: '#fb923c', dark: '#7c2d12', skin: '#7f1d1d', fold: '#9a3412', spine: '#fbbf24',
    eye: '#fde047' },
  blue: { scale: '#1d4ed8', light: '#60a5fa', dark: '#1e3a8a', skin: '#172554', fold: '#1e40af', spine: '#93c5fd',
    eye: '#e0f2ff' },
};
const HORN = '#f5e6c8';
const AWAY = [0.4, 0.4, 1];

function scales(m, cx, cy, rx, ry, cz, rz, color) {
  for (let y = cy - ry + 1, row = 0; y < cy + ry - 0.5; y += 1.5, row++) {
    for (let x = cx - rx + (row % 2 ? 1.5 : 0.75); x < cx + rx; x += 1.5) {
      const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (q < 0.75) m.dot(x - 0.5, y - 0.5, color, cz + rz * Math.sqrt(1 - q) + 0.3);
    }
  }
}

function chain(m, points, z, r0, r1, color) {
  const last = points.length - 1;
  for (let i = 0; i < last; i++) {
    const [ax, ay] = points[i], [bx, by] = points[i + 1];
    m.limb(ax, ay, z, bx, by, z, r0 + (r1 - r0) * i / last, color, 0, r0 + (r1 - r0) * (i + 1) / last);
  }
}

function dragonHead(m, c, y, z) {
  m.limb(16, y + 6.5, z - 0.6, 16, y + 2, z, 2, c.scale, 0, 1.7);
  m.egg(16, y, z, 2.7, 3.1, 2.2, c.scale);
  m.egg(16, y - 2.8, z - 0.3, 1.8, 1.9, 1.6, c.scale);
  m.limb(14.4, y + 0.6, z + 1.4, 12.6, y + 3.8, z + 2.4, 0.65, HORN, 0, 0.2);
  m.limb(17.6, y + 0.6, z + 1.4, 19.4, y + 3.8, z + 2.4, 0.65, HORN, 0, 0.2);
  m.limb(14.2, y - 0.6, z + 1.6, 14.6, y - 2, z + 1.4, 0.4, c.light);
  m.limb(17.8, y - 0.6, z + 1.6, 17.4, y - 2, z + 1.4, 0.4, c.light);
  m.dot(14, y - 1.2, c.eye, z + 3);
  m.dot(17, y - 1.2, c.eye, z + 3);
  m.dot(15, y - 4.2, c.dark, z + 3);
  m.dot(16, y - 4.2, c.dark, z + 3);
}

function spine(m, c, from, to, z) {
  for (let y = from; y <= to; y += 1.6) m.ball(16, y, z, 0.55, c.spine, 0.6);
}

function dragon(m, c) {
  chain(m, [[16, 23], [19.4, 26.6], [23.2, 27.6], [26.2, 25.6], [27.2, 22], [26.2, 18.8]], 4, 2, 0.6, c.scale);
  m.sheet([[26.2, 19.6], [24.6, 17.6], [26.2, 15.4], [27.8, 17.6]], 4.8, c.dark);
  for (const [x, y] of [[19.4, 26.6], [23.2, 27.6], [26.2, 25.6]]) m.ball(x, y, 6, 0.45, c.spine, 0.6);
  for (const side of [-1, 1]) {
    m.egg(16 + side * 4.8, 22.6, 4, 3, 3.4, 2.6, c.scale);
    m.egg(16 + side * 6, 19.6, 3.6, 1.4, 2, 1.2, c.dark);
    m.egg(16 + side * 4.4, 12.6, 4.6, 1.5, 2.3, 1.4, c.scale);
    for (const dx of [-0.8, 0.8]) {
      m.dot(16 + side * 6 + dx - 0.5, 17.4, HORN, 6);
      m.dot(16 + side * 4.4 + dx - 0.5, 10.2, HORN, 7);
    }
  }
  m.egg(16, 18.6, 7.5, 5.2, 6.6, 4, c.scale);
  scales(m, 16, 18.6, 5.2, 6.6, 7.5, 4, c.light);
  scales(m, 11.2, 22.6, 3, 3.4, 4, 2.6, c.light);
  scales(m, 20.8, 22.6, 3, 3.4, 4, 2.6, c.light);
  for (const side of [-1, 1]) {
    const x = (dx) => 16 + side * dx;
    m.sheet([[x(3), 13.2], [x(6.6), 14.6], [x(7.8), 20], [x(6.8), 26.6], [x(4.2), 24], [x(2.6), 19]], 12, c.skin);
    m.sheet([[x(3), 14.6], [x(5.4), 15.8], [x(6.2), 20.6], [x(5.6), 24.2], [x(4.2), 22.4]], 12.2, c.fold, AWAY);
    chain(m, [[x(3), 13.2], [x(6.8), 15.2], [x(7.6), 20.4], [x(6.8), 26.4]], 12.6, 0.9, 0.5, c.scale);
    m.limb(x(6.8), 15.2, 13, x(7.6), 13.6, 13.2, 0.45, HORN, 0, 0.15);
  }
  spine(m, c, 11.6, 23, 11.4);
  dragonHead(m, c, 7.4, 10.4);
}

function dragonFly(m, c, span) {
  chain(m, [[16, 22], [17.2, 25.4], [16.6, 28.6], [15, 31.6], [15.6, 33.6]], 5, 1.9, 0.4, c.scale);
  m.sheet([[15.6, 32.8], [13.6, 35], [15.6, 37], [17.6, 35]], 5.6, c.dark);
  for (const side of [-1, 1]) {
    const sx = 16 + side * 3.4, wing = (dx, y) => [sx + side * (dx - 3.4) * span, y];
    const S = [sx, 14.4], W = wing(12.4, 9.6), tips = [wing(17.6, 6.6), wing(18.6, 12.6), wing(16.6, 18.6),
      wing(11.6, 22.6)], B = [sx, 21.2];
    const dip = (a, b) => [W[0] + ((a[0] + b[0]) / 2 - W[0]) * 0.7, W[1] + ((a[1] + b[1]) / 2 - W[1]) * 0.7];
    for (let i = 0; i < 3; i++) {
      const panel = [W, tips[i], dip(tips[i], tips[i + 1]), tips[i + 1]];
      m.sheet(panel, 6.4, i % 2 ? c.fold : c.skin, i % 2 ? AWAY : [0, 0, 1]);
    }
    m.sheet([S, W, tips[3], dip(tips[3], B), B], 6.4, c.fold, AWAY);
    m.limb(S[0], S[1], 7.2, W[0], W[1], 7.6, 1.1, c.scale, 0, 0.75);
    for (const tip of tips) m.limb(W[0], W[1], 7.4, tip[0], tip[1], 7, 0.55, c.dark, 0, 0.2);
    m.limb(W[0], W[1], 7.8, W[0] + side * 0.6, W[1] - 1.8, 8, 0.45, HORN, 0, 0.15);
    m.egg(16 + side * 3.4, 22.4, 4.4, 1.5, 2.2, 1.2, c.scale);
    m.dot(16 + side * 3.4 - 0.5, 24.2, HORN, 6);
  }
  m.egg(16, 17.4, 7, 4, 6.4, 3.4, c.scale);
  scales(m, 16, 17.4, 4, 6.4, 7, 3.4, c.light);
  spine(m, c, 11, 30, 9.6);
  dragonHead(m, c, 6.4, 9.6);
}

function phoenix(m, deep, plume, flare, core, span) {
  for (const [x, y, r] of [[10.5, 30, 1.1], [16, 31.5, 1.3], [21.5, 30, 1.1]]) {
    m.limb(16, 20, 5, x, y, 4, 1.9, deep, 0, r);
  }
  for (const [x, y] of [[11.5, 29], [16, 30.5], [20.5, 29]]) m.ball(x, y, 6, 1.1, flare, 1);
  const out = (dx) => 16 + Math.sign(dx) * (3 + (Math.abs(dx) - 3) * span), drop = (1 - span) * 3;
  for (const side of [-1, 1]) {
    m.egg(out(side * 6.5), 15.5 + drop * 0.5, 6, 5.6 * span, 3.8, 1.2, deep);
    for (const [x, y, r] of [[15, 10.5, 1.1], [15.5, 13.6, 1.2], [14.8, 17, 1.1], [12.6, 20.2, 0.9]]) {
      m.limb(out(side * 8.5), 15.5, 6.4, out(side * x), y + drop, 6.8, 1.5, plume, 0, r);
      m.ball(out(side * x), y + drop, 7.4, r, flare, 1);
    }
  }
  m.egg(16, 17.5, 7.5, 3.4, 6, 3.4, plume);
  m.egg(16, 16.5, 9.6, 2, 3.4, 1.8, flare, 0.5);
  m.ball(16, 9.6, 10.2, 2.5, plume);
  m.limb(16, 7.8, 10.6, 16, 5.4, 10.2, 0.75, '#fde68a', 0, 0.3);
  m.limb(16, 10.8, 12.2, 14.8, 13.4, 12.8, 0.5, flare);
  m.limb(16, 10.8, 12.2, 17.2, 13.4, 12.8, 0.5, flare);
  m.dot(14.9, 9, core, 60);
  m.dot(17.1, 9, core, 60);
}

function fieldPrint(m, fabric, colors) {
  for (let i = 0; i < m.c.length; i++) {
    if (m.c[i] !== fabric) continue;
    const x = (i % m.side) / m.k, y = Math.floor(i / m.side) / m.k;
    const u = x + 0.13*Math.sin(y*7), v = y + 0.14*Math.cos(x*6);
    const f = Math.sin(u * 1.7 + Math.sin(v * 2.4)) + Math.cos(v * 2.6 - u)
      + 0.55 * Math.sin(4 * u + 3 * v);
    m.c[i] = f < -1 ? colors[0] : f > 1.25 ? colors[1] : f > 0.55 ? colors[2] : fabric;
  }
}

const either = (value, other) => (value === null ? other : value);

function tailoredPanel(m, x, y, angle, rows, color, folds = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const [cx, cy] = m.place(x, y);
  const verts = rows.flatMap(([v, l, r]) => [l, r].map(u => [cx + (u*c - v*s)*m.k, cy + (u*s + v*c)*m.k]));
  const xs = verts.map(p => p[0]), ys = verts.map(p => p[1]);
  const xmax = Math.ceil(Math.max(...xs)), ymax = Math.ceil(Math.max(...ys));
  function surface(u, v) {
    let j = 1;
    while (j < rows.length - 1 && v > rows[j][0]) j++;
    const a = rows[j-1], b = rows[j], t = (v-a[0]) / (b[0]-a[0]);
    const l = a[1] + t*(b[1]-a[1]), r = a[2] + t*(b[2]-a[2]);
    const f = (2*u-l-r) / Math.max(0.05, r-l);
    if (Math.abs(f) > 1 || v < rows[0][0] || v > rows[rows.length-1][0]) return null;
    const crease = Math.sin(3.4*v + 1.7*u + Math.sin(1.6*u)) + 0.45*Math.cos(5*v - 2*u);
    return a[3] + t*(b[3]-a[3]) - 0.78*f*f - 0.42*f**6 + folds*crease*(0.4+Math.abs(f));
  }
  for (let py = Math.floor(Math.min(...ys)); py < ymax; py++) {
    for (let px = Math.floor(Math.min(...xs)); px < xmax; px++) {
      const dx = (px+0.5-cx)/m.k, dy = (py+0.5-cy)/m.k;
      const u = c*dx+s*dy, v = c*dy-s*dx, z = surface(u,v);
      if (z == null) continue;
      const du = (either(surface(u-0.12,v), z-0.35) - either(surface(u+0.12,v), z-0.35))/0.24;
      const dv = (either(surface(u,v-0.12), z-0.35) - either(surface(u,v+0.12), z-0.35))/0.24;
      m.plot(px, py, z*m.k, color, unit([du*c-dv*s,du*s+dv*c,1]), 0, 0);
    }
  }
}

const PISTOL_X = 21.4, RIFLE_X = 20.35;

function plantedLeg(m, cloth, dark, boot) {
  tailoredPanel(m, 10.4, 17.2, -0.2, [
    [-3.8,-0.85,0.75,2.2],[-3,-1.55,1.35,3.1],[0,-1.6,1.6,3.5],[2,-1.1,1.32,3.1],
  ], boot, 0.04);
  tailoredPanel(m, 10.7, 16.6, -0.4, [
    [-2.5,-0.6,1.05,5.8],[-1.55,-2,2.05,6.8],[0,-2.55,2.4,7.1],
    [2,-2.6,2.1,6.7],[5,-2.4,2.25,5.6],[9,-1.9,2,4.5],[11,-1,1.2,4],
  ], cloth, 0.15);
  tailoredPanel(m, 10.5, 16.5, -0.32, [
    [-1.8,-1.05,1,7.1],[-0.7,-1.8,1.7,7.65],[0.8,-1.5,1.6,7.4],[1.4,-1,0.9,7],
  ], dark, 0.04);
}

function fieldOperator(m, o) {
  const low = o.kneel, torso = low ? 21 : 17.5, w = low ? 5.1 : 5.45;
  let [lx, ly, rx, ry] = reloadHands(m, o.hands);
  if (m.reload === 0) {
    lx = 10.4;
    ly = torso + 3.5;
  } else if (m.reload === 1) {
    lx = 13.2;
    ly = torso - 6.6;
  }
  const [cloth, web, dark] = o.fabric;
  if (low) plantedLeg(m, cloth, dark, o.boots || '#303326');
  tailoredPanel(m, 16, torso, low ? 0.16 : 0.08, [[-4,-4,3,7],[-2,-5.8,5.2,8],[1,-5.8,5.8,9],
    [4,-4.9,5,8],[6,-3.9,4.1,7],[7,-3,3,5]], o.coat, 0.12);
  for (const d of [-1,1]) {
    const y = torso + d * (low ? 1.2 : 0.65);
    const x = 16 + d*w, hx = d < 0 ? lx : rx, hy = d < 0 ? ly : ry;
    const reach = Math.max(1,Math.hypot(hx-x,hy-y));
    const axis = Math.atan2(x-hx,hy-y);
    const brace = d < 0 && !o.sidearm && m.reload < 0;
    const bend = o.sidearm && d < 0 && m.reload < 0 ? -1.25 : brace ? 0 : -d * Math.min(1.85, reach * 0.19) * (y - hy) / reach;
    const h = brace ? (low ? 8.6 : 10.9) : low ? 9.5 : 10.3;
    const rows = [[-2.35,-0.92,1.06,9.1],[-1.65,-1.85,1.93,10.2],
      [-0.65,-2.17,2.15,10.61],[0,-2.18,2.17,10.71]];
    for (const [t,f,r,z] of [[0.14,0.45,2.12,10.58],[0.29,0.83,1.98,10.22],
      [0.39,0.98,1.94,10.02],[0.47,1,1.95,9.86],[0.54,0.95,1.88,10.02],
      [0.62,0.8,1.79,10.24],[0.73,0.57,1.57,h+0.1],[0.87,0.27,1.18,h]]) {
      const mid = bend*f;
      rows.push([t*reach,mid-r,mid+r,z]);
    }
    tailoredPanel(m,x,y,axis,rows,cloth,0.11);
    const ex = x-Math.sin(axis)*reach*0.54+Math.cos(axis)*bend*0.95;
    const ey = y+Math.cos(axis)*reach*0.54+Math.sin(axis)*bend*0.95;
    const angle = Math.atan2(ex-x,y-ey);
    const a = Math.atan2(ex-hx,hy-ey), len = Math.max(1.2,Math.hypot(hx-ex,hy-ey));
    const band = (v,z,r,shade) => {
      const bx = ex-Math.sin(a)*v, by = ey+Math.cos(a)*v;
      m.limb(bx-r*Math.cos(a),by-r*Math.sin(a),z,bx+r*Math.cos(a),by+r*Math.sin(a),z,0.3,shade);
    };
    band(len*0.61,h+0.02,1.15,dark);
    band(len*0.68,h+0.05,1.03,web);
    tailoredPanel(m,hx,hy,a,[[-Math.max(0.6,len*0.38),-1,1,h],[-0.25,-1.25,1.15,h+0.48],
      [0.65,-1.12,1.18,h+0.42],[1.28,-0.78,0.9,h+0.1]],o.glove,0.04);
    for (let n=-1;n<=2;n++) {
      const u = (n-0.5)*0.53, tx = hx+u*Math.cos(a), ty = hy+u*Math.sin(a);
      m.limb(tx-0.45*Math.sin(a),ty+0.45*Math.cos(a),h+0.43,
        tx-1.38*Math.sin(a),ty+1.38*Math.cos(a),h+0.12,0.28,o.glove,0,0.21);
    }
    m.limb(hx+d*Math.cos(a),hy+d*Math.sin(a),h+0.1,hx-0.8*Math.sin(a),hy+0.8*Math.cos(a),h+0.6,0.44,o.glove,0,0.29);
    tailoredPanel(m,x,y,angle,[[-1.4,-1.38,1.24,10.8],[-0.95,-1.46,1.35,11.05],
      [0.72,-1.32,1.26,11.1],[1.2,-0.88,0.89,10.65]],dark,0.035);
    tailoredPanel(m,x,y,angle,[[-1.18,-1.1,1,11.04],[-0.9,-1.2,1.05,11.21],
      [0.52,-1.1,1.06,11.26],[0.95,-0.7,0.71,10.96]],cloth,0.045);
    const strap = x-d*1.1;
    tailoredPanel(m,strap,y,-d*0.16,[[-2.3,-0.65,0.68,10.2],[0,-0.8,0.78,11.3],
      [2.8,-0.83,0.8,10.2],[5,-0.73,0.6,8.6]],web,0.04);
    m.limb(strap-0.72,y,11.36,strap+0.72,y,11.36,0.25,dark);
    const pouch = x-d*1.88;
    tailoredPanel(m,pouch,y,0,[[2,-1.1,1.1,9],[2.5,-1.45,1.35,10.1],
      [4.9,-1.32,1.28,9.9],[5.55,-1.12,1.05,9.1]],dark,0.05);
    tailoredPanel(m,pouch,y,0,[[2.4,-1.34,1.3,10.2],[3.6,-1.28,1.28,10.5],
      [4.1,-0.95,0.87,10.25]],web,0.04);
    m.limb(pouch,y+3.4,10.5,pouch,y+4.8,10,0.24,dark);
  }
  const angle = m.reload < 0 ? 0 : RELOAD.tilt[m.reload];
  o.weapon(turned(m, rx, ry, angle, rx - 16));
  if (!o.sidearm && m.reload < 0) {
    const z = o.gripHeight || (low ? 10.1 : 13.35);
    for (let i = 0; i < 3; i++) {
      const y = ly - 1.25 + i * 0.58;
      m.limb(rx + 0.78, y, z, rx + 1.15, y + 0.18, z - 0.45, 0.33, o.glove, 0, 0.23);
    }
    m.limb(lx - 0.75, ly + 0.6, z, rx + 0.35, ly - 0.3, z + 0.15, 0.51, o.glove, 0, 0.37);
  }
  magazine(m,lx,ly,low ? 9.4 : 10);
  o.head(m);
}


function headset(m, y, w, color) {
  for (const d of [-1, 1]) {
    const x = 16 + d * w;
    m.egg(x, y, 11.6, 1.45, 2.3, 1.55, '#202426');
    m.limb(x, y - 0.9, 12.7, x, y + 0.9, 12.7, 0.95, color);
    m.limb(x + d * 0.2, y, 13.6, x - d * 1.6, y + 0.6, 14, 0.28, '#363934', 0.4);
  }
}

function fieldHood(m) {
  let seed = 61;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const greens = ['#334632', '#526337', '#778143', '#a39a56', '#656333', '#869753'];
  for (let layer = 0; layer < 3; layer++) {
    const count = 34 - layer * 5;
    for (let i = 0; i < count; i++) {
      const a = -1.06 + 5.26 * (i + random() * 0.7) / count;
      const dx = Math.cos(a), dy = Math.sin(a);
      const x = 16 + (6.1 - layer * 1.55) * dx, y = 20.5 + (5.3 - layer * 1.35) * dy;
      const z = 10 + layer * 1.6 + random(), len = 1.1 + random() * 2.45;
      const tip = x + dx * len * 0.87 + random() * 3.6 - 1.8, end = y + dy * len + 1.65;
      m.limb(x, y, z, tip, end, z - 2, 1.15, '#303c26', 0, 0.1);
      const length = Math.hypot(tip-x,end-y);
      tailoredPanel(m,x,y,Math.atan2(x-tip,end-y),[[0,-0.54,0.65,z+1.3],
        [length*0.45,-0.8,0.63,z+0.25],[length*0.72,-0.42,0.6,z-0.2],
        [length,-0.16,0.31,z-0.85]],greens[Math.floor(random()*6)],0.12);
    }
  }
  m.egg(16, 20, 12.8, 4.3, 4.1, 2.9, '#697a43');
  for (const d of [-1, 1]) {
    m.limb(16 + d * 0.5, 16.9, 14, 16 + d * 3.4, 16.5, 13.8, 0.92, '#151f1c');
    m.limb(16 + d, 16.6, 14.8, 16 + d * 2.65, 16.4, 14.6, 0.32, '#95b5a5', 0.85);
    m.limb(16 + d * 4, 17, 14.4, 16, 18.2, 15.6, 0.81, '#778347', 0, 0.5);
  }
  fieldPrint(m, '#697a43', ['#394c2c', '#a7a45f', '#575c30']);
}

function recruit(m) {
  fieldOperator(m, {
    fabric: ['#737c48', '#b7a06c', '#443f2e'],
    coat: '#5b6b3a', glove: '#433c2a', sidearm: true, hands: [10.8, 20.9, PISTOL_X, 11.6],
    weapon: (q) => {
      q.limb(16, 12.6, 10.4, 16, 11, 10.4, 0.8, '#3f444d');
      q.limb(16, 11.6, 11.2, 16, 7, 11.4, 0.85, '#4b5563', 0.7);
      q.limb(15.45, 7.2, 12, 16.55, 7.2, 12, 0.25, '#abb2b2');
    },
    head: (q) => {
      q.egg(16, 17.5, 11, 4.5, 4.5, 3.6, '#513824');
      q.egg(16, 13.6, 12.8, 4.25, 2.4, 0.6, '#373d28');
      q.egg(16, 13.4, 13.3, 4, 2.15, 0.52, '#788048');
      q.egg(16, 17, 13.2, 4.45, 4.25, 2.65, '#899054');
      for (const d of [-1, 1]) {
        q.limb(16, 17, 15.85, 16 + d * 3.5, 18.9, 14.3, 0.14, '#535b36');
        q.limb(16, 17, 15.85, 16 + d * 2, 14, 14.5, 0.15, '#535b36');
      }
      for (let i = 0; i < 6; i++) {
        const angle = i*Math.PI/3 + 0.2;
        for (let j = 0; j < 8; j++) {
          const r = j/9, t = (j+1)/9;
          const point = f => [16+4.45*f*Math.cos(angle),17+4.25*f*Math.sin(angle),13.2+2.65*Math.sqrt(1-f*f)];
          q.limb(...point(r),...point(t),0.075,'#596237');
        }
      }
      q.ball(16, 17, 15.9, 0.38, '#545f34');
      q.limb(14.55, 14, 15.15, 17.45, 14, 15.15, 0.47, '#4a4f2f');
      q.limb(15, 14, 15.56, 17, 14, 15.56, 0.2, '#ddc98c');
      headset(q, 17, 4.6, '#555942');
    },
  });
}

function ghillie(m) {
  fieldOperator(m, {
    fabric: ['#4e612f', '#88834e', '#323b25'],
    coat: '#556b2f', glove: '#3f4a2a',
    kneel: true, hands: [RIFLE_X - 1, 11.1, RIFLE_X, 15.3],
    weapon: (q) => {
      q.limb(16, 23, 8, 16, 17, 8.3, 1.5, '#4b3f2a');
      q.limb(16, 17.5, 8.6, 16, 9, 8.6, 1.1, '#2d323b', 0.5);
      q.limb(16, 9, 8.6, 16, -5.5, 8.6, 0.6, '#3f444d', 0.7);
      q.limb(16, -5, 8.7, 16, -7, 8.7, 0.95, '#1f2937');
      for (const side of [-1, 1]) q.limb(16, 1.5, 8.2, 16 + side * 2, -0.4, 6.6, 0.35, '#2d323b');
      q.limb(16, 16, 11.4, 16, 7, 11.4, 1.35, '#1f2937', 0.9);
      q.ball(16, 6.8, 11.4, 2, '#1f2937', 0.9);
      q.egg(16, 5.4, 11.6, 1.5, 0.6, 1.5, '#38bdf8', 1);
      q.limb(14, 11.5, 11.2, 18, 11.5, 11.2, 0.7, '#4b5563', 0.6);
      q.limb(16, 11.5, 12.4, 16, 10.3, 12.4, 0.6, '#4b5563', 0.6);
    },
    head: fieldHood,
  });
}

function assault(m) {
  fieldOperator(m, {
    fabric: ['#58684a', '#a49a70', '#303a30'],
    coat: '#4f6b35', glove: '#2f3a24',
    hands: [RIFLE_X - 1, 7.9, RIFLE_X, 11.2],
    weapon: (q) => {
      q.limb(16, 15, 11.8, 16, 11.5, 12.0, 1.35, '#2d323b');
      q.limb(16, 11.5, 12.2, 16, 6, 12.3, 1.15, '#3f444d', 0.5);
      q.limb(16, 11, 13.2, 16, 6.4, 13.2, 0.4, '#6b7280', 0.6);
      q.ball(16, 9, 13.6, 0.9, '#111827', 0.8);
      q.ball(16, 8.55, 14.38, 0.34, '#ec6842', 0.6);
      q.limb(17.1, 8.6, 11.6, 18.2, 9.6, 11.3, 0.75, '#2d323b');
      q.limb(18.2, 9.6, 11.3, 18.9, 11, 11.0, 0.7, '#2d323b');
      q.limb(16, 6, 12.3, 16, 0.5, 12.4, 0.95, '#4b5563', 0.4);
      for (const y of [4.6, 3, 1.4]) q.dot(15.5, y - 0.5, '#1f2937', 40);
      q.limb(16, 0.8, 12.5, 16, -3.6, 12.5, 0.65, METAL, 0.6);
      q.limb(16, -3.4, 12.6, 16, -4.9, 12.6, 0.6, '#6b7280', 0.6);
    },
    head: (q) => {
      headset(q, 17.5, 5.4, '#474f41');
      q.egg(16, 17.5, 11.8, 5.65, 5.65, 2.9, '#222b24');
      q.egg(16, 17.5, 12.7, 5.35, 5.35, 3.35, '#71805a');
      for (const d of [-1, 1]) {
        q.limb(16 + d * 4.1, 15, 14.6, 16 + d * 4.4, 19, 14.45, 0.65, '#30382e');
        for (let j = 0; j < 4; j++) q.ball(16 + d * (4.1 + j * 0.08), 15.6 + j, 15.1, 0.29, '#aca687');
        q.limb(16 + d * 0.8, 13, 14.3, 16 + d * 3.4, 12.9, 13.7, 1, '#232b27');
        q.limb(16 + d, 12.65, 15, 16 + d * 3.1, 12.5, 14.4, 0.5, '#a86d31', 0.85);
        q.limb(16 + d * 2.1, 14.4, 15.5, 16 + d * 2.5, 20.9, 14.9, 0.36, '#484c3a');
      }
      q.limb(14.6, 20.8, 14.9, 17.4, 20.8, 14.9, 0.75, '#33392c');
      q.limb(15, 20.8, 15.6, 17, 20.8, 15.6, 0.32, '#d2c195');
      fieldPrint(q, '#71805a', ['#434e32', '#b9af7a', '#827352']);
    },
  });
}

function marksman(m) {
  fieldOperator(m, {
    fabric: ['#946d42', '#c2a677', '#493d2b'],
    coat: '#8a6a3c', boots: '#2a2018', glove: '#4a3b26',
    kneel: true,
    hands: [RIFLE_X - 1, 10.2, RIFLE_X, 14.6],
    weapon: (q) => {
      q.limb(16, 23, 8, 16, 17.5, 8.2, 1.5, WOOD);
      q.limb(16, 17.5, 8.4, 16, 5, 8.4, 0.95, '#5c3d22');
      q.limb(16, 5, 8.5, 16, -6, 8.5, 0.5, STEEL, 0.6);
      for (const y of [2.8, 3.55, 4.3]) q.limb(15.4, y, 9, 16.6, y, 9, 0.28, '#9d7849');
      q.limb(16, 12.7, 11, 16, 7.3, 11.2, 0.97, '#303735', 0.4);
      q.limb(15, 7.4, 11.4, 17, 7.4, 11.4, 0.49, '#92b6ae', 0.8);
      q.limb(16, -4.7, 8.9, 16, -6, 8.9, 0.64, '#38403e');
    },
    head: (q) => {
      headset(q, 20.6, 4.6, '#665537');
      q.egg(16, 21, 11.8, 6.6, 5.85, 0.85, '#56432e');
      q.egg(16, 20.8, 12.35, 6.4, 5.6, 0.8, '#bc9a63');
      q.egg(16, 20.8, 12.9, 5.9, 5.15, 0.62, '#937143');
      q.egg(16, 21, 13.2, 4.95, 4.45, 1.6, '#493c2b');
      q.egg(16, 21, 14.2, 4.45, 3.95, 1.65, '#b89865');
      for (const d of [-1, 1]) {
        q.limb(16 + d * 2.6, 19, 15.2, 16 + d * 2, 22, 15.65, 0.32, '#947347');
        for (let j = 0; j < 3; j++) q.ball(16 + d * 4.4, 19.6 + j * 1.4, 14, 0.35, '#c7ab78');
        q.limb(16 + d, 16.8, 13.2, 16 + d, 15.5, 13.2, 0.7, '#202422');
        q.ball(16 + d, 15.3, 13.75, 0.42, '#719786', 0.9);
      }
      fieldPrint(q, '#b89865', ['#917047', '#d3ba87', '#ac8758']);
    },
  });
}

const GUNMETAL = '#343e44', BRASS = '#d9a052', RUBBER = '#24282a';

function workshopPack(m, y, color, tools) {
  tailoredPanel(m, 16, y, 0, [
    [-2,-4.3,4.4,6.1],[-1.3,-5.2,5.1,8.4],[1.4,-5.1,5,8.5],[2.3,-4.3,4.3,6.3],
  ], color, 0.08);
  for (const d of [-1,1]) {
    const x = 16+d*3.25;
    m.limb(x,y-1.4,8.2,x,y+1.6,8.42,0.52,RUBBER);
    m.limb(x-0.46,y+0.65,9,x+0.46,y+0.65,9,0.23,BRASS,0.6);
  }
  if (tools) {
    for (const d of [-1,1]) {
      m.limb(16+1.6*d,y-1,8.9,16+d,y+2.5,8.8,0.45,STEEL,0.6);
      m.limb(16+1.5*d,y+0.3,9.3,16+d,y+2.35,9.2,0.56,d<0?'#a9452e':BRASS);
    }
  }
}

function visor(m, x, y, z, tint) {
  for (const d of [-1,1]) {
    m.limb(x+d*0.4,y,z,x+d*3.5,y+0.5,z-0.4,1.06,RUBBER,0.3,0.8);
    m.limb(x+d*0.78,y-0.3,z+0.85,x+d*3.05,y+0.12,z+0.46,0.5,tint,0.85,0.33);
  }
}

function shopHelmet(m, x, y, shell, trim, lens) {
  tailoredPanel(m,x,y,0,[
    [-5,-2.6,2.7,12.4],[-4.3,-4.1,4.1,13.1],[-2,-4.65,4.7,14.9],
    [0,-4.85,4.8,15.6],[2.4,-4.48,4.45,15],[4,-3.45,3.45,13.65],[4.6,-2,2,12.4],
  ],shell,0.036);
  for (const d of [-1,1]) {
    const a = x+3.85*d;
    m.limb(a,y-2.4,13.4,a+0.4*d,y+1.9,13.6,0.6,trim);
    m.limb(a+0.95*d,y-1.3,12.6,a+0.95*d,y+1.55,12.6,1.03,RUBBER,0.25);
    m.limb(a+1.25*d,y-0.8,13.5,a+1.25*d,y+1.1,13.5,0.53,trim);
    for (let j=-1;j<2;j++) m.ball(a,y+j,14.38,0.24,METAL,0.65);
  }
  visor(m,x,y-4.05,14,lens);
  m.limb(x-1.5,y+3.4,14.8,x+1.5,y+3.4,14.8,0.6,trim);
}

function wrench(m) {
  workshopPack(m,23.25,'#854334',true);
  fieldOperator(m,{
    fabric:['#536777','#b7834c','#31383c'], coat:'#455567', glove:'#68442a',
    sidearm:true, hands:[9.4,15.5,19.2,11.6],
    weapon:q=>{
      q.limb(16,12.5,11.3,16,7,11.8,0.92,GUNMETAL,0.5);
      q.limb(16,10.4,12.12,16,7,12.5,0.47,STEEL,0.65);
      q.limb(15.35,7.1,12.55,16.65,7.1,12.55,0.26,RUBBER);
    },
    head:q=>{
      const tool = turned(q, 9.4, 15.5, 1.29);
      tool.limb(10.6,17.4,10.5,6.6,12.85,11.4,0.7,STEEL,0.55);
      tool.limb(9.05,15.6,11.53,6.9,13.1,12,0.22,'#485764');
      tool.limb(5.52,13.45,11.4,7.65,11.64,11.4,0.83,METAL,0.75);
      tool.limb(5.52,13.45,11.4,3.52,11.94,11.55,0.88,STEEL,0.65,0.44);
      tool.limb(7.65,11.64,11.4,5.96,9.68,11.55,0.85,STEEL,0.65,0.46);
      for (let j=0;j<3;j++) {
        tool.limb(8.35+j*0.4,15.62+j*0.36,11.8,9.53+j*0.4,14.63+j*0.36,11.8,0.33,'#70452c');
      }
      headset(q,17.7,4.35,'#465459');
      tailoredPanel(q,16,17.7,0,[[-4.6,-2,2,13],[-3.4,-3.7,3.65,14.5],
        [-0.4,-4.5,4.4,15.9],[2.6,-4.1,3.8,15.4],[4.3,-2.7,2.7,13.8]],'#3d6389',0.1);
      visor(q,16,13.7,14.3,'#86cfcb');
      for(const d of [-1,1])q.limb(16,21.3,14.1,16+d*2.45,24.15,11.8,0.96,'#36597c',0,0.28);
      q.limb(14.8,21.1,14.65,17.2,21.1,14.65,0.62,'#20354a');
      for(const d of [-1,1]) {
        q.limb(16+d*1.45,14.7,14.75,16+d*1.7,17.8,15.6,0.32,'#94a9af');
        q.limb(16+d*1.7,17.8,15.6,16+d*1.2,20.1,15.1,0.32,'#708c99');
      }
      q.limb(15.3,18,15.7,16.7,18,15.7,0.38,BRASS);
    },
  });
}

function turretHelmet(m,x,y) {
  shopHelmet(m,x,y,'#be6829','#573425','#99d1c6');
  tailoredPanel(m,x,y,0,[[-3.6,-0.65,0.65,14.9],[-1,-1.05,1.05,16],
    [1,-1,1,16.1],[3.6,-0.75,0.75,15.1]],'#e49e40',0.02);
  for(const d of [-1,1]) m.limb(x+d*2.4,y-1.4,15.1,x+d*2.4,y+1.3,15.3,0.24,'#623921');
}

function turreteer(m) {
  workshopPack(m,23.9,'#485045',false);
  m.limb(10.4,23.3,8.7,8.5,14.4,10.5,0.25,RUBBER);
  m.limb(8.5,14.4,10.5,8.3,13.3,10.6,0.3,BRASS);
  fieldOperator(m,{
    fabric:['#a7552d','#c99d5d','#403831'], coat:'#714630', glove:'#333533',
    hands:[18.6,10.4,19.6,13.4],
    weapon:q=>{
      q.limb(16,16.6,11.2,16,10.1,12.2,1.26,GUNMETAL,0.5);
      q.limb(16,10.4,12.1,16,6.4,12.3,0.83,STEEL,0.6);
      q.limb(16,7.6,12.4,16,6.5,12.4,0.87,RUBBER,0.45);
      q.limb(16,14.2,12.9,16,10.5,13.4,0.63,'#596775',0.5);
      q.limb(16.8,12.4,11.8,18.5,13.3,11.3,0.77,RUBBER);
      q.limb(15.6,9.9,14.05,16.4,9.9,14.05,0.29,BRASS,0.5);
      q.limb(16,14,13.7,16,11,13.9,0.37,'#94a3ab',0.4);
    },
    head:q=>turretHelmet(q,15.25,18.7),
  });
}

function demoman(m) {
  workshopPack(m,26.4,'#4f5644',false);
  fieldOperator(m,{
    fabric:['#4a545c','#99805b','#282f34'], coat:'#373e43', glove:'#403d35',
    kneel:true, gripHeight:14.6, hands:[20.1,10.8,21.2,16.4],
    weapon:q=>{
      q.limb(16,26.4,12.8,16,5.2,13,1.52,'#536339',0.28);
      q.limb(16,24,12.7,16,28.3,12.7,1.46,GUNMETAL,0.5,2.5);
      q.limb(14.2,28.5,13.9,17.8,28.5,13.9,0.64,RUBBER);
      for (const y of [15.5,16.5,17.5,18.5]) q.limb(14.6,y,14,17.4,y,14,0.46,'#88623c');
      q.limb(15,23,14,17,23,14,0.3,BRASS);
      for(const y of [24,20,13.4,8]) q.limb(16,y,13,16,y-0.55,13,1.74,'#303b2e',0.28);
      q.limb(16,7,13,16,4.6,13,1,'#76824a',0.3,2.1);
      q.limb(16,4.6,13,16,1,13,2.08,'#889657',0.35,0.28);
      q.limb(14.5,4.9,14.25,17.5,4.9,14.25,0.32,BRASS);
      q.limb(14.1,15,14,14.1,11.7,14,0.65,RUBBER);
      q.ball(14.1,11.6,14.5,0.45,'#91d7bb',0.8);
    },
    head:q=>{
      shopHelmet(q,14.9,20.7,'#4e5c64','#242b30','#de8940');
      q.limb(11.6,20.5,14.7,18.2,20.5,14.7,0.75,RUBBER);
      q.limb(13.7,20.5,15.9,16.1,20.5,15.9,0.62,'#943e2c');
      for(const d of [-1,1])q.limb(14.9+d,19.9,16.25,14.9+d*0.7,21,16.25,0.19,'#e7bf82');
    },
  });
}

export const MORTAR = { y: 10.4, reach: 3.35 };

function mortarTube(k, fine) {
  const m = new Model(40,k,0,0), end = -MORTAR.reach;
  m.fieldDetail = true;
  m.limb(0,0,4,0,end,10,2.12,'#596945',0.42);
  m.limb(0,-0.45,6,0,-1,7,2.4,'#384531');
  m.egg(0,end,11,2.42,2.22,0.63,STEEL,0.48);
  m.egg(0,end,11.6,1.82,1.69,0.52,'#141b19');
  const tube = m.paint();
  tube.fine *= fine;
  return tube;
}

function mortarman(m) {
  workshopPack(m,26.2,'#766445',false);
  fieldOperator(m,{
    fabric:['#91784d','#dbbc7d','#464239'],coat:'#6d6749',glove:'#453d31',
    kneel:true, sidearm:true, hands:[12.1,13.1,21.9,13.8],
    weapon:()=>{},
    head:q=>{
        tailoredPanel(q,16,10.4,0,[[-3.4,-2.7,2.7,2],[-2.2,-4.1,4.1,2.8],
          [1.8,-4.5,4.5,3.1],[3.7,-3.3,3.3,2.3]],'#485544');
        for (const d of [-1,1]) {
          const x = 16+d*5;
          q.limb(x-0.95,8.5,2,x+0.95,8.5,2,0.88,RUBBER);
          q.limb(x,8.5,2.7,16+d*2,10.4,5,0.77,'#78816b',0.32);
          q.ball(x,8.5,3.5,0.42,STEEL,0.5);
          q.limb(16+d*2.4,11.4,6,16+d*3.8,13.2,9,0.52,METAL);
        }
        q.egg(16,MORTAR.y,6,3.3,3.3,1.5,'#29332c');
        q.egg(16,MORTAR.y,7,2.8,2.8,1.35,'#828a70');
      q.limb(22,14,11,22,9.4,11,1.05,'#747f45',0.25);
      q.limb(22,9.4,11,22,7.7,11,1.05,BRASS,0.4,0.28);
      q.limb(21.2,11.4,11.9,22.8,11.4,11.9,0.32,'#e4cf94');
      headset(q,21.1,4.5,'#4f5a53');
      tailoredPanel(q,16,21,0,[[-5,-2.5,2.5,13],[-3.4,-4.4,4.6,14.3],
        [-0.5,-4.8,4.8,15.7],[3,-4.1,4.2,14.8],[4.6,-2.8,2.8,13]],'#ab945f',0.14);
      fieldPrint(q,'#ab945f',['#636344','#cab787','#817249']);
      visor(q,16,17,13.9,'#acced4');
      q.limb(10.95,21.7,12.7,9.15,26.9,12.8,0.3,RUBBER);
      q.limb(15,24.6,14.3,17,24.6,14.3,0.6,'#434d4b');
      for(const d of [-1,1]){
        q.limb(16+d*2,18.9,15.38,16+d*2.2,23.3,15.4,0.5,'#485766');
        q.limb(16+d*2,19.9,15.82,16+d*2.2,22.6,15.94,0.24,'#e6dbc0');
      }
    },
  });
}

const LEAVES = ['#4d7c0f', '#65a30d', '#3f6212', '#84cc16'];

function woodlandHero(m, role) {
  const bow=role==='bow', hunter=role==='hunter', sage=role==='druid', plague=role==='plague';
  const oak='#77421e', leather='#57321f', gilt='#d9a84d', horn='#ecd49c', shade='#2a2020';
  const [cloth,lining,trim] = {
    bow:['#477037','#23432d','#99ad50'],hunter:['#75402b','#422d26','#c37c3d'],
    druid:['#286358','#143b37','#7ca759'],witch:['#603664','#322139','#b36a49'],
    plague:['#3e324f','#241b33','#83588b']
  }[role];
  const panel=(x,y,a,rows,c,f=.08)=>tailoredPanel(m,x,y,a,rows,c,f);
  const stroke=(a,b,r,c,t=r,shine=.12)=>m.limb(...a,...b,r,c,shine,t);
  function curve(a,b,c,r,color,end,shine=.14) {
    const pt=t=>a.map((v,i)=>v*(1-t)**2+2*b[i]*t*(1-t)+c[i]*t*t);
    for(let i=0;i<8;i++)stroke(pt(i/8),pt((i+1)/8),r+(end-r)*i/8,color,r+(end-r)*(i+1)/8,shine);
  }
  function jewel(x,y,z,r,c) {
    m.egg(x,y,z,r*1.22,r*1.36,r*.55,gilt,.65);
    m.egg(x,y,z+r*.52,r*.86,r*1.03,r*.68,c,.84);
    m.ball(x-r*.29,y-r*.32,z+r*1.1,.22*r,'#fff9d0');
  }
  const ready=m.reload<0||m.reload>2?1:[0,.28,.66][m.reload];
  const tilt=bow?.33:hunter?-.18:sage?.13:-.24;
  panel(16,19,tilt,[[-5,-3,3,6],[-2,-5.8,5.4,8],[2,-5.2,5.5,8.7],[4.5,-4.6,4,7],[6,-3,2.3,5]],lining,.19);
  panel(16,21,tilt,[[-4,-5,4.1,8],[-1,-5.5,5.2,9.6],[2,-4.8,5.5,8.8],[4,-4,3.3,7.5],[6,-1.7,2.3,5]],cloth,.19);
  function sleeve(d,x,y,hx,hy){
    const a=Math.atan2(x-hx,hy-y), len=Math.hypot(hx-x,hy-y);
    panel(x,y,a,[[-2,-.8,1,8],[-1,-2,1.8,9.6],[.6,-2.15,2.06,10],[len*.48,-1.72,1.75,9.8],[len*.79,-1.36,1.27,10.42],[len,-1.07,1,10.3]],cloth,.16);
    const at=(t,side,z)=>[x+(hx-x)*t+side*Math.cos(a),y+(hy-y)*t+side*Math.sin(a),z];
    stroke(at(.48,0,10),at(.86,0,10.65),1.49,leather,1.18);
    for(const t of [.51,.77])stroke(at(t,-1.18,11.02),at(t,1.18,11.02),.23,t>.7?gilt:oak);
    for(let i=-1;i<=1;i++)stroke(at(.9,i*.6,11.2),at(1.09,i*.52,11.4),.44,'#bc7950',.35);
    stroke(at(.91,-d,11.55),at(1.04,-d*.39,11.87),.45,'#ce9263',.28);
    panel(x,y,d*.18,[[-1.9,-.8,.86,10.2],[-.74,-1.98,2.1,11.2],[1.6,-1.88,2.03,11.25],[3,-.75,1.4,10]],hunter?leather:lining);
    curve([x-1.72,y-.6,11.45],[x,y-2.3,11.89],[x+1.72,y-.6,11.45],.2,gilt,.17);
  }
  function hair(x,y,c,light,long) {
    m.egg(x,y,12.47,4.08,4.24,3.21,c,.15);
    for(let j=-6;j<=6;j++){
      const a=j*.58;
      curve([x+a*.37,y-2.9,14.42],[x+a*1.43,y-.1,17.32-Math.abs(a)*.39],
        [x+a*1.15+.6*Math.sin(j),y+long+.6*Math.cos(j*4),12.7],.63,j%3?c:light,.18);
    }
  }
  function braid(x,y,dx,col,lit) {
    for(let i=0;i<6;i++){
      const u=x+dx*i+.37*Math.sin(i*.8),v=y+i*.91,d=i%2?1:-1;
      stroke([u-d*.63,v,13.5],[u+d*.56,v+.97,13.55],1.06-i*.09,i%2?col:lit,.72-i*.07);
    }
    stroke([x+5*dx-.72,y+5.65,14],[x+5*dx+.28,y+5.65,14],.28,gilt);
  }
  if(bow){
    sleeve(-1,10.8,16.3,14.6,7.7);
    sleeve(1,21.8,19.1,20.8,11.1+ready*2.1);
    stroke([20,24,9.2],[10.7,20.6,10],1.49,oak,1.86);
    for(let i=0;i<4;i++){
      const y=17.8+i*1.43;
      stroke([12,21,10.5],[6.2,y,11.2],.22,horn);
      stroke([9,20+(i-1)*.75,11.4],[5.5,y,11.6],.69,i%2?'#b8512e':horn,.07);
    }
    hair(15.6,17.4,'#874021','#bb6633',3.8);
    braid(15.7,20.1,.6,'#8a4021','#b8662e');
    for(const d of [-1,1]) {
      stroke([15.6+d*3.5,16,13.7],[15.6+d*5.8,17.3,14],.74,'#dfaa75',.06);
      curve([15.6,14,14.7],[15.6+d*3,14.3,15.9],[15.6+d*4,18,13.8],.28,gilt,.18);
    }
    jewel(15.6,14.3,15,.65,'#74b785');
    for(const d of [-1,1]){
      const tip=[15+d*10.8,7.6+d*3.1,12.2];
      curve([15,7.5,12],[15+d*5,4.6+d*1.4,12.7],tip,.77,'#a4632b',.3);
      curve([15+d*7.3,6.56+d*2,12.45],tip,[tip[0]+d*.73,tip[1]-.8,12.3],.39,gilt,.13);
      stroke(tip,[16.2+2.1*ready,8.4+4.3*ready,12.5],.11,horn);
    }
    if(ready>.2){
      stroke([18.3,12.7,12.6],[13.4,3,12.6],.23,horn);
      stroke([14,4,12.7],[12.7,1.65,12.8],.68,'#ced2c1',.04);
    }
  } else if(sage){
    sleeve(-1,10.5,17,7.6,11.5);
    sleeve(1,21.6,17.9,23.4,11.6);
    for(const d of [-1,1])for(let j=0;j<7;j++){
      const x=16+d*(2.65+j*.71);
      curve([x,17+j*.22,11.4],[x+d*2,20+j*.4,12.6],[x+d*1.19,26-j*.64,9.8],1.32,
        ['#497d53','#79a254','#305d45'][j%3],.07);
    }
    panel(16,20,0,[[-3,-3.6,3.5,13],[1,-3.62,3.76,13.6],[3.4,-3.7,3.62,12.6],[4.5,-1.83,2.28,11.2]],'#9b947c',.16);
    hair(16,17.4,'#c0b39b','#f3dfba',6.5);
    for(const d of [-1,1]){
      curve([16+d*1.3,16,15.7],[16+d*6.1,15.2,15.8],[16+d*6.4,8.6,14.7],.74,'#ac7946',.12);
      curve([16+d*5,13.7,15.4],[16+d*8,13.7,15.8],[16+d*9.5,10,15.3],.49,horn,.08);
      stroke([16+d*5.68,12.4,15.2],[16+d*4.42,10.3,15.5],.37,horn,.07);
      braid(16+d*3.2,19,d*.36,'#ac9271','#e3cfaa');
    }
    jewel(16,16,15.8,1,'#2dc491');
    curve([22.3,19,10],[24.4,11,11.8],[23,6.2,12],.75,oak,.48);
    curve([23,7,12],[27,4,12.3],[23.6,2.1,12.5],.63,gilt,.09);
    curve([23,7,12],[20,5.1,12.6],[22,3,12.9],.72,oak,.14);
    jewel(23.1,4.6,13,1.12,'#61efc5');
    for(let i=0;i<4;i++)stroke([8,11,12],[6+i,9.8-Math.sin(i),12.4],.44,'#8abe64',.08);
  } else if(hunter){
    sleeve(-1,10.8,18.9,18.8,9.8);
    sleeve(1,21.2,16.5,21.4,12.5);
    for(let i=0;i<28;i++){
      const a=i*.153-.52,x=Math.cos(a),y=Math.sin(a);
      stroke([15+3.9*x,18+3*y,11.8],[15+7*x,18.6+(6.7+Math.sin(i*8))*y,10.6],1.3,
        ['#706451','#a19071','#d3b88c','#564836'][i%4],.11);
    }
    panel(14.8,18,-.13,[[-6,-1.2,1.25,12],[-3,-3.35,3.18,14],[-1,-4.4,4.34,15.6],[2,-4.1,4.2,15],[4,-2.3,2,13.8]],'#736a58',.16);
    for(const d of [-1,1]){
      stroke([14.8+d*2.65,18.5,15.4],[14.8+d*5.25,21.3,16],1.28,shade,.12);
      stroke([14.8+d*2.9,18.8,16.44],[14.8+d*4.87,21.1,16.44],.64,'#bf9369',.04);
      stroke([14.8+d*1.2,15.2,15.35],[14.8+d*3.4,16.4,15],.52,horn,.12);
      m.ball(14.7+d*1.93,15.6,15.85,.39,'#f1a02e',.74);
    }
    m.egg(14.1,12.25,13,1.19,.81,.86,shade);
    stroke([20.7,17,11.6],[20.7,4.6,12],1.42,oak,.84);
    stroke([20.7,13,13],[20.7,4,13],.64,'#474d50');
    for(const d of [-1,1]){
      const tip=[20.7+d*8.2,7.6,12.6];
      curve([20.7,6.9,12.4],[20.7+d*4.8,3.2,13.3],tip,.94,'#6c7370',.34);
      stroke([20.7,8.5,12.6],[20.7+d*5,5.92,13],.44,gilt,.18);
      stroke(tip,[20.7,8+3.6*ready,13.4],.15,horn);
      m.ball(tip[0],tip[1],13,.62,gilt,.66);
    }
    if(ready>.3)stroke([20.7,11,13.7],[20.7,2.7,13.7],.37,horn,.17);
    for(const y of [5.7,9,12.6])stroke([19.7,y,13.4],[21.7,y,13.4],.21,gilt);
  } else {
    const venom=plague?'#b46df6':'#a5e64c';
    sleeve(-1,10.4,17.3,7.6,12.2);
    sleeve(1,21.4,17.2,22.8,9.2);
    braid(12,19,-.72,plague?'#aa98b8':'#9b4c2c',plague?'#dbcfcb':'#c8783a');
    panel(15.5,18,-.29,[[-6.5,-1.5,1.2,12],[-5.2,-6.4,4.3,13],[-2,-8.1,7.1,13.6],[1,-7.6,8.4,13.1],[3.3,-5.5,6.1,13.3],[5,-2.6,3.7,12.8],[5.6,-.8,1,12]],lining,.125);
    for(const d of [-1,1])curve([15.3,12.2,13],[15.6+d*9.1,12.8-d*2.2,13.9],[15.6+d*7.5,18-d*2.25,13.6],.21,trim,.13);
    panel(15,18,-.55,[[-4,-1.9,1.5,13.7],[-3,-3.3,3.6,14.8],[-.4,-4.16,4.3,15.66],[1,-3.47,3.8,16],[2,-3.62,3.48,16.5],[4,-2.8,2.45,17.26],[6,-1.2,2.3,17.86],[7.4,.35,2.95,18],[8.5,2.36,3.65,17.8],[9,3.36,3.96,17]],cloth,.13);
    curve([20.7,23.05,17.63],[23.4,23.72,18.3],[24.8,21.8,16.4],.95,cloth,.05);
    curve([11.63,19.6,15.13],[12.18,15.3,17.05],[18.7,14.81,15.8],.6,leather,.54);
    curve([11.63,19,15.46],[12.18,14.7,17.5],[18.4,14.4,16.2],.16,gilt,.12);
    jewel(13.5,16.3,16.71,1.04,venom);
    for(let i=0;i<3;i++)stroke([11.8,15.5,15.5],[8-i,14.8+i*1.86,14.7],.57,i===1?gilt:trim,.04);
    panel(7.3,11.5,.23,[[-2.6,-1.8,2,11.7],[-2.3,-2.25,2.2,12.4],[2.6,-2.25,2.2,12.4],[2.9,-2,1.8,11.8]],leather);
    jewel(7.3,11.5,12.8,.88,gilt);
    m.egg(22.8,8.7,12,2.1,2.35,1.74,plague?'#47285f':'#45672a',.83);
    m.egg(22.6,9,13.15,1.74,1.47,1,venom,.79);
    stroke([22.8,7,12.5],[23.2,5.1,12.9],.86,'#91af90',.66);
    stroke([22.4,5.6,13.4],[24,5.9,13.4],.34,gilt);
    for(let i=0;i<3;i++)m.ball(23.5+Math.sin(i*3.6),4.5-i*.97,13,.41-i*.07,venom);
    if(plague)for(const d of [-1,1])curve([15+d*5,17,15],[15+d*8,16,15.8],[15+d*6,11,16],.87,'#cbb8a2',.06);
  }
}


function giantTurret(m) {
  const radius = 8.85;
  for (const [inset,z,c] of [[0,0,RUBBER],[0.45,0.56,STEEL],[0.98,1.06,GUNMETAL],
    [2.1,1.47,'#808578'],[2.5,1.87,'#444e46']]) {
    m.egg(16,18,z,radius-inset,radius-inset,0.42,c,0.32);
  }
  for (let i=0;i<16;i++) {
    const a=i*Math.PI/8, r=radius-1.5;
    m.ball(16+r*Math.cos(a),18+r*Math.sin(a),1.71,0.32,METAL,0.7);
  }
  tailoredPanel(m,16,24,0,[[-5,-4,4,3],[-2,-6.4,6.4,4.4],[3,-6.2,6.2,4.6],
    [6,-3.7,3.7,4]],'#292e32');
  for (const d of [-1,1]) {
    m.limb(16+d*4,28.8,5.5,16+d*6.25,25.5,5.2,0.86,GUNMETAL,0.32);
    m.limb(16+d*3.8,24.8,5,16+d*6.4,18.9,5,1.5,'#554732',0,1.8);
    m.limb(16+d*6.4,19,5.55,16+d*7.3,21,5.55,1.34,'#343631');
  }
  m.limb(11.7,28.5,6.4,20.3,28.5,6.4,1.18,'#23272a');
  m.limb(12,28.8,7.3,20,28.8,7.3,0.55,'#88603b');
  tailoredPanel(m,16,24,0,[[-3.2,-3.7,3.7,6],[-1.6,-5.4,5.4,8.3],
    [1.3,-5,5,8.4],[3.3,-3.8,3.8,7.7]],'#a95a2d',0.12);

  for (const d of [-1,1]) {
    const plate = points => points.map(([u,v]) => [16+d*u,v]);
    m.sheet(plate([[2.3,9],[4,8.5],[8.6,12],[7.4,16.7],[3.1,15.8]]),5.8,RUBBER);
    m.sheet(plate([[2.8,9],[4,8.9],[8.1,12],[7,15.8],[3,15.2]]),6.2,'#475965');
    m.sheet(plate([[3,9.2],[4,9],[8,12],[7.7,13.2],[3,11]]),6.4,'#798b92');
    m.limb(16+d*3.9,9.1,6.6,16+d*7.9,12,6.6,0.3,STEEL,0.65);
    m.ball(16+d*4.1,10.6,6.9,0.42,RUBBER);
    if (d>0) {
      for (let j=0;j<3;j++) m.limb(20+j,12.4+j*0.35,6.7,19.7+j,14.5+j*0.25,6.7,0.29,RUBBER);
      m.limb(23.3,13.1,7,22.8,15,7,0.4,BRASS);
    }
    m.limb(16+d*3.6,24.1,8,16+d*6.25,22.4,8.6,1.68,'#a6532a',0,1.43);
    m.limb(16+d*6.25,22.4,8.6,16+d*4,18.1,9.7,1.42,'#c27639',0,1.05);
    m.limb(16+d*5.55,20.9,9.65,16+d*4.5,21.4,9.65,0.39,'#e3b671');
    m.limb(16+d*2.1,17.6,8.7,16+d*4.45,17.6,9.25,0.62,STEEL,0.65);
    m.limb(16+d*4.05,16,9.35,16+d*4.05,19.55,9.35,0.65,RUBBER);
    m.limb(16+d*4.35,18.9,10,16+d*3.85,17.35,10.2,1.12,'#493c31');
    for (let j=0;j<3;j++) {
      m.limb(16+d*4.7,17+j*0.53,10.76,16+d*3.6,17+j*0.53,11,0.25,'#926c48');
    }
    m.limb(16+d*3.2,18.45,10.92,16+d*3.1,17.4,11,0.42,'#62452f');

    m.limb(16+d*1.55,9,8,16+d*1.55,-4,8,0.73,GUNMETAL,0.55);
    m.limb(16+d*2.5,11.2,9,16+d*2.5,16.7,9,0.7,STEEL,0.5);
  }
  for(let i=0;i<7;i++){
    const x=8.3+i*0.94,y=16.2-1.85*Math.sin(i*0.43);
    m.limb(x,y-0.94,10,x,y+0.9,10,0.41,BRASS,0.7);
    m.ball(x,y+0.94,10,0.41,'#854225');
  }
  m.limb(16,17.6,8,16,8,8,2.55,GUNMETAL,0.5);
  m.limb(16,16.4,10.3,16,9.3,10.3,1.2,'#65747c',0.5);
  m.limb(16,10,8.7,16,-6.6,8.7,1.1,STEEL,0.6);
  for (const y of [-6.6,1.5,7.1]) {
    const h = y < 0 ? 3.4 : 1.7;
    tailoredPanel(m,16,y,0,[[0,-2.1,2.1,10.6],[0.34,-2.6,2.6,11.4],
      [h-0.3,-2.6,2.6,11.3],[h,-2.2,2.2,10.4]],'#3e4c53');
    m.limb(14,y+0.42,11.35,18,y+0.42,11.35,0.21,STEEL,0.8);
  }
  for (const d of [-1,1]) {
    m.limb(16+d*1.3,-5.5,11.4,16+d*1.3,-4,11.4,0.42,RUBBER);
    m.limb(16+d*1.5,2.9,10,16+d*1.5,6.9,10,0.37,'#9ba7a1');
  }
  m.limb(15.1,13,11.4,16.9,13,11.4,0.47,BRASS);
  const helmet = new Model(32, m.k, 16, 18);
  turretHelmet(helmet,16,18);
  const [cx,cy] = m.place(16,23.95);
  for (let i=0;i<helmet.c.length;i++) {
    if (!helmet.c[i]) continue;
    const dx = i%helmet.side-helmet.side/2, dy = Math.floor(i/helmet.side)-helmet.side/2;
    m.plot(cx+dx*0.72,cy+dy*0.72,helmet.z[i],helmet.c[i],helmet.n[i],0,helmet.gloss[i]);
  }
}

const TEMPLE = { gold: '#d9a521' };

function vTorso(m, cloth, shade, top = 17, waist = 23) {
  m.limb(10.4, top, 7.4, 21.6, top, 7.4, 2.2, cloth, 0.2);
  m.limb(16, top + 0.4, 7.2, 16, waist, 5.6, 4.6, cloth, 0.2, 2.6);
  m.limb(16, top + 1.6, 9.6, 16, waist - 0.6, 7.8, 0.5, shade, 0, 0.3);
}

const CLERIC = { robe: '#5d6673', robeDark: '#454d58', tabard: '#b0262b', tabardDark: '#7e1a1f', fur: '#6b4a33',
  furLight: '#8a6447', furDark: '#4a3122', leather: '#5a3b24', buckle: '#c9a245', chain: '#9aa3ad', bronze: '#b8863b',
  scalp: '#cf9a74', wood: '#7a5230', iron: '#8a929c', light: '#fff1c2' };
const CROSIER = [20.6, 3.4];

function pilgrim(m) {
  const c = CLERIC, [sx, sy] = CROSIER, sleeve = { sleeve: c.tabard, wide: 1.25 };
  m.egg(16, 21.6, 2.2, 6, 6.2, 2, c.robe, 0.15);
  for (const [x, y] of [[11.8, 25.4], [14, 27], [16, 27.4], [18, 27], [20.2, 25.4]]) {
    m.limb(16, 20, 3.6, x, y, 2.4, 0.5, c.robeDark, 0, 0.75);
  }
  m.egg(16, 19, 6.6, 5.2, 5.6, 3, c.tabard, 0.2);
  for (const side of [-1, 1]) {
    m.limb(16 + side * 4.8, 16.6, 7.4, 16 + side * 4.2, 23.8, 6, 0.45, c.tabardDark, 0.2, 0.35);
  }
  m.limb(10.6, 21.6, 8.4, 21.4, 21.6, 8.4, 0.8, c.leather, 0.3);
  for (const x of [12.6, 19.4]) m.egg(x, 21.6, 9.1, 0.7, 0.5, 0.4, c.buckle, 0.9);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const f = k / 6;
      m.ball(16 + side * (5 + f * 0.8), 22 + f * 3.4, 8.2 - f * 2, 0.32, c.chain, 0.8);
    }
  }
  m.limb(10.8, 25.2, 6.2, 10.8, 27.2, 6, 0.35, c.bronze, 0.7);
  m.limb(10, 25.9, 6.2, 11.6, 25.9, 6.2, 0.35, c.bronze, 0.7);
  arm(m, 11.4, 12.8, 14.6, 9.6, sleeve);
  arm(m, 20.6, 20.6, 12.6, 10.6, sleeve);
  for (const [x, y, z] of [[12.8, 15.4, 9.4], [20.6, 13.4, 10.4]]) m.egg(x, y, z, 1.15, 0.8, 0.7, c.leather, 0.3);
  for (let i = 0; i < 18; i++) {
    const a = Math.PI * (0.8 + 1.4 * i / 17), x = 16 + Math.cos(a) * 4.9, y = 17.8 + Math.sin(a) * 3.4 + 0.3;
    m.ball(x, y, 10.2 + (i % 2) * 0.3, 1.2 + (i % 3) * 0.14, i % 3 === 0 ? c.furLight : i % 3 === 1 ? c.fur : c.furDark, 0.1);
  }
  m.limb(sx, 18.4, 9.6, sx, sy + 1.2, 11.2, 0.62, c.wood, 0.25, 0.55);
  for (const y of [12.8, 6.2]) m.limb(sx, y, 11, sx, y - 0.8, 11, 0.72, c.iron, 0.8);
  m.egg(sx, sy + 0.6, 11.4, 0.9, 1.1, 0.8, c.iron, 0.8);
  m.ball(sx, sy - 0.2, 12.2, 0.7, c.light, 1);
  m.ball(12.8, 14.6, 10, 1.1, SKIN);
  m.ball(20.6, 12.6, 10.8, 1.1, SKIN);
  for (const side of [-1, 1]) m.egg(16 + side * 3.1, 17.2, 11.6, 0.55, 0.75, 0.5, SKIN);
  m.ball(16, 17.2, 11.8, 3.2, SKIN);
  m.egg(16, 18.4, 12.6, 2.7, 1.9, 1.3, c.scalp, 0.1);
  m.ball(15.3, 16.3, 14.6, 0.75, '#f3cfae', 0.6);
}

const WING = { white: '#fffaf0', cream: '#f2e3bd', gold: '#e8c25a', bone: '#f8f0dc' };

const FLAPS = [0.05, 0.45, 0.85, 0.45];
const WING_SPAN = 0.65;

function wing(m, side, flap) {
  const lean = FLAPS[flap], c = Math.cos(lean), rise = Math.sin(lean);
  const at = (x, y, z) => [16 + side * (2 + (x - 2) * c * WING_SPAN), 19.4 + (y - 19.4) * WING_SPAN,
    z + (x - 2) * rise * 1.1 * WING_SPAN];
  const arm = [[2.6, 19.4, 9.6], [7.4, 21.4, 10.4], [12, 24.4, 11], [15.6, 28.6, 11.4]];
  const along = (f) => {
    const k = f * (arm.length - 1), j = Math.min(arm.length - 2, Math.floor(k)), u = k - j;
    return arm[j].map((v, n) => v + (arm[j + 1][n] - v) * u);
  };
  for (let i = 0; i < 18; i++) {
    const f = i / 17, root = along(f), long = 4.6 + f * 6.6, spread = 1.15 - f * 0.75;
    const x = root[0] - Math.cos(spread) * long * 0.35 + f * 1.2, y = root[1] + Math.sin(spread) * long;
    const [ax, ay, az] = at(root[0], root[1], root[2]), [bx, by, bz] = at(x, y, root[2] - 1.2);
    m.limb(ax, ay, az, bx, by, bz, 1.2 - f * 0.25, i % 3 ? WING.white : WING.cream, 0.3, 0.5);
    if (i % 3 === 1) m.egg(bx, by, bz + 0.3, 0.5, 0.7, 0.3, WING.gold, 0.8);
  }
  for (let i = 0; i < 13; i++) {
    const root = along(i / 12);
    const [ax, ay, az] = at(root[0], root[1], root[2] + 0.6), [bx, by, bz] = at(root[0] - 0.4, root[1] + 3, root[2]);
    m.limb(ax, ay, az, bx, by, bz, 1.1, WING.white, 0.4, 0.7);
  }
  for (let i = 0; i < arm.length - 1; i++) {
    const [ax, ay, az] = at(...arm[i]), [bx, by, bz] = at(...arm[i + 1]);
    m.limb(ax, ay, az + 0.8, bx, by, bz + 0.8, 0.85, WING.bone, 0.5, 0.7);
  }
}

function foldedWing(m, side) {
  for (let i = 0; i < 9; i++) {
    const f = i / 8, x = 16 + side * (3.2 + f * 2.4), y = 18.4 + f * 1.4;
    m.limb(x, y, 10.6 - f * 0.6, 16 + side * (2.6 + f * 1.6), 29.4 + f * 2.6, 4 - f, 1.25 - f * 0.3,
      i % 3 ? WING.white : WING.cream, 0.3, 0.5);
    if (i % 3 === 1) m.egg(16 + side * (2.6 + f * 1.6), 30 + f * 2.6, 4.4 - f, 0.5, 0.8, 0.3, WING.gold, 0.8);
  }
  m.limb(16 + side * 3, 18.2, 11.4, 16 + side * 5.6, 22.6, 10.8, 0.9, WING.bone, 0.5, 0.7);
}

function angel(m, o = {}) {
  const kneel = Boolean(o.kneel);
  if (kneel) {
    m.egg(16, 22.4, 1, 8.8, 7.2, 0.8, '#efe5cc');
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.1 + 0.8 * i / 10), x = 16 + Math.cos(a) * 8.2, y = 22.4 + Math.sin(a) * 6.6;
      m.limb(16, 21, 2.4, x, y, 1.2, 0.8, i % 2 ? '#faf5e8' : '#e9dcbc', 0, 1.3);
    }
    foldedWing(m, -1);
    foldedWing(m, 1);
  } else {
    wing(m, -1, o.flap || 0);
    wing(m, 1, o.flap || 0);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.18 + 0.64 * i / 8), x = 16 + Math.cos(a) * 5.4, y = 22 + Math.sin(a) * 6.6;
      m.limb(16, 20.4, 3.6, x, y, 1.8, 0.8, i % 2 ? '#faf5e8' : '#e9dcbc', 0, 1.2);
      if (i % 2 === 0) {
        m.limb(x, y, 1.8, x + Math.cos(a) * 0.6, y + 1.6, 1.4, 0.24, TEMPLE.gold, 0.8);
        m.egg(x + Math.cos(a) * 0.7, y + 2.3, 1.3, 0.5, 0.8, 0.4, '#c98a1b', 0.8);
      }
    }
    m.limb(16, 20.6, 4.8, 16, 28.4, 2.6, 0.8, '#c9a227', 0.8, 0.5);
  }
  vTorso(m, '#d9a521', '#f5d77a');
  m.limb(12.4, 21.6, 6.8, 19.6, 21.6, 6.8, 0.5, '#b8860b', 0.8);
  const [lx, ly, rx, ry] = kneel ? [15, 12.6, 17, 12.6] : [11.6, 13.8, 21, 12.8];
  for (const [sx, hx, hy] of [[10.6, lx, ly], [21.4, rx, ry]]) {
    m.limb(sx, 17.2, 7.6, hx, hy + 1.2, 8.6, 1.4, '#e9dcbc', 0, 1.1);
    m.limb(hx, hy + 2.4, 8.8, hx, hy + 0.8, 9, 1.25, '#d9a521', 0.9);
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      m.limb(16 + side * 4.4, 16.2 + k * 1.1, 9 - k * 0.4, 16 + side * 7, 17 + k * 1.2, 8.4 - k * 0.4, 0.9 - k * 0.15,
        k % 2 ? '#b8860b' : '#e0b43a', 1, 0.5);
    }
  }
  if (kneel) {
    m.limb(13, 10.4, 9.6, 19, 10.4, 9.6, 0.65, '#d9a521', 1, 0.45);
    for (const [a, b] of [[0.3, 1.3], [1.9, 2.9], [3.5, 4.5], [5.1, 6.1]]) {
      m.limb(16 + Math.cos(a) * 2.2, 10.4 + Math.sin(a) * 2.2, 9.8, 16 + Math.cos(b) * 2.2, 10.4 + Math.sin(b) * 2.2,
        9.8, 0.36, '#b91c1c', 0.9);
    }
    m.limb(16, 10.4, 9.8, 16, 12.8, 10.6, 0.55, '#c9a227', 0.9);
    m.ball(16, 13.4, 11.2, 0.8, '#d9a521', 1);
  } else if (o.armed) {
    m.limb(rx, ry + 1, 10, rx, ry - 0.4, 10, 0.55, '#c9a227', 0.9);
    m.limb(rx - 2.8, ry - 0.6, 10.2, rx + 2.8, ry - 0.6, 10.2, 0.6, '#d9a521', 1, 0.45);
    m.ball(rx, ry - 0.6, 10.6, 0.8, '#fbbf24', 1);
    for (const [a, b] of [[0.3, 1.3], [1.9, 2.9], [3.5, 4.5], [5.1, 6.1]]) {
      m.limb(rx + Math.cos(a) * 2.2, ry - 0.6 + Math.sin(a) * 2.2, 10.4, rx + Math.cos(b) * 2.2,
        ry - 0.6 + Math.sin(b) * 2.2, 10.4, 0.36, '#b91c1c', 0.9);
    }
    m.limb(rx, ry - 1.4, 10.4, rx, ry - 13.6, 10.8, 1, '#dc2626', 1, 0.5);
    m.limb(rx, ry - 1.4, 11.2, rx, ry - 12.8, 11.4, 0.32, '#fecaca', 1, 0.15);
    m.limb(rx, ry - 13.4, 10.8, rx, ry - 15, 10.8, 0.5, '#b91c1c', 1, 0.1);
    m.limb(rx - 1.6, ry - 9.6, 10.6, rx + 1.6, ry - 9.6, 10.6, 0.32, '#ef4444', 1);
    m.ball(rx, ry + 2.2, 10.2, 0.75, '#d9a521', 1);
  }
  m.ball(lx, ly, 9.6, 1.4, '#d9a521', 1);
  m.ball(rx, ry, 9.6, 1.4, '#d9a521', 1);
  const bow = kneel ? 1.2 : 0;
  m.egg(16, 17.6 - bow, 11.2 - bow, 3.6, 4, 3.4, '#e0b43a', 1);
  m.egg(16, 14.6 - bow, 11.4 - bow, 1.9, 1.1, 1.6, '#b8860b', 0.8);
  m.egg(16, 14.3 - bow, 12.2 - bow, 1.2, 0.5, 0.6, '#3b2a1a');
  m.limb(16, 13.8 - bow, 14.4 - bow, 16, 21.4 - bow, 14 - bow, 0.6, '#f5d77a', 1, 0.3);
  for (const side of [-1, 1]) {
    m.limb(16 + side * 3, 17.4 - bow, 13 - bow, 16 + side * 4.6, 20.6 - bow, 12.6 - bow, 0.5, '#f8e7a8', 1, 0.2);
  }
}

const MONK = { robe: '#d97706', deep: '#b45309', sash: '#facc15', wrap: '#a8a29e', staff: '#1f2937', cap: '#9ca3af' };

function monk(m, strike = false) {
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.2 + 0.6 * i / 6), x = 16 + Math.cos(a) * 4.6, y = 22.6 + Math.sin(a) * 4.6;
    m.limb(16, 21.4, 4, x, y, 2.4, 0.9, i % 2 ? MONK.robe : MONK.deep, 0, 1.2);
  }
  vTorso(m, MONK.robe, MONK.deep);
  m.limb(16.4, 17, 7.8, 21.6, 17, 7.6, 2.05, SKIN, 0.3);
  for (const [x, y] of [[20.4, 16.4], [21.4, 17.6]]) m.egg(x, y, 9.7, 0.8, 0.45, 0.25, '#7c4a2a');
  m.limb(11, 16.4, 9.2, 19.6, 22.2, 7.2, 1, MONK.deep, 0, 0.8);
  m.limb(11.8, 22.4, 7.2, 20.2, 22.4, 7.2, 1, MONK.sash, 0.4);
  m.limb(13, 22.8, 7, 12.4, 26.6, 4.6, 0.7, MONK.sash, 0.3, 0.45);
  const [lx, ly, rx, ry] = strike ? [21, 14.6, 21.3, 6.8] : [21.2, 12.4, 21.6, 19.4];
  m.limb(10.6, 17.2, 7.8, lx, ly + 1.4, 8.8, 1.6, MONK.robe, 0, 1.2);
  m.limb(21.4, 17.2, 7.8, rx, ry + 1.4, 8.8, 1.45, SKIN, 0, 1.15);
  for (const [hx, hy, ex] of [[lx, ly, 10.6], [rx, ry, 21.4]]) {
    for (let k = 0; k < 3; k++) {
      const f = 0.45 + k * 0.17, x = ex + (hx - ex) * f, y = 17.2 + (hy + 1.4 - 17.2) * f;
      m.limb(x - 1.2, y + 0.3, 9.4, x + 1.2, y - 0.3, 9.4, 0.4, MONK.wrap, 0.2);
    }
  }
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (1.1 + 0.8 * i / 12), x = 16 + Math.cos(a) * 4.2, y = 18.4 + Math.sin(a) * 3.2;
    m.egg(x, y, 9.8, i % 4 === 0 ? 0.85 : 0.65, i % 4 === 0 ? 0.75 : 0.6, 0.5, i % 4 === 0 ? '#c9a227' : '#7c4a2a', 0.8);
  }
  if (!strike) {
    m.limb(21.6, 23, 9.6, 21, 3.4, 10.6, 0.7, MONK.staff, 0.6);
    m.limb(21.6, 23, 9.6, 21.55, 21.4, 9.7, 0.78, MONK.cap, 1);
    m.limb(21.05, 5, 10.5, 21, 3.4, 10.6, 0.78, MONK.cap, 1);
    for (const y of [14.8, 15.8, 9.8, 10.8]) {
      const x = 21.55 - (23 - y) * 0.03;
      m.limb(x, y + 0.25, 10.3, x, y - 0.25, 10.3, 0.78, '#44403c', 0.3);
    }
  }
  m.ball(lx, ly, 9.8, 1.4, SKIN);
  m.ball(rx, ry, 9.8, 1.4, SKIN);
  const lean = strike ? 1 : 0;
  m.egg(16 + lean * 0.6, 17.4 - lean, 11, 3.5, 3.8, 3.4, SKIN, 0.6);
  m.limb(16 + lean * 0.6, 15 - lean, 11.6, 16 + lean * 0.6, 12.4 - lean, 10.2, 1.9, '#3b2414', 0, 1.1);
  for (const side of [-1, 1]) {
    m.limb(16 + lean * 0.6 + side * 2.6, 16.4 - lean, 11.4, 16 + lean * 0.6 + side * 1.2, 13.6 - lean, 10.8, 0.7, '#3b2414');
  }
  for (const [x, y] of [[16, 15.6], [15.2, 16.4], [16.8, 16.4]]) m.ball(x + lean * 0.6, y - lean, 14.2, 0.32, '#3b2414');
}

const INQ = { robe: '#f8f6f0', fold: '#ddd6c6', gold: '#d9a521', bright: '#f5d77a', steel: '#cbd5e1', iron: '#94a3b8' };

function inquisitor(m) {
  gown(m, { dress: INQ.robe, fold: INQ.fold, trim: INQ.gold, spread: 7.2 });
  m.limb(16, 21, 4.6, 16, 25.6, 3.4, 1.2, INQ.robe, 0, 0.9);
  m.limb(15, 21.4, 5, 15, 25.4, 3.6, 0.3, INQ.gold, 1);
  m.limb(17, 21.4, 5, 17, 25.4, 3.6, 0.3, INQ.gold, 1);
  vTorso(m, INQ.steel, INQ.iron);
  m.limb(12.8, 16.4, 9.4, 16, 21.6, 8.4, 0.4, INQ.gold, 1);
  m.limb(19.2, 16.4, 9.4, 16, 21.6, 8.4, 0.4, INQ.gold, 1);
  const [lx, ly, rx, ry] = [12, 14.8, 20.6, 12.2];
  for (const [sx, hx, hy] of [[10.6, lx, ly], [21.4, rx, ry]]) {
    m.limb(sx, 17.2, 7.6, hx, hy + 1.4, 8.6, 1.4, INQ.robe, 0, 1.5);
    m.limb(hx, hy + 2.6, 8.8, hx, hy + 1, 9, 1.3, INQ.iron, 0.9);
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      m.limb(16 + side * 4.4, 16.2 + k * 1.2, 9 - k * 0.4, 16 + side * 6.9, 17 + k * 1.3, 8.4 - k * 0.4, 0.85 - k * 0.15,
        k ? INQ.gold : INQ.bright, 1, 0.5);
    }
  }
  m.limb(rx, ry + 2.2, 10, rx, ry - 6.6, 10.6, 0.55, INQ.gold, 1, 0.48);
  m.limb(rx, ry - 2, 10.3, rx, ry - 3.2, 10.4, 0.7, '#b8860b', 1);
  const hx = rx, hy = ry - 9.2;
  for (const [dx, dy, long] of [[0, -1, 3.8], [1, 0, 3.2], [-1, 0, 3.2], [0, 1, 2.6]]) {
    m.limb(hx + dx * 1.1, hy + dy * 1.1, 11, hx + dx * long, hy + dy * long, 11, 0.55, INQ.gold, 1, 0.2);
  }
  for (const [dx, dy] of [[0.7, -0.7], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) {
    m.limb(hx + dx * 1.2, hy + dy * 1.2, 11, hx + dx * 2.3, hy + dy * 2.3, 11, 0.32, INQ.bright, 1, 0.12);
  }
  m.ball(hx, hy, 11.4, 1.3, '#fff3c4', 1);
  m.ball(hx - 0.3, hy - 0.3, 12.4, 0.7, '#fffdf5', 1);
  m.ball(lx, ly, 9.6, 1.4, INQ.iron, 0.9);
  m.ball(rx, ry, 9.6, 1.4, INQ.iron, 0.9);
  m.egg(16, 18, 11, 4.2, 4.8, 3.6, INQ.robe);
  m.limb(16, 20, 12.2, 16, 23.4, 10.4, 1.4, INQ.fold, 0, 0.6);
  m.egg(16, 14.6, 11.8, 2.4, 1.5, 1.8, INQ.gold, 1);
  m.limb(14.8, 14.4, 13.2, 17.2, 14.4, 13.2, 0.26, '#7c5a10');
  m.limb(16, 13.6, 14.6, 16, 21.6, 14.2, 0.5, INQ.gold, 1, 0.3);
}

function gown(m, o) {
  const spread = o.spread || 6.4, wide = spread * 0.98, long = spread * 0.72 + 0.4, cy = 20.6;
  m.egg(16, cy + 0.6, 2.4, wide, long, 2.2, o.dress, 0.2);
  m.egg(16, cy - 0.4, 3.8, wide * 0.72, long * 0.7, 1.6, o.dress, 0.25);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.2 + 0.6 * i / 6), sway = Math.sin(i * 1.7) * 0.3;
    const x = 16 + Math.cos(a) * (wide - 1.1) + sway, y = cy + 0.6 + Math.sin(a) * (long - 1.1);
    m.limb(16 + Math.cos(a) * 1.8, cy - 0.2 + Math.sin(a) * 1.8, 4.2, x, y, 3, 0.45, i % 2 ? o.fold : o.dress, 0.15, 0.9);
  }
  const hem = [];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI * (0.06 + 0.88 * i / 16), ripple = 0.25 * Math.sin(i * 1.9);
    hem.push([16 + Math.cos(a) * (wide + ripple), cy + 0.6 + Math.sin(a) * (long + ripple)]);
  }
  for (let i = 0; i < hem.length - 1; i++) {
    m.limb(hem[i][0], hem[i][1], 1.6, hem[i + 1][0], hem[i + 1][1], 1.6, 0.55, o.fold, 0.1);
    if (o.trim) m.limb(hem[i][0], hem[i][1], 2.1, hem[i + 1][0], hem[i + 1][1], 2.1, 0.24, o.trim, 0.8);
  }
}

function lady(m, o) {
  gown(m, o);
  m.limb(11.8, 17, 7.2, 20.2, 17, 7.2, 1.7, o.top, 0.2);
  m.limb(16, 17.2, 7, 16, 21.6, 5.8, 3.4, o.top, 0.2, 2.1);
  if (o.belt) m.limb(13.4, 21, 6.6, 18.6, 21, 6.6, 0.5, o.belt, 0.8);
  const [lx, ly, lz, rx, ry, rz] = o.hands;
  for (const [sx, hx, hy, hz] of [[11.8, lx, ly, lz], [20.2, rx, ry, rz]]) {
    if (o.bent) arm(m, sx, hx, hy, hz, o);
    else m.limb(sx, 17.2, 7.6, hx, hy + 1, hz - 0.6, 1.05, o.sleeve, 0.1, o.wide || 1.1);
  }
  if (o.weapon) o.weapon(m);
  m.ball(lx, ly, lz, 1.05, SKIN);
  m.ball(rx, ry, rz, 1.05, SKIN);
  m.egg(16, 15.2, 11.2, 2.1, 1.5, 1.6, SKIN);
  m.egg(16, 17.4, 11.6, 3.3, 3.5, 3.1, o.hair);
  for (let k = -3; k <= 3; k++) {
    m.limb(16 + k * 0.6, 16.6 + Math.abs(k) * 0.3, 13.8 - Math.abs(k) * 0.4, 16 + k * 0.85, 22.4 + Math.abs(k) * 0.3,
      9.4, 0.62, k % 2 ? o.hair : o.shade, 0.3, 0.4);
  }
  m.limb(16, 15.2, 14.6, 16, 18.4, 14.8, 0.3, o.shade);
  if (o.bun) m.egg(16, 19.2, 14.8, 1.7, 1.5, 1.4, o.hair, 0.3);
  if (o.head) o.head(m);
}

function arm(m, sx, hx, hy, hz, o) {
  const side = Math.sign(sx - 16), sy = 17.2, sz = 7.6, reach = Math.hypot(hx - sx, hy - sy);
  const bend = Math.max(0.7, 1.8 - reach * 0.12), ex = (sx + hx) / 2 + side * bend, ey = (sy + hy) / 2 + bend * 0.4;
  const ez = (sz + hz) / 2 - 0.3, wx = ex + (hx - ex) * 0.8, wy = ey + (hy + 0.6 - ey) * 0.8, wz = ez + (hz - ez) * 0.8;
  m.ball(sx, sy, sz + 0.2, 1.2, o.sleeve, 0.1);
  m.limb(sx, sy, sz, ex, ey, ez, 1.1, o.sleeve, 0.1, 0.85);
  m.ball(ex, ey, ez, 0.86, o.sleeve, 0.1);
  m.limb(ex, ey, ez, wx, wy, wz, 0.8, o.sleeve, 0.1, 0.58);
  const cuff = (o.wide || 1.1) * 0.62, bx = ex + (hx - ex) * 0.66, by = ey + (hy + 0.6 - ey) * 0.66;
  m.limb(bx, by, wz - 0.2, wx, wy, wz, 0.6, o.sleeve, 0.15, cuff);
  m.limb(wx, wy, wz + 0.2, hx, hy + 0.4, hz - 0.3, 0.42, SKIN, 0.1, 0.55);
}

function sorceress(m) {
  lady(m, {
    dress: '#8f6fd1', fold: '#6d4fb0', top: '#a58ae0', sleeve: '#9a7fdb', wide: 1.6, belt: '#e2c27a', bent: true,
    hair: '#e6c36a', shade: '#c39a40', trim: '#f0d58a', hands: [10.6, 18.4, 8, 20.6, 10.2, 13],
    weapon: (q) => {
      q.ball(20.6, 8.8, 14.4, 1, '#ede9fe', 1);
      q.ball(20.4, 8.6, 15.2, 0.5, '#ffffff', 1);
    },
  });
}

const LUTE = { wood: '#b8864b', dark: '#7a5230', face: '#d6a866', string: '#efe6d2' };

function minstrel(m, strum = false) {
  lady(m, {
    dress: '#3a5d7d', fold: '#2b465f', top: '#2f5f80', sleeve: '#2f5f80', hair: '#b8622f', shade: '#8a4420',
    bun: true, trim: '#a3c4d8', bent: true,
    hands: strum ? [13.8, 11.2, 10.2, 18.6, 13, 10.6] : [13.8, 11.2, 10.2, 21.2, 15.8, 9.8],
    weapon: (q) => {
      q.egg(19.6, 14.4, 9.2, 2.8, 3, 1.3, LUTE.wood, 0.6);
      q.egg(19.4, 14.1, 10.2, 2.1, 2.3, 0.5, LUTE.face, 0.4);
      q.ball(18.9, 13.4, 10.6, 0.7, '#3b2414');
      q.limb(17.8, 12.6, 10.4, 13.6, 10.2, 10.8, 0.55, LUTE.dark, 0.4, 0.45);
      q.limb(13.6, 10.2, 10.8, 12.4, 9.4, 11, 0.62, LUTE.wood, 0.5, 0.5);
      for (const off of [-0.3, 0.3]) {
        q.limb(20.1 + off, 15.6 + off, 10.7, 13.8 + off, 10.6 - off, 11.1, 0.1, LUTE.string, 1);
      }
      q.limb(13, 21.4, 7.4, 21.4, 13, 9, 0.35, '#5c3d22');
    },
  });
  m.limb(11.4, 16.4, 8.4, 20.6, 16.4, 8.4, 1.1, '#26465f', 0.2);
}

const BOOK = { cover: '#4a2410', edge: '#2a1408', page: '#f3ead6', leaf: '#e8dcc0', spine: '#2a1408', ink: '#9a8a70' };

function enchantress(m, pose = '') {
  const hands = pose === 'beam' ? [14.5, 10.4, 10.4, 17.5, 10.4, 10.4] : pose === 'cast' ? [11.6, 12.8, 8.2, 20.4, 10.2, 10.6]
    : pose === 'draw' ? [11.6, 12.8, 8.2, 14, 12.2, 10.8] : [11.6, 12.8, 8.2, 20.4, 16.4, 8.6];
  lady(m, {
    dress: '#2a3350', fold: '#1c2336', top: '#efe9dc', sleeve: '#46557a', hair: '#1c1a22', shade: '#3a3646', bun: true,
    trim: '#5b6b8f', belt: '#4b5563', hands, bent: true,
    weapon: (q) => {
      if (pose === 'beam') {
        q.sheet([[8.4, 16.6], [11.6, 16.2], [11.9, 20.6], [8.7, 21]], 6.6, BOOK.cover);
        q.sheet([[8.8, 16.8], [11.4, 16.5], [11.6, 20.3], [9, 20.6]], 6.9, BOOK.edge);
        q.limb(8.5, 16.7, 6.8, 8.8, 20.9, 6.8, 0.3, BOOK.spine, 0.3);
        for (const [x, y] of [[8.4, 16.6], [11.6, 16.2], [11.9, 20.6], [8.7, 21]]) q.ball(x, y, 6.9, 0.4, '#d9a521', 1);
        q.limb(10, 16.5, 7, 10.2, 21, 7, 0.14, '#b91c1c', 0.4);
        q.ball(16, 8.6, 11.2, 0.9, '#e0f7ff', 1);
        return;
      }
      q.sheet([[8.2, 9.9], [15, 9.9], [15.2, 15.3], [8, 15.3]], 9.3, BOOK.cover);
      q.sheet([[8.5, 10.2], [14.7, 10.2], [14.9, 15], [8.3, 15]], 9.6, BOOK.edge);
      q.sheet([[8.7, 10.3], [11.5, 10.7], [11.5, 14.8], [8.6, 14.6]], 10.1, BOOK.page);
      q.sheet([[11.7, 10.7], [14.5, 10.3], [14.6, 14.6], [11.7, 14.8]], 10.1, BOOK.leaf);
      q.limb(11.6, 10.4, 10.2, 11.6, 15, 10.2, 0.2, BOOK.spine, 0.3);
      for (const [x, y] of [[8.2, 9.9], [15, 9.9], [15.2, 15.3], [8, 15.3]]) q.ball(x, y, 9.6, 0.45, '#d9a521', 1);
      for (const y of [11.4, 12.1, 12.8, 13.5]) {
        q.limb(9.1, y, 10.3, 11.1, y + 0.2, 10.3, 0.08, BOOK.ink);
        q.limb(12.1, y + 0.2, 10.3, 14.1, y, 10.3, 0.08, BOOK.ink);
      }
      q.limb(13.2, 10.6, 10.4, 13.4, 16.4, 9.2, 0.16, '#b91c1c', 0.4);
      if (pose) {
        const [x, y, z] = pose === 'cast' ? [20.4, 8.6, 11.6] : [14, 10.9, 11.6];
        q.ball(x, y, z, 1.1, '#38bdf8', 1);
        q.ball(x - 0.3, y - 0.3, z + 0.8, 0.5, '#e0f7ff', 1);
      }
    },
  });
}

const FEATHER = { white: '#f5f3ee', tip: '#1f1b1a', shaft: '#8a8070' };

function shamaness(m, beat = false) {
  lady(m, {
    dress: '#4a3426', fold: '#36261b', top: '#3a2a20', sleeve: '#c9a882', hair: '#6b4a2f', shade: '#4a311d', spread: 6,
    hands: beat ? [11, 13.6, 9.8, 14.4, 12.8, 10.6] : [11, 13.6, 9.8, 21, 12.6, 10],
    weapon: (q) => {
      q.egg(10.8, 13.2, 9.2, 3.4, 3.4, 1, '#7c2d12', 0.5);
      q.egg(10.8, 13.2, 9.9, 2.9, 2.9, 0.5, '#e2d2b0', 0.2);
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5, x = 10.8 + Math.cos(a) * 3.1, y = 13.2 + Math.sin(a) * 3.1;
        q.limb(x, y, 10, 10.8 + Math.cos(a) * 2.5, 13.2 + Math.sin(a) * 2.5, 10.1, 0.14, '#1f1410');
      }
      for (const a of [2.4, 3.3, 4.1]) {
        const x = 10.8 + Math.cos(a) * 3.4, y = 13.2 + Math.sin(a) * 3.4;
        q.limb(x, y, 9, x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2 + 0.8, 8, 0.32, FEATHER.white, 0.2, 0.12);
        q.limb(x + Math.cos(a) * 1.6, y + Math.sin(a) * 1.6 + 0.6, 8.3, x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2 + 0.8,
          8, 0.3, FEATHER.tip, 0.2, 0.1);
      }
      const [hx, hy, tx, ty] = beat ? [14.4, 12.8, 11.6, 12.4] : [21, 12.6, 20.4, 7.6];
      q.limb(hx, hy + 0.8, 10.6, tx, ty, 11.2, 0.42, '#6b4423', 0.3, 0.55);
      q.ball(tx, ty, 11.4, 0.8, '#8a5a2e', 0.3);
      for (const [dx, dy] of [[-0.8, 0.6], [0.8, 0.4], [0, -0.8]]) q.ball(tx + dx, ty + dy, 11.6, 0.42, '#e0b43a', 1);
    },
    head: (q) => {
      for (let i = 0; i < 11; i++) {
        const a = Math.PI * (0.18 + 0.64 * i / 10), long = 3.6 + (i % 3) * 0.4;
        const bx = 16 + Math.cos(a) * 3.2, by = 17.6 + Math.sin(a) * 3.2, ex = 16 + Math.cos(a) * (3.2 + long);
        const ey = 17.6 + Math.sin(a) * (3.2 + long), drop = 4.6;
        q.limb(bx, by, 14.2, ex, ey, 14.2 - drop, 0.75, FEATHER.white, 0.2, 0.4);
        q.limb(bx + (ex - bx) * 0.68, by + (ey - by) * 0.68, 14.2 - drop * 0.68, ex, ey, 14.2 - drop, 0.62, FEATHER.tip,
          0.2, 0.3);
        q.limb(bx, by, 14.6, ex, ey, 14.6 - drop, 0.08, FEATHER.shaft);
      }
      for (let i = 0; i < 14; i++) {
        const a = Math.PI * (1.05 + 0.9 * i / 13);
        const bead = ['#dc2626', '#2563eb', '#f5f3ee', '#f59e0b'][i % 4];
        q.ball(16 + Math.cos(a) * 3.2, 17.4 + Math.sin(a) * 3.3, 14.4, 0.42, bead);
      }
    },
  });
  for (const [x, y] of [[11.6, 18], [13, 20.4], [16, 21.4], [19, 20.4], [20.4, 18]]) {
    m.egg(x, y, 7.8, 1.9, 1.6, 1.4, '#d6c7ad', 0.1);
  }
}

const HYDRO = { dress: '#3fa9d6', fold: '#2382b0', top: '#6cc6ea', sleeve: '#a9e2f5', veil: '#b6e7f7', mist: '#86d2ee',
  hem: '#e6f8fd',
  hair: '#7a4a28', shade: '#54301a', trim: '#ffffff', drop: '#7dd3fc', quiver: '#1b6f96', strap: '#d6eef7' };
const DRAW = { pull: [16.6, 15.4, 11.4], loose: [17.6, 12.8, 11.8], grip: [15.4, 8.8, 12.2] };

function hydromancer(m, pose = '') {
  const c = HYDRO, [rx, ry, rz] = pose === 'loose' ? DRAW.loose : DRAW.pull, [lx, ly, lz] = DRAW.grip;
  m.limb(19.4, 15.8, 8.8, 13, 23.4, 9.6, 0.32, c.strap);
  m.egg(13.4, 23.2, 9.4, 1.5, 3.4, 1.2, c.quiver, 0.4);
  for (const [x, y] of [[12.8, 20.4], [13.9, 20.2], [13.3, 19.6]]) {
    m.ball(x, y, 10.8, 0.62, c.drop, 1);
    m.ball(x - 0.2, y - 0.2, 11.3, 0.24, '#ffffff', 1);
  }
  lady(m, {
    dress: c.dress, fold: c.fold, top: c.top, sleeve: c.sleeve, wide: 1.3, bent: true, hair: c.hair, shade: c.shade,
    trim: c.trim, belt: c.hem, spread: 6.2, hands: [lx, ly, lz, rx, ry, rz],
    head: (q) => {
      for (let k = -3; k <= 3; k++) {
        const sway = Math.sin(k * 1.7) * 0.6;
        q.limb(16 + k * 0.85, 18.6 + Math.abs(k) * 0.15, 14.6 - Math.abs(k) * 0.3, 16 + k * 1.7 + sway,
          26.4 + Math.abs(k) * 0.3, 7.2, 0.8, k % 2 ? c.veil : c.mist, 0.5, 0.35);
      }
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (1.12 + 0.76 * i / 8);
        q.ball(16 + Math.cos(a) * 3.3, 17.4 + Math.sin(a) * 3.2, 14.2, 0.32, i % 2 ? c.drop : '#ffffff', 1);
      }
      q.ball(16, 14, 14.6, 0.55, c.drop, 1);
      q.ball(15.8, 13.8, 15.1, 0.22, '#ffffff', 1);
    },
  });
  for (const [x, y, z, r] of [[9.6, 17.6, 9.6, 0.42], [22.6, 19.2, 8.8, 0.36], [11.2, 24.6, 4.6, 0.4],
    [21.2, 25.4, 4.2, 0.46], [8.8, 21.8, 5.4, 0.3], [23.4, 15.4, 9.4, 0.3]]) {
    m.ball(x, y, z, r, c.drop, 1);
    m.ball(x - r * 0.3, y - r * 0.3, z + r * 0.7, r * 0.35, '#ffffff', 1);
  }
}

const KRAKEN = { skin: '#4b7493', light: '#86afcb', deep: '#2b4a63', web: '#3a6180', sucker: '#f1e2d2', ring: '#c9a08f',
  spot: '#33566f', eye: '#f2c94c', pupil: '#120d08', glint: '#ffffff' };
const ARMS = [
  { a: -2.0, long: 11.5, bend: -0.6, wave: 1.6, phase: 0, curl: 1.5, thick: 1.9 },
  { a: -2.75, long: 12.5, bend: 0.5, wave: 1.8, phase: 1.4, curl: -1.5, thick: 2 },
  { a: 2.75, long: 12, bend: -0.4, wave: 1.6, phase: 2.6, curl: 1.6, thick: 2 },
  { a: 2.15, long: 11, bend: 0.4, wave: 1.5, phase: 4, curl: -1.4, thick: 1.9 },
];

function octoArm(m, o, side, from, z) {
  const c = KRAKEN, steps = 30, points = [];
  let heading = side > 0 ? o.a : Math.PI - o.a, x = from[0], y = from[1];
  for (let k = 0; k <= steps; k++) {
    const f = k / steps, tip = Math.max(0, (f - 0.6) / 0.4), step = o.long / steps * (1.3 - 0.75 * f);
    points.push([x, y, z - f * 2.6, o.thick * Math.pow(1 - f, 0.85) + 0.18]);
    heading += side * (o.bend + o.wave * Math.sin(f * Math.PI * 2 + o.phase) + o.curl * 22 * tip * tip) / steps;
    x += Math.cos(heading) * step;
    y += Math.sin(heading) * step;
  }
  for (let k = 0; k < points.length - 1; k++) {
    const [x0, y0, z0, r0] = points[k], [x1, y1, z1, r1] = points[k + 1];
    m.limb(x0, y0, z0, x1, y1, z1, r0, c.skin, 0.45, r1);
  }
  for (let k = 2; k < points.length - 2; k += 2) {
    const [x0, y0, z0, r0] = points[k];
    m.ball(x0, y0, z0 + r0 * 0.8, r0 * 0.42, k % 4 ? c.light : c.skin, 0.6);
  }
  for (let k = 4; k < points.length - 1; k += 2) {
    const [x0, y0, z0, r0] = points[k], [x1, y1] = points[k + 1], out = Math.atan2(y1 - y0, x1 - x0) + side * Math.PI / 2;
    const sx = x0 + Math.cos(out) * r0 * 0.68, sy = y0 + Math.sin(out) * r0 * 0.68, size = Math.max(0.2, r0 * 0.36);
    m.ball(sx, sy, z0 + r0 * 0.45, size, c.sucker, 0.6);
    m.ball(sx, sy, z0 + r0 * 0.45 + size * 0.55, size * 0.45, c.ring, 0.2);
  }
}

function krakenEyes(m, y, z) {
  const c = KRAKEN;
  for (const side of [-1, 1]) {
    const x = 16 + side * 3.1;
    m.egg(x, y, z, 1.6, 1.3, 1.2, c.light, 0.3);
    m.egg(x, y - 0.1, z + 0.8, 1.15, 0.95, 0.7, c.eye, 0.9);
    m.limb(x - 0.6, y - 0.1, z + 1.55, x + 0.6, y - 0.1, z + 1.55, 0.24, c.pupil);
    m.ball(x - side * 0.35, y - 0.45, z + 1.75, 0.22, c.glint, 1);
  }
}

function mantle(m, y, z, ry) {
  const c = KRAKEN;
  m.egg(16, y, z, 4.3, ry, 4.2, c.skin, 0.45);
  m.egg(16, y + 0.8, z + 2.2, 2.6, ry * 0.62, 2.6, c.light, 0.55);
  for (const [dx, dy, r] of [[-2.2, 0.6, 0.55], [1.9, -0.8, 0.5], [0.4, 2.6, 0.6], [-1.2, -2.2, 0.42], [2.4, 2.2, 0.45],
    [-2.6, 2.8, 0.4]]) {
    m.egg(16 + dx, y + dy, z + 3.6, r, r * 1.2, 0.4, c.spot);
  }
}

export const KRAKEN_REACH = { lengths: [9, 15, 21, 27], unit: 1.08 * 1.3 * 1.25 };

function lash(m, side, long) {
  const c = KRAKEN, from = [16 + side * 1.4, 15.6], to = [16 + side * 0.6, 15.6 - long], points = [], steps = 34;
  const bow = side * Math.min(2.4, long * 0.12);
  for (let k = 0; k <= steps; k++) {
    const f = k / steps, sway = Math.sin(f * Math.PI) * bow, hook = Math.max(0, (f - 0.82) / 0.18);
    const x = from[0] + (to[0] - from[0]) * f + sway - side * hook * hook * 1.6;
    const y = from[1] + (to[1] - from[1]) * f + hook * hook * 1.2;
    points.push([x, y, 6.2 - f * 1.6, 1.9 * Math.pow(1 - f, 0.8) + 0.2]);
  }
  for (let k = 0; k < points.length - 1; k++) {
    const [x0, y0, z0, r0] = points[k], [x1, y1, z1, r1] = points[k + 1];
    m.limb(x0, y0, z0, x1, y1, z1, r0, c.skin, 0.45, r1);
  }
  for (let k = 2; k < points.length - 2; k += 2) {
    const [x0, y0, z0, r0] = points[k];
    m.ball(x0, y0, z0 + r0 * 0.8, r0 * 0.42, k % 4 ? c.light : c.skin, 0.6);
  }
  for (let k = 4; k < points.length - 1; k += 2) {
    const [x0, y0, z0, r0] = points[k], [x1, y1] = points[k + 1], out = Math.atan2(y1 - y0, x1 - x0) - side * Math.PI / 2;
    const sx = x0 + Math.cos(out) * r0 * 0.68, sy = y0 + Math.sin(out) * r0 * 0.68, size = Math.max(0.2, r0 * 0.36);
    m.ball(sx, sy, z0 + r0 * 0.45, size, c.sucker, 0.6);
    m.ball(sx, sy, z0 + r0 * 0.45 + size * 0.55, size * 0.45, c.ring, 0.2);
  }
}

function kraken(m, reach = '', long = 0) {
  const c = KRAKEN;
  m.egg(16, 15.8, 3.4, 5.4, 4.2, 1.4, c.web, 0.2);
  for (const side of [-1, 1]) {
    ARMS.forEach((o, i) => {
      if (i === 0 && reach === (side > 0 ? 'R' : 'L')) lash(m, side, long);
      else octoArm(m, o, -side, [16 + side * (1.4 + i * 0.4), 15.6 + i * 1.1], 5.4);
    });
  }
  mantle(m, 20.6, 7.8, 5.2);
  m.egg(16, 14.6, 7.6, 3.9, 2.8, 2.4, c.skin, 0.4);
  krakenEyes(m, 14.4, 8.6);
}

function krakenSea(m) {
  const c = KRAKEN;
  for (const side of [-1, 1]) {
    octoArm(m, { a: -2.2, long: 6, bend: 0.4, wave: 0.6, phase: 1, curl: 1, thick: 1.2 }, -side, [16 + side * 3.4, 15], 2.6);
  }
  mantle(m, 19.6, 3.4, 5.2);
  m.egg(16, 14.6, 3.6, 3.8, 2.6, 2, c.skin, 0.4);
  krakenEyes(m, 14.2, 4.4);
}

const FROST_LADY = { dress: '#bfe2f4', fold: '#8fc6e4', top: '#6f9ee6', sleeve: '#d4ecf8', hair: '#3a3466', shade: '#25204a',
  trim: '#ffffff', fur: '#f6f8fb', furShade: '#d5dde8', ice: '#bff0ff', core: '#ffffff', gem: '#7cc8ff' };

function icicle(q, x, y, z, long, r, angle = -Math.PI / 2) {
  const tx = x + Math.cos(angle) * long, ty = y + Math.sin(angle) * long;
  q.limb(x, y, z, tx, ty, z + 0.4, r, FROST_LADY.ice, 1, 0.08);
  q.limb(x - 0.15, y, z + r * 0.5, x + (tx - x) * 0.6, y + (ty - y) * 0.6, z + 0.5, r * 0.35, FROST_LADY.core, 1, 0.05);
}

function cryomancer(m, cast = false) {
  const c = FROST_LADY;
  lady(m, {
    dress: c.dress, fold: c.fold, top: c.top, sleeve: c.sleeve, wide: 1.9, bent: true, hair: c.hair, shade: c.shade,
    trim: c.trim, hands: cast ? [10.6, 15.6, 8.6, 19.6, 10.2, 12] : [10.6, 15.6, 8.6, 20.2, 13.6, 11],
    weapon: (q) => {
      for (const [x, y] of [[14.6, 18.6], [17.4, 18.6], [16, 20]]) q.ball(x, y, 8.4, 0.5, c.gem, 1);
      if (!cast) icicle(q, 20.4, 11.6, 14, 3.8, 0.75);
    },
    head: (q) => {
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (1.25 + 0.5 * i / 4), tall = i === 2 ? 1.9 : i % 2 ? 1.1 : 1.4;
        const x = 16 + Math.cos(a) * 2.6, y = 16.8 + Math.sin(a) * 2.3;
        q.limb(x, y, 14.4, x + Math.cos(a) * tall, y + Math.sin(a) * tall, 15.2, 0.38, c.ice, 1, 0.06);
      }
    },
  });
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * (0.98 + 1.04 * i / 11), x = 16 + Math.cos(a) * 4.6, y = 17.6 + Math.sin(a) * 2.6 + 0.6;
    m.ball(x, y, 9.4 + (i % 2) * 0.3, 1.25 + (i % 3) * 0.12, i % 2 ? c.fur : c.furShade, 0.1);
  }
}

const EARTH_SKIN = '#c98b5e';
const BARE = { skin: EARTH_SKIN, shade: '#a26a43', pants: '#4a4130', pantsDark: '#36301f', foot: '#2b2621',
  hair: '#1c1714', hairLit: '#4a3d34', ink: '#2a1d14' };
const KEEPER = { tunic: '#6e2a1e', fold: '#4e1c14', trim: '#3d6b35', sleeve: '#3a3330', pants: '#2e2926',
  pantsDark: '#221e1c', foot: '#1f1b19', hair: '#15110f', hairLit: '#3a302a' };
const GEO = { robe: '#c9a66b', fold: '#a07d48', cuff: '#8a6a3c', foot: '#4a3a2a', hair: '#e4e2dc', hairShade: '#aaa69e',
  staff: '#5e4428', knot: '#3e2c1a', stone: '#8c8073', stoneLit: '#b0a594' };
const REACH = { rest: [23, 18.2, 21.6, 15.6, 9.4], throw: [23.4, 16.6, 22.2, 12.6, 10.6] };

const EARTH_TALL = { foot: 25.4, k: 1.35 };

function raised(m) {
  const y = (v) => EARTH_TALL.foot + (v - EARTH_TALL.foot) * EARTH_TALL.k;
  return {
    egg: (cx, cy, cz, rx, ry, ...rest) => m.egg(cx, y(cy), cz, rx, ry * EARTH_TALL.k, ...rest),
    ball: (cx, cy, ...rest) => m.ball(cx, y(cy), ...rest),
    limb: (x0, y0, z0, x1, y1, ...rest) => m.limb(x0, y(y0), z0, x1, y(y1), ...rest),
  };
}

function earthLegs(m, c) {
  for (const side of [-1, 1]) {
    m.limb(16 + side * 1.9, 22.2, 4, 16 + side * 2.2, 24.2, 2.2, 1.5, c.pants, 0.15, 1.2);
    m.limb(16 + side * 2.2, 24.2, 2.2, 16 + side * 2.3, 25, 1, 1.15, c.pantsDark, 0.15, 1.05);
    m.egg(16 + side * 2.3, 25.4, 0.6, 1.05, 0.7, 0.6, c.foot, 0.2);
  }
}

function earthBack(m, top) {
  m.limb(16, 18.6, 8.6, 16, 23, 5.4, 2.6, top, 0.15, 1.9);
  for (const s of [-1, 1]) {
    m.limb(16 + s * 0.6, 18.6, 9.4, 16 + s * 4.4, 19.4, 8.4, 1.35, top, 0.2, 1.05);
    m.limb(16 + s * 4, 19.8, 7.8, 16 + s * 1.9, 23.2, 5.2, 1.7, top, 0.15, 0.9);
    m.egg(16 + s * 2.4, 20.4, 8.4, 1.7, 1.9, 0.9, top, 0.2);
  }
}

function earthArm(m, color, hand, sx, ex, ey, ez, wx, wy, wz) {
  m.limb(sx, 19.8, 7.9, ex, ey, ez, 1.1, color, 0.2, 0.9);
  m.limb(ex, ey, ez, wx, wy, wz, 0.95, color, 0.2, 0.7);
  m.egg(wx, wy, wz + 0.1, 0.95, 1.05, 0.8, hand, 0.25);
  for (const k of [-0.5, 0.5]) m.ball(wx + k * 0.7, wy - 0.7, wz + 0.4, 0.45, hand, 0.3);
}

function earthArms(m, color, hand, pose) {
  earthArm(m, color, hand, 11.2, 10, 21.8, 6.8, 9.9, 23.8, 5.2);
  const [ex, ey, hx, hy, hz] = REACH[pose];
  earthArm(m, color, hand, 20.8, ex, ey, 8.6, hx, hy, hz);
}

function strands(m, list, z, lit, dark) {
  list.forEach(([x0, y0, x1, y1, x2, y2, w], k) => {
    const tone = k % 3 === 1 ? lit : dark;
    m.limb(x0, y0, z, x1, y1, z - 0.8, w, tone, 0.35, w * 0.8);
    m.limb(x1, y1, z - 0.8, x2, y2, z - 2.4, w * 0.8, tone, 0.35, 0.15);
  });
}

function longHair(m, c, lit, dark, reach) {
  m.egg(16, 17.6, 11.6, 2.9, 2.7, 2.2, dark, 0.25);
  const flow = [];
  for (let k = 0; k < 13; k++) {
    const f = k / 12 - 0.5, sway = Math.sin(k * 2.1) * 0.45, long = reach - Math.abs(f) * 2.4 + (k * 7 % 3) * 0.5;
    flow.push([16 + f * 3.2, 16.4 + Math.abs(f), 16 + f * 5.4 + sway, 19.6 + Math.abs(f) * 0.6,
      16 + f * 6 - sway, 17.6 + long, 0.62]);
  }
  strands(m, flow, 13.6, lit, dark);
  const crown = [];
  for (let k = 0; k < 7; k++) {
    const f = k / 6 - 0.5;
    crown.push([16, 17.4, 16 + f * 2.6, 15.6, 16 + f * 4.4, 15.4 + Math.abs(f) * 1.6, 0.55]);
  }
  strands(m, crown, 14.4, lit, dark);
}

function earthRagged(model, pose = 'rest') {
  const m = raised(model);
  const c = BARE;
  earthLegs(m, c);
  earthBack(m, c.skin);
  m.limb(16, 19, 10.2, 16, 22.6, 7.8, 0.22, c.shade);
  for (const [x0, y0, x1, y1] of [[10.2, 19.4, 11.6, 19], [10, 20.4, 11.4, 20.2], [10.6, 21.2, 11.8, 21.2]]) {
    m.limb(x0, y0, 9.4, x1, y1, 9.4, 0.22, c.ink);
  }
  earthArms(m, c.skin, c.skin, pose);
  m.ball(16, 17.4, 10.4, 2.7, c.skin);
  longHair(m, c, c.hairLit, c.hair, 5.6);
}

function hem(m, c, from, to, width, z) {
  for (let k = 0; k < 9; k++) {
    const f = k / 8 - 0.5, x = 16 + f * width, drop = to + Math.sin(k * 2.3) * 0.5 - Math.abs(f) * 1.2;
    m.limb(x * 0.6 + 16 * 0.4, from, z, x, drop, z - 2.2, 0.95, k % 2 ? c.fold : c.tunic || c.robe, 0.15, 0.75);
  }
}

function keeper(model, pose = 'rest') {
  const m = raised(model);
  const c = KEEPER;
  earthLegs(m, c);
  hem(m, c, 21.4, 24, 7.2, 5.4);
  earthBack(m, c.tunic);
  for (const [x0, y0, x1, y1] of [[13.2, 20.6, 14.4, 23], [18.6, 20.4, 17.8, 23.2]]) {
    m.limb(x0, y0, 8.6, x1, y1, 6.4, 0.2, c.fold);
  }
  m.limb(12.4, 18.8, 9.6, 17.4, 23.4, 6.6, 0.42, c.trim, 0.3, 0.3);
  earthArms(m, c.sleeve, SKIN, pose);
  m.ball(16, 17.4, 10.4, 2.7, SKIN);
  m.egg(16, 17.8, 11.8, 2.8, 2.6, 2, c.hair, 0.3);
  const combed = [];
  for (let k = 0; k < 9; k++) {
    const f = k / 8 - 0.5;
    combed.push([16 + f * 1.2, 15.6, 16 + f * 3.4, 17.2, 16 + f * 2.4, 19.2, 0.5]);
  }
  strands(m, combed, 14, c.hairLit, c.hair);
  m.egg(16, 19, 14.4, 1.1, 1, 1, c.hair, 0.4);
  m.limb(16, 19.2, 14.2, 15.2, 22.4, 11, 0.28, c.trim, 0.3, 0.14);
  m.limb(16, 19.2, 14.2, 16.9, 22.2, 11.2, 0.28, c.trim, 0.3, 0.14);
}

const STAFF_TOP = { rest: [21.8, 14.4, 21], swing: [22.2, 9.4, 16] };
const STAFF_HAND = { rest: [21.7, 17.6, 10.4], swing: [21.9, 15.4, 11.4] };

function geoStaff(m, c, pose) {
  const [tx, ty, tz] = STAFF_TOP[pose], bx = 21.6, by = 21.4, bz = 1;
  const at = (k) => [bx + (tx - bx) * k, by + (ty - by) * k, bz + (tz - bz) * k];
  m.limb(bx, by, bz, tx, ty, tz, 0.6, c.staff, 0.2, 0.48);
  for (const k of [0.3, 0.7, 0.88]) {
    const [x, y, z] = at(k);
    m.ball(x + 0.2, y, z, 0.66, c.knot, 0.2);
  }
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05, r = 1.2;
    m.limb(tx, ty, tz, tx + Math.cos(a) * r, ty + Math.sin(a) * r * 0.6, tz + 1, 0.3, c.staff, 0.2, 0.18);
  }
  m.egg(tx, ty - 0.2, tz + 1.4, 1.3, 1.1, 1, c.stone, 0.2);
  m.egg(tx - 0.9, ty + 0.3, tz + 1.2, 0.7, 0.6, 0.6, c.stoneLit, 0.2);
  m.egg(tx + 0.9, ty + 0.4, tz + 1.2, 0.6, 0.55, 0.5, c.fold, 0.2);
}

function geomancer(model, pose = 'rest') {
  const m = raised(model);
  const c = GEO, [hx, hy, hz] = STAFF_HAND[pose];
  earthLegs(m, { pants: c.fold, pantsDark: c.cuff, foot: c.foot });
  hem(m, c, 21.4, 24.2, 7.6, 5.4);
  earthBack(m, c.robe);
  for (const [x0, y0, x1, y1] of [[13, 20.4, 14, 23.4], [19, 20.4, 18.2, 23.4], [16, 20.8, 16, 23.6]]) {
    m.limb(x0, y0, 8.6, x1, y1, 6.2, 0.2, c.fold);
  }
  earthArm(m, c.robe, SKIN, 11.2, 10, 21.8, 6.8, 9.9, 23.8, 5.2);
  m.egg(9.9, 23.2, 5.6, 1.2, 0.8, 0.6, c.cuff, 0.2);
  geoStaff(m, c, pose);
  earthArm(m, c.robe, SKIN, 20.8, 23.2, 19.4, 8.6, hx, hy, hz);
  m.ball(16, 17.4, 10.4, 2.7, SKIN);
  longHair(m, c, c.hair, c.hairShade, 6.4);
}

const LAVA = { scale: '#2a2220', mid: '#3d322e', light: '#5c4c44', crack: '#ff6a1f', hot: '#ffd166', horn: '#1a1412',
  hornLit: '#4a3c36',
  eye: '#ffe08a', pool: '#ff8a1f', deep: '#b8320f' };

function lavaCracks(m, points, z, every = 2) {
  for (let i = 1; i < points.length - 1; i += every) {
    const [x, y, r] = points[i];
    m.limb(x - r * 0.55, y - r * 0.2, z + r * 0.92, x + r * 0.5, y + r * 0.25, z + r * 0.92, 0.22, LAVA.crack, 1, 0.18);
    if (i % 4 === 1) m.dot(x - 0.5, y - 0.5, LAVA.hot, z + r + 0.2);
  }
}

function serpentHead(m, x, y, z, open) {
  const c = LAVA;
  m.limb(x, y + 3.4, z - 0.8, x, y - 0.4, z, 2.2, c.scale, 0.4, 2.4);
  m.egg(x, y - 0.4, z, 2.9, 2.8, 2.1, c.mid, 0.4);
  m.limb(x, y - 1.2, z + 0.2, x, y - 5, z - 0.6, 2, c.scale, 0.4, 1.1);
  if (open) {
    m.limb(x, y - 2.6, z - 1.4, x, y - 5.4, z - 1.6, 1.3, c.deep, 0, 0.7);
    m.limb(x, y - 2.8, z - 1, x, y - 5, z - 1.2, 0.7, c.hot, 1, 0.35);
  }
  for (const side of [-1, 1]) {
    m.egg(x + side * 2.2, y + 0.6, z - 0.2, 1.6, 2, 1.4, c.scale, 0.4);
    m.limb(x + side * 0.5, y - 4.8, z + 1.2, x + side * 2.6, y + 0.4, z + 1.6, 0.3, c.crack, 1, 0.24);
    m.limb(x + side * 1.4, y - 2.8, z + 2, x + side * 2.4, y - 1.4, z + 2.2, 0.55, c.light, 0.6, 0.4);
    m.dot(x + side * 1.8 - 0.5, y - 2.2, c.eye, z + 3);
    m.limb(x + side * 2.4, y - 0.8, z + 2, x + side * 4.6, y + 3, z + 3.2, 0.95, c.hornLit, 0.6, 0.5);
    m.limb(x + side * 4.6, y + 3, z + 3.2, x + side * 4.8, y + 6.2, z + 3.4, 0.5, c.hornLit, 0.6, 0.12);
    m.limb(x + side * 4.7, y + 4.6, z + 3.6, x + side * 4.8, y + 6.2, z + 3.6, 0.22, c.crack, 1, 0.1);
  }
  m.limb(x, y - 1.2, z + 2.4, x, y + 2, z + 2.4, 0.28, c.crack, 1, 0.2);
}

function neck(m, points) {
  const c = LAVA;
  for (let k = 0; k < points.length - 1; k++) {
    const [x0, y0, z0, r0] = points[k], [x1, y1, z1, r1] = points[k + 1];
    m.limb(x0, y0, z0, x1, y1, z1, r0, k % 2 ? c.scale : c.mid, 0.35, r1);
  }
  for (let k = 1; k < points.length - 1; k++) {
    const [x, y, z, r] = points[k];
    if (k % 2) m.limb(x - r * 0.6, y, z + r * 0.85, x + r * 0.5, y + 0.4, z + r * 0.85, 0.24, c.crack, 1, 0.2);
    m.limb(x, y - 0.2, z + r + 0.1, x, y + 0.8, z + r + 0.7, 0.36, c.horn, 0.6, 0.1);
  }
}

function serpent(m) {
  const c = LAVA, points = [];
  for (let k = 0; k <= 40; k++) {
    const f = k / 40, a = Math.PI * 0.5 + f * Math.PI * 3.2, r = 7.2 - f * 4.6;
    points.push([16 + Math.cos(a) * r, 18.2 + Math.sin(a) * r * 0.74, 2.2 - f * 0.5]);
  }
  for (let k = 0; k < points.length - 1; k++) {
    const [x0, y0, r0] = points[k], [x1, y1, r1] = points[k + 1], z = 2 + k * 0.08;
    m.limb(x0, y0, z, x1, y1, z + 0.08, r0, k % 3 ? c.scale : c.mid, 0.35, r1);
  }
  lavaCracks(m, points, 2.4);
  const [nx, ny] = points[points.length - 1];
  neck(m, [[nx, ny, 5, 1.9], [17.4, 15.6, 7.4, 1.8], [15, 13, 9.2, 1.7], [16, 10.6, 10.4, 1.6]]);
  serpentHead(m, 16, 7.4, 11, true);
}

function serpentLava(m) {
  const c = LAVA;
  m.egg(16, 22, 0.4, 8, 3.8, 0.3, c.deep);
  m.egg(16, 21.8, 0.8, 5.8, 2.6, 0.3, c.pool, 0.6);
  for (const [x, y] of [[11.2, 21.4], [20.8, 22.2], [14, 23.6]]) m.egg(x, y, 1.1, 1, 0.5, 0.3, c.hot, 0.8);
  neck(m, [[16, 21.6, 1.4, 2.5], [17.4, 18.6, 5, 2.3], [15, 15.4, 8, 2.1], [16, 12.4, 10.4, 1.9]]);
  serpentHead(m, 16, 9, 11.8, true);
}

const SKINS = {
  pyro: ragged,
  'forester': m => woodlandHero(m, 'bow'),
  'forester-ragged': m => woodlandHero(m, 'bow'),
  'forester-druid': m => woodlandHero(m, 'druid'),
  'forester-hunter': m => woodlandHero(m, 'hunter'),
  'forester-witch': m => woodlandHero(m, 'witch'),
  'forester-witch-plague': m => woodlandHero(m, 'plague'),
  mechanic: wrench,
  'mechanic-ragged': wrench,
  'mechanic-turret': turreteer,
  'mechanic-demo': demoman,
  'mechanic-mortar': mortarman,
  'mechanic-turret-giant': giantTurret,
  sniper: recruit,
  'sniper-ragged': recruit,
  'sniper-scope': ghillie,
  'sniper-assault': assault,
  'sniper-marksman': marksman,
  'pyro-ragged': ragged,
  'pyro-fireball': (m) => fireballMage(m, '#f97316', '#fde047', false),
  'pyro-fireball-blue': (m) => fireballMage(m, '#3b82f6', '#e0f2ff', false),
  'pyro-fireball-twin': (m) => fireballMage(m, '#f97316', '#fde047', true),
  'pyro-fireball-twin-blue': (m) => fireballMage(m, '#3b82f6', '#e0f2ff', true),
  'pyro-dragon': (m) => dragon(m, DRAGONS.red),
  'pyro-dragon-blue': (m) => dragon(m, DRAGONS.blue),
  'pyro-dragon-fly': (m) => dragonFly(m, DRAGONS.red, 1),
  'pyro-dragon-flap': (m) => dragonFly(m, DRAGONS.red, 0.72),
  'pyro-dragon-blue-fly': (m) => dragonFly(m, DRAGONS.blue, 1),
  'pyro-dragon-blue-flap': (m) => dragonFly(m, DRAGONS.blue, 0.72),
  'pyro-ignite': (m) => igniteMage(m, '#f97316', '#fde047'),
  'pyro-ignite-blue': (m) => igniteMage(m, '#3b82f6', '#e0f2ff'),
  thunder: stormRagged,
  'thunder-ragged': stormRagged,
  'thunder-caller': (m) => stormCaller(m),
  'thunder-caller-strike': (m) => stormCaller(m, true),
  'thunder-raiju': (m) => raiju(m),
  'thunder-raiju-swipe': (m) => raiju(m, true),
  'thunder-raiju-howl': (m) => howling(m, true),
  'thunder-raiju-howl2': (m) => howling(m, false),
  'thunder-thor': (m) => thor(m),
  'thunder-thor-throw': (m) => thor(m, 'throw'),
  'thunder-thor-empty': (m) => thor(m, 'empty'),
  'thunder-thor-catch': (m) => thor(m, 'catch'),
  frost: (m) => tideRagged(m),
  'frost-ragged': (m) => tideRagged(m),
  'frost-ragged-flick': (m) => tideRagged(m, true),
  'frost-hydro': (m) => hydromancer(m),
  'frost-hydro-loose': (m) => hydromancer(m, 'loose'),
  'frost-kraken': (m) => kraken(m),

  'frost-kraken-sea': krakenSea,
  'frost-kraken-hitR1': (m) => kraken(m, 'R', KRAKEN_REACH.lengths[0]),
  'frost-kraken-hitR2': (m) => kraken(m, 'R', KRAKEN_REACH.lengths[1]),
  'frost-kraken-hitR3': (m) => kraken(m, 'R', KRAKEN_REACH.lengths[2]),
  'frost-kraken-hitR4': (m) => kraken(m, 'R', KRAKEN_REACH.lengths[3]),
  'frost-kraken-hitL1': (m) => kraken(m, 'L', KRAKEN_REACH.lengths[0]),
  'frost-kraken-hitL2': (m) => kraken(m, 'L', KRAKEN_REACH.lengths[1]),
  'frost-kraken-hitL3': (m) => kraken(m, 'L', KRAKEN_REACH.lengths[2]),
  'frost-kraken-hitL4': (m) => kraken(m, 'L', KRAKEN_REACH.lengths[3]),
  'frost-cryo': (m) => cryomancer(m),
  'frost-cryo-cast': (m) => cryomancer(m, true),
  earth: (m) => earthRagged(m),
  'earth-ragged': (m) => earthRagged(m),
  'earth-ragged-throw': (m) => earthRagged(m, 'throw'),
  'earth-keeper': (m) => keeper(m),
  'earth-keeper-throw': (m) => keeper(m, 'throw'),
  'earth-serpent': serpent,
  'earth-serpent-lava': serpentLava,
  'earth-geo': (m) => geomancer(m),
  'earth-geo-swing': (m) => geomancer(m, 'swing'),
  priest: pilgrim,
  'priest-ragged': pilgrim,
  'priest-angel': (m) => angel(m, { armed: true }),
  'priest-angel-w0': (m) => angel(m, { flap: 0 }),
  'priest-angel-w1': (m) => angel(m, { flap: 1 }),
  'priest-angel-w2': (m) => angel(m, { flap: 2 }),
  'priest-angel-w3': (m) => angel(m, { flap: 3 }),
  'priest-angel-kneel': (m) => angel(m, { kneel: true }),
  'priest-monk': (m) => monk(m),
  'priest-monk-strike': (m) => monk(m, true),
  'priest-inquisitor': inquisitor,
  sorceress,
  'sorceress-ragged': sorceress,
  'sorceress-minstrel': (m) => minstrel(m),
  'sorceress-minstrel-strum': (m) => minstrel(m, true),
  'sorceress-enchantress': (m) => enchantress(m),
  'sorceress-enchantress-draw': (m) => enchantress(m, 'draw'),
  'sorceress-enchantress-cast': (m) => enchantress(m, 'cast'),
  'sorceress-enchantress-beam': (m) => enchantress(m, 'beam'),
  'sorceress-shamaness': (m) => shamaness(m),
  'sorceress-shamaness-beat': (m) => shamaness(m, true),
};

const HEROES = SKINS;
export const HERO_IDS = Object.keys(HEROES);

const STAFF = [[12.5, 3]];
const PISTOL = [[PISTOL_X, 6.8]];
const STICK = [[12.4, 3]];
const PALM = [[20.5, 10.6]];
const PALMS = [[20.5, 10.6], [11.5, 10.6]];
const MOUTH = [[16, 2.7]];
const HIGH_MOUTH = [[16, 1.7]];

export const MUZZLES = {
  pyro: STICK, 'pyro-ragged': STICK, 'pyro-fireball': PALM, 'pyro-fireball-blue': PALM, 'pyro-fireball-twin': PALMS,
  'pyro-fireball-twin-blue': PALMS, 'pyro-ignite': [[20.5, 7.5]], 'pyro-ignite-blue': [[20.5, 7.5]],
  'pyro-dragon': MOUTH, 'pyro-dragon-blue': MOUTH, 'pyro-dragon-fly': HIGH_MOUTH, 'pyro-dragon-flap': HIGH_MOUTH,
  'pyro-dragon-blue-fly': HIGH_MOUTH, 'pyro-dragon-blue-flap': HIGH_MOUTH, sniper: PISTOL, 'sniper-ragged': PISTOL,
  'sniper-scope': [[RIFLE_X, -7]], 'sniper-assault': [[RIFLE_X, -4.9]], 'sniper-marksman': [[RIFLE_X, -6]],
  forester: [[18.3, 3.6]], 'forester-ragged': [[18.3, 3.6]], 'forester-druid': [[23.1, 4.6]],
  'forester-hunter': [[20.7, 2.7]], 'forester-witch': [[22.8, 8.7]], 'forester-witch-plague': [[22.8, 8.7]],
  mechanic: [[19.2, 6.8]], 'mechanic-ragged': [[19.2, 6.8]], 'mechanic-turret': [[19.6, 6.4]],
  'mechanic-demo': [[21.2, 1]], 'mechanic-mortar': [[16, MORTAR.y - MORTAR.reach]],
  'mechanic-turret-giant': [[16, -6.6]],
  priest: [[20.6, 3.2]], 'priest-ragged': [[20.6, 3.2]],
  'priest-angel': [[21, -1]], 'priest-monk': [[21, 3.4]], 'priest-inquisitor': [[20.6, 3]],
  sorceress: [[20.6, 8.6]], 'sorceress-ragged': [[20.6, 8.6]], 'sorceress-minstrel': [[19.4, 14]],
  'sorceress-enchantress': [[20.4, 8.6]], 'sorceress-enchantress-beam': [[16, 8.4]], 'sorceress-shamaness': [[10.8, 13.2]],
  frost: [[21.4, 6.4]], 'frost-ragged': [[21.4, 6.4]], 'frost-ragged-flick': [[23.2, 5.4]],
  'frost-hydro': [[15.8, 6.2]], 'frost-hydro-loose': [[15.8, 6.2]], 'frost-kraken': [[16, 9]], 'frost-kraken-sea': [[16, 13]], 'frost-cryo': [[19.8, 8.8]],
  'frost-cryo-cast': [[20.2, 6.4]], earth: [[21.6, 12.2]], 'earth-ragged': [[21.6, 12.2]],
  'earth-ragged-throw': [[22.2, 8.1]], 'earth-keeper': [[21.6, 12.2]], 'earth-keeper-throw': [[22.2, 8.1]],
  'earth-serpent': [[16, 4]], 'earth-serpent-lava': [[16, 5.2]], 'earth-geo': [[21.8, 9.7]], 'earth-geo-swing': [[22.2, 3]],
  thunder: PALM, 'thunder-ragged': PALM, 'thunder-caller': STAFF,
  'thunder-caller-strike': [[12.5, 0.4]], 'thunder-raiju': [[16, 3.6]], 'thunder-thor': [[19.4, 11]], 'thunder-thor-throw': [[19.4, 11]], 'thunder-thor-empty': [[19.4, 11]],
  'thunder-thor-catch': [[19.4, 11]],
};

export const RELOAD_FRAMES = RELOAD.frames;

export const FINE_HEROES = /^(forester|sniper|mechanic|priest|sorceress|thunder-(raiju|thor)|frost-(hydro|kraken|cryo)|earth)/;
export const ANGEL_BODY = 1.15;
export const HERO = { scale: 1.3, center: [16, 18] };
const BODIES = [[/^priest-angel/, ANGEL_BODY], [/^priest-(monk|inquisitor)/, 1.25], [/^priest(-ragged)?$/, 1.22], [/^priest/, 1.08],
  [/^sorceress-shamaness/, 1.2], [/^sorceress/, 1.35], [/^forester/, 1.02],
  [/^mechanic-(mortar|demo)$/, 0.96], [/^mechanic-turret$/, 1.07], [/^mechanic-turret-giant/, 1.1], [/^sniper-scope/, 0.84], [/^sniper-marksman/, 0.92],
  [/^thunder-raiju/, 1.05], [/^thunder-thor/, 1.2], [/^frost-(hydro|cryo)/, 1.35], [/^frost-kraken/, 1.25], [/^earth-serpent/, 1.25], [/^earth/, 1.25]];
export const sizeOf = (id) => {
  const body = BODIES.find(([kind]) => kind.test(id));
  return body ? body[1] : 1;
};

export function drawHero(id, reload = -1) {
  const fine = id.startsWith('forester') ? 3 : FINE_HEROES.test(id) ? 2 : 1, size = sizeOf(id), room = /-hit[LR]\d$/.test(id) ? 2 : 1;
  const side = Math.ceil(28 * size * room) * 2;
  const m = new Model(side * fine, 1.08 * fine * HERO.scale * size, HERO.center[0], HERO.center[1]);
  m.reload = reload;
  m.fieldDetail = /^(forester|sniper|mechanic)(-|$)/.test(id);
  HEROES[id](m);
  const canvas = m.paint();
  canvas.fine *= fine;
  canvas.span = 32 * fine * HERO.scale;
  if (id === 'mechanic-mortar') {
    const tube = mortarTube(m.k, fine), pivot = (MORTAR.y - HERO.center[1]) * m.k;
    const bed = document.createElement('canvas');
    bed.width = canvas.width;
    bed.height = canvas.height;
    bed.getContext('2d').drawImage(canvas, 0, 0);
    bed.fine = canvas.fine;
    canvas.mortar = { bed, tube, pivot };
    canvas.getContext('2d').drawImage(tube, (canvas.width-tube.width)/2, (canvas.height-tube.height)/2+pivot);
  }
  return canvas;
}

const SEA_ARMS = [{ bend: 1, wave: 0.5, curl: 1.5 }, { bend: -1, wave: 0.5, curl: -1.5 },
  { bend: 0.4, wave: 1.6, curl: -2 }, { bend: -0.3, wave: 1.1, curl: 2.4 }];
export const SEA_ARM = { k: 3.5, size: 150, base: [16, 40], rise: [11, 13, 10, 12], lengths: [11, 18, 25, 32] };

function seaArm(m, o, long, strike) {
  const c = KRAKEN, steps = 30, points = [];
  let heading = -Math.PI / 2, [x, y] = SEA_ARM.base;
  for (let k = 0; k <= steps; k++) {
    const f = k / steps, tip = Math.max(0, (f - 0.7) / 0.3);
    points.push([x, y, 2 + f * (strike ? 3 : 7), 2 * Math.pow(1 - f, 0.8) + 0.22]);
    const turn = strike ? o.bend * 0.25 + o.curl * 10 * tip * tip
      : o.bend + o.wave * Math.sin(f * Math.PI * 2) + o.curl * 16 * tip * tip;
    heading += turn / steps;
    const step = long / steps * (1.2 - 0.5 * f);
    x += Math.cos(heading) * step;
    y += Math.sin(heading) * step;
  }
  const side = o.curl > 0 ? 1 : -1;
  for (let k = 0; k < points.length - 1; k++) {
    const [x0, y0, z0, r0] = points[k], [x1, y1, z1, r1] = points[k + 1];
    m.limb(x0, y0, z0, x1, y1, z1, r0, c.skin, 0.45, r1);
  }
  for (let k = 2; k < points.length - 2; k += 2) {
    const [x0, y0, z0, r0] = points[k];
    m.ball(x0, y0, z0 + r0 * 0.8, r0 * 0.42, k % 4 ? c.light : c.skin, 0.6);
  }
  for (let k = 4; k < points.length - 1; k += 2) {
    const [x0, y0, z0, r0] = points[k], [x1, y1] = points[k + 1], out = Math.atan2(y1 - y0, x1 - x0) + side * Math.PI / 2;
    const sx = x0 + Math.cos(out) * r0 * 0.68, sy = y0 + Math.sin(out) * r0 * 0.68, size = Math.max(0.2, r0 * 0.36);
    m.ball(sx, sy, z0 + r0 * 0.45, size, c.sucker, 0.6);
    m.ball(sx, sy, z0 + r0 * 0.45 + size * 0.55, size * 0.45, c.ring, 0.2);
  }
}

export function drawSeaArm(look, stage) {
  const s = SEA_ARM, m = new Model(s.size, s.k, 16, 22), o = SEA_ARMS[look % SEA_ARMS.length];
  seaArm(m, o, stage < 0 ? s.rise[look % s.rise.length] : s.lengths[stage], stage >= 0);
  const canvas = m.paint(), [ax, ay] = m.place(s.base[0], s.base[1]);
  canvas.anchor = [ax, ay];
  return canvas;
}

export function drawPhoenix(blue, span = 1) {
  const m = new Model(32, 1.08);
  if (blue) phoenix(m, '#1d4ed8', '#3b82f6', '#9bd5ff', '#e0f2ff', span);
  else phoenix(m, '#c2410c', '#f97316', '#fde047', '#fff7ed', span);
  return m.paint();
}

export { Model, legs, SKIN, METAL, STEEL, WOOD, GOLD };

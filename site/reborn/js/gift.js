const SIDE = 100;
const FIR = ['#0d4a26', '#157038', '#27a052'];

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a * 1103515245 + 12345) % 2147483648;
    return a / 2147483648;
  };
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function backdrop(ctx) {
  const tone = ctx.createRadialGradient(50, 42, 4, 50, 50, 62);
  tone.addColorStop(0, '#ff4a4a');
  tone.addColorStop(0.55, '#d3141f');
  tone.addColorStop(1, '#8c0613');
  rounded(ctx, 8, 8, 84, 84, 18);
  ctx.fillStyle = tone;
  ctx.fill();
}

function edge(t) {
  const low = 11, high = 89, r = 14, side = high - low - 2 * r, bend = Math.PI * r / 2, lap = 4 * (side + bend);
  let at = t % 1 * lap;
  for (let k = 0; k < 4; k++) {
    const turn = k * Math.PI / 2, cos = Math.cos(turn), sin = Math.sin(turn);
    const place = (x, y, angle) => ({ x: 50 + x * cos - y * sin, y: 50 + x * sin + y * cos, angle: angle + turn });
    const half = (high - low) / 2;
    if (at < side) return place(-half + r + at, -half, 0);
    at -= side;
    if (at < bend) {
      const a = at / r;
      return place(half - r + Math.sin(a) * r, -half + r - Math.cos(a) * r, a);
    }
    at -= bend;
  }
  return edge(0);
}

function firs(ctx) {
  const random = seeded(7);
  ctx.lineCap = 'round';
  FIR.forEach((color, layer) => {
    ctx.strokeStyle = color;
    const count = 150 - layer * 30, reach = 11 - layer * 2.2;
    for (let i = 0; i < count; i++) {
      const spot = edge((i + random()) / count), side = i % 2 ? 1 : -1;
      const angle = spot.angle + side * (0.55 + random() * 0.6), length = reach * (0.7 + random() * 0.5);
      ctx.lineWidth = 2.6 - layer * 0.5;
      ctx.beginPath();
      ctx.moveTo(spot.x, spot.y);
      ctx.lineTo(spot.x + Math.cos(angle) * length, spot.y + Math.sin(angle) * length);
      ctx.stroke();
    }
  });
  for (const [t, color] of [[0.02, '#ffd34d'], [0.215, '#ff5a5a'], [0.33, '#ffd34d'], [0.47, '#ff5a5a'],
    [0.62, '#ffd34d'], [0.72, '#ff5a5a'], [0.9, '#ffd34d']]) {
    const { x, y } = edge(t), shine = ctx.createRadialGradient(x - 1.4, y - 1.6, 0.4, x, y, 4.4);
    shine.addColorStop(0, '#ffffff');
    shine.addColorStop(0.35, color);
    shine.addColorStop(1, color === '#ffd34d' ? '#a8690a' : '#8c0613');
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function box(ctx) {
  const fill = (points, from, to, high, low) => {
    const tone = ctx.createLinearGradient(0, high, 0, low);
    tone.addColorStop(0, from);
    tone.addColorStop(1, to);
    ctx.fillStyle = tone;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = 'rgba(60, 0, 6, .45)';
  ctx.beginPath();
  ctx.ellipse(51, 80, 28, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  fill([[27, 50], [58, 53], [58, 82], [28, 77]], '#fffaf0', '#dccdb8', 50, 82);
  fill([[58, 53], [75, 48], [74, 75], [58, 82]], '#d9c7ae', '#a88f74', 48, 82);
  fill([[38, 51], [47, 52], [47, 80.4], [38, 78.8]], '#ffd95a', '#e09a14', 50, 82);
  fill([[64, 51], [69.5, 49.6], [69, 77.2], [64, 79.4]], '#d99a1c', '#99600a', 50, 80);
  fill([[24, 42], [58, 45.4], [58, 54.4], [24.6, 51]], '#ffffff', '#ece0cd', 42, 54);
  fill([[58, 45.4], [78, 40.4], [77.4, 48.8], [58, 54.4]], '#e2d2ba', '#b39a7e', 41, 54);
  fill([[24, 42], [44, 37.6], [78, 40.4], [58, 45.4]], '#ffffff', '#f3e8d8', 37, 46);
  fill([[36.4, 43.2], [46.4, 44.2], [46.4, 53.2], [36.8, 52.2]], '#ffe27a', '#e9a51c', 43, 53);
  fill([[64, 43.9], [70.4, 42.3], [70, 51], [64, 52.7]], '#e2a424', '#a96c0c', 42, 53);
  fill([[36.4, 43.2], [55, 38.5], [62.6, 39.1], [46.4, 44.2]], '#fff0a8', '#ffd34d', 38, 44);
  fill([[64, 43.9], [36, 39.4], [42.6, 38], [70.4, 42.3]], '#ffe88c', '#f5bd32', 38, 44);
}

function bow(ctx) {
  const loop = (side) => {
    const x = (dx) => 51 + side * dx, tone = ctx.createLinearGradient(x(2), 40, x(20), 22);
    tone.addColorStop(0, '#d98c10');
    tone.addColorStop(0.5, '#ffd34d');
    tone.addColorStop(1, '#fff3b8');
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(x(0), 40);
    ctx.bezierCurveTo(x(4), 24, x(18), 17, x(22), 25);
    ctx.bezierCurveTo(x(25), 33, x(14), 40, x(0), 40);
    ctx.fill();
    ctx.fillStyle = '#a8650a';
    ctx.beginPath();
    ctx.moveTo(x(5), 36.6);
    ctx.bezierCurveTo(x(8), 29, x(16), 24.4, x(18), 27.6);
    ctx.bezierCurveTo(x(19), 32, x(12), 36.4, x(5), 36.6);
    ctx.fill();
  };
  loop(-1);
  loop(1);
  const knot = ctx.createRadialGradient(49.6, 37, 0.5, 51, 39, 6);
  knot.addColorStop(0, '#fff8d2');
  knot.addColorStop(0.5, '#ffd34d');
  knot.addColorStop(1, '#c47d0c');
  ctx.fillStyle = knot;
  ctx.beginPath();
  ctx.ellipse(51, 39, 5.4, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawGift(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.scale(size / SIDE, size / SIDE);
  backdrop(ctx);
  firs(ctx);
  box(ctx);
  bow(ctx);
  return canvas;
}

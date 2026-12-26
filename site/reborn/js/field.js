import { swapLayout, trimJunk } from './typing.js';
import { noise } from './sea.js';

export const SIZE = 20;
export const LETTERS = 'АБВГДЕЖЗИКЛМНОПРСТУФ';

const NODES = SIZE / 2;
const STEPS_MIN = 32;
const STEPS_MAX = 36;
const BUDGET = 4000;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const FORK = { min: 3, good: 5, max: 9 };
const PIER = { grid: 7, most: 3.49, bare: 0.35, curve: 1.4, jitter: 0.6, smooth: 1, pool: 5, pools: [1, 3], size: [5, 9], open: 3 };
const RIVER = { chance: 0.65, bridge: 6, length: 10, bridges: 3 };
const TERRAIN = { ridge: { length: [6, 10], turn: 0.3, wide: 0.35 },
  watchGap: 3, spots: 120, wet: [4, 9] };
const PLAIN = { tunnel: 0.6, mountains: [0, 3, 3, 8], lakes: [1, 2, 3, 6], rivers: 0.65, wet: 0, ridges: 0.45,
  foothills: [0.7, 2, 5], ruins: [0.35, 2, 4], craters: [0.4, 1, 3], relics: 0.35, hills: [2, 5, 2, 5],
  watches: [1, 3], thickets: [0, 0, 0, 0], islands: null, sea: false, spots: TERRAIN.spots };
const NONE = [0, 0, 0, 0];
const SHAPES = {
  grass: { exits: 3, tunnel: 0, mountains: NONE, ridges: 0, foothills: [0, 0, 0], ruins: [0, 0, 0], craters: [0, 0, 0],
    relics: 0, watches: [0, 0], lakes: [0, 3, 3, 7], rivers: [0, 2], cross: true, hills: [3, 6, 2, 5], inset: true },
  swamp: { lakes: [3, 5, 4, 9], rivers: [1, 2], wet: 0.25 },
  snow: { lakes: [0, 2, 3, 6], rivers: 0 },
  desert: { exits: 2, inset: true },
  graveyard: { lakes: [0, 2, 3, 6], ruins: [[1, 3], 2, 4], relics: [2, 4] },
  jungle: { thickets: [6, 9, 4, 9], lakes: [0, 3, 3, 6], rivers: [0, 2] },
  canyon: { mountains: [5, 8, 5, 10], ridges: [2, 3], foothills: [1, 4, 8], lakes: NONE, rivers: 0,
    hills: [4, 7, 2, 5] },
  cave: { tunnel: 1, mountains: [6, 9, 5, 10], ridges: [1, 2], lakes: [0, 2, 3, 5], rivers: 0 },
  ruins: { ruins: [[6, 9], 3, 6], relics: [5, 8], craters: [0.6, 1, 3], lakes: [0, 2, 3, 6], rivers: [0, 1] },
  sea: { sea: true, twin: true, tunnel: 0, spots: 80, inset: true },
  sky: { islands: [9, 13, 4, 10], mountains: NONE, lakes: NONE, rivers: 0, ridges: 0, foothills: [0, 0, 0],
    ruins: [0, 0, 0], craters: [0, 0, 0], relics: 0, hills: [1, 3, 2, 4], spots: 60 },
};
const RELICS = { graveyard: ['crypt'], ruins: ['well', 'house', 'house', 'stones'] };
export const BIOMES = ['grass', 'volcano', 'swamp', 'snow', 'desert', 'graveyard', 'jungle', 'canyon', 'cave', 'ruins',
  'sea', 'sky'];
export const OPEN_BIOMES = ['grass', 'graveyard', 'sea', 'desert', 'volcano'];
const LOWER = LETTERS.toLowerCase();

export const cellName = (x, y) => LETTERS[x] + (y + 1);
export const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

export function parseCell(text) {
  const raw = trimJunk(String(text == null ? '' : text).trim().toLowerCase().replace(/^!/, '').replace(/\s+/g, '')).replace(/(\d)[ъэ]$/, '$1');
  const match = /^(\D)(\d{1,2})$/u.exec(raw) || /^(\d{1,2})(\D)$/u.exec(raw);
  if (!match) return null;
  const letter = /\d/.test(match[1]) ? match[2] : match[1];
  const number = Number(/\d/.test(match[1]) ? match[1] : match[2]);
  const x = /[:<>"]/.test(letter) ? -1 : LOWER.indexOf(swapLayout(letter));
  if (x < 0 || number < 1 || number > SIZE) return null;
  return { x, y: number - 1 };
}

export function parseMove(text) {
  const parts = String(text == null ? '' : text).trim().split(/\s+/);
  if (parts.length !== 2) return null;
  const from = parseCell(parts[0]), to = parseCell(parts[1]);
  return from && to ? { from, to } : null;
}

function shuffled(items, random) {
  const list = items.slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function reachesEnd(seen, from) {
  const queue = [from], marked = new Uint8Array(NODES * NODES);
  marked[from] = 1;
  while (queue.length) {
    const at = queue.pop(), x = at % NODES, y = (at - x) / NODES;
    if (x === NODES - 1) return true;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, next = ny * NODES + nx;
      if (nx < 0 || ny < 0 || nx >= NODES || ny >= NODES || seen[next] || marked[next]) continue;
      marked[next] = 1;
      queue.push(next);
    }
  }
  return false;
}

function walk(random) {
  const seen = new Uint8Array(NODES * NODES), route = [Math.floor(random() * NODES) * NODES];
  seen[route[0]] = 1;
  let budget = BUDGET;
  const go = () => {
    if (--budget < 0) return false;
    const at = route[route.length - 1], x = at % NODES, y = (at - x) / NODES, steps = route.length - 1;
    if (x === NODES - 1) return steps >= STEPS_MIN;
    if (steps + NODES - 1 - x > STEPS_MAX) return false;
    for (const [dx, dy] of shuffled(DIRS, random)) {
      const nx = x + dx, ny = y + dy, next = ny * NODES + nx;
      if (nx < 0 || ny < 0 || nx >= NODES || ny >= NODES || seen[next]) continue;
      if (nx === NODES - 1 && steps + 1 < STEPS_MIN) continue;
      seen[next] = 1;
      route.push(next);
      if ((nx === NODES - 1 || reachesEnd(seen, next)) && go()) return true;
      seen[next] = 0;
      route.pop();
    }
    return false;
  };
  return go() ? route.map((at) => [at % NODES, (at - at % NODES) / NODES]) : null;
}

function expand(nodes) {
  const cells = [[0, nodes[0][1] * 2 + 1]];
  nodes.forEach(([x, y], i) => {
    cells.push([x * 2 + 1, y * 2 + 1]);
    const next = nodes[i + 1];
    if (next) cells.push([x * 2 + 1 + next[0] - x, y * 2 + 1 + next[1] - y]);
  });
  return cells;
}

function turner(random) {
  const swap = random() < 0.5, flipX = random() < 0.5, flipY = random() < 0.5;
  return (cells) => cells.map(([x, y]) => {
    let a = swap ? y : x, b = swap ? x : y;
    if (flipX) a = SIZE - 1 - a;
    if (flipY) b = SIZE - 1 - b;
    return [a, b];
  });
}

function forkOf(nodes, random, near = null, side = null, taken = []) {
  const key = ([x, y]) => y * NODES + x, used = new Set(nodes.concat(taken).map(key));
  const from = Math.floor(nodes.length * 0.35), to = Math.floor(nodes.length * 0.6);
  for (const at of shuffled(Array.from({ length: to - from + 1 }, (_, i) => from + i), random)) {
    const start = nodes[at], parent = new Map([[key(start), null]]), queue = [start], ends = [];
    while (queue.length) {
      const node = queue.shift(), depth = node[2] || 0;
      const edge = near ? node[0] === 0 && Math.abs(node[1] - near[1]) <= 2
        : side !== null ? node[1] === side && node[0] > 0
        : node[0] === 0 || node[1] === 0 || node[1] === NODES - 1;
      if (depth >= FORK.min && edge && node[0] < NODES - 1) ends.push(node);
      if (depth >= FORK.max) continue;
      for (const [dx, dy] of shuffled(DIRS, random)) {
        const next = [node[0] + dx, node[1] + dy, depth + 1], k = key(next);
        if (next[0] < 0 || next[1] < 0 || next[0] >= NODES || next[1] >= NODES || used.has(k) || parent.has(k)) {
          continue;
        }
        parent.set(k, node);
        queue.push(next);
      }
    }
    if (!ends.length) continue;
    const longest = Math.max(...ends.map((node) => node[2]));
    const fits = ends.filter((node) => node[2] >= Math.min(longest, FORK.good));
    let node = fits[Math.floor(random() * fits.length)];
    const list = [];
    while (node && key(node) !== key(start)) {
      list.push([node[0], node[1]]);
      node = parent.get(key(node));
    }
    return { at, nodes: list };
  }
  return null;
}

function forkCells(fork, merge) {
  const first = fork.nodes[0], cells = [];
  if (first[1] === 0) cells.push([first[0] * 2 + 1, 0]);
  else if (first[0] === 0) cells.push([0, first[1] * 2 + 1]);
  fork.nodes.forEach(([x, y], i) => {
    cells.push([x * 2 + 1, y * 2 + 1]);
    const next = fork.nodes[i + 1] || merge;
    cells.push([x * 2 + 1 + next[0] - x, y * 2 + 1 + next[1] - y]);
  });
  return cells;
}

function meadowHill(tiles, seed, size, open, random) {
  const cells = [seed];
  tiles[seed] = 'hill';
  const cx = seed % SIZE, cy = Math.floor(seed / SIZE);
  while (cells.length < size) {
    const front = new Set();
    for (const cell of cells) around(cell, next => {
      if (open(next)) front.add(next);
    });
    let best = -1, score = -Infinity;
    for (const next of front) {
      const x = next % SIZE, y = Math.floor(next / SIZE);
      const dist = Math.hypot(x-cx,y-cy);
      if (dist > 2.3) continue;
      let room = 0, contact = 0;
      around(next, other => {
        if (open(other)) room++;
        if (cells.includes(other)) contact++;
      });
      const rank = room*.41 + contact*.8 - dist*.65 + random()*1.65;
      if (rank > score) { best = next; score = rank; }
    }
    if (best < 0) break;
    tiles[best] = 'hill';
    cells.push(best);
  }
}

function grow(tiles, seed, size, kind, open, random) {
  const grown = [seed];
  tiles[seed] = kind;
  for (let tries = 0; grown.length < size && tries < size * 12; tries++) {
    const at = grown[Math.floor(random() * grown.length)], [dx, dy] = DIRS[Math.floor(random() * 4)];
    const x = at % SIZE + dx, y = Math.floor(at / SIZE) + dy, next = y * SIZE + x;
    if (!inside(x, y) || !open(next)) continue;
    tiles[next] = kind;
    grown.push(next);
  }
  return grown;
}

function around(at, each) {
  const x0 = at % SIZE, y0 = Math.floor(at / SIZE);
  for (let y = y0 - 1; y <= y0 + 1; y++) {
    for (let x = x0 - 1; x <= x0 + 1; x++) if (inside(x, y) && (x !== x0 || y !== y0)) each(y * SIZE + x);
  }
}

function axes(routes) {
  const axis = new Map();
  for (const route of routes) {
    route.forEach(([x, y], i) => {
      const a = route[i - 1], b = route[i + 1], at = y * SIZE + x;
      if (!a || !b || axis.has(at)) {
        axis.set(at, '');
        return;
      }
      axis.set(at, a[1] === y && b[1] === y ? 'x' : a[0] === x && b[0] === x ? 'y' : '');
    });
  }
  return axis;
}

function riverOf(tiles, road, axis, calm, random, cross) {
  const side = Math.floor(random() * 4), edge = (at, s) => {
    const x = at % SIZE, y = Math.floor(at / SIZE);
    return [y === 0, y === SIZE - 1, x === 0, x === SIZE - 1][s];
  };
  const flows = (at) => !road.has(at) && calm(at) && (!tiles[at] || tiles[at] === 'lake' || cross && tiles[at] === 'river');
  const starts = [];
  for (let at = 0; at < SIZE * SIZE; at++) if (edge(at, side) && flows(at)) starts.push(at);
  if (!starts.length) return null;
  const weight = Array.from({ length: SIZE * SIZE }, () => 1 + random() * 3);
  const cost = new Float64Array(SIZE * SIZE).fill(Infinity), from = new Int32Array(SIZE * SIZE).fill(-1);
  const over = new Int32Array(SIZE * SIZE).fill(-1), done = new Uint8Array(SIZE * SIZE);
  const start = starts[Math.floor(random() * starts.length)];
  cost[start] = 0;
  for (;;) {
    let at = -1;
    for (let i = 0; i < SIZE * SIZE; i++) {
      if (!done[i] && cost[i] < Infinity && (at < 0 || cost[i] < cost[at])) at = i;
    }
    if (at < 0) break;
    done[at] = 1;
    const x = at % SIZE, y = Math.floor(at / SIZE);
    for (const [dx, dy] of DIRS) {
      let nx = x + dx, ny = y + dy, bridge = -1, extra = 0;
      if (!inside(nx, ny)) continue;
      if (road.has(ny * SIZE + nx)) {
        const cross = ny * SIZE + nx;
        if (axis.get(cross) !== (dx ? 'y' : 'x') || tiles[cross]) continue;
        bridge = cross;
        nx += dx;
        ny += dy;
        extra = RIVER.bridge;
        if (!inside(nx, ny)) continue;
      }
      const next = ny * SIZE + nx;
      if (done[next] || !flows(next)) continue;
      const value = cost[at] + weight[next] + extra;
      if (value < cost[next]) {
        cost[next] = value;
        from[next] = at;
        over[next] = bridge;
      }
    }
  }
  const opposite = [1, 0, 3, 2][side];
  let end = -1;
  for (let at = 0; at < SIZE * SIZE; at++) {
    if (edge(at, opposite) && cost[at] < Infinity && (end < 0 || cost[at] < cost[end])) end = at;
  }
  if (end < 0) return null;
  const cells = [], bridges = [];
  for (let at = end; at >= 0; at = from[at]) {
    cells.push(at);
    if (over[at] >= 0) {
      cells.push(over[at]);
      bridges.push(over[at]);
    }
  }
  cells.reverse();
  if (cells.length < RIVER.length || bridges.length > RIVER.bridges) return null;
  return { cells, bridges };
}

function ridgeOf(tiles, start, open, random) {
  const { length, turn, wide } = TERRAIN.ridge, size = length[0] + Math.floor(random() * (length[1] - length[0] + 1));
  let at = start, [dx, dy] = DIRS[Math.floor(random() * 4)];
  tiles[at] = 'mountain';
  for (let n = 1; n < size; n++) {
    if (random() < turn) [dx, dy] = random() < 0.5 ? [dy, -dx] : [-dy, dx];
    const x = at % SIZE + dx, y = Math.floor(at / SIZE) + dy, next = y * SIZE + x;
    if (!inside(x, y) || !open(next)) break;
    tiles[next] = 'mountain';
    at = next;
    if (random() < wide) {
      const sx = x + dy, sy = y + dx, side = sy * SIZE + sx;
      if (inside(sx, sy) && open(side)) tiles[side] = 'mountain';
    }
  }
}

function count(spec, random) {
  if (typeof spec === 'number') return random() < spec ? 1 : 0;
  return spec[0] + Math.floor(random() * (spec[1] - spec[0] + 1));
}

function piers(tiles, road, random, keep) {
  const n = PIER.grid, step = SIZE / (n - 1);
  const knot = () => (random() < PIER.bare ? -1 : Math.pow(random(), PIER.curve) * PIER.most);
  const knots = Array.from({ length: n * n }, knot);
  const reach = (x, y) => {
    const ix = Math.min(n - 2, Math.floor(x / step)), iy = Math.min(n - 2, Math.floor(y / step));
    const tx = x / step - ix, ty = y / step - iy, at = (i, j) => knots[j * n + i];
    return Math.round(at(ix, iy) * (1 - tx) * (1 - ty) + at(ix + 1, iy) * tx * (1 - ty)
      + at(ix, iy + 1) * (1 - tx) * ty + at(ix + 1, iy + 1) * tx * ty + (random() - 0.5) * 2 * PIER.jitter);
  };
  const gap = new Array(SIZE * SIZE).fill(Infinity), queue = [];
  road.forEach((at) => {
    gap[at] = 0;
    queue.push(at);
  });
  for (let k = 0; k < queue.length; k++) {
    const at = queue[k], x = at % SIZE, y = Math.floor(at / SIZE);
    for (const [dx, dy] of DIRS) {
      const next = (y + dy) * SIZE + x + dx;
      if (!inside(x + dx, y + dy) || gap[next] <= gap[at] + 1) continue;
      gap[next] = gap[at] + 1;
      queue.push(next);
    }
  }
  const wet = (at) => !road.has(at) && !tiles[at];
  for (let at = 0; at < SIZE * SIZE; at++) {
    if (wet(at) && !keep.has(at) && gap[at] <= reach(at % SIZE, Math.floor(at / SIZE))) tiles[at] = 'pier';
  }
  for (let pass = 0; pass < PIER.smooth; pass++) {
    const fill = [];
    for (let at = 0; at < SIZE * SIZE; at++) {
      if (!wet(at) || keep.has(at)) continue;
      const x = at % SIZE, y = Math.floor(at / SIZE);
      const dry = DIRS.filter(([dx, dy]) => inside(x + dx, y + dy) && !wet((y + dy) * SIZE + x + dx)).length;
      if (dry >= 3) fill.push(at);
    }
    for (const at of fill) tiles[at] = 'pier';
  }
  const seen = new Set();
  for (let at = 0; at < SIZE * SIZE; at++) {
    if (!wet(at) || seen.has(at)) continue;
    const pool = [at];
    seen.add(at);
    for (let k = 0; k < pool.length; k++) {
      const x = pool[k] % SIZE, y = Math.floor(pool[k] / SIZE);
      for (const [dx, dy] of DIRS) {
        const next = (y + dy) * SIZE + x + dx;
        if (inside(x + dx, y + dy) && wet(next) && !seen.has(next)) {
          seen.add(next);
          pool.push(next);
        }
      }
    }
    if (pool.length < PIER.pool) for (const cell of pool) tiles[cell] = 'pier';
  }
  const inland = (at) => tiles[at] === 'pier' && gap[at] >= 2 && !keep.has(at);
  for (let n = count(PIER.pools, random), tries = 0; n > 0 && tries < 20; tries++) {
    const seeds = [];
    for (let at = 0; at < SIZE * SIZE; at++) if (inland(at)) seeds.push(at);
    if (!seeds.length) break;
    const size = count(PIER.size, random), grown = grow(tiles, seeds[Math.floor(random() * seeds.length)], size, '',
      inland, random);
    if (grown.length >= PIER.pool) n--;
    else for (const at of grown) tiles[at] = 'pier';
  }
  for (let at = 0; at < SIZE * SIZE; at++) if (wet(at)) tiles[at] = 'lake';
}

function terrain(path, forks, random, biome) {
  const shape = Object.assign({}, PLAIN, SHAPES[biome]), branch = forks[0].cells;
  const routes = [path].concat(forks.map((fork) => fork.cells));
  const tiles = new Array(SIZE * SIZE).fill(''), road = new Set([].concat(...routes).map(([x, y]) => y * SIZE + x));
  const heart = path[path.length - 1], near = new Set();
  road.forEach((at) => around(at, (next) => near.add(next)));
  const calm = (at) => Math.max(Math.abs(at % SIZE - heart[0]), Math.abs(Math.floor(at / SIZE) - heart[1])) > 2;
  const open = (at) => !road.has(at) && !tiles[at] && calm(at);
  const tunnel = (cells) => {
    for (const [x, y] of cells) tiles[y * SIZE + x] = 'tunnel';
    for (const [x, y] of cells) around(y * SIZE + x, (at) => {
      if (open(at)) tiles[at] = 'mountain';
    });
  };
  if (shape.exits) {
    for (const [[x, y], [nx, ny]] of routes) {
      tiles[y * SIZE + x] = 'tunnel';
      for (const side of [-1, 1]) {
        const sx = x + (ny - y) * side, sy = y + (nx - x) * side;
        if (inside(sx, sy) && open(sy * SIZE + sx)) tiles[sy * SIZE + sx] = 'mountain';
      }
    }
  } else for (const route of routes) tunnel(route.slice(0, 2));
  const straight = [];
  for (let i = Math.max(...forks.map((fork) => fork.merge)) + 3; i < path.length - 6; i++) {
    const [a, b, c] = [path[i - 1], path[i], path[i + 1]];
    if (a[0] - b[0] === b[0] - c[0] && a[1] - b[1] === b[1] - c[1]) straight.push(i);
  }
  if (straight.length && random() < shape.tunnel) {
    const i = straight[Math.floor(random() * straight.length)];
    tunnel(path.slice(i - 1, i + 2));
  }
  const keep = new Set();
  if (shape.twin) {
    const lo = Math.min(path[0][1], branch[0][1]) - 1, hi = Math.max(path[0][1], branch[0][1]) + 1;
    for (let y = Math.max(0, lo); y <= Math.min(SIZE - 1, hi); y++) {
      for (let x = 0; x < 2; x++) if (!road.has(y * SIZE + x)) tiles[y * SIZE + x] = 'mountain';
    }
    for (let y = lo - PIER.open; y <= hi + PIER.open; y++) {
      if (y >= lo && y <= hi || y < 0 || y >= SIZE) continue;
      for (let x = 0; x <= 2; x++) if (!road.has(y * SIZE + x) && !tiles[y * SIZE + x]) keep.add(y * SIZE + x);
    }
  }
  if (shape.sea) {
    for (let at = 0; at < SIZE * SIZE; at++) {
      if (tiles[at] !== 'mountain') continue;
      const x = at % SIZE, y = Math.floor(at / SIZE);
      if (DIRS.some(([dx, dy]) => road.has((y + dy) * SIZE + x + dx) && tiles[(y + dy) * SIZE + x + dx] !== 'tunnel'
        && inside(x + dx, y + dy))) tiles[at] = '';
    }
    piers(tiles, road, random, keep);
    return { tiles, rivers: [] };
  }
  const free = () => {
    const cells = [];
    for (let at = 0; at < SIZE * SIZE; at++) if (open(at)) cells.push(at);
    return cells;
  };
  const pick = (list) => list[Math.floor(random() * list.length)];
  const patches = (kind, [few, many, low, high], seeds = free) => {
    for (let n = few + Math.floor(random() * (many - few + 1)); n > 0; n--) {
      const cells = seeds();
      if (cells.length) grow(tiles, pick(cells), low + Math.floor(random() * (high - low + 1)), kind, open, random);
    }
  };
  if (shape.islands) {
    patches('isle', shape.islands, () => {
      const cells = free(), close = cells.filter((at) => near.has(at));
      return close.length && random() < 0.75 ? close : cells;
    });
    for (let at = 0; at < SIZE * SIZE; at++) {
      if (tiles[at] === 'isle') tiles[at] = '';
      else if (!tiles[at] && !road.has(at) && calm(at)) tiles[at] = 'sky';
    }
  }
  patches('mountain', shape.mountains);
  patches('lake', shape.lakes);
  patches('thicket', shape.thickets);
  for (let n = count(shape.ridges, random); n > 0; n--) {
    const cells = free();
    if (cells.length) ridgeOf(tiles, pick(cells), open, random);
  }
  const [slope, fewSlopes, manySlopes] = shape.foothills;
  if (random() < slope) {
    const slopes = [];
    const rocky = (x, y) => inside(x, y) && tiles[y * SIZE + x] === 'mountain';
    for (let at = 0; at < SIZE * SIZE; at++) {
      const x = at % SIZE, y = Math.floor(at / SIZE);
      if (open(at) && DIRS.some(([dx, dy]) => rocky(x + dx, y + dy))) slopes.push(at);
    }
    for (let n = fewSlopes + Math.floor(random() * (manySlopes - fewSlopes + 1)); n > 0 && slopes.length; n--) {
      tiles[slopes.splice(Math.floor(random() * slopes.length), 1)[0]] = 'hill';
    }
  }
  const rivers = [];
  for (let n = count(shape.rivers, random), tries = 0; n > 0 && tries < 4; tries++) {
    const river = riverOf(tiles, road, axes(routes), calm, random, shape.cross);
    if (!river) continue;
    n--;
    for (const at of river.cells) if (!road.has(at) && tiles[at] !== 'lake') tiles[at] = 'river';
    for (const at of river.bridges) tiles[at] = 'bridge';
    rivers.push(river.cells.map((at) => [at % SIZE, Math.floor(at / SIZE)]));
  }
  const wet = () => tiles.filter((tile) => tile === 'lake' || tile === 'river').length;
  const away = (at) => open(at) && !near.has(at);
  for (let tries = 0; shape.wet && wet() < shape.wet * SIZE * SIZE && tries < 60; tries++) {
    const cells = free().filter(away), [low, high] = TERRAIN.wet;
    if (!cells.length) break;
    grow(tiles, pick(cells), low + Math.floor(random() * (high - low + 1)), 'lake', away, random);
  }
  const [ruinSpec, small, big] = shape.ruins;
  for (let n = count(ruinSpec, random); n > 0; n--) {
    const cells = free();
    if (cells.length) grow(tiles, pick(cells), small + Math.floor(random() * (big - small + 1)), 'ruin', open, random);
  }
  const [crater, few, many] = shape.craters;
  if (random() < crater) {
    for (let n = few + Math.floor(random() * (many - few + 1)); n > 0; n--) {
      const cells = free();
      if (cells.length) tiles[pick(cells)] = 'crater';
    }
  }
  const relics = RELICS[biome] || ['stones'];
  for (let n = count(shape.relics, random); n > 0; n--) {
    const cells = free();
    if (cells.length) tiles[pick(cells)] = pick(relics);
  }
  const [fewest, most, low, high] = shape.hills, hills = fewest + Math.floor(random() * (most - fewest + 1));
  for (let n = 0; n < hills; n++) {
    const seeds = free().filter((at) => near.has(at));
    if (!seeds.length) continue;
    const seed = pick(seeds), amount = low + Math.floor(random() * (high - low + 1));
    if (biome === 'grass') meadowHill(tiles, seed, amount, open, random);
    else grow(tiles, seed, amount, 'hill', open, random);
  }
  const [fewWatches, manyWatches] = shape.watches, placed = [];
  const watches = fewWatches + Math.floor(random() * (manyWatches - fewWatches + 1));
  const apart = (at) => placed.every((other) => Math.max(Math.abs(other % SIZE - at % SIZE),
    Math.abs(Math.floor(other / SIZE) - Math.floor(at / SIZE))) > TERRAIN.watchGap);
  for (let n = 0; n < watches; n++) {
    const seeds = free().filter((at) => near.has(at) && apart(at));
    if (!seeds.length) break;
    const at = pick(seeds);
    tiles[at] = 'watch';
    placed.push(at);
  }
  return { tiles, rivers };
}

function twinned(path, branch) {
  if ([path, branch].some((route) => route[0][0] !== 0 || route[1][0] !== 1 || route[2][0] !== 2)) return false;
  const lo = Math.min(path[0][1], branch[0][1]) - 1, hi = Math.max(path[0][1], branch[0][1]) + 1;
  const exits = new Set([path[0], path[1], branch[0], branch[1]].map(([x, y]) => y * SIZE + x));
  return path.concat(branch).every(([x, y]) => x > 1 || y < lo || y > hi || exits.has(y * SIZE + x));
}

export function makeMap(random = Math.random, wanted = null) {
  const biome = BIOMES.includes(wanted) ? wanted : BIOMES[Math.floor(random() * BIOMES.length)];
  if (biome === 'volcano') return volcanoPlan(random);
  if (biome === 'graveyard') return cemeteryPlan(random);
  for (;;) {
    const nodes = walk(random);
    if (!nodes) continue;
    const found = [];
    if (SHAPES[biome].exits === 3) {
      for (const side of [0, NODES - 1]) {
        const fork = forkOf(nodes, random, null, side, [].concat(...found.map((known) => known.nodes)));
        if (fork && !found.some((known) => known.at === fork.at)) found.push(fork);
      }
      if (found.length < 2) continue;
    } else {
      const fork = forkOf(nodes, random, SHAPES[biome].twin ? nodes[0] : null);
      if (!fork) continue;
      found.push(fork);
    }
    const path = expand(nodes);
    if (SHAPES[biome].inset) {
      const [hx, hy] = path[path.length - 1], [px, py] = path[path.length - 2];
      if (py !== hy || hy === SIZE - 1) continue;
      path.pop();
    }
    const forks = found.map((fork) => {
      const cell = [nodes[fork.at][0] * 2 + 1, nodes[fork.at][1] * 2 + 1];
      return { cells: forkCells(fork, nodes[fork.at]), merge: path.findIndex(([x, y]) => x === cell[0] && y === cell[1]) };
    });
    const branch = forks[0].cells, merge = forks[0].merge;
    const border = ([x, y]) => x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1;
    const straight = ([a, b, c]) => b[0] - a[0] === c[0] - b[0] && b[1] - a[1] === c[1] - b[1];
    if (SHAPES[biome].exits && ([path.slice(1, -1)].concat(forks.map((fork) => fork.cells.slice(1)))
      .some((cells) => cells.some(border)) || ![path].concat(forks.map((fork) => fork.cells)).every(straight))) continue;
    if (SHAPES[biome].twin && !twinned(path, branch)) continue;
    const details=biome==='desert'?desertTerrain([path,branch],random):terrain(path,forks,random,biome);
    if(!details)continue;
    const {tiles,rivers,sand}=details;
    if (SHAPES[biome].exits && [path].concat(forks.map((fork) => fork.cells))
      .some((cells) => cells.slice(1, 3).some(([x, y]) => tiles[y * SIZE + x]))) continue;
    const spots = new Set();
    const road = new Set(path.concat(...forks.map((fork) => fork.cells)).map(([x, y]) => y * SIZE + x));
    const stand = (tile) => !tile || tile === 'hill' || tile === 'watch' || tile === 'pier' || biome === 'snow'
      && (tile === 'lake' || tile === 'river');
    road.forEach((at) => around(at, (next) => {
      if (!road.has(next) && stand(tiles[next])) spots.add(next);
    }));
    if (spots.size < (SHAPES[biome].spots || TERRAIN.spots)) continue;
    const turn = turner(random);
    const flat = turn(Array.from({ length: SIZE * SIZE }, (_, at) => [at % SIZE, Math.floor(at / SIZE)]));
    const turned = new Array(SIZE * SIZE).fill('');
    flat.forEach(([x, y], at) => {
      turned[y * SIZE + x] = tiles[at];
    });
    const branches = forks.map((fork) => ({ cells: turn(fork.cells), merge: fork.merge }));
    if(sand){
      const rotate=i=>flat[i][1]*SIZE+flat[i][0];
      sand.dunes=sand.dunes.map(group=>group.map(rotate));
      sand.water=sand.water.map(rotate);
    }
    return { ...(sand?{sand}:{}), path: turn(path), branch: branches[0].cells, merge, branches, tiles: turned, biome, rivers: rivers.map(turn) };
  }
}

export function pathCells(path) {
  return new Set(path.map(([x, y]) => y * SIZE + x));
}

export function coverage(path, range) {
  const score = new Float64Array(SIZE * SIZE);
  reach(path, range).forEach((list, at) => {
    score[at] = list.length;
  });
  return score;
}

export function reach(path, range) {
  const lists = Array.from({ length: SIZE * SIZE }, () => []), r2 = range * range, from = Math.floor(range);
  path.forEach(([px, py], i) => {
    for (let y = py - from; y <= py + from; y++) {
      for (let x = px - from; x <= px + from; x++) {
        if (inside(x, y) && (x - px) * (x - px) + (y - py) * (y - py) <= r2) lists[y * SIZE + x].push(i);
      }
    }
  });
  return lists;
}

function cemeteryPlan(random) {
  const bit = () => Math.floor(random()*2);
  const [a,b,c,d,e] = [1,5,9,13,17].map(x => x+bit());
  const modes=[[1,1],[1,2],[2,1],[2,2],[0,1],[1,0],[2,0],[0,2],[1,3],[2,3]];
  const [westGate,eastGate]=modes[Math.floor(random()*modes.length)];
  const lower=eastGate>=2, r=lower?14:15+bit(), y=eastGate===3?5:4+bit();
  const tiles=Array(SIZE*SIZE).fill('');
  function walk(x,...points) {
    let z=0;
    const cells=[[x,z]];
    for (const [u,v] of points) while (x!==u || z!==v) {
      x+=Math.sign(u-x);
      z+=Math.sign(v-z);
      cells.push([x,z]);
    }
    return cells;
  }
  const pick=(lo,hi)=>lo+Math.floor(random()*(hi-lo+1));
  const turn=pick(0,3);
  const mid=pick(8,11),join=pick(12,13),upper=pick(7,8);
  const west=westGate===2?3:pick(1,3),east=lower?16:pick(17,18),innerL=Math.max(5,mid-pick(2,4)),innerR=Math.min(14,mid+pick(2,4));
  const leftTurn=bit() ? [[b,upper],[west,upper],[west,10],[innerL,10],[innerL,join]] :
    [[b,upper],[8,upper],[8,10],[west,10],[west,join]];
  const rightTurn=bit() ? [[r,upper],[east,upper],[east,10],[innerR,10],[innerR,join]] :
    [[r,upper],[11,upper],[11,10],[east,10],[east,join]];
  const side=bit(),end=side?pick(westGate===2?4:1,6):pick(13,lower?15:18),far=side?pick(14,lower?16:18):pick(westGate===2?3:1,5);
  const finish=pick(0,2);
  const tail=finish===0?[[mid,16],[end,16],[end,18]]:
    finish===1?[[mid,15],[far,15],[far,18],[end,18]]:
    [[mid,15],[end,15],[end,18],[mid,18]];
  const path=walk(b,...leftTurn,[mid,join],...tail);
  const merge=path.findIndex(([x,z])=>x===mid && z===join);
  const left=x=>({cells:walk(x,[x,y],[b,y]).slice(0,-1),merge:y});
  const right=x=>({cells:walk(x,[x,y],[r,y],...rightTurn,[mid,join]).slice(0,-1),merge});
  function feeder(mode,x,edge,meeting){
    if(!mode)return walk(x,[x,y],[meeting,y]);
    if(mode===1)return walk(edge,[edge,y],[meeting,y]).slice(y);
    const column=edge===0?1:18;
    return walk(column,[column,19]).slice(y).reverse().concat(walk(column,[column,y],[meeting,y]).slice(y+1));
  }
  const westPath=feeder(westGate,a,0,b),eastPath=feeder(eastGate,e,19,r);
  const other=eastGate===3?walk(19,[19,2],[r,2],[r,y]).slice(2):walk(d,[d,y],[r,y]);
  const shared=walk(r,...rightTurn,[mid,join]).slice(y+1,-1);
  const branches=[{cells:westPath.slice(0,-1),merge:y},left(c),
    {cells:other.concat(shared),merge},{cells:eastPath.concat(shared.map(cell=>cell.slice())),merge}];
  branches[3].link={lane:3,at:eastPath.length-1,to:other.length-1};
  for(const lane of [path,...branches.map(f=>f.cells)]){
    const [[x,z],[u,v]]=lane,dx=u-x,dy=v-z;
    for(let k=-1;k<=1;k++)
      tiles[(z+k*dx)*SIZE+x-k*dy]=k?'crypt':'tunnel';
  }
  const styles=[0,1,2,3,4];
  for(let i=4;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [styles[i],styles[j]]=[styles[j],styles[i]];
  }

  const road=new Set([path,...branches.map(f=>f.cells)].flat().map(([x,y])=>y*SIZE+x));
  function reserve(x,y,w,h,tile){
    if(x+w>SIZE||y+h>SIZE)return false;
    const cells=[];
    for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++){
      const at=j*SIZE+i;
      if(road.has(at)||tiles[at])return false;
      cells.push(at);
    }
    for(const i of cells)tiles[i]=tile;
    return true;
  }

  const plots=[];
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)plots.push([x,y]);
  for(let i=plots.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [plots[i],plots[j]]=[plots[j],plots[i]];
  }
  const fences=[];
  const patterns=[
    [[0,0],[1,0],[2,0],[3,0]],
    [[0,0],[0,1],[0,2],[0,3]],
    [[0,0],[0,1],[0,2],[1,2],[2,2]],
    [[0,0],[1,0],[1,1],[2,1],[3,1]],
    [[0,0],[0,1],[1,1],[2,1],[2,0]]
  ];
  for(const style of [4,3,2,0,1]){
    const cells=patterns[style];
    const start=(style*79+turn*43)%plots.length;
    let placed=false;
    for(const gap of [4,3,2,1]){
      for(let k=0;k<plots.length&&!placed;k++){
        const [x,y]=plots[(start+k)%plots.length];
        for(let r=0;r<(style<2?1:4);r++){
          const spin=(x+y+style+r)%4;
          const run=cells.map(([u,v])=>{
            if(style>=2)for(let j=0;j<spin;j++)[u,v]=[-v,u];
            return [x+u,y+v];
          });
          if(run.some(([u,v])=>u<0||v<0||u>=SIZE||v>=SIZE||road.has(v*SIZE+u)||tiles[v*SIZE+u]))continue;
          if(run.some(([u,v])=>fences.some(f=>f.cells.some(([a,b])=>Math.hypot(a-u,b-v)<gap))))continue;
          for(const [u,v] of run)tiles[v*SIZE+u]='rail';
          fences.push({style,cells:run});
          placed=true;
          break;
        }
      }
      if(placed)break;
    }
  }

  let graves=0;
  for(const [x,y] of plots){
    if(reserve(x,y,1,1,'grave'))graves++;
    if(graves===18)break;
  }

  for(let k=0;k<turn;k++){
    const spin=cell=>{const [x,y]=cell;cell[0]=SIZE-1-y;cell[1]=x;};
    path.forEach(spin);
    branches.forEach(f=>f.cells.forEach(spin));
    const old=tiles.slice();
    old.forEach((tile,i)=>{tiles[(i%SIZE)*SIZE+SIZE-1-Math.floor(i/SIZE)]=tile;});

    for(const f of fences)f.cells.forEach(spin);
  }
  const used=new Set(path.concat(...branches.map(f=>f.cells)).map(([x,y])=>y*SIZE+x));
  const candidates=[];
  for(const spacing of [3,2,1]){
    for(const [x,y] of plots){
      if(candidates.length===12)break;
      const at=y*SIZE+x;
      if(used.has(at)||tiles[at]||x===0||y===0||x===SIZE-1||y===SIZE-1)continue;
      if(candidates.some(([u,v])=>Math.hypot(u-x,v-y)<4))continue;
      let clear=true;
      for(let i=0;i<tiles.length;i++){
        if(tiles[i]&&Math.hypot(i%SIZE-x,Math.floor(i/SIZE)-y)<spacing){clear=false;break;}
      }
      if(clear)candidates.push([x,y]);
    }
  }
  const props=[1,3,4,6,7,8,9,10,11].map(i=>candidates[i]).filter(Boolean);
  for(const [x,y] of props)tiles[y*SIZE+x]='grave';
  const vegetation=[];
  function plant(kind,count,lo,hi){
    const span=kind==='yew'?2:1;
    let placed=0;
    for(const spacing of [2,1,0]){
      for(const [x,y] of plots){
        const rim=Math.min(x,y,SIZE-span-x,SIZE-span-y);
        if(rim<lo||rim>hi)continue;
        const cells=[];
        for(let i=0;i<span;i++)for(let j=0;j<span;j++)cells.push((y+j)*SIZE+x+i);
        if(cells.some(at=>tiles[at]||used.has(at)))continue;
        if(vegetation.some(([u,v,,,n])=>Math.max(u-x-span,x-u-n,v-y-span,y-v-n)<spacing))continue;
        cells.forEach(at=>tiles[at]=kind);
        vegetation.push([x,y,kind,(vegetation.length+turn)%6,span]);
        if(++placed===count)break;
      }
      if(placed===count)break;
    }
  }
  plant('yew',9,0,1);
  plant('yew',2,2,4);
  plant('yew',1,5,9);
  plant('bramble',14,0,9);

  return {biome:'graveyard',tiles,path,branches,branch:branches[0].cells,merge:y,rivers:[],
    cemetery:{vegetation,props,turn,fences,styles,seed:Math.floor(random()*2147483647)}};
}

function desertTerrain(routes,random){
 const [a,b]=routes.map(r=>r[0]);
 if(Math.hypot(a[0]-b[0],a[1]-b[1])<5)return null;
 const tiles=Array(SIZE*SIZE).fill(''),road=new Set(routes.flat().map(([x,y])=>y*SIZE+x));
 const forbidden=new Set(road);
 for(const [[x,y],[u,v]] of routes){
  tiles[y*SIZE+x]='tunnel';
  for(const d of [-1,1]){
   const a=x+d*(v-y),b=y+d*(u-x);
   if(!inside(a,b)||road.has(b*SIZE+a))return null;
   tiles[b*SIZE+a]='mountain';forbidden.add(b*SIZE+a);
  }
 }
 const cells=tiles.map((_,i)=>i),open=i=>!forbidden.has(i);
 const candidates=shuffled(cells.filter(i=>open(i)&&i%SIZE>=2&&i%SIZE<SIZE-2&&i>=2*SIZE&&i<(SIZE-2)*SIZE),random);
 const pool=candidates.find(i=>{
  let free=0;around(i,j=>{if(open(j))free++});return free===8;
 });
 if(pool==null)return null;
 const water=[pool],shore=new Set(),limit=5+Math.floor(random()*6);
 const dist=(i,j)=>Math.hypot(i%SIZE-j%SIZE,Math.floor(i/SIZE)-Math.floor(j/SIZE));
 while(water.length<limit){
  const next=cells.filter(i=>open(i)&&!water.includes(i)&&dist(i,pool)<2.8&&water.some(j=>dist(i,j)===1));
  if(!next.length)break;
  const priority=i=>dist(pool,i)+random()*1.45;
  water.push(next.map(i=>[i,priority(i)]).sort((a,b)=>a[1]-b[1])[0][0]);
 }
 for(const i of water){
  tiles[i]='lake';forbidden.add(i);
  around(i,j=>{if(!road.has(j))shore.add(j)});
 }
 for(const i of shore)forbidden.add(i);
 const dunes=[];
 for(const i of shuffled(cells.filter(open),random)){
  if(!open(i))continue;
  const x=i%SIZE,y=Math.floor(i/SIZE),a=random()*.96-.48,rx=2.1+random()*1.38,ry=1.24+random()*.8;
  const group=cells.filter(j=>{
   if(!open(j))return false;
   const dx=j%SIZE-x,dy=Math.floor(j/SIZE)-y;
   const u=(dx*Math.cos(a)+dy*Math.sin(a))/rx,v=(dy*Math.cos(a)-dx*Math.sin(a))/ry;
   return u*u+(v-.56*u*u)**2<1.1;
  });
  const connected=new Set([i]);
  for(const j of connected)for(const n of group)if(dist(n,j)===1)connected.add(n);
  if(connected.size<8||![...connected].some(j=>[...road].some(k=>dist(j,k)===1)))continue;
  for(const j of connected){tiles[j]='hill';forbidden.add(j);around(j,k=>forbidden.add(k))}
  dunes.push([...connected]);
  if(dunes.length>=6)break;
 }
 if(dunes.length<4)return null;
 return {tiles,rivers:[],sand:{dunes,water,seed:Math.floor(random()*2147483646)}};
}

function volcanoPlan(r){
 const pick=(a,b)=>a+Math.floor(r()*(b-a+1)),flip=r()<.5,fx=r()<.5,fy=r()<.5;
 function turn([x,y]){if(flip)[x,y]=[y,x];return [fx?19-x:x,fy?19-y:y]}
 const id=([x,y])=>x+y*20;
 function trace(...nodes){
  const out=[nodes[0]];
  let [x,y]=nodes[0];
  for(const [u,v] of nodes.slice(1))while(x!==u||y!==v){
   if(x!==u)x+=Math.sign(u-x);else y+=Math.sign(v-y);
   out.push([x,y]);
  }
  return out.map(turn);
 }
 const valid=([x,y])=>x>=1&&y>=1&&x<=18&&y<=18&&Math.hypot(x-.5,y-.5)>7.1;
 const key=([x,y])=>x+20*y,last=a=>a[a.length-1];
 function choices([x,y],used){
  return [[x+2,y],[x-2,y],[x,y+2],[x,y-2]].filter(p=>valid(p)&&!used.has(key(p)));
 }
 let path,branch,merge;
 for(let trial=0;trial<150&&!path;trial++){
  const spine=[[6,2],[8,2]],used=new Set([46,48,122]);
  const target=pick(13,23);
  while(spine.length<30){
   const end=last(spine);
   if(key(end)===162)break;
   const opts=choices(end,used).map(p=>{
    const d=Math.abs(p[0]-2)+Math.abs(p[1]-8);
    return [p,r()*6+(spine.length<target-5?-.45:1.2)*d];
   }).sort((a,b)=>a[1]-b[1]);
   if(!opts.length)break;
   spine.push(opts[0][0]);used.add(key(last(spine)));
  }
  if(key(last(spine))!==162||spine.length<12)continue;
  spine.push([2,6]);
  for(let n=0;n<36;n++){
   const at=pick(Math.ceil(spine.length*.31),Math.floor(spine.length*.69));
   const tail=[spine[at]],taken=new Set(used),goal=pick(12,23);
   while(tail.length<=goal){
    const opts=choices(last(tail),taken);
    if(!opts.length)break;
    const next=opts[pick(0,opts.length-1)];taken.add(key(next));tail.push(next);
   }
   if(tail.length<12||Math.min(at,spine.length-at-1)+tail.length<22)continue;
   if(Math.hypot(...last(tail))<13)continue;
   path=trace(...spine.slice(0,at),...tail);
   branch=trace(...spine.slice(at).reverse());branch.pop();merge=2*at;break;
  }
 }
 if(!path){
  path=trace([6,2],[16,2],[16,6],[10,6],[10,10],[18,10],[18,14],[2,14],[2,18],[18,18]);
  merge=22;branch=trace([2,6],[2,12],[6,12],[6,8],[8,8],[8,10],[9,10]);
 }
 const tiles=Array(400).fill(''),road=new Set([...path,...branch].map(id));
 for(let x=0;x<7;x++)for(let y=0;y<7;y++)if(Math.hypot(x-.5,y-.5)<6.15)tiles[id(turn([x,y]))]='mountain';
 for(const p of [path[0],branch[0]])tiles[id(p)]='tunnel';
 const flows=[],pools=[];
 for(let k=0;k<2;k++){
  const phase=r()*6,drift=r()*.45;
  let prev;
  for(let i=0;i<=160;i++){
   const a=3+i/10,h=3+(a-3)*drift+1.55*Math.sin(a*.69+phase)+.6*Math.sin(a*1.55);
   const p=turn(k?[h,a]:[a,h]);
   if(!prev||id(prev)!==id(p.map(Math.round))){prev=p.map(Math.round);flows.push(prev)}
  }
 }
 const free=p=>!road.has(id(p))&&!tiles[id(p)];
 for(const p of flows)if(free(p))tiles[id(p)]='river';
 for(let n=0;n<500&&pools.length<4;n++){
  const x=pick(1,18),y=pick(1,18),lake=[];
  for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++)if(free([a,b]))lake.push([a,b]);
  if(lake.length<6||pools.some(([u,v])=>Math.hypot(x-u,y-v)<5))continue;
  pools.push([x,y]);for(const p of lake)tiles[id(p)]='lake';
 }
 const sources=[],trail=[],seed=pick(1,999999),center=turn([.5,.5]);
 tiles.forEach((tile,i)=>{if(tile==='lake'||tile==='river')sources.push([i%20,Math.floor(i/20)])});
 for(const cells of [path,branch])cells.forEach(([x,y],i)=>{
  const [u,v]=cells[i+1]||[x,y];trail.push([x,y],[(x+u)/2,(y+v)/2]);
 });
 const molten=(x,y,springs,bends)=>{
  const px=x*30+15,py=y*30+15,m=noise(px/15,py/13,seed+7)-.5,f=noise(px/4,py/4,seed+9)-.5;
  if(bends.some(([u,v])=>Math.hypot(u-x,v-y)*30<19-m*5-f*3))return false;
  const slope=Math.min(1,Math.max(0,(214-Math.hypot(x-center[0],y-center[1])*30)/52));
  const heat=springs.reduce((sum,[u,v])=>sum+Math.exp(-((u-x)**2+(v-y)**2)*900/470),0);
  return heat+m*.42+f*.27-2.4*slope*slope*(3-2*slope)>.72;
 };
 tiles.forEach((tile,i)=>{
  if(tile||road.has(i))return;
  const x=i%20,y=Math.floor(i/20),close=([u,v])=>Math.max(Math.abs(u-x),Math.abs(v-y))<=2;
  const springs=sources.filter(close),bends=trail.filter(close);
  let wet=0;
  if(springs.length)for(let k=0;k<100;k++)if(molten(x-.45+k%10*.1,y-.45+Math.floor(k/10)*.1,springs,bends))wet++;
  if(wet>=10)tiles[i]='lake';
 });
 return {path,branch,merge,branches:[{cells:branch,merge}],tiles,biome:'volcano',rivers:[],volcano:{center,sources,seed}};
}

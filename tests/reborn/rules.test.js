import { test, eq, ok, no } from './harness.js';
import { renderLeaders } from '../../site/reborn/js/leaders.js';
import {
  PlayTracker, chatEvent, chatNote, loadLeaders, playNote, reportChat, reportPlay, reportRun, runNote,
} from '../../site/reborn/js/stats.js';
import { seeded } from './fixtures.js';
import { BIOMES, SIZE, cellName, coverage, makeMap, parseCell } from '../../site/reborn/js/field.js';
import { MIGHT, MOBS, STAT, TEMPO, WAVE, crowdFactor, eliteCount, rollTempo, waveHp, waveReward,
  waveSpawns } from '../../site/reborn/js/balance.js';
import { CLASSES, CLASS_BY_ID, STONE_CHANCE, choiceOf, describe, mastery, mightOf, poolOf, scaled,
  skinOf, styleOf }
  from '../../site/reborn/js/classes.js';
import { ASCEND_AT, BOONS, DIVINE, OUTCOMES, RARITIES, TIER_STEPS, boonMods, boonOf, makeWeapon, spin, upgrade,
  weaponPower } from '../../site/reborn/js/gacha.js';
import { clean, fromQuery, toQuery, DEFAULTS } from '../../site/reborn/js/config.js';

test('клетка: буква и число в любом порядке, английская раскладка и лишние знаки в конце', () => {
  eq(parseCell('к7'), { x: 9, y: 6 });
  eq(parseCell('!К7'), { x: 9, y: 6 });
  eq(parseCell('r7'), { x: 9, y: 6 });
  eq(parseCell('7к'), { x: 9, y: 6 });
  eq(parseCell(' б 3 '), { x: 1, y: 2 });
  eq(parseCell('ф20'), { x: 19, y: 19 });
  eq(parseCell('F1'), { x: 0, y: 0 });
  const keys = 'f,dult;pbrkvyjghcnea';
  Array.from(keys).forEach((key, x) => eq(parseCell(key + '5'), { x, y: 4 }, key));
  for (const text of ['а1\\', 'а1.', 'f1]', 'а1ъ', '1а/']) eq(parseCell(text), { x: 0, y: 0 }, text);
  for (const text of ['<3', ':3', '7,', '7;', 'встань на а3']) eq(parseCell(text), null, text);
  eq(cellName(9, 6), 'К7');
});

test('клетка: чужое не принимается', () => {
  for (const text of ['а0', 'а21', 'й5', 'ё3', 'привет', 'к', '7', 'к7 привет', '!играть', '']) {
    eq(parseCell(text), null, text);
  }
});

const edge = ([x, y]) => x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1;
const key = ([x, y]) => y * SIZE + x;
const touching = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

test('карта: главная дорога от края до края, без самопересечений и касаний, длина в пределах', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { path, biome } = makeMap(seeded(seed)), seen = new Set(), inset = ['grass', 'sea', 'desert'].includes(biome);
    if (biome === 'graveyard' || biome === 'volcano') continue;
    ok(path.length >= (inset ? 65 : 66) && path.length <= 74, 'длина ' + path.length);
    ok(edge(path[0]) && edge(path[path.length - 1]) !== inset, 'вход у края, сердце у края или на клетку от него');
    path.forEach(([x, y], i) => {
      ok(x >= 0 && y >= 0 && x < SIZE && y < SIZE, 'внутри поля');
      no(seen.has(y * SIZE + x), 'клетка дважды');
      seen.add(y * SIZE + x);
      if (i) eq(Math.abs(x - path[i - 1][0]) + Math.abs(y - path[i - 1][1]), 1, 'шаг в соседнюю клетку');
    });
    const index = new Map(path.map(([x, y], i) => [y * SIZE + x, i]));
    path.forEach(([x, y], i) => {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = index.get((y + dy) * SIZE + x + dx);
        if (j !== undefined && x + dx >= 0 && x + dx < SIZE) eq(Math.abs(i - j), 1, 'касание дороги');
      }
    });
  }
});

test('карта кладбища: пять входов из склепов, дороги непрерывны, на могилах и оградах дороги нет', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { path, branches, tiles, cemetery } = makeMap(seeded(seed), 'graveyard');
    ok(cemetery, 'план кладбища');
    eq(branches.length, 4, 'пять входов');
    for (const lane of [path].concat(branches.map((fork) => fork.cells))) {
      eq(tiles[key(lane[0])], 'tunnel', 'вход — склеп');
      lane.forEach(([x, y], i) => {
        ok(x >= 0 && y >= 0 && x < SIZE && y < SIZE, 'внутри поля');
        if (i) eq(Math.abs(x - lane[i - 1][0]) + Math.abs(y - lane[i - 1][1]), 1, 'шаг в соседнюю клетку');
        if (i) no(['grave', 'rail', 'yew', 'bramble'].includes(tiles[key([x, y])]), 'дорога не идёт по могилам');
      });
    }
  }
});

test('карта: второй вход — от другого края, вливается в главную дорогу примерно посередине', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { path, branch, merge, biome } = makeMap(seeded(seed)), main = new Set(path.map(key));
    if (biome === 'graveyard' || biome === 'volcano') continue;
    ok(branch.length >= 7, 'вторая дорога не короче семи клеток: ' + branch.length);
    ok(edge(branch[0]) && key(branch[0]) !== key(path[0]), 'начало у края, не там же, где первая');
    ok(merge >= path.length * 0.3 && merge <= path.length * 0.65, 'слияние посередине: ' + merge);
    ok(touching(branch[branch.length - 1], path[merge]), 'упирается в главную дорогу');
    branch.forEach((cell, i) => {
      no(main.has(key(cell)), 'по главной не идёт');
      if (i) ok(touching(cell, branch[i - 1]), 'шаг в соседнюю клетку');
      if (i < branch.length - 1) no(path.some((other) => touching(other, cell)), 'главную не задевает');
    });
  }
});

test('карта: мобы выходят из гор — первые клетки обеих дорог в тоннеле; на дороге нет гор и озёр', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { path, branches, tiles, biome } = makeMap(seeded(seed)), branch = [].concat(...branches.map((fork) => fork.cells));
    ok(BIOMES.includes(biome));
    if (biome === 'graveyard' || biome === 'volcano') continue;
    for (const start of [path].concat(branches.map((fork) => fork.cells))) {
      const deep = biome === 'grass' || biome === 'desert' ? 1 : 2;
      eq(start.slice(0, deep).map((cell) => tiles[key(cell)]), Array(deep).fill('tunnel'));
      ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tiles[key([start[deep - 1][0] + dx, start[deep - 1][1] + dy])]
        === 'mountain'), 'у входа гора');
    }
    for (const cell of path.concat(branch)) ok(['', 'tunnel', 'bridge'].includes(tiles[key(cell)]), 'дорога свободна');
    const road = new Set(path.concat(branch).map(key)), hills = [];
    tiles.forEach((tile, at) => {
      if (tile === 'hill') hills.push(at);
      if (tile === 'tunnel') ok(road.has(at), 'тоннель — только на дороге');
    });
    if (biome === 'sea') continue;
    ok(hills.length >= 1 && hills.length <= (biome === 'desert' ? 110 : 60), 'холмы — группами: ' + hills.length);
    ok(hills.some((at) => path.concat(branch).some(([x, y]) => Math.abs(x - at % SIZE) <= 1
      && Math.abs(y - Math.floor(at / SIZE)) <= 1)), 'холм у дороги');
    ok(tiles.includes('mountain'));
  }
});

test('карта: руины, кратеры и древности — изредка, не на дороге; расщелин нет; мост — только через реку', () => {
  const seen = new Map(), relics = { graveyard: ['crypt'],
    ruins: ['well', 'house', 'stones'] };
  for (let seed = 1; seed <= 120; seed++) {
    const { path, branches, tiles, biome } = makeMap(seeded(seed)), road = new Set(path.concat(...branches.map((fork) => fork.cells)).map(key));
    const tile = (x, y) => (x >= 0 && y >= 0 && x < SIZE && y < SIZE ? tiles[y * SIZE + x] : '');
    tiles.forEach((kind, at) => {
      if (!kind) return;
      seen.set(kind, (seen.get(kind) || 0) + 1);
      const x = at % SIZE, y = Math.floor(at / SIZE);
      if (['ruin', 'crater', 'stones', 'bones', 'crypt', 'well', 'house', 'thicket', 'sky', 'pier'].includes(kind)) {
        no(road.has(at), kind + ' на дороге');
      }
      if (['stones', 'bones', 'crypt', 'well', 'house'].includes(kind)) {
        ok((relics[biome] || ['stones']).includes(kind), 'древность своего края');
      }
      if (kind !== 'bridge') return;
      ok(road.has(at), 'мост — только на дороге');
      const gap = ['river', 'lake'];
      ok(gap.includes(tile(x - 1, y)) && gap.includes(tile(x + 1, y)) || gap.includes(tile(x, y - 1))
        && gap.includes(tile(x, y + 1)), 'мост перекрывает реку с обеих сторон');
    });
  }
  for (const kind of ['ruin', 'crater']) ok(seen.get(kind) > 0, 'встречается: ' + kind);
  no(seen.has('chasm'), 'расщелин нет');
  ok(seen.get('stones') + (seen.get('bones') || 0) + (seen.get('crypt') || 0) > 0, 'встречаются древности');
});

test('карта: одна и та же при одном зерне, биомы встречаются все', () => {
  eq(makeMap(seeded(5)), makeMap(seeded(5)));
  const seen = new Set();
  for (let seed = 1; seed <= 120; seed++) seen.add(makeMap(seeded(seed)).biome);
  eq(seen.size, BIOMES.length);
  for (const biome of BIOMES) eq(makeMap(seeded(3), biome).biome, biome, 'карта нужного края');
});

test('карты краёв: болота — четверть карты, в пустыне один оазис, в джунглях листва, в руинах развалины', () => {
  const share = (biome, kinds) => {
    let all = 0;
    for (let seed = 1; seed <= 6; seed++) all += makeMap(seeded(seed), biome).tiles.filter((t) => kinds.includes(t)).length;
    return all / 6 / (SIZE * SIZE);
  };
  const wet = share('swamp', ['lake', 'river']);
  ok(wet >= 0.22 && wet <= 0.32, 'болото: ' + wet);
  ok(share('grass', ['lake', 'river']) < 0.15, 'на лугу воды меньше');
  eq(share('desert', ['river']), 0, 'в пустыне рек нет');
  ok(share('desert', ['hill']) > share('grass', ['hill']), 'в пустыне барханов больше');
  ok(share('jungle', ['thicket']) > 0.05, 'в джунглях листва');
  ok(share('ruins', ['ruin', 'well', 'house']) > share('grass', ['ruin', 'well', 'house']) * 3, 'в руинах развалины');
  ok(share('canyon', ['mountain']) > share('grass', ['mountain']) * 2, 'в каньоне скалы');
  ok(share('snow', ['lake']) < share('grass', ['lake']) + 0.02 && share('snow', ['river']) === 0, 'в арктике редкие озёра');
});

test('карта пустыни: два входа, оазис из 5–10 клеток, 4–6 барханов у дороги', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { path, branches, tiles, rivers, sand } = makeMap(seeded(seed), 'desert');
    const road = path.concat(...branches.map((fork) => fork.cells));
    const cells = (kind) => tiles.map((tile, at) => (tile === kind ? at : -1)).filter((at) => at >= 0);
    const order = (list) => list.slice().sort((a, b) => a - b);
    const nearRoad = (at) => road.some((cell) => touching(cell, [at % SIZE, Math.floor(at / SIZE)]));
    eq([branches.length, rivers.length, cells('tunnel').length], [1, 0, 2], 'два входа, рек нет');
    ok(Math.hypot(path[0][0] - branches[0].cells[0][0], path[0][1] - branches[0].cells[0][1]) >= 5, 'входы не рядом');
    eq(order(sand.water), cells('lake'), 'оазис там же, где вода');
    ok(sand.water.length >= 5 && sand.water.length <= 10, 'клеток воды: ' + sand.water.length);
    eq(order([].concat(...sand.dunes)), cells('hill'), 'барханы — холмы');
    ok(sand.dunes.length >= 4 && sand.dunes.length <= 6, 'барханов: ' + sand.dunes.length);
    for (const dune of sand.dunes) ok(dune.length >= 8 && dune.some(nearRoad), 'большой и у дороги');
    ok(tiles.every((tile) => ['', 'tunnel', 'mountain', 'lake', 'hill'].includes(tile)), 'больше ничего');
  }
});

test('карта вулкана: кратер в углу, два выхода из его склона, дороги не пересекаются, лава не на дороге', () => {
  const centers = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const { path, branches, branch, merge, tiles, rivers, volcano } = makeMap(seeded(seed), 'volcano'), main = new Set(path.map(key));
    const [cx, cy] = volcano.center, far = ([x, y]) => Math.hypot(x - cx, y - cy);
    centers.add(cx + ':' + cy);
    eq([branches.length, rivers.length, tiles.filter((tile) => tile === 'tunnel').length], [1, 0, 2], 'два выхода, мостов нет');
    ok(path.length >= 40 && path.length <= 110, 'длина ' + path.length);
    ok(merge >= 6 && path.length - merge >= 22, 'после слияния ещё долгий путь: ' + merge + ' из ' + path.length);
    ok(touching(branch[branch.length - 1], path[merge]), 'вливается в главную дорогу');
    for (const lane of [path, branch]) {
      eq(tiles[key(lane[0])], 'tunnel', 'выход — пещера');
      ok(far(lane[0]) < 8, 'в склоне вулкана');
      eq(new Set(lane.map(key)).size, lane.length, 'без самопересечений');
      lane.forEach(([x, y], i) => {
        ok(x >= 0 && y >= 0 && x < SIZE && y < SIZE, 'внутри поля');
        if (i) ok(touching([x, y], lane[i - 1]), 'шаг в соседнюю клетку');
        if (i) eq(tiles[key([x, y])], '', 'дорога свободна');
      });
    }
    for (const cell of branch) no(main.has(key(cell)), 'вторая дорога по главной не идёт');
    ok(far(path[path.length - 1]) > 12, 'сердце далеко от вулкана');
    ok(tiles.every((tile) => ['', 'tunnel', 'mountain', 'lake', 'river'].includes(tile)), 'больше ничего');
    ok(tiles.filter((tile) => tile === 'lake' || tile === 'river').length >= 25, 'лава есть');
  }
  eq(centers.size, 4, 'вулкан бывает в любом углу');
});

test('карта моря: всё — вода; подмостки на 0–3 клетки от дороги; воды — куски не меньше 5 клеток; пещер нет', () => {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let seed = 1; seed <= 12; seed++) {
    const { path, branch, tiles } = makeMap(seeded(seed), 'sea'), road = new Set(path.concat(branch).map(key));
    tiles.forEach((tile, at) => {
      if (!road.has(at)) ok(['lake', 'pier', 'mountain'].includes(tile), 'вода или подмостки: ' + tile);
    });
    eq(tiles.filter((tile) => tile === 'tunnel').length, branch.length ? 4 : 2, 'только выходы мобов, без пещер посреди дороги');
    const gap = new Array(SIZE * SIZE).fill(Infinity), queue = Array.from(road);
    for (const at of road) gap[at] = 0;
    for (let k = 0; k < queue.length; k++) {
      const at = queue[k], x = at % SIZE, y = Math.floor(at / SIZE);
      for (const [dx, dy] of dirs) {
        const next = (y + dy) * SIZE + x + dx;
        if (x + dx < 0 || y + dy < 0 || x + dx >= SIZE || y + dy >= SIZE || gap[next] <= gap[at] + 1) continue;
        gap[next] = gap[at] + 1;
        queue.push(next);
      }
    }
    const piers = tiles.map((tile, at) => (tile === 'pier' ? gap[at] : 0)).filter(Boolean);
    ok(piers.filter((gap) => gap > 3).length <= piers.length * 0.1, 'подмостки — до 3 клеток от дороги');
    ok(road.size + piers.length < SIZE * SIZE * 0.85, 'вода есть');
    const seen = new Set();
    tiles.forEach((tile, at) => {
      if (tile !== 'lake' || seen.has(at)) return;
      const pool = [at];
      seen.add(at);
      for (let k = 0; k < pool.length; k++) {
        const x = pool[k] % SIZE, y = Math.floor(pool[k] / SIZE);
        for (const [dx, dy] of dirs) {
          const next = (y + dy) * SIZE + x + dx;
          if (x + dx < 0 || y + dy < 0 || x + dx >= SIZE || y + dy >= SIZE || tiles[next] !== 'lake' || seen.has(next)) continue;
          seen.add(next);
          pool.push(next);
        }
      }
      ok(pool.length >= 5, 'нет луж меньше 5 клеток: ' + pool.length);
    });
  }
});

test('карта небесных островов: вокруг небо, стоять можно только на островах', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { path, branch, tiles } = makeMap(seeded(seed), 'sky'), road = new Set(path.concat(branch).map(key));
    const sky = tiles.filter((tile) => tile === 'sky').length, land = tiles.filter((t, at) => !t && !road.has(at)).length;
    ok(sky > land, 'неба больше, чем островов: ' + sky + ' / ' + land);
    ok(land >= 40, 'острова есть: ' + land);
  }
});

test('охват клетки: сколько клеток дороги в радиусе', () => {
  const score = coverage([[5, 5]], 1);
  eq(score[5 * SIZE + 5], 1);
  eq(score[5 * SIZE + 6], 1);
  eq(score[6 * SIZE + 6], 0);
});

test('волны: босс на десятой, мобов больше со временем, элитные — случайно и чем дальше, тем чаще', () => {
  ok(waveSpawns(10).some((s) => s.type === 'boss'));
  no(waveSpawns(5).some((s) => s.type === 'elite'), 'элитные в плане волны больше не стоят');
  const average = (wave) => {
    const random = seeded(wave);
    let sum = 0, many = 0;
    for (let i = 0; i < 4000; i++) {
      const count = eliteCount(wave, random);
      sum += count;
      if (count >= 2) many += 1;
    }
    return { mean: sum / 4000, many: many / 4000 };
  };
  eq(average(1).mean, 0, 'на первых волнах элитных нет');
  ok(average(5).mean > 0.1 && average(5).mean < average(40).mean, 'с каждой волной чаще');
  ok(average(40).many > 0.1, 'бывает и по двое-трое');
  ok(waveReward(20).coins > waveReward(1).coins, 'награда за волну растёт');
  no(waveSpawns(1).some((s) => s.type === 'boss' || s.type === 'elite'));
  ok(waveSpawns(41).length > waveSpawns(1).length);
  for (const s of waveSpawns(7)) ok(MOBS[s.type], s.type);
  const delays = waveSpawns(9).map((s) => s.delay);
  eq(delays, delays.slice().sort((a, b) => a - b));
});

test('здоровье мобов растёт с волной и с числом игроков', () => {
  for (let wave = 2; wave < 80; wave++) ok(waveHp(wave, 'normal', 10) > waveHp(wave - 1, 'normal', 10));
  for (let players = 1; players < WAVE.least; players++) eq(crowdFactor(players), crowdFactor(WAVE.least), 'меньше 5 — как 5');
  for (let players = WAVE.least + 1; players < 200; players++) ok(crowdFactor(players) > crowdFactor(players - 1));
  const step = (wave) => waveHp(wave + 1, 'normal', 10) / waveHp(wave, 'normal', 10);
  ok(step(85) > step(55) * 1.08, 'после 60-й волны мобы крепчают заметно быстрее');
  ok(Math.abs(step(30) - WAVE.growth * Math.exp(WAVE.accel * 59)) < 1e-9, 'до стены — как раньше');
  ok(waveHp(10, 'boss', 1) > waveHp(10, 'elite', 1));
});

test('крутизна волн у каждой игры своя: обычный отряд кончается где-то между 30-й и 70-й, стена у 100-й — общая', () => {
  const near = (a, b, note = '') => ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), note + ' ' + a + ' ≈ ' + b);
  eq([TEMPO.low, TEMPO.mid, TEMPO.high, TEMPO.from], [30, 50, 70, 10]);
  const gentle = rollTempo(() => 1), steep = rollTempo(() => 0);
  near(gentle, 40 / 60);
  near(steep, 2);
  const end = (tempo) => TEMPO.from + (TEMPO.mid - TEMPO.from) / tempo;
  const games = Array.from({ length: 1000 }, (_, i) => end(rollTempo(() => (i + 0.5) / 1000)));
  const third = (TEMPO.high - TEMPO.low) / 3, count = (from, to) => games.filter((at) => at >= from && at < to).length;
  eq([count(30, 30 + third), count(30 + third, 30 + third * 2), count(30 + third * 2, 71)], [250, 250, 500],
    'тяжёлых — четверть, средних — четверть, лёгких — половина');
  near(waveHp(41, 'normal', 10, gentle), waveHp(31, 'normal', 10), 'пологая: 41-я — как обычная 31-я');
  near(waveHp(31, 'normal', 10, steep), waveHp(51, 'normal', 10), 'крутая: 31-я — как обычная 51-я');
  for (const wave of [1, 5, 11]) near(waveHp(wave, 'normal', 10, steep), waveHp(wave, 'normal', 10), 'начало общее');
  near(waveHp(40, 'normal', 10, 1), waveHp(40, 'normal', 10));
  ok(waveHp(90, 'normal', 10, gentle) > waveHp(68, 'normal', 10) * 2, 'стена до 90-й не пологеет');
});

test('с 91-й волны мобы крепчают спокойно — на 10% за волну, иначе до Диабло не дойти', () => {
  eq([WAVE.calm, WAVE.calmGrowth], [90, 1.1]);
  for (const tempo of [rollTempo(() => 0), 1, rollTempo(() => 1)]) {
    const step = (wave) => waveHp(wave + 1, 'normal', 10, tempo) / waveHp(wave, 'normal', 10, tempo);
    ok(step(89) > 1.12, 'до 90-й — круто: ' + step(89));
    for (let wave = 90; wave < 100; wave++) ok(Math.abs(step(wave) - 1.1) < 1e-9, wave + 1 + '-я: ' + step(wave));
  }
});

test('со 131-й по 200-ю мобы крепчают на 6% за волну, а дальше снова на 10%', () => {
  eq([WAVE.far, WAVE.farGrowth], [[130, 200], 1.06]);
  const step = (wave) => waveHp(wave + 1, 'normal', 10) / waveHp(wave, 'normal', 10);
  for (const [wave, growth] of [[129, 1.1], [130, 1.06], [165, 1.06], [199, 1.06], [200, 1.1], [230, 1.1]]) {
    ok(Math.abs(step(wave) - growth) < 1e-9, wave + 1 + '-я: ' + step(wave));
  }
});

test('классы: девять, у каждого свой склад и набор навыков; у стрелков — по плану Реборна', () => {
  eq(CLASSES.length, 9);
  eq(new Set(CLASSES.map((c) => c.id)).size, 9);
  const runes = CLASSES.flatMap((cls) => cls.runes.map((rune) => rune.id));
  eq(new Set(runes).size, runes.length, 'руны не повторяются');
  for (const cls of CLASSES) {
    ok(cls.name && ['str', 'agi', 'int'].includes(cls.primary), cls.id);
    for (const stat of ['str', 'agi', 'int']) ok(STAT.grades[cls.stats[stat]], cls.id + ' ' + stat);
    if (!cls.styles) ok(cls.skills.length >= 3 && cls.runes.length >= 2, cls.id);
    ok(cls.earn.coins > 0, cls.id);
    const pool = poolOf(cls.id);
    ok(pool.every(Boolean), cls.id + ': все навыки набора есть');
    eq(new Set(pool.map((skill) => skill.id)).size, pool.length, cls.id + ': без повторов');
    for (const skill of pool) {
      ok(skill.name && skill.text && !/undefined|NaN/.test(skill.text), cls.id + ' ' + skill.id);
      ok(skill.perk === null ? Boolean(cls.styles) || cls.runes.some((rune) => rune.id === skill.id)
        : skill.id === 'perk' + skill.perk);
    }
    if (!cls.pool && !cls.styles) eq(pool.length, 5, cls.id);
    const chosen = Array.from(new Set([pool[2].id, pool[pool.length - 1].id]));
    const info = describe(cls.id, chosen.concat('чужое'));
    ok(info.main && !/undefined|NaN/.test(info.main), cls.id);
    eq(info.skills.map((skill) => skill.id), chosen, cls.id);
  }
  const names = (id) => poolOf(id).map((skill) => skill.name);
  eq(names('sniper'), ['Снайпер', 'Штурмовик', 'Марксман', 'Донаводка', 'Быстрые руки', 'Хедшот', 'Дальний выстрел',
    'Очередь', 'Рикошет', 'Подствольник', 'Отряд поддержки', 'Пробивная пуля', 'Двойной выстрел', 'Шестое чувство',
    'Воздушная оборона', 'Патронташ', 'Наводчик', 'Золотые пули', 'Второе дыхание']);
  eq(choiceOf('sniper', ['assault']).map((option) => option.skill.id), ['burstFire', 'ricochet', 'launcher', 'support',
    'bandolier', 'spotter', 'goldRounds', 'secondWind'], 'у штурмовика — только свои усиления');
  eq(['sniper-ragged', 'sniper-scope', 'sniper-assault', 'sniper-marksman'],
    [[], ['scope'], ['assault'], ['marksman']].map((taken) => skinOf('sniper', taken)));
  eq(names('forester'), ['Друид', 'Охотник', 'Ведьма', 'Стена корней', 'Зов природы', 'Путы', 'Стая', 'Ловчий', 'Трофей',
    'Медвежий капкан', 'Град стрел', 'Тройной бросок', 'Ядовитый взрыв', 'Котёл яда', 'Чума', 'Зоркий глаз',
    'Природная ловкость', 'Пень', 'Светлячок']);
  eq(skinOf('forester', ['witch', 'plague']), 'forester-witch-plague', 'с чумой у ведьмы чёрный яд в руке');
  eq(['forester-ragged', 'forester-druid', 'forester-hunter', 'forester-witch'],
    [[], ['druid'], ['hunter'], ['witch']].map((taken) => skinOf('forester', taken)));
  eq(names('mechanic'), ['Турельщик', 'Подрывник', 'Ракетчик', 'Гигантская турель', 'Камикадзе', 'Маленькая турель',
    'Сеть-ловушка', 'Кассетный снаряд', 'Большой калибр', 'Залп', 'Прицельный выстрел', 'Напалм',
    'Перезарядка на лету', 'Тяжёлая ракета', 'Ядерка', 'Перегрузка', 'ЭМИ-граната', 'Стальной щит', 'Тюнинг']);
  eq(['mechanic-ragged', 'mechanic-turret', 'mechanic-turret-giant', 'mechanic-demo', 'mechanic-mortar'],
    [[], ['turret'], ['turret', 'giant'], ['demo'], ['mortar']].map((taken) => skinOf('mechanic', taken)));
  const drones = (taken) => choiceOf('mechanic', taken).find((option) => option.skill.id === 'droneAttack');
  eq([drones(['turret']).count, drones(['turret']).state], [0, 'open']);
  eq([drones(['turret', 'droneAttack', 'droneAttack']).count, drones(['turret', 'droneAttack', 'droneAttack']).state],
    [2, 'open'], 'дрона можно взять ещё раз');
  eq(drones(['turret', 'droneAttack', 'droneAttack', 'droneAttack']).state, 'taken', 'больше трёх — нельзя');
  eq(choiceOf('mechanic', ['turret', 'giant']).find((option) => option.skill.id === 'giant').state, 'taken');
  eq(describe('mechanic', ['turret', 'droneAir', 'droneAir']).skills.map((skill) => [skill.id, skill.count]),
    [['turret', 1], ['droneAir', 2]], 'в профиле дрон один раз, с числом');
  for (const id of ['bomber', 'miner', 'gunner', 'hunter', 'alchemist', 'healer', 'banner', 'sage']) no(CLASS_BY_ID.has(id), 'старого класса больше нет: ' + id);
});

test('классы: описания — простой текст, без меток и значков', () => {
  for (const cls of CLASSES) {
    const info = describe(cls.id);
    for (const text of [info.main].concat(poolOf(cls.id).map((skill) => skill.text))) {
      no(/[{}]/.test(text), cls.id + ': ' + text);
    }
  }
});

test('классы: мастерство одно на всех и постоянное, шанс способности никогда не 100%', () => {
  const skill = mastery();
  ok(skill.power > 1 && skill.haste > 1 && skill.luck > 1);
  for (const cls of CLASSES) {
    for (const item of cls.skills) {
      for (const [key, how] of Object.entries(item.scale || {})) {
        if (how === 'luck') ok(scaled(item, skill)[key] < 1, cls.id + ' ' + item.name + ': шанс не 100%');
      }
    }
  }
  eq(new Set(CLASSES.map((cls) => cls.primary)), new Set(['str', 'agi', 'int']));
});

test('мощь: 100 без оружия, оружие прибавляет свою мощь, парагон — +5% за каждый', () => {
  eq(mightOf(), MIGHT.base);
  eq(mightOf(40), 140);
  eq(mightOf(40, 2), Math.round(140 * 1.1));
  eq(MIGHT.paragon, 0.05);
});

test('гача: горстка — остальное, мешок 10%, сундук 3%, подарок 10%, частица бога 0,3%; цвета редкости', () => {
  const random = seeded(11), counts = new Map(), powers = new Set(), money = { handful: [1, 50], bag: [51, 200], chest: [201, 1000] };
  for (let i = 0; i < 20000; i++) {
    const outcome = spin(random, 'sniper');
    counts.set(outcome.kind, (counts.get(outcome.kind) || 0) + 1);
    if (outcome.kind === 'gift') powers.add(outcome.power);
    if (money[outcome.kind]) {
      ok(outcome.coins >= money[outcome.kind][0] && outcome.coins <= money[outcome.kind][1], outcome.kind + ' ' + outcome.coins);
    }
  }
  eq([...powers].sort((a, b) => a - b), Array.from({ length: 30 }, (_, i) => i + 1), 'подарок — от 1 до 30 мощи');
  eq([...counts.keys()].sort(), ['bag', 'chest', 'gift', 'handful', 'particle'], 'монеты, подарок и частица');
  eq(OUTCOMES.reduce((sum, item) => sum + item.chance, 0).toFixed(6), '1.000000');
  for (const item of OUTCOMES) {
    const share = (counts.get(item.id) || 0) / 20000;
    ok(Math.abs(share - item.chance) < 0.005 + item.chance * 0.15, item.id + ' ' + share);
  }
  no(OUTCOMES.some((item) => item.id === 'void'), 'пустоты нет');
  const color = (id) => OUTCOMES.find((item) => item.id === id).color;
  eq([color('handful'), color('bag'), color('chest'), color('particle')], ['#ffffff', '#60a5fa', '#facc15', '#ff2e4d']);
  eq([chanceOf('bag'), chanceOf('chest'), chanceOf('gift'), chanceOf('particle')], [0.1, 0.03, 0.1, 0.003]);
});

const chanceOf = (id) => OUTCOMES.find((item) => item.id === id).chance;

test('оружие: у всех с начала белое; 5 улучшений — следующая редкость и снова +0, мощь +1 на белом … +6 на оранжевом', () => {
  eq(RARITIES.map((rarity) => [rarity.id, rarity.gain]), [['plain', 1], ['common', 2], ['rare', 3], ['mythic', 4],
    ['epic', 5], ['legendary', 6]]);
  eq(TIER_STEPS, 5);
  const weapon = makeWeapon(seeded(4), 'frost');
  eq([weapon.rarity, weapon.power, weapon.plus], ['plain', 0, 0], 'белое, без мощи');
  eq(weaponPower(weapon), 0);
  eq(weaponPower(null), 0);
  let power = 0;
  for (const rarity of RARITIES.slice(0, -1)) {
    for (let k = 0; k < TIER_STEPS; k++) {
      eq(weapon.rarity, rarity.id);
      const up = upgrade(weapon, seeded(k + 1));
      eq(up.amount, rarity.gain);
      power += rarity.gain;
    }
  }
  eq([weapon.rarity, weapon.power, weapon.plus], ['legendary', power, 0], 'оранжевое после 25 улучшений, счёт с нуля');
  upgrade(weapon);
  ok(boonOf(weapon.boon), 'оранжевое даёт свойство');
  eq(makeWeapon(seeded(1), 'frost', RARITIES[3]).power, 5 + 10 + 15, 'готовое фиолетовое — как после 15 улучшений');
});

test('оружие: красное — после 30 улучшений оранжевого, дальше +10 мощи без конца; свойство на красном ×1,5', () => {
  const weapon = makeWeapon(seeded(4), 'sniper', RARITIES[RARITIES.length - 1]), start = weapon.power, boon = weapon.boon;
  eq(ASCEND_AT, 30);
  for (let i = 1; i < ASCEND_AT; i++) {
    const up = upgrade(weapon);
    no(up.ascended);
    eq(up.amount, 6);
  }
  const last = upgrade(weapon);
  ok(last.ascended, 'десятое улучшение оранжевого');
  eq([weapon.rarity, weapon.boon], [DIVINE.id, boon], 'свойство осталось');
  eq(weapon.power, start + ASCEND_AT * 6);
  const before = weapon.power;
  for (let i = 0; i < 500; i++) eq(upgrade(weapon).amount, 10);
  eq(weapon.power, before + 5000, 'растёт без предела');
  const mods = boonMods(weapon), plain = boonOf(boon).mods, key = Object.keys(plain)[0];
  ok(Math.abs(mods[key] - plain[key] * 1.5) < 1e-9, 'на красном свойство сильнее в полтора раза');
  const orange = makeWeapon(seeded(4), 'sniper', RARITIES[RARITIES.length - 1]);
  eq(boonMods(orange), boonOf(orange.boon).mods, 'на оранжевом — как есть');
  eq(boonMods(makeWeapon(seeded(4), 'sniper')), null, 'у остальных свойства нет');
});

test('свойство оранжевого: одно из пяти, случайное', () => {
  const random = seeded(9), seen = new Set();
  eq(BOONS.map((boon) => boon.id), ['rapid', 'long', 'keen', 'swift', 'rich']);
  for (const boon of BOONS) ok(boon.name && boon.text && Object.keys(boon.mods).length === 1, boon.id);
  for (let i = 0; i < 400; i++) seen.add(makeWeapon(random, 'sniper', RARITIES[RARITIES.length - 1]).boon);
  eq(seen.size, BOONS.length, 'выпадают все пять');
  for (const rarity of RARITIES.slice(0, -1)) no(makeWeapon(random, 'sniper', rarity).boon, rarity.id);
});

test('гача: частица бога — 0,5%, у кого она есть, тому не выпадает', () => {
  const particle = OUTCOMES.find((outcome) => outcome.id === 'particle');
  eq(particle.chance, 0.003);
  const total = OUTCOMES.reduce((sum, item) => sum + item.chance, 0);
  let seen = 0;
  for (let i = 0; i < 2000; i++) {
    const before = OUTCOMES.slice(0, OUTCOMES.indexOf(particle)).reduce((sum, item) => sum + item.chance, 0);
    const at = (before + particle.chance * (i + 0.5) / 2000) / total;
    if (spin(() => at, 'sniper').kind === 'particle') seen += 1;
    no(spin(() => at, 'sniper', { particle: true }).kind === 'particle', 'уже есть — не выпадает');
  }
  eq(seen, 2000);
});

test('гача: камень класса 30%, первый после стиля 20%, следующие 10% — вместо части горстки, только тому, кому положен', () => {
  eq([STONE_CHANCE.first, STONE_CHANCE.second, STONE_CHANCE.next], [1, 0.2, 0.1]);
  eq(OUTCOMES.find((outcome) => outcome.id === 'stone').color, '#ff2e4d', 'цвет — божественный');
  eq(OUTCOMES.find((outcome) => outcome.id === 'stone').chance, 0, 'в общей таблице камня нет');
  const random = seeded(5), counts = new Map();
  for (let i = 0; i < 20000; i++) {
    const kind = spin(random, 'sniper', { stone: 0.3 }).kind;
    counts.set(kind, (counts.get(kind) || 0) + 1);
  }
  const share = (id) => (counts.get(id) || 0) / 20000;
  ok(Math.abs(share('stone') - 0.3) < 0.015, 'камень 30%: ' + share('stone'));
  ok(Math.abs(share('handful') - (chanceOf('handful') - 0.3)) < 0.015, 'забран у горстки: ' + share('handful'));
  for (const id of ['bag', 'chest']) ok(Math.abs(share(id) - chanceOf(id)) < 0.01, id + ' не изменился: ' + share(id));
  const first = spin(() => 0.99, 'sniper', { stone: 0.3, first: true });
  eq([first.kind, first.first], ['stone', true], 'первый камень — камень класса');
  eq(OUTCOMES.find((outcome) => outcome.id === 'stone').first, 'Камень класса');
  no(spin(() => 0.99, 'sniper').kind === 'stone', 'не положен — не выпадает');
});

test('маг огня: первый камень — только стиль; дальше — усиления своего стиля и способности; скин по стилю', () => {
  eq(choiceOf('pyro', []).map((option) => option.skill.id), ['fireball', 'dragon', 'ignite']);
  const after = choiceOf('pyro', ['dragon']);
  eq(after.map((option) => option.skill.id),
    ['wide', 'lungs', 'flight', 'beam', 'smolder', 'fireReact', 'torch', 'blue'], 'чужих усилений нет');
  ok(after.every((option) => option.state === 'open'));
  eq(choiceOf('pyro', ['ignite', 'torch']).map((option) => [option.skill.id, option.state]),
    [['flameRing', 'open'], ['fireWall', 'open'], ['amaterasu', 'open'], ['phoenix', 'open'], ['smolder', 'open'],
      ['fireReact', 'open'], ['torch', 'taken'], ['blue', 'open']]);
  eq([skinOf('pyro', []), skinOf('pyro', ['dragon']), skinOf('pyro', ['fireball', 'blue']),
    skinOf('pyro', ['twin', 'fireball', 'blue'])], ['pyro-ragged', 'pyro-dragon', 'pyro-fireball-blue',
    'pyro-fireball-twin-blue'], 'двойной каст — второй шар во второй руке');
  eq([skinOf('earth', []), skinOf('earth', ['keeper']), skinOf('earth', ['serpent', 'solid'])],
    ['earth-ragged', 'earth-keeper', 'earth-serpent']);
  eq(styleOf('pyro', ['twin', 'fireball']).name, 'Огненный шар');
  for (const option of choiceOf('pyro', [])) ok(option.skill.text.length < 140, 'коротко: ' + option.skill.name);
});

test('настройки: по умолчанию, границы, адрес туда и обратно', () => {
  eq(clean({}), DEFAULTS);
  eq(clean({ lobby: 5, first_wave: 9999, wave_pause: 'abc' }).lobby, 10);
  eq(clean({ first_wave: 9999 }).first_wave, 600);
  eq(clean({ wave_pause: 'abc' }).wave_pause, 20);
  eq(clean({ channel: 'https://www.twitch.tv/Some_One/' }).channel, 'some_one');
  const s = clean({ channel: 'someone', lobby: 60, webcam: 'vtuber', chat: false });
  eq(toQuery(s), 'channel=someone&lobby=60&webcam=vtuber');
  eq(fromQuery('?' + toQuery(s)), s);
});

test('карта: одна–три вышки у самой дороги, далеко друг от друга', () => {
  const counts = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const { path, branches, tiles, biome } = makeMap(seeded(seed)), road = new Set(path.concat(...branches.map((fork) => fork.cells)).map(key));
    if (biome === 'graveyard' || biome === 'volcano') continue;
    const watches = [];
    tiles.forEach((tile, at) => {
      if (tile === 'watch') watches.push([at % SIZE, Math.floor(at / SIZE)]);
    });
    if (biome === 'sea') continue;
    if (biome === 'grass' || biome === 'desert') {
      eq(watches.length, 0, 'на Лугу и в Пустыне вышек нет');
      continue;
    }
    ok(watches.length >= 1 && watches.length <= 3, 'вышек: ' + watches.length);
    counts.add(watches.length);
    for (const [x, y] of watches) {
      no(road.has(key([x, y])), 'не на дороге');
      ok([-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => road.has(key([x + dx, y + dy])))), 'у дороги');
    }
    watches.forEach(([x, y], i) => watches.slice(i + 1).forEach(([u, v]) => {
      ok(Math.max(Math.abs(x - u), Math.abs(y - v)) > 3, 'не рядом');
    }));
  }
  ok(counts.size >= 2, 'число вышек разное');
});

test('карта: река течёт от края до края, дорогу пересекает только мостом поперёк прямого участка', () => {
  let seen = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const biome = ['grass', 'volcano', 'swamp', 'jungle'][seed % 4];
    const { path, branches, tiles, rivers } = makeMap(seeded(seed), biome), road = new Set(path.concat(...branches.map((fork) => fork.cells)).map(key));
    for (const river of rivers) {
      seen += 1;
      ok(river.length >= 10 && edge(river[0]) && edge(river[river.length - 1]), 'от края до края');
      river.forEach((cell, i) => {
        if (i) ok(touching(cell, river[i - 1]), 'река непрерывна');
        const tile = tiles[key(cell)];
        if (road.has(key(cell))) {
          eq(tile, 'bridge', 'на дороге — мост');
          const [a, b] = [river[i - 1], river[i + 1]];
          ok(a && b && !road.has(key(a)) && !road.has(key(b)) && a[0] - cell[0] === cell[0] - b[0]
            && a[1] - cell[1] === cell[1] - b[1], 'мост поперёк, река прямо под ним');
        } else ok(['river', 'lake'].includes(tile), 'вода: ' + tile);
      });
    }
    tiles.forEach((tile, at) => {
      if (tile === 'bridge') ok(road.has(at), 'мост — только на дороге');
    });
  }
  ok(seen >= 15, 'реки бывают часто: ' + seen);
});

test('статистика: отметка о запуске — только с каналом, его номером в Twitch и только с сайта gamesonstream.ru', () => {
  eq(playNote('reborn', { channel: '', webcam: 'cam' }, false, '123'), null);
  eq(playNote('reborn', { channel: 'some_one', webcam: 'cam' }, false, ''), null, 'нет номера — такого канала нет');
  eq(playNote('reborn', { channel: 'some_one', webcam: 'vtuber' }, true, '123'),
    { game: 'reborn', channel: 'some_one', mode: 'vtuber', place: 'browser', room: '123', bot: true });
  eq(playNote('reborn', { channel: 'some_one', webcam: 'cam', chat_bot: false }, false, '123').bot, false, 'чат-бот Серука выключен галочкой');
  eq(playNote('reborn', { channel: 'some_one', webcam: 'none' }, false, '123').place, 'obs');
  eq([reportPlay({ game: 'x' }, '127.0.0.1'), reportPlay({ game: 'x' }, 'sumaizu.github.io'), reportPlay(null, 'gamesonstream.ru')],
    [false, false, false]);
});

test('статистика: отметка — только когда в игре кто-то играл, и не чаще раза в 10 минут', () => {
  let now = 1000;
  const plays = new PlayTracker(600, () => now);
  eq(plays.take(), false, 'никто не играл — отметки нет');
  eq(plays.played(), true, 'первый игрок — отметка сразу');
  eq([plays.take(), plays.take()], [true, false]);
  now += 60;
  eq(plays.played(), false, 'через минуту — не сразу');
  now += 540;
  eq(plays.take(), true, 'а по таймеру — да');
  now += 600;
  eq(plays.take(), false, 'десять минут никто не играл — отметки нет');
});

test('статистика: итог рана — волна, игроки и время; без канала, номера или пройденных волн — нет', () => {
  const rows = [{ login: 'аня', name: 'Аня', cls: 'pyro', skin: 'x', role: { cls: 'Маг', style: '' }, kills: 4, assists: 9, damage: 120.6 },
    { login: 'гоша', name: 'Гоша', cls: 'frost', skin: 'y', role: { cls: 'Стрелок', style: 'Снайпер' }, kills: 7, assists: 1,
      damage: 900.2 }];
  const results = { passed: 12, players: 3, squad: 2, time: 640.4, victory: false, rows };
  eq(runNote({ channel: 'some_one' }, '123', results),
    { game: 'reborn', channel: 'some_one', name: 'some_one', room: '123', wave: 12, players: 3, squad: 2, seconds: 640,
      victory: false, board: [{ name: 'Гоша', cls: 'Стрелок', style: 'Снайпер', damage: 900, kills: 7, assists: 1 },
        { name: 'Аня', cls: 'Маг', style: '', damage: 121, kills: 4, assists: 9 }] });
  eq(runNote({ channel: 'some_one' }, '123', Object.assign({}, results, {
    rows: Array.from({ length: 70 }, (_, i) => Object.assign({}, rows[0], { name: 'p' + i, damage: i })) })).board.length, 50,
  'в итог — не больше 50 игроков');
  eq(runNote({ channel: 'some_one' }, '123', results, 'Some_One').name, 'Some_One', 'ник стримера — как он пишется в чате');
  eq(runNote({ channel: 'some_one' }, '123', results, 'Чужой').name, 'some_one', 'чужой ник не подставляется');
  eq(runNote({ channel: '' }, '123', results), null);
  eq(runNote({ channel: 'some_one' }, '', results), null);
  eq(runNote({ channel: 'some_one' }, '123', Object.assign({}, results, { passed: 0 })), null);
  eq(runNote({ channel: 'some_one' }, '123', null), null);
  eq([reportRun({ game: 'x' }, '127.0.0.1'), reportRun(null, 'gamesonstream.ru')], [false, false]);
});

test('рекорды: таблица лучших ранов, пустая и при ошибке', async () => {
  const box = document.createElement('div');
  const rows = await loadLeaders(async () => ({ ok: true,
    json: async () => [{ channel: 'some_one', wave: 30, players: 4, ended: 1800000000 }] }));
  renderLeaders(box, rows);
  eq(box.querySelectorAll('tr').length, 2);
  eq([box.querySelector('.channel a').href, box.querySelector('.wave').textContent], ['https://www.twitch.tv/some_one', '30']);
  renderLeaders(box, []);
  ok(box.textContent.includes('Рекордов пока нет'));
  renderLeaders(box, null);
  ok(box.textContent.includes('Не удалось загрузить'));
  let failed = false;
  try {
    await loadLeaders(async () => ({ ok: false, status: 500 }));
  } catch (error) {
    failed = true;
  }
  ok(failed, 'ошибка сервера — исключение');
});

test('чат-бот: оповещения Реборна — старт с картой, конец или рекорд, Диабло, парагон, божественное оружие', () => {
  const fake = { members: new Map([['vasya', { name: 'Вася' }]]), battle: { biome: 'volcano' } };
  eq(chatEvent({ kind: 'map' }, fake), { kind: 'старт', data: { map: 'Вулкан' } });
  eq(chatEvent({ kind: 'map' }, { members: new Map(), battle: null }), { kind: 'старт', data: { map: '' } });
  eq(chatEvent({ kind: 'over', passed: 12, record: false }, fake), { kind: 'конец', data: { wave: 12 } });
  eq(chatEvent({ kind: 'over', passed: 30, record: true }, fake), { kind: 'рекорд', data: { wave: 30 } });
  eq(chatEvent({ kind: 'summit', wave: 100 }, fake), { kind: 'диабло', data: { wave: 100 } });
  eq(chatEvent({ kind: 'paragon', login: 'vasya', paragon: 2 }, fake), { kind: 'парагон', data: { nick: 'Вася', level: 2 } });
  eq(chatEvent({ kind: 'divine', login: 'nobody' }, fake), { kind: 'божественное', data: { nick: 'nobody' } });
  eq(chatEvent({ kind: 'particle', login: 'vasya' }, fake), { kind: 'частица', data: { nick: 'Вася' } });
  eq(chatEvent({ kind: 'turn', login: 'vasya', pick: 'skill' }, fake), { kind: 'навык', data: { nick: 'Вася' } });
  eq(chatEvent({ kind: 'turn', login: 'vasya', pick: 'style' }, fake), { kind: 'подкласс', data: { nick: 'Вася' } });
  eq(chatEvent({ kind: 'turn', login: 'vasya', pick: 'reroll' }, fake), { kind: 'реролл', data: { nick: 'Вася' } });
  eq(chatEvent({ kind: 'skill', login: 'vasya', skill: 'steady' }, fake), null);
  eq(chatEvent({ kind: 'rerolled', login: 'vasya', cls: 'sniper' }, fake), null);
  const said = chatEvent({ kind: 'over', passed: 12, record: false }, fake);
  eq(chatNote('reborn', { channel: 'some_one', chat_bot: false }, '123', said), null, 'галочка «Чат-бот Серука» снята');
  eq(chatNote('reborn', { channel: 'some_one' }, '', said), null, 'нет номера канала');
  eq(chatNote('reborn', { channel: 'some_one' }, '123', null), null);
  eq(chatNote('reborn', { channel: 'some_one', chat_bot: true }, '123', said), Object.assign({ game: 'reborn', channel: 'some_one', room: '123' }, said));
  eq(reportChat({ game: 'x' }, '127.0.0.1'), false);
});

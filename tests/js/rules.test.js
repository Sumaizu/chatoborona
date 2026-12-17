import { test, eq, ok, no } from './harness.js';
import { PlayTracker, chatEvent, chatNote, playNote, reportChat, reportPlay } from '../../site/js/stats.js';
import { seeded } from './fixtures.js';
import { BIOMES, SIZE, cellName, coverage, makeMap, parseCell } from '../../site/js/field.js';
import { LEVEL_MAX, MIGHT, MOBS, STAT, TEMPO, WAVE, crowdFactor, eliteCount, levelOf, rollTempo, waveHp, waveReward,
  waveSpawns, xpForLevel } from '../../site/js/balance.js';
import { CLASSES, CLASS_BY_ID, PERKS, describe, mastery, mightOf, scaled } from '../../site/js/classes.js';
import { ASCEND_AT, BOONS, DIVINE, OUTCOMES, RARITIES, boonOf, makeWeapon, rankOf, spin, upgrade, weaponPower,
  weaponTitle } from '../../site/js/gacha.js';
import { clean, fromQuery, toQuery, DEFAULTS } from '../../site/js/config.js';

test('клетка: буква и число в любом порядке, латинские двойники', () => {
  eq(parseCell('к7'), { x: 9, y: 6 });
  eq(parseCell('!К7'), { x: 9, y: 6 });
  eq(parseCell('k7'), { x: 9, y: 6 });
  eq(parseCell('7к'), { x: 9, y: 6 });
  eq(parseCell(' б 3 '), { x: 1, y: 2 });
  eq(parseCell('ф20'), { x: 19, y: 19 });
  eq(parseCell('A1'), { x: 0, y: 0 });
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
    const { path } = makeMap(seeded(seed)), seen = new Set();
    ok(path.length >= 66 && path.length <= 74, 'длина ' + path.length);
    ok(edge(path[0]) && edge(path[path.length - 1]), 'концы у края');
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

test('карта: второй вход — от другого края, вливается в главную дорогу примерно посередине', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { path, branch, merge } = makeMap(seeded(seed)), main = new Set(path.map(key));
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
    const { path, branch, tiles, biome } = makeMap(seeded(seed));
    ok(BIOMES.includes(biome));
    for (const start of [path, branch]) {
      eq([tiles[key(start[0])], tiles[key(start[1])]], ['tunnel', 'tunnel']);
      ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tiles[key([start[1][0] + dx, start[1][1] + dy])]
        === 'mountain'), 'у входа гора');
    }
    for (const cell of path.concat(branch)) ok(['', 'tunnel', 'bridge'].includes(tiles[key(cell)]), 'дорога свободна');
    const road = new Set(path.concat(branch).map(key)), hills = [];
    tiles.forEach((tile, at) => {
      if (tile === 'hill') hills.push(at);
      if (tile === 'tunnel') ok(road.has(at), 'тоннель — только на дороге');
    });
    ok(hills.length >= 3 && hills.length <= 32, 'холмы — группами: ' + hills.length);
    ok(hills.some((at) => path.concat(branch).some(([x, y]) => Math.abs(x - at % SIZE) <= 1
      && Math.abs(y - Math.floor(at / SIZE)) <= 1)), 'холм у дороги');
    ok(tiles.includes('lake') && tiles.includes('mountain'));
  }
});

test('карта: расщелины, руины, кратеры и древности — изредка, не на дороге; мост через расщелину — поперёк дороги', () => {
  const seen = new Map(), relics = { desert: 'bones', volcano: 'bones', graveyard: 'crypt' };
  for (let seed = 1; seed <= 120; seed++) {
    const { path, branch, tiles, biome } = makeMap(seeded(seed)), road = new Set(path.concat(branch).map(key));
    const tile = (x, y) => (x >= 0 && y >= 0 && x < SIZE && y < SIZE ? tiles[y * SIZE + x] : '');
    tiles.forEach((kind, at) => {
      if (!kind) return;
      seen.set(kind, (seen.get(kind) || 0) + 1);
      const x = at % SIZE, y = Math.floor(at / SIZE);
      if (['chasm', 'ruin', 'crater', 'stones', 'bones', 'crypt'].includes(kind)) no(road.has(at), kind + ' на дороге');
      if (['stones', 'bones', 'crypt'].includes(kind)) eq(kind, relics[biome] || 'stones', 'древность своего края');
      if (kind !== 'bridge') return;
      ok(road.has(at), 'мост — только на дороге');
      const gap = ['chasm', 'river', 'lake'];
      ok(gap.includes(tile(x - 1, y)) && gap.includes(tile(x + 1, y)) || gap.includes(tile(x, y - 1))
        && gap.includes(tile(x, y + 1)), 'мост перекрывает расщелину или реку с обеих сторон');
    });
  }
  for (const kind of ['chasm', 'ruin', 'crater']) ok(seen.get(kind) > 0, 'встречается: ' + kind);
  ok(seen.get('stones') + (seen.get('bones') || 0) + (seen.get('crypt') || 0) > 0, 'встречаются древности');
});

test('карта: одна и та же при одном зерне, биомы встречаются все', () => {
  eq(makeMap(seeded(5)), makeMap(seeded(5)));
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) seen.add(makeMap(seeded(seed)).biome);
  eq(seen.size, BIOMES.length);
});

test('охват клетки: сколько клеток дороги в радиусе', () => {
  const score = coverage([[5, 5]], 1);
  eq(score[5 * SIZE + 5], 1);
  eq(score[5 * SIZE + 6], 1);
  eq(score[6 * SIZE + 6], 0);
});

test('уровни: каждый следующий дороже, до сотого', () => {
  eq(levelOf(0), 1);
  eq(levelOf(1e9), LEVEL_MAX);
  for (let level = 2; level <= LEVEL_MAX; level++) {
    eq(levelOf(xpForLevel(level)), level);
    eq(levelOf(xpForLevel(level) - 0.01), level - 1);
    if (level > 2) ok(xpForLevel(level) - xpForLevel(level - 1) > xpForLevel(level - 1) - xpForLevel(level - 2));
  }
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
  ok(waveReward(20).coins > waveReward(1).coins && waveReward(20).xp > waveReward(1).xp, 'награда за волну растёт');
  no(waveSpawns(1).some((s) => s.type === 'boss' || s.type === 'elite'));
  ok(waveSpawns(41).length > waveSpawns(1).length);
  for (const s of waveSpawns(7)) ok(MOBS[s.type], s.type);
  const delays = waveSpawns(9).map((s) => s.delay);
  eq(delays, delays.slice().sort((a, b) => a - b));
});

test('здоровье мобов растёт с волной и с числом игроков', () => {
  for (let wave = 2; wave < 80; wave++) {
    if (wave !== WAVE.easeFrom) ok(waveHp(wave, 'normal', 10) > waveHp(wave - 1, 'normal', 10), 'волна ' + wave);
  }
  const plain = (wave) => waveHp(wave, 'normal', 10) / (wave >= WAVE.easeFrom && wave <= WAVE.easeTo ? WAVE.ease : 1);
  eq([WAVE.easeFrom, WAVE.easeTo, WAVE.ease], [70, 100, 0.8]);
  for (const wave of [70, 85, 100]) ok(Math.abs(waveHp(wave, 'normal', 10) / plain(wave) - 0.8) < 1e-9, 'на 20% легче: ' + wave);
  ok(Math.abs(waveHp(69, 'normal', 10) - plain(69)) < 1e-9, 'до 70-й — как было');
  for (let players = 1; players < WAVE.least; players++) eq(crowdFactor(players), crowdFactor(WAVE.least), 'меньше 5 — как 5');
  for (let players = WAVE.least + 1; players < 200; players++) ok(crowdFactor(players) > crowdFactor(players - 1));
  const step = (wave) => waveHp(wave + 1, 'normal', 10) / waveHp(wave, 'normal', 10);
  ok(step(85) > step(55) * 1.15, 'после 60-й волны мобы крепчают заметно быстрее — дальше не прорваться');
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
  ok(waveHp(90, 'normal', 10, gentle) > waveHp(68, 'normal', 10) * 5, 'стена до 90-й не пологеет');
});

test('с 91-й волны мобы крепчают спокойно — на 10% за волну, иначе до Диабло не дойти', () => {
  eq([WAVE.calm, WAVE.calmGrowth], [90, 1.1]);
  for (const tempo of [rollTempo(() => 0), 1, rollTempo(() => 1)]) {
    const step = (wave) => waveHp(wave + 1, 'normal', 10, tempo) / waveHp(wave, 'normal', 10, tempo);
    ok(step(89) > 1.2, 'до 90-й — круто: ' + step(89));
    for (let wave = 90; wave < 100; wave++) ok(Math.abs(step(wave) - 1.1) < 1e-9, wave + 1 + '-я: ' + step(wave));
  }
});

test('классы: пятнадцать, у каждого оружие, свой склад, три способности на 10, 30 и 50 уровне и две руны', () => {
  eq(CLASSES.length, 15);
  eq(new Set(CLASSES.map((c) => c.id)).size, 15);
  eq(PERKS, [10, 30, 50]);
  const runes = CLASSES.flatMap((cls) => cls.runes.map((rune) => rune.id));
  eq(new Set(runes).size, CLASSES.length * 2, 'руны не повторяются');
  for (const cls of CLASSES) {
    ok(cls.weapon && cls.name && ['str', 'agi', 'int'].includes(cls.primary), cls.id);
    for (const stat of ['str', 'agi', 'int']) ok(STAT.grades[cls.stats[stat]], cls.id + ' ' + stat);
    eq(cls.skills.length, 3, cls.id);
    eq(cls.runes.length, 2, cls.id);
    ok(cls.earn.xp > 0 && cls.earn.coins > 0, cls.id);
    const info = describe(cls.id, 30);
    ok(info.main && !/undefined|NaN/.test(info.main), cls.id);
    eq(info.perks.map((perk) => perk.open), [true, true, false], cls.id);
    for (const perk of info.perks) ok(perk.text && !/undefined|NaN/.test(perk.text), cls.id + ' ' + perk.name);
  }
  for (const id of ['banner', 'healer', 'sage']) ok(CLASSES.some((cls) => cls.id === id), 'поддержка вернулась: ' + id);
});

test('классы: описания — простой текст, без меток и значков', () => {
  for (const cls of CLASSES) {
    const info = describe(cls.id, 50);
    for (const text of [info.main].concat(info.perks.map((perk) => perk.text))) {
      no(/[{}]/.test(text), cls.id + ': ' + text);
    }
  }
});

test('классы: мастерство одно на всех и постоянное, шанс способности никогда не 100%', () => {
  const skill = mastery(), aim = CLASS_BY_ID.get('sniper').skills[2];
  ok(skill.power > 1 && skill.haste > 1 && skill.luck > 1);
  ok(scaled(aim, skill).every < aim.v.every, 'перезарядка короче базовой');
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

test('гача: пустота, монеты (горстка 50%, мешок 45%, сундук 5% от 15%), остальное — оружие по редкостям', () => {
  const random = seeded(11), counts = new Map(), money = { handful: [1, 50], bag: [51, 150], chest: [151, 500] };
  for (let i = 0; i < 20000; i++) {
    const outcome = spin(random, 'sniper'), key = outcome.kind === 'weapon' ? outcome.weapon.rarity : outcome.kind;
    counts.set(key, (counts.get(key) || 0) + 1);
    if (money[key]) ok(outcome.coins >= money[key][0] && outcome.coins <= money[key][1], key + ' ' + outcome.coins);
  }
  const chance = (id) => OUTCOMES.find((outcome) => outcome.id === id).chance;
  ok(Math.abs(chance('handful') + chance('bag') + chance('chest') - 0.15) < 1e-9, 'монеты вместе — 15%');
  eq([chance('handful') / 0.15, chance('bag') / 0.15, chance('chest') / 0.15].map((v) => v.toFixed(3)),
    ['0.500', '0.450', '0.050']);
  const all = OUTCOMES.concat(RARITIES);
  eq(all.map((r) => r.chance).reduce((a, b) => a + b, 0).toFixed(6), '1.000000');
  for (const item of all) {
    const share = (counts.get(item.id) || 0) / 20000;
    ok(Math.abs(share - item.chance) < 0.005 + item.chance * 0.15, item.id + ' ' + share);
  }
  no(counts.has('poor'), 'плохого оружия больше нет');
});

test('гача: у оружия одно число — мощь; чем реже, тем больше, разброс не больше 20%', () => {
  const random = seeded(4), means = [];
  for (const rarity of RARITIES) {
    const base = MIGHT.rarity[rarity.id];
    let sum = 0;
    for (let i = 0; i < 300; i++) {
      const weapon = makeWeapon(random, 'frost', rarity);
      eq(weapon.rarity, rarity.id);
      no('stats' in weapon, 'статов нет');
      ok(weapon.power >= Math.floor(base * (1 - MIGHT.spread)) && weapon.power <= Math.ceil(base * (1 + MIGHT.spread)),
        rarity.id + ': ' + weapon.power);
      sum += weaponPower(weapon);
    }
    means.push(sum / 300);
  }
  for (let i = 1; i < means.length; i++) ok(means[i] > means[i - 1], RARITIES[i].id + ' сильнее предыдущего');
  eq(weaponPower(null), 0);
  const legendary = RARITIES.find((rarity) => rarity.id === 'legendary');
  eq(legendary.chance, 0.06, 'легендарное — вдвое чаще прежнего');
});

test('свойство легендарного: у каждого легендарного одно из пяти, у остальной редкости — нет', () => {
  const random = seeded(9), seen = new Set();
  eq(BOONS.map((boon) => boon.id), ['rapid', 'long', 'keen', 'swift', 'rich']);
  for (const boon of BOONS) ok(boon.name && boon.text && Object.keys(boon.mods).length === 1, boon.id);
  for (let i = 0; i < 400; i++) {
    const cls = i % 2 ? 'parasite' : 'sniper', weapon = makeWeapon(random, cls, RARITIES[RARITIES.length - 1]);
    ok(boonOf(weapon.boon), 'у легендарного есть свойство');
    if (cls === 'parasite') no(weapon.boon === 'long', 'паразиту дальнобойность не выпадает');
    seen.add(weapon.boon);
  }
  eq(seen.size, BOONS.length, 'выпадают все пять');
  for (const rarity of RARITIES.slice(0, -1)) no(makeWeapon(random, 'sniper', rarity).boon, rarity.id);
  const weapon = makeWeapon(random, 'sniper', RARITIES[RARITIES.length - 1]), boon = weapon.boon;
  for (let i = 0; i < ASCEND_AT; i++) upgrade(weapon);
  eq([weapon.rarity, weapon.boon], [DIVINE.id, boon], 'у божественного свойство остаётся');
});

test('улучшение: легендарное на +30 становится божественным, дальше — проценты от мощи', () => {
  const weapon = makeWeapon(seeded(4), 'sniper', RARITIES[RARITIES.length - 1]), start = weapon.power;
  for (let i = 1; i < ASCEND_AT; i++) {
    no(upgrade(weapon).ascended);
    eq(weapon.plus, i);
  }
  eq(weaponTitle(weapon), 'Легендарный карабин +' + (ASCEND_AT - 1));
  eq(ASCEND_AT, 30);
  const last = upgrade(weapon);
  ok(last.ascended, 'тридцатое улучшение');
  eq(weapon.rarity, DIVINE.id);
  eq(weapon.plus, 0, 'счёт улучшений сначала');
  eq(weapon.power, start + ASCEND_AT * MIGHT.upgrade, 'мощь со всеми улучшениями осталась');
  ok(rankOf(weapon) > rankOf({ rarity: 'legendary' }), 'выше легендарного');
  const before = weapon.power, next = upgrade(weapon);
  eq(weapon.plus, 1);
  eq(next.amount, MIGHT.divine, 'по ' + MIGHT.divine + ' мощи');
  ok(MIGHT.divine > MIGHT.upgrade, 'больше обычного улучшения');
  eq(weapon.power, before + next.amount);
  eq(weaponTitle(weapon), 'Божественный карабин +1');
  for (let i = 0; i < 499; i++) upgrade(weapon);
  eq(weapon.power, before + 500 * MIGHT.divine, 'растёт ровно, а не процентами от набранного');
});

test('гача: частица бога — 0,3%, у кого она есть, тому не выпадает', () => {
  const particle = OUTCOMES.find((outcome) => outcome.id === 'particle');
  eq(particle.chance, 0.003);
  const total = OUTCOMES.concat(RARITIES).reduce((sum, item) => sum + item.chance, 0);
  let seen = 0;
  for (let i = 0; i < 2000; i++) {
    const before = OUTCOMES.slice(0, OUTCOMES.indexOf(particle)).reduce((sum, item) => sum + item.chance, 0);
    const at = (before + particle.chance * (i + 0.5) / 2000) / total;
    if (spin(() => at, 'sniper').kind === 'particle') seen += 1;
    no(spin(() => at, 'sniper', { particle: true }).kind === 'particle', 'уже есть — не выпадает');
  }
  eq(seen, 2000);
});

test('гача: руна способности — 1,5%, у кого обе руны класса, тому не выпадает', () => {
  const rune = OUTCOMES.find((outcome) => outcome.id === 'rune');
  eq(rune.chance, 0.015);
  const total = OUTCOMES.concat(RARITIES).reduce((sum, item) => sum + item.chance, 0);
  const before = OUTCOMES.slice(0, OUTCOMES.indexOf(rune)).reduce((sum, item) => sum + item.chance, 0);
  for (let i = 0; i < 500; i++) {
    const at = (before + rune.chance * (i + 0.5) / 500) / total;
    eq(spin(() => at, 'sniper').kind, 'rune');
    eq(spin(() => at, 'sniper', { runes: 1 }).kind, 'rune', 'одна есть — вторая выпадает');
    no(spin(() => at, 'sniper', { runes: 2 }).kind === 'rune', 'обе есть — не выпадает');
  }
});

test('улучшение: +' + MIGHT.upgrade + ' мощи за каждое, сколько угодно раз', () => {
  const weapon = makeWeapon(seeded(2), 'sniper', RARITIES[2]), start = weapon.power;
  for (let i = 0; i < 10; i++) eq(upgrade(weapon).amount, MIGHT.upgrade);
  eq(weapon.power, start + 10 * MIGHT.upgrade);
  eq(weapon.plus, 10);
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
    const { path, branch, tiles } = makeMap(seeded(seed)), road = new Set(path.concat(branch).map(key));
    const watches = [];
    tiles.forEach((tile, at) => {
      if (tile === 'watch') watches.push([at % SIZE, Math.floor(at / SIZE)]);
    });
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
    const { path, branch, tiles, rivers } = makeMap(seeded(seed)), road = new Set(path.concat(branch).map(key));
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
  eq(playNote('chatoborona', { channel: '', webcam: 'cam' }, false, '123'), null);
  eq(playNote('chatoborona', { channel: 'some_one', webcam: 'cam' }, false, ''), null, 'нет номера — такого канала нет');
  eq(playNote('chatoborona', { channel: 'some_one', webcam: 'vtuber' }, true, '123'),
    { game: 'chatoborona', channel: 'some_one', mode: 'vtuber', place: 'browser', room: '123', bot: true });
  eq(playNote('chatoborona', { channel: 'some_one', webcam: 'cam', chat_bot: false }, false, '123').bot, false, 'чат-бот Серука выключен галочкой');
  eq(playNote('chatoborona', { channel: 'some_one', webcam: 'none' }, false, '123').place, 'obs');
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

test('чат-бот: оповещения — старт, конец или рекорд, Диабло, парагон, божественное оружие', () => {
  const fake = { members: new Map([['vasya', { name: 'Вася' }]]), battle: { biome: 'volcano' } };
  eq(chatEvent({ kind: 'map' }, fake), { kind: 'старт', data: {} });
  eq(chatEvent({ kind: 'over', passed: 12, record: false }, fake), { kind: 'конец', data: { wave: 12 } });
  eq(chatEvent({ kind: 'over', passed: 30, record: true }, fake), { kind: 'рекорд', data: { wave: 30 } });
  eq(chatEvent({ kind: 'summit', wave: 100 }, fake), { kind: 'диабло', data: { wave: 100 } });
  eq(chatEvent({ kind: 'paragon', login: 'vasya', paragon: 2 }, fake), { kind: 'парагон', data: { nick: 'Вася', level: 2 } });
  eq(chatEvent({ kind: 'divine', login: 'vasya' }, fake), { kind: 'божественное', data: { nick: 'Вася' } });
  eq(chatEvent({ kind: 'particle', login: 'vasya' }, fake), { kind: 'частица', data: { nick: 'Вася' } });
  eq(chatEvent({ kind: 'rerolled', login: 'vasya', cls: 'sniper' }, fake), { kind: 'реролл', data: { nick: 'Вася', cls: 'Снайпер' } });
  eq(chatEvent({ kind: 'wave', wave: 3 }, fake), null);
  const said = chatEvent({ kind: 'over', passed: 12, record: false }, fake);
  eq(chatNote('chatoborona', { channel: 'some_one', chat_bot: false }, '123', said), null, 'галочка «Чат-бот Серука» снята');
  eq(chatNote('chatoborona', { channel: 'some_one' }, '', said), null, 'нет номера канала');
  eq(chatNote('chatoborona', { channel: 'some_one' }, '123', null), null);
  eq(chatNote('chatoborona', { channel: 'some_one', chat_bot: true }, '123', said), Object.assign({ game: 'chatoborona', channel: 'some_one', room: '123' }, said));
  eq(reportChat({ game: 'x' }, '127.0.0.1'), false);
});

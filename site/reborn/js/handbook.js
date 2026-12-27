import { AFFIXES, BIOME_RULES, BOSSES, DIABLO, ELITES, FAMILIES, FINALE, LIVES, LOOKS, MIGHT, MIMIC, MOBS, PARAGON_KILLS, POWERS,
  SILVER, SLEEP_AFTER, SLEEP_IDLE, TERRAIN } from './balance.js';
import { REACTIONS, REACT_GAP } from './battle.js';
import { CLASSES, STONES, STONE_CHANCE, choiceOf, skinOf } from './classes.js';
import { PICK_TIME, REROLL_PRICE } from './engine.js';
import { BLESSINGS, BUFFS, CURSES, DEBUFFS, ODDS } from './events.js';
import { BIOMES } from './field.js';
import { ASCEND_AT, BOONS, DIVINE, OUTCOMES, PRICE, QUEUE_CAP, RARITIES, TIER_STEPS, UPGRADE_PRICE } from './gacha.js';
import { RULES } from './rules.js';
import { heroUrl, mobUrl } from './sprites.js';

const pct = (value) => String(Math.round(value * 1000) / 10).replace('.', ',') + '%';
const num = (value) => String(Math.round(value * 10) / 10).replace('.', ',');
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function h(tag, className, ...parts) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const part of parts.flat(Infinity)) {
    if (part === null || part === undefined || part === false) continue;
    node.append(typeof part === 'string' ? document.createTextNode(part) : part);
  }
  return node;
}

const b = (text) => h('b', '', text);
const c = (text) => h('code', '', text);

function picture(src, className = '') {
  const node = h('img', className);
  node.src = src;
  node.alt = '';
  node.loading = 'lazy';
  return node;
}

function section(id, title, ...parts) {
  const node = h('section', 'part', h('h2', '', title), ...parts);
  node.id = id;
  return node;
}

function tag(name, color) {
  const node = h('span', 'tag', name);
  node.style.color = color;
  return node;
}

const p = (...parts) => h('p', '', ...parts);
const list = (items, tag = 'ul') => h(tag, '', items.map((item) => h('li', '', item)));

function table(head, rows) {
  return h('div', 'scroll', h('table', '', h('thead', '', h('tr', '', head.map((cell) => h('th', '', cell)))),
    h('tbody', '', rows.map((row) => h('tr', '', row.map((cell) => h('td', '', cell)))))));
}

function card(image, title, ...parts) {
  return h('div', 'card', image, h('div', '', h('h4', '', title), ...parts));
}

function richParts(parts) {
  return parts.map((part) => (typeof part === 'string' ? part : part.b ? b(part.b) : c(part.code)));
}

const KINDS = { normal: 'Обычные', fast: 'Быстрые', tough: 'Крепкие', swarm: 'Стаи', elite: 'Элитные', boss: 'Боссы' };
const KIND_TEXT = { normal: 'основа любой волны', fast: 'бегут быстро, но хрупкие', tough: 'медленные и крепкие',
  swarm: 'хрупкие, но идут толпой', elite: 'у каждого своя особенность', boss: 'каждая 10-я волна' };
const ELEMENTS = { fire: 'Огонь', water: 'Вода', earth: 'Земля', lightning: 'Молния', poison: 'Яд' };
const REACTS = { fireReact: 'fire', waterReact: 'water', earthReact: 'earth', stormReact: 'lightning' };

function lead() {
  return h('div', 'hero-line',
    h('div', '', h('h1', '', 'Гайд по Чатобороне Реборн'),
      p('Чатоборона — защита базы всем чатом. Зрители пишут в чат и становятся защитниками на карте, а волны мобов '
        + 'идут к сердцу базы. Цель — продержаться как можно больше волн и поставить рекорд канала.'),
      p('Здесь всё по порядку: сначала коротко, как играть, потом механики, а в конце — каждый класс со всеми '
        + 'навыками.')),
    h('div', 'faces', CLASSES.slice(0, 5).map((cls) => picture(heroUrl(cls.id, 96)))));
}

function quick() {
  return section('start', 'Как играть — коротко',
    h('ol', 'steps',
      h('li', '', b('Вступи в отряд.'), ' Напиши в чат что угодно — на карте появится твой защитник со случайным '
        + 'классом. Не нравится класс — напиши ', c('реролл'), ': за ' + REROLL_PRICE + ' монет на выбор три других '
        + 'класса, выбираешь цифрой; можно, пока не выбран первый камень навыка.'),
      h('li', '', b('Защитник бьёт сам.'), ' Тебе нужно только выбрать место: напиши клетку — букву столбца и номер '
        + 'строки, например ', c('к7'), '. Лучшее место — там, где дорога проходит рядом с нескольких сторон.'),
      h('li', '', b('Копи монеты.'), ' За мобов идут монеты. ', c('гача'), ' — крутка за ' + PRICE + ' монет: '
        + 'монеты или камень навыка. ', c('улучшить'), ' — оружие сильнее за ' + UPGRADE_PRICE + ' монет.'),
      h('li', '', b('Выбирай навыки.'), ' Выпал камень навыка — справа наверху появится выбор, напиши в чат цифру. '
        + 'Первый камень даёт стиль игры и меняет вид героя, следующие — усиления и способности.'),
      h('li', '', b('Держись.'), ' Волны бесконечные и всё сильнее, каждая 10-я — босс. У сердца ' + LIVES
        + ' жизней: кончились — игра окончена. На 100-й волне выходит Диабло.'),
      h('li', '', b('Расти.'), ' Монеты, оружие и навыки — только на одну игру, а парагоны копятся от игры к игре.')));
}

function commands() {
  const viewers = RULES.find((item) => item.title === 'Команды для зрителей');
  const owner = RULES.find((item) => item.title === 'Твои команды');
  const dl = (items) => h('dl', 'commands', items.map(([command, parts]) => [h('dt', '', c(command)),
    h('dd', '', richParts(parts))]));
  return section('commands', 'Команды',
    h('h3', '', 'Для зрителей'), dl(viewers.commands),
    h('h3', '', 'Для стримера и модераторов'), dl(owner.commands),
    p('Пока идёт набор в отряд, стример или модератор может выбрать карту: написать в чат её номер (список — в разделе «Карты»).'));
}

function hero() {
  return section('hero', 'Защитник',
    p(b('Мощь'), ' — общая сила защитника. У всех она начинается со ' + MIGHT.base + ', растёт от оружия и парагона. '
      + 'Ступенек нет: каждая единица мощи сверх ' + MIGHT.base + ' — ещё +' + pct(MIGHT.damage / 100) + ' урона.'),
    table(['Мощь', 'Урон'], [0, 1, 50, 99, 100, 200].map((extra) => [String(MIGHT.base + extra),
      '×' + String(Math.round((1 + extra / 100 * MIGHT.damage) * 1000) / 1000).replace('.', ',')])),
    p('Навыки, которые зависят от мощи, тоже растут плавно: каждая единица — ещё +' + String(MIGHT.lift).replace('.', ',') + '%'
      + ' к их силе, длительности или дальности.'),
    h('h3', '', 'Местность'),
    list([
      [b('Холм'), ' — бьёшь на ' + num(TERRAIN.hill) + ' клетки дальше и поверх руин.'],
      [b('Вышка'), ' — одна–три у дороги, на каждую встаёт один защитник: бьёт на ' + num(TERRAIN.watch)
        + ' клетки дальше и поверх гор.'],
      [b('Горы и руины'), ' закрывают выстрел; на горы, в воду и на дорогу встать нельзя.'],
      [b('Вода и лава'), ' — свои правила на некоторых картах: на море стоят на подмостках, в небе — на островах.'],
    ]));
}

function coins() {
  return section('coins', 'Монеты, гача и оружие',
    p(b('Монеты'), ' идут за каждого моба всему отряду: каждый получает долю, бил он моба или нет. Сверху — тем, кто '
      + 'бил (по доле урона), и ещё больше — тому, кто добил. Помогать тоже выгодно: оглушения, замедления, лечение '
      + 'и реакции приносят очки помощи.'),
    h('h3', '', 'Гача'),
    p(c('гача'), ' — крутка за ' + PRICE + ' монет, ', c('гача 3'), ' — три, ', c('гача все'), ' — на все монеты (не '
      + 'больше ' + QUEUE_CAP + ' за раз). Что выпадает:'),
    table(['Выпадение', 'Шанс', 'Что даёт'], OUTCOMES.filter((item) => item.chance).map((item) => [
      tag(item.name, item.color),
      pct(item.chance),
      item.coins ? item.coins[0] + '–' + item.coins[1] + ' монет'
        : item.power ? 'мощь +' + item.power[0] + '–' + item.power[1] + ' до конца игры' : 'нужна для парагона']).concat([[
      tag('Камень навыка', DIVINE.color),
      pct(STONE_CHANCE.first) + ' / ' + pct(STONE_CHANCE.second) + ' / ' + pct(STONE_CHANCE.next),
      'навык — пока взято меньше ' + STONES + ' камней, после каждого Диабло — на один больше (см. «Камни навыков»)']])),
    h('h3', '', 'Оружие'),
    p('У каждого с начала игры простое оружие. ', c('улучшить'), ' стоит ' + UPGRADE_PRICE + ' монет и добавляет мощь — '
      + 'тем больше, чем выше редкость. Каждые ' + TIER_STEPS + ' улучшений оружие переходит на следующую редкость, '
      + 'а легендарное после ' + ASCEND_AT + ' улучшений становится божественным.'),
    table(['Редкость', 'Мощь за улучшение'], RARITIES.concat([DIVINE]).map((item) => [
      tag(item.name, item.color), '+' + item.gain])),
    p('Легендарное оружие получает случайное свойство, у божественного оно в полтора раза сильнее:'),
    list(BOONS.map((boon) => [b(boon.name), ' — ' + boon.text + '.'])));
}

function stones() {
  return section('stones', 'Камни навыков',
    p('Навыки дают камни из гачи. Всем сразу доступны ' + STONES + ' камней: первый даёт подкласс, остальные ' + (STONES - 1) + ' — навыки. '
      + 'За каждого убитого Диабло все, кто в этот миг на карте, до конца игры могут взять ещё один навык: 6, потом 7 и так далее. '
      + 'Пока камень положен, каждая крутка может его дать: первый — с шансом ' + pct(STONE_CHANCE.first)
      + ', второй — ' + pct(STONE_CHANCE.second) + ', остальные — ' + pct(STONE_CHANCE.next) + '. За несколько круток может выпасть и несколько камней, но не '
      + 'больше, чем осталось: выбираешь их по очереди.'),
    list([
      [b('Первый камень'), ' — стиль игры: у каждого класса их три, и от стиля меняются вид героя и атака.'],
      [b('Следующие'), ' — усиления своего стиля или способности. Некоторые можно брать несколько раз.'],
      [b('Выбор'), ' — справа наверху, пиши в чат цифру. На выбор ' + PICK_TIME + ' секунд: не успел — в конец '
        + 'очереди, не успел второй раз — навык выпадет случайный.'],
      [c('навыки'), ' — посмотреть свои навыки с подробным описанием.'],
    ]));
}

function elements() {
  const sources = [];
  for (const cls of CLASSES) {
    for (const skill of cls.abilities) {
      if (!REACTS[skill.id]) continue;
      sources.push([b(ELEMENTS[REACTS[skill.id]]), ' — ', cls.name.toLowerCase(), ', навык «' + skill.name + '»']);
    }
  }
  const r = REACTIONS;
  const rows = [
    ['Огонь + вода', r.steam.name, 'удар огнём ×' + num(r.steam.fire) + '; моб на ' + num(r.steam.time)
      + ' с в пару'],
    ['Огонь + молния', r.blast.name, 'огненный взрыв на клетку вокруг, ×' + num(r.blast.fire)],
    ['Огонь + яд', r.corrosion.name, r.corrosion.time + ' с жжёт ядом; урон стихиями по мобу на '
      + pct(r.corrosion.weak) + ' сильнее'],
    ['Вода + земля', r.mud.name, r.mud.time + ' с моб на ' + pct(r.mud.slow) + ' медленнее'],
    ['Вода + молния', r.discharge.name, 'оглушение на ' + r.discharge.stun + ' с'],
    ['Земля + яд', r.disease.name, r.disease.time + ' с жжёт ядом; броня моба на ' + pct(r.disease.armor)
      + ' слабее'],
    ['Пар + яд', r.gas.name, 'ядовитое облако на ' + r.gas.radius + ' клетки, ' + r.gas.time + ' с'],
    ['Взрыв в облаке газа', r.nuke.name, 'на ' + r.nuke.radius + ' клетки вокруг, ×' + r.nuke.mul],
    ['Коррозия + болезнь', r.epidemic.name, r.epidemic.time + ' с жжёт ядом; урон стихиями по мобу на '
      + pct(r.epidemic.weak) + ' сильнее'],
    ['Грязь + огонь', r.lava.name, 'лужа лавы на клетку, ' + r.lava.time + ' с жжёт и замедляет на '
      + pct(r.lava.slow)],
  ];
  return section('elements', 'Стихии и реакции',
    p('Некоторые навыки накладывают на мобов стихию. Две разные стихии на одном мобе дают ', b('реакцию'),
      ' — не чаще раза в ' + REACT_GAP + ' с на моба. Сила реакции — от самого сильного из тех, кто наложил стихии, '
      + 'а очки помощи получают все.'),
    p('Кто накладывает стихии:'), list(sources),
    table(['Сочетание', 'Реакция', 'Что делает'], rows.map(([pair, name, text]) => [pair, b(name), text])));
}

function mobPower(id) {
  const power = POWERS[id];
  return power ? [b(power.name), ' — ' + power.text] : [];
}

const fromWave = (from) => (from ? 'с ' + from + '-й волны' : 'с начала');
const byWave = (list) => list.slice().sort((a, b) => (a.from || 0) - (b.from || 0));

function mobs() {
  const looks = byWave(Object.values(LOOKS).flat().filter((look) => look.text && !look.only));
  const affix = (item) => item.text || (POWERS[item.power] ? POWERS[item.power].text : '');
  return section('mobs', 'Мобы',
    p('Мобы выходят из двух выходов и идут по дороге к сердцу. Дошёл — сердце теряет жизни: обычный моб — одну, '
      + 'крепкий и элитный — больше, босс — ' + MOBS.boss.leak + '. Каждая волна — из одного семейства: '
      + FAMILIES.map((family) => family.name).join(', ') + '.'),
    table(['Вид', 'Здоровье', 'Скорость', 'Жизней сердца', ''], Object.entries(MOBS).map(([id, kind]) => [
      b(KINDS[id]), '×' + num(kind.hp), '×' + num(kind.speed), String(kind.leak), KIND_TEXT[id]])),
    p('С каждой волной мобы понемногу закаляются: оглушения, замедления и другой контроль действуют на них слабее. Если '
      + 'волна затянулась, мобы свирепеют: всё крепче к контролю и сильнее грызут стены.'),
    h('h3', '', 'Особые мобы'),
    h('div', 'cards', looks.map((look) => card(picture(mobUrl(look.id)), look.name,
      h('p', 'when', fromWave(look.from)), p(capital(look.text) + '.')))),
    h('h3', '', 'Элитные'),
    p('Элитные идут в волнах с 3-й, чем дальше, тем чаще. У каждого своя особенность.'),
    h('div', 'cards', byWave(ELITES).map((elite) => card(picture(mobUrl(elite.id)), elite.name, h('p', 'when',
      fromWave(elite.from)), p(...mobPower(elite.power), '.')))),
    p(b('Серебряные'), ' — элитные с ' + SILVER.from + '-й волны, в каждой волне от ' + SILVER.least + ' до '
      + SILVER.most + ' (около ' + pct(SILVER.max) + ' обычных мобов): в '
      + num(SILVER.hp) + ' раза крепче, дают больше монет и несут одно свойство:'),
    list(AFFIXES.map((item) => [b(item.name), ' — ' + affix(item) + '.'])),
    p(b(MIMIC.name), ' — изредка с ' + MIMIC.from + '-й волны: ', ...mobPower(MIMIC.power), '.'),
    h('h3', '', 'Боссы'),
    p('Каждая 10-я волна — босс. Он медленный, очень крепкий и у каждого свой приём.'),
    h('div', 'cards', byWave(BOSSES).map((boss) => card(picture(mobUrl(boss.id)), boss.name, h('p', 'when',
      fromWave(boss.from)), p(...mobPower(boss.power), boss.skill ? ['; ', ...mobPower(boss.skill)] : [], '.')))),
    h('div', 'cards wide', card(picture(mobUrl(DIABLO.id)), DIABLO.name + ' — ' + DIABLO.title.toLowerCase(),
      h('p', 'when', 'каждая 100-я волна'),
      p('Выходит один. Огонь его не берёт; не замедляется, не оглушается и не отбрасывается; держит его только медвежий капкан охотника. '
        + 'Каменную стену ломает за '
        + DIABLO.smash + ' с, ледяную — с одного удара. Дойдёт до сердца — разобьёт его одним ударом, ни щит, ни '
        + 'второй шанс не спасают. Победили — ещё сто волн, если стример захочет.'))),
    h('h3', '', 'События перед волной'),
    p('Перед волной может выпасть событие — его видно слева в «Эффектах»:'),
    list(ODDS.filter((item) => item.kind).map((item) => {
      const pools = { buff: ['Бафф', 'на одну волну', BUFFS], debuff: ['Дебафф', 'на одну волну', DEBUFFS],
        blessing: ['Благословение', 'до конца игры', BLESSINGS], curse: ['Проклятие', 'до конца игры', CURSES] };
      const [name, time, pool] = pools[item.kind];
      return [b(name), ' (' + pct(item.chance) + ', ' + time + '): ', pool.map((effect) => effect.name + ' — '
        + effect.text).join('; ') + '.'];
    })),
    p('Противоположные благословение и проклятие гасят друг друга: выпало второе — оба пропадают. Пары: '
      + BLESSINGS.filter((effect) => effect.opposite).map((effect) => effect.name + ' и '
        + CURSES.find((curse) => curse.id === effect.opposite).name).join(', ')
      + '. Жизни, которые база уже получила или потеряла, остаются.'));
}

function maps() {
  return section('maps', 'Карты',
    p('Карт двенадцать, у каждой своя местность и своё правило. Стример или модератор выбирает карту номером в чате, пока идёт '
      + 'набор; не выбрал — карта случайная.'),
    h('div', 'maps', BIOMES.map((biome, i) => h('div', 'map', h('i', '', String(i + 1)),
      h('div', '', h('h4', '', BIOME_RULES[biome].name), p(capital(BIOME_RULES[biome].text) + '.'))))));
}

function paragon() {
  return section('paragon', 'Сон и парагон',
    list([
      [b('Сон.'), ' Кто ' + SLEEP_AFTER + ' волн подряд и не меньше ' + SLEEP_IDLE / 60 + ' минут не пишет команд игры, засыпает (или сразу — командой ', c('сон'), '): уходит с карты, его монеты '
        + 'делятся между отрядом. Любая команда — и он снова на карте с тем же оружием и навыками.'],
      [b('Парагон.'), ' Нужны божественное оружие, частица бога из гачи и победа над Диабло: он выходит на каждой '
        + FINALE.every + '-й волне, и в миг его гибели игрок должен быть на карте. Тогда мощь навсегда выше на '
        + pct(MIGHT.paragon) + ', а у ника — лицо Диабло с номером парагона. Частица при этом сгорает: для следующего '
        + 'парагона её надо выбить снова. Не везёт с частицей — ' + PARAGON_KILLS + '-й Диабло, убитый с божественным оружием, '
        + 'даёт парагон и без неё; счёт копится между играми и после каждого парагона начинается заново.'],
    ]));
}

function skillRow(skills, numberOf) {
  const row = h('ul', 'skills', skills.slice().sort((a, b) => numberOf(a) - numberOf(b))
    .map((skill) => skillItem(skill, numberOf(skill))));
  row.style.setProperty('--cols', String(skills.length));
  return row;
}

function skillItem(skill, number) {
  const many = skill.max > 1 ? h('span', 'max', 'можно взять ' + skill.max + ' раза')
    : skill.shared ? h('span', 'max', 'одно на отряд') : null;
  return h('li', 'skill', h('div', 'skill-head', h('i', 'num', String(number)), b(skill.name), many),
    p(capital(skill.text) + '.'));
}

function classCard(cls) {
  const own = (style) => (skill) => (skill.styles ? skill.styles.includes(style.id) : skill.style === style.id);
  const common = cls.abilities.filter((skill) => !skill.style && !skill.styles);
  const numbers = (style) => {
    const order = choiceOf(cls.id, [style.id]).map((option) => option.skill.id);
    return (skill) => order.indexOf(skill.id) + 1;
  };
  const shared = cls.styles.every((style) => common.every((skill) => numbers(style)(skill) === numbers(cls.styles[0])(skill)));
  const node = h('article', 'class', h('header', 'class-head', picture(heroUrl(skinOf(cls.id), 128), 'face'),
    h('div', '', h('h3', '', cls.name), p(cls.summary + '.'))),
  p(b('До стиля: '), capital(cls.main(cls.base)) + '.'),
  cls.styles.map((style, i) => {
    const skills = cls.upgrades.filter(own(style)).concat(cls.abilities.filter(own(style)), shared ? [] : common);
    const master = cls.master && cls.master.style === style.id ? cls.master : null;
    return h('div', 'style', h('div', 'style-head', picture(heroUrl(skinOf(cls.id, [style.id]), 112), 'face'),
      h('div', '', h('h4', '', h('i', 'num', String(i + 1)), style.name), p(capital(style.text) + '.'))),
    skillRow(skills, numbers(style)),
    master ? p(b(master.name + ': '), 'если взять «' + master.parts.map((id) => (cls.upgrades.concat(cls.abilities)
      .find((skill) => skill.id === id) || {}).name).join('», «') + '», они сливаются: ' + master.text + '.') : null);
  }),
  common.length && shared ? h('div', 'style', h('h4', '', 'Способности для любого стиля'),
    skillRow(common, numbers(cls.styles[0]))) : null);
  node.id = 'class-' + cls.id;
  node.style.setProperty('--tone', cls.color);
  return node;
}

function classes() {
  return section('classes', 'Классы',
    p('Классов ' + CLASSES.length + ', класс выпадает случайно. У каждого три стиля — первый камень навыка выбирает '
      + 'один из них. Дальше в выборе только навыки своего стиля и общие способности класса. Номера — те же, что в '
      + 'выборе в игре: выпал камень — пиши в чат эту цифру. Навыки с жёлтой пометкой «можно взять 2–3 раза» можно '
      + 'брать повторно; в игре у них счётчик, например «1/3».'),
    h('nav', 'class-index', CLASSES.map((cls) => {
      const link = h('a', '', picture(heroUrl(cls.id, 64)), cls.name);
      link.href = '#class-' + cls.id;
      link.style.setProperty('--tone', cls.color);
      return link;
    })),
    CLASSES.map(classCard));
}

const PARTS = [['start', 'Коротко'], ['commands', 'Команды'], ['hero', 'Защитник'], ['coins', 'Монеты и гача'],
  ['stones', 'Навыки'], ['elements', 'Стихии'], ['mobs', 'Мобы'], ['maps', 'Карты'], ['paragon', 'Парагон'],
  ['classes', 'Классы']];

function render() {
  const toc = document.getElementById('toc');
  for (const [id, title] of PARTS) {
    const link = h('a', '', title);
    link.href = '#' + id;
    toc.append(link);
  }
  document.getElementById('guide').append(lead(), quick(), commands(), hero(), coins(), stones(), elements(), mobs(),
    maps(), paragon(), classes());
  if (location.hash) {
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
  }
}

render();

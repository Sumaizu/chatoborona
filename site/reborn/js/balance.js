export const LIVES = 20;
export const LEVEL_MAX = 100;
export const TICK = 0.05;
export const SLEEP_AFTER = 10;
export const SLEEP_IDLE = 600;

export const TOWER = { damage: 7 };
export const RESIST = { every: 10, keep: 0.93 };

export const resistOf = (wave) => 1 - Math.pow(RESIST.keep, Math.max(0, wave) / RESIST.every);

export const STAT = { grades: { low: 6, mid: 12, high: 18 }, mastery: 12, damage: 0.02, skill: 0.02, critBase: 1.5,
  critPower: 0.015, critChance: 0.005, critMax: 0.5, speed: 0.02, reach: 0.02, element: 0.02, masteryMax: 0.6,
  masteryHalf: 20, luckHalf: 20 };
export const MIGHT = { base: 100, paragon: 0.05, lift: 0.45, damage: 1 };

export const MOBS = {
  normal: { name: 'Зомби', hp: 1, speed: 1, xp: 1, coins: 1, leak: 1 },
  fast: { name: 'Пёс', hp: 0.6, speed: 1.7, xp: 1, coins: 1, leak: 1 },
  tough: { name: 'Громила', hp: 2.6, speed: 0.7, xp: 2, coins: 1, leak: 2 },
  swarm: { name: 'Крыса', hp: 0.35, speed: 1.25, xp: 1, coins: 1, leak: 1 },
  elite: { name: 'Элитный', hp: 4.5, speed: 0.85, xp: 5, coins: 3, leak: 3, elite: true },
  boss: { name: 'Босс', hp: 6, speed: 0.6, xp: 20, coins: 10, leak: 6, boss: true },
};

export const TERRAIN = { cut: 0.5, more: 0.25, hill: 0.8, watch: 2.5, grave: 0.5, favor: 3, slow: 0.8, light: 3,
  bodiless: ['ember', 'frostling', 'stormling', 'sludge', 'slime1', 'slime2', 'slime3', 'ghost', 'mirage', 'golem',
    'mimic', 'shade', 'slimeking', 'hopper', 'spark', 'slimemother', 'wingslime', 'magmaslime', 'frostslime',
    'stormslime', 'slimegiant', 'elemlord', 'banshee'] };

const share = (value) => Math.round(Math.abs(1 - value) * 100) + '%';
const weaker = share(TERRAIN.cut), more = share(1 + TERRAIN.more), slower = share(TERRAIN.slow);

export const BIOME_RULES = {
  grass: { name: 'Луг', text: 'обычная карта' },
  volcano: { name: 'Огненные недры', text: 'четверть карты в лаве; ледяные и водные приёмы и урон на ' + weaker
    + ' слабее; чаще идут демоны', weak: ['ice', 'water'], dry: true, lava: true, favor: 'demons' },
  swamp: { name: 'Болото', text: 'четверть карты в болотах; мобов на ' + more + ' больше, но все на ' + slower
    + ' медленнее; чаще идут слизни', ground: TERRAIN.slow, air: TERRAIN.slow, more: 'all', favor: 'slimes' },
  snow: { name: 'Арктика', text: 'всегда идёт снег в 3 слоя, как у криомантов; огненные приёмы и урон на ' + weaker
    + ' слабее; на льду озёр можно стоять', weak: ['fire'], ice: true, snow: 3 },
  desert: { name: 'Пустыня', text: 'песчаные бури снижают дальность атак в 1,5 раза. У атак на всю карту радиус 10 клеток. Дождь и снег недоступны. Барханы работают как холмы',
    calm: true, sandstorm: true },
  graveyard: { name: 'Кладбище', text: 'павшие один раз встают скелетами с 50% исходного здоровья, элита и боссы — элитными; '
    + 'в тумане 25% ударов мимо, свет светлячка и путеводный свет жреца его рассеивают', rise: true, fogMiss: 0.25,
    dry: true, swim: true, favor: 'undead' },
  jungle: { name: 'Джунгли', text: 'густая листва закрывает обзор; летучих мобов на ' + share(1 - TERRAIN.more)
    + ' меньше; у лесников, зверей и питомцев мощь +20%', less: 'air',
    kin: { classes: ['forester'], styles: ['raiju', 'kraken', 'dragon', 'serpent'], might: 0.2 } },
  canyon: { name: 'Каньон', text: 'на холме дальность +1 клетка, а не +0,8; чаще идут звери', hill: 1,
    favor: 'beasts' },
  cave: { name: 'Пещера', text: 'темно: свет — на ' + TERRAIN.light + ' клетки вокруг каждого защитника, бить можно '
    + 'только тех, кто на свету; удары по площади вокруг себя бьют и в темноте', dark: TERRAIN.light },
  ruins: { name: 'Городские руины', text: 'много развалин; каменные стены хранителя на 50% прочнее', wall: 1.5 },
  sea: { name: 'Море', text: 'вся карта — вода, стоять можно только на подмостках; у магов воды мощь +25%',
    kin: { classes: ['frost'], styles: [], might: 0.25 } },
  sky: { name: 'Небесные острова', text: 'стоять можно только на островах; мобы на 25% слабее', hp: 0.75 },
};

export const POWERS = {
  dash: { id: 'dash', name: 'Рывок', text: 'временами бежит вдвое быстрее', every: 6, time: 1.5, boost: 1 },
  mend: { id: 'mend', name: 'Лечение', text: 'лечит мобов вокруг себя', range: 4, heal: 0.015 },
  armor: { id: 'armor', name: 'Броня', text: 'получает на 35% меньше урона', cut: 0.35 },
  brood: { id: 'brood', name: 'Выводок', text: 'призывает крыс', every: 5, count: 2, hp: 0.7, summon: 'swarm',
    look: 'rat' },
  regen: { id: 'regen', name: 'Регенерация', text: 'постоянно восстанавливает здоровье', heal: 0.012 },
  hook: { id: 'hook', name: 'Хук', text: 'раз в 10 секунд закидывает крюк в случайного защитника и подтягивает его '
    + 'на свободную клетку рядом с собой; механика с гигантской турелью не сдвинуть', every: 10, first: 4, fly: 2, pull: 2 },
  rage: { id: 'rage', name: 'Ярость', text: 'чем меньше здоровья, тем быстрее бежит', boost: 0.8 },
  horde: { id: 'horde', name: 'Орда', text: 'призывает стаи крыс', every: 5, count: 3, hp: 0.7, summon: 'swarm',
    look: 'rat' },
  fury: { id: 'fury', name: 'Адский жар', text: 'мобы рядом бегут на 30% быстрее', range: 1.8, boost: 0.3 },
  imps: { id: 'imps', name: 'Призыв бесов', text: 'призывает бесят', every: 6, count: 2, hp: 0.8, summon: 'normal',
    look: 'imp' },
  shield: { id: 'shield', name: 'Щит', text: 'раз в 8 секунд неуязвим на 2 секунды', every: 8, time: 2 },
  split: { id: 'split', name: 'Деление', text: 'при смерти распадается на двух больших слизней' },
  veil: { id: 'veil', name: 'Невидимость', text: 'раз в 6 секунд на 2 секунды пропадает из прицелов', every: 6,
    time: 2 },
  raise: { id: 'raise', name: 'Поднять мёртвых', text: 'раз в 7 секунд поднимает двух скелетов', every: 7, count: 2,
    hp: 0.8, summon: 'normal', look: 'skeleton' },
  frenzy: { id: 'frenzy', name: 'Неистовство', text: 'раз в 8 секунд на 3 секунды несётся почти вдвое быстрее, '
    + 'и его не остановить', every: 8, time: 3, boost: 0.8, steady: true },
  steadfast: { id: 'steadfast', name: 'Каменная кожа', text: 'не замедляется, не оглушается, не отбрасывается '
    + 'и получает на 20% меньше урона', cut: 0.2, firm: true },
  doom: { id: 'doom', name: 'Владыка ужаса', text: 'не замедляется, не оглушается и не отбрасывается; дойдёт до '
    + 'сердца — разобьёт его одним ударом', firm: true },
  hex: { id: 'hex', name: 'Сглаз', text: 'раз в 6 секунд оглушает ближайшего защитника на 1,5 секунды', every: 6,
    range: 3, hold: 1.5 },
  leech: { id: 'leech', name: 'Кровосос', text: 'лечится, когда рядом гибнут мобы', range: 2.5, drain: 0.1 },
  blink: { id: 'blink', name: 'Скачок', text: 'раз в 6 секунд прыгает на 2,5 клетки вперёд', every: 6, jump: 2.5 },
  undying: { id: 'undying', name: 'Бессмертие', text: 'после смерти встаёт с полным здоровьем и поднимает трёх '
    + 'скелетов; жрец упокаивает его насовсем', revive: 1, raise: 3 },
  swoop: { id: 'swoop', name: 'Пике', text: 'раз в 8 секунд пикирует на ближайшего защитника и оглушает его на секунду',
    every: 8, range: 3, hold: 1 },
  ward: { id: 'ward', name: 'Оберег', text: 'раз в 10 секунд даёт мобам вокруг щит на 10% их здоровья', every: 10,
    range: 2.5, ward: 0.1 },
  carry: { id: 'carry', name: 'Носильщик', text: 'несёт трёх гоблинов: теряя здоровье, роняет их по одному', cargo: 3,
    hp: 0.6 },
  mirror: { id: 'mirror', name: 'Зеркало', text: 'раз в 6 секунд поднимает зеркало: удар отражается, стрелявший '
    + 'оглушён на 1,5 секунды', every: 6, time: 2, hold: 1.5 },
  curl: { id: 'curl', name: 'Клубок', text: 'от сильного удара сворачивается: 2 секунды неуязвим и катится вдвое '
    + 'быстрее', share: 0.15, time: 2, boost: 1, rest: 6 },
  tunnel: { id: 'tunnel', name: 'Подкоп', text: 'ползёт под землёй и выныривает раз в 6 секунд на 2 — только тогда его '
    + 'можно бить', every: 6, time: 2, reach: 1.5 },
  breath: { id: 'breath', name: 'Огненное дыхание', text: 'раз в 10 секунд дышит огнём по прямой: защитники на линии '
    + 'оглушены на 2 секунды, мины и лужи сгорают; огонь его жжёт вдвое слабее', every: 10, length: 6, width: 0.7,
    hold: 2 },
  web: { id: 'web', name: 'Паутина', text: 'раз в 7 секунд опутывает защитника — 5 секунд он бьёт вдвое медленнее; '
    + 'при смерти выпускает восемь паучат', every: 7, range: 3, time: 5, slow: 2, brood: 8, hp: 0.5 },
  treasure: { id: 'treasure', name: 'Сокровище', text: 'за убийство — золото всем, кто бил, и двойные монеты '
    + 'в следующей волне; дойдя до сердца, зарывается в землю' },
  ooze: { id: 'ooze', name: 'Слизь', text: 'раз в 7 секунд выпускает двух слизнят, а при смерти распадается на двух '
    + 'слизней', every: 7, count: 2, hp: 0.7, summon: 'swarm', look: 'slime1' },
  drums: { id: 'drums', name: 'Боевые барабаны', text: 'раз в 8 секунд созывает четырёх гоблинов', every: 8, count: 4,
    hp: 0.6, summon: 'normal', look: 'goblin' },
  portal: { id: 'portal', name: 'Врата ада', text: 'раз в 9 секунд открывает врата: выбегают две адские гончие',
    every: 9, count: 2, hp: 0.7, summon: 'fast', look: 'hellhound' },
  wail: { id: 'wail', name: 'Вопль', text: 'раз в 8 секунд кричит: защитники на 3 клетки вокруг оглушены на секунду',
    every: 8, range: 3, hold: 1 },
  roar: { id: 'roar', name: 'Рёв', text: 'раз в 8 секунд ревёт: звери на 3 клетки вокруг 3 секунды бегут на 40% '
    + 'быстрее', every: 8, range: 3, time: 3, boost: 0.4 },
  shift: { id: 'shift', name: 'Смена стихии', text: 'раз в 6 секунд меняет стихию — огонь, лёд, молния, яд — и не '
    + 'боится той, что сейчас', every: 6, cycle: ['fire', 'ice', 'storm', 'poison'] },
};

export const SILVER = { from: 4, chance: 0.04, step: 0.002, max: 0.1, least: 1, most: 4, hp: 2.5, xp: 3, coins: 2, burst: 1.5,
  daze: 1.5, split: 0.3 };

export const AFFIXES = [
  { id: 'swift', name: 'Быстрый', text: 'бегает на 40% быстрее', speed: 0.4 },
  { id: 'sturdy', name: 'Живучий', text: 'вдвое крепче', hp: 2 },
  { id: 'armored', name: 'Бронированный', text: 'получает на 30% меньше урона', armor: 0.3 },
  { id: 'fireproof', name: 'Огнеупорный', text: 'огонь его не берёт', element: 'fire' },
  { id: 'frostproof', name: 'Морозостойкий', text: 'лёд его не берёт: не мёрзнет и не замедляется', element: 'ice' },
  { id: 'grounded', name: 'Заземлённый', text: 'молнии его не берут', element: 'storm' },
  { id: 'antidote', name: 'Ядоустойчивый', text: 'яд его не берёт', element: 'poison' },
  { id: 'regen', name: 'Живой', power: 'regen' },
  { id: 'steadfast', name: 'Неудержимый', power: 'steadfast' },
  { id: 'rage', name: 'Яростный', power: 'rage' },
  { id: 'leech', name: 'Кровосос', power: 'leech' },
  { id: 'blink', name: 'Прыгучий', power: 'blink' },
  { id: 'shield', name: 'Щитоносный', power: 'shield' },
  { id: 'veil', name: 'Невидимка', power: 'veil' },
  { id: 'dash', name: 'Рывок', power: 'dash' },
  { id: 'ward', name: 'Оберегающий', power: 'ward' },
  { id: 'burst', name: 'Взрывной', text: 'умирая, взрывается и оглушает защитников рядом на 1,5 секунды',
    burst: true },
  { id: 'split', name: 'Делящийся', text: 'умирая, распадается на двух обычных', split: true },
];

export const silverChance = (wave) => (wave < SILVER.from ? 0 : Math.min(SILVER.max, SILVER.chance + SILVER.step
  * (wave - SILVER.from)));


export const MIMIC = { id: 'mimic', name: 'Мимик', power: 'treasure', glow: '#facc15', treasure: true, hp: 1.6,
  chance: 0.05, from: 3, coins: 20, coinsStep: 1 };

export const ELITE_ODDS = { from: 3, base: 0.15, step: 0.012, top: 0.7, fall: 0.45, max: 4 };

export const REWARD = { coins: 6, coinsStep: 0.9, xp: 3, xpStep: 0.35 };

export const ELITES = [
  { id: 'leader', name: 'Вожак', power: 'dash', glow: '#facc15' },
  { id: 'plague', name: 'Чумной', power: 'mend', glow: '#4ade80', undead: true },
  { id: 'knight', name: 'Латник', power: 'armor', glow: '#93c5fd', undead: true },
  { id: 'ratking', name: 'Крысиный король', power: 'brood', glow: '#c084fc' },
  { id: 'blazer', name: 'Огненный бес', power: 'fury', glow: '#f97316', from: 15 },
  { id: 'slimeking', name: 'Слизень-король', power: 'split', glow: '#4ade80', from: 30, slime: 4 },
  { id: 'shade', name: 'Тень', power: 'veil', glow: '#a78bfa', from: 6 },
  { id: 'blinker', name: 'Прыгун', power: 'blink', glow: '#22d3ee', from: 8 },
  { id: 'necro', name: 'Некромант', power: 'raise', glow: '#a3e635', from: 9, undead: true },
  { id: 'witch', name: 'Ведьма', power: 'hex', glow: '#e879f9', from: 10 },
  { id: 'berserk', name: 'Берсерк', power: 'frenzy', glow: '#ef4444', from: 12 },
  { id: 'golem', name: 'Каменный голем', power: 'steadfast', glow: '#a8a29e', from: 14 },
  { id: 'vampire', name: 'Вампир', power: 'leech', glow: '#dc2626', from: 18 },
  { id: 'goblinshaman', name: 'Гоблин-шаман', power: 'ward', glow: '#4ade80', from: 11 },
  { id: 'ogre', name: 'Огр-носильщик', power: 'carry', glow: '#84cc16', from: 20 },
  { id: 'mirrorknight', name: 'Зеркальщик', power: 'mirror', glow: '#e2e8f0', from: 28 },
  { id: 'armadillo', name: 'Броненосец', power: 'curl', glow: '#d6a35c', from: 33 },
];

export const BOSSES = [
  { id: 'butcher', name: 'Мясник', power: 'regen', skill: 'hook', glow: '#ef4444' },
  { id: 'crusher', name: 'Костолом', power: 'rage', glow: '#fb923c' },
  { id: 'mother', name: 'Крысиная матка', power: 'horde', glow: '#c084fc' },
  { id: 'warden', name: 'Страж склепа', power: 'shield', glow: '#67e8f9', undead: true },
  { id: 'archdemon', name: 'Архидемон', power: 'imps', glow: '#ef4444', from: 20 },
  { id: 'lich', name: 'Король-лич', power: 'undying', glow: '#a3e635', from: 30, undead: true },
  { id: 'worm', name: 'Червь-пожиратель', power: 'tunnel', glow: '#c2410c', from: 40, leak: 10 },
  { id: 'dragon', name: 'Дракон', power: 'breath', glow: '#f97316', from: 50, flying: true, fireproof: 0.5 },
  { id: 'spiderqueen', name: 'Матка пауков', power: 'web', glow: '#a855f7', from: 60 },
  { id: 'slimemother', name: 'Праматерь слизи', power: 'ooze', glow: '#4ade80', slime: 3 },
  { id: 'slimegiant', name: 'Слизень-исполин', power: 'leech', glow: '#22c55e', slime: 4, from: 30 },
  { id: 'gatekeeper', name: 'Привратник ада', power: 'portal', glow: '#f97316' },
  { id: 'elemlord', name: 'Владыка стихий', power: 'shift', glow: '#38bdf8', element: 'fire' },
  { id: 'banshee', name: 'Банши', power: 'wail', glow: '#c4b5fd', from: 20, flying: true },
  { id: 'shatun', name: 'Медведь-шатун', power: 'roar', glow: '#b45309', from: 20 },
  { id: 'warlord', name: 'Вождь орды', power: 'drums', glow: '#84cc16', from: 30 },
];

export const DIABLO = { id: 'diablo', name: 'Диабло', title: 'Последний босс', power: 'doom', glow: '#dc2626',
  hp: 5, fatal: true, pace: 2 / 3, smash: 5 };

export const LOOKS = {
  normal: [{ id: 'zombie', name: 'Зомби', undead: true },
    { id: 'skeleton', name: 'Скелет', from: 3, undead: true, revive: 1, hp: 0.6,
      text: 'встаёт после смерти, если его не упокоил жрец' },
    { id: 'imp', name: 'Бесёнок', from: 8 },
    { id: 'slime2', name: 'Слизень', from: 12, slime: 2, text: 'при смерти делится на двух слизнят' },
    { id: 'ember', name: 'Огненный элементаль', from: 16, element: 'fire', text: 'огонь его не берёт' },
    { id: 'frostling', name: 'Ледяной элементаль', from: 18, element: 'ice',
      text: 'лёд его не берёт: не мёрзнет и не замедляется' },
    { id: 'mole', name: 'Крот', from: 9, burrow: { every: 5, time: 1.5 },
      text: 'временами зарывается: под землёй его не достать, мины и стены ему нипочём' },
    { id: 'ghost', name: 'Призрак', from: 13, undead: true, phase: { every: 4, time: 1 },
      text: 'временами бесплотен: проходит сквозь стены и мины, урон по нему вдвое слабее — кроме света жреца' },
    { id: 'harpy', name: 'Гарпия', from: 19, flying: true, power: 'swoop',
      text: 'летает и раз в 8 секунд оглушает ближайшего защитника на секунду' },
    { id: 'goblin', name: 'Гоблин' },
    { id: 'boar', name: 'Кабан' },
    { id: 'orc', name: 'Орк', from: 10, hp: 1.3 },
    { id: 'wingslime', name: 'Крылатый слизень', from: 12, flying: true,
      text: 'летает: стены, мины и лужи его не держат' },
    { id: 'frostslime', name: 'Ледяной слизень', from: 24, element: 'ice',
      text: 'лёд его не берёт: не мёрзнет и не замедляется' }],
  fast: [{ id: 'dog', name: 'Пёс' }, { id: 'crow', name: 'Ворон', from: 4, flying: true },
    { id: 'hellhound', name: 'Адская гончая', from: 12 },
    { id: 'bonehound', name: 'Костяной пёс', from: 9, undead: true, revive: 1, hp: 0.6,
      text: 'встаёт после смерти' },
    { id: 'stormling', name: 'Грозовой элементаль', from: 22, element: 'storm', text: 'молнии его не берут' },
    { id: 'thief', name: 'Воришка', from: 7, thief: 3,
      text: 'крадёт по 3 монеты у тех, мимо кого бежит; кто его добьёт — заберёт всё украденное' },
    { id: 'mirage', name: 'Мираж', from: 24, mirage: true,
      text: 'от первого удара распадается на трёх — настоящий один' },
    { id: 'hopper', name: 'Попрыгунчик', from: 5 },
    { id: 'wolfrider', name: 'Волчий всадник', from: 12, hp: 1.3 },
    { id: 'stormslime', name: 'Грозовой слизень', from: 28, element: 'storm', text: 'молнии его не берут' }],
  tough: [{ id: 'brute', name: 'Громила' }, { id: 'demon', name: 'Демон', from: 14 },
    { id: 'skelwarrior', name: 'Скелет-латник', from: 11, undead: true, revive: 1, armor: 0.25, hp: 0.6,
      text: 'в броне: на 25% крепче к урону, и встаёт после смерти' },
    { id: 'slime3', name: 'Большой слизень', from: 20, slime: 3, text: 'при смерти делится на двух слизней' },
    { id: 'sludge', name: 'Ядовитый элементаль', from: 25, element: 'poison', text: 'яд его не берёт' },
    { id: 'shieldbearer', name: 'Щитоносец', from: 15, front: 0.6,
      text: 'щит спереди: кто стоит впереди него по дороге, бьёт на 60% слабее — бейте сбоку и сзади' },
    { id: 'bear', name: 'Медведь' },
    { id: 'troll', name: 'Тролль', from: 20, power: 'regen', text: 'постоянно восстанавливает здоровье' },
    { id: 'magmaslime', name: 'Магмовый слизень', from: 20, element: 'fire', text: 'огонь его не берёт' }],
  swarm: [{ id: 'rat', name: 'Крыса' }, { id: 'bat', name: 'Летучая мышь', from: 6, flying: true },
    { id: 'slime1', name: 'Слизнёнок', from: 5, slime: 1 }, { id: 'spiderling', name: 'Паучонок', only: true },
    { id: 'hand', name: 'Рука мертвеца', undead: true }, { id: 'goblinkid', name: 'Гоблинёнок' },
    { id: 'devilkin', name: 'Чертёнок', from: 8 },
    { id: 'spark', name: 'Искра', from: 16, element: 'storm', text: 'молнии её не берут' }],
};

export const FAMILIES = [
  { id: 'undead', name: 'нежить', of: 'нежити', hp: 0.78,
    looks: ['zombie', 'skeleton', 'ghost', 'bonehound', 'skelwarrior', 'hand', 'bat'],
    elites: ['plague', 'knight', 'shade', 'necro', 'vampire'], bosses: ['warden', 'banshee', 'lich'] },
  { id: 'beasts', name: 'звери', of: 'зверей', hp: 1.08,
    looks: ['boar', 'mole', 'harpy', 'dog', 'crow', 'bear', 'rat', 'bat'],
    elites: ['leader', 'ratking', 'armadillo'], bosses: ['mother', 'shatun', 'worm', 'spiderqueen'] },
  { id: 'horde', name: 'орда', of: 'орды', hp: 0.95, count: 1.6,
    looks: ['goblin', 'orc', 'thief', 'wolfrider', 'brute', 'shieldbearer', 'troll', 'goblinkid'],
    elites: ['witch', 'goblinshaman', 'berserk', 'ogre'], bosses: ['crusher', 'butcher', 'warlord'] },
  { id: 'slimes', name: 'слизни', of: 'слизней', from: 5, hp: 0.78,
    looks: ['slime2', 'wingslime', 'frostslime', 'hopper', 'stormslime', 'slime3', 'magmaslime', 'slime1'],
    elites: ['slimeking'], bosses: ['slimemother', 'slimegiant'] },
  { id: 'demons', name: 'демоны', of: 'демонов', from: 8, hp: 1.3,
    looks: ['imp', 'hellhound', 'demon', 'devilkin'], elites: ['blazer', 'mirrorknight'],
    bosses: ['gatekeeper', 'archdemon'] },
  { id: 'elements', name: 'стихии', of: 'стихий', from: 16, hp: 1.05,
    looks: ['ember', 'frostling', 'stormling', 'mirage', 'sludge', 'spark'], elites: ['golem', 'blinker'],
    bosses: ['elemlord', 'dragon'] },
];

export const FAMILY_BY_ID = new Map(FAMILIES.map((family) => [family.id, family]));

export const FINALE = { id: 'finale', name: 'Диабло', of: 'Диабло', every: 100, hp: 1, looks: [], elites: [],
  bosses: [DIABLO.id] };

const earliest = (list) => list.reduce((best, kind) => ((kind.from || 0) < (best.from || 0) ? kind : best));

export function familyPool(family, list, wave) {
  const own = list.filter((kind) => family.looks.includes(kind.id) || family.elites.includes(kind.id)
    || family.bosses.includes(kind.id));
  if (!own.length) return [];
  const ready = own.filter((kind) => !kind.from || kind.from <= wave);
  return ready.length ? ready : [earliest(own)];
}

export const SLIMES = ['swarm', 'normal', 'tough'];

export const lookOf = (id) => {
  for (const list of Object.values(LOOKS)) {
    const look = list.find((item) => item.id === id);
    if (look) return look;
  }
  return null;
};

export const WAVE = {
  hp: 8,
  growth: 1.05,
  accel: 0.0003,
  players: 0.75,
  crowd: 0.85,
  pivot: 10,
  wall: 60,
  wallGrowth: 0.0015,
  calm: 90,
  calmGrowth: 1.1,
  solo: 0.6,
  least: 5,
  speed: 1.4,
  count: 8,
  countStep: 0.4,
  countMax: 24,
  gap: 0.8,
  swarmGap: 0.4,
  bigGap: 1.5,
};

export const XP = { first: 10, step: 3, bend: 0.05, from: 10 };

const PATTERN = [
  { cycle: ['normal'] },
  { cycle: ['normal', 'normal', 'fast'] },
  { cycle: ['swarm'], size: 2 },
  { cycle: ['normal', 'normal', 'tough'] },
  { cycle: ['normal', 'normal', 'fast', 'swarm'] },
  { cycle: ['fast'] },
  { cycle: ['normal', 'fast', 'tough'] },
  { cycle: ['swarm', 'swarm', 'tough'], size: 1.5 },
  { cycle: ['normal', 'fast', 'tough', 'normal'] },
  { cycle: ['normal'], size: 0.5, bosses: 1 },
];

let table = null, tableKey = '';

function totals() {
  const key = [XP.first, XP.step, XP.bend, XP.from].join('/');
  if (table && key === tableKey) return table;
  table = [0, 0];
  for (let level = 1; level < LEVEL_MAX; level++) {
    const late = Math.max(0, level - XP.from);
    table.push(table[level] + Math.round(XP.first + XP.step * (level - 1) + XP.bend * late * late));
  }
  tableKey = key;
  return table;
}

export function levelOf(xp) {
  const t = totals();
  let low = 1, high = LEVEL_MAX;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (t[mid] <= xp) low = mid;
    else high = mid - 1;
  }
  return low;
}

export const xpForLevel = (level) => totals()[Math.max(1, Math.min(LEVEL_MAX, level))];

export const TEMPO = { low: 30, high: 70, mid: 50, from: 10, odds: [0.25, 0.25, 0.5] };

export function rollTempo(random) {
  const { low, high, mid, odds } = TEMPO, part = (high - low) / odds.length;
  let roll = random(), band = 0;
  while (band < odds.length - 1 && roll >= odds[band]) roll -= odds[band++];
  const end = low + (band + Math.min(1, roll / odds[band])) * part;
  return (mid - TEMPO.from) / (end - TEMPO.from);
}

export function waveHp(wave, type, players, tempo = 1) {
  const calm = Math.max(0, wave - WAVE.calm), n = wave - 1 - calm;
  const paced = Math.min(n, TEMPO.from) + Math.max(0, n - TEMPO.from) * tempo;
  const late = Math.max(0, n - WAVE.wall);
  return WAVE.hp * MOBS[type].hp * Math.pow(WAVE.growth, paced)
    * Math.exp(WAVE.accel * paced * paced + WAVE.wallGrowth * late * late) * Math.pow(WAVE.calmGrowth, calm)
    * crowdFactor(players);
}

export function crowdFactor(players) {
  const p = Math.max(WAVE.least, players), few = 1 - WAVE.solo * Math.exp((1 - p) / 2);
  if (p <= WAVE.pivot) return Math.pow(p, WAVE.players) * few;
  return Math.pow(WAVE.pivot, WAVE.players) * Math.pow(p / WAVE.pivot, WAVE.crowd) * few;
}

export function waveSpawns(wave, crowd = 1) {
  const plan = PATTERN[(wave - 1) % PATTERN.length];
  const count = Math.round(Math.min(WAVE.countMax, WAVE.count + WAVE.countStep * (wave - 1)) * (plan.size || 1)
    * crowd);
  const spawns = [];
  let delay = 0;
  for (let i = 0; i < count; i++) {
    const type = plan.cycle[i % plan.cycle.length];
    spawns.push({ type, delay });
    delay += (type === 'swarm' ? WAVE.swarmGap : WAVE.gap) / crowd;
  }
  const big = (type, amount) => {
    for (let i = 0; i < amount; i++) {
      delay += WAVE.bigGap;
      spawns.push({ type, delay });
    }
  };
  if (plan.bosses) big('boss', plan.bosses + Math.floor(wave / 50));
  return spawns;
}

export function eliteCount(wave, random) {
  if (wave < ELITE_ODDS.from) return 0;
  let chance = Math.min(ELITE_ODDS.top, ELITE_ODDS.base + ELITE_ODDS.step * wave), count = 0;
  while (count < ELITE_ODDS.max && random() < chance) {
    count += 1;
    chance *= ELITE_ODDS.fall;
  }
  return count;
}

export const waveReward = (wave) => ({
  coins: Math.round(REWARD.coins + REWARD.coinsStep * wave),
  xp: Math.round((REWARD.xp + REWARD.xpStep * wave) * 10) / 10,
});

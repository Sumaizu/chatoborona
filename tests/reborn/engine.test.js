import { test, eq, ok, no } from './harness.js';
import { PLAIN, makeGame, memoryStorage, runFor, seeded, until } from './fixtures.js';
import { COMMANDS, HELPER, SQUAD, REROLL_PRICE, TWIN_QUEUE, ASCEND_TIME, CARD_LONGEST, CARD_MIN, CARD_ROOM, CARD_TIME, DIVINE_TIME, HOLD_SHOW, OVER_TIME, PICK_TIME, Profiles, QUICK_PAUSE,
  QUICK_WAVE, SKILL_TIME, SKILLS_TIME, SPEED_MAX, NAP_WAVES, SPIN_LIMIT, SUMMIT_EVERY, SUMMIT_TIME }
  from '../../site/reborn/js/engine.js';
import { DIABLO, FAMILY_BY_ID, crowdFactor, MIGHT, REWARD, SLEEP_AFTER, SLEEP_IDLE, TEMPO, TICK, waveReward }
  from '../../site/reborn/js/balance.js';
import { ASCEND_AT, PRICE, QUEUE_CAP, RARITIES, RUSH, SHOW_FAST, SHOW_TIME, SLOTS, SPIN_TIME, TIER_STEPS, ascend,
  makeWeapon } from '../../site/reborn/js/gacha.js';
import { CLASSES, CLASS_BY_ID, STONES, STONE_CHANCE, poolOf, roleOf } from '../../site/reborn/js/classes.js';
import { ODDS, effectOf, rollEvent } from '../../site/reborn/js/events.js';
import { BIOMES, OPEN_BIOMES, SIZE, cellName } from '../../site/reborn/js/field.js';

const MOD = { mod: true };
const say = (game, user, text, details = {}) => game.feed(user, text, Object.assign({ login: user.toLowerCase() },
  details));
const event = (kind, id) => Object.assign({ kind }, effectOf(kind, id));

function stone(game, login) {
  const slot = { id: 97, login, outcome: { kind: 'stone' }, phase: 'spin', left: 0 };
  game.slots[0] = slot;
  game._apply(slot);
  return slot;
}

function toWave(game) {
  ok(until(game, () => game.state === 'wave', 600), 'дождались волны');
}

function nearPath(game, tower) {
  return game.battle.road.some(([x, y]) => (x - tower.x) ** 2 + (y - tower.y) ** 2 <= 1.5 * 1.5);
}

test('игра: лобби, карта, подготовка, волна, снова подготовка', () => {
  const { game } = makeGame();
  ok(game.open());
  eq(game.state, 'lobby');
  eq(game.left, PLAIN.lobby);
  eq(say(game, 'Анна', 'привет'), null);
  ok(game.members.get('анна').cls, 'вступила, просто написав');
  runFor(game, PLAIN.lobby - 1);
  eq(game.state, 'lobby');
  runFor(game, 1.1);
  eq(game.state, 'placing');
  ok(game.battle);
  const tower = game.members.get('анна').tower;
  ok(tower, 'стоит на поле');
  ok(nearPath(game, tower), 'у дорожки');
  runFor(game, PLAIN.first_wave);
  eq(game.state, 'wave');
  eq(game.wave, 1);
  ok(until(game, () => game.state === 'break'));
  eq(game.left, PLAIN.wave_pause);
  runFor(game, PLAIN.wave_pause + 0.1);
  eq(game.state, 'wave');
  eq(game.wave, 2);
});

test('игра: волна кончилась быстрее десяти секунд после последнего моба — следующая через пять секунд', () => {
  const { game } = makeGame({ settings: { wave_pause: 20 } });
  game.open();
  say(game, 'Анна', 'привет');
  toWave(game);
  const finish = (since) => {
    const battle = game.battle;
    battle.spawns = [];
    battle.mobs = [];
    battle.births = [];
    battle.lastSpawn = battle.time - since;
    game.step(TICK);
    eq(game.state, 'break');
  };
  finish(QUICK_WAVE - 1);
  eq(game.left, QUICK_PAUSE, 'простая волна — короткий перерыв');
  runFor(game, QUICK_PAUSE + 0.1);
  eq(game.state, 'wave');
  finish(QUICK_WAVE + 1);
  eq(game.left, 20, 'долгая — обычный');
});

test('игра: любое сообщение в любой момент — сразу на поле у дорожки, второй раз не дублирует', () => {
  const { game } = makeGame();
  game.open();
  toWave(game);
  say(game, 'Боря', 'всем привет');
  const member = game.members.get('боря');
  ok(member.tower);
  ok(game.battle.towers.includes(member.tower));
  ok(nearPath(game, member.tower));
  say(game, 'Боря', 'ещё раз');
  eq(game.battle.towers.length, 1);
});

test('игра: при старте все встают в случайные клетки у дорожки', () => {
  const spots = new Set();
  for (let seed = 1; seed <= 4; seed++) {
    const { game } = makeGame({ seed });
    game.open();
    for (let i = 0; i < 6; i++) say(game, 'Игрок' + i, 'го');
    ok(until(game, () => game.state === 'placing'));
    for (const member of game.members.values()) {
      ok(nearPath(game, member.tower));
      spots.add(seed + ':' + member.tower.x + ',' + member.tower.y);
    }
  }
  eq(spots.size, 24, 'все клетки разные');
});

test('игра: клетка в чате переводит защитника, на дорогу нельзя', () => {
  let game = null;
  for (let seed = 1; !game; seed++) {
    const made = makeGame({ seed }).game;
    made.open();
    say(made, 'Вика', 'привет');
    ok(until(made, () => made.state === 'placing'));
    const tower = made.members.get('вика').tower;
    game = made;
  }
  const free = game.battle.bestCell(2.5);
  eq(say(game, 'Вика', cellName(free.x, free.y).toLowerCase()), 'move');
  const tower = game.members.get('вика').tower;
  eq([tower.x, tower.y], [free.x, free.y]);
  const [px, py] = game.battle.path[3];
  eq(say(game, 'Вика', cellName(px, py)), null, 'на дорогу нельзя');
  eq([tower.x, tower.y], [free.x, free.y]);
});

test('игра: перебежка сразу — и во время волны, и в подготовку', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Гена', 'я тут');
  toWave(game);
  const tower = game.members.get('гена').tower, spot = game.battle.bestCell(2.5);
  eq(say(game, 'Гена', cellName(spot.x, spot.y)), 'move', 'во время волны — сразу');
  eq([tower.x, tower.y], [spot.x, spot.y]);
  ok(tower.busy > game.battle.time, 'после перебежки секунду не стреляет');
  eq(say(game, 'Дина', cellName(spot.x, spot.y)), null, 'занятая клетка');
  ok(game.members.get('дина').tower, 'но в отряд вступила');
  ok(until(game, () => game.state === 'break'));
  const free = game.battle.bestCell(2.5);
  eq(say(game, 'Гена', cellName(free.x, free.y)), 'move', 'в подготовку тоже');
});

test('игра: ангел встаёт с поля в клетку над горой или озером, обычный герой — нет', () => {
  let game = null, spot = null;
  for (let seed = 1; !game; seed++) {
    const made = makeGame({ seed }).game;
    made.open();
    say(made, 'Вика', 'привет');
    say(made, 'Гена', 'привет');
    ok(until(made, () => made.state === 'placing'));
    const b = made.battle, at = Array.from(b.rough).find((cell) => b.free(cell % SIZE, Math.floor(cell / SIZE), true));
    if (at === undefined) continue;
    game = made;
    spot = { x: at % SIZE, y: Math.floor(at / SIZE) };
  }
  const vika = game.members.get('вика'), gena = game.members.get('гена');
  no(game.battle.free(spot.x, spot.y), 'для обычного героя клетка закрыта');
  game.battle.remove(gena.tower);
  gena.tower = null;
  eq(game._place(gena, spot), null, 'обычный герой туда не встаёт');
  game.battle.remove(vika.tower);
  vika.cls = 'priest';
  vika.skills = ['angel'];
  vika.tower = null;
  const angel = game._place(vika, spot);
  ok(angel && angel.x === spot.x && angel.y === spot.y, 'ангел встал');
});

test('игра: механик с гигантской турелью на другую клетку не переходит', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Гена', 'я тут');
  toWave(game);
  const member = game.members.get('гена'), tower = member.tower, from = [tower.x, tower.y];
  member.cls = 'mechanic';
  member.skills = ['turret', 'giant'];
  game._refresh(member);
  const spot = game.battle.bestCell(2.5);
  eq(say(game, 'Гена', cellName(spot.x, spot.y)), null, 'турель стоит на месте');
  eq([member.tower.x, member.tower.y], from);
  ok(game.notes.some((note) => note.kind === 'fixed' && note.login === 'гена'), 'ему сказано почему');
  member.cls = 'pyro';
  member.skills = ['fireball', 'giant'];
  game._refresh(member);
  eq(say(game, 'Гена', cellName(spot.x, spot.y)), 'move', 'маг огня с «Гигантским шаром» ходит как обычно');
  eq([member.tower.x, member.tower.y], [spot.x, spot.y]);
});

test('сон: механик с гигантской турелью просыпается на прежней клетке, а если она занята — на соседней; командой хода не уходит', () => {
  const { game } = makeGame();
  game.open();
  for (const name of ['Гена', 'Лев']) say(game, name, 'привет');
  toWave(game);
  const member = game.members.get('гена'), lev = game.members.get('лев');
  member.cls = 'mechanic';
  member.skills = ['turret', 'giant'];
  game._refresh(member);
  const seat = { x: member.tower.x, y: member.tower.y }, spot = game.battle.bestCell(2.5);
  eq(say(game, 'Гена', 'сон'), 'sleep');
  member.rest = 0;
  say(game, 'Гена', cellName(spot.x, spot.y));
  ok(!member.asleep && member.tower, 'проснулся');
  eq([member.tower.x, member.tower.y], [seat.x, seat.y], 'на прежней клетке, а не там, куда звал');
  eq(say(game, 'Гена', 'сон'), 'sleep');
  member.rest = 0;
  ok(game.battle.move(lev.tower, seat.x, seat.y), 'клетку занял другой');
  say(game, 'Гена', cellName(spot.x, spot.y));
  ok(member.tower, 'проснулся');
  eq(Math.max(Math.abs(member.tower.x - seat.x), Math.abs(member.tower.y - seat.y)), 1, 'на соседней клетке');
});

test('игра: в наборе стример пишет номер карты — она сразу начинается; другие номера ничего не выбирают', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  say(game, 'Анна', '11');
  eq(game.state, 'lobby', 'не стример — не выбирает');
  say(game, 'streamer', '13');
  say(game, 'streamer', '0');
  eq(game.state, 'lobby', 'нет такой карты');
  say(game, 'streamer', '3');
  eq(game.state, 'lobby', 'закрытая карта не выбирается');
  say(game, 'streamer', '11');
  eq(game.state, 'placing', 'сразу началась');
  eq(game.battle.biome, BIOMES[10]);
  ok(game.members.get('анна').tower && game.members.get('streamer').tower, 'все на поле');
  say(game, 'streamer', '3');
  eq(game.battle.biome, BIOMES[10], 'после набора номер карту не меняет');
});

test('игра: карту номером выбирает и модератор; если у него открыт выбор класса — цифра идёт туда', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  say(game, 'Мод', 'привет', MOD);
  game.members.get('мод').coins = REROLL_PRICE;
  say(game, 'Мод', 'реролл', MOD);
  runFor(game, 0.2);
  eq(say(game, 'Мод', '1', MOD), 'reroll');
  eq(game.state, 'lobby');
  eq(say(game, 'Мод', '11', MOD), 'map');
  eq([game.state, game.battle.biome], ['placing', BIOMES[10]]);
});

test('игра: пока открыты только Луг, Вулкан, Пустыня, Кладбище и Море — случайная карта всегда одна из них', () => {
  eq(OPEN_BIOMES, ['grass', 'graveyard', 'sea', 'desert', 'volcano']);
  const seen = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const { game } = makeGame({ seed });
    game.open();
    game._placing();
    ok(OPEN_BIOMES.includes(game.battle.biome));
    seen.add(game.battle.biome);
  }
  eq(seen.size, OPEN_BIOMES.length, 'выпадают все открытые');
});

test('игра: в пустыне и на вулкане магу воды не предлагают Дождь и Снег, на лугу — предлагают', () => {
  const offered = (biome, style) => {
    const { game } = makeGame();
    game.open();
    say(game, 'Аня', 'вода');
    game._placing(biome);
    const member = game.members.get('аня');
    member.cls = 'frost';
    member.skills = [style];
    return game.optionsOf(member).map((option) => option.skill.id).filter((id) => id === 'rain' || id === 'snow');
  };
  eq([offered('grass', 'hydro'), offered('grass', 'cryo')], [['rain'], ['snow']]);
  for (const biome of ['desert', 'volcano']) eq([offered(biome, 'hydro'), offered(biome, 'cryo')], [[], []], biome);
});

test('камни навыков: без вебки и при очереди больше 3 человек выбирают сразу двое, у каждого свой отсчёт', () => {
  const stones = (webcam, count) => {
    const { game } = makeGame({ settings: { webcam, channel: 'streamer' } });
    game.open();
    const names = ['Аня', 'Боря', 'Вика', 'Гоша', 'Даша', 'Ева'].slice(0, count);
    for (const name of names) say(game, name, 'привет');
    runFor(game, PLAIN.lobby + 0.1);
    for (const name of names) {
      const login = name.toLowerCase(), member = game.members.get(login);
      member.skills = [CLASS_BY_ID.get(member.cls).styles[0].id];
      game.choices.push({ id: 500 + game.choices.length, login, cls: member.cls, left: PICK_TIME, span: PICK_TIME });
    }
    game.step(0.1);
    return game;
  };
  eq(TWIN_QUEUE, 3);
  eq(stones('none', TWIN_QUEUE + 1).picking.length, 1, 'в очереди трое — одна панель');
  eq(stones('cam', TWIN_QUEUE + 2).picking.length, 1, 'с вебкой — одна панель');
  const game = stones('none', TWIN_QUEUE + 2);
  eq(game.picking.map((choice) => choice.login), ['аня', 'боря'], 'двое выбирают сразу');
  runFor(game, 5);
  ok(game.picking.every((choice) => Math.abs(choice.left - (PICK_TIME - 5.1)) < 0.06), 'у обоих идёт отсчёт');
  eq(say(game, 'Вика', '1'), null, 'третий ещё ждёт');
  eq(say(game, 'Боря', '1'), 'skill', 'второй выбирает, не дожидаясь первого');
  eq(game.members.get('боря').skills.length, 2);
  game.step(0.1);
  eq(game.picking.map((choice) => choice.login), ['аня'], 'в очереди осталось трое — снова одна панель');
  eq(say(game, 'streamer', '@вика 1'), null, 'за ждущего не выбрать');
  eq(say(game, 'Аня', '1'), 'skill');
  const late = stones('none', TWIN_QUEUE + 2);
  runFor(late, PICK_TIME + 0.1);
  eq(late.choices.slice(-2).map((choice) => choice.login), ['аня', 'боря'], 'не успели — оба в конец очереди');
  eq(late.picking.map((choice) => choice.login), ['вика', 'гоша'], 'дальше — следующие двое');
});

test('камни навыков: стиль выбирают по двое в одной панели — с любым видом окна', () => {
  const queue = (webcam, plan) => {
    const { game } = makeGame({ settings: { webcam } });
    game.open();
    const names = ['Аня', 'Боря', 'Вика', 'Гоша', 'Даша', 'Ева'].slice(0, plan.length);
    for (const name of names) say(game, name, 'привет');
    runFor(game, PLAIN.lobby + 0.1);
    names.forEach((name, i) => {
      const login = name.toLowerCase(), member = game.members.get(login);
      if (plan[i] === 'skill') member.skills = [CLASS_BY_ID.get(member.cls).styles[0].id];
      game.choices.push({ id: 600 + i, login, cls: member.cls, left: PICK_TIME, span: PICK_TIME });
    });
    game.step(0.1);
    return game;
  };
  const logins = (game) => game.panels.map((panel) => panel.map((choice) => choice.login));
  for (const webcam of ['cam', 'vtuber', 'none']) {
    eq(logins(queue(webcam, ['style', 'skill', 'style'])), [['аня', 'вика']], webcam + ': ждущий стиль — к первому');
  }
  eq(logins(queue('cam', ['skill', 'style', 'style'])), [['аня']], 'первый выбирает навык — один');
  eq(logins(queue('cam', ['style', 'skill'])), [['аня']], 'больше никто стиль не ждёт — один');
  const mixed = queue('cam', ['style', 'skill']);
  const bo = mixed.members.get('боря');
  Object.assign(bo, { skills: [], coins: REROLL_PRICE });
  mixed.choices.splice(1);
  say(mixed, 'Боря', 'реролл');
  mixed.step(0.1);
  eq(logins(mixed), [['аня', 'боря']], 'реролл — второй плашкой к выбору стиля');
  const game = queue('cam', ['style', 'skill', 'style', 'style']);
  eq(game.choices.map((choice) => choice.login), ['аня', 'вика', 'боря', 'гоша'], 'второй встал рядом с первым');
  runFor(game, 5);
  ok(game.picking.every((choice) => Math.abs(choice.left - (PICK_TIME - 5.1)) < 0.06), 'у обоих идёт отсчёт');
  eq(say(game, 'Вика', '2'), 'skill', 'второй выбирает сам');
  game.step(0.1);
  eq(logins(game), [['аня', 'гоша']], 'на его место — следующий ждущий стиль');
  eq(say(game, 'Аня', '1'), 'skill');
  game.step(0.1);
  eq(logins(game), [['гоша']], 'первый выбрал — ждущих стиль нет');
  const twin = queue('none', ['style', 'skill', 'skill', 'skill', 'skill', 'style']);
  eq(logins(twin), [['аня', 'ева'], ['боря']], 'без вебки — две панели, стиль парой');
});

test('игра: в лобби клетка ничего не двигает, но в отряд принимает', () => {
  const { game } = makeGame();
  game.open();
  eq(say(game, 'Гоша', 'к7'), null);
  ok(game.members.has('гоша'));
});

test('гача: команда без восклицательного знака; выпадают монеты, частица или камень', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Нина', 'привет');
  toWave(game);
  const member = game.members.get('нина');
  member.coins = PRICE + 10;
  eq(say(game, 'Нина', 'гача'), 'queued');
  game.step(TICK);
  const slot = game.slots[0];
  eq(slot.login, 'нина');
  ok(['handful', 'bag', 'chest', 'gift', 'particle', 'stone'].includes(slot.outcome.kind), slot.outcome.kind);
  eq(member.weapon.cls, member.cls, 'своё оружие — под класс игрока');
});

test('гача: новогодний подарок прибавляет мощь до конца игры, подарки складываются, оружие не меняется', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Нина', 'привет');
  toWave(game);
  const member = game.members.get('нина'), before = member.tower.mods.power, might = member.tower.might;
  for (const power of [30, 7]) {
    const slot = { id: 97, login: 'нина', outcome: { kind: 'gift', power }, phase: 'spin', left: 0 };
    game._apply(slot);
    ok(slot.took);
  }
  eq([member.gift, member.weapon.power, member.tower.mods.power], [37, 0, before + 37]);
  ok(member.tower.might > might, 'мощь выросла сразу');
  ok(game.events.some((e) => e.kind === 'gift' && e.power === 30));
  game._lobby();
  say(game, 'Нина', 'привет');
  eq(game.members.get('нина').gift, 0, 'в новой игре — заново');
});

test('гача: «!гача» тоже работает, старых команд больше нет', () => {
  const { game } = makeGame();
  game.open();
  toWave(game);
  say(game, 'Олег', 'тут');
  game.members.get('олег').coins = 100;
  eq(say(game, 'Олег', '!гача'), 'queued');
  for (const old of ['!играть', '!взять', '!оставить', '!я', 'взять', 'скип']) {
    eq(say(game, 'Олег', old), null, old);
  }
});

test('игра: счёт игрока сохраняется между играми, после игры отряд пустеет, класс выпадает заново', () => {
  const storage = memoryStorage();
  const { game, profiles } = makeGame({ storage });
  game.open();
  say(game, 'Даша', 'привет');
  toWave(game);
  ok(until(game, () => game.state === 'break'));
  const member = game.members.get('даша');
  const saved = new Profiles(storage, 'reborn.players.test');
  eq(saved.get('даша').kills, member.kills);
  const classes = new Set();
  for (let i = 0; i < 12; i++) {
    game.restart();
    eq(game.members.size, 0, 'отряд пуст до первого сообщения');
    say(game, 'Даша', 'снова я');
    classes.add(game.members.get('даша').cls);
    eq(game.members.get('даша').kills, member.kills, 'счёт тот же');
  }
  ok(classes.size > 3, 'классы меняются');
});

test('игра: поражение — итоги, рекорд, через время новое лобби', () => {
  const { game, profiles } = makeGame();
  game.open();
  toWave(game);
  ok(until(game, () => game.state === 'over', 4 * 3600), 'без защитников база падает');
  ok(game.results);
  eq(game.results.passed, game.wave - 1);
  eq(profiles.best.waves, game.results.passed);
  say(game, 'Поздний', 'ой, всё');
  no(game.members.has('поздний'), 'после поражения не вступить');
  runFor(game, OVER_TIME + 0.1);
  eq(game.state, 'lobby');
  eq(game.games, 2);
});

test('гача: без монет нельзя, крутят четверо сразу, место — сперва тому, кто не крутит, докупка — в конец очереди', () => {
  const { game } = makeGame();
  game._stoneDue = () => 0;
  game.open();
  for (const name of ['Ева', 'Жора', 'Зина', 'Ия', 'Йод']) say(game, name, 'привет');
  toWave(game);
  eq(say(game, 'Ева', 'гача'), 'poor');
  ok(game.notes.some((n) => n.kind === 'poor' && n.login === 'ева'));
  for (const login of ['ева', 'жора', 'зина', 'ия', 'йод']) game.members.get(login).coins = 500;
  eq(say(game, 'Ева', 'гача 2'), 'queued');
  for (const name of ['Жора', 'Зина', 'Ия', 'Йод']) eq(say(game, name, 'гача'), 'queued');
  eq(game.members.get('ева').coins, 500 - 2 * PRICE, 'монеты списаны сразу');
  game.step(TICK);
  eq(game.slots.map((slot) => slot && slot.login), ['ева', 'жора', 'зина', 'ия'], 'места — сперва тем, кто не крутит');
  const queue = () => game.queue.map((entry) => [entry.login, entry.count]);
  eq(queue(), [['ева', 1], ['йод', 1]]);
  eq(say(game, 'Ева', 'гача'), 'queued', 'пока крутится — можно ещё');
  eq(queue(), [['ева', 1], ['йод', 1], ['ева', 1]], 'докупка — новой записью в конец');
  runFor(game, SPIN_TIME - 0.2);
  eq(game.slots[0].phase, 'spin');
  runFor(game, 0.4);
  eq(game.slots[0].phase, 'show');
  const kind = game.slots[0].outcome.kind;
  ok(game.slots[0].took || kind === 'stone', 'выпавшее досталось игроку');
  runFor(game, SHOW_FAST + 0.2);
  eq(game.slots.map((slot) => slot && slot.login), ['ева', 'йод', 'ева', null], 'освободились места — крутят ждавшие');
});

test('гача: один игрок занимает все свободные места, за раз — не больше десяти круток', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Ося', 'привет');
  toWave(game);
  const member = game.members.get('ося');
  member.coins = PRICE * 4 + 10;
  eq(say(game, 'Ося', 'гача 4'), 'queued');
  eq(say(game, 'Ося', 'гача'), 'poor', 'на пятую не хватает');
  game.step(TICK);
  eq(game.slots.map((slot) => slot && slot.login), ['ося', 'ося', 'ося', 'ося']);
  eq(game.queue.length, 0);
  member.coins = PRICE * 100;
  eq(say(game, 'Ося', 'гача 15'), 'queued');
  eq(game.queue.map((entry) => entry.count), [SPIN_LIMIT]);
  eq(SPIN_LIMIT, 10);
});

test('гача: в очереди у игрока не больше десяти круток, монеты за лишние не списываются; длинная очередь крутится быстрее', () => {
  const { game } = makeGame();
  game.open();
  for (let i = 0; i < 6; i++) say(game, 'Игрок' + i, 'привет');
  toWave(game);
  const members = Array.from(game.members.values());
  for (const member of members) member.coins = PRICE * 50;
  const first = members[0];
  game.slots = game.slots.map(() => ({ id: 0, login: 'занято', outcome: { kind: 'handful', coins: 1 }, phase: 'show', left: 1e9 }));
  eq(say(game, first.name, 'гача 3'), 'queued');
  eq(say(game, first.name, 'гача 9'), 'queued', 'ещё семь до десяти');
  eq(game.queue.reduce((sum, entry) => sum + entry.count, 0), QUEUE_CAP);
  const coins = first.coins;
  eq(say(game, first.name, 'гача'), 'full', 'одиннадцатую не берёт');
  eq(first.coins, coins, 'монеты целы');
  ok(game.notes.some((note) => note.kind === 'queue'));
  for (const member of members.slice(1)) say(game, member.name, 'гача 5');
  ok(game.pending >= RUSH.queue);
  game.slots = game.slots.map(() => null);
  game.step(TICK);
  ok(game.slots.every((slot) => slot && slot.left <= RUSH.spin), 'крутится быстрее');
});

test('гача: окошек всегда четыре — над картой, во всю её ширину', () => {
  const { game } = makeGame();
  game._stoneDue = () => 0;
  game.open();
  for (let i = 0; i < 25; i++) say(game, 'Игрок' + i, 'привет');
  toWave(game);
  const members = Array.from(game.members.values());
  for (const member of members) member.coins = PRICE * 10;
  eq(SLOTS, 4);
  for (const member of members) say(game, member.name, 'гача 5');
  game.step(TICK);
  eq(game.slots.length, SLOTS, 'очередь большая — окошек столько же');
  ok(game.slots.every(Boolean), 'все крутят');
});

test('оружие: у всех с начала белое без мощи; оранжевое после улучшений — в «События» со свойством', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Ося', 'привет');
  toWave(game);
  const member = game.members.get('ося');
  eq([member.weapon.rarity, member.weapon.power], ['plain', 0]);
  eq(member.tower.might, MIGHT.base);
  member.coins = 100 * TIER_STEPS * 5;
  eq(say(game, 'Ося', 'улучшить все'), 'upgraded');
  eq(member.weapon.rarity, 'legendary');
  eq(member.weapon.power, TIER_STEPS * (1 + 2 + 3 + 4 + 5));
  eq(member.tower.mods.power, member.weapon.power, 'мощь оружия дошла до бойца');
  ok(game.notes.some((n) => n.kind === 'legend' && n.login === 'ося' && n.detail.boon === member.weapon.boon),
    'стало оранжевым — в «События», со свойством');
});

test('события: перед каждой волной может выпасть одно на всех, доли как заявлены', () => {
  const random = seeded(11), counts = new Map();
  for (let i = 0; i < 20000; i++) {
    const rolled = rollEvent(random), kind = rolled ? rolled.kind : null;
    counts.set(kind, (counts.get(kind) || 0) + 1);
    if (rolled) ok(effectOf(rolled.kind, rolled.id), rolled.id);
  }
  for (const odd of ODDS) {
    const share = (counts.get(odd.kind) || 0) / 20000;
    ok(Math.abs(share - odd.chance) < 0.01 + odd.chance * 0.15, odd.kind + ' ' + share);
  }
  const { game } = makeGame();
  game.open();
  ok(until(game, () => game.state === 'placing'));
  let seen = 0;
  for (let i = 0; i < 40; i++) {
    game.events.length = 0;
    game._planEvent();
    ok(game.run.next.length <= 1);
    seen += game.run.next.length;
    eq(game.events.filter((e) => e.kind === 'event').length, game.run.next.length);
  }
  ok(seen > 15, 'события выпадают');
});

test('события: бафф действует на всех и только в свою волну', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Ира', 'привет');
  say(game, 'Ян', 'привет');
  ok(until(game, () => game.state === 'placing'));
  game.run.next = [event('buff', 'fury')];
  for (const m of game.members.values()) eq(m.tower.mods.damage, 0, 'не сразу');
  toWave(game);
  for (const m of game.members.values()) eq(m.tower.mods.damage, 0.3);
  eq(game.run.now.map((e) => e.id), ['fury']);
  ok(until(game, () => game.state === 'break'));
  for (const m of game.members.values()) eq(m.tower.mods.damage, 0);
  eq(game.run.now, []);
});

test('события: сонливость — первые секунды волны не стреляет никто', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Кира', 'привет');
  say(game, 'Лиза', 'привет');
  ok(until(game, () => game.state === 'placing'));
  game.run.next = [event('debuff', 'sleep')];
  toWave(game);
  for (const m of game.members.values()) ok(m.tower.busy >= game.battle.time + 4.9);
});

test('события: благословение — всем до конца игры, в новой игре его нет', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Лёва', 'привет');
  say(game, 'Майя', 'привет');
  ok(until(game, () => game.state === 'placing'));
  game.run.next = [event('blessing', 'wrath')];
  toWave(game);
  for (const m of game.members.values()) eq(m.tower.mods.damage, 0.2);
  ok(until(game, () => game.state === 'break'));
  for (const m of game.members.values()) eq(m.tower.mods.damage, 0.2, 'и после волны');
  const lives = game.battle.lives;
  game._lasting(event('curse', 'breach'));
  eq(game.battle.lives, lives - 3);
  game.restart();
  say(game, 'Лёва', 'снова');
  const lev = game.members.get('лёва');
  eq([lev.weapon.rarity, lev.weapon.power], ['plain', 0], 'в новой игре — снова белое');
  eq(lev.coins, 0);
  ok(until(game, () => game.state === 'placing'));
  eq(lev.tower.mods.damage, 0);
  eq(game.battle.lives, 20);
});

test('итог рана: в отряд для рекордов — кто на карте к концу и играл хотя бы половину рана', () => {
  const { game } = makeGame();
  game.open();
  for (const name of ['Аня', 'Боря', 'Вика', 'Гоша']) say(game, name, 'привет');
  toWave(game);
  runFor(game, 30);
  say(game, 'Дима', 'привет');
  ok(game.members.get('дима').tower, 'опоздавший на карте');
  runFor(game, 10);
  game._sleep(game.members.get('вика'));
  game._over();
  eq(game.results.players, 4);
  eq(game.results.squad, 3, 'Дима — меньше половины, Вика спит');
  eq(SQUAD, { least: 5, share: 0.5 });
});

test('выбор Х: следующий камень сразу даёт навык под этой цифрой; нельзя взять — обычный выбор', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Аня', 'привет');
  toWave(game);
  const ann = game.members.get('аня');
  eq(say(game, 'Аня', 'выбор 2'), 'prefer');
  const stone = (m) => game._apply({ login: m.login, outcome: { kind: 'stone' }, phase: 'spin' });
  const wanted = game.optionsOf({ login: 'аня', cls: ann.cls })[1].skill.id;
  stone(ann);
  eq(ann.skills, [wanted], 'взят сразу');
  eq(game.choices.filter((c) => c.login === 'аня').length, 0, 'без очереди');
  say(game, 'Аня', 'выбор 99');
  stone(ann);
  eq(ann.skills.length, 1, 'такого нет — не взят');
  eq(game.choices.filter((c) => c.login === 'аня').length, 1, 'обычный выбор');
  eq(ann.wishes, [], 'предвыбор израсходован');
});

test('команды: английская раскладка, лишние знаки и мелкие опечатки', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  say(game, 'Аня', 'привет');
  toWave(game);
  const ann = game.members.get('аня'), spins = (text, expected) => {
    Object.assign(ann, { coins: PRICE * 5 });
    game.queue = [];
    say(game, 'Аня', text);
    eq(Math.round(5 - ann.coins / PRICE), expected, text);
  };
  for (const text of ['ufxf', 'UFXF', '!ufxf', 'гача\\', 'гачаа', 'агча', 'гачаъ']) spins(text, 1);
  for (const text of ['гача все\\', 'ufxf dct', 'ufxf dc`', 'гача все.', 'гача всее', 'гача всеъ', 'гачаа все']) spins(text, 5);
  for (const text of ['гача 2\\', 'ufxf 2', 'гача 2.']) spins(text, 2);
  for (const text of ['гача \\', 'гача вес какой-то']) spins(text, 1);
  for (const text of ['встань на А3 и напиши гача все', 'а ты гача все', 'дача', 'гачи', 'гача?', 'удача', 'ну гача', 'гачаа это весело', 'b ufxf']) spins(text, 0);
  const at = [ann.tower.x, ann.tower.y];
  say(game, 'Аня', 'встань на А3 и напиши гача все');
  eq([ann.tower.x, ann.tower.y], at, 'и не ходит');
  for (const text of ['ds,jh 1 3', 'выбор 1 3\\', 'выбр 1 3', 'выбор 1,3.']) {
    ann.wishes = [];
    eq(say(game, 'Аня', text), 'prefer', text);
    eq(ann.wishes, [1, 3], text);
  }
  eq(say(game, 'Аня', 'ds,jh jnvtyf'), 'prefer');
  eq(ann.wishes, []);
  for (const text of ['навык', 'yfdsrb', 'нвыки']) {
    game.choices = [];
    eq(say(game, 'Аня', text), 'skills', text);
  }
  for (const text of ['соон', 'сонный', 'снова']) say(game, 'Аня', text);
  no(ann.asleep, '«сон» — без угадывания');
  eq(say(game, 'Streamer', '@аня cjy\\'), 'sleep');
  ok(ann.asleep);
});

test('команды стримера: раскладка и опечатки; чужие слова не путаются', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Мод', 'ecrjhbnm', MOD);
  eq(game.speed, 2);
  say(game, 'Мод', 'ускорит\\', MOD);
  eq(game.speed, 3);
  say(game, 'Мод', 'ускорить игру бы', MOD);
  say(game, 'Мод', 'ускорит она меня', MOD);
  eq(game.speed, 4, 'точное слово в начале — как раньше, с опечаткой — только само по себе');
  say(game, 'Мод', '!xfnj,jhjyf-gfepf', MOD);
  ok(game.paused);
  say(game, 'Мод', '!чатоборона-пуза', MOD);
  no(game.paused);
});

function chooser() {
  const { game } = makeGame();
  game.open();
  for (const name of ['Аня', 'Лев']) say(game, name, 'привет');
  toWave(game);
  const ann = game.members.get('аня'), open = (n) => game.optionsOf({ login: 'аня', cls: ann.cls })[n - 1].skill.id;
  ann.cls = 'sniper';
  game._refresh(ann);
  const stone = (m) => game._apply({ login: m.login, outcome: { kind: 'stone' }, phase: 'spin' });
  return { game, ann, open, stone, waiting: () => game.choices.filter((c) => c.login === 'аня').length };
}

test('выбор 1 3 4: камни по порядку дают навыки под этими цифрами', () => {
  for (const text of ['выбор 1 3 4', 'выбор 1, 3, 4', 'выбор 1,3,4']) {
    const { game, ann, open, stone, waiting } = chooser();
    eq(say(game, 'Аня', text), 'prefer');
    eq(ann.wishes, [1, 3, 4], text);
    for (const number of [1, 3, 4]) {
      const option = game.optionsOf({ login: 'аня', cls: ann.cls })[number - 1], had = ann.skills.length, id = open(number);
      stone(ann);
      if (option.state === 'open') eq([ann.skills[had], waiting()], [id, 0]);
      else game.choices = [];
    }
    eq(ann.wishes, []);
  }
});

test('выбор: «выбор 0» и «выбор отмена» отменяют; новый список заменяет прежний; без цифр — ничего', () => {
  const { game, ann, stone, waiting } = chooser();
  for (const text of ['выбор 0', 'выбор отмена', 'Выбор Отмена']) {
    say(game, 'Аня', 'выбор 1 2');
    eq(say(game, 'Аня', text), 'prefer');
    eq(ann.wishes, [], text);
  }
  say(game, 'Аня', 'выбор 1 2');
  say(game, 'Аня', 'выбор 3');
  eq(ann.wishes, [3]);
  eq(say(game, 'Аня', 'выбор'), null);
  eq(say(game, 'Аня', 'выбор сложный'), null);
  eq(ann.wishes, [3]);
  say(game, 'Аня', 'выбор 0');
  stone(ann);
  eq([ann.skills, waiting()], [[], 1], 'обычный выбор');
});

test('выбор: камень уже ждёт в очереди — «выбор 2 1» берёт сразу, остальное — следующим камням', () => {
  const { game, ann, open, stone, waiting } = chooser(), lev = game.members.get('лев');
  stone(lev);
  stone(ann);
  eq(game.choices.map((c) => c.login), ['лев', 'аня']);
  const wanted = open(2);
  eq(say(game, 'Аня', 'выбор 2 1'), 'skill');
  eq([ann.skills, waiting(), ann.wishes], [[wanted], 0, [1]]);
  eq(game.choices.map((c) => c.login), ['лев'], 'чужой выбор на месте');
  runFor(game, 1);
});

test('события: противоположные благословение и проклятие гасят друг друга', () => {
  const { game } = makeGame();
  game.open();
  toWave(game);
  game._lasting(event('blessing', 'mire'));
  game._lasting(event('blessing', 'mire'));
  eq(Math.round(game.run.foe.speed * 100), Math.round(-0.2 * 100));
  game._lasting(event('curse', 'swift'));
  eq(Math.round(game.run.foe.speed * 100), Math.round(-0.1 * 100), 'ушла одна пара');
  eq(game.run.effects.map((e) => e.id), ['mire']);
  ok(game.events.some((e) => e.kind === 'cancel' && e.id === 'swift' && e.against === 'mire'));
  game._lasting(event('curse', 'iron'));
  game._lasting(event('blessing', 'wrath'));
  eq(Math.round(game.run.foe.hp * 100), Math.round(0 * 100));
  for (const m of game.members.values()) if (m.tower) eq(Math.round(m.tower.mods.damage * 100), Math.round(0 * 100));
  const lives = game.battle.lives;
  game._lasting(event('blessing', 'fort'));
  game._lasting(event('curse', 'breach'));
  eq(game.battle.lives, lives + 5, 'пробоина погасла о крепость');
  eq(game.run.effects.map((e) => e.id), ['mire']);
  game._lasting(event('curse', 'fog'));
  eq(game.run.effects.map((e) => e.id), ['mire', 'fog'], 'у тумана пары нет');
});

test('события: проклятие не опускает жизни ниже одной', () => {
  const { game } = makeGame();
  game.open();
  toWave(game);
  game.battle.lives = 2;
  game._lasting(event('curse', 'breach'));
  eq(game.battle.lives, 1);
});

test('команды стримера: только модераторам и только с включённой галочкой', () => {
  const { game } = makeGame();
  game.open();
  eq(say(game, 'Олег', '!чатоборона-пауза'), null);
  no(game.paused);
  eq(say(game, 'Олег', '!чатоборона-пауза', MOD), 'pause');
  ok(game.paused);
  const left = game.left;
  runFor(game, 5);
  eq(game.left, left, 'на паузе время стоит');
  eq(say(game, 'Олег', '!ЧАТОБОРОНА-ПАУЗА', MOD), 'pause');
  no(game.paused);
  eq(say(game, 'Олег', '!чатоборона-дальше', MOD), 'next');
  game.step(TICK * 2);
  eq(game.state, 'placing');
  game.configure(Object.assign({}, game.s, { chat_commands: false }));
  eq(say(game, 'Олег', '!чатоборона-пауза', MOD), null);
});

test('команды стримера: Sumaizu управляет игрой на любом канале, даже без галочки; сброс — только у себя', () => {
  const { game } = makeGame();
  game.configure(Object.assign({}, game.s, { chat_commands: false, channel: 'streamer' }));
  game.open();
  eq(say(game, 'Самозванец', '!чатоборона-пауза', MOD), null);
  eq(say(game, 'Sumaizu', '!чатоборона-пауза'), 'pause');
  ok(game.paused);
  eq(say(game, 'Sumaizu', '!чатоборона-сброс', MOD), null);
  game.configure(Object.assign({}, game.s, { chat_commands: false, channel: 'sumaizu' }));
  eq(say(game, 'Sumaizu', '!чатоборона-сброс'), 'reset');
});

test('команды стримера: сброс обнуляет парагоны и рекорд', () => {
  const { game, profiles } = makeGame();
  game.open();
  say(game, 'Петя', 'привет');
  toWave(game);
  game.members.get('петя').paragon = 2;
  profiles.best = { waves: 9, at: 1, players: 3 };
  eq(say(game, 'Стример', '!чатоборона-сброс', MOD), 'reset');
  eq(game.members.get('петя').paragon, 0);
  eq(profiles.best.waves, 0);
});

test('чат: боты не играют, обычное сообщение — не команда', () => {
  const { game } = makeGame();
  game.open();
  eq(say(game, 'Nightbot', 'гача'), null);
  eq(game.members.size, 0);
  eq(say(game, 'Тоня', 'первое'), null);
  ok(game.members.has('тоня'), 'но в отряд вступила');
});

test('профиль показывает карточку игрока 20 секунд, повторный — ещё 20; без новых запросов — не дольше 30 секунд', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Уля', 'привет');
  game.events.length = 0;
  eq(say(game, 'Уля', 'профиль'), 'card');
  ok(game.notes.some((n) => n.kind === 'card' && n.login === 'уля'));
  ok(game.events.some((e) => e.kind === 'card' && e.login === 'уля'));
  eq(CARD_TIME, 20);
  runFor(game, 10);
  ok(game.notes.some((n) => n.kind === 'card'), 'через 10 секунд ещё видна');
  say(game, 'Уля', 'профиль');
  runFor(game, CARD_TIME - 1);
  ok(game.notes.some((n) => n.kind === 'card'), 'повторный профиль продлил показ');
  eq(CARD_LONGEST, 30);
  runFor(game, CARD_LONGEST - CARD_TIME);
  ok(game.notes.some((n) => n.kind === 'card' && n.login === 'уля'), 'других нет — профиль ещё висит');
  runFor(game, 1.5);
  no(game.notes.some((n) => n.kind === 'card'), 'больше 30 секунд — ушёл');
  eq(say(game, 'Федя', 'Профиль'), 'card', 'новичок вступает и сразу видит карточку');
  runFor(game, 60);
  eq(game.notes.filter((n) => n.kind === 'card').length, 0, 'и он не висит бесконечно');
});

test('гача: мешок — монеты', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Ося', 'привет');
  toWave(game);
  const member = game.members.get('ося');
  member.coins = 70;
  const lucky = { id: 2, login: 'ося', outcome: { kind: 'bag', coins: 120 }, phase: 'spin', left: 0 };
  game.slots[1] = lucky;
  game._apply(lucky);
  eq(member.coins, 70 + 120);
  eq(lucky.coins, 120);
  ok(game.events.some((e) => e.kind === 'jackpot' && e.prize === 'bag' && e.coins === 120));
});

test('улучшить: за 100 монет, +1 мощи на белом, +2 на зелёном; без денег — нельзя', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Рита', 'привет');
  toWave(game);
  const member = game.members.get('рита');
  member.coins = 500;
  const might = member.tower.might;
  eq(say(game, 'Рита', 'улучшить'), 'upgraded');
  eq(member.coins, 400);
  eq(member.weapon.power, 1, 'на белом +1');
  eq(member.tower.might, might + 1, 'мощь дошла до бойца');
  member.weapon = makeWeapon(seeded(3), member.cls, RARITIES[1]);
  game._refresh(member);
  const power = member.weapon.power;
  eq(say(game, 'Рита', 'улучшить'), 'upgraded');
  eq(member.weapon.power, power + 2, 'на зелёном +2');
  eq(say(game, 'Рита', 'улучшить сила'), 'upgraded', 'лишние слова не мешают');
  member.coins = 50;
  eq(say(game, 'Рита', '!улучшить'), 'poor');
  ok(game.notes.some((n) => n.kind === 'poor' && n.detail.price === 100));
});

test('свойство оранжевого действует на бойца: чаще бьёт, дальше, крит, способности, монеты', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Ося', 'привет');
  const member = game.members.get('ося');
  member.cls = 'earth';
  toWave(game);
  game.run.now = [];
  for (const key of Object.keys(game.run.mods)) game.run.mods[key] = 0;
  game._refresh(member);
  const tower = () => member.tower, plain = { interval: tower().interval, range: tower().range,
    crit: tower().critChance, haste: tower().haste, coins: tower().mods.coins };
  const wear = (boon) => {
    member.weapon = Object.assign(makeWeapon(seeded(3), member.cls, RARITIES[RARITIES.length - 1]), { boon });
    game._refresh(member);
  };
  wear('rapid');
  ok(Math.abs(tower().interval - plain.interval / 1.15) < 1e-9, 'атака на 15% чаще');
  wear('long');
  ok(Math.abs(tower().range - plain.range - 0.5) < 1e-9, '+0,5 клетки');
  wear('keen');
  ok(Math.abs(tower().critChance - plain.crit - 0.1) < 1e-9, '+10% крита');
  wear('swift');
  ok(Math.abs(tower().haste - plain.haste * 1.15) < 1e-9, 'способности на 15% чаще');
  wear('rich');
  ok(Math.abs(tower().mods.coins - plain.coins - 0.15) < 1e-9, '+15% монет');
});

test('улучшить с числом или «все» — нужное число раз или на все монеты', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Лиза', 'привет');
  toWave(game);
  const member = game.members.get('лиза');
  member.weapon = ascend(makeWeapon(seeded(7), member.cls, RARITIES[RARITIES.length - 1]));
  game._refresh(member);
  const tries = [['улучшить все', 750, 7, 50], ['!улучшить 2', 1000, 2, 800], ['улучшить 3', 330, 3, 30],
    ['улучшить всё', 260, 2, 60]];
  for (const [text, coins, times, left] of tries) {
    member.coins = coins;
    const before = member.weapon.plus, power = member.weapon.power;
    eq(say(game, 'Лиза', text), 'upgraded', text);
    eq(member.weapon.plus - before, times, text + ': сколько раз');
    eq(member.weapon.power - power, times * 10, text + ': сколько мощи');
    eq(member.coins, left, text + ': сколько монет осталось');
  }
  const note = game.notes.filter((n) => n.kind === 'upgrade').pop();
  eq([note.detail.times, note.detail.amount], [2, 20], 'в плашке — сколько раз и сколько мощи');
});

test('ускорить и замедлить: только стример и модераторы, от ×1 до ×5, игра идёт быстрее', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Зритель', 'привет');
  eq(say(game, 'Зритель', 'ускорить'), null, 'зрителю нельзя');
  eq(game.speed, 1);
  eq(say(game, 'Мод', 'ускорить', MOD), 'faster');
  eq(say(game, 'Мод', '!чатоборона-ускорить', MOD), 'faster');
  eq(SPEED_MAX, 5);
  while (game.speed < SPEED_MAX) say(game, 'Мод', 'ускорить', MOD);
  eq(say(game, 'Мод', 'ускорить', MOD), null, 'быстрее ×5 не бывает');
  const left = game.left;
  game.step(1);
  ok(Math.abs(left - game.left - SPEED_MAX) < 0.06, 'за секунду прошло пять');
  eq(say(game, 'Мод', '!замедлить', MOD), 'slower');
  eq(game.speed, 4);
  game.restart();
  eq(game.speed, 4, 'скорость остаётся и в новой игре');
});

test('скорость с цифрой: стример, модераторы и Sumaizu, от 1 до 5', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  eq(say(game, 'Зритель', 'скорость 3'), null, 'зрителю нельзя');
  eq(game.speed, 1);
  eq(say(game, 'Мод', 'скорость 3', MOD), 'speed');
  eq(game.speed, 3);
  eq(say(game, 'Sumaizu', 'скорость 5'), 'speed', 'на чужом канале и без модерки');
  eq(game.speed, 5);
  for (const [text, speed] of [['!скорость 1', 1], ['crjhjcnm 4', 4], ['скорость 2\\', 2], ['скорсть 5', 5], ['Скорость 1', 1]]) {
    say(game, 'Мод', text, MOD);
    eq(game.speed, speed, text);
  }
  for (const text of ['скорость 0', 'скорость 6', 'скорость 33', 'скорость', 'скорость 3 нужна', 'какая скорость 3', 'скорость 1']) {
    eq(say(game, 'Мод', text, MOD), null, text);
    eq(game.speed, 1, text);
  }
  game.configure(Object.assign({}, game.s, { chat_commands: false }));
  eq(say(game, 'Мод', 'скорость 3', MOD), null, 'команды выключены в настройках');
});

test('каждая сотая волна — победа: минута на экране, сама заканчивается, «!чатоборона-дальше» — ещё сто волн', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Вера', 'привет');
  toWave(game);
  game.wave = SUMMIT_EVERY;
  game.battle.spawns = [];
  game.battle.mobs = [];
  game.step(0.1);
  eq(game.state, 'summit', 'после сотой волны — победа');
  ok(game.events.some((e) => e.kind === 'summit' && e.wave === SUMMIT_EVERY));
  ok(Math.abs(game.left - SUMMIT_TIME) < 0.2, 'минута');
  eq(say(game, 'Вера', '!чатоборона-дальше'), null, 'зрителю нельзя');
  eq(say(game, 'Мод', '!чатоборона-дальше', MOD), 'next');
  eq(game.state, 'break', 'игра идёт дальше');
  ok(until(game, () => game.state === 'wave'));
  eq(game.wave, SUMMIT_EVERY + 1);
  const other = makeGame().game;
  other.open();
  say(other, 'Гена', 'привет');
  toWave(other);
  other.wave = SUMMIT_EVERY * 2;
  other.faster();
  other.state = 'break';
  other.left = 0;
  other.wave -= 1;
  other.step(0.1);
  eq(other.wave, SUMMIT_EVERY * 2, 'волна с Диабло');
  eq(other.speed, 1, 'началась — скорость снова обычная');
  other.battle.spawns = [];
  other.battle.mobs = [];
  other.step(0.1);
  eq(other.state, 'summit');
  other.faster();
  other.faster();
  runFor(other, SUMMIT_TIME / 2);
  eq(other.state, 'summit', 'в ускоренной игре минута на экране — настоящая');
  runFor(other, SUMMIT_TIME / 2 + 0.2);
  ok(other.state === 'over' || other.state === 'ascend', 'не продолжили — итоги');
  ok(other.results.victory && other.results.passed === SUMMIT_EVERY * 2, 'все двести волн засчитаны');
});

test('у каждой игры своя крутизна волн', () => {
  const tempos = [1, 2, 3, 4, 5, 6].map((seed) => {
    const { game } = makeGame({ seed });
    game.open();
    say(game, 'Тёма', 'привет');
    game.next();
    game.step(0.1);
    return game.battle.tempo;
  });
  const range = (end) => (TEMPO.mid - TEMPO.from) / (end - TEMPO.from);
  ok(tempos.every((t) => t >= range(TEMPO.high) - 1e-9 && t <= range(TEMPO.low) + 1e-9), String(tempos));
  ok(new Set(tempos).size > 3, 'разная: ' + tempos.map((t) => t.toFixed(2)).join(' '));
});

test('за волну — только награда волны, дохода от своих монет нет', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Тёма', 'привет');
  say(game, 'Паша', 'привет');
  const tema = game.members.get('тёма'), pasha = game.members.get('паша');
  tema.cls = 'sniper';
  pasha.cls = 'mechanic';
  toWave(game);
  pasha.coins = 100;
  tema.coins = 5000;
  const reward = waveReward(game.wave).coins;
  game.events.length = 0;
  game.battle.events.length = 0;
  game._endWave();
  eq(tema.coins, 5000 + reward);
  eq(pasha.coins, 100 + reward);
  no('income' in REWARD);
});

test('за пройденную волну всем — монеты', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Тёма', 'привет');
  toWave(game);
  const member = game.members.get('тёма');
  ok(until(game, () => game.state === 'break'));
  game.events.length = 0;
  game.run.next = [];
  game.battle.nextFamily = FAMILY_BY_ID.get('undead');
  runFor(game, PLAIN.wave_pause + 0.1);
  member.tower.busy = 1e9;
  const coins = member.coins;
  ok(until(game, () => game.state === 'break' || game.state === 'over', 3600));
  if (game.state === 'break') {
    const cleared = game.events.find((e) => e.kind === 'cleared');
    ok(cleared && cleared.coins > 0);
    ok(member.coins >= coins + cleared.coins);
  }
});

test('число и «все» в команде: «гача 3», «гача все» — до десяти, «улучшить 5», «улучшить всё» — на все монеты', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Гена', 'привет');
  toWave(game);
  const gena = game.members.get('гена'), queue = () => game.queue.map((entry) => entry.count);
  gena.coins = PRICE * 3 + 10;
  eq(say(game, 'Гена', 'гача 3'), 'queued');
  eq([queue(), gena.coins], [[3], 10]);
  gena.coins = PRICE * 2;
  eq(say(game, 'Гена', 'гача 5'), 'queued', 'сколько хватило');
  eq(queue(), [3, 2], 'новой записью, а не к старой');
  gena.coins = PRICE * 5;
  eq(say(game, 'Гена', 'гача 5'), 'queued');
  gena.coins = PRICE * 7;
  eq(say(game, 'Гена', 'гача все'), 'full', 'в очереди уже десять');
  eq(gena.coins, PRICE * 7, 'монеты целы');
  game.queue = [];
  gena.coins = PRICE * 12;
  eq(say(game, 'Гена', 'гача все'), 'queued');
  eq([queue(), gena.coins], [[10], PRICE * 2]);
  game.queue = [];
  eq(say(game, 'Гена', '!гача всё'), 'queued');
  eq([queue(), gena.coins], [[2], 0]);
  gena.weapon = makeWeapon(seeded(3), gena.cls, RARITIES[2]);
  gena.coins = 550;
  const power = gena.weapon.power;
  eq(say(game, 'Гена', 'улучшить 5'), 'upgraded');
  eq(gena.coins, 50);
  const note = game.notes.find((n) => n.kind === 'upgrade' && n.login === 'гена');
  eq(note.detail.times, 5);
  eq(note.detail.amount, gena.weapon.power - power, 'в плашке — вся прибавка мощи');
  eq(note.detail.amount, 5 * 3, 'пять раз по +3 на синем');
  gena.coins = 350;
  eq(say(game, 'Гена', 'улучшить всё'), 'upgraded');
  eq(gena.coins, 50);
  eq(say(game, 'Гена', 'улучшить 3'), 'poor');
});

test('профиль: две карточки сразу, третья ждёт десять секунд старшей; без очереди остаются; «проф» — то же, что «профиль»', () => {
  const { game } = makeGame();
  game.open();
  for (const name of ['Аня', 'Боря', 'Вика', 'Гоша']) say(game, name, 'привет');
  toWave(game);
  const shown = () => game.notes.filter((n) => n.kind === 'card').map((n) => n.login);
  eq(game.cardRoom, CARD_ROOM);
  eq(say(game, 'Аня', 'профиль'), 'card');
  eq(say(game, 'Боря', 'проф'), 'card');
  eq(say(game, 'Вика', 'профиль'), 'card');
  eq(shown(), ['аня', 'боря'], 'двое сразу, Вика ждёт');
  runFor(game, CARD_MIN - 1);
  eq(shown(), ['аня', 'боря']);
  runFor(game, 1.2);
  eq(shown(), ['боря', 'вика'], 'уходит только старшая — по одной на каждого ждущего');
  game.cardRoom = 1;
  game.step(TICK);
  eq(shown(), ['боря'], 'места на одну — младшая вернулась в очередь');
  say(game, 'Гоша', 'проф');
  game.step(TICK);
  eq(shown(), ['вика'], 'Боря своё отвисел — сразу следующая');
  runFor(game, CARD_MIN + 0.2);
  eq(shown(), ['гоша']);
  game.cardRoom = 2;
  runFor(game, CARD_LONGEST - 1);
  eq(shown(), ['гоша'], 'очередь пуста — остаётся, но не дольше 30 секунд');
  runFor(game, 2);
  eq(shown(), []);
});

test('реролл: пока открыт выбор подкласса или крутится камень — нельзя, цифра берёт подкласс', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Лиза', 'привет');
  ok(until(game, () => game.state === 'placing'));
  const lisa = game.members.get('лиза'), was = lisa.cls;
  lisa.coins = REROLL_PRICE * 3;
  const slot = { id: 98, login: 'лиза', outcome: { kind: 'stone' }, phase: 'spin', left: 5 };
  game.slots[0] = slot;
  eq(say(game, 'Лиза', 'реролл'), null, 'камень ещё крутится');
  game.slots[0] = null;
  stone(game, 'лиза');
  eq(say(game, 'Лиза', 'реролл'), null, 'выбор подкласса открыт');
  eq(lisa.coins, REROLL_PRICE * 3, 'монеты целы');
  no(game.choices.some((choice) => choice.kind === 'reroll'));
  eq(say(game, 'Лиза', '1'), 'skill');
  eq(lisa.cls, was);
  eq(say(game, 'Лиза', 'реролл'), null, 'после подкласса — нельзя');
});

test('реролл: за ' + REROLL_PRICE + ' монет — выбор из трёх других классов цифрой; на поле — новый класс на той же клетке', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Лиза', 'привет');
  ok(until(game, () => game.state === 'placing'));
  const lisa = game.members.get('лиза'), was = lisa.cls, cell = [lisa.tower.x, lisa.tower.y];
  lisa.coins = REROLL_PRICE - 1;
  eq(say(game, 'Лиза', 'реролл'), 'poor', 'без монет — нельзя');
  eq(lisa.coins, REROLL_PRICE - 1);
  lisa.coins = REROLL_PRICE + 5;
  eq(say(game, 'Лиза', 'реролл'), 'reroll');
  eq(lisa.coins, 5, 'монеты списаны');
  const choice = game.choice;
  eq(choice.kind, 'reroll');
  eq(choice.classes.length, 3);
  eq(new Set(choice.classes).size, 3, 'три разных');
  no(choice.classes.includes(was), 'без своего класса');
  eq(game.optionsOf(choice).map((option) => option.skill.name), choice.classes.map((id) => CLASS_BY_ID.get(id).name));
  eq(lisa.cls, was, 'пока не выбрал — класс прежний');
  lisa.coins = REROLL_PRICE;
  eq(say(game, 'Лиза', 'реролл'), null, 'второй, пока открыт первый, — нельзя');
  eq(say(game, 'Лиза', '2'), 'reroll');
  eq(lisa.cls, choice.classes[1], 'выбрал второй');
  eq(game.choice, null);
  ok(lisa.tower && lisa.tower.cls.id === lisa.cls, 'новый защитник нового класса');
  eq([lisa.tower.x, lisa.tower.y], cell, 'на той же клетке');
  eq(say(game, 'Лиза', 'реролл'), 'reroll');
  const late = game.choice;
  runFor(game, PICK_TIME * 2 + 0.5);
  ok(late.classes.includes(lisa.cls), 'не выбрал за два захода — случайный из трёх');
  lisa.coins = REROLL_PRICE;
  lisa.skills = [poolOf(lisa.cls)[0].id];
  eq(say(game, 'Лиза', 'реролл'), null, 'после первого навыка — нельзя');
  eq(lisa.coins, REROLL_PRICE);
});

test('«Благодать» жреца — одна на отряд, для жрецов любого стиля', () => {
  const { game } = makeGame();
  game.open();
  for (const name of ['Аня', 'Боря']) say(game, name, 'привет');
  ok(until(game, () => game.state === 'placing'));
  const anya = game.members.get('аня'), borya = game.members.get('боря');
  Object.assign(anya, { cls: 'priest', skills: ['monk'] });
  Object.assign(borya, { cls: 'priest', skills: ['inquisitor'] });
  const choice = { id: 902, login: 'боря', cls: 'priest', left: PICK_TIME, span: PICK_TIME };
  const state = () => game.optionsOf(choice).find((option) => option.skill.id === 'sanctity').state;
  eq(state(), 'open');
  anya.skills.push('sanctity');
  eq(state(), 'taken');
});

test('навык «один на отряд»: взял один — у остальных он отмечен взятым, выбрать нельзя', () => {
  const { game } = makeGame();
  game.open();
  for (const name of ['Аня', 'Боря']) say(game, name, 'привет');
  ok(until(game, () => game.state === 'placing'));
  const anya = game.members.get('аня'), borya = game.members.get('боря');
  eq(Array.from(CLASSES.flatMap((cls) => cls.abilities.concat(cls.upgrades)).filter((skill) => skill.shared)
    .map((skill) => skill.id)).sort(), ['barricade', 'pack', 'sanctity', 'solid']);
  for (const m of [anya, borya]) Object.assign(m, { cls: 'thunder', skills: ['raiju'] });
  game.choices.push({ id: 901, login: 'боря', cls: 'thunder', left: PICK_TIME, span: PICK_TIME });
  const at = game.optionsOf(game.choice).findIndex((option) => option.skill.id === 'pack');
  eq(game.optionsOf(game.choice)[at].state, 'open');
  anya.skills.push('pack');
  eq(game.optionsOf(game.choice)[at].state, 'taken', 'Аня взяла — у Бори взято');
  ok(game.optionsOf(game.choice)[at].other, 'другим игроком');
  eq(say(game, 'Боря', String(at + 1)), null, 'выбрать нельзя');
  no(borya.skills.includes('pack'));
});

test('улучшение до божественного: событие, свойства бойца, плашка красного цвета', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Рая', 'привет');
  toWave(game);
  const member = game.members.get('рая');
  member.weapon = makeWeapon(seeded(3), member.cls, RARITIES[RARITIES.length - 1]);
  member.coins = 100 * (ASCEND_AT - 1);
  eq(say(game, 'Рая', 'улучшить все'), 'upgraded');
  eq(member.weapon.plus, ASCEND_AT - 1, 'после смены редкости счёт с нуля');
  game.events.length = 0;
  member.coins = 100;
  eq(say(game, 'Рая', 'улучшить'), 'divine');
  eq(member.weapon.rarity, 'divine');
  ok(game.events.some((e) => e.kind === 'divine' && e.login === 'рая'));
  eq(member.tower.mods.power, member.weapon.power, 'мощь божественного дошла до бойца');
  const note = game.notes.find((n) => n.login === 'рая' && n.kind === 'divine');
  ok(note && note.left === DIVINE_TIME && note.detail.weapon.rarity === 'divine', 'плашка на 5 секунд');
  eq(DIVINE_TIME, 5);
});

test('частица бога: выпадает в гаче, хранится между играми и при перезагрузке', () => {
  const storage = memoryStorage(), { game } = makeGame({ storage });
  game.open();
  say(game, 'Лия', 'привет');
  toWave(game);
  const member = game.members.get('лия');
  const slot = { id: 98, login: 'лия', outcome: { kind: 'particle' }, phase: 'spin', left: 0 };
  game.slots[0] = slot;
  game._apply(slot);
  ok(slot.took && member.particle);
  ok(game.events.some((e) => e.kind === 'particle' && e.login === 'лия'));
  game.restart();
  say(game, 'Лия', 'я тут');
  ok(game.members.get('лия').particle, 'в новой игре частица на месте');
  ok(new Profiles(storage, 'reborn.players.test').get('лия').particle, 'и после перезагрузки');
  game.resetScores();
  no(game.members.get('лия').particle, 'сброс забирает и частицу');
});

function earth(game, name) {
  say(game, name, 'привет');
  game.members.get(name.toLowerCase()).cls = 'earth';
}

test('камень навыка: первый после выбора стиля — 10%, дальше — 5%', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Рина', 'привет');
  const member = game.members.get('рина');
  member.cls = 'thunder';
  toWave(game);
  member.skills = ['caller'];
  eq(game._stoneDue(member), STONE_CHANCE.second, 'стиль взят — 10%');
  member.skills = ['caller', 'chain'];
  eq(game._stoneDue(member), STONE_CHANCE.next, 'дальше — 5%');
});

test('камни навыков: пока один крутится или ждёт выбора, выпадает и второй — но не больше, чем положено', () => {
  const { game } = makeGame();
  game.open();
  earth(game, 'Рина');
  toWave(game);
  const member = game.members.get('рина');
  eq(game._stoneDue(member), STONE_CHANCE.first);
  stone(game, 'рина');
  eq(game._stoneDue(member), STONE_CHANCE.second, 'стиль ещё не выбран, а второй уже может выпасть');
  game.slots[1] = { id: 98, login: 'рина', outcome: { kind: 'stone' }, phase: 'spin', left: 5, span: 5 };
  eq(game._stoneDue(member), STONE_CHANCE.next, 'один ждёт, один крутится');
  stone(game, 'рина');
  game.slots[1] = null;
  eq(game.choices.length, 2);
  for (let i = 0; i < 2; i++) {
    const option = game.optionsOf(game.choice).findIndex((item) => item.state === 'open');
    eq(say(game, 'Рина', String(option + 1)), 'skill', 'выбирает по одному');
  }
  eq([member.skills.length, game.choices.length], [2, 0]);
  eq(game._stoneDue(member), STONE_CHANCE.next, 'можно ещё');
});

test('камни навыков: сколько ни крути — не больше шести и не больше, чем осталось навыков', () => {
  for (const seed of [1, 2, 3]) {
    const { game } = makeGame({ seed });
    game.open();
    say(game, 'Аня', 'привет');
    toWave(game);
    const ann = game.members.get('аня'), due = game._stoneDue.bind(game);
    game._stoneDue = (member) => (due(member) ? 1 : 0);
    game._waitChoice = () => {};
    ann.coins = PRICE * 20;
    say(game, 'Аня', 'гача 20');
    runFor(game, 60);
    eq(game.choices.length, STONES, 'камень класса и пять навыков');
  }
  const { game } = makeGame();
  game.open();
  earth(game, 'Рина');
  toWave(game);
  const member = game.members.get('рина');
  member.skills = ['geo'];
  const options = game.optionsOf.bind(game);
  game.optionsOf = (choice) => options(choice).slice(0, 1);
  const { skill } = options({ login: 'рина', cls: member.cls })[0];
  for (let i = 0; i < (skill.max || 1); i++) {
    ok(game._stoneDue(member) > 0);
    game.choices.push({ id: 700 + i, login: 'рина', cls: member.cls, left: PICK_TIME, span: PICK_TIME });
  }
  eq(game._stoneDue(member), 0, 'навыков больше не осталось');
});

test('камни навыков: два камня одного игрока — один выбор на экране; «выбор 1 2» берёт оба сразу', () => {
  const { game } = makeGame({ settings: { webcam: 'none' } });
  game.open();
  for (const name of ['Аня', 'Боря']) say(game, name, 'привет');
  toWave(game);
  const ann = game.members.get('аня');
  for (let i = 0; i < TWIN_QUEUE + 2; i++) stone(game, 'аня');
  game.step(0.1);
  eq(game.picking.length, 1, 'второй раз тот же игрок не показан');
  stone(game, 'боря');
  game.step(0.1);
  eq(game.panels.map((panel) => panel.map((choice) => choice.login)), [['аня', 'боря']], 'пару ему составляет другой');
  const wanted = game.optionsOf(game.choice)[0].skill.id;
  eq(say(game, 'Аня', 'выбор 1 2'), 'skill');
  eq([ann.skills.length, ann.skills[0], ann.wishes], [2, wanted, []]);
});

test('камни навыков: выбор ушёл на второй круг, оба взяты одной командой — в событиях оба, а не последний', () => {
  const { game } = makeGame({ settings: { webcam: 'none' } });
  game.open();
  earth(game, 'Рина');
  toWave(game);
  const rina = game.members.get('рина');
  rina.skills = ['geo'];
  stone(game, 'рина');
  stone(game, 'рина');
  game.step(0.1);
  runFor(game, PICK_TIME + 1);
  ok(game.choices.some((choice) => choice.late), 'первый не успели взять — второй круг');
  eq(say(game, 'Рина', 'выбор 1 2'), 'skill');
  eq(rina.skills.length, 3);
  eq(game.notes.filter((note) => note.kind === 'skill').map((note) => note.detail.skill), rina.skills.slice(1));
});

test('камни навыка: всем сразу доступны шесть — камень класса и пять навыков', () => {
  eq(STONES, 6);
  const { game } = makeGame();
  game.open();
  earth(game, 'Рина');
  toWave(game);
  const member = game.members.get('рина');
  eq(game._stoneDue(member), 1, 'первый — с первой крутки');
  member.skills = ['geo'];
  eq(game._stoneDue(member), STONE_CHANCE.second);
  member.skills = ['geo', 'solid'];
  eq(game._stoneDue(member), STONE_CHANCE.next);
  member.skills = ['geo', 'earthReact', 'solid', 'terraform', 'terraform'];
  eq(game._stoneDue(member), STONE_CHANCE.next, 'пятый навык');
  member.skills = ['geo', 'earthReact', 'solid', 'terraform', 'terraform', 'terraform'];
  eq(game._stoneDue(member), 0, 'больше нельзя');
});

test('камень навыка: игра идёт дальше, игрок пишет цифру — навык его до конца игры', () => {
  const { game } = makeGame();
  game.open();
  earth(game, 'Рина');
  say(game, 'Лев', 'привет');
  toWave(game);
  const member = game.members.get('рина');
  member.skills = ['geo'];
  game._refresh(member);
  ok(stone(game, 'рина').took);
  const choice = game.choice;
  eq(game.optionsOf(choice).map((option) => option.skill.id), ['meteor', 'shards', 'quake', 'stones', 'earthReact',
    'solid', 'terraform', 'petrify'], 'все навыки после подкласса');
  const time = game.battle.time;
  runFor(game, 5);
  ok(game.battle.time > time, 'бой идёт');
  ok(Math.abs(choice.left - (PICK_TIME - 5)) < 1e-6, 'отсчёт выбора идёт');
  eq(say(game, 'Лев', '2'), null, 'чужая цифра не считается');
  eq(say(game, 'Рина', '9'), null, 'такого номера нет');
  eq(say(game, 'Рина', '2'), 'skill');
  eq(game.choice, null);
  eq(member.skills, ['geo', 'shards']);
  ok(member.tower.runes.has('shards'), 'дошёл до бойца');
  ok(game.notes.some((n) => n.kind === 'skill' && n.detail.skill === 'shards' && !n.detail.auto));
  stone(game, 'рина');
  eq(game.optionsOf(game.choice)[1].state, 'taken', 'взятый — отмечен');
  eq(say(game, 'Рина', '2'), null, 'и второй раз не берётся');
  eq(say(game, 'Рина', '4'), 'skill', 'номера на своих местах');
  eq(member.skills, ['geo', 'shards', 'stones']);
  game.restart();
  say(game, 'Рина', 'снова');
  eq(game.members.get('рина').skills, [], 'в новой игре навыков нет');
});

test('камень навыка: о том, что пришла очередь выбирать, игра сообщает один раз — навык или подкласс', () => {
  const { game } = makeGame();
  const turns = [];
  game.listeners.push((event) => { if (event.kind === 'turn') turns.push(event.login + ' ' + event.pick); });
  game.open();
  earth(game, 'Рина');
  earth(game, 'Миша');
  toWave(game);
  const rina = game.members.get('рина'), misha = game.members.get('миша');
  rina.skills = ['geo'];
  game._refresh(rina);
  ok(stone(game, 'рина').took);
  ok(stone(game, 'миша').took);
  runFor(game, 5);
  eq(turns, ['рина skill'], 'Миша ещё ждёт своей очереди');
  eq(say(game, 'Рина', '2'), 'skill');
  runFor(game, 1);
  eq(turns, ['рина skill', 'миша style']);
  runFor(game, 40);
  eq(turns.filter((turn) => turn === 'миша style').length, 1, 'опоздал и снова на экране — второй раз не зовём');
});

test('камень навыка: маг огня сперва выбирает стиль — меняется скин и набор навыков', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Рина', 'привет');
  game.members.get('рина').cls = 'pyro';
  toWave(game);
  const member = game.members.get('рина');
  eq(member.tower.look, 'pyro-ragged', 'без стиля — оборванец');
  stone(game, 'рина');
  eq(game.optionsOf(game.choice).map((option) => option.skill.kind), ['style', 'style', 'style']);
  eq(say(game, 'Рина', '2'), 'skill');
  eq(member.skills, ['dragon']);
  eq([member.tower.style, member.tower.look], ['dragon', 'pyro-dragon']);
  ok(game.notes.some((n) => n.kind === 'skill' && n.detail.style), 'плашка «Новый стиль»');
  stone(game, 'рина');
  eq(game.optionsOf(game.choice).map((option) => option.skill.id),
    ['wide', 'lungs', 'flight', 'beam', 'smolder', 'fireReact', 'torch', 'blue']);
  eq(say(game, 'Рина', '8'), 'skill');
  eq(member.tower.look, 'pyro-dragon-blue', 'синее пламя — синий дракон');
});

test('камень навыка: не выбрал за 30 секунд — в конец очереди, второй раз — случайный; хозяин канала выбирает за игрока; пауза держит отсчёт', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  earth(game, 'Рина');
  toWave(game);
  const member = game.members.get('рина');
  stone(game, 'рина');
  game.pause();
  runFor(game, PICK_TIME + 5);
  ok(game.choice, 'на паузе выбор ждёт');
  game.pause();
  runFor(game, PICK_TIME - 1);
  ok(game.choice, '30 секунд ещё не прошло');
  runFor(game, 1.1);
  ok(game.choice && game.choice.late, 'первый раз не успел — снова ждёт, теперь в конце очереди');
  ok(game.events.some((e) => e.kind === 'late' && e.login === 'рина'));
  runFor(game, PICK_TIME + 0.1);
  eq(game.choice, null);
  eq(member.skills.length, 1, 'навык выпал сам');
  ok(game.notes.some((n) => n.kind === 'skill' && n.detail.auto), 'с пометкой «случайно»');
  stone(game, 'рина');
  const options = game.optionsOf(game.choice), free = options.findIndex((option) => option.state === 'open');
  eq(say(game, 'Лев', '@рина ' + (free + 1)), null, 'зрителю нельзя');
  eq(game.feed('Streamer', '@Рина ' + (free + 1), { login: 'streamer' }), 'skill');
  eq(member.skills[1], options[free].skill.id);
});

test('камень навыка: опоздавший уходит в конец очереди, следующий выбирает сразу', () => {
  const { game } = makeGame();
  game.open();
  earth(game, 'Рина');
  earth(game, 'Лев');
  toWave(game);
  for (const login of ['рина', 'лев']) Object.assign(game.members.get(login), { skills: ['geo'] });
  stone(game, 'рина');
  stone(game, 'лев');
  eq(game.choices.map((c) => c.login), ['рина', 'лев']);
  eq(PICK_TIME, 30, 'на выбор — 30 секунд');
  runFor(game, PICK_TIME + 0.1);
  eq(game.choices.map((c) => c.login), ['лев', 'рина'], 'Рина — в конец, теперь выбирает Лев');
  eq(say(game, 'Лев', '1'), 'skill');
  eq(game.choice.login, 'рина');
  eq(say(game, 'Рина', '2'), 'skill', 'со второго раза успела');
});

test('поражение: скорость снова обычная, итоги — минуту', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Рина', 'привет');
  toWave(game);
  game.speed = 3;
  game.battle.lives = 0;
  game.step(TICK);
  eq(game.state, 'over');
  eq(game.speed, 1);
  eq(OVER_TIME, 60);
  runFor(game, 59);
  eq(game.state, 'over', 'итоги висят минуту');
});

test('навыки: «навыки» показывает навыки игрока в общей очереди с камнями навыка; цифры в это время не выбирают', () => {
  const { game } = makeGame();
  game.open();
  earth(game, 'Рина');
  earth(game, 'Лев');
  toWave(game);
  const rina = game.members.get('рина');
  rina.skills = ['geo'];
  eq(say(game, 'Лев', 'навыки'), 'skills');
  eq(say(game, 'Лев', 'навыки'), null, 'второй раз в очередь не встаёт');
  stone(game, 'рина');
  eq(game.choices.map((c) => [c.login, c.kind || 'stone']), [['лев', 'skills'], ['рина', 'stone']], 'общая очередь');
  eq(say(game, 'Рина', '2'), null, 'пока показаны навыки Льва — выбора нет');
  runFor(game, SKILLS_TIME + 0.1);
  eq(game.choice.login, 'рина', 'показали — дальше камень Рины');
  eq(say(game, 'Рина', '2'), 'skill');
});

test('команда «сон»: сразу уходит с карты; вернуться можно только через три волны', () => {
  const { game } = makeGame();
  game.open();
  for (const name of ['Соня', 'Лев']) say(game, name, 'привет');
  toWave(game);
  const sonya = game.members.get('соня'), lev = game.members.get('лев');
  const seat = { x: sonya.tower.x, y: sonya.tower.y };
  sonya.coins = 40;
  lev.coins = 0;
  eq(say(game, 'Соня', 'сон'), 'sleep');
  ok(sonya.asleep && !sonya.tower, 'уснула сразу');
  no(game.battle.towers.some((t) => t.player === sonya), 'её нет на карте');
  eq([sonya.coins, lev.coins], [0, 40], 'монеты отряду');
  ok(game.events.some((e) => e.kind === 'sleep' && e.login === 'соня'));
  eq(say(game, 'Соня', '!сон'), null, 'спящая второй раз не засыпает');
  ok(sonya.asleep, 'и не просыпается от «сна»');
  say(game, 'Соня', 'всем пока');
  ok(sonya.asleep, 'просто сообщение не будит');
  eq(NAP_WAVES, 3);
  for (let wave = 0; wave < NAP_WAVES; wave++) {
    sonya.coins = 1000;
    for (const text of ['проф', 'к7', 'гача', 'улучшить', 'реролл']) say(game, 'Соня', text);
    ok(sonya.asleep && !sonya.tower, 'волн прошло ' + wave + ' — спит');
    eq(sonya.coins, 1000, 'и монет не тратит');
    if (game.state !== 'wave') toWave(game);
    game.battle.spawns = [];
    game.battle.mobs = [];
    ok(until(game, () => game.state === 'break', 60));
  }
  say(game, 'Соня', 'проф');
  ok(!sonya.asleep && sonya.tower, 'на четвёртой команда будит');
  eq([sonya.tower.x, sonya.tower.y], [seat.x, seat.y], 'на прежней клетке');
});

test('сон: ' + SLEEP_AFTER + ' волн и не меньше ' + SLEEP_IDLE / 60 + ' минут без команд — уходит с карты, монеты поровну отряду; любая команда будит', () => {
  const { game, clock } = makeGame();
  eq([SLEEP_AFTER, SLEEP_IDLE], [10, 600]);
  game.open();
  for (const name of ['Соня', 'Лев', 'Ира']) say(game, name, 'привет');
  toWave(game);
  const sonya = game.members.get('соня'), lev = game.members.get('лев'), ira = game.members.get('ира');
  sonya.quiet = SLEEP_AFTER - 1;
  lev.quiet = SLEEP_AFTER - 2;
  ira.quiet = SLEEP_AFTER - 1;
  clock.t += SLEEP_IDLE;
  say(game, 'Ира', 'проф');
  ira.quiet = SLEEP_AFTER - 1;
  ok(until(game, () => game.state === 'break', 900), 'волна пройдена');
  no(ira.asleep, 'волн хватило, но писала меньше 10 минут назад — не спит');
  ok(sonya.asleep && !sonya.tower, 'Соня уснула');
  no(game.battle.towers.some((t) => t.player === sonya), 'её нет на карте');
  ok(game.events.some((e) => e.kind === 'sleep' && e.login === 'соня'));
  no(lev.asleep, 'Лев ещё нет');
  eq(lev.quiet, SLEEP_AFTER - 1);
  eq(sonya.coins, 0, 'монеты отданы');
  toWave(game);
  eq(game.battle.players, 2, 'волна считает тех, кто на карте');
  lev.quiet = 5;
  say(game, 'Лев', 'проф');
  eq(lev.quiet, 0, 'команда обнуляет счёт');
  game._sleep(lev);
  lev.coins = 0;
  ira.coins = 10;
  sonya.coins = 0;
  game._wake(sonya);
  sonya.coins = 90;
  game._sleep(sonya);
  eq([ira.coins, sonya.coins], [100, 0], 'весь запас тому, кто на карте');
  say(game, 'Соня', 'всем привет');
  ok(sonya.asleep, 'просто сообщение не будит');
  const seat = sonya.seat;
  say(game, 'Соня', 'гача');
  ok(!sonya.asleep && sonya.tower, 'команда будит');
  eq(sonya.quiet, 0);
  if (seat) eq([sonya.tower.x, sonya.tower.y], [seat.x, seat.y], 'на прежней клетке');
  ok(game.events.some((e) => e.kind === 'awake' && e.login === 'соня'));
});

test('сон: Серука засыпает, как все, — и от тишины, и по команде', () => {
  const { game, clock } = makeGame({ settings: { channel: 'sumaizu' } });
  game.open();
  say(game, 'Seruka', 'привет', { login: HELPER, mod: true });
  say(game, 'Соня', 'привет');
  toWave(game);
  const seruka = game.members.get(HELPER), sonya = game.members.get('соня');
  ok(seruka && seruka.tower, 'Серука на карте');
  seruka.quiet = sonya.quiet = SLEEP_AFTER - 1;
  clock.t += SLEEP_IDLE;
  ok(until(game, () => game.state === 'break', 900), 'волна пройдена');
  ok(sonya.asleep, 'Соня уснула');
  ok(seruka.asleep && !seruka.tower, 'и Серука');
  say(game, 'Seruka', 'профиль', { login: HELPER });
  ok(seruka.tower, 'команда будит');
  eq(say(game, 'Seruka', 'сон', { login: HELPER }), 'sleep', 'сама');
  seruka.rest = 0;
  say(game, 'Seruka', 'профиль', { login: HELPER });
  eq(say(game, 'Sumaizu', '@seruka сон', { login: 'sumaizu' }), 'sleep', 'стример');
  ok(seruka.asleep);
});

test('сон: стример усыпляет игрока командой «@ник сон», зритель — нет', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  for (const name of ['Гоша', 'Лев', 'Streamer']) say(game, name, 'привет');
  toWave(game);
  const gosha = game.members.get('гоша');
  eq(say(game, 'Лев', '@гоша сон'), null);
  ok(gosha.tower);
  eq(say(game, 'Streamer', '@Гоша сон'), 'sleep');
  ok(gosha.asleep && !gosha.tower && game.members.get('streamer').tower);
});

test('сон: с легендарным и божественным оружием монеты остаются у спящего', () => {
  for (const [rarity, kept] of [['epic', 0], ['legendary', 90], ['divine', 90]]) {
    const { game } = makeGame();
    game.open();
    for (const name of ['Соня', 'Лев']) say(game, name, 'привет');
    toWave(game);
    const sonya = game.members.get('соня'), lev = game.members.get('лев');
    sonya.coins = 90;
    lev.coins = 0;
    sonya.weapon.rarity = rarity;
    say(game, 'Соня', 'сон');
    eq([sonya.coins, lev.coins], [kept, 90 - kept], rarity);
  }
});

test('сон: уснул при подготовке — волна выходит уже без него', () => {
  const { game } = makeGame();
  game.open();
  for (const name of ['Соня', 'Лев', 'Ира']) say(game, name, 'привет');
  ok(until(game, () => game.state === 'placing'));
  say(game, 'Соня', 'сон');
  toWave(game);
  eq(game.battle.players, 2);
});

test('сон: проснулся посреди волны — мобы на карте и ещё не вышедшие крепчают под новое число игроков', () => {
  const { game } = makeGame();
  game.open();
  const names = Array.from({ length: 8 }, (_, i) => 'Игрок' + i);
  for (const name of names) say(game, name, 'привет');
  ok(until(game, () => game.state === 'placing'));
  game._sleep(game.members.get('игрок0'));
  toWave(game);
  const battle = game.battle;
  ok(until(game, () => battle.mobs.length > 0, 20));
  const mob = battle.mobs[0], spawn = battle.spawns[battle.spawns.length - 1];
  mob.hp = mob.max / 2;
  const was = [mob.max, spawn.hp], growth = crowdFactor(8) / crowdFactor(7);
  const same = (actual, expected) => ok(Math.abs(actual / expected - 1) < 1e-9, actual + ' вместо ' + expected);
  eq(battle.players, 7);
  say(game, 'Игрок0', 'профиль');
  eq(battle.players, 8);
  ok(growth > 1);
  same(mob.max, was[0] * growth);
  same(mob.hp, mob.max / 2);
  same(spawn.hp, was[1] * growth);
  game._sleep(game.members.get('игрок0'));
  game._sleep(game.members.get('игрок1'));
  say(game, 'Игрок0', 'профиль');
  same(mob.max, was[0] * growth);
});

test('сон: монеты делятся поровну между всеми, кто на карте; уровень, оружие и навыки остаются', () => {
  const { game } = makeGame();
  game.open();
  for (const name of ['Соня', 'Лев', 'Ира']) say(game, name, 'привет');
  ok(until(game, () => game.state === 'placing'));
  const sonya = game.members.get('соня'), lev = game.members.get('лев'), ira = game.members.get('ира');
  sonya.coins = 90;
  lev.coins = 10;
  ira.coins = 0;
  sonya.skills = ['geo'];
  sonya.tower.run.kills = 7;
  game._sleep(sonya);
  eq([sonya.coins, lev.coins, ira.coins], [0, 55, 45]);
  say(game, 'Соня', 'к7');
  ok(sonya.tower, 'проснулась');
  eq(sonya.skills, ['geo']);
  eq(sonya.tower.style, 'geo', 'навык при ней');
  eq(sonya.tower.run.kills, 7, 'счёт этой игры не пропал');
});

function hero(game, name, { particle = true, divine = true } = {}) {
  say(game, name, 'привет');
  const member = game.members.get(name.toLowerCase());
  member.particle = particle;
  const weapon = makeWeapon(seeded(name.length), member.cls, RARITIES[RARITIES.length - 1]);
  member.weapon = divine ? ascend(weapon) : weapon;
  return member;
}

function finale(game) {
  toWave(game);
  game.wave = SUMMIT_EVERY;
  game.battle.spawns = [];
  game.battle.mobs = [];
  return game.battle._spawn({ type: 'boss', kind: DIABLO, hp: 100 }, 3);
}

test('парагон: Диабло пал, а у игрока божественное оружие и частица — парагон и церемония, потом победа', () => {
  const storage = memoryStorage(), { game } = makeGame({ storage });
  game.open();
  const best = hero(game, 'Вера'), bare = hero(game, 'Глеб', { particle: false });
  const plain = hero(game, 'Дина', { divine: false }), idle = hero(game, 'Егор');
  Object.assign(best, { cls: 'thunder', skills: ['thor'], paragon: 2 });
  const devil = finale(game), might = best.tower.might;
  game._sleep(idle);
  game.battle._hurt(devil, 1e9, bare.tower);
  game.step(TICK);
  eq([best.paragon, bare.paragon, plain.paragon, idle.paragon], [3, 0, 0, 0], 'без частицы, без божественного, спящему — нет');
  ok(best.tower.might > might, 'мощь выросла сразу');
  no(best.particle, 'частица сгорает');
  ok(idle.particle, 'у спящего частица цела');
  eq(new Profiles(storage, 'reborn.players.test').get('вера').paragon, 3, 'записано сразу');
  eq(game.state, 'ascend', 'церемония');
  eq(game.ascents.map((a) => [a.login, a.from, a.to, a.skin]), [['вера', 2, 3, 'thunder-thor']]);
  const late = hero(game, 'Зоя');
  runFor(game, ASCEND_TIME - 0.2);
  eq([game.state, late.paragon], ['ascend', 0], 'пришёл после — не получает');
  runFor(game, 0.4);
  eq(game.state, 'summit', 'потом — победа и минута на решение');
  ok(game.left > SUMMIT_TIME - 1);
  game._over(true);
  eq([game.state, best.paragon], ['over', 3], 'второй раз не даётся');
});

test('Диабло пал: всем, кто на карте, — ещё один навык; за второго — ещё; в новой игре снова пять', () => {
  const { game } = makeGame();
  game.open();
  const vera = hero(game, 'Вера', { particle: false }), idle = hero(game, 'Егор', { particle: false });
  const full = (extra) => Object.assign(vera, { cls: 'thunder', skills: ['thor'].concat(Array(STONES - 1 + extra).fill('mark')) });
  const slay = (wave) => {
    const devil = finale(game);
    game.wave = wave;
    game.battle._hurt(devil, 1e9, vera.tower);
    game.step(TICK);
  };
  full(0);
  eq(game._stoneDue(vera), 0, 'пять взято — больше нельзя');
  toWave(game);
  game._sleep(idle);
  slay(SUMMIT_EVERY);
  eq([vera.extra, idle.extra], [1, 0], 'спящему — нет');
  ok(game._stoneDue(vera) > 0, 'открылся шестой');
  full(1);
  eq(game._stoneDue(vera), 0);
  const late = hero(game, 'Зоя');
  eq(late.extra, 0, 'пришёл после — пять');
  game._unlock([vera.tower]);
  eq(vera.extra, 1, 'за одного Диабло — один раз');
  game.wave = SUMMIT_EVERY * 2;
  game._unlock([vera.tower, late.tower]);
  eq([vera.extra, late.extra], [2, 1], 'за второго — ещё');
  ok(game._stoneDue(vera) > 0, 'открылся седьмой');
  game._lobby();
  eq(hero(game, 'Вера').extra, 0, 'новая игра — заново');
});

test('парагон: пятый Диабло с божественным оружием — без частицы; счёт копится между играми и обнуляется парагоном', () => {
  const storage = memoryStorage(), { game } = makeGame({ storage });
  const kill = (options) => {
    game.open();
    const vera = hero(game, 'Вера', options);
    const devil = finale(game);
    game.battle._hurt(devil, 1e9, vera.tower);
    game.step(TICK);
    const state = [vera.slain, vera.paragon, game.ascents.length];
    game._saveAll();
    game.stop();
    return state;
  };
  const bare = { particle: false };
  eq(kill({ particle: false, divine: false }), [0, 0, 0], 'без божественного оружия не в счёт');
  for (let n = 1; n < 5; n++) eq(kill(bare), [n, 0, 0]);
  eq(new Profiles(storage, 'reborn.players.test').get('вера').slain, 4, 'счёт записан');
  eq(kill(bare), [0, 1, 1], 'пятый — парагон и церемония');
  eq(kill(bare), [1, 1, 0], 'счёт заново');
  eq(kill({}), [0, 2, 1], 'с частицей — сразу, счёт снова с нуля');
  kill(bare);
  game.open();
  game.resetScores();
  eq(hero(game, 'Вера', bare).slain, 0, 'сброс обнуляет и его');
});

test('парагон: без победы над Диабло его нет, частица остаётся', () => {
  const { game } = makeGame();
  game.open();
  const best = hero(game, 'Вера');
  toWave(game);
  game.battle.lives = 0;
  game.step(TICK);
  eq([game.state, best.paragon, best.particle], ['over', 0, true]);
});

test('парагон: взятые раньше парагоны и частицы остаются, запись об опыте не теряется', () => {
  const storage = memoryStorage(), key = 'reborn.players.test';
  storage.setItem(key, JSON.stringify({ players: { вера: { name: 'Вера', xp: 1234.5, kills: 7, assists: 9, paragon: 3, particle: true },
    глеб: { name: 'Глеб', xp: 50, kills: 1, assists: 0, paragon: 1 } }, best: { waves: 40, at: 1, players: 5 } }));
  const { game } = makeGame({ storage });
  game.open();
  say(game, 'Вера', 'привет');
  const vera = game.members.get('вера');
  eq([vera.paragon, vera.particle, vera.kills], [3, true, 7]);
  toWave(game);
  eq(Math.round(vera.tower.might), Math.round((100 + vera.weapon.power) * (1 + 3 * MIGHT.paragon)));
  game._saveAll();
  const saved = JSON.parse(storage.getItem(key));
  eq([saved.players['вера'].paragon, saved.players['вера'].particle, saved.players['вера'].xp], [3, true, 1234.5]);
  eq([saved.players['глеб'].paragon, saved.players['глеб'].xp, saved.best.waves], [1, 50, 40], 'кто не зашёл — тоже цел');
});

test('стример переставляет защитников «А1 Б2»; зрителям так нельзя', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  say(game, 'Гоша', 'привет');
  say(game, 'Гоша', 'привет');
  ok(until(game, () => game.state === 'placing'));
  const gosha = game.members.get('гоша');
  const tower = gosha.tower, spot = game.battle.bestCell(2.5);
  const order = cellName(tower.x, tower.y) + ' ' + cellName(spot.x, spot.y);
  eq(say(game, 'Гоша', order), null, 'зрителю нельзя');
  eq(game.feed('Streamer', order, { login: 'streamer' }), 'move');
  eq([tower.x, tower.y], [spot.x, spot.y]);
  toWave(game);
  const next = game.battle.bestCell(2.5);
  const late = cellName(tower.x, tower.y) + ' ' + cellName(next.x, next.y);
  eq(game.feed('Streamer', late, { login: 'streamer' }), 'move', 'и во время волны — сразу');
  eq([tower.x, tower.y], [next.x, next.y]);
});

test('стример меняет двух игроков местами: «а1 б2», когда заняты обе клетки', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  for (const name of ['Гоша', 'Лев']) say(game, name, 'привет');
  ok(until(game, () => game.state === 'placing'));
  const a = game.members.get('гоша').tower, b = game.members.get('лев').tower, was = [a.x, a.y, b.x, b.y];
  const order = cellName(a.x, a.y) + ' ' + cellName(b.x, b.y);
  eq(say(game, 'Гоша', order), null, 'зрителю нельзя');
  eq(say(game, 'Streamer', order), 'swap');
  eq([b.x, b.y, a.x, a.y], was);
});

test('стример открывает чужую карточку и навыки: «@ник профиль», «@ник проф», «@ник навыки»; зрителям так нельзя', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  say(game, 'Гоша', 'привет');
  say(game, 'Лиза', 'привет');
  const shown = () => game.notes.filter((n) => n.kind === 'card').map((n) => n.login);
  eq(say(game, 'Лиза', '@Гоша профиль'), null, 'зрителю нельзя');
  eq(shown(), []);
  eq(game.feed('Streamer', '@Гоша профиль', { login: 'streamer' }), 'card');
  eq(shown(), ['гоша']);
  eq(game.feed('Streamer', '@лиза, проф', { login: 'streamer' }), 'card');
  eq(shown(), ['гоша', 'лиза']);
  eq(game.feed('Streamer', '@Гоша навыки', { login: 'streamer' }), 'skills');
  eq(game.choice.kind, 'skills');
  eq(game.feed('Streamer', '@никого профиль', { login: 'streamer' }), null, 'такого игрока нет');
});

test('Sumaizu на чужом канале может то же, что стример: чужие карточки и навыки', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  say(game, 'Гоша', 'привет');
  eq(game.feed('Sumaizu', '@Гоша профиль', { login: 'sumaizu' }), 'card');
  eq(game.feed('Sumaizu', '@Гоша навыки', { login: 'sumaizu' }), 'skills');
  eq(game.feed('Самозванец', '@Гоша профиль', { login: 'samozvanec' }), null);
});

test('команда !чатоборона: правила на экране и пауза, «!чатоборона-пауза» продолжает; зрителям нельзя', () => {
  const { game } = makeGame();
  game.open();
  say(game, 'Аня', 'привет');
  toWave(game);
  eq(say(game, 'Аня', '!чатоборона'), null, 'зрителю нельзя');
  no(game.paused);
  eq(say(game, 'Мод', '!чатоборона', MOD), 'rules');
  ok(game.paused && game.rulesShown, 'игра стоит, правила на экране');
  eq(say(game, 'Мод', '!чатоборона-пауза', MOD), 'pause');
  ok(!game.paused && !game.rulesShown, 'игра идёт, правила убраны');
  game.pause();
  no(game.rulesShown, 'обычная пауза — без правил');
});

test('класс и подкласс игрока для статистики: название класса и выбранного стиля', () => {
  const cls = CLASSES.find((item) => item.styles), style = cls.styles[1];
  eq(roleOf(cls.id, ['что-то', style.id]), { cls: cls.name, style: style.name });
  eq(roleOf(cls.id, []), { cls: cls.name, style: '' }, 'подкласс ещё не выбран');
  eq(roleOf('нет-такого'), { cls: '', style: '' });
});

test('чат-бот Серука: на чужом канале не вступает в отряд, на канале Sumaizu — как все', () => {
  const { game } = makeGame({ settings: { channel: 'streamer' } });
  game.open();
  eq(say(game, 'Seruka', 'гача'), null);
  eq(game.members.size, 0);
  const own = makeGame({ settings: { channel: 'sumaizu' } }).game;
  own.open();
  say(own, 'Seruka', 'привет');
  ok(own.members.has('seruka'));
});

test('события игры доходят до слушателей (по ним чат-бот пишет оповещения)', () => {
  const { game } = makeGame();
  const heard = [];
  game.listeners.push((event) => heard.push(event.kind));
  game.open();
  say(game, 'Гоша', 'привет');
  ok(heard.length > 0 && heard.includes('join'), heard.join(', '));
});

test('команды стримера: короткие и прежние, с названием игры, действуют одинаково', () => {
  for (const prefix of ['!', '!чатоборона-']) {
    const { game } = makeGame();
    game.open();
    say(game, 'Зритель', prefix + 'пауза');
    no(game.paused, 'зрителю нельзя');
    say(game, 'Мод', 'пауза', MOD);
    no(game.paused, 'без восклицательного знака — просто слово');
    say(game, 'Мод', prefix + 'пауза', MOD);
    ok(game.paused, prefix);
    say(game, 'Мод', prefix + 'пауза', MOD);
    no(game.paused);
    say(game, 'Мод', prefix + 'ускорить', MOD);
    eq(game.speed, 2);
    say(game, 'Мод', prefix + 'замедлить', MOD);
    eq(game.speed, 1);
    const before = game.state;
    say(game, 'Мод', 'дальше', MOD);
    eq(game.state, before);
  }
  for (const word of ['дальше', 'заново', 'сброс']) eq(COMMANDS.get('!' + word), COMMANDS.get('!чатоборона-' + word), word);
});

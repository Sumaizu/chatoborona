import { SFX_GAPS, SOUNDS, measure } from '../../site/reborn/js/sound.js';
import { CLASSES, choiceOf } from '../../site/reborn/js/classes.js';
import { HERO_IDS } from '../../site/reborn/js/models.js';
import { BOSSES, DIABLO, ELITES, TICK } from '../../site/reborn/js/balance.js';
import { HERO_SIZE, MOB_KINDS, coinUrl, heroSprite, heroUrl, mobSprite, prizeUrl } from '../../site/reborn/js/sprites.js';
import { PAGES } from '../../site/reborn/js/guide.js';
import { DEFAULTS } from '../../site/reborn/js/config.js';
import { SIZE, makeMap } from '../../site/reborn/js/field.js';
import { RARITIES, ascend, makeWeapon } from '../../site/reborn/js/gacha.js';
import { NEWS_DAYS, PATCHES, freshPatches } from '../../site/reborn/js/news.js';
import { eq, no, ok, test } from './harness.js';
import { Scene } from '../../site/reborn/js/draw.js';
import { CELL, EDGE, mouthsOf, paintGround, paintRoof } from '../../site/reborn/js/terrain.js';
import { Battle } from '../../site/reborn/js/battle.js';
import { seeded } from './fixtures.js';
import { seaRelief } from '../../site/reborn/js/sea.js';
import { meadowRelief } from '../../site/reborn/js/meadow.js';
import { makeBattle, player } from './fixtures.js';

const SITE = '/site/reborn/';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check, note = 'условие', ms = 15000) {
  const deadline = Date.now() + ms;
  for (;;) {
    let value = null;
    try {
      value = check();
    } catch (error) {
      value = null;
    }
    if (value) return value;
    if (Date.now() > deadline) throw new Error('не дождались: ' + note);
    await wait(30);
  }
}

async function open(path, ready) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;border:0;background:#333';
  frame.src = SITE + path;
  document.body.append(frame);
  await until(() => ready(frame.contentWindow), 'страница ' + path + ' не поднялась');
  return frame;
}

function fresh() {
  for (const key of Object.keys(localStorage)) if (key.startsWith('reborn')) localStorage.removeItem(key);
}

const element = (w, id) => w.document.getElementById(id);
const text = (w, id) => element(w, id).textContent;
const overlay = (query = '') => open('overlay.html' + (query ? '?' + query : ''), (w) => w.chatoborona);
const join = (game, name) => game.feed(name, 'привет', { login: name.toLowerCase() });
const camAt = (w) => {
  const stage = w.document.getElementById('stage').getBoundingClientRect();
  const cam = w.document.querySelector('.cam').getBoundingClientRect();
  return [cam.left - stage.left, cam.top - stage.top, cam.width, cam.height].map(Math.round);
};

test('страницы: окошко под вебку и окошко витубера — там же, где в других играх', async () => {
  fresh();
  const full = await overlay('embed=1');
  await until(() => camAt(full.contentWindow)[2] > 0, 'окошко на экране');
  eq(camAt(full.contentWindow), [18, 494, 280, 210]);
  eq(full.contentWindow.getComputedStyle(element(full.contentWindow, 'card')).borderRadius, '0px');
  full.remove();
  const vtuber = await overlay('embed=1&webcam=vtuber');
  await until(() => camAt(vtuber.contentWindow)[2] > 0, 'окошко витубера на экране');
  eq(camAt(vtuber.contentWindow), [18, 344, 280, 360]);
  const at = (id) => element(vtuber.contentWindow, id).getBoundingClientRect();
  ok(at('players').height > 60 && at('players').bottom < 344, 'отряд — над окошком, слева');
  ok(at('wave').bottom <= at('players').top && at('lives-box').bottom <= at('players').top, 'волна и сердце — над отрядом');
  ok(at('slots').bottom <= at('board').top && at('slots').width <= at('board').width + 1, 'гача — над картой, во всю ширину');
  ok(at('effects').left > at('main').right && at('effects').bottom <= at('notes').top, 'эффекты — справа наверху');
  ok(at('notes').bottom <= at('cards').top && at('cards').height >= 2 * 94 + 6, 'профили — внизу, ровно под две карточки');
  vtuber.remove();
  const bare = await overlay('embed=1&webcam=none');
  await until(() => element(bare.contentWindow, 'cards').getBoundingClientRect().width > 0, 'без вебки');
  const on = (id) => element(bare.contentWindow, id).getBoundingClientRect();
  ok(on('cards').right <= on('main').left && on('cards').top >= on('players').bottom, 'без вебки профили — слева внизу');
  ok(on('notes').bottom >= on('side').bottom - 12, 'а «События» — до низа справа');
  ok(on('cards').height >= 3 * 94 + 2 * 6, 'место под три профиля');
  bare.remove();
});

test('страницы: пример в рамке — середина волны, гача, отряд и эффекты слева, чата нет', async () => {
  fresh();
  const frame = await overlay('embed=1');
  const w = frame.contentWindow;
  await until(() => !element(w, 'stage').hidden, 'пример на экране');
  await wait(300);
  eq(text(w, 'wave'), '8');
  ok(element(w, 'lobby').hidden && element(w, 'over').hidden);
  ok(text(w, 'slot-0').includes('Сундук монет'), 'выпавшее на месте карусели: ' + text(w, 'slot-0'));
  ok(text(w, 'slot-0').includes('+320 монет'), 'сколько монет');
  no(w.document.getElementById('chat'), 'чата на экране нет');
  eq(w.document.querySelectorAll('#slot-1 .cell').length, 26, 'вторая карусель крутится');
  eq(w.document.querySelectorAll('#main #slots .slot:not([hidden])').length, 4, 'четыре окна гачи над картой');
  ok(w.document.querySelectorAll('#left #players li').length >= 5, 'отряд слева');
  ok(w.document.querySelectorAll('#side #effects .effect').length >= 3, 'эффекты справа');
  ok(w.document.querySelector('#side #cards .profile'), 'карточка игрока справа внизу');
  no(w.chatoborona.live);
  frame.remove();
});

test('страницы: оверлей сам открывает набор, чат вступает, карта, волна', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  for (const name of ['Аня', 'Боря', 'Вика']) join(game, name);
  await until(() => text(w, 'players').includes('Вика'), 'трое в отряде');
  ok(text(w, 'players').includes('Боря'));
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  await until(() => element(w, 'lobby').hidden, 'карта на экране');
  const family = game.battle.nextFamily;
  const kind = family.name[0].toUpperCase() + family.name.slice(1);
  await until(() => text(w, 'status') === '→ ' + kind, 'какой вид мобов будет, видно заранее');
  game.next();
  await until(() => game.state === 'wave', 'волна');
  await until(() => text(w, 'clock') === '', 'во время волны ни отсчёта, ни счётчика мобов');
  eq(game.battle.family, family, 'вышли те, кого объявили');
  eq(text(w, 'status'), kind, 'просто кто идёт, с большой буквы');
  game.feed('Аня', 'профиль', { login: 'аня' });
  await until(() => w.document.querySelector('#cards .profile'), 'карточка');
  const card = w.document.querySelector('#cards .profile');
  await wait(800);
  eq(w.document.querySelector('#cards .profile'), card, 'карточка не пересоздаётся — не мигает');
  no(card.classList.contains('pop'), 'анимация появления отыграла один раз');
  const watched = [];
  const watcher = new w.MutationObserver((changes) => watched.push(...changes));
  watcher.observe(w.document.getElementById('cards'), { childList: true });
  await wait(600);
  watcher.disconnect();
  eq(watched.length, 0, 'карточку не переставляют в разметке');
  frame.remove();
});

function arena() {
  const scene = new Scene(document.createElement('canvas')), battle = makeBattle();
  scene.resize(1);
  const t = battle.place(player(), 'mechanic', 10, 3);
  scene.draw(battle, 0);
  return { scene, battle, t, pose: scene._pose(t) };
}

const frames = (scene, battle, count) => {
  for (let i = 0; i < count; i++) scene.draw(battle, 1 / 60);
};
const aimed = (pose, angle, slack) => Math.abs(Math.atan2(Math.sin(pose.angle - angle), Math.cos(pose.angle - angle)))
  <= slack;

test('поле: боец поворачивается плавно, а не рывком, и в 32 положениях', () => {
  const { scene, battle, t, pose } = arena();
  const mob = battle._spawn({ type: 'normal', hp: 1e9 }, 12);
  mob.speed = 0;
  Object.assign(pose, { angle: 0 });
  t.angle = 0;
  t.cooldown = 1e9;
  battle.step(TICK);
  const want = Math.atan2(mob.x - t.cx, -(mob.y - t.cy));
  ok(t.angle > 0 && t.angle < want, 'за тик боя — только часть поворота: ' + t.angle);
  scene.draw(battle, 1 / 60);
  ok(pose.angle > 0 && pose.angle <= t.angle + 1e-9, 'на поле — следом, плавно: ' + pose.angle);
  for (let i = 0; i < 20; i++) {
    battle.step(TICK);
    frames(scene, battle, 3);
  }
  ok(aimed(pose, want, 0.02), 'довернулся: ' + pose.angle);
  pose.angle = Math.PI / 16;
  const a = scene._muzzle(t);
  pose.angle = Math.PI / 8;
  const b = scene._muzzle(t);
  no(a.x === b.x && a.y === b.y, 'шаг поворота — 1/32 круга');
});

test('поле: пуля вылетает из дула, когда боец довернулся, и после выстрела он миг держит прицел', () => {
  const { scene, battle, t, pose } = arena();
  Object.assign(pose, { angle: 0, aim: 0 });
  const right = { x: t.cx + 3, y: t.cy, dead: false }, left = { x: t.cx - 3, y: t.cy, dead: false };
  battle.events.push({ kind: 'shot', tower: t, x: right.x, y: right.y, mob: right });
  frames(scene, battle, 1);
  eq(pose.queue.length, 1, 'цель сбоку — сначала поворот, пули ещё нет');
  no(scene.effects.some((e) => e.kind === 'shot'));
  let spent = 1;
  while (pose.queue.length && spent < 60) {
    frames(scene, battle, 1);
    spent++;
  }
  eq(pose.queue.length, 0, 'выстрел состоялся');
  ok(spent > 2, 'не мгновенно: ' + spent + ' кадров');
  ok(aimed(pose, Math.PI / 2, Math.PI / 8), 'смотрит на цель: ' + pose.angle);
  const shot = scene.effects.find((e) => e.kind === 'shot'), tip = scene._muzzle(t);
  eq([shot.x1, shot.y1], [tip.x, tip.y], 'пуля из дула');
  battle.events.push({ kind: 'shot', tower: t, x: left.x, y: left.y, mob: left });
  frames(scene, battle, 6);
  ok(aimed(pose, Math.PI / 2, Math.PI / 8), 'сразу после выстрела не отворачивается: ' + pose.angle);
  eq(pose.queue.length, 1);
  for (let i = 0; i < 60 && pose.queue.length; i++) frames(scene, battle, 1);
  eq(pose.queue.length, 0, 'потом повернулся и выстрелил во вторую');
  ok(aimed(pose, -Math.PI / 2, Math.PI / 8), 'смотрит на вторую: ' + pose.angle);
});

test('поле: вокруг бойца нет кругов перезарядки и зарядки', () => {
  const { scene, battle, t } = arena();
  t.reloadUntil = battle.time + 3;
  const mob = battle._spawn({ type: 'normal', hp: 1e6 }, 3);
  t.charge = { kind: 'aim', at: battle.time, until: battle.time + 2, target: mob };
  const arcs = [], ctx = scene.ctx, arc = ctx.arc.bind(ctx);
  ctx.arc = (x, y, r, ...rest) => {
    arcs.push([x, y, r]);
    return arc(x, y, r, ...rest);
  };
  frames(scene, battle, 3);
  delete ctx.arc;
  const cx = EDGE + t.cx * CELL, cy = EDGE + t.cy * CELL;
  no(arcs.some(([x, y, r]) => Math.hypot(x - cx, y - cy) < 8 && r >= 8 && r <= 24), 'кругов нет');
});

test('поле: стрелок заранее поворачивается к цели, которую будет бить', () => {
  const { scene, battle, t, pose } = arena();
  const mob = battle._spawn({ type: 'normal', hp: 1e6 }, 9);
  mob.speed = 0;
  t.cooldown = 1e9;
  ok(battle.facing(t) === mob);
  Object.assign(pose, { angle: 0 });
  t.angle = 0;
  for (let i = 0; i < 20; i++) {
    battle.step(TICK);
    frames(scene, battle, 3);
  }
  ok(aimed(pose, Math.atan2(mob.x - t.cx, -(mob.y - t.cy)), 0.05), 'смотрит на моба до выстрела: ' + pose.angle);
});

test('страницы: реролл — панель «Новый класс» с тремя классами; снег — слои в «Эффектах»', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=60');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  game.members.get('аня').coins = 100;
  eq(game.feed('Аня', 'реролл', { login: 'аня' }), 'reroll');
  await until(() => !element(w, 'pick').hidden && text(w, 'pick-title') === 'Новый класс', 'панель реролла');
  const names = Array.from(w.document.querySelectorAll('#pick-options .name')).map((node) => node.textContent);
  eq(names, game.choice.classes.map((id) => CLASSES.find((cls) => cls.id === id).name), 'три класса');
  const desc = w.document.querySelector('#pick-options .desc');
  ok(desc.scrollWidth <= desc.clientWidth + 1, 'описание влезает');
  game.battle.rules = Object.assign({}, game.battle.rules, { snow: 2 });
  await until(() => text(w, 'effects').includes('Снег 2/5'), 'слои снега: ' + text(w, 'effects'));
  frame.remove();
});

test('страницы: стиль выбирают двое в одной панели — обе плашки помещаются', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  for (const name of ['Аня', 'Боря']) join(game, name);
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  for (const login of ['аня', 'боря']) {
    game.members.get(login).cls = 'forester';
    game.choices.push({ id: 800 + game.choices.length, login, cls: 'forester', left: 30, span: 30 });
  }
  const mate = w.document.querySelector('#pick .mate');
  await until(() => !element(w, 'pick').hidden && !mate.hidden, 'вторая плашка');
  ok(text(w, 'pick-who').includes('Аня') && mate.querySelector('.who').textContent.includes('Боря'), 'оба ника');
  eq(mate.querySelectorAll('.options li').length, 3, 'три стиля');
  ok(/^\d+ с$/.test(mate.querySelector('.clock').textContent), 'свой отсчёт');
  const box = element(w, 'pick').getBoundingClientRect(), last = mate.querySelector('.options li:last-child').getBoundingClientRect();
  ok(last.bottom <= box.bottom, 'вторая плашка помещается целиком');
  eq(game.feed('Боря', '2', { login: 'боря' }), 'skill');
  await until(() => mate.hidden, 'выбрал — плашка ушла');
  ok(!element(w, 'pick').hidden, 'первая осталась');
  frame.remove();
});

test('страницы: без вебки и при очереди больше 3 человек — вторая панель выбора, события ниже и короче', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5&webcam=none');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  const names = ['Аня', 'Боря', 'Вика', 'Гоша', 'Даша'];
  for (const name of names) join(game, name);
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  for (const name of names) {
    const member = game.members.get(name.toLowerCase());
    member.skills = [CLASSES.find((cls) => cls.id === member.cls).styles[0].id];
  }
  const notes = () => element(w, 'notes').parentNode.getBoundingClientRect();
  const before = notes();
  names.slice(0, 4).forEach((name, i) => game.choices.push({ id: 700 + i, login: name.toLowerCase(),
    cls: game.members.get(name.toLowerCase()).cls, left: 30, span: 30 }));
  await until(() => !element(w, 'pick').hidden, 'первая панель');
  ok(element(w, 'twin').hidden, 'в очереди трое — одна панель');
  game.choices.push({ id: 704, login: 'даша', cls: game.members.get('даша').cls, left: 30, span: 30 });
  await until(() => !element(w, 'twin').hidden, 'вторая панель');
  const one = element(w, 'pick').getBoundingClientRect(), two = w.document.querySelector('#twin .pick').getBoundingClientRect();
  eq([Math.round(two.width), Math.round(two.height)], [Math.round(one.width), Math.round(one.height)], 'того же размера');
  ok(two.top >= one.bottom && two.left === one.left, 'под первой');
  const after = notes();
  ok(after.top >= two.bottom && after.height < before.height && Math.abs(after.bottom - before.bottom) < 1,
    'события — ниже и короче, низ на месте');
  ok(w.document.querySelector('#twin .who').textContent.includes('Боря'), 'во второй — следующий');
  ok(text(w, 'pick-next').includes('Вика') && !w.document.querySelector('#twin .next').textContent, 'очередь — в первой');
  eq(game.feed('Боря', '1', { login: 'боря' }), 'skill');
  await until(() => element(w, 'twin').hidden, 'очередь меньше — вторая панель ушла');
  frame.remove();
});

test('страницы: камень навыка — окно выбора по центру, игрок пишет цифру, навык в профиле', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  const anya = game.members.get('аня');
  anya.cls = 'earth';
  anya.skills = ['geo'];
  const slot = { id: 97, login: 'аня', outcome: { kind: 'stone' }, phase: 'spin', left: 0 };
  game.slots[0] = slot;
  game._apply(slot);
  await until(() => !element(w, 'pick').hidden, 'выбор на экране');
  ok(element(w, 'side').contains(element(w, 'pick')), 'выбор — справа, а не поверх карты');
  const top = w.document.querySelector('.side .upper').getBoundingClientRect(), pick = element(w, 'pick').getBoundingClientRect();
  ok(pick.top >= top.top - 1 && pick.bottom <= element(w, 'notes').getBoundingClientRect().top, 'поверх эффектов, события открыты');
  const desc = w.document.querySelector('#pick-options .desc'), shown = desc.textContent, long = [];
  for (const cls of CLASSES) {
    for (const skill of cls.styles.concat(cls.upgrades, cls.abilities)) {
      desc.textContent = skill.brief[0].toUpperCase() + skill.brief.slice(1);
      if (desc.scrollWidth > desc.clientWidth + 1) long.push(cls.name + ': ' + skill.name);
    }
  }
  desc.textContent = shown;
  eq(long, [], 'описание каждого навыка влезает целиком');
  ok(w.document.querySelector('#pick-options li').scrollWidth <= w.document.querySelector('#pick-options li').clientWidth + 1,
    'строка навыка влезает');
  const options = w.document.querySelectorAll('#pick-options li');
  eq(options.length, game.optionsOf(game.choice).length, 'все навыки набора, взятые — на своих местах');
  ok(text(w, 'pick-who').includes('Аня'));
  eq(text(w, 'pick-title'), '', 'без надписи «Камень навыка»');
  for (const name of ['Боря', 'Вика', 'Гоша', 'Даша']) {
    join(game, name);
    const login = name.toLowerCase();
    game.members.get(login).cls = 'earth';
    game.choices.push({ id: 900 + game.choices.length, kind: 'stone', login, cls: 'earth', left: 30, span: 30 });
  }
  await until(() => w.document.querySelector('#pick-next .names'), 'очередь');
  eq([w.document.querySelector('#pick-next .names').textContent, w.document.querySelector('#pick-next .more').textContent],
    ['Боря, Вика', 'и ещё 2'], 'двое по нику, остальные числом');
  const head = w.document.querySelector('#pick h3').getBoundingClientRect();
  ok(element(w, 'pick-next').getBoundingClientRect().left - head.left < 2, '«Дальше» — с начала строки');
  const more = w.document.querySelector('#pick-next .more').getBoundingClientRect();
  ok(more.width > 0 && more.right <= element(w, 'pick-clock').getBoundingClientRect().left, '«и ещё» видно целиком');
  game.choices.splice(1);
  await until(() => text(w, 'pick-next') === '', 'очередь пуста');
  ok(/^\d+ с$/.test(text(w, 'pick-clock')), 'секунды до конца выбора: ' + text(w, 'pick-clock'));
  no(text(w, 'status') === 'Выбор навыка', 'игра идёт — в строке состояния волна');
  const skill = game.optionsOf(game.choice)[1].skill, name = skill.name;
  ok(options[1].textContent.startsWith('2' + name));
  eq(options[1].querySelector('.desc').textContent, skill.brief[0].toUpperCase() + skill.brief.slice(1),
    'короткое описание с большой буквы');
  ok(skill.brief.length < skill.text.length, 'короче полного');
  eq(game.feed('Аня', '2', { login: 'аня' }), 'skill');
  await until(() => element(w, 'pick').hidden, 'выбор закрылся');
  await until(() => text(w, 'notes').includes(name), 'плашка «Новый навык» — между эффектами и профилями');
  game.feed('Аня', 'профиль', { login: 'аня' });
  await until(() => w.document.querySelector('#cards .profile .skill-count'), 'счёт навыков в профиле');
  ok(w.document.querySelector('#cards .profile .skill-count').textContent.startsWith('1/'), 'в окошке — взято/доступно');
  ok(w.document.querySelector('#cards .profile .skill-count img'), 'со значком камня');
  game.feed('Аня', 'навыки', { login: 'аня' });
  await until(() => !element(w, 'pick').hidden && text(w, 'pick-title') === 'Навыки игрока', 'панель «Навыки игрока»');
  ok(text(w, 'pick-options').includes(name), 'выбранный навык — с подробным описанием');
  frame.remove();
});

test('страницы: спящий в отряде — ник серый, вместо монет «Zzz»', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  join(game, 'Боря');
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  game._sleep(game.members.get('боря'));
  await until(() => w.document.querySelector('#players li.asleep'), 'спящий в списке');
  const row = w.document.querySelector('#players li.asleep');
  ok(row.textContent.includes('Боря') && row.textContent.includes('Zzz'));
  no(row.querySelector('.weapon-icon') || row.querySelector('.coins'), 'без метки оружия и монет');
  game.feed('Боря', 'гача', { login: 'боря' });
  await until(() => !w.document.querySelector('#players li.asleep'), 'проснулся');
  frame.remove();
});

test('страницы: частица бога не мелькает в гаче у того, у кого она уже есть', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, { game, view } = w.chatoborona;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  const anya = game.members.get('аня'), relic = prizeUrl('particle', '#ff2e4d');
  const shown = (from) => {
    let count = 0;
    for (let id = from; id < from + 30; id++) {
      const { box } = view._slotView(0, { id, login: 'аня', outcome: { kind: 'handful' } }, game);
      count += Array.from(box.querySelectorAll('.strip img')).filter((img) => img.src === relic).length;
    }
    return count;
  };
  ok(shown(9000) > 0, 'без частицы — мелькает');
  anya.particle = true;
  eq(shown(9100), 0);
  frame.remove();
});

test('страницы: в отряде больше двадцати — эффекты атак только у лучшего по урону в каждом классе', async () => {
  const { CROWD, leadersOf } = await import('../../site/reborn/js/draw.js');
  const tower = (id, damage) => ({ cls: { id }, run: { damage } });
  const squad = Array.from({ length: CROWD }, (_, i) => tower(i % 2 ? 'pyro' : 'sniper', i));
  eq(leadersOf(squad), null, 'двадцать — видны все');
  squad.push(tower('priest', 0));
  const best = leadersOf(squad);
  eq(best.size, 3);
  ok([18, 19, 20].every((i) => best.has(squad[i])));
});

test('страницы: страницы отряда из одних спящих не показываются', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  for (let i = 0; i < 80; i++) join(game, 'Игрок' + i);
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  const awake = Array.from(game.members.values()).slice(0, 3);
  for (const m of game.members.values()) if (!awake.includes(m)) game._sleep(m);
  await until(() => w.document.querySelectorAll('#players li.asleep').length, 'спящие в списке');
  no(w.document.querySelector('#players .pages'), 'листать нечего: дальше одни спящие');
  for (const m of awake) ok(w.document.querySelector('#players').textContent.includes(m.name), m.name);
  frame.remove();
});

test('страницы: дракон перелетает на клетку — поле рисуется дальше без ошибок', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game, scene = w.chatoborona.view.scene;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  game.members.get('аня').cls = 'pyro';
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  const m = game.members.get('аня');
  m.skills = ['dragon', 'flight'];
  game._refresh(m);
  const t = m.tower, battle = game.battle;
  const errors = [];
  w.addEventListener('error', (e) => errors.push(String(e.message)));
  t.pull = { fx: t.cx - 3, fy: t.cy, start: battle.time, end: battle.time + 2, fly: true };
  const clock = scene.clock;
  await until(() => scene.clock > clock + 0.5, 'кадры идут');
  eq(errors, [], 'без ошибок отрисовки');
  frame.remove();
});

test('страницы: Реборн — своё хранилище и метка «альфа» на странице и в оверлее', async () => {
  fresh();
  const page = await open('index.html', (w) => w.document.getElementById('play'));
  const pw = page.contentWindow;
  await until(() => pw.document.getElementById('news').open, 'при открытии — плашка о ранней альфе');
  ok(pw.document.getElementById('news').textContent.includes('не сбалансирована'));
  ok(pw.document.getElementById('news').textContent.includes('Готовы основные классы'));
  ok(pw.document.getElementById('news').textContent.includes('новой системой карт'));
  ok(pw.document.getElementById('news').textContent.includes('Реролл по-новому'));
  const hot = pw.document.querySelector('#news .hot');
  ok(hot.textContent.includes('кнопка «Гайд»') && hot.querySelector('a').getAttribute('href') === 'guide/', 'новость о гайде');
  eq(pw.getComputedStyle(hot).color, 'rgb(255, 90, 90)', 'красным');
  ok(pw.document.getElementById('settings').contains(pw.document.getElementById('reset')), 'сброс — в настройках');
  no(pw.document.querySelector('.top').contains(pw.document.getElementById('reset')), 'а не в шапке');
  ok(pw.document.querySelector('.edition .alpha').textContent === 'Альфа');
  ok(pw.document.querySelector('.alpha-note').textContent.includes('в разработке'));
  ok(pw.getComputedStyle(pw.document.querySelector('.alpha-note')).color === 'rgb(255, 90, 90)', 'красным');
  page.remove();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  ok(text(w, 'card').includes('Реборн'));
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  game.restart();
  await until(() => localStorage.getItem('reborn.players._'), 'счёт — под своим ключом');
  no(Object.keys(localStorage).some((key) => key.startsWith('chatoborona.players')), 'чужие ключи не трогает');
  frame.remove();
  fresh();
});

test('страницы: ускорение — заметная плашка «×2», «×3» в шапке; без ускорения её нет', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  await wait(300);
  ok(element(w, 'speed').hidden, 'без ускорения плашки нет');
  game.feed('Мод', 'ускорить', { login: 'мод', mod: true });
  await until(() => !element(w, 'speed').hidden && text(w, 'speed') === '×2', 'плашка ×2');
  game.feed('Мод', 'ускорить', { login: 'мод', mod: true });
  await until(() => text(w, 'speed') === '×3' && element(w, 'speed').classList.contains('x3'), 'плашка ×3');
  no(text(w, 'status').includes('×'), 'в строке состояния не повторяется');
  const view = w.chatoborona.view, real = view.clock, field = view.scene.clock;
  await wait(600);
  const ratio = (view.scene.clock - field) / (view.clock - real);
  ok(Math.abs(ratio - 3) < 0.01, 'на ×3 поле — снаряды, взрывы, движение — идёт втрое быстрее, вровень с боем: ' + ratio);
  game.next();
  await until(() => game.state === 'placing' && view.scene.battle === game.battle, 'расстановка на поле');
  view.scene.say('проверка', '#ffffff');
  const banner = view.scene.effects.find((e) => e.kind === 'banner'), shown = view.clock;
  await wait(400);
  ok(Math.abs(banner.t - (view.clock - shown)) < 0.05, 'надписи на поле висят в обычном времени');
  game.feed('Мод', 'замедлить', { login: 'мод', mod: true });
  game.feed('Мод', 'замедлить', { login: 'мод', mod: true });
  await until(() => element(w, 'speed').hidden, 'скорость обычная — плашка пропала');
  frame.remove();
});

test('страницы: божественное оружие — плашка в столбце профилей, не по центру поля; частица в профиле', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'higashi_vo');
  join(game, 'Renozis');
  join(game, 'sulffur_');
  join(game, 'Seruka');
  join(game, 'noika__');
  join(game, 'Аня');
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  const anya = game.members.get('аня');
  anya.weapon = makeWeapon(Math.random, anya.cls, RARITIES[RARITIES.length - 1]);
  anya.weapon.plus = 28;
  anya.coins = 200;
  anya.particle = true;
  game.feed('Аня', 'улучшить', { login: 'аня' });
  await until(() => w.document.querySelector('#notes .log.upgrade'), 'прокачка оружия — в истории');
  ok(w.document.querySelector('#notes .log.upgrade').textContent.endsWith('оружие +1 (+29)'), 'на сколько улучшено и в скобках — сколько стало');
  game.feed('Аня', 'улучшить', { login: 'аня' });
  await until(() => w.document.querySelector('#notes .log.divine'), 'строка в «Событиях», между эффектами и профилями');
  const note = w.document.querySelector('#notes .log.divine');
  ok(note.textContent.includes('божественное оружие') && note.textContent.includes('Аня'), note.textContent);
  ok(w.document.querySelector('#notes .log.upgrade'), 'прокачка до этого — тоже осталась');
  const anna = game.members.get('аня');
  Object.assign(anna, { cls: 'earth', skills: ['geo'] });
  for (const id of [901, 902]) game.choices.push({ id, login: 'аня', cls: 'earth', left: 30, span: 30 });
  game.feed('Аня', 'выбор 1 2', { login: 'аня' });
  await until(() => w.document.querySelectorAll('#notes .log.skill').length === 2, 'два навыка одной командой — две строки');
  ok(element(w, 'cheer').hidden, 'посреди поля ничего');
  game.feed('Аня', 'профиль', { login: 'аня' });
  await until(() => w.document.querySelector('#cards .profile'), 'профиль');
  await until(() => !w.document.querySelector('#cards .profile .relic').hidden, 'частица слева от монет');
  eq(w.document.querySelector('#cards .weapon-icon').dataset.rarity, 'divine', 'в профиле — меч цвета редкости');
  no(text(w, 'cards').includes('Оружие'));
  await until(() => w.document.querySelector('#players .snow'), 'снежный ник higashi_vo');
  await until(() => w.document.querySelector('#players .glare'), 'ник Renozis с бликом');
  eq(w.getComputedStyle(w.document.querySelector('#players .glare')).animationName, 'glare');
  await until(() => w.document.querySelector('#players .gem'), 'ник sulffur_ с переливами');
  eq(w.getComputedStyle(w.document.querySelector('#players .gem')).animationName, 'gem');
  await until(() => w.document.querySelector('#players .sakura'), 'ник Seruka с розовыми переливами');
  eq(w.getComputedStyle(w.document.querySelector('#players .sakura')).animationName, 'sakura');
  await until(() => w.document.querySelector('#players .lime'), 'ник noika__ с волной света');
  eq(w.getComputedStyle(w.document.querySelector('#players .lime')).animationName, 'lime');
  frame.remove();
});

test('страницы: в карточке игрока — убийства, помощь и мощь, статов нет', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  game.next();
  await until(() => game.state === 'wave', 'волна');
  const anya = game.members.get('аня');
  anya.tower.run.kills = 4;
  anya.tower.run.assists = 7;
  game.feed('Аня', 'профиль', { login: 'аня' });
  await until(() => w.document.querySelector('#cards .profile .kind .power'), 'строка класса и мощи');
  const card = w.document.querySelector('#cards .profile');
  const marks = () => Array.from(card.querySelectorAll('.marks .mark')).map((mark) => mark.textContent);
  await until(() => marks().includes(String(anya.tower.run.kills)) && marks().includes(String(anya.tower.run.assists)),
    'убийства и помощь');
  eq(card.querySelectorAll('.marks .mark').length, 3, 'урон, добивания, помощь');
  ok(!card.querySelector('.top').textContent.includes('ур. ') && card.querySelector('.top .mark'), 'клетка у ника, уровня нет');
  ok(card.querySelector('.kind').textContent.startsWith(anya.cls === 'pyro' ? 'Маг огня' : ''), 'класс');
  eq(card.querySelector('.gear-line').textContent, '', 'вместо слова «Оружие» — меч');
  ok(card.querySelector('.gear-line .weapon-icon'));
  const might = () => card.querySelector('.kind .power').textContent;
  const kin = 1 + game.battle._kin(anya.tower);
  eq(might(), 'мощь ' + Math.round(100 * kin), 'белое оружие без улучшений — мощь 100 (с бонусом карты)');
  ok(card.querySelector('.kind .power img.might-icon'), 'со значком мощи');
  no(/КШ|КУ|скор \d|ловкост|интеллект|мастерств/.test(card.textContent), 'статов в карточке нет');
  game.battle.setMods(anya.tower, Object.assign({}, anya.tower.mods, { power: 40 }));
  await until(() => might() === 'мощь ' + Math.round(140 * kin), 'мощь обновилась');
  anya.tower.might = 167.4;
  await until(() => might() === 'мощь 167', 'мощь с бонусом карты — целым числом');
  game.run.effects = [{ kind: 'blessing', id: 'mire' }, { kind: 'curse', id: 'fog' }, { kind: 'blessing', id: 'mire' }];
  const mire = () => Array.from(w.document.querySelectorAll('#effects .effect')).filter((row) => row.textContent.includes('Трясина'));
  await until(() => mire().length === 1 && mire()[0].textContent.includes('мобы на 20% медленнее'),
    'две трясины — одна строка, замедление вдвое');
  ok(Array.from(w.document.querySelectorAll('#effects .effect')).some((row) => row.textContent.includes('всем −0,5 дальности')),
    'одиночный эффект как был');
  anya.tower.run.kills = 9;
  await until(() => marks().includes(String(anya.tower.run.kills)) && anya.tower.run.kills >= 9, 'счёт идёт');
  frame.remove();
});

test('страницы: «навыки» — панель «Навыки игрока»; не влезает — плавно листается вверх-вниз', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5&webcam=vtuber');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  game.members.get('аня').cls = 'sorceress';
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  const anya = game.members.get('аня');
  anya.skills = ['enchantress', 'arcaneControl', 'elements', 'arcaneRain', 'focusBeam', 'catalyst', 'unbind',
    'circle'];
  game._refresh(anya);
  game.feed('Аня', 'навыки', { login: 'аня' });
  await until(() => !element(w, 'pick').hidden && element(w, 'pick').classList.contains('skills'), 'панель навыков');
  eq(w.document.querySelectorAll('#pick-options li').length, 7, 'все навыки, кроме стиля');
  const list = element(w, 'pick-options');
  ok(list.offsetHeight > element(w, 'pick-window').clientHeight, 'целиком не влезает');
  await until(() => {
    if (element(w, 'pick').hidden) game.feed('Аня', 'навыки', { login: 'аня' });
    return /translateY\(-[1-9]/.test(list.style.transform);
  }, 'листается', 20000);
  game.feed('Аня', 'профиль', { login: 'аня' });
  await until(() => w.document.querySelector('#cards .profile .skill-count'), 'в профиле — только счёт');
  ok(/^7\/\d+$/.test(w.document.querySelector('#cards .profile .skill-count').textContent), 'камень подкласса не считается: 7/N');
  frame.remove();
});
test('страницы: игроков больше, чем помещается в «Отряде», — список листается страницами по кругу', async () => {
  fresh();
  const frame = await overlay('lobby=60');
  const w = frame.contentWindow, game = w.chatoborona.game, view = w.chatoborona.view;
  await until(() => game.state === 'lobby', 'набор');
  for (let i = 0; i < 70; i++) join(game, 'Игрок' + i);
  await until(() => w.document.querySelector('#players.paged .pages'), 'список листается');
  const page = () => Array.from(w.document.querySelectorAll('#players .page:first-child li')).map((li) => li.textContent);
  const first = page(), seen = new Set(first);
  ok(first.length > 0 && first.length < 70, 'на странице часть отряда: ' + first.length);
  for (let turn = 0; turn < 12 && seen.size < 70; turn++) {
    const before = page()[0];
    view.clock += 5.7;
    await until(() => page()[0] !== before, 'следующая страница');
    for (const name of page()) seen.add(name);
  }
  eq(seen.size, 70, 'по кругу видно всех');
  const cycle = 5.6, shown = view._roster.page;
  view.clock = (Math.floor(view.clock / cycle) + 1) * cycle + 0.01;
  view._slidePlayers();
  eq(view._roster.page, shown, 'список ещё не пересобран');
  const offset = parseFloat(w.document.querySelector('#players .pages').style.transform.replace('translateY(', ''));
  ok(Math.abs(offset + view._roster.height) < 0.1, 'пока не пересобран — видна уже новая страница, а не прошлая: ' + offset);
  frame.remove();
});

test('страницы: подкласс выпал во время замаха — оверлей рисует дальше, без ошибок', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game, view = w.chatoborona.view;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  game.members.get('аня').cls = 'frost';
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  const anya = game.members.get('аня');
  view.scene._pose(anya.tower).act = { frame: 'flick', until: view.scene.clock + 60 };
  anya.skills = ['kraken'];
  game._refresh(anya);
  view.frame(game, 0.016);
  const drawn = view.scene.clock;
  await until(() => view.scene.clock > drawn + 0.2, 'кадры идут');
  eq(view.scene._pose(anya.tower).look, 'frost-kraken', 'кадра замаха у кракена нет — обычный вид');
  frame.remove();
});

test('страницы: ник того, кто выбирает навык, на карте красный и крупнее; особые ники на карте — как у всех', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game, scene = w.chatoborona.view.scene;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  game.feed('Sumaizu', 'привет', { login: 'sumaizu' });
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  const anya = game.members.get('аня').tower, star = game.members.get('sumaizu').tower;
  const plain = scene._nameLabel(anya, ''), pick = scene._nameLabel(anya, 'pick');
  ok(pick.height > plain.height && pick.width > plain.width, 'выбирающий — крупнее');
  const red = (image) => {
    const data = image.getContext('2d').getImageData(0, 0, image.width, image.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] < 110 && data[i + 2] < 130) count++;
    return count;
  };
  ok(red(pick) > red(plain) * 3, 'и красный');
  const colors = (image) => {
    const data = image.getContext('2d').getImageData(0, 0, image.width, image.height).data, seen = new Set();
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) seen.add((data[i] >> 5) + ',' + (data[i + 1] >> 5) + ',' + (data[i + 2] >> 5));
    return seen.size;
  };
  ok(Math.abs(colors(scene._nameLabel(star, '')) - colors(plain)) <= 3, 'ник автора на карте — обычным цветом');
  frame.remove();
});

test('страницы: ядерный взрыв трясёт карту, но не затемняет её', async () => {
  fresh();
  const frame = await overlay('embed=1');
  const w = frame.contentWindow;
  await until(() => !element(w, 'stage').hidden, 'пример');
  w.chatoborona.view._battleEvent({ kind: 'nuke' });
  ok(element(w, 'board').classList.contains('shake'), 'тряска');
  no(w.document.getElementById('blackout'), 'затемнения нет');
  frame.remove();
});

test('профили: с вебкой помещаются две карточки сразу, даже с парагоном, частицей и божественным оружием', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=60&webcam=cam');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  const names = ['Аня', 'Боря', 'Вика'];
  for (const name of names) join(game, name);
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  for (const name of names) {
    const member = game.members.get(name.toLowerCase());
    Object.assign(member, { paragon: 12, particle: true,
      weapon: ascend(makeWeapon(Math.random, member.cls, RARITIES[RARITIES.length - 1])) });
    game.feed(name, 'профиль', { login: name.toLowerCase() });
  }
  await until(() => w.document.querySelectorAll('#cards .profile').length === 2, 'две карточки');
  eq([game.cardRoom, game.cards.length], [2, 1], 'третья ждёт');
  const cards = [...w.document.querySelectorAll('#cards .profile')];
  ok(cards[0].offsetHeight + cards[1].offsetHeight + 6 <= element(w, 'cards').clientHeight, 'обе целиком');
});

test('страницы: парагон — Диабло пал — церемония, потом победа; у ника лицо Диабло с номером', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  game.next();
  await until(() => game.state === 'placing', 'расстановка');
  const anya = game.members.get('аня');
  anya.particle = true;
  anya.weapon = ascend(makeWeapon(Math.random, anya.cls, RARITIES[RARITIES.length - 1]));
  game.next();
  await until(() => game.state === 'wave', 'волна');
  game.wave = 100;
  Object.assign(game.battle, { spawns: [], mobs: [] });
  const devil = game.battle._spawn({ type: 'boss', kind: DIABLO, hp: 100 }, 3);
  while (!devil.dead) game.battle._hurt(devil, 1e9, anya.tower);
  game.battle.births = [];
  await until(() => game.state === 'ascend', 'церемония');
  await until(() => !element(w, 'ascend').hidden, 'церемония на экране');
  ok(text(w, 'ascend').includes('Парагон 1'));
  ok(element(w, 'over').hidden, 'победа — потом');
  await until(() => w.document.querySelector('#players .paragon'), 'лицо Диабло в отряде');
  eq(w.document.querySelector('#players .paragon b').textContent, '1');
  ok(w.document.querySelector('#players .paragon img').src.endsWith('images/diablo.webp'));
  no(/ур\. /.test(text(w, 'players')), 'уровней нет');
  game.next();
  await until(() => game.state === 'summit', 'победа');
  await until(() => element(w, 'ascend').hidden, 'церемония убрана');
  frame.remove();
  fresh();
});

test('страницы: в отряде перед монетами — меч цвета редкости оружия', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  join(game, 'Аня');
  const icon = () => w.document.querySelector('#players .weapon-icon');
  await until(icon, 'Аня в отряде');
  eq(icon().dataset.rarity, 'plain');
  ok(icon().nextElementSibling.classList.contains('coins'), 'сразу перед монетами');
  const plain = icon().src;
  const anya = game.members.get('аня');
  anya.weapon = makeWeapon(Math.random, anya.cls, RARITIES.find((rarity) => rarity.id === 'legendary'));
  await until(() => icon().dataset.rarity === 'legendary', 'легендарное оружие');
  ok(icon().src !== plain, 'меч другого цвета');
  const coin = () => w.document.querySelector('#players .coin').src;
  eq(coin(), coinUrl(), 'монетка золотая');
  anya.particle = true;
  await until(() => coin() === coinUrl(true), 'с частицей бога — красная');
  game.feed('Аня', 'профиль', { login: 'аня' });
  await until(() => w.document.querySelector('#cards .coin') && w.document.querySelector('#cards .coin').src === coinUrl(true), 'и в профиле');
  anya.particle = false;
  await until(() => coin() === coinUrl() && w.document.querySelector('#cards .coin').src === coinUrl(), 'сгорела — снова золотая');
  frame.remove();
});

test('страницы: !чатоборона в оверлее — правила в два столбика на паузе, «!чатоборона-пауза» — дальше', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  game.feed('Мод', '!чатоборона', { login: 'мод', mod: true });
  await until(() => !element(w, 'rules-board').hidden, 'правила на экране');
  ok(text(w, 'rules-board').includes('!пауза') && text(w, 'rules-board').includes('Команды для зрителей'));
  no(text(w, 'rules-board').includes('[object'), 'в тексте нет «[object Object]»');
  ok(element(w, 'pause').hidden, 'вместо обычного экрана паузы');
  eq(w.getComputedStyle(element(w, 'rules-text')).columnCount, '2');
  game.feed('Мод', '!чатоборона-пауза', { login: 'мод', mod: true });
  await until(() => element(w, 'rules-board').hidden, 'правила убраны');
  no(game.paused);
  frame.remove();
});

test('страницы: в наборе две страницы — карты и классы; проходят ровно за набор', async () => {
  eq(PAGES.map((page) => page.id), ['maps', 'classes']);
  const cycle = PAGES.reduce((sum, page) => sum + page.time, 0);
  eq(DEFAULTS.lobby % cycle, 0, 'страницы кончаются вместе с набором');
  fresh();
  const frame = await overlay('lobby=180');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby', 'набор');
  await until(() => w.document.querySelectorAll('#lobby-tabs span').length === 2, 'две вкладки');
  await until(() => w.document.querySelectorAll('#map-list li').length === 12, 'двенадцать карт');
  ok(!element(w, 'lobby-maps').hidden && text(w, 'lobby-maps').includes('номер карты'), 'сначала — карты');
  ok(text(w, 'map-list').includes('11') && text(w, 'map-list').includes('Море'), 'под номерами');
  eq(w.document.querySelectorAll('#map-list li.shut').length, 7, 'закрытые — красным');
  for (const open of [0, 1, 4, 5, 10]) no(w.document.querySelectorAll('#map-list li')[open].classList.contains('shut'), 'Луг, Вулкан, Пустыня, Кладбище и Море открыты');
  join(game, 'Аня');
  game.left = game.s.lobby - PAGES[0].time - 1;
  await until(() => !element(w, 'lobby-classes').hidden && element(w, 'lobby-maps').hidden, 'классы');
  ok(text(w, 'legend').includes(CLASSES.find((cls) => cls.id === game.members.get('аня').cls).name), 'класс Ани');
  frame.remove();
});

test('страницы: поражение — экран итогов и рекорд', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby');
  join(game, 'Аня');
  game.next();
  game.step(0.1);
  game.next();
  game.step(0.1);
  for (let i = 0; i < 60 * 60 * 20 && game.state !== 'over'; i++) game.step(0.05);
  eq(game.state, 'over');
  await until(() => !element(w, 'over').hidden, 'итоги');
  ok(text(w, 'passed').includes('Пройдено волн'));
  ok(game.profiles.best.waves >= 0);
  game.pause();
  await until(() => !element(w, 'pause').hidden, 'пауза');
  ok(text(w, 'pause-record').includes('Рекорд') || text(w, 'pause-record').includes('рекорд'));
  frame.remove();
});

test('страницы: в таблицах паузы и итогов — герой каждого игрока', async () => {
  fresh();
  const frame = await overlay('lobby=10&first_wave=5');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby');
  join(game, 'Аня');
  game.next();
  game.step(0.1);
  await until(() => game.members.get('аня').tower, 'башня');
  const ann = game.members.get('аня');
  Object.assign(ann.tower.run, { damage: 500, kills: 3, assists: 1 });
  game.pause();
  await until(() => w.document.querySelector('#pause-damage li .face'), 'герой на паузе');
  const face = w.document.querySelector('#pause-damage li .face');
  ok(face.nextElementSibling.textContent.includes('Аня'), 'перед ником');
  ok(face.src.startsWith('data:image'));
  game.pause();
  game._over();
  await until(() => w.document.querySelector('#over-kills li .face'), 'герой в итогах');
  ok(game.results.rows[0].skin, 'вид героя запомнен');
  frame.remove();
});

test('страницы: источник скрыли — пауза, показали — та же игра', async () => {
  fresh();
  const frame = await overlay('lobby=60');
  const w = frame.contentWindow, game = w.chatoborona.game;
  await until(() => game.state === 'lobby');
  const show = (visible) => w.dispatchEvent(new w.CustomEvent('obsSourceVisibleChanged', { detail: { visible } }));
  show(false);
  ok(game.paused);
  await until(() => !element(w, 'pause').hidden, 'экран паузы');
  show(true);
  no(game.paused);
  eq(game.state, 'lobby');
  frame.remove();
});

test('страницы: гайд — коротко, механики и каждый класс со всеми стилями и навыками', async () => {
  const frame = await open('guide/', (w) => w.document.querySelectorAll('.class').length);
  const w = frame.contentWindow, page = w.document.body.textContent;
  no(page.includes('[object'), 'в тексте нет «[object …]»');
  for (const id of ['start', 'commands', 'coins', 'stones', 'elements', 'mobs', 'maps', 'classes']) {
    ok(element(w, id), 'раздел ' + id);
    ok(w.document.querySelector('#toc a[href="#' + id + '"]'), 'в оглавлении ' + id);
  }
  eq(w.document.querySelectorAll('.class').length, CLASSES.length);
  for (const cls of CLASSES) {
    const box = element(w, 'class-' + cls.id);
    ok(box && box.textContent.includes(cls.name), cls.name);
    for (const skill of cls.styles.concat(cls.upgrades, cls.abilities)) {
      ok(box.textContent.includes(skill.name), cls.name + ': ' + skill.name);
    }
  }
  for (const cls of CLASSES) {
    const box = element(w, 'class-' + cls.id), numbered = new Map();
    for (const item of box.querySelectorAll('.skill')) {
      numbered.set(item.querySelector('b').textContent, Number(item.querySelector('.num').textContent));
    }
    cls.styles.forEach((style, i) => {
      ok(Array.from(box.querySelectorAll('.style h4')).some((head) => head.textContent === (i + 1) + style.name),
        cls.name + ': стиль ' + style.name + ' под номером ' + (i + 1));
      choiceOf(cls.id, [style.id]).forEach((option, at) => {
        const shown = Array.from(box.querySelectorAll('.skill')).some((item) => item.querySelector('b').textContent
          === option.skill.name && Number(item.querySelector('.num').textContent) === at + 1);
        ok(shown, cls.name + ', ' + style.name + ': «' + option.skill.name + '» под номером ' + (at + 1));
      });
    });
  }
  eq(w.document.querySelectorAll('#maps .map').length, 12);
  ok(text(w, 'commands').includes('1 … ') && !text(w, 'commands').includes('1 … 0'), 'число навыков на выбор');
  ok(Array.from(w.document.querySelectorAll('.guide img')).every((img) => img.src.startsWith('data:image/png')
    && img.src.length > 200), 'у каждого героя и моба есть картинка');
  eq(w.document.documentElement.scrollWidth, w.innerWidth, 'без прокрутки вбок');
  frame.remove();
});

test('страницы: главная — без канала просит канал, с каналом играет, сброс в два нажатия', async () => {
  fresh();
  const frame = await open('index.html', (w) => w.document.getElementById('game')
    && w.document.getElementById('game').contentWindow.chatoborona);
  const w = frame.contentWindow, inner = element(w, 'game').contentWindow, api = inner.chatoborona;
  const home = w.document.querySelector('.top .logo');
  eq([home.getAttribute('href'), home.target, home.querySelector('img').alt],
    ['https://gamesonstream.ru/', '', 'Games on Stream']);
  ok(home.querySelector('img').naturalWidth > 0, 'логотип загрузился');
  no(element(w, 'rules').open, 'правила сами не открываются');
  element(w, 'open-rules').click();
  ok(text(w, 'rules').includes('Ссылка для OBS') && text(w, 'rules').includes('!пауза'));
  no(text(w, 'rules').includes('[object'), 'в тексте нет «[object Object]»');
  ok(text(w, 'rules').includes('написать !дальше — ещё сто волн'));
  eq(element(w, 'open-guide').getAttribute('href'), 'guide/', 'кнопка «Гайд»');
  element(w, 'rules-close').click();
  no(element(w, 'rules').open, 'кнопка «Закрыть» закрывает');
  w.document.getElementById('rules').showModal();
  element(w, 'rules-x').click();
  no(element(w, 'rules').open, 'и крестик тоже');
  element(w, 'open-rules').click();
  ok(element(w, 'rules').open, 'кнопка «Правила» открывает снова');
  element(w, 'rules-close').click();
  await until(() => !element(w, 'play').disabled, 'кнопка Начать');
  element(w, 'play').click();
  ok(text(w, 'status').includes('канал'));
  no(api.live);
  element(w, 's-channel').value = 'some_channel';
  element(w, 'play').click();
  ok(api.live);
  eq(api.game.state, 'lobby');
  ok(element(w, 'example-note').hidden);
  api.game.profiles.data.set('аня', { name: 'Аня', xp: 500, kills: 1, assists: 1 });
  element(w, 'reset').click();
  eq(text(w, 'reset'), 'Точно?');
  ok(api.game.profiles.size > 0);
  element(w, 'reset').click();
  eq(api.game.profiles.size, 0);
  element(w, 'toggle-settings').click();
  const lobby = element(w, 's-lobby');
  lobby.value = '45';
  lobby.dispatchEvent(new w.Event('input', { bubbles: true }));
  await until(() => api.game.s.lobby === 45, 'настройка дошла до игры');
  ok(element(w, 'link').value.includes('lobby=45'));
  element(w, 'play').click();
  no(api.live);
  frame.remove();
});

test('море: вода, мостки и корабли на выходах рисуются в разрешении экрана', () => {
  const battle = new Battle(makeMap(seeded(3), 'sea'), { random: seeded(4), tempo: 1 }), k = 2;
  const layer = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.round((EDGE * 2 + CELL * SIZE) * k);
    const g = canvas.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    return { canvas, g };
  };
  const ground = layer(), roof = layer();
  paintGround(ground.g, battle);
  paintRoof(roof.g, battle);
  const pixel = ({ g }, x, y) => Array.from(g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data);
  const far = battle.tiles.findIndex((tile, cell) => tile === 'lake' && [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => {
    const x = cell % SIZE + dx, y = Math.floor(cell / SIZE) + dy;
    return x < 0 || y < 0 || x >= SIZE || y >= SIZE || battle.tiles[y * SIZE + x] === 'lake';
  })));
  ok(far >= 0, 'есть открытая вода');
  const [r, g, b] = pixel(ground, EDGE + (far % SIZE + 0.5) * CELL, EDGE + (Math.floor(far / SIZE) + 0.5) * CELL);
  ok(b > r + 40 && b > g, 'вода синяя');
  eq(seaRelief(ground.g, battle).high.width, CELL * SIZE * k, 'скалы — в разрешении экрана');
  const spawns = mouthsOf(battle).filter((mouth) => mouth.spawn);
  ok(spawns.length >= 1, 'выход есть');
  for (const mouth of spawns) {
    const back = [mouth.x - Math.cos(mouth.angle) * CELL * 1.4, mouth.y - Math.sin(mouth.angle) * CELL * 1.4];
    const hull = pixel(roof, back[0], back[1]);
    ok(hull[3] > 200 && hull[0] > hull[2], 'над выходом — деревянный корабль');
  }
});

test('Луг: трава, тропы, вода и пещеры рисуются в разрешении экрана', () => {
  const random = seeded(11);
  let map = makeMap(random, 'grass');
  while (!map.tiles.includes('river')) map = makeMap(random, 'grass');
  const battle = new Battle(map, { random: seeded(4), tempo: 1 }), k = 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round((EDGE * 2 + CELL * SIZE) * k);
  const g = canvas.getContext('2d');
  g.setTransform(k, 0, 0, k, 0, 0);
  paintGround(g, battle);
  const pixel = (x, y) => Array.from(g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data);
  const centre = (cell) => pixel(EDGE + (cell % SIZE + 0.5) * CELL, EDGE + (Math.floor(cell / SIZE) + 0.5) * CELL);
  const road = new Set(battle.road.map(([x, y]) => y * SIZE + x));
  const grass = battle.tiles.findIndex((tile, cell) => !tile && !road.has(cell)
    && [-1, 0, 1].every((d) => !road.has(cell + d) && !road.has(cell + d * SIZE)));
  const [gr, gg, gb] = centre(grass);
  ok(gg > gr + 15 && gg > gb + 15, 'трава зелёная: ' + [gr, gg, gb]);
  const [x0, y0] = battle.path[Math.floor(battle.path.length / 2)], soil = [];
  for (const shift of [-7, -5, 5, 7]) {
    for (const [dx, dy] of [[shift, 0], [0, shift]]) soil.push(pixel(EDGE + (x0 + 0.5) * CELL + dx, EDGE + (y0 + 0.5) * CELL + dy));
  }
  const [dr, dg, db] = soil.sort((a, b) => (b[0] - b[1]) - (a[0] - a[1]))[0];
  ok(dr > dg && dr > db + 25, 'тропа — земля: ' + [dr, dg, db]);
  const water = battle.tiles.findIndex((tile) => tile === 'river');
  ok(water >= 0, 'есть река');
  const [wr, wg, wb] = centre(water);
  ok(wb > wr + 40, 'вода синяя: ' + [wr, wg, wb]);
  const caves = meadowRelief(g, battle).high;
  eq(caves.width, CELL * SIZE * k, 'пещеры — в разрешении экрана');
});

test('звуки: каждый слышно и ни один не хрипит, у каждого звука боя есть передышка', async () => {
  for (const name of SOUNDS) {
    const sound = await measure(name, 100);
    ok(sound.peak > (SFX_GAPS[name] ? 0.01 : 0.05), name + ' тихо');
    ok(sound.peak < 1, name + ' зашкаливает');
  }
  for (const name of Object.keys(SFX_GAPS)) ok(SOUNDS.includes(name), name);
});

test('спрайты: герои, мобы, оружие и монета рисуются, ничего не обрезано по краям', () => {
  const clipped = (image) => {
    const data = image.getContext('2d').getImageData(0, 0, image.width, image.height).data, w = image.width;
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < w; x++) {
        if ((x === 0 || y === 0 || x === w - 1 || y === image.height - 1) && data[(y * w + x) * 4 + 3] > 0) return true;
      }
    }
    return false;
  };
  for (const cls of CLASSES) {
    ok(heroUrl(cls.id).startsWith('data:image/png'), cls.id);
    eq(heroSprite(cls.id).span / heroSprite(cls.id).fine, HERO_SIZE);
  }
  for (const id of HERO_IDS) no(clipped(heroSprite(id)), 'герой обрезан: ' + id);
  for (const kind of MOB_KINDS) {
    ok(mobSprite(kind).width >= 8, kind);
    for (const frame of [0, 1]) no(clipped(mobSprite(kind, frame)), 'моб обрезан: ' + kind + ' ' + frame);
  }
  for (const kind of ELITES.concat(BOSSES)) ok(MOB_KINDS.includes(kind.id), kind.id);
  ok(coinUrl().startsWith('data:image/png'));
  for (const kind of ['handful', 'bag', 'chest', 'gift', 'particle', 'stone']) {
    ok(prizeUrl(kind, '#facc15').startsWith('data:image/png'), kind);
  }
});

test('страницы: тестовый симулятор — вход по нику, панель управляет игрой без Twitch', async () => {
  fresh();
  const { GATE, allowed, digest } = await import('../../site/reborn/test/gate.js');
  no(await allowed('Посторонний'), 'чужой ник не пускает');
  eq(await digest(' ПроБа '), await digest('проба'), 'регистр и пробелы не важны');
  const shut = await open('test/index.html', (w) => w.document.getElementById('enter')
    && !w.document.getElementById('enter').disabled);
  const sw = shut.contentWindow;
  sw.document.getElementById('nick').value = 'Посторонний';
  sw.document.getElementById('gate').requestSubmit();
  await until(() => sw.document.getElementById('gate-status').textContent, 'отказ');
  ok(sw.document.getElementById('lab').hidden, 'симулятор закрыт');
  no(sw.document.getElementById('game').getAttribute('src'), 'игра не грузится');
  shut.remove();
  localStorage.setItem('reborn.test.pass', GATE);
  const page = await open('test/index.html', (w) => w.document.querySelector('[data-act="start"]'));
  const w = page.contentWindow, d = w.document, frame = d.getElementById('game').contentWindow;
  const click = (name) => d.querySelector('[data-act="' + name + '"]').click();
  const pick = (id, value) => {
    d.getElementById(id).value = value;
    d.getElementById(id).dispatchEvent(new w.Event('change'));
  };
  const game = frame.chatoborona.game;
  click('start');
  await until(() => game.state === 'lobby', 'набор');
  eq(game.profiles.key, 'reborn.test.players', 'свой счёт, не канала');
  d.getElementById('a-count').value = '3';
  pick('a-class', 'pyro');
  click('add');
  eq(game.members.size, 3);
  ok(Array.from(game.members.values()).every((m) => m.cls === 'pyro'));
  click('next');
  await until(() => game.state === 'placing' && game.battle, 'карта');
  const login = d.getElementById('a-player').value, m = game.members.get(login);
  ok(m && m.tower, 'выбран игрок на поле');
  click('coins-1000');
  ok(m.coins >= 1000);
  pick('a-rarity', 'divine');
  click('weapon');
  eq(m.weapon.rarity, 'divine');
  const dragon = await until(() => d.querySelector('#a-skills input[data-skill="dragon"]'), 'список навыков');
  dragon.checked = true;
  dragon.dispatchEvent(new w.Event('change'));
  eq(m.skills, ['dragon']);
  eq(m.tower.look, 'pyro-dragon');
  click('stone');
  ok(game.choice && game.choice.login === login, 'камень навыка');
  await until(() => d.querySelector('[data-act="pick-0"]'), 'кнопки выбора');
  click('pick-0');
  eq(m.skills.length, 2);
  click('show-skills');
  eq(game.choice && game.choice.kind, 'skills', 'кнопка «Показать навыки» — панель навыков');
  await until(() => d.getElementById('a-choice-who').textContent.startsWith('Показаны навыки'), 'в панели видно');
  frame.rebornLab.dropChoice();
  click('show-card');
  ok(game.notes.some((note) => note.kind === 'card' && note.login === login), 'кнопка «Показать профиль»');
  ok(d.querySelector('[data-act="owner-skills"]'), 'кнопки стримера о выбранном игроке');
  pick('a-view', 'vtuber');
  ok(frame.document.body.classList.contains('vtuber'), 'вид экрана — витубер');
  pick('a-view', 'none');
  ok(frame.document.body.classList.contains('nocam'), 'без вебки');
  ok(Array.from(d.querySelectorAll('#a-chat ~ .row button, .row button')).some((b) => b.textContent === 'навыки'),
    'быстрая команда «навыки»');
  frame.rebornLab.setClass(login, 'mechanic');
  frame.rebornLab.setSkills(login, ['turret']);
  const drones = await until(() => d.querySelector('#a-skills input[data-skill="droneAir"]'), 'дроны в списке');
  eq(drones.type, 'number', 'дронов — числом, до трёх');
  drones.value = '3';
  drones.dispatchEvent(new w.Event('change'));
  eq(game.members.get(login).skills.filter((id) => id === 'droneAir').length, 3);
  d.getElementById('a-nick').value = 'Проба';
  d.getElementById('a-text').value = 'гача';
  d.getElementById('a-chat').requestSubmit();
  ok(game.members.has('проба'), 'сообщение из окна чата');
  ok(d.getElementById('a-log').textContent.includes('гача'));
  pick('a-mob-type', 'boss');
  pick('a-mob', 'crusher');
  click('spawn');
  await until(() => game.battle.mobs.some((mob) => mob.kind && mob.kind.id === 'crusher'), 'босс вышел');
  click('kill');
  await until(() => !game.battle.mobs.some((mob) => !mob.dead), 'все убиты');
  pick('a-event', 'buff:fury');
  click('event-next');
  eq(game.run.next[0].id, 'fury');
  pick('a-biome', 'snow');
  click('map');
  eq(game.battle.biome, 'snow');
  ok(m.tower && game.battle.towers.includes(m.tower), 'отряд на новой карте');
  d.getElementById('a-lives').value = '7';
  click('lives');
  eq(game.battle.lives, 7);
  d.getElementById('a-wave').value = '12';
  click('wave');
  await until(() => game.state === 'wave' && game.wave === 12, 'двенадцатая волна');
  eq(frame.chatoborona.chat.status.state, 'off', 'в Twitch не ходит');
  page.remove();
});

test('страницы: список изменений — патчи не старше трёх дней, новые сверху', () => {
  const day = 86400000, at = (days) => new Date(1e12 - days * day).toISOString();
  const patches = [{ at: at(2.9) }, { at: at(0.1) }, { at: at(3.1) }];
  eq(freshPatches(1e12, patches), [patches[1], patches[0]]);
  eq(freshPatches(1e12 + 4 * day, patches), []);
  eq(NEWS_DAYS, 3);
  ok(PATCHES.every((patch) => Date.parse(patch.at) > 0 && patch.lines.length && patch.lines.every((line) => line.length < 140)));
});

test('страницы: пока выбирают карту, справа вместо эффектов и событий — что нового; началась игра — пропадает', async () => {
  const frame = await overlay(), w = frame.contentWindow, box = element(w, 'news');
  const real = w.Date.now, newest = Math.max(...PATCHES.map((patch) => Date.parse(patch.at)));
  try {
    w.Date.now = () => newest + 1000;
    await until(() => w.chatoborona.game.state === 'lobby' && !box.hidden, 'список виден');
    ok(box.textContent.includes(PATCHES[0].lines[0]));
    const days = Array.from(box.querySelectorAll('h4'), (title) => title.textContent);
    eq(new Set(days).size, days.length, 'за день — один заголовок');
    const at = box.getBoundingClientRect(), effects = w.document.querySelector('.effects').getBoundingClientRect();
    const notes = w.document.getElementById('notes').parentElement.getBoundingClientRect();
    ok(at.top <= effects.top + 1 && at.bottom >= notes.bottom - 1 && at.width >= effects.width - 1, 'закрывает обе плашки');
    eq(w.getComputedStyle(element(w, 'notes')).visibility, 'hidden', 'событий сквозь список не видно');
    ok(at.bottom <= w.document.getElementById('cards').parentElement.getBoundingClientRect().top, 'карточку профиля не закрывает');
    w.Date.now = () => newest + NEWS_DAYS * 86400000 + 1000;
    await until(() => box.hidden, 'через три дня патч убран');
    w.Date.now = () => newest + 1000;
    await until(() => !box.hidden, 'снова виден');
    const crowded = '2026-12-27T10:16:00+09:00';
    w.Date.now = () => Date.parse(crowded) + 1000;
    await until(() => box.textContent.includes(PATCHES.find((patch) => patch.at === crowded).lines[0]), 'видно несколько патчей');
    const { view, game } = w.chatoborona, pass = (seconds) => {
      for (let i = 0; i < seconds * 5; i++) {
        view._newsRoll.at = view.clock - 0.2;
        view._paintNews(game, []);
      }
      return view._newsRoll.y;
    };
    const track = box.querySelector('.track'), over = track.offsetHeight - element(w, 'news-window').clientHeight;
    ok(over > 60, 'список длиннее панели');
    view._newsRoll = null;
    view._paintNews(game, []);
    eq(pass(19), 0, 'двадцать секунд стоит с начала');
    const moved = pass(6);
    ok(moved > 20 && moved < 40, 'едет медленно: ' + moved);
    ok(20 + over / 6 < 180, 'за набор успевает показаться целиком: ' + over);
    join(game, 'Аня');
    game._placing();
    await until(() => box.hidden, 'карта выбрана — списка нет');
    eq(view._newsRoll, null, 'в следующем наборе — снова с начала');
  } finally {
    w.Date.now = real;
    frame.remove();
  }
});

test('страницы: на экране итогов — пять лучших каналов, свой подсвечен; без рекордов строки нет', async () => {
  const frame = await overlay(), w = frame.contentWindow;
  const view = w.chatoborona.view, box = w.document.getElementById('over-leaders');
  ok(box.hidden, 'сначала скрыта');
  view.showLeaders([{ channel: 'aaa', name: 'AaA', wave: 40, players: 5 }, { channel: 'some_one', wave: 31, players: 3 }], 'some_one');
  eq([box.hidden, Array.from(box.querySelectorAll('.lb-name'), (e) => e.textContent), box.querySelector('li.own .lb-name').textContent],
    [false, ['AaA', 'Some_one'], 'Some_one']);
  {
    const long = 'abcdefghijklmnopqrstuvwxy';
    w.document.getElementById('over').hidden = false;
    view.showLeaders([{ channel: long, wave: 9, players: 1 }, { channel: 'some_long_streamer', wave: 8, players: 1 }], '');
    await new Promise((done) => w.requestAnimationFrame(() => w.requestAnimationFrame(done)));
    for (const name of box.querySelectorAll('.lb-name')) {
      ok(name.scrollWidth <= name.clientWidth + 1 && name.scrollHeight <= name.clientHeight + 1, 'ник влез целиком: ' + name.textContent);
    }
    eq(box.querySelector('.lb-name').textContent, 'A' + long.slice(1));
    const panel = box.getBoundingClientRect(), cells = Array.from(box.querySelectorAll('li'), (item) => item.getBoundingClientRect());
    ok(Math.abs(cells[0].left - panel.left) <= 1.5 && Math.abs(panel.right - cells[cells.length - 1].right) <= 1.5,
      'крайние колонки доходят до краёв панели — у первой и последней отступы такие же, как у остальных: '
        + [panel.left, cells[0].left, cells[cells.length - 1].right, panel.right].map(Math.round));
    ok(cells.every((cell) => Math.abs(cell.width - cells[0].width) <= 1), 'колонки одной ширины');
    for (const item of box.querySelectorAll('.lb-wave')) {
      eq(w.getComputedStyle(item).fontSize, w.getComputedStyle(item.querySelector('b')).fontSize, 'слово и номер одного размера');
    }
    for (const item of box.querySelectorAll('li')) {
      const cell = item.getBoundingClientRect();
      const range = w.document.createRange();
      range.selectNodeContents(item.querySelector('.lb-wave'));
      const left = range.getBoundingClientRect().left - cell.left, right = cell.right - range.getBoundingClientRect().right;
      ok(Math.abs(left - right) <= 1, 'волна ровно по центру: ' + left.toFixed(1) + ' и ' + right.toFixed(1));
    }
  }
  const legends = (rows) => {
    view.showLeaders(rows, '');
    return Array.from(box.querySelectorAll('li'), (item) => item.classList.contains('legend'));
  };
  eq(legends([{ channel: 'noika__', wave: 199, players: 42 }, { channel: 'aaa', wave: 199, players: 9 }]), [true, false], 'стена ангелов — у того самого рана');
  eq(legends([{ channel: 'noika__', wave: 100, players: 42 }]), [false]);
  eq(legends([{ channel: 'sumaizu', wave: 154, players: 23 }, { channel: 'constructor', wave: 154, players: 1 }]), [true, false], 'кракены, райдзю и птицы');
  ok(box.querySelector('li.krakens'));
  eq(legends([{ channel: 'renozis', wave: 153, players: 22 }, { channel: 'aaa', wave: 153, players: 1 }]), [true, false], 'огненный дракон');
  ok(box.querySelector('li.dragon'));
  view.showLeaders([{ channel: 'noika__', wave: 199, players: 42 }, { channel: 'sumaizu', wave: 154, players: 23 }, { channel: 'aaa', wave: 9, players: 1 }], '');
  await new Promise((done) => w.requestAnimationFrame(() => w.requestAnimationFrame(done)));
  eq(new Set(Array.from(box.querySelectorAll('.lb-name'), (name) => Math.round(name.getBoundingClientRect().bottom))).size, 1, 'ники у всех на одной высоте');
  view.showLeaders(null);
  ok(box.hidden, 'ошибка загрузки — строки нет');
  frame.remove();
});

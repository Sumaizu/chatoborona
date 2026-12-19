import { Scene } from './draw.js';
import { CLASSES, CLASS_BY_ID, describe, mightOf, skillOf, skinOf, stonesAt, styleOf } from './classes.js';
import { coinUrl, effectUrl, emblemUrl, flagCanvas, flagUrl, heroUrl, markUrl, mightUrl, particleSprite, particleUrl,
  prizeUrl } from './sprites.js';
import { OUTCOMES, SPIN_TIME, boonOf, gearColor,
  outcomeOf, rarityOf, weaponTitle } from './gacha.js';
import { ASCEND_TIME, REROLL_PRICE } from './engine.js';
import { effectOf } from './events.js';
import { BIOME_RULES, LEVEL_MAX, LIVES, levelOf, resistOf } from './balance.js';
import { BIOMES, OPEN_BIOMES, cellName } from './field.js';
import { SFX_GAPS, play } from './sound.js';
import { WATER } from './battle.js';
import { PAGES, pageAt } from './guide.js';
import { RULES_TITLE, renderRules } from './rules.js';

const STAGE_WIDTH = 1280, STAGE_HEIGHT = 720;
const PAINT_EVERY = 0.15;
const NAME_TIME = 6;
const RANGE_TIME = 30;
const CHEER_TIME = 7;
const NEXT_SHOWN = 2;
const CONFETTI = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#da77f2', '#ffa94d', '#ffffff'];
const GOLD = ['#ffcd38', '#fff2a8', '#ffe08a', '#ffffff', '#ff8fa3', '#f5b82e'];
const ASCEND_CUES = [[0, 'summon'], [0.8, 'charge'], [2.4, 'merge'], [2.9, 'flash'], [3.3, 'flash'], [3.6, 'quake'],
  [4.6, 'flip'], [5.1, 'drop'], [6.4, 'paragon']];
const FLASHES = [[2.4, 1], [2.9, 0.7], [3.3, 0.85]];
const BOARD_SIZE = 640;
const BIOME_GLOW = { grass: '#4ade80', volcano: '#fb923c', swamp: '#a3e635', snow: '#bae6fd', desert: '#fbbf24',
  graveyard: '#c4b5fd', jungle: '#22c55e', canyon: '#f97316', cave: '#a5b4fc', ruins: '#d6d3d1', sea: '#38bdf8',
  sky: '#7dd3fc' };
const LOW_LIVES = 5;
const BOSS_EVERY = 10;
const FINAL_SECONDS = 3;
const ROWS = { over: 10, pause: 10, cards: 4, player: 22 };
const CARD_GAP = 6;
const CARD_MOST = 3;
const CARD_TALL = 94;
const REEL = { cells: 26, result: 21, width: 28 };
const CYCLES = new Map([['rainbow', 2400], ['heart-reds', 8000], ['heartbeat', 1200], ['glare', 3000], ['gem', 6000], ['sakura', 4000], ['lime', 3000]]);
const SOUND_PRIORITY = ['over', 'divine', 'relic', 'win', 'boss', 'wave', 'jackpot', 'prize', 'upgrade', 'reward',
  'level',
  'buff', 'debuff', 'spin', 'leak', 'card', 'tick'];
const SFX_PER_FRAME = 4;
const SHOTS = { sniper: 'crack', mechanic: 'gun', forester: 'bolt',
  priest: 'holy', sorceress: 'cast', thunder: 'zap', frost: 'splash', earth: 'rock' };
const BATTLE_SOUNDS = { dash: 'zap', chord: 'lute', drum: 'drum', totem: 'build', claw: 'hit', hammer: 'leap', rod: 'build', conjure: 'cast', strike: 'hit', wall: 'build', crumble: 'crumble',
  bite: 'chomp', icicle: 'ice', tentacle: 'splash', splash: 'splash', arrow: 'bolt', pop: 'boom', drown: 'splash', ink: 'splash', slap: 'splash', iceBurst: 'freeze',
  vortex: 'wind', spring: 'build', bubble: 'splash',
  mound: 'build', thorns: 'rock', clink: 'clink', treasure: 'treasure', rattle: 'rattle', rise: 'rise',
  hex: 'hex', blink: 'leap', burrow: 'burrow', leech: 'summon', steal: 'clink', loot: 'treasure', reflect: 'block',
  swallow: 'burrow', breath: 'flame', web: 'hex', ward: 'block', mirage: 'summon', dig: 'burrow', drop: 'summon',
  hook: 'chain', yank: 'yank', charge: 'charge', reload: 'reload', ricochet: 'ricochet', burst: 'mine',
  rocket: 'launch', mortar: 'launch', peck: 'hit', emp: 'zap', steel: 'block', flash: 'flash',
  ignite: 'ignite', oil: 'splash',
  oilfire: 'flame', net: 'snap', snare: 'snap', trap: 'snap', hail: 'wind', blob: 'splash', absorb: 'summon',
  trophy: 'clink', cauldron: 'splash',
  heal: 'heal', lastStand: 'rise', judgement: 'divine', holyRing: 'holy', warded: 'block', aegis: 'block' };
const GOOD_EVENTS = new Set(['buff', 'blessing']);
const COIN_FINDS = { handful: ' находит горстку монет', bag: ' находит мешок монет!',
  chest: ' открывает сундук монет!' };
const LOG_KINDS = new Set(['skill', 'divine', 'upgrade', 'legend']);
const LOG_SIZE = 30;
const NICK_COLORS = ['#ff8f85', '#ffb547', '#f2dd6e', '#8fe3ae', '#7fd4ff', '#b7a6ff', '#ff9ad5', '#8fe0d2'];
const STATUS = {
  lobby: 'Набор в отряд',
  placing: 'Подготовка',
  break: 'Подготовка',
  over: 'Оборона пала',
  ascend: 'Парагон!',
  summit: 'Победа!',
};
const EFFECTS_ROLL = { speed: 18, wait: 2.5 };
const MAGE_SAYS = {
  tsunami: ['Цунами!', '#7dd3fc'],
  eye: ['Око бури: мобы отброшены', '#99f6e4'],
  inferno: ['Инферно: всё поле в огне', '#fb923c'],
  phoenix: ['Феникс!', '#fdba74'],
  tempest: ['Гроза над полем', '#fde047'],
};
const PLAYERS_HOLD = 5;
const PLAYERS_SLIDE = 0.6;
const HINT = ['гача', 'улучшить', 'проф', 'навыки', 'реролл'];
const RULES = [
  ['К7', '— клетка'],
  ['гача', '— монеты'],
  ['улучшить', '— сильнее'],
  ['профиль', '— карточка'],
  ['реролл', '— другой класс за ' + REROLL_PRICE],
];

const $ = (id) => document.getElementById(id);

function scaleFirstNumber(text, times) {
  return text.replace(/\d+(?:,\d+)?/, (number) => String(Math.round(Number(number.replace(',', '.')) * times * 100) / 100)
    .replace('.', ','));
}

function stackEffects(list) {
  const groups = new Map();
  for (const effect of list) {
    const key = effect.kind + ':' + effect.id;
    groups.set(key, { effect, count: (groups.has(key) ? groups.get(key).count : 0) + 1 });
  }
  return Array.from(groups.values()).map(({ effect, count }) => (count < 2 ? effect
    : Object.assign({}, effect, { text: scaleFirstNumber(effect.text, count) })));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function mightIcon() {
  const node = image(mightUrl(), 'might-icon');
  node.title = 'мощь';
  return node;
}

function mightTag(value, sign = '') {
  const node = el('span', 'might');
  node.append(mightIcon(), el('b', '', sign + value));
  return node;
}

function image(src, className = '') {
  const node = el('img', className);
  node.src = src;
  node.alt = '';
  return node;
}

function plural(n, one, few, many) {
  const units = n % 10, tens = n % 100;
  if (units === 1 && tens !== 11) return one;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}

function clockText(seconds) {
  const whole = Math.max(0, Math.ceil(seconds - 0.05));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

function luminance(red, green, blue) {
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
}

function mightOfMember(member) {
  return member.tower ? Math.round(member.tower.might) : mightOf(member.weapon ? member.weapon.power : 0, member.paragon || 0);
}

function shortNumber(value) {
  const n = Math.round(value);
  if (n >= 1e6) return (Math.round(n / 1e5) / 10).toString().replace('.', ',') + ' млн';
  if (n >= 1e4) return Math.round(n / 1e3) + ' тыс.';
  return String(n);
}

const streamerName = (row) => typeof row.name === 'string' && row.name.toLowerCase() === row.channel ? row.name
  : row.channel.charAt(0).toUpperCase() + row.channel.slice(1);

const MEDALS = [
  ['#fff4b8', '#f2c230', '#9a6a08', '#e0414f', '#a8222f'],
  ['#ffffff', '#c8cfdb', '#6f7889', '#4a86e0', '#25509c'],
  ['#ffd9b3', '#d8843f', '#7d4216', '#34ad72', '#1c6b45'],
  ['#c4bfdc', '#7d7799', '#3f3a58', '#5d5878', '#3b3652'],
];

function medal(place) {
  const [light, mid, dark, left, right] = MEDALS[Math.min(place, MEDALS.length) - 1];
  const id = 'lb-medal-' + place, ink = place > 3 ? '#f4f1ff' : dark;
  return '<svg class="lb-medal" viewBox="2.5 -1 27 42" aria-hidden="true"><defs><radialGradient id="' + id
    + '" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="' + light + '"/><stop offset=".55" stop-color="' + mid
    + '"/><stop offset="1" stop-color="' + dark + '"/></radialGradient></defs>'
    + '<path d="M6 0h8l5 16h-8z" fill="' + left + '"/><path d="M26 0h-8l-5 16h8z" fill="' + right + '"/>'
    + '<circle cx="16" cy="26.5" r="12.5" fill="' + dark + '"/><circle cx="16" cy="26.5" r="11" fill="url(#' + id + ')"/>'
    + '<circle cx="16" cy="26.5" r="8.3" fill="none" stroke="' + dark + '" stroke-opacity=".45"/>'
    + '<ellipse cx="11.5" cy="21" rx="3.6" ry="2.2" fill="#fff" opacity=".45" transform="rotate(-30 11.5 21)"/>'
    + '<text x="16" y="31" text-anchor="middle" font-size="12.5" font-weight="900" fill="' + ink + '">' + place + '</text></svg>';
}

function fitName(name) {
  let size = 15;
  while (size > 11 && name.scrollWidth > name.clientWidth) name.style.fontSize = (size -= 0.5) + 'px';
  if (name.scrollWidth <= name.clientWidth) return;
  name.classList.add('wrap');
  name.style.fontSize = '';
}

const stacked = (skill, count) => skill.name + (skill.max ? ' ' + count + '/' + skill.max : '');

function weaponLine(weapon) {
  const line = el('div', 'gear-line'), name = el('b', '', weaponTitle(weapon)), boon = boonOf(weapon.boon);
  name.style.color = rarityOf(weapon.rarity).color;
  line.append(name);
  if (boon) line.append(' · ' + boon.text);
  return line;
}

function paragonTag(paragon) {
  const node = el('span', 'paragon');
  node.append(image(flagUrl(), 'flag'), el('b', '', String(paragon)));
  return node;
}

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const span = (t, from, to) => clamp01((t - from) / (to - from));
const easeOut = (value) => 1 - Math.pow(1 - clamp01(value), 3);
const easeInOut = (value) => (1 - Math.cos(Math.PI * clamp01(value))) / 2;
const easeBack = (value) => {
  const v = clamp01(value) - 1;
  return 1 + 2.7 * v * v * v + 1.7 * v * v;
};

function prizeCell(prize) {
  const cell = el('div', 'cell');
  cell.style.setProperty('--tone', prize.color);
  cell.append(image(prizeUrl(prize.id, prize.color)));
  return cell;
}

function nickColor(name, color) {
  if (!/^#[0-9a-f]{6}$/i.test(color || '')) {
    let hash = 0;
    for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    return NICK_COLORS[hash % NICK_COLORS.length];
  }
  const value = parseInt(color.slice(1), 16);
  let rgb = [value >> 16 & 255, value >> 8 & 255, value & 255];
  const light = luminance(...rgb);
  if (light < 0.45) {
    const lift = (0.45 - light) / (1 - light);
    rgb = rgb.map((channel) => Math.round(channel + (255 - channel) * lift));
  }
  return 'rgb(' + rgb.join(',') + ')';
}

function keepInStep(event) {
  const cycle = CYCLES.get(event.animationName);
  if (cycle) event.target.style.setProperty('--phase', -(Date.now() % cycle) + 'ms');
}

function pick(list) {
  let roll = Math.random() * list.reduce((sum, item) => sum + item.chance, 0);
  for (const item of list) {
    roll -= item.chance;
    if (roll < 0) return item;
  }
  return list[list.length - 1];
}

const PRIZES = OUTCOMES;
const prizeOf = (outcome) => outcomeOf(outcome.kind);

export class View {
  constructor() {
    this.scene = new Scene($('field'));
    this.settings = null;
    this.heard = [];
    this.scale = 1;
    this.clock = 0;
    this._game = null;
    this._paintIn = 0;
    this._keys = {};
    this._cues = [];
    this._names = new Map();
    this._ranges = new Map();
    this._lives = null;
    this._tickAt = null;
    this._sfx = [];
    this._sfxAt = new Map();
    this._cheers = [];
    this._cheer = null;
    this._bits = [];
    this._ascend = null;
    this._slots = [];
    this._cards = new Map();
    this._log = [];
    this._cardTall = 0;
    const twin = $('pick').cloneNode(true);
    twin.removeAttribute('id');
    for (const node of twin.querySelectorAll('[id]')) node.removeAttribute('id');
    $('twin').append(twin);
    const seat = (root, clock) => ({ who: root.querySelector(':scope > .who .whom') || root.querySelector(':scope > .who'),
      clock, bar: root.querySelector(':scope > .pick-bar .bar'), window: root.querySelector(':scope > .window'),
      options: root.querySelector(':scope > .window .options') });
    this._picks = [$('pick'), twin].map((box) => {
      const mate = box.querySelector('.mate');
      return { box, mate, roll: null, seats: [seat(box, box.querySelector('h3 .clock')), seat(mate, mate.querySelector('.clock'))] };
    });
    $('rules-board-title').textContent = RULES_TITLE;
    renderRules($('rules-text'));
    $('emblem-left').src = emblemUrl();
    $('emblem-right').src = emblemUrl();
    window.addEventListener('resize', () => this._fitStage());
    document.addEventListener('animationstart', keepInStep);
    this._fitStage();
  }

  use(settings) {
    this.settings = settings;
    const body = document.body;
    body.classList.toggle('nocam', settings.webcam === 'none');
    body.classList.toggle('vtuber', settings.webcam === 'vtuber');
    const zone = $('cards').parentNode;
    if (settings.webcam === 'none') $('card').append(zone);
    else $('side').append(zone);
    zone.classList.toggle('corner', settings.webcam === 'none');
    const rules = $('lobby-rules');
    rules.textContent = '';
    for (const [command, text] of RULES) {
      const item = el('li');
      item.append(el('b', '', command), ' ' + text);
      rules.append(item);
    }
    const hint = $('hint');
    hint.textContent = '';
    const line = el('span', 'group');
    HINT.forEach((command, i) => line.append(i ? ' • ' : '', el('b', '', command)));
    const times = el('span', 'group');
    times.append('команда + ', el('b', '', 'цифра'), ' или ', el('b', '', 'все'), ' — несколько раз');
    hint.append(line, times);
    this._keys = {};
  }

  frame(game, dt, still = false) {
    if (game !== this._game) {
      this._game = game;
      this._keys = {};
      this._lives = null;
      this._names.clear();
      this._ranges.clear();
      this._slots = [];
      this._cards.forEach((card) => card.node.remove());
      this._cards.clear();
      this._log = [];
    }
    this.clock += dt;
    const stage = $('stage');
    stage.hidden = !game || game.state === 'stopped';
    if (stage.hidden) return;
    if (!still) this._listen(game);
    for (const timers of [this._names, this._ranges]) {
      for (const [login, left] of timers) {
        if (left - dt <= 0) timers.delete(login);
        else timers.set(login, left - dt);
      }
    }
    const showField = game.state !== 'lobby' && game.battle;
    const choosing = game.paused ? [] : game.picking.map((choice) => choice.login);
    const names = game.state === 'placing' ? true : this._namesShown(game);
    if (names !== true) for (const login of choosing) names.add(login);
    const ranges = new Set(this._ranges.keys());
    for (const note of game.notes) if (note.kind === 'card') ranges.add(note.login);
    const pace = game.paused ? 1 : game.speed;
    this._pace = pace;
    const fresh = this.scene.draw(showField ? game.battle : null, dt * pace,
      { names, highlight: this._lit(game), still, ranges, pace, choosing });
    for (const event of fresh) this._battleEvent(event);
    if (this.scene.impacts) this._sound('hit');
    this._paintCheer(dt, game);
    this._paintAscend(game, dt, still);
    this._paintConfetti(dt);
    this._turnReels(game);
    this._slidePlayers();
    this._rollPicks();
    this._paintIn -= dt;
    if (this._paintIn <= 0 || still) {
      this._paintIn = PAINT_EVERY;
      this._paint(game, still);
    }
    if (!still) {
      this._playCues();
      this._playSfx();
    }
  }

  _fitStage() {
    this.scale = Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT);
    $('stage').style.setProperty('--k', this.scale);
    this.scene.resize(this.scale);
  }

  _namesShown(game) {
    const shown = new Set(this._names.keys());
    for (const note of game.notes) shown.add(note.login);
    for (const slot of game.slots) if (slot) shown.add(slot.login);
    return shown;
  }

  _lit(game) {
    const lit = new Set();
    for (const note of game.notes) if (note.kind === 'card') lit.add(note.login);
    return lit;
  }

  _cue(name) {
    this._cues.push(name);
  }

  _playCues() {
    const name = SOUND_PRIORITY.find((sound) => this._cues.includes(sound));
    this._cues = [];
    if (!name || !this.settings || !this.settings.sound) return;
    this.heard.push(name);
    if (this.heard.length > 80) this.heard.shift();
    play(name, this.settings.volume);
  }

  _sound(name, length) {
    this._sfx.push([name, length]);
  }

  _playSfx() {
    const now = this.clock, picked = [];
    for (const [name, length] of this._sfx) {
      if (picked.length >= SFX_PER_FRAME || picked.some((sound) => sound[0] === name)) continue;
      if (this._sfxAt.has(name) && now - this._sfxAt.get(name) < (SFX_GAPS[name] || 0.12)) continue;
      this._sfxAt.set(name, now);
      picked.push([name, length]);
    }
    this._sfx = [];
    if (!this.settings || !this.settings.sound) return;
    for (const [name, length] of picked) {
      this.heard.push(name);
      play(name, this.settings.volume, length, this._pace || 1);
    }
    if (this.heard.length > 80) this.heard.splice(0, this.heard.length - 80);
  }

  _listen(game) {
    for (const event of game.events) {
      if (event.kind === 'join' || event.kind === 'queued' || event.kind === 'spin') {
        this._names.set(event.login, NAME_TIME);
      }
      if (event.kind === 'join') this._sound('join');
      if (event.kind === 'card') {
        this._ranges.set(event.login, RANGE_TIME);
        this._names.set(event.login, NAME_TIME);
        this._cue('card');
      }
      if (event.kind === 'jackpot') this._cue(event.prize === 'chest' ? 'win' : event.prize === 'bag' ? 'jackpot' : 'prize');
      if (event.kind === 'particle' || event.kind === 'stone') {
        this._cue('relic');
        this._names.set(event.login, NAME_TIME);
      }
      if (event.kind === 'skill') {
        this._cue('level');
        this._names.set(event.login, NAME_TIME);
      }
      if (event.kind === 'sleep' || event.kind === 'awake') {
        const member = game.members.get(event.login), name = member ? member.name : event.login;
        this.scene.say(event.kind === 'awake' ? name + ' проснулся и снова в строю' : name + ' уснул'
          + (event.coins ? ' — его монеты поделены между отрядом' : ''), '#c4c0dc');
      }
      if (event.kind === 'divine') this._cue('divine');
      if (event.kind === 'upgraded') {
        this._cue('upgrade');
        this._names.set(event.login, NAME_TIME);
      }
      if (event.kind === 'cleared') {
        this._cue('reward');
        const coins = plural(event.coins, 'монета', 'монеты', 'монет');
        this.scene.say('Волна ' + event.wave + ' пройдена: всем +' + event.coins + ' ' + coins + ' и +'
          + String(event.xp).replace('.', ',') + ' опыта', '#fde047');
      }
      if (event.kind === 'cancel') {
        const names = [event.id, event.against].map((id) => (effectOf('blessing', id) || effectOf('curse', id)).name);
        this.scene.say(names[0] + ' и ' + names[1] + ' погасили друг друга', '#c4c0dc');
      }
      if (event.kind === 'event') this._cue(GOOD_EVENTS.has(event.type) ? 'buff' : 'debuff');
      if (event.kind === 'wave') this._cue(event.wave % BOSS_EVERY === 0 ? 'boss' : 'wave');
      if (event.kind === 'over') this._cue('over');
      if (event.kind === 'summit') this._cue('win');
      if (event.kind === 'onward') this._cue('wave');
      if (event.kind === 'speed') this._cue('card');
      if (event.kind === 'spin') this._cue('spin');
    }
    game.events.length = 0;
    const timed = game.state === 'placing' || game.state === 'break';
    const seconds = timed && !game.paused ? Math.ceil(game.left - 0.05) : null;
    if (seconds !== null && seconds <= FINAL_SECONDS && seconds > 0 && seconds !== this._tickAt) this._cue('tick');
    this._tickAt = seconds;
  }

  _battleEvent(event) {
    const kind = event.kind;
    if (kind === 'level') {
      this._cue(event.level >= LEVEL_MAX ? 'win' : 'level');
      this._names.set(event.tower.player.login, NAME_TIME);
      if (event.level >= LEVEL_MAX) this._cheers.push(event.tower.player);
    } else if (kind === 'leak') {
      this._cue('leak');
    } else if (kind === 'shot') {
      this._sound(SHOTS[event.tower.cls.id] || 'cast');
      if (event.crit) this._sound('crit');
    } else if (kind === 'chain' || kind === 'focus' || kind === 'globe') {
      this._sound('zap');
    } else if (kind === 'flame' || kind === 'beam') {
      this._sound('flame');
    } else if (kind === 'boom' || kind === 'shell') {
      this._sound('boom');
    } else if (kind === 'thunderbolt' || kind === 'skybolt') {
      this._sound('storm');
    } else if (kind === 'kill') {
      this._sound('kill');
    } else if (kind === 'hold') {
      this._sound(event.by === 'frost' ? 'freeze' : 'stun');
    } else if (kind === 'headshot') {
      this._sound('execute');
    } else if (kind === 'arrive') {
      this._sound(event.mob.info.boss ? 'roar' : 'growl');
    } else if (kind === 'bellow') {
      this._sound('roar');
      const board = $('board');
      board.classList.remove('shake');
      void board.offsetWidth;
      board.classList.add('shake');
    } else if (kind === 'quake') {
      this._sound('quake');
      const board = $('board');
      board.classList.remove('shake');
      void board.offsetWidth;
      board.classList.add('shake');
    } else if (kind === 'wild') {
      this._sound('roar');
      this.scene.say('Мобы свирепеют: каждые 10 с быстрее, злее к стенам и крепче к оковам', '#ef4444');
    } else if (kind === 'silver' || kind === 'newcomer') {
      this._sound('growl');
    } else if (kind === 'mortar' && event.nuke) {
      this._sound('fall', event.time);
    } else if (kind === 'react') {
      this._sound('crit');
    } else if (MAGE_SAYS[kind]) {
      this._cue('buff');
      this.scene.say(MAGE_SAYS[kind][0], MAGE_SAYS[kind][1]);
    } else if (kind === 'nuke') {
      this._sound('nuke');
      const board = $('board');
      board.classList.remove('shake');
      void board.offsetWidth;
      board.classList.add('shake');
    } else if (kind === 'power') {
      const id = event.mob.power.id;
      this._sound(id === 'shield' ? 'block' : id === 'dash' ? 'wind' : 'summon');
    } else if (kind === 'song') {
      this._sound(event.song);
    } else if (kind === 'howl') {
      this._sound('howl', event.time);
    } else if (BATTLE_SOUNDS[kind]) {
      this._sound(BATTLE_SOUNDS[kind]);
    }
  }

  _paintCheer(dt, game) {
    if (!this._cheer && this._cheers.length && game.state !== 'ascend') {
      const player = this._cheers.shift(), card = $('cheer-box');
      this._cheer = { left: CHEER_TIME };
      card.textContent = '';
      card.append(image(heroUrl(skinOf(player.cls, player.skills), 96), 'face'),
        el('h2', '', '100 уровень!'), this._starName(player.name, player.star, player.color, 'who'),
        el('span', 'wish', 'Поздравляем! Это самый высокий уровень в игре'));
      card.style.animation = 'none';
      void card.offsetWidth;
      card.style.animation = '';
      this._burst(160, CONFETTI, this._cheer.left);
    }
    const cheer = this._cheer;
    $('cheer-box').hidden = !cheer;
    if (!cheer) return;
    cheer.left -= dt;
    if (cheer.left <= 0) this._cheer = null;
  }

  _burst(count, colors, life, x0 = null) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1, cannon = i < count * 0.56, from = x0 === null ? (side < 0 ? 20 : 620) : x0;
      this._bits.push({
        x: cannon ? from : Math.random() * 640, y: cannon ? (x0 === null ? 350 : 120) : -Math.random() * 160,
        vx: cannon ? (x0 === null ? -side : side) * (60 + Math.random() * 140) : (Math.random() - 0.5) * 40,
        vy: cannon ? -(180 + Math.random() * 160) : 40 + Math.random() * 60,
        turn: Math.random() * 6, spin: (Math.random() - 0.5) * 12, flip: Math.random() * 6,
        w: 3 + Math.random() * 3, h: 2 + Math.random() * 1.5, color: colors[i % colors.length], left: life,
      });
    }
  }

  _paintConfetti(dt) {
    const box = $('cheer');
    box.hidden = !this._bits.length;
    if (!this._bits.length) return;
    const canvas = $('confetti'), ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const bit of this._bits) {
      bit.left -= dt;
      bit.vy += 140 * dt;
      bit.vx *= 1 - 0.8 * dt;
      bit.vy = Math.min(bit.vy, 90);
      bit.x += (bit.vx + Math.sin(bit.flip * 2) * 12) * dt;
      bit.y += bit.vy * dt;
      bit.turn += bit.spin * dt;
      bit.flip += 7 * dt;
      ctx.globalAlpha = clamp01(bit.left);
      ctx.save();
      ctx.translate(bit.x, bit.y);
      ctx.rotate(bit.turn);
      ctx.scale(1, Math.cos(bit.flip));
      ctx.fillStyle = bit.color;
      ctx.fillRect(-bit.w / 2, -bit.h / 2, bit.w, bit.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    this._bits = this._bits.filter((bit) => bit.left > 0);
    if (!this._bits.length) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  _ascendView(ascent) {
    const box = $('ascend');
    box.textContent = '';
    const hero = image(heroUrl(ascent.skin, 120), 'hero'), relic = image(particleSprite(17).toDataURL(), 'relic');
    const pill = el('span', 'pill', 'ур. 100'), flash = el('div', 'flash'), flag = el('div', 'flag');
    const older = el('b', 'old', ascent.from ? String(ascent.from) : ''), newer = el('b', 'new', String(ascent.to));
    flag.append(flagCanvas(120, 165, 2), older, newer);
    const who = el('div', 'who'), title = el('div', 'caption');
    who.append(image(heroUrl(ascent.skin, 56)), this._starName(ascent.name, ascent.star, ascent.color, 'nick'));
    title.append(el('b', '', 'Парагон ' + ascent.to + '!'), el('span', '', 'уровень снова первый — путь к сотому '
      + 'начинается заново'));
    box.append(el('div', 'glow'), hero, pill, relic, flag, who, title, flash);
    return { key: ascent.index + ':' + ascent.login, hero, relic, pill, flash, flag, older, newer, who, title,
      glow: box.firstChild, t: -1 };
  }

  _paintAscend(game, dt, still) {
    const ascent = game.ascent, box = $('ascend');
    box.hidden = !ascent;
    if (!ascent) {
      this._ascend = null;
      return;
    }
    const key = ascent.index + ':' + ascent.login;
    if (!this._ascend || this._ascend.key !== key) this._ascend = this._ascendView(ascent);
    const view = this._ascend, t = ascent.t, before = view.t;
    view.t = t;
    if (!still) {
      for (const [at, sound] of ASCEND_CUES) if (before < at && t >= at) this._sound(sound);
      if (before < 6.4 && t >= 6.4) {
        this._burst(170, GOLD, ASCEND_TIME - 6.4);
        this._burst(60, GOLD, ASCEND_TIME - 6.4, 320);
      }
    }
    const center = BOARD_SIZE / 2, fade = 1 - span(t, ASCEND_TIME - 0.6, ASCEND_TIME);
    box.style.opacity = (easeOut(span(t, 0, 0.6)) * fade).toFixed(3);
    const charge = span(t, 0.8, 2.4), merged = t >= 2.4, heroOut = span(t, 4.9, 5.4);
    const heroScale = (0.4 + 0.6 * easeOut(span(t, 0, 0.6))) * (1 + 0.12 * Math.sin(Math.min(t, 4.6) * 9) * charge);
    view.hero.style.opacity = (1 - heroOut).toFixed(3);
    view.hero.style.transform = 'translate(' + (center - 60) + 'px, ' + (center - 110) + 'px) scale('
      + heroScale.toFixed(3) + ')';
    const shine = merged ? 26 - 14 * span(t, 2.4, 4.6) : 6 + 18 * charge;
    view.hero.style.filter = 'drop-shadow(0 0 ' + shine.toFixed(1) + 'px ' + (merged ? '#ffd38a' : '#ff2e4d') + ')';
    const path = easeOut(Math.pow(charge, 1.6)), angle = (1 - path) * 2.4;
    const rx = center + Math.cos(angle) * 170 * (1 - path), ry = center - 50 - Math.sin(angle) * 120 * (1 - path);
    view.relic.style.opacity = merged ? '0' : easeOut(span(t, 0.2, 0.7)).toFixed(3);
    view.relic.style.transform = 'translate(' + (rx - 34).toFixed(1) + 'px, ' + (ry - 34).toFixed(1) + 'px) scale('
      + (1 - 0.7 * path).toFixed(3) + ') rotate(' + (t * 160).toFixed(0) + 'deg)';
    const shake = t >= 3.6 && t < 4.6 ? span(t, 3.6, 4.6) : 0;
    const pop = t >= 4.6 ? 1 + 0.6 * (1 - easeOut(span(t, 4.6, 5))) : 1;
    const jitter = Math.sin(t * 70) * 7 * shake, tilt = Math.sin(t * 53) * 6 * shake;
    view.pill.textContent = t >= 4.6 ? 'ур. 1' : 'ур. 100';
    view.pill.classList.toggle('fresh', t >= 4.6);
    view.pill.style.opacity = (1 - heroOut).toFixed(3);
    view.pill.style.transform = 'translate(-50%, 0) translate(' + (center + jitter).toFixed(1) + 'px, '
      + (center + 20) + 'px) rotate(' + tilt.toFixed(1) + 'deg) scale(' + pop.toFixed(3) + ')';
    const flashes = Math.max(0, ...FLASHES.map(([at, amp]) => amp * Math.exp(-Math.pow((t - at) / 0.13, 2))));
    view.flash.style.opacity = flashes.toFixed(3);
    view.glow.style.opacity = (0.5 + 0.5 * Math.max(charge, merged ? 1 : 0)).toFixed(3);
    const drop = easeBack(span(t, 5.0, 5.8));
    view.flag.style.opacity = t >= 5.0 ? '1' : '0';
    view.flag.style.transform = 'translate(' + (center - 60) + 'px, ' + (-200 + 290 * drop).toFixed(1) + 'px)';
    const flipOut = span(t, 6.4, 6.6), flipIn = span(t, 6.6, 6.8);
    if (ascent.from) {
      view.older.style.transform = 'rotateX(' + (90 * flipOut).toFixed(1) + 'deg)';
      view.older.style.opacity = t < 6.6 ? '1' : '0';
      view.newer.style.transform = 'rotateX(' + (-90 * (1 - flipIn)).toFixed(1) + 'deg)';
      view.newer.style.opacity = t >= 6.6 ? '1' : '0';
    } else {
      const grow = easeBack(span(t, 6.4, 6.75));
      view.older.style.opacity = '0';
      view.newer.style.opacity = t >= 6.4 ? '1' : '0';
      view.newer.style.transform = 'scale(' + grow.toFixed(3) + ')';
    }
    view.who.style.opacity = easeOut(span(t, 5.7, 6.2)).toFixed(3);
    view.who.style.transform = 'translate(-50%, 0) translate(' + center + 'px, ' + (290 + 20 * (1 - easeOut(span(t,
      5.7, 6.2)))).toFixed(1) + 'px)';
    view.title.style.opacity = easeOut(span(t, 6.4, 6.9)).toFixed(3);
    view.title.style.transform = 'translate(0, ' + (370 + 16 * (1 - easeOut(span(t, 6.4, 6.9)))).toFixed(1) + 'px)';
  }

  _once(id, key, paint) {
    if (this._keys[id] === key) return;
    this._keys[id] = key;
    paint();
  }

  _paint(game, still) {
    const state = game.paused ? 'paused' : game.state;
    const battle = game.battle;
    $('wave').textContent = game.wave || '';
    $('wave').parentNode.hidden = !game.wave;
    const status = $('status');
    const fighting = game.state === 'wave', boss = fighting && game.wave % BOSS_EVERY === 0;
    let text = STATUS[game.state] || '';
    const family = battle && (fighting ? battle.family : battle.nextFamily);
    const kind = family ? family.name[0].toUpperCase() + family.name.slice(1) : '';
    if (fighting) text = family ? kind : 'Идёт волна';
    else if (family && (game.state === 'placing' || game.state === 'break')) text = '→ ' + kind;
    if (boss) {
      const giant = battle.mobs.concat(battle.spawns).find((m) => m.kind && m.type === 'boss');
      text = giant ? giant.kind.name : 'Босс!';
    }
    const panels = game.paused ? [] : game.panels;
    if (game.paused) text = 'Пауза';
    status.textContent = text;
    const speed = $('speed');
    speed.hidden = game.speed <= 1 || game.paused;
    speed.textContent = '×' + game.speed;
    speed.classList.toggle('x3', game.speed >= 3);
    status.classList.toggle('boss', boss);
    const clock = $('clock');
    clock.textContent = fighting ? '' : clockText(game.left);
    if (game.paused) clock.textContent = '';
    const lives = battle ? Math.max(0, battle.lives) : LIVES, box = $('lives-box');
    $('lives').textContent = lives;
    box.classList.toggle('low', battle && lives <= LOW_LIVES);
    if (this._lives !== null && lives < this._lives && !still) {
      box.classList.remove('hit');
      void box.offsetWidth;
      box.classList.add('hit');
    }
    this._lives = lives;
    $('lobby').hidden = game.state !== 'lobby';
    $('over').hidden = game.state !== 'over' && game.state !== 'summit';
    const rules = state === 'paused' && game.rulesShown;
    $('pause').hidden = state !== 'paused' || rules;
    $('rules-board').hidden = !rules;
    this._picks.forEach((slot, i) => {
      slot.box.hidden = !panels[i];
      if (panels[i]) this._paintPanel(game, panels[i], slot, i);
    });
    $('twin').hidden = !panels[1];
    $('side').classList.toggle('twinned', Boolean(panels[1]));
    if (game.state === 'lobby') this._paintLobby(game, still);
    if (game.state === 'over' || game.state === 'summit') this._paintOver(game);
    if (state === 'paused' && !rules) this._paintPause(game);
    this._paintSlots(game);
    this._paintEffects(game);
    this._paintPlayers(game);
    this._paintCards(game, still);
  }

  _paintPanel(game, panel, slot, at) {
    const [head, mate] = panel, box = slot.box, active = game.picking, showing = head.kind === 'skills';
    const queue = at ? [] : game.choices.filter((next) => !active.includes(next))
      .map((next) => (game.members.get(next.login) || { name: next.login }).name);
    this._once('pickHead' + at, head.id + ':' + queue.join(), () => {
      box.classList.toggle('skills', showing);
      box.querySelector('.title').textContent = showing ? 'Навыки игрока' : head.kind === 'reroll' ? 'Новый класс' : '';
      slot.roll = this._newRoll();
      const next = box.querySelector('.next');
      next.textContent = '';
      if (queue.length) {
        const names = el('span', 'names');
        queue.slice(0, NEXT_SHOWN).forEach((name, i) => names.append(i ? ', ' : '', el('b', '', name)));
        next.append('Дальше: ', names);
        if (queue.length > NEXT_SHOWN) next.append(el('span', 'more', 'и ещё ' + (queue.length - NEXT_SHOWN)));
      }
    });
    box.classList.toggle('paired', Boolean(mate));
    slot.mate.hidden = !mate;
    this._paintSeat(game, head, slot.seats[0], 'pick' + at, showing);
    if (mate) this._paintSeat(game, mate, slot.seats[1], 'mate' + at, false);
    this._rollPicks();
  }

  _paintSeat(game, choice, seat, key, showing) {
    const member = game.members.get(choice.login), cls = CLASS_BY_ID.get(choice.cls);
    const taken = member ? member.skills : [], options = game.optionsOf(choice);
    this._once(key, choice.id + ':' + taken.join(), () => {
      const style = styleOf(choice.cls, taken), title = el('b', 'cls', cls.name);
      title.style.color = cls.color;
      const who = seat.who;
      who.textContent = '';
      who.append(image(heroUrl(skinOf(choice.cls, taken), 64), 'face'),
        member ? this._starName(member.name, member.star, member.color, 'nick') : el('b', 'nick', choice.login),
        ' · ', title);
      if (style) {
        const sub = el('b', 'cls', style.name);
        sub.style.color = cls.color;
        who.append(' · ', sub);
      }
      const list = seat.options;
      list.textContent = '';
      if (showing) {
        const learned = describe(choice.cls, taken).skills.filter((skill) => skill.kind !== 'style');
        if (!learned.length) list.append(el('li', 'empty', 'Навыков пока нет — камень навыка выпадает в гаче'));
        for (const skill of learned) {
          const item = el('li', 'taken'), text = el('div', 'text');
          const about = skill.about || skill.text;
          text.append(el('b', 'name', stacked(skill, skill.count)), el('span', 'desc', about[0].toUpperCase()
            + about.slice(1)));
          item.append(el('i', 'digit', '◆'), text);
          list.append(item);
        }
      }
      if (!showing) options.forEach(({ skill, state, count, other }, i) => {
        const item = el('li', state), text = el('div', 'text'), name = el('b', 'name', stacked(skill, count));
        if (skill.color) name.style.color = skill.color;
        text.append(name, el('span', 'desc', other ? 'Уже взял другой игрок — одно на отряд'
          : skill.brief[0].toUpperCase() + skill.brief.slice(1)));
        item.append(el('i', 'digit', state === 'open' ? String(i + 1) : '✓'), text);
        list.append(item);
      });
    });
    seat.bar.style.width = (Math.max(0, choice.left) / choice.span * 100).toFixed(1) + '%';
    seat.clock.textContent = Math.max(0, Math.ceil(choice.left)) + ' с';
  }

  _rollPicks() {
    for (const { box, roll, seats } of this._picks) {
      if (!roll) continue;
      const list = seats[0].options, showing = box.classList.contains('skills') && !box.hidden;
      const y = showing ? this._roll(roll, list.offsetHeight - seats[0].window.clientHeight, true) : 0;
      list.style.transform = y ? 'translateY(' + (-y).toFixed(1) + 'px)' : '';
    }
  }

  _starName(name, star, color, className = 'name') {
    const node = el('span', className + (star ? ' ' + star : ''), name);
    if (!star && color !== undefined) node.style.color = nickColor(name, color);
    return node;
  }

  _coins(amount, relic = false) {
    const box = el('span', 'coins');
    if (relic) box.append(image(particleUrl(), 'relic'));
    box.append(image(coinUrl()), el('span', 'sum', String(Math.floor(amount))));
    return box;
  }

  _paintLobby(game, still) {
    $('lobby-clock').textContent = clockText(game.left);
    this._paintGuide(game, still);
    const members = Array.from(game.members.values());
    const present = new Set(members.map((m) => m.cls));
    const shown = CLASSES.filter((c) => !present.size || present.has(c.id));
    this._once('legend', shown.map((c) => c.id).join(), () => {
      const box = $('legend');
      box.textContent = '';
      for (const cls of shown) {
        const item = el('div', 'cls'), text = el('div'), name = el('b', '', cls.name);
        name.style.color = cls.color;
        text.append(name, cls.summary);
        item.append(image(heroUrl(cls.id, 88)), text);
        box.append(item);
      }
    });
    const legend = $('legend');
    this._once('legendFit', shown.length + ':' + $('lobby-classes').hidden, () => {
      let fit = 1;
      legend.style.setProperty('--fit', '1');
      while (legend.clientHeight && legend.scrollHeight > legend.clientHeight && fit > 0.7) {
        fit -= 0.04;
        legend.style.setProperty('--fit', fit.toFixed(2));
      }
    });
  }

  _paintGuide(game, still) {
    const { page, part } = pageAt(Math.max(0, game.s.lobby - game.left));
    this._once('tabs', page.id, () => {
      const box = $('lobby-tabs');
      box.textContent = '';
      for (const item of PAGES) {
        const tab = el('span', item === page ? 'on' : '', item.title);
        if (item === page) tab.append(el('i'));
        box.append(tab);
      }
    });
    const fill = $('lobby-tabs').querySelector('i');
    if (fill) fill.style.width = (part * 100).toFixed(1) + '%';
    $('lobby-classes').hidden = page.id !== 'classes';
    $('lobby-maps').hidden = page.id !== 'maps';
    if (page.id !== 'maps') return;
    this._once('maps', page.id, () => {
      const box = $('map-list');
      box.textContent = '';
      BIOMES.forEach((biome, i) => {
        const item = el('li', (still ? '' : 'pop') + (OPEN_BIOMES.includes(biome) ? '' : ' shut'));
        item.style.animationDelay = (i * 0.04).toFixed(2) + 's';
        item.append(el('i', '', String(i + 1)), el('b', '', BIOME_RULES[biome].name));
        box.append(item);
      });
    });
  }

  _paintOver(game) {
    const summit = game.state === 'summit';
    const results = summit ? { passed: game.wave, victory: true, rows: Array.from(game.members.values())
      .filter((m) => m.tower).map((m) => ({ login: m.login, name: m.name, skin: skinOf(m.cls, m.skills), kills: m.tower.run.kills,
        assists: m.tower.run.assists, damage: m.tower.run.damage })) } : game.results;
    $('over-next').textContent = summit ? 'Игра завершится сама через ' + clockText(game.left) + '. Хотите испытать '
      + 'себя и продолжить — напишите !чатоборона-дальше' : 'Новая игра через ' + clockText(game.left);
    this._once('over', JSON.stringify([summit, results]), () => {
      $('over-title').textContent = results.victory ? 'Победа!' : 'Оборона пала';
      $('over').classList.toggle('win', Boolean(results.victory));
      const passed = $('passed');
      passed.textContent = summit ? 'Вы прошли ' + results.passed + ' волн — поздравляем!'
        : 'Пройдено волн: ' + results.passed;
      if (results.record) passed.append(el('span', 'badge', 'Новый рекорд!'));
      for (const [id, field] of [['over-damage', 'damage'], ['over-kills', 'kills'], ['over-assists', 'assists']]) {
        const rows = results.rows.filter((r) => r[field] > 0).sort((a, b) => b[field] - a[field]).slice(0, ROWS.over);
        this._fillList($(id), rows.map((r) => ({ name: r.name, login: r.login, skin: r.skin, value: shortNumber(r[field]) })),
          'никого');
      }
    });
  }

  showLeaders(rows, channel = '') {
    const box = $('over-leaders'), list = $('over-leaders-list');
    list.textContent = '';
    box.hidden = !rows || !rows.length;
    if (box.hidden) return;
    rows.forEach((row, i) => {
      const item = el('li', row.channel === channel ? 'own' : '');
      item.title = row.channel + ': волна ' + row.wave + ', игроков ' + row.players;
      const top = el('span', 'lb-top'), best = el('span', 'lb-wave');
      top.innerHTML = medal(i + 1);
      best.append('Волна ', el('b', '', String(row.wave)));
      top.append(best);
      item.append(top, el('span', 'lb-name', streamerName(row)));
      list.append(item);
    });
    const fit = (tries) => {
      if (!list.clientWidth && tries > 0) return requestAnimationFrame(() => fit(tries - 1));
      list.querySelectorAll('.lb-name').forEach(fitName);
    };
    requestAnimationFrame(() => fit(120));
  }

  _fillList(list, rows, emptyText, unit = '') {
    list.textContent = '';
    if (!rows.length) list.append(el('li', 'empty', emptyText));
    rows.forEach((row, i) => {
      const member = this._game.members.get(row.login);
      const item = el('li', i === 0 ? 'first' : '');
      if (row.skin) item.append(image(heroUrl(row.skin), 'face'));
      item.append(this._starName(row.name, member ? member.star : ''));
      if (row.paragon) item.append(paragonTag(row.paragon));
      item.append(el('span', 'points', unit + row.value));
      list.append(item);
    });
  }

  _paintPause(game) {
    const rows = Array.from(game.members.values()).filter((m) => m.tower || m.held).map((m) => {
      const run = m.tower ? m.tower.run : m.held;
      return { login: m.login, name: m.name, skin: skinOf(m.cls, m.skills), damage: run.damage, kills: run.kills, assists: run.assists };
    });
    const best = (field) => rows.filter((row) => row[field] > 0).sort((a, b) => b[field] - a[field]).slice(0, ROWS.pause)
      .map((row) => ({ login: row.login, name: row.name, skin: row.skin, value: shortNumber(row[field]) }));
    const record = game.profiles.best, lists = [best('damage'), best('kills'), best('assists')];
    this._once('pause', JSON.stringify([lists, record]), () => {
      $('pause-record').textContent = record.waves
        ? 'Рекорд канала: ' + record.waves + ' ' + plural(record.waves, 'волна', 'волны', 'волн')
          + (record.players ? ' · в отряде было ' + record.players : '')
        : 'Рекорда пока нет';
      ['pause-damage', 'pause-kills', 'pause-assists'].forEach((id, k) => this._fillList($(id), lists[k], 'пока никого'));
    });
  }

  _slotView(index, slot, game) {
    let view = this._slots[index];
    if (view && view.id === slot.id) return view;
    const box = this._slotBox(index), member = game.members.get(slot.login), cls = member ? member.cls : 'sniper';
    box.className = 'slot busy';
    box.textContent = '';
    const who = el('div', 'who'), reel = el('div', 'reel'), strip = el('div', 'strip'), result = el('div', 'result');
    const cells = [];
    for (let i = 0; i < REEL.cells; i++) {
      const cell = prizeCell(i === REEL.result ? prizeOf(slot.outcome) : pick(PRIZES));
      strip.append(cell);
      cells.push(cell);
    }
    reel.append(strip, el('i', 'mark'));
    box.append(who, reel, result);
    const width = box.clientWidth || 262;
    const stop = REEL.result * REEL.width + REEL.width / 2 - width / 2 + (Math.random() - 0.5) * REEL.width * 0.5;
    view = { id: slot.id, box, who, strip, result, cells, stop, key: '' };
    this._slots[index] = view;
    return view;
  }

  _turnReels(game) {
    game.slots.forEach((slot, i) => {
      if (!slot) return;
      const view = this._slotView(i, slot, game);
      const progress = slot.phase === 'spin' ? Math.max(0, Math.min(1, 1 - slot.left / (slot.span || SPIN_TIME))) : 1;
      const eased = 1 - Math.pow(1 - progress, 3);
      view.strip.style.transform = 'translateX(' + (-view.stop * eased).toFixed(1) + 'px)';
      view.cells[REEL.result].classList.toggle('won', slot.phase !== 'spin');
    });
  }

  _slotBox(i) {
    let box = $('slot-' + i);
    if (!box) {
      box = el('div', 'slot');
      box.id = 'slot-' + i;
      $('slots').append(box);
    }
    return box;
  }

  _paintSlots(game) {
    for (let i = game.slots.length; $('slot-' + i); i++) {
      $('slot-' + i).hidden = true;
      this._slots[i] = null;
      this._keys['slot' + i] = '';
    }
    game.slots.forEach((slot, i) => {
      const box = this._slotBox(i);
      box.hidden = false;
      if (!slot) {
        this._slots[i] = null;
        this._once('slot' + i, 'idle', () => {
          box.className = 'slot';
          box.textContent = '';
          const idle = el('div', 'idle');
          idle.append('Свободно — пиши ', el('b', '', 'гача'));
          box.append(idle);
        });
        return;
      }
      const view = this._slotView(i, slot, game), member = game.members.get(slot.login);
      const key = [slot.id, slot.phase, slot.took].join();
      if (view.key === key) return;
      view.key = key;
      this._keys['slot' + i] = '';
      view.who.textContent = '';
      const name = member ? this._starName(member.name, member.star, member.color, 'nick') : el('span', '', slot.login);
      const kind = slot.outcome.kind;
      const verb = slot.phase === 'spin' ? ' крутит гачу…'
        : COIN_FINDS[kind] || (kind === 'particle' ? ' находит частицу бога!'
          : slot.outcome.first ? ' находит камень класса!' : ' находит камень навыка!');
      view.who.append(name, verb);
      view.result.textContent = '';
      view.box.classList.toggle('shown', slot.phase !== 'spin');
      if (slot.phase === 'spin') return;
      view.result.append(prizeCell(prizeOf(slot.outcome)));
      const prize = outcomeOf(kind), title = el('b', 'prize', slot.outcome.first ? prize.first : prize.name);
      title.style.color = prize.color;
      const what = kind === 'particle' ? 'навсегда, для парагона' : kind === 'stone' ? (slot.took ? 'выбор навыка — ниже'
        : 'все навыки класса уже есть') : '+' + slot.coins + ' ' + plural(slot.coins, 'монета', 'монеты', 'монет');
      view.result.append(title, el('div', 'now', what));
    });
  }

  _paintEffects(game) {
    const run = game.run || { now: [], next: [], effects: [] };
    const lasting = stackEffects(run.effects.map((e) => Object.assign({ kind: e.kind }, effectOf(e.kind, e.id))));
    const biome = game.battle && game.state !== 'over' ? game.battle.biome : '', rules = BIOME_RULES[biome];
    const resist = biome ? Math.round(resistOf(game.wave) * 100) : 0;
    const rows = (rules ? [['карта', { kind: 'biome', id: biome, name: rules.name, text: rules.text }]] : [])
      .concat(resist ? [['мобы', { kind: 'resist', id: 'resist', name: 'Закалка', text: 'оглушения, замедления, '
        + 'отбрасывания и уязвимость на ' + resist + '% слабее' }]] : [], run.now.map((e) => ['сейчас', e]),
      run.next.map((e) => ['дальше', e]), lasting.map((e) => ['до конца', e]), this._snowRow(game));
    this._once('effects', JSON.stringify(rows.map(([when, e]) => when + e.kind + e.id + e.text)), () => {
      const box = $('effects'), track = el('div', 'track');
      box.textContent = '';
      for (const [when, effect] of rows) {
        const row = el('div', 'effect ' + effect.kind), text = el('span'), name = el('b', '', effect.name);
        if (effect.kind === 'biome') name.style.color = BIOME_GLOW[effect.id];
        text.append(name, ' ' + effect.text);
        row.append(image(effectUrl(effect.kind, effect.id, 36)), el('i', 'when', when), text);
        track.append(row);
      }
      box.append(track);
      this._effectsRoll = null;
      if (!rows.length) box.append(el('div', 'empty', 'Пока нет. Перед волной может выпасть бафф или дебафф на всех.'));
    });
    this._scrollEffects();
  }

  _snowRow(game) {
    const stacks = game.battle && game.state !== 'over' ? game.battle.snow || 0 : 0, s = WATER.snow;
    if (!stacks) return [];
    const slow = Math.round(s.slow[Math.min(stacks, s.max) - 1] * 100);
    return [['погода', { kind: 'biome', id: 'snow', name: 'Снег ' + stacks + '/' + s.max, text: 'мобы на ' + slow
      + '% медленнее' + (stacks >= s.from ? '; изредка замерзают' : '; с ' + s.from + ' слоёв мобы изредка замерзают') }]];
  }

  _scrollEffects() {
    const box = $('effects'), track = box.querySelector('.track');
    if (!track) return;
    this._effectsRoll = this._effectsRoll || this._newRoll();
    const y = this._roll(this._effectsRoll, track.offsetHeight - box.clientHeight);
    track.style.transform = 'translateY(' + -y + 'px)';
  }

  _newRoll() {
    return { y: 0, dir: 1, wait: EFFECTS_ROLL.wait, at: this.clock };
  }

  _roll(roll, overflow, smooth = false) {
    const over = Math.max(0, overflow);
    const dt = Math.max(0, Math.min(0.25, this.clock - roll.at));
    roll.at = this.clock;
    if (over <= 0) {
      Object.assign(roll, { y: 0, dir: 1, wait: EFFECTS_ROLL.wait });
    } else if (roll.wait > 0) {
      roll.wait -= dt;
    } else {
      roll.y += roll.dir * EFFECTS_ROLL.speed * dt;
      if (roll.y >= over || roll.y <= 0) {
        roll.y = Math.max(0, Math.min(over, roll.y));
        roll.dir = -roll.dir;
        roll.wait = EFFECTS_ROLL.wait;
      }
    }
    return smooth ? Math.min(roll.y, over) : Math.round(Math.min(roll.y, over));
  }

  _paintPlayers(game) {
    const members = Array.from(game.members.values()).sort((a, b) => Number(a.asleep) - Number(b.asleep)
      || b.xp - a.xp || (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
    const list = $('players'), rows = Math.max(1, Math.floor((list.clientHeight || 200) / ROWS.player));
    const awake = members.filter((m) => !m.asleep).length, two = members.length > rows, fit = two ? rows * 2 : rows;
    const pages = Math.max(1, Math.ceil(awake / fit));
    const cycle = PLAYERS_HOLD + PLAYERS_SLIDE, page = pages > 1 ? Math.floor(this.clock / cycle) % pages : 0;
    this._roster = { pages, height: rows * ROWS.player, page };
    const chunk = (k) => members.slice((k % pages) * fit, (k % pages) * fit + fit);
    const visible = pages > 1 ? [chunk(page), chunk(page + 1)] : [chunk(0)];
    const key = JSON.stringify([fit, pages, page, visible.map((group) => group.map((m) => [m.login, m.cls,
      levelOf(m.xp), Math.floor(m.coins), m.weapon ? m.weapon.rarity : '', m.paragon, m.asleep]))]);
    $('players-count').textContent = members.length ? String(members.length) : '';
    this._once('players', key, () => {
      list.textContent = '';
      list.classList.toggle('two', two);
      list.classList.toggle('paged', pages > 1);
      if (!members.length) list.append(el('li', 'empty', 'Пока никого — напиши что-нибудь в чат'));
      const track = pages > 1 ? el('div', 'pages') : null;
      for (const group of visible) {
        const box = track ? el('div', 'page') : list;
        if (track) box.style.height = rows * ROWS.player + 'px';
        for (const m of group) {
          if (m.asleep) {
            const row = el('li', 'asleep');
            row.title = 'спит: любая команда — и снова в строю';
            row.append(image(heroUrl(skinOf(m.cls, m.skills)), 'face'), el('span', 'name', m.name),
              el('span', 'zzz', 'Zzz'));
            box.append(row);
            continue;
          }
          const row = el('li'), level = el('span', 'lvl', (two ? '' : 'ур. ') + levelOf(m.xp));
          level.style.background = gearColor(m.weapon);
          level.title = 'уровень';
          row.append(image(heroUrl(skinOf(m.cls, m.skills)), 'face'), this._starName(m.name, m.star, m.color));
          if (m.paragon) row.append(paragonTag(m.paragon));
          row.append(level, this._coins(m.coins));
          box.append(row);
        }
        if (track) track.append(box);
      }
      if (track) {
        const pane = el('div', 'page-window');
        pane.style.height = rows * ROWS.player + 'px';
        pane.append(track);
        list.append(pane);
      }
    });
    this._slidePlayers();
  }

  _slidePlayers() {
    const track = $('players').querySelector('.pages'), roster = this._roster;
    if (!track || !roster) return;
    const cycle = PLAYERS_HOLD + PLAYERS_SLIDE, phase = this.clock % cycle;
    const behind = roster.pages > 1 && Math.floor(this.clock / cycle) % roster.pages !== roster.page;
    const slide = behind ? 1 : roster.pages > 1 && phase > PLAYERS_HOLD ? (phase - PLAYERS_HOLD) / PLAYERS_SLIDE : 0;
    track.style.transform = 'translateY(' + (-easeInOut(slide) * roster.height).toFixed(1) + 'px)';
  }

  _paintCards(game, still) {
    this._paintLog(game, still);
    const notes = game.notes.filter((note) => note.kind === 'card').slice(-ROWS.cards);
    const box = $('cards');
    const wanted = new Set();
    for (const note of notes) {
      const member = game.members.get(note.login);
      if (!member) continue;
      const key = note.kind + ':' + note.login;
      wanted.add(key);
      let card = this._cards.get(key);
      if (!card || card.node.parentNode !== box) {
        if (card) card.node.remove();
        card = this._profileCard(member);
        card.id = note.id;
        if (!still) {
          card.node.classList.add('pop');
          card.node.addEventListener('animationend', () => card.node.classList.remove('pop'), { once: true });
        }
        this._cards.set(key, card);
        box.append(card.node);
      }
      card.update(member, game, note);
    }
    for (const [key, card] of this._cards) {
      if (wanted.has(key)) continue;
      card.node.remove();
      this._cards.delete(key);
    }
    this._fitCards(game, box);
    for (const card of this._cards.values()) {
      if (!card.inner) continue;
      card.roll = card.roll || this._newRoll();
      const y = this._roll(card.roll, card.inner.offsetHeight - card.pane.clientHeight);
      card.inner.style.transform = 'translateY(' + -y + 'px)';
    }
  }

  _fitCards(game, box) {
    const notes = Array.from(box.children);
    for (const card of notes.filter((node) => node.classList.contains('profile'))) {
      this._cardTall = Math.max(this._cardTall, card.offsetHeight);
    }
    if (box.id !== 'cards' || !box.clientHeight) {
      game.cardRoom = 1;
      return;
    }
    const others = notes.filter((node) => !node.classList.contains('profile'))
      .reduce((sum, node) => sum + node.offsetHeight + CARD_GAP, 0);
    const room = box.clientHeight - others + 1 + CARD_GAP;
    game.cardRoom = Math.max(1, Math.min(CARD_MOST, Math.floor(room / ((this._cardTall || CARD_TALL) + CARD_GAP))));
  }

  _paintLog(game, still) {
    const known = new Set(this._log.map((entry) => entry.id));
    for (const note of game.notes) {
      const member = game.members.get(note.login);
      if (!LOG_KINDS.has(note.kind) || known.has(note.id) || !member) continue;
      const weapon = member.weapon ? Object.assign({}, member.weapon) : null;
      this._log.unshift({ id: note.id, kind: note.kind, login: note.login, detail: note.detail || {}, weapon, fresh: !still });
    }
    this._log.length = Math.min(this._log.length, LOG_SIZE);
    this._once('log', this._log.map((entry) => entry.id).join(), () => {
      const box = $('notes');
      box.textContent = '';
      for (const entry of this._log) {
        const member = game.members.get(entry.login);
        if (member) box.append(this._logRow(member, entry));
        entry.fresh = false;
      }
    });
  }

  _logRow(member, entry) {
    const row = el('div', 'log ' + entry.kind + (entry.fresh ? ' pop' : '')), text = el('div', 'text');
    const nick = this._starName(member.name, member.star, member.color, 'nick'), detail = entry.detail;
    if (entry.kind === 'skill') {
      const skill = skillOf(member.cls, detail.skill);
      text.append(nick, ' ', el('b', 'what', skill ? skill.name : ''));
      if (skill && skill.brief) text.append(' ', el('span', 'desc', skill.brief));
    } else if (entry.kind === 'divine') {
      text.append(nick, ' ', el('b', 'what', 'божественное оружие'));
    } else if (entry.kind === 'legend') {
      const gear = el('b', 'what', 'легендарное оружие'), boon = boonOf(detail.boon);
      gear.style.color = rarityOf('legendary').color;
      text.append(nick, ' ', gear);
      if (boon) text.append(' ', el('span', 'desc', boon.text));
    } else {
      const gear = el('b', 'what', 'оружие +' + (detail.times || 1) + (detail.plus ? ' (+' + detail.plus + ')' : ''));
      if (entry.weapon) gear.style.color = rarityOf(entry.weapon.rarity).color;
      text.append(nick, ' ', gear);
    }
    row.append(image(heroUrl(skinOf(member.cls, member.skills), 64)), text);
    return row;
  }

  _profileCard(member) {
    const node = el('div', 'note profile'), top = el('div', 'top'), lvl = el('span', 'lvl');
    const coins = this._coins(0, true), relic = coins.querySelector('.relic');
    const marks = el('div', 'marks'), kind = el('div', 'kind'), gear = el('div', 'gear-box'), weapon = el('div', 'gear-slot');
    const count = el('b'), badge = el('span', 'skill-count');
    badge.append(image(markUrl('stone')), count);
    badge.title = 'камни навыка: взято / доступно на уровне';
    gear.append(weapon, badge);
    const mark = (kind, title) => {
      const box = el('span', 'mark'), text = el('span');
      box.append(image(markUrl(kind)), text);
      box.title = title;
      return [box, text];
    };
    const [spot, spotText] = mark('spot', 'клетка');
    const [dealt, dealtText] = mark('burst', 'урон в этой игре');
    const [kills, killText] = mark('sword', 'добивания в этой игре');
    const [helps, helpText] = mark('shield', 'помощь в этой игре');
    top.append(this._starName(member.name, member.star, member.color, 'nick'), lvl, spot);
    marks.append(dealt, kills, helps, coins);
    const face = image(heroUrl(skinOf(member.cls, member.skills), 64)), inner = el('div', 'inner');
    const pane = el('div', 'window');
    inner.append(face, top, marks, kind, gear);
    pane.append(inner);
    node.append(pane);
    const state = { kind: '', gear: null };
    return {
      node,
      inner,
      pane,
      roll: null,
      update: (m) => {
        const tower = m.tower;
        spot.hidden = dealt.hidden = kills.hidden = helps.hidden = !tower;
        spotText.textContent = tower ? cellName(tower.x, tower.y) : '';
        dealtText.textContent = tower ? shortNumber(tower.run.damage) : '';
        killText.textContent = tower ? String(tower.run.kills) : '';
        helpText.textContent = tower ? String(tower.run.assists) : '';
        const level = levelOf(m.xp);
        lvl.textContent = '';
        if (m.paragon) lvl.append(paragonTag(m.paragon));
        lvl.append('ур. ' + level);
        relic.hidden = !m.particle;
        coins.querySelector('.sum').textContent = String(Math.floor(m.coins));
        const skills = m.skills || [], might = mightOfMember(m), kindKey = JSON.stringify([m.cls, skills, might]);
        if (state.kind !== kindKey) {
          state.kind = kindKey;
          face.src = heroUrl(skinOf(m.cls, skills), 64);
          const cls = CLASS_BY_ID.get(m.cls), style = styleOf(m.cls, skills), name = el('b', 'cls', cls.name);
          name.style.color = cls.color;
          const title = el('span', 'kind-name');
          title.append(name);
          if (style) {
            const sub = el('b', 'cls', style.name);
            sub.style.color = cls.color;
            title.append(', ', sub);
          }
          kind.textContent = '';
          kind.append(title);
          kind.append(el('span', 'power', 'мощь '));
          kind.lastChild.append(mightTag(might));
        }
        const gearKey = m.weapon ? JSON.stringify([m.weapon.rarity, m.weapon.plus, m.weapon.boon]) : '';
        if (state.gear !== gearKey) {
          state.gear = gearKey;
          weapon.textContent = '';
          weapon.append(weaponLine(m.weapon));
        }
        const styled = CLASS_BY_ID.get(m.cls).styles ? 1 : 0, own = skills.length - (styleOf(m.cls, skills) ? 1 : 0);
        count.textContent = own + '/' + Math.max(0, stonesAt(level) - styled);
      },
    };
  }
}

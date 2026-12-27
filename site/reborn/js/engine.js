import { Battle, flier } from './battle.js';
import { readWord, trimJunk } from './typing.js';
import { BIOMES, OPEN_BIOMES, makeMap, parseCell, parseMove } from './field.js';
import { CLASSES, CLASS_BY_ID, STONES, STONE_CHANCE, choiceOf, roleOf, skillOf, skinOf } from './classes.js';
import { FINALE, PARAGON_KILLS, SLEEP_AFTER, SLEEP_IDLE, TICK, rollTempo, waveReward } from './balance.js';
import { DIVINE, PRICE, QUEUE_CAP, RUSH, SHOW_FAST, SHOW_TIME, SLOTS, SPIN_TIME, UPGRADE_PRICE, boonMods,
  makeWeapon, spin, upgrade } from './gacha.js';
import { LASTING, effectOf, rollEvent } from './events.js';

export const DEVELOPER = 'sumaizu';
export const HELPER = 'seruka';
const CONTROLS = [['пауза', 'pause'], ['дальше', 'next'], ['заново', 'restart'], ['сброс', 'reset'], ['ускорить', 'faster'],
  ['замедлить', 'slower']];
export const COMMANDS = new Map([['!чатоборона', 'rules']]
  .concat(CONTROLS.map(([word, action]) => ['!' + word, action]), CONTROLS.map(([word, action]) => ['!чатоборона-' + word, action])));
export const SPEED_WORDS = new Map([['ускорить', 'faster'], ['замедлить', 'slower']]);
export const SPEED_MAX = 5;
const PACE = ['скорость'];
export const SUMMIT_EVERY = FINALE.every;
export const SUMMIT_TIME = 60;
export const NAP_WAVES = 3;
const TREASURED = new Set(['legendary', DIVINE.id]);
const WISHES_MAX = 20;
const CANCEL = ['0', 'отмена', 'отменить'];
const ALL = ['все', 'всё'];
export const SQUAD = { least: 5, share: 0.5 };
export const ACTIONS = new Map([
  ['гача', 'spin'],
  ['профиль', 'card'],
  ['проф', 'card'],
  ['навыки', 'skills'],
  ['улучшить', 'upgrade'],
  ['реролл', 'reroll'],
  ['выбор', 'prefer'],
  ['сон', 'nap'],
]);
const ACTION_WORDS = Array.from(ACTIONS.keys());
const LOOSE_WORDS = ACTION_WORDS.filter((word) => word !== 'сон');
const CONTROL_WORDS = Array.from(COMMANDS.keys());
const PACE_WORDS = Array.from(SPEED_WORDS.keys());
export const STARS = new Map([
  ['sumaizu', 'rainbow'],
  ['sukoshissrb', 'white'],
  ['fra3a', 'thyme'],
  ['welovegames', 'heart'],
  ['higashi_vo', 'snow'],
  ['renozis', 'glare'],
  ['sulffur_', 'gem'],
  ['seruka', 'sakura'],
  ['noika__', 'lime'],
  ['mandarinko', 'mandarin'],
]);
export const BOTS = [
  'nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot', 'jeetbot', 'soundalerts', 'sery_bot',
  'kofistreambot', 'tangiabot', 'botisimo', 'lumiastream', 'streamstickers', 'creatisbot', 'own3d', 'dixperbro',
  'pokemoncommunitygame', 'songlistbot', 'pretzelrocks', 'restreambot', 'commanderroot', 'frostytoolsdotcom',
];
export const OVER_TIME = 60;
export const CARD_MIN = 10;
export const CARD_TIME = 20;
export const CARD_LONGEST = 30;
const CARD_HOLD = 0.5;
export const CARD_ROOM = 2;
export const SPIN_LIMIT = QUEUE_CAP;
export const NOTE_TIME = 4;
export const DIVINE_TIME = 5;
export const QUICK_WAVE = 10;
export const QUICK_PAUSE = 5;
export const ASCEND_TIME = 16;
export const PICK_TIME = 30;
export const TWIN_QUEUE = 3;
export const REROLL_PRICE = 100;
export const REROLL_CHOICES = 3;
export const SKILL_TIME = 5;
export const LOGGED = new Set(['skill', 'divine', 'upgrade', 'legend']);
export const SKILLS_TIME = 10;
export const HOLD_SHOW = 5;

const STEP_MAX = 1;
const EVENTS_MAX = 500;
const NO_MODS = { damage: 0, rate: 0, range: 0, crit: 0, coins: 0, haste: 0 };
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const INVISIBLE = /[\u200B\u200C\u200D\u2060\uFEFF\u00AD\u034F\u2800\u{E0000}]/gu;
const IGNORED = new Set(BOTS);
const NEAR_PATH = 1.5;

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function addMods(total, mods) {
  if (!mods) return total;
  for (const key of Object.keys(NO_MODS)) total[key] += mods[key] || 0;
  return total;
}

export class Profiles {
  constructor(storage = null, key = 'reborn.players') {
    this.storage = storage;
    this.key = key;
    this.data = new Map();
    this.best = { waves: 0, at: null, players: 0 };
    if (!storage) return;
    try {
      const saved = JSON.parse(storage.getItem(key) || '{}');
      for (const [login, entry] of Object.entries(saved.players || {})) {
        if (!entry || typeof entry !== 'object') continue;
        this.data.set(login, {
          name: String(entry.name || login),
          xp: Math.max(0, Number(entry.xp) || 0),
          kills: Math.max(0, Math.trunc(Number(entry.kills) || 0)),
          assists: Math.max(0, Math.trunc(Number(entry.assists) || 0)),
          paragon: Math.max(0, Math.trunc(Number(entry.paragon) || 0)),
          particle: entry.particle === true,
          slain: Math.max(0, Math.trunc(Number(entry.slain) || 0)),
        });
      }
      const best = saved.best || {};
      this.best = { waves: Math.max(0, Math.trunc(Number(best.waves) || 0)), at: Number(best.at) || null,
        players: Math.max(0, Math.trunc(Number(best.players) || 0)) };
    } catch (error) {
      this.data = new Map();
      this.best = { waves: 0, at: null, players: 0 };
    }
  }

  get size() {
    return this.data.size;
  }

  get(login) {
    return this.data.get(login) || null;
  }

  update(member) {
    const known = this.data.get(member.login);
    this.data.set(member.login, { name: member.name, xp: known ? known.xp : 0, kills: member.kills, assists: member.assists,
      paragon: member.paragon || 0, particle: Boolean(member.particle), slain: member.slain || 0 });
  }

  record(waves, players, at) {
    if (waves <= this.best.waves) return false;
    this.best = { waves, at, players };
    return true;
  }

  reset() {
    this.data = new Map();
    this.best = { waves: 0, at: null, players: 0 };
    this.save();
  }

  top(field, count) {
    const rows = Array.from(this.data, ([login, entry]) => ({ login, name: entry.name, value: entry[field] }))
      .filter((row) => row.value > 0)
      .sort((a, b) => b.value - a.value || byText(a.name.toLowerCase(), b.name.toLowerCase()));
    return count === undefined ? rows : rows.slice(0, count);
  }

  save() {
    if (!this.storage) return;
    try {
      const players = {};
      for (const [login, entry] of this.data) {
        players[login] = { name: entry.name, kills: entry.kills, assists: entry.assists };
        if (entry.xp) players[login].xp = entry.xp;
        if (entry.paragon) players[login].paragon = entry.paragon;
        if (entry.particle) players[login].particle = true;
        if (entry.slain) players[login].slain = entry.slain;
      }
      this.storage.setItem(this.key, JSON.stringify({ players, best: this.best }));
    } catch (error) {
      this.storage = null;
    }
  }
}

export const powerOf = (member) => (member.weapon ? member.weapon.power : 0) + (member.gift || 0);

const anchored = (member) => member.cls === 'mechanic' && member.skills.includes('turret')
  && member.skills.includes('giant');

export class Game {
  constructor(settings, profiles = null, { random = Math.random, clock = () => Date.now() / 1000,
    quiet = false } = {}) {
    this.s = Object.assign({}, settings);
    this.profiles = profiles || new Profiles();
    this.random = random;
    this.clock = clock;
    this.quiet = quiet;
    this.state = 'stopped';
    this.paused = false;
    this.left = 0;
    this.members = new Map();
    this.battle = null;
    this.wave = 0;
    this.games = 0;
    this.run = null;
    this.results = null;
    this.ascents = [];
    this.queue = [];
    this.slots = Array(SLOTS).fill(null);
    this.choices = [];
    this.notes = [];
    this.cards = [];
    this.rulesShown = false;
    this.speed = 1;
    this.cardRoom = CARD_ROOM;
    this.events = [];
    this.listeners = [];
    this._noteNo = 0;
    this._spinNo = 0;
    this._choiceNo = 0;
    this._carry = 0;
  }

  open() {
    if (this.state !== 'stopped') return false;
    this.paused = false;
    this._lobby();
    return true;
  }

  stop() {
    if (this.state === 'stopped') return;
    this._saveAll();
    this.state = 'stopped';
    this.paused = false;
    this.battle = null;
    this.queue = [];
    this.slots = Array(SLOTS).fill(null);
    this.choices = [];
    this._emit('stopped');
  }

  pause() {
    return this.setPaused(!this.paused);
  }

  showRules() {
    if (this.state === 'stopped') return false;
    this.rulesShown = true;
    this.setPaused(true);
    return true;
  }

  setPaused(paused) {
    if (this.state === 'stopped' || this.paused === paused) return false;
    this.paused = paused;
    if (!paused) this.rulesShown = false;
    this._emit(paused ? 'paused' : 'resumed');
    return true;
  }

  next() {
    if (this.state === 'stopped' || this.state === 'wave') return false;
    if (this.state === 'summit') {
      this.state = 'break';
      this.left = this.s.wave_pause;
      this._planEvent();
      this._emit('onward', { wave: this.wave });
      return true;
    }
    this.left = 0;
    return true;
  }

  setSpeed(speed) {
    if (speed === this.speed || speed < 1 || speed > SPEED_MAX) return false;
    this.speed = speed;
    this._emit('speed', { speed });
    return true;
  }

  faster() {
    return this.setSpeed(this.speed + 1);
  }

  slower() {
    return this.setSpeed(this.speed - 1);
  }

  restart() {
    if (this.state === 'stopped') return false;
    this._saveAll();
    this.paused = false;
    this._lobby();
    return true;
  }

  resetScores() {
    this.profiles.reset();
    for (const member of this.members.values()) {
      member.kills = 0;
      member.assists = 0;
      member.paragon = 0;
      member.particle = false;
      member.slain = 0;
      if (member.tower && this.battle) this.battle.refresh(member.tower);
    }
    this._emit('reset');
  }

  configure(settings) {
    this.s = Object.assign({}, settings);
  }

  step(dt) {
    if (this.state === 'stopped' || this.paused) return;
    const real = Math.min(Math.max(0, dt), STEP_MAX);
    if (this.choices.length) this._waitChoice(real);
    this.slots.forEach((slot, i) => {
      if (slot && slot.real && slot.phase === 'show' && (slot.left -= real) <= 0) this.slots[i] = null;
    });
    this._carry += Math.min(Math.max(0, dt), STEP_MAX) * this.speed;
    while (this._carry >= TICK) {
      this._carry -= TICK;
      this._tick(TICK);
      if (this.state === 'stopped' || this.paused) {
        this._carry = 0;
        break;
      }
    }
  }

  join(login, name = login, { color = null, cell = null } = {}) {
    if (this.state === 'stopped' || this.state === 'over') return null;
    login = String(login || '').toLowerCase();
    if (!login) return null;
    let member = this.members.get(login);
    if (member) {
      member.name = name;
      return member;
    }
    const saved = this.profiles.get(login);
    member = {
      login, name, color: COLOR_RE.test(String(color || '')) ? color : null,
      star: STARS.has(login) ? STARS.get(login) : null,
      kills: saved ? saved.kills : 0, assists: saved ? saved.assists : 0,
      paragon: saved ? saved.paragon : 0, particle: saved ? saved.particle : false,
      slain: saved && saved.slain || 0, coins: 0,
      cls: this._randomClass(), weapon: null, skills: [], tower: null,
      quiet: 0, activeAt: this.clock(), asleep: false, rest: 0, wishes: [], seat: null, held: null, left: null,
      extra: 0, unlocked: 0, gift: 0,
    };
    member.weapon = makeWeapon(this.random, member.cls);
    this.members.set(login, member);
    this.profiles.update(member);
    if (this.battle) this._place(member, cell && this.movable && this.battle.room(cell.x, cell.y) ? cell : null);
    this._emit('join', { login, name });
    return member;
  }

  feed(user, text, { mod = false, login = null, color = null } = {}) {
    const name = String(user || '').trim();
    const message = String(text || '').normalize('NFC').replace(INVISIBLE, '').trim();
    login = String(login || name).toLowerCase();
    if (!name || !message || this._ignored(login)) return null;
    if (this.state === 'stopped') return null;
    const words = message.toLowerCase().split(/\s+/), word = words[0], bare = word.replace(/^!/, ''), next = words[1] || '';
    const tail = (loose) => words.slice(1).map((part) => (readWord(part, ALL, loose) ? 'все' : readWord(part, CANCEL) || trimJunk(part)));
    const guess = tail(true), brief = guess.every((part) => part === 'все' || CANCEL.includes(part) || /^[\d,;]*$/.test(part));
    const rest = brief ? guess : tail(false);
    const action = ACTIONS.get(readWord(bare, ACTION_WORDS) || brief && readWord(bare, LOOSE_WORDS, true));
    const cell = action ? null : parseCell(message);
    const move = action || cell ? null : parseMove(message);
    const amount = rest.find((part) => /^\d+$/.test(part) || part === 'все');
    const pace = words.length === 2 && /^[1-9]$/.test(trimJunk(next)) && readWord(bare, PACE, true) ? Number(trimJunk(next)) : 0;
    const control = pace ? 'speed' : COMMANDS.get(readWord(word, CONTROL_WORDS, word[0] === '!' && !rest.length))
      || SPEED_WORDS.get(readWord(bare, PACE_WORDS, !rest.length));
    const owner = (Boolean(this.s.channel) && login === this.s.channel) || login === DEVELOPER;
    const other = owner && word[0] === '@' ? this._named(word.slice(1).replace(/[,:]+$/, '')) : null;
    const asked = other ? ACTIONS.get(readWord(next.replace(/^!/, ''), ACTION_WORDS)) : null;
    const all = amount === 'все', count = all ? Infinity : Math.max(1, Number(amount) || 1);
    const member = this.join(login, name, { color, cell: cell && this.movable ? cell : null });
    const number = (part) => (/^\d{1,2}$/.test(trimJunk(part)) ? Number(trimJunk(part)) : 0), digit = words.length === 1 ? number(word) : 0;
    const stones = this.picking.filter((item) => item.kind !== 'skills');
    const mine = member && digit ? stones.find((item) => item.login === member.login) : null;
    const theirs = other && number(next) ? stones.find((item) => item.login === other.login) : null;
    const choice = mine || theirs || null, picked = mine ? digit : theirs ? number(next) : 0;
    if (member && (action && action !== 'nap' || cell || control || asked && asked !== 'nap' || picked || move && owner)) {
      this._wake(member, cell && this.movable ? cell : null);
    }
    let done = null;
    if (this.state === 'lobby' && !picked && (owner || mod) && digit >= 1 && digit <= BIOMES.length && OPEN_BIOMES.includes(BIOMES[digit - 1])) {
      this._placing(BIOMES[digit - 1]);
      done = 'map';
    } else if (picked) {
      done = this._choose(choice, picked - 1);
    } else if (control) {
      done = this._allowed(control, mod, login) ? this._control(control, pace) : null;
    } else if (action === 'spin') {
      done = this.order(member, Math.min(SPIN_LIMIT, count));
    } else if (asked === 'card') {
      done = this._card(other);
    } else if (action === 'card') {
      done = member ? this._card(member) : null;
    } else if (asked === 'nap') {
      done = this.nap(other);
    } else if (asked === 'skills') {
      done = this.showSkills(other);
    } else if (action === 'skills') {
      done = member ? this.showSkills(member) : null;
    } else if (action === 'prefer') {
      done = member ? this.prefer(member, words.slice(1)) : null;
    } else if (action === 'nap') {
      done = this.nap(member);
    } else if (action === 'reroll') {
      done = this.reroll(member);
    } else if (action === 'upgrade') {
      done = this.improve(member, count);
    } else if (cell) {
      done = this.goTo(member, cell.x, cell.y) ? 'move' : null;
    } else if (move && owner) {
      done = this._shift(move.from, move.to);
    }
    return done;
  }

  _named(nick) {
    return this.members.get(nick) || Array.from(this.members.values()).find((m) => m.name.toLowerCase() === nick)
      || null;
  }

  get movable() {
    return Boolean(this.battle) && this.state !== 'over';
  }

  goTo(member, x, y) {
    if (!member || !this.movable || member.asleep) return false;
    if (member.tower && anchored(member)) {
      this._note('fixed', member);
      return false;
    }
    if (member.tower && member.tower.x === x && member.tower.y === y) return true;
    if (member.tower) return this.battle.move(member.tower, x, y);
    return Boolean(this._place(member, { x, y }));
  }

  improve(member, times = 1) {
    if (!member || !this.battle || member.asleep) return null;
    if (member.coins < UPGRADE_PRICE) {
      this._note('poor', member, NOTE_TIME, { price: UPGRADE_PRICE });
      return 'poor';
    }
    let done = 0, amount = 0, ascended = false, legend = false;
    for (; done < times && member.coins >= UPGRADE_PRICE; done++) {
      member.coins -= UPGRADE_PRICE;
      const up = upgrade(member.weapon, this.random);
      if (up.ascended) ascended = true;
      if (up.rose === 'legendary') legend = true;
      amount += up.amount;
    }
    this._refresh(member);
    if (legend && !ascended) this._note('legend', member, NOTE_TIME, { boon: member.weapon.boon });
    if (ascended) this._note('divine', member, DIVINE_TIME, { weapon: Object.assign({}, member.weapon) });
    else this._note('upgrade', member, NOTE_TIME, { amount, times: done, plus: member.weapon.plus });
    this._emit('upgraded', { login: member.login, amount });
    if (ascended) this._emit('divine', { login: member.login });
    return ascended ? 'divine' : 'upgraded';
  }

  _shift(from, to) {
    const tower = this.battle ? this.battle.towerAt(from.x, from.y) : null;
    if (!tower) return null;
    const other = this.battle.towerAt(to.x, to.y);
    if (other && other !== tower && this.movable) {
      const stuck = [tower, other].find((t) => anchored(t.player));
      if (stuck) this._note('fixed', stuck.player);
      return !stuck && this.battle.swap(tower, other) ? 'swap' : null;
    }
    return this.goTo(tower.player, to.x, to.y) ? 'move' : null;
  }

  reroll(member) {
    if (!member || member.asleep || member.skills.length || !['lobby', 'placing', 'wave', 'break'].includes(this.state)) return null;
    if (this.choices.some((choice) => choice.login === member.login && choice.kind !== 'skills')) return null;
    if (this.slots.some((slot) => slot && slot.login === member.login && slot.phase === 'spin' && slot.outcome.kind === 'stone')) return null;
    if (member.coins < REROLL_PRICE) {
      this._note('poor', member, NOTE_TIME, { price: REROLL_PRICE });
      return 'poor';
    }
    member.coins -= REROLL_PRICE;
    const pool = CLASSES.map((cls) => cls.id).filter((id) => id !== member.cls), classes = [];
    while (classes.length < REROLL_CHOICES && pool.length) classes.push(pool.splice(Math.floor(this.random() * pool.length), 1)[0]);
    this.choices.push({ id: ++this._choiceNo, kind: 'reroll', login: member.login, cls: member.cls, classes,
      left: PICK_TIME, span: PICK_TIME });
    this._emit('reroll', { login: member.login });
    return 'reroll';
  }

  _switchClass(member, cls) {
    member.cls = cls;
    member.skills = [];
    this.choices = this.choices.filter((choice) => choice.login !== member.login);
    if (member.tower) {
      const cell = { x: member.tower.x, y: member.tower.y };
      this.battle.remove(member.tower);
      member.tower = null;
      this._place(member, cell);
    }
    this._emit('rerolled', { login: member.login, cls: member.cls });
    return this._card(member, false) && 'reroll';
  }

  get pending() {
    return this.queue.reduce((sum, entry) => sum + entry.count, 0);
  }

  order(member, count = 1) {
    if (!member || !this.battle || member.asleep) return null;
    const waiting = this.queue.reduce((sum, entry) => sum + (entry.login === member.login ? entry.count : 0), 0);
    if (waiting >= QUEUE_CAP) {
      this._note('queue', member, NOTE_TIME, { waiting });
      return 'full';
    }
    const spins = Math.min(count, QUEUE_CAP - waiting, Math.floor(member.coins / PRICE));
    if (spins < 1) {
      this._note('poor', member, NOTE_TIME, { price: PRICE });
      return 'poor';
    }
    member.coins -= spins * PRICE;
    this.queue.push({ login: member.login, count: spins });
    this._emit('queued', { login: member.login });
    return 'queued';
  }

  get price() {
    return PRICE;
  }

  modsOf(member) {
    const total = Object.assign({}, NO_MODS);
    if (this.run) {
      for (const effect of this.run.now) addMods(total, effect.mods);
      addMods(total, this.run.mods);
    }
    total.power = powerOf(member);
    addMods(total, boonMods(member.weapon));
    const chosen = (member.skills || []).map((id) => skillOf(member.cls, id)).filter(Boolean);
    total.perks = chosen.filter((skill) => skill.perk !== null).map((skill) => skill.perk);
    total.runes = chosen.filter((skill) => skill.perk === null).map((skill) => skill.id);
    total.paragon = member.paragon || 0;
    total.look = skinOf(member.cls, member.skills || []);
    return total;
  }

  _control(command, pace) {
    if (command === 'speed') return this.setSpeed(pace) ? 'speed' : null;
    if (command === 'pause') return this.pause() ? 'pause' : null;
    if (command === 'rules') return this.showRules() ? 'rules' : null;
    if (command === 'next') return this.next() ? 'next' : null;
    if (command === 'restart') return this.restart() ? 'restart' : null;
    if (command === 'faster') return this.faster() ? 'faster' : null;
    if (command === 'slower') return this.slower() ? 'slower' : null;
    if (command === 'reset') {
      this.resetScores();
      return 'reset';
    }
    return null;
  }

  _randomClass() {
    return CLASSES[Math.floor(this.random() * CLASSES.length)].id;
  }

  _emit(kind, details = {}) {
    if (this.quiet) return;
    const event = Object.assign({ kind }, details);
    this.events.push(event);
    if (this.events.length > EVENTS_MAX) this.events.splice(0, this.events.length - EVENTS_MAX / 2);
    for (const listen of this.listeners) listen(event);
  }

  _note(kind, member, time = NOTE_TIME, detail = null) {
    if (this.quiet) return;
    if (!LOGGED.has(kind)) this.notes = this.notes.filter((note) => note.login !== member.login || note.kind !== kind);
    this.notes.push({ kind, login: member.login, left: time, detail, id: ++this._noteNo });
  }

  _card(member) {
    const shown = this._shownCards(), own = shown.find((note) => note.login === member.login);
    const waiting = this.cards.some((card) => card.login === member.login);
    if (own) Object.assign(own, { since: 0, left: CARD_TIME });
    else if (!waiting && shown.length >= this.cardRoom) this.cards.push({ login: member.login });
    else if (!waiting) this._showCard(member.login);
    this._emit('card', { login: member.login });
    return 'card';
  }

  showSkills(member) {
    if (!member || this.choices.some((choice) => choice.kind === 'skills' && choice.login === member.login)) return null;
    this.choices.push({ id: ++this._choiceNo, kind: 'skills', login: member.login, cls: member.cls, left: SKILLS_TIME,
      span: SKILLS_TIME });
    return 'skills';
  }

  _showCard(login) {
    const note = { kind: 'card', login, left: CARD_TIME, since: 0, detail: {}, id: ++this._noteNo };
    this.notes.push(note);
    return note;
  }

  _shownCards() {
    return this.notes.filter((note) => note.kind === 'card');
  }

  _turnCards() {
    const shown = this._shownCards(), room = Math.max(1, this.cardRoom);
    while (shown.length > room) {
      const last = shown.pop();
      this.notes.splice(this.notes.indexOf(last), 1);
      this.cards.unshift({ login: last.login });
    }
    while (this.cards.length && shown.length < room) {
      const next = this.cards.shift();
      if (this.members.has(next.login)) shown.push(this._showCard(next.login));
    }
  }

  _saveAll() {
    for (const member of this.members.values()) this.profiles.update(member);
    this.profiles.save();
  }

  _lobby() {
    this.games += 1;
    this.state = 'lobby';
    this.left = this.s.lobby;
    this.battle = null;
    this.wave = 0;
    this.results = null;
    this.ascents = [];
    this.queue = [];
    this.slots = Array(SLOTS).fill(null);
    this.choices = [];
    this.run = { number: this.games, mods: Object.assign({}, NO_MODS), foe: { hp: 0, speed: 0 }, lives: 0,
      effects: [], now: [], next: [], started: null };
    this.members = new Map();
    this._emit('lobby');
  }

  _placing(biome = null) {
    const open = biome || OPEN_BIOMES[Math.floor(this.random() * OPEN_BIOMES.length)];
    this.battle = new Battle(makeMap(this.random, open), { random: this.random, quiet: this.quiet,
      tempo: rollTempo(this.random) });
    this.battle.foe = this.run.foe;
    this._shiftLives(this.run.lives);
    for (const member of this.members.values()) this._place(member);
    this.state = 'placing';
    this.left = this.s.first_wave;
    this._planEvent();
    this._emit('map');
  }

  _place(member, cell = null) {
    if (cell && !this.battle.room(cell.x, cell.y, flier(member.skills))) return null;
    const spot = cell || this.battle.randomCell(NEAR_PATH);
    if (!spot) return null;
    member.tower = this.battle.place(member, member.cls, spot.x, spot.y, this.modsOf(member), member.left);
    if (member.tower) member.left = null;
    return member.tower;
  }

  _refresh(member) {
    if (member.tower && this.battle) this.battle.setMods(member.tower, this.modsOf(member));
  }

  _shiftLives(amount) {
    if (!amount || !this.battle) return;
    if (amount > 0) this.battle.maxLives += amount;
    this.battle.lives = Math.max(1, Math.min(this.battle.maxLives, this.battle.lives + amount));
  }

  _startWave() {
    this.wave += 1;
    this.state = 'wave';
    if (this.run.started === null) this.run.started = this.battle.time;
    this.run.now = this.run.next.filter((effect) => !LASTING.has(effect.kind));
    for (const effect of this.run.next.filter((known) => LASTING.has(known.kind))) this._lasting(effect);
    this.run.next = [];
    const sleep = Math.max(0, ...this.run.now.map((effect) => effect.sleep || 0));
    for (const member of this.members.values()) {
      if (!member.tower) continue;
      this._refresh(member);
      if (!sleep) continue;
      member.tower.busy = Math.max(member.tower.busy, this.battle.time + sleep);
      member.tower.napUntil = this.battle.time + sleep;
    }
    this.battle.startWave(this.wave, this.battle.towers.length);
    if (this.wave % FINALE.every === 0 && this.speed !== 1) {
      this.speed = 1;
      this._emit('speed', { speed: 1 });
    }
    this._emit('wave', { wave: this.wave });
  }

  _endWave() {
    this.battle.endWave();
    if (this.run.now.length) {
      this.run.now = [];
      for (const member of this.members.values()) this._refresh(member);
    }
    const reward = waveReward(this.wave);
    for (const member of this.members.values()) {
      if (!member.tower) continue;
      member.coins += reward.coins;
      member.tower.run.coins += reward.coins;
    }
    for (const member of this.members.values()) {
      if (member.asleep) member.rest = Math.max(0, member.rest - 1);
      if (!member.tower) continue;
      member.quiet += 1;
      if (member.quiet >= SLEEP_AFTER && this.clock() - (member.activeAt || 0) >= SLEEP_IDLE) this._sleep(member);
    }
    this._saveAll();
    this.state = 'break';
    const quick = this.battle.time - this.battle.lastSpawn < QUICK_WAVE;
    this.left = quick ? Math.min(QUICK_PAUSE, this.s.wave_pause) : this.s.wave_pause;
    this._planEvent();
    if (this.battle.treasures) {
      this.battle.treasures = 0;
      this.run.next.push(Object.assign({ kind: 'buff', treasure: true }, effectOf('buff', 'gold')));
      this._emit('event', { type: 'buff', id: 'gold' });
    }
    this._emit('cleared', { wave: this.wave, coins: reward.coins });
    if (this.wave % SUMMIT_EVERY === 0) {
      this.state = 'summit';
      this.left = SUMMIT_TIME;
      this.run.next = [];
      this._emit('summit', { wave: this.wave });
    }
    if (!this.ascents.length) return;
    this.after = { state: this.state, left: this.left };
    this.state = 'ascend';
    this.left = ASCEND_TIME * this.ascents.length;
    for (const ascent of this.ascents) this._emit('paragon', { login: ascent.login, paragon: ascent.to });
  }

  _over(victory = false) {
    const passed = victory ? this.wave : this.wave - 1, players = this.battle.towers.length;
    const record = this.profiles.record(passed, players, this.clock());
    this._saveAll();
    const runOf = (m) => (m.tower ? m.tower.run : m.held);
    const rows = Array.from(this.members.values()).filter(runOf).map((m) => ({
      login: m.login, name: m.name, cls: m.cls, skin: skinOf(m.cls, m.skills || []), role: roleOf(m.cls, m.skills || []),
      kills: runOf(m).kills,
      assists: runOf(m).assists, damage: runOf(m).damage,
    }));
    const time = this.battle.time - this.run.started;
    const squad = Array.from(this.members.values()).filter((m) => m.tower && (m.present || 0) >= time * SQUAD.share).length;
    this.results = { passed, players, squad, record, time, rows, victory };
    this.ascents = [];
    this.state = 'over';
    this.left = OVER_TIME;
    if (this.speed !== 1) {
      this.speed = 1;
      this._emit('speed', { speed: 1 });
    }
    this.queue = [];
    this.slots = Array(SLOTS).fill(null);
    this.choices = [];
    this._emit('over', { passed, record });
  }

  _unlock(slayers) {
    for (const member of this.members.values()) {
      if (!slayers.includes(member.tower) || member.unlocked === this.wave) continue;
      member.unlocked = this.wave;
      member.extra += 1;
    }
  }

  _crown(slayers) {
    for (const member of this.members.values()) {
      const weapon = member.weapon;
      if (!slayers.includes(member.tower) || !weapon || weapon.rarity !== DIVINE.id) continue;
      member.slain += 1;
      if (!member.particle && member.slain < PARAGON_KILLS) {
        this.profiles.update(member);
        continue;
      }
      this.ascents.push({ login: member.login, name: member.name, star: member.star, color: member.color, cls: member.cls,
        skin: skinOf(member.cls, member.skills), from: member.paragon, to: member.paragon + 1 });
      member.paragon += 1;
      member.particle = false;
      member.slain = 0;
      this._refresh(member);
      this.profiles.update(member);
    }
    this.profiles.save();
  }

  get ascent() {
    if (this.state !== 'ascend' || !this.ascents.length) return null;
    const count = this.ascents.length, elapsed = Math.max(0, ASCEND_TIME * count - this.left);
    const index = Math.min(count - 1, Math.floor(elapsed / ASCEND_TIME));
    return Object.assign({ index, t: elapsed - index * ASCEND_TIME }, this.ascents[index]);
  }

  _tick(dt) {
    this._gacha(dt);
    if (this.notes.length) {
      for (const note of this.notes) {
        note.left -= dt;
        if (note.kind === 'card') note.since += dt;
      }
      const shown = this._shownCards();
      if (this.cards.length && shown.length >= this.cardRoom) {
        shown.filter((note) => note.since >= CARD_MIN).sort((a, b) => b.since - a.since).slice(0, this.cards.length)
          .forEach((note) => {
            note.left = 0;
          });
      }
      if (!this.cards.length) for (const note of shown) if (note.left <= 0 && note.since < CARD_LONGEST) note.left = CARD_HOLD;
      this.notes = this.notes.filter((note) => note.left > 0 && this.members.has(note.login));
    }
    this._turnCards();
    if (this.battle && this.state !== 'over' && this.state !== 'ascend') {
      this.battle.step(dt);
      if (this.battle.slayers) {
        this._unlock(this.battle.slayers);
        this._crown(this.battle.slayers);
        this.battle.slayers = null;
      }
      if (this.run.started !== null) for (const m of this.members.values()) if (m.tower) m.present = (m.present || 0) + dt;
    }
    if (this.state === 'wave') {
      if (this.battle.lives <= 0 && !this.battle.ward) this._over();
      else if (this.battle.cleared) this._endWave();
      return;
    }
    this.left -= this.state === 'summit' || this.state === 'ascend' ? dt / this.speed : dt;
    if (this.left > 0) return;
    if (this.state === 'lobby') this._placing();
    else if (this.state === 'summit') this._over(true);
    else if (this.state === 'placing' || this.state === 'break') this._startWave();
    else if (this.state === 'ascend') {
      this.ascents = [];
      Object.assign(this, this.after);
    } else if (this.state === 'over') this._lobby();
  }

  _gacha(dt) {
    while (this.slots.length < SLOTS) this.slots.push(null);
    this.slots.forEach((slot, i) => {
      if (!slot || slot.real && slot.phase === 'show') return;
      slot.left -= dt;
      if (slot.phase === 'spin') {
        if (slot.left <= 0) this._apply(slot);
        return;
      }
      if (slot.left <= 0) this.slots[i] = null;
    });
    for (let i = 0; i < this.slots.length && this.queue.length && this.battle; i++) {
      if (this.slots[i]) continue;
      const spinning = new Set(this.slots.filter(Boolean).map((slot) => slot.login));
      const next = Math.max(0, this.queue.findIndex((entry) => !spinning.has(entry.login)));
      const entry = this.queue[next], member = this.members.get(entry.login);
      entry.count -= 1;
      if (entry.count <= 0) this.queue.splice(next, 1);
      if (!member) continue;
      const left = this.pending >= RUSH.queue ? RUSH.spin : SPIN_TIME, stone = this._stoneDue(member);
      this.slots[i] = { id: ++this._spinNo, login: member.login, outcome: spin(this.random, member.cls,
        { particle: member.particle, stone,
          first: stone > 0 && !member.skills.length && !this._stonesAhead(member) }), phase: 'spin', left, span: left };
      this._emit('spin', { login: member.login });
    }
  }

  _planEvent() {
    if (this.battle) this.battle.planFamily(this.wave + 1);
    const event = rollEvent(this.random);
    this.run.next = event ? [event] : [];
    if (event) this._emit('event', { type: event.kind, id: event.id });
  }

  _apply(slot) {
    const member = this.members.get(slot.login), outcome = slot.outcome;
    slot.phase = 'show';
    slot.left = this.pending >= RUSH.queue ? RUSH.show : this.queue.length ? SHOW_FAST : SHOW_TIME;
    if (!member) return;
    if (outcome.kind === 'particle') {
      slot.took = true;
      member.particle = true;
      this.profiles.update(member);
      this.profiles.save();
      this._emit('particle', { login: member.login });
      return;
    }
    if (outcome.kind === 'stone') {
      slot.took = this._poolOf(member, member.cls).some((option) => option.state === 'open');
      if (!slot.took) return;
      Object.assign(slot, { real: true, left: HOLD_SHOW });
      const choice = { id: ++this._choiceNo, login: member.login, cls: member.cls, left: PICK_TIME, span: PICK_TIME };
      this.choices.push(choice);
      this._emit('stone', { login: member.login });
      this._grant(member, choice);
      return;
    }
    if (outcome.power) {
      slot.took = true;
      member.gift += outcome.power;
      this._refresh(member);
      this._emit('gift', { login: member.login, power: outcome.power });
      return;
    }
    if (outcome.coins) {
      slot.took = true;
      slot.coins = outcome.coins;
      member.coins += slot.coins;
      this._emit('jackpot', { login: member.login, coins: slot.coins, prize: outcome.kind });
    }
  }

  get choice() {
    return this.choices[0] || null;
  }

  get picking() {
    return this.choices.filter((choice, i) => i === 0 || choice.shown);
  }

  get panels() {
    const panels = [];
    for (const choice of this.picking) {
      const host = choice.mate ? panels.find((panel) => panel[0].id === choice.mate) : null;
      if (host && host.length < 2) host.push(choice);
      else panels.push([choice]);
    }
    return panels;
  }

  _styling(choice) {
    return choice.kind === 'reroll' || choice.kind !== 'skills'
      && this.optionsOf(choice).some((option) => option.skill.kind === 'style');
  }

  _showChoices() {
    if (!this.choices.length) return;
    const limit = this.s.webcam === 'none' ? 2 : 1;
    this.choices[0].shown = true;
    const hide = (choice) => Object.assign(choice, { shown: false, mate: null });
    for (const panel of this.panels.slice(limit)) panel.forEach(hide);
    for (const choice of this.picking) {
      if (choice.mate && !this.panels.some((panel) => panel[0].id === choice.mate)) choice.mate = null;
    }
    const seated = (choice) => this.picking.some((item) => item.login === choice.login);
    const waiting = this.choices.filter((choice) => !seated(choice));
    if (this.panels.length < limit && new Set(waiting.map((choice) => choice.login)).size > TWIN_QUEUE) waiting[0].shown = true;
    for (const panel of this.panels) {
      if (panel.length > 1 || !this._styling(panel[0])) continue;
      const mate = this.choices.find((choice) => !choice.shown && !seated(choice) && this._styling(choice));
      if (!mate) continue;
      this.choices.splice(this.choices.indexOf(mate), 1);
      this.choices.splice(this.choices.indexOf(panel[0]) + 1, 0, Object.assign(mate, { shown: true, mate: panel[0].id }));
    }
    for (const choice of this.picking) {
      if (choice.called || choice.kind === 'skills') continue;
      choice.called = true;
      this._emit('turn', { login: choice.login, pick: choice.kind === 'reroll' ? 'reroll' : this._styling(choice) ? 'style' : 'skill' });
    }
  }

  _stonesAhead(member) {
    return this.slots.filter((slot) => slot && slot.login === member.login && slot.phase === 'spin'
      && slot.outcome.kind === 'stone').length + this.choices.filter((c) => c.login === member.login && !c.kind).length;
  }

  _stoneDue(member) {
    if (this.choices.some((c) => c.login === member.login && c.kind === 'reroll')) return 0;
    const ahead = this._stonesAhead(member), taken = member.skills.length + ahead;
    if (taken >= STONES + member.extra) return 0;
    const open = this.optionsOf({ login: member.login, cls: member.cls }).filter((option) => option.state === 'open');
    const room = open.reduce((sum, { skill, count }) => sum + (skill.kind === 'style' ? Infinity : (skill.max || 1) - count), 0);
    if (room <= ahead) return 0;
    if (!taken) return STONE_CHANCE.first;
    return taken === 1 && CLASS_BY_ID.get(member.cls).styles ? STONE_CHANCE.second : STONE_CHANCE.next;
  }

  openOf(choice) {
    return this.optionsOf(choice).map((option, i) => (option.state === 'open' ? i : -1)).filter((i) => i >= 0);
  }

  _poolOf(member, cls) {
    const battle = this.battle, shut = new Set();
    if (battle && battle.rules.calm && cls === 'frost') ['rain', 'snow'].forEach((id) => shut.add(id));
    return choiceOf(cls, member.skills).filter(({ skill }) => !shut.has(skill.id));
  }

  optionsOf(choice) {
    const member = this.members.get(choice.login);
    if (!member || member.cls !== choice.cls) return [];
    if (choice.kind === 'reroll') {
      return choice.classes.map((id) => {
        const cls = CLASS_BY_ID.get(id);
        return { skill: { id, kind: 'class', name: cls.name, brief: cls.summary.split(';')[0], color: cls.color },
          state: 'open', count: 0 };
      });
    }
    const held = new Set();
    for (const other of this.members.values()) if (other !== member) for (const id of other.skills) held.add(id);
    return this._poolOf(member, choice.cls).map((option) => (option.state === 'open' && option.skill.shared
      && held.has(option.skill.id) ? Object.assign({}, option, { state: 'taken', other: true }) : option));
  }

  _waitChoice(dt) {
    this._showChoices();
    for (const choice of this.picking) {
      choice.left -= dt;
      if (choice.left > 0) continue;
      const at = this.choices.indexOf(choice);
      if (choice.kind === 'skills') {
        this.choices.splice(at, 1);
        continue;
      }
      if (!choice.late) {
        Object.assign(choice, { late: true, left: PICK_TIME, shown: false, mate: null });
        this.choices.push(this.choices.splice(at, 1)[0]);
        this._emit('late', { login: choice.login });
        continue;
      }
      const open = this.openOf(choice);
      if (!open.length) this.choices.splice(at, 1);
      else this._choose(choice, open[Math.floor(this.random() * open.length)], true);
    }
    this._showChoices();
  }

  prefer(member, words) {
    const parts = words.join(' ').split(/[\s,;]+/).map(trimJunk).filter(Boolean);
    if (parts.length && readWord(parts[0], CANCEL)) {
      member.wishes = [];
      return 'prefer';
    }
    const end = parts.findIndex((part) => !/^\d{1,2}$/.test(part));
    const numbers = (end < 0 ? parts : parts.slice(0, end)).map(Number).filter((number) => number > 0);
    if (!numbers.length) return null;
    member.wishes = numbers.slice(0, WISHES_MAX);
    let done = null;
    for (const choice of this.choices.filter((item) => item.login === member.login && item.kind !== 'skills'
      && (item.kind !== 'reroll' || this.picking.includes(item)))) done = this._grant(member, choice) || done;
    return done || 'prefer';
  }

  _grant(member, choice) {
    const wish = member.wishes.shift();
    return wish ? this._choose(choice, wish - 1) : null;
  }

  _choose(choice, index, auto = false) {
    const option = this.optionsOf(choice)[index], member = this.members.get(choice.login);
    if (!option || option.state !== 'open') return null;
    this.choices.splice(this.choices.indexOf(choice), 1);
    if (choice.kind === 'reroll') {
      if (member.skills.length) {
        member.coins += REROLL_PRICE;
        return null;
      }
      this._switchClass(member, option.skill.id);
      return 'reroll';
    }
    const skill = option.skill;
    member.skills.push(skill.id);
    this._refresh(member);
    this._note('skill', member, SKILL_TIME, { skill: skill.id, auto, style: skill.kind === 'style' });
    this._emit('skill', { login: member.login, skill: skill.id, auto });
    return 'skill';
  }

  nap(member) {
    if (!member || !member.tower || !this.battle) return null;
    this._sleep(member, NAP_WAVES);
    return 'sleep';
  }

  _sleep(member, rest = 0) {
    const tower = member.tower, coins = member.coins;
    member.seat = { x: tower.x, y: tower.y };
    member.held = tower.run;
    member.asleep = true;
    member.rest = rest;
    member.tower = null;
    member.left = tower;
    this.battle.leave(tower);
    const awake = Array.from(this.members.values()).filter((m) => m.tower);
    const shared = awake.length > 0 && coins > 0 && !(member.weapon && TREASURED.has(member.weapon.rarity));
    if (shared) {
      for (const m of awake) m.coins += coins / awake.length;
      member.coins = 0;
    }
    this._emit('sleep', { login: member.login, coins: shared ? coins : 0, waves: rest });
  }

  _wake(member, cell = null) {
    member.quiet = 0;
    member.activeAt = this.clock();
    if (!member.asleep || !this.battle || member.rest > 0) return;
    member.asleep = false;
    const free = (spot) => (spot && this.battle.room(spot.x, spot.y, flier(member.skills)) ? spot : null);
    this._place(member, anchored(member) ? free(member.seat) || this._besideSeat(member, free) : free(cell)
      || free(member.seat));
    if (member.tower && member.held) Object.assign(member.tower.run, member.held);
    member.held = null;
    if (this.state === 'wave') this.battle.reinforce();
    this._emit('awake', { login: member.login });
  }

  _besideSeat(member, free) {
    if (!member.seat) return null;
    const near = [];
    for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
      const spot = free({ x: member.seat.x + dx, y: member.seat.y + dy });
      if (spot) near.push(spot);
    }
    return near.length ? near[Math.floor(this.random() * near.length)] : null;
  }

  _ignored(login) {
    return IGNORED.has(login) || (login === HELPER && Boolean(this.s.channel) && this.s.channel !== DEVELOPER);
  }

  _allowed(control, mod, login) {
    if (login === DEVELOPER) return control !== 'reset' || this.s.channel === DEVELOPER;
    return Boolean(mod && this.s.chat_commands);
  }

  _lasting(effect) {
    const against = this.run.effects.findIndex((held) => held.id === effect.opposite);
    if (against >= 0) {
      const held = this.run.effects.splice(against, 1)[0];
      this._bend(effectOf(held.kind, held.id), -1);
      for (const m of this.members.values()) this._refresh(m);
      this._emit('cancel', { id: effect.id, against: held.id });
      return;
    }
    this.run.effects.push({ kind: effect.kind, id: effect.id });
    this._bend(effect, 1);
    if (effect.lives) {
      if (this.battle) this._shiftLives(effect.lives);
      else this.run.lives += effect.lives;
    }
    for (const m of this.members.values()) this._refresh(m);
    this._emit('global', { kind: effect.kind, id: effect.id });
  }

  _bend(effect, sign) {
    if (effect.mods) for (const key of Object.keys(effect.mods)) this.run.mods[key] += sign * effect.mods[key];
    if (effect.foe) {
      this.run.foe.hp += sign * (effect.foe.hp || 0);
      this.run.foe.speed += sign * (effect.foe.speed || 0);
    }
  }
}

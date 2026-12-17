import { BIOME_RULES } from './balance.js';
import { CLASS_BY_ID, skillOf } from './classes.js';

const STATS_URL = 'https://gos-stats.smayztv.workers.dev';
const SITE = 'gamesonstream.ru';
const ROOM_RE = /^\d+$/;
const BOARD_MAX = 50;

export function playNote(game, settings, embedded, room) {
  if (!settings.channel || !ROOM_RE.test(room || '')) return null;
  return { game, channel: settings.channel, mode: settings.mini ? 'mini' : settings.webcam, place: embedded ? 'browser' : 'obs',
    room, bot: settings.chat_bot !== false };
}

export const onSite = (host = location.hostname) => host === SITE || host === 'www.' + SITE;

function send(path, note, host) {
  if (!note || !onSite(host)) return false;
  return fetch(STATS_URL + path, { method: 'POST', keepalive: true, body: JSON.stringify(note) }).catch(() => {});
}

export function reportPlay(note, host = location.hostname) {
  return send('/hit', note, host);
}

export function runNote(settings, room, results, name = '') {
  if (!settings.channel || !ROOM_RE.test(room || '') || !results || results.passed < 1 || results.players < 1) return null;
  return { game: 'reborn', channel: settings.channel,
    name: name.toLowerCase() === settings.channel ? name : settings.channel, room, wave: results.passed, players: results.players,
    squad: results.squad || 0,
    seconds: Math.round(results.time), victory: Boolean(results.victory),
    board: (results.rows || []).map((row) => ({ name: row.name, cls: row.role ? row.role.cls : '',
      style: row.role ? row.role.style : '', damage: Math.round(row.damage), kills: row.kills, assists: row.assists })).sort((a, b) => b.damage - a.damage).slice(0, BOARD_MAX) };
}

export async function loadLeaders(fetcher = fetch) {
  const response = await fetcher(STATS_URL + '/leaders?game=reborn', { cache: 'no-store' });
  if (!response.ok) throw new Error('leaders ' + response.status);
  const rows = await response.json();
  return Array.isArray(rows) ? rows : [];
}

export function reportRun(note, host = location.hostname) {
  return send('/run', note, host);
}

export class PlayTracker {
  constructor(every, clock = () => Date.now() / 1000) {
    this.every = every;
    this.clock = clock;
    this.busy = false;
    this.last = -Infinity;
  }

  played() {
    this.busy = true;
    return this.clock() - this.last >= this.every;
  }

  take() {
    if (!this.busy) return false;
    this.busy = false;
    this.last = this.clock();
    return true;
  }
}

export function chatNote(game, settings, room, said) {
  if (!said || !settings.channel || settings.chat_bot === false || !ROOM_RE.test(room || '')) return null;
  return { game, channel: settings.channel, room, kind: said.kind, data: said.data };
}

export function reportChat(note, host = location.hostname) {
  return send('/event', note, host);
}

export function chatEvent(event, game) {
  const nameOf = (login) => {
    const member = login ? game.members.get(login) : null;
    return member ? member.name : login || '';
  };
  if (event.kind === 'map') {
    const rules = game.battle ? BIOME_RULES[game.battle.biome] : null;
    return { kind: 'старт', data: { map: rules ? rules.name : '' } };
  }
  if (event.kind === 'over') return { kind: event.record ? 'рекорд' : 'конец', data: { wave: event.passed } };
  if (event.kind === 'summit') return { kind: 'диабло', data: { wave: event.wave } };
  if (event.kind === 'paragon') return { kind: 'парагон', data: { nick: nameOf(event.login), level: event.paragon } };
  if (event.kind === 'divine') return { kind: 'божественное', data: { nick: nameOf(event.login) } };
  if (event.kind === 'particle') return { kind: 'частица', data: { nick: nameOf(event.login) } };
  if (event.kind === 'rerolled') {
    const cls = CLASS_BY_ID.get(event.cls);
    return { kind: 'реролл', data: { nick: nameOf(event.login), cls: cls ? cls.name : '' } };
  }
  if (event.kind === 'skill') {
    const member = game.members.get(event.login), skill = member ? skillOf(member.cls, event.skill) : null;
    if (!skill) return null;
    if (skill.kind === 'style') {
      const cls = CLASS_BY_ID.get(member.cls);
      return { kind: 'подкласс', data: { nick: member.name, style: skill.name, cls: cls ? cls.name : '' } };
    }
    return { kind: 'навык', data: { nick: member.name, skill: skill.name } };
  }
  return null;
}

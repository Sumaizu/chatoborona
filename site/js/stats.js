import { CLASS_BY_ID } from './classes.js';

const STATS_URL = 'https://gos-stats.smayztv.workers.dev';
const SITE = 'gamesonstream.ru';
const ROOM_RE = /^\d+$/;

export function playNote(game, settings, embedded, room) {
  if (!settings.channel || !ROOM_RE.test(room || '')) return null;
  return { game, channel: settings.channel, mode: settings.mini ? 'mini' : settings.webcam, place: embedded ? 'browser' : 'obs',
    room, bot: settings.chat_bot !== false };
}

function send(path, note, host) {
  if (!note || (host !== SITE && host !== 'www.' + SITE)) return false;
  fetch(STATS_URL + path, { method: 'POST', keepalive: true, body: JSON.stringify(note) }).catch(() => {});
  return true;
}

export function reportPlay(note, host = location.hostname) {
  return send('/hit', note, host);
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
  if (event.kind === 'map') return { kind: 'старт', data: {} };
  if (event.kind === 'over') return { kind: event.record ? 'рекорд' : 'конец', data: { wave: event.passed } };
  if (event.kind === 'summit') return { kind: 'диабло', data: { wave: event.wave } };
  if (event.kind === 'paragon') return { kind: 'парагон', data: { nick: nameOf(event.login), level: event.paragon } };
  if (event.kind === 'divine') return { kind: 'божественное', data: { nick: nameOf(event.login) } };
  if (event.kind === 'particle') return { kind: 'частица', data: { nick: nameOf(event.login) } };
  if (event.kind === 'rerolled') {
    const cls = CLASS_BY_ID.get(event.cls);
    return { kind: 'реролл', data: { nick: nameOf(event.login), cls: cls ? cls.name : '' } };
  }
  return null;
}

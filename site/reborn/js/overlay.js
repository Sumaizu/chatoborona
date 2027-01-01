import { TwitchChat } from './chat.js';
import { clean, fromQuery } from './config.js';
import { demoGame } from './demo.js';
import { Game, Profiles } from './engine.js';
import { showNotice } from './notice.js';
import { playAll } from './sound.js';
import {
  PlayTracker, chatEvent, chatNote, loadLeaders, onSite, playNote, reportChat, reportPlay, reportRun, runNote,
} from './stats.js';
import { View } from './view.js';

const CODE = /\.(html|css|js)$/;
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const UPDATE_CHECK_SECONDS = LOCAL ? 5 : 300;
const STATS_EVERY_SECONDS = 600;
const STEP_MS = 50;
const FRAME_MAX = 0.1;
const FRAME_MIN_MS = 12;
const EMBEDDED = new URLSearchParams(location.search).get('embed') === '1';

const fileUrl = (name) => new URL(name, location.href).href;

function browserStorage() {
  try {
    localStorage.getItem('reborn');
    return localStorage;
  } catch (error) {
    return null;
  }
}

function watchVisibility(onShow, onHide) {
  const pageShown = () => document.visibilityState !== 'hidden';
  const report = (shown) => (shown ? onShow() : onHide());
  document.addEventListener('visibilitychange', () => report(pageShown()));
  window.addEventListener('obsSourceVisibleChanged', (event) => report(Boolean(event.detail && event.detail.visible)));
  if (pageShown()) onShow();
}

function codeFiles() {
  const files = new Set([fileUrl('overlay.html')]);
  for (const entry of performance.getEntriesByType('resource')) {
    const url = new URL(entry.name);
    if (url.origin === location.origin && CODE.test(url.pathname)) files.add(url.origin + url.pathname);
  }
  return Array.from(files).sort();
}

async function fileMarks(files) {
  const marks = await Promise.all(files.map(async (url) => {
    const response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (!response.ok) throw new Error(url);
    return [url, response.headers.get('etag') || response.headers.get('last-modified') || ''];
  }));
  return new Map(marks);
}

function refreshCache(files) {
  return Promise.all(files.map((url) => fetch(url, { cache: 'reload' })));
}

function watchUpdates() {
  const known = new Map(), state = { ready: false, check: null };
  let busy = false;
  state.check = async () => {
    if (busy || state.ready) return;
    busy = true;
    try {
      const files = codeFiles(), marks = await fileMarks(files);
      const changed = files.some((url) => known.has(url) && known.get(url) !== marks.get(url));
      for (const [url, mark] of marks) if (!known.has(url)) known.set(url, mark);
      if (changed) {
        await refreshCache(files);
        state.ready = true;
      }
    } catch (error) {
      return;
    } finally {
      busy = false;
    }
  };
  state.check();
  setInterval(state.check, UPDATE_CHECK_SECONDS * 1000);
  return state;
}

function run(view) {
  let settings = fromQuery(location.search);
  let live = !EMBEDDED;
  let demo = null;
  let pausedByHiding = false;
  const storage = browserStorage();
  const profilesFor = (channel) => new Profiles(storage, 'reborn.players.' + (channel || '_'));
  const game = new Game(settings, profilesFor(settings.channel));
  let host = '';
  const chat = new TwitchChat({
    channel: settings.channel,
    onMessage: (name, text, mod, details) => {
      if (details.login === settings.channel) host = name;
      game.feed(name, text, Object.assign({ mod }, details));
      if (game.members.has(details.login) && plays.played()) notePlay();
    },
  });
  game.listeners.push((event) => {
    if (event.kind === 'lobby' && !EMBEDDED) showNotice(document.getElementById('stage'));
    reportChat(chatNote('reborn', settings, chat.status.roomId, chatEvent(event, game)));
  });
  view.use(settings);
  if (!live) demo = demoGame(settings);

  const showLeaders = (after) => {
    if (!onSite()) return;
    Promise.resolve(after).then(() => loadLeaders())
      .then((rows) => view.showLeaders(rows, settings.channel), () => view.showLeaders(null));
  };
  let updates = null;
  let stepped = performance.now(), finished = game.results, was = game.state;
  setInterval(() => {
    const now = performance.now();
    if (live) game.step((now - stepped) / 1000);
    stepped = now;
    if (game.results !== finished) {
      finished = game.results;
      if (live && finished) showLeaders(reportRun(runNote(settings, chat.status.roomId, finished, host)));
    }
    if (live && game.state === 'summit' && was !== 'summit') showLeaders();
    if (updates && game.state === 'over' && was !== 'over') updates.check();
    if (updates && updates.ready && was === 'over' && game.state === 'lobby') location.reload();
    was = game.state;
  }, STEP_MS);
  let drawn = performance.now();
  const frame = (now) => {
    if (now - drawn < FRAME_MIN_MS) {
      requestAnimationFrame(frame);
      return;
    }
    const dt = Math.max(0, Math.min(FRAME_MAX, (now - drawn) / 1000));
    drawn = now;
    requestAnimationFrame(frame);
    view.frame(live ? game : demo, dt, !live);
  };
  requestAnimationFrame(frame);

  const show = () => {
    if (game.state === 'stopped') game.open();
    else if (pausedByHiding) game.setPaused(false);
    pausedByHiding = false;
    notePlay();
  };
  const hide = () => {
    if (game.setPaused(true)) pausedByHiding = true;
  };

  const plays = new PlayTracker(STATS_EVERY_SECONDS);
  const notePlay = () => {
    if (live && game.state !== 'stopped' && !pausedByHiding && plays.take()) {
      reportPlay(playNote('reborn', settings, EMBEDDED, chat.status.roomId));
    }
  };
  setInterval(notePlay, STATS_EVERY_SECONDS * 1000);

  window.chatoborona = {
    game,
    chat,
    view,
    playSounds: playAll,
    get live() {
      return live;
    },
    apply(next) {
      next = clean(next);
      if (next.channel !== settings.channel) {
        chat.setChannel(next.channel);
        game.profiles = profilesFor(next.channel);
      }
      settings = next;
      game.configure(settings);
      view.use(settings);
      if (!live) demo = demoGame(settings);
    },
    start() {
      live = true;
      chat.start();
      game.stop();
      game.open();
      notePlay();
    },
    stop() {
      live = false;
      game.stop();
      chat.stop();
      demo = demoGame(settings);
    },
    pause() {
      return game.pause();
    },
    reset() {
      game.resetScores();
    },
  };
  if (EMBEDDED) return;
  chat.start();
  watchVisibility(show, hide);
  updates = watchUpdates();
}

run(new View());

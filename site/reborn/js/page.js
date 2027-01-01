import { clean, fromQuery, toQuery } from './config.js';
import { NOTICE, noticeActive } from './notice.js';
import { renderLeaders } from './leaders.js';
import { loadLeaders } from './stats.js';
import { RULES_TITLE, renderRules } from './rules.js';

const STORAGE_KEY = 'reborn.settings';
const NUMBERS = ['lobby', 'first_wave', 'wave_pause', 'volume'];
const FLAGS = ['chat_commands', 'chat_bot', 'sound'];
const CONFIRMED = { restart: 'Заново', reset: 'Сброс' };
const SYNC_MS = 500;
const CONFIRM_MS = 4000;

const $ = (id) => document.getElementById(id);
const frame = $('game'), form = $('settings'), channelField = $('s-channel'), linkPanel = $('link-panel');
const TAGLINE = $('status').textContent;

let settings = restore();
let playing = false;
let connected = false;
let notice = '';
const armedUntil = { restart: 0, reset: 0 };

function restore() {
  if (location.search.length > 1) return fromQuery(location.search);
  try {
    return clean(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch (error) {
    return clean({});
  }
}

function remember() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    return;
  }
}

function overlayLink(query) {
  return new URL('overlay.html', location.href).href + (query ? '?' + query : '');
}

function overlay() {
  return (frame.contentWindow && frame.contentWindow.chatoborona) || null;
}

function fillForm() {
  channelField.value = settings.channel;
  for (const key of NUMBERS) $('s-' + key).value = settings[key];
  for (const key of FLAGS) $('s-' + key).checked = settings[key];
  showDependentFields(settings);
}

function readForm() {
  const raw = { channel: settings.channel, webcam: settings.webcam };
  for (const key of NUMBERS) raw[key] = $('s-' + key).value === '' ? null : Number($('s-' + key).value);
  for (const key of FLAGS) raw[key] = $('s-' + key).checked;
  return clean(raw);
}

function showDependentFields(shown) {
  $('volume-text').textContent = shown.volume + '%';
  for (const button of document.querySelectorAll('[data-webcam]')) {
    button.classList.toggle('on', button.dataset.webcam === shown.webcam);
  }
}

function showStatus(id, kind, text) {
  const node = $(id);
  node.classList.remove('ok', 'warn');
  if (kind) node.classList.add(kind);
  node.textContent = text;
  node.title = text;
}

function showLink() {
  $('link').value = overlayLink(toQuery(settings));
  showStatus('link-status', 'warn', settings.channel ? '' : 'Впиши канал Twitch — без него оверлей не увидит чат.');
}

function adopt(candidate, refill) {
  settings = candidate;
  remember();
  if (refill) fillForm();
  else showDependentFields(settings);
  showLink();
  const api = overlay();
  if (api) api.apply(settings);
}

function commitChannel() {
  const channel = clean({ channel: channelField.value }).channel;
  if (channel !== settings.channel) adopt(clean(Object.assign({}, settings, { channel })), false);
  channelField.value = settings.channel;
}

function toggleGame() {
  const api = overlay();
  if (!api) return;
  commitChannel();
  if (playing) {
    api.stop();
    playing = false;
    armedUntil.restart = armedUntil.reset = 0;
  } else if (!settings.channel) {
    notice = 'Впиши канал Twitch — без него игра не увидит чат.';
    channelField.focus();
  } else {
    api.start();
    playing = true;
    showLinkPanel(false);
  }
  sync();
}

function confirmed(name, action) {
  const api = overlay();
  if (!api || !playing) return;
  if (Date.now() < armedUntil[name]) {
    action(api.game);
    armedUntil[name] = 0;
  } else {
    armedUntil[name] = Date.now() + CONFIRM_MS;
  }
  sync();
}

function sync() {
  const api = overlay();
  $('play').disabled = !api;
  if (!api) {
    showStatus('status', '', 'Загружаю игру…');
    return;
  }
  if (!connected) {
    connected = true;
    api.apply(settings);
  }
  const game = api.game, paused = playing && game.paused;
  $('play').textContent = playing ? 'Остановить' : 'Начать';
  $('pause').disabled = $('restart').disabled = $('reset').disabled = !playing;
  $('pause').textContent = paused ? 'Продолжить' : 'Пауза';
  $('next').disabled = !playing || paused || game.state === 'wave' || game.state === 'stopped';
  $('speed').disabled = !playing;
  $('speed').textContent = '×' + (playing ? game.speed : 1);
  for (const name of Object.keys(CONFIRMED)) {
    const asking = playing && Date.now() < armedUntil[name];
    $(name).textContent = asking ? 'Точно?' : CONFIRMED[name];
    $(name).classList.toggle('armed', asking);
  }
  $('example-note').hidden = playing;
  if (paused) {
    notice = '';
    showStatus('status', 'warn', 'Пауза');
  } else if (playing) {
    notice = '';
    const chat = api.chat.status;
    const text = chat.text.charAt(0).toUpperCase() + chat.text.slice(1);
    showStatus('status', chat.state === 'connected' ? 'ok' : 'warn', text);
  } else if (notice) {
    showStatus('status', 'warn', notice);
  } else {
    showStatus('status', '', TAGLINE);
  }
}

function toggleSettings() {
  const open = form.hidden;
  form.hidden = !open;
  $('layout').classList.toggle('with-settings', open);
  $('toggle-settings').setAttribute('aria-expanded', String(open));
}

function showLinkPanel(open) {
  linkPanel.hidden = !open;
  $('toggle-link').setAttribute('aria-expanded', String(open));
}

async function copyLink() {
  const link = $('link'), button = $('copy');
  try {
    await navigator.clipboard.writeText(link.value);
  } catch (error) {
    link.select();
    document.execCommand('copy');
  }
  button.textContent = 'Скопировано';
  setTimeout(() => { button.textContent = 'Копировать'; }, 1500);
}

form.addEventListener('input', () => adopt(readForm(), false));
form.addEventListener('change', () => adopt(readForm(), true));
form.addEventListener('submit', (event) => event.preventDefault());
for (const button of document.querySelectorAll('[data-webcam]')) {
  button.addEventListener('click', () => {
    adopt(clean(Object.assign(readForm(), { webcam: button.dataset.webcam })), true);
  });
}
$('defaults').addEventListener('click', () => adopt(clean({ channel: settings.channel }), true));
$('listen').addEventListener('click', () => {
  const api = overlay();
  if (api) api.playSounds(settings.volume);
});
$('start').addEventListener('submit', (event) => {
  event.preventDefault();
  toggleGame();
});
$('pause').addEventListener('click', () => {
  const api = overlay();
  if (api && playing) api.pause();
  sync();
});
$('next').addEventListener('click', () => {
  const api = overlay();
  if (api && playing) api.game.next();
  sync();
});
$('restart').addEventListener('click', () => confirmed('restart', (game) => game.restart()));
$('speed').addEventListener('click', () => {
  const api = overlay();
  if (!api || !playing) return;
  if (!api.game.faster()) while (api.game.slower());
  sync();
});
$('reset').addEventListener('click', () => confirmed('reset', (game) => game.resetScores()));
channelField.addEventListener('change', commitChannel);
channelField.addEventListener('input', () => { notice = ''; });
$('toggle-settings').addEventListener('click', toggleSettings);
$('toggle-link').addEventListener('click', () => showLinkPanel(linkPanel.hidden));
$('copy').addEventListener('click', copyLink);
for (const id of ['rules-x', 'rules-close']) $(id).addEventListener('click', () => $('rules').close());
for (const id of ['news-x', 'news-close']) $(id).addEventListener('click', () => $('news').close());
for (const id of ['leaders-x', 'leaders-close']) $(id).addEventListener('click', () => $('leaders').close());
$('open-leaders').addEventListener('click', () => {
  const box = $('leaders-body');
  box.textContent = 'Загружаю…';
  $('leaders').showModal();
  loadLeaders().then((rows) => renderLeaders(box, rows), () => renderLeaders(box, null));
});
$('open-rules').addEventListener('click', () => $('rules').showModal());
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') showLinkPanel(false);
});
document.addEventListener('click', (event) => {
  if (!linkPanel.contains(event.target) && event.target !== $('toggle-link')) showLinkPanel(false);
});

fillForm();
showLink();
$('rules-title').textContent = RULES_TITLE;
renderRules($('rules-body'));
$('news-notice').textContent = NOTICE;
$('news-notice').parentNode.hidden = !noticeActive();
$('news').showModal();
frame.src = overlayLink(['embed=1', toQuery(settings)].filter(Boolean).join('&'));
sync();
setInterval(sync, SYNC_MS);

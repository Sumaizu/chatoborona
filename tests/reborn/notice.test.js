import { NOTICE, NOTICE_SECONDS, noticeActive, showNotice } from '../../site/reborn/js/notice.js';
import { eq, no, ok, test } from './harness.js';

const BEFORE = Date.parse('2027-01-04T23:59:00+03:00'), AFTER = Date.parse('2027-01-05T00:00:00+03:00');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function open(path, ready) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;border:0';
  frame.src = '../../site/reborn/' + path;
  document.body.append(frame);
  const deadline = Date.now() + 15000;
  while (!ready(frame.contentWindow)) {
    if (Date.now() > deadline) throw new Error('не дождались: ' + path);
    await wait(50);
  }
  await wait(300);
  return frame;
}

test('плашка об отсутствии Серуки: до 5 января, одна и исчезает сама', async () => {
  const stage = document.createElement('div');
  document.body.append(stage);
  ok(noticeActive(BEFORE));
  no(noticeActive(AFTER));
  eq(NOTICE_SECONDS, 10);
  eq(showNotice(stage, 0.1, AFTER), null);
  showNotice(stage, 0.1, BEFORE);
  showNotice(stage, 0.1, BEFORE);
  eq(stage.querySelectorAll('.notice').length, 1);
  eq(stage.textContent, NOTICE);
  await wait(250);
  eq(stage.children.length, 0);
  stage.remove();
});

test('плашка об отсутствии Серуки: в OBS есть, на странице нет', async () => {
  const ready = (w) => w.chatoborona && w.chatoborona.game;
  const obs = await open('overlay.html', ready);
  eq(obs.contentDocument.querySelectorAll('#stage > .notice').length, noticeActive() ? 1 : 0);
  obs.remove();
  const page = await open('overlay.html?embed=1', ready);
  page.contentWindow.chatoborona.chat.Socket = class { send() {} close() {} };
  page.contentWindow.chatoborona.start();
  await wait(200);
  eq(page.contentDocument.querySelectorAll('.notice').length, 0);
  page.remove();
});

test('новости: Серука будет отсутствовать до 5 января', async () => {
  const frame = await open('index.html', (w) => w.document.getElementById('news-notice') &&
    w.document.getElementById('news-notice').textContent);
  const line = frame.contentDocument.getElementById('news-notice');
  eq(line.textContent, NOTICE);
  eq(line.closest('dialog').open && !line.parentNode.hidden, noticeActive());
  frame.remove();
});

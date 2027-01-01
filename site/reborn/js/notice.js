const NOTICE_ENDS = Date.parse('2027-01-05T00:00:00+03:00');
export const NOTICE = 'Серука будет отсутствовать в чате до 5\u00a0января';
export const NOTICE_SECONDS = 10;

export const noticeActive = (now = Date.now()) => now < NOTICE_ENDS;

export function showNotice(stage, seconds = NOTICE_SECONDS, now = Date.now()) {
  const shown = stage.querySelector('.notice');
  if (shown) shown.remove();
  if (!noticeActive(now)) return null;
  const plaque = document.createElement('div');
  plaque.className = 'notice';
  plaque.textContent = NOTICE;
  plaque.style.setProperty('--notice', seconds + 's');
  stage.append(plaque);
  setTimeout(() => plaque.remove(), seconds * 1000);
  return plaque;
}

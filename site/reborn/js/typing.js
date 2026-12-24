const KEYS = new Map(Array.from('qwertyuiop[]asdfghjkl;\'zxcvbnm,.`', (key, i) => [key, 'йцукенгшщзхъфывапролджэячсмитьбюё'[i]])
  .concat([['{', 'х'], ['}', 'ъ'], [':', 'ж'], ['"', 'э'], ['<', 'б'], ['>', 'ю'], ['~', 'ё']]));
const JUNK = /[\\/|.,;'"`[\]{}=!]+$/;
const EASY = 5;

export const swapLayout = (text) => (/[а-яё]/.test(text) ? text : Array.from(text, (key) => KEYS.get(key) || key).join(''));

export const trimJunk = (word) => word.replace(JUNK, '');

function swapped(a, b) {
  if (a.length !== b.length) return false;
  const at = Array.from(a, (_, i) => i).filter((i) => a[i] !== b[i]);
  return at.length === 2 && at[1] === at[0] + 1 && a[at[0]] === b[at[1]] && a[at[1]] === b[at[0]];
}

function extra(long, short) {
  if (long.length !== short.length + 1) return -1;
  let at = 0;
  while (at < short.length && long[at] === short[at]) at += 1;
  return long.slice(at + 1) === short.slice(at) ? at : -1;
}

function slipped(word, target) {
  if (swapped(word, target)) return true;
  const at = extra(word, target);
  if (target.length < EASY) return at >= 0 && (word[at] === word[at - 1] || at === target.length && /[ъэхж]/.test(word[at]));
  return at >= 0 || extra(target, word) >= 0
    || word.length === target.length && Array.from(word).filter((letter, i) => letter !== target[i]).length === 1;
}

export function readWord(word, known, loose = false) {
  const plain = trimJunk(word), forms = [word, plain, swapLayout(plain), swapLayout(word)];
  const exact = forms.find((form) => known.includes(form));
  if (exact !== undefined || !loose) return exact === undefined ? null : exact;
  const near = known.filter((target) => forms.some((form) => slipped(form, target)));
  return near.length === 1 ? near[0] : null;
}

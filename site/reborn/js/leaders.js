const day = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function renderLeaders(box, rows) {
  box.textContent = '';
  box.append(el('p', 'lead', 'Лучший ран каждого канала: до какой волны дошёл отряд. Считается ран, где к концу игры на карте было не меньше 5 игроков, игравших хотя бы половину рана.'));
  if (!rows) {
    box.append(el('p', 'note-line', 'Не удалось загрузить рекорды — попробуй позже.'));
    return;
  }
  if (!rows.length) {
    box.append(el('p', 'note-line', 'Рекордов пока нет — сыграй ран, и канал появится здесь.'));
    return;
  }
  const table = el('table', 'leaders'), head = el('tr');
  for (const title of ['', 'Канал', 'Волна', 'Игроков', 'Когда']) head.append(el('th', '', title));
  table.append(head);
  rows.forEach((row, i) => {
    const line = el('tr', i < 3 ? 'podium-' + (i + 1) : ''), link = el('a', '', row.channel);
    link.href = 'https://www.twitch.tv/' + encodeURIComponent(row.channel);
    link.target = '_blank';
    link.rel = 'noopener';
    const channel = el('td', 'channel');
    channel.append(link);
    line.append(el('td', 'place', String(i + 1)), channel, el('td', 'wave', String(row.wave)), el('td', '', String(row.players)),
      el('td', 'when', day.format(new Date(row.ended * 1000))));
    table.append(line);
  });
  box.append(table, el('p', 'note-line', 'Ран попадает сюда сам, когда игра идёт с сайта gamesonstream.ru.'));
}

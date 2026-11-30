export const PAGES = [
  { id: 'maps', title: 'Карта', time: 45 },
  { id: 'classes', title: 'Классы', time: 45 },
];

export function pageAt(seconds) {
  const cycle = PAGES.reduce((sum, page) => sum + page.time, 0);
  let left = ((seconds % cycle) + cycle) % cycle;
  for (const page of PAGES) {
    if (left < page.time) return { page, part: left / page.time };
    left -= page.time;
  }
  return { page: PAGES[0], part: 0 };
}

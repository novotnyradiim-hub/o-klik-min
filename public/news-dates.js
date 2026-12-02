const pragueDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function pragueDay(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? pragueDate.format(date) : '';
}

export function daysFrom(day, offset) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function newsPeriod(period, now = new Date()) {
  const to = pragueDay(now);
  const weekday = new Date(to).getUTCDay();
  const ranges = {
    today: to,
    week: daysFrom(to, -((weekday + 6) % 7)),
    month: to.slice(0, 7) + '-01',
    year: to.slice(0, 4) + '-01-01',
    '7d': daysFrom(to, -6),
    '30d': daysFrom(to, -29),
  };
  return { from: ranges[period] || '', to };
}

export function inNewsPeriod(item, { from, to }) {
  const published = pragueDay(item.publishedAt);
  return Boolean(published && (!from || published >= from) && (!to || published <= to));
}

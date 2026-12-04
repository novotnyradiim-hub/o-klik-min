import { pragueDay } from './news-dates.js';

const workflowUrl = 'https://github.com/novotnyradiim-hub/o-klik-min/actions/workflows/pages.yml';
const pragueClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

const clockTime = (hour, minute) => [hour, minute].map(value => String(value).padStart(2, '0')).join(':');

function atPragueTime(day, hour, minute) {
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const nominal = Date.UTC(year, month - 1, dayOfMonth, hour, minute);
  const fields = Object.fromEntries(pragueClock.formatToParts(nominal).map(({ type, value }) => [type, Number(value)]));
  const localClock = Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute);
  return new Date(nominal - (localClock - nominal));
}

const shiftDay = (day, offset) => new Date(Date.parse(day) + offset * 86_400_000).toISOString().slice(0, 10);
const stamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;

export function dailyTiming(status, now = new Date()) {
  const schedule = status?.schedule;
  const hour = Number.isInteger(schedule?.hour) && schedule.hour >= 0 && schedule.hour < 24 ? schedule.hour : 6;
  const minute = Number.isInteger(schedule?.minute) && schedule.minute >= 0 && schedule.minute < 60 ? schedule.minute : 15;
  const retryHour = Number.isInteger(schedule?.retryHour) && schedule.retryHour >= 0 && schedule.retryHour < 24 ? schedule.retryHour : 7;
  const retryMinute = Number.isInteger(schedule?.retryMinute) && schedule.retryMinute >= 0 && schedule.retryMinute < 60 ? schedule.retryMinute : 25;
  const lastRetryHour = Number.isInteger(schedule?.lastRetryHour) && schedule.lastRetryHour >= 0 && schedule.lastRetryHour < 24 ? schedule.lastRetryHour : 8;
  const lastRetryMinute = Number.isInteger(schedule?.lastRetryMinute) && schedule.lastRetryMinute >= 0 && schedule.lastRetryMinute < 60 ? schedule.lastRetryMinute : 35;
  const day = pragueDay(now);
  const todayRun = atPragueTime(day, hour, minute);
  const todayRetry = atPragueTime(day, retryHour, retryMinute);
  const todayLastRetry = atPragueTime(day, lastRetryHour, lastRetryMinute);
  const lastSuccess = stamp(status?.lastSuccess?.checkedAt);
  const succeededToday = lastSuccess !== null && pragueDay(lastSuccess) === day;
  const nextRetry = !succeededToday && now >= todayRun && [todayRetry, todayLastRetry].find(slot => now < slot);
  const next = now < todayRun ? todayRun : nextRetry || atPragueTime(shiftDay(day, 1), hour, minute);
  const dueDay = now.valueOf() >= todayLastRetry.valueOf() + 60 * 60 * 1000 ? day : shiftDay(day, -1);
  return {
    next, retry: Boolean(nextRetry), scheduledTime: clockTime(hour, minute),
    stale: lastSuccess !== null && pragueDay(lastSuccess) < dueDay,
    pending: !succeededToday && now >= todayRun,
  };
}

const countNames = {
  news: 'Novinky', features: 'Funkce', prompts: 'Prompty', tips: 'Tipy', videos: 'Videa', worthClicking: 'Stojí za klik',
};

export function dailyStatusPanel({ state, escape, date, time, safeHttpsUrl, now = new Date() }) {
  if (!state.publicPages) return '';
  const status = state.dailyStatus;
  const timing = dailyTiming(status, now);
  const checkedAt = status?.lastSuccess?.checkedAt;
  const attempt = status?.lastAttempt;
  const attemptTime = stamp(attempt?.checkedAt);
  const successTime = stamp(checkedAt);
  const latest = attemptTime !== null && (successTime === null || attemptTime >= successTime);
  const problem = latest && ['partial', 'error'].includes(attempt.outcome) ? attempt.outcome : '';
  const tone = problem || (timing.stale ? 'stale' : '');
  const progress = problem === 'error' ? 'Poslední aktualizace selhala'
    : timing.stale ? 'Obsah je zastaralý'
    : problem === 'partial' ? 'Poslední běh měl omezení'
    : successTime !== null && timing.pending ? 'Čeká na dnešní aktualizaci'
    : successTime !== null ? 'Aktualizace proběhla'
    : state.dailyStatusError ? 'Stav se nepodařilo načíst'
    : state.dailyStatusLoaded ? 'Čeká na první potvrzenou aktualizaci' : 'Načítám stav aktualizace…';
  const counts = Object.entries(countNames).filter(([key]) => Number.isInteger(status?.lastSuccess?.counts?.[key]) && status.lastSuccess.counts[key] >= 0);
  const warnings = latest && Array.isArray(attempt?.warnings) ? attempt.warnings.filter(value => typeof value === 'string') : [];
  const editorialNote = latest && attempt.editorReason === 'key-missing' ? 'Klíč Gemini chybí. Prompty a tipy používají připravené postupy z ověřených zdrojů.'
    : latest && attempt.editor === 'gemini-unavailable' ? 'Gemini bylo nedostupné. Použily se připravené postupy.' : '';
  const formatTime = value => `<time datetime="${escape(new Date(value).toISOString())}">${escape(date(value))} v ${escape(time(value))}</time>`;
  const lastSourceCheck = stamp(state.digest?.updatedAt);
  const runUrl = safeHttpsUrl(attempt?.runUrl) || safeHttpsUrl(status?.lastSuccess?.runUrl) || workflowUrl;
  return `<section class="panel daily-status" data-daily-status aria-labelledby="daily-status-heading">
    <div class="daily-status-head"><h2 id="daily-status-heading">Denní aktualizace</h2><strong class="daily-status-result" data-tone="${tone}">${progress}</strong></div>
    <dl class="daily-status-facts">${successTime !== null ? `<div><dt>Poslední úspěšný běh</dt><dd>${formatTime(successTime)}</dd></div>`
      : lastSourceCheck !== null ? `<div><dt>Poslední úspěšná kontrola novinek</dt><dd>${formatTime(lastSourceCheck)}</dd></div>` : ''}
      ${problem ? `<div><dt>Poslední pokus</dt><dd>${formatTime(attemptTime)}</dd></div>` : ''}
      <div><dt>${timing.retry ? 'Plánovaný opakovaný pokus' : 'Další plánovaný běh'}</dt><dd>${formatTime(timing.next)} českého času</dd></div>
    </dl>
    ${timing.retry ? `<p class="mag-source-state">Pravidelný běh každý den v ${timing.scheduledTime} českého času.</p>` : ''}
    ${timing.stale && problem === 'error' ? '<p class="mag-source-state">Obsah je zastaralý. Zobrazuje se poslední dostupné vydání.</p>' : ''}
    ${warnings.length ? `<ul class="daily-status-warnings">${warnings.map(warning => `<li>${escape(warning)}</li>`).join('')}</ul>` : ''}
    ${editorialNote ? `<p class="mag-source-state">${editorialNote}</p>` : ''}
    ${counts.length ? `<dl class="daily-status-counts" aria-label="Nové položky z posledního úspěšného běhu">${counts.map(([key, label]) => `<div><dt>${label}</dt><dd>${status.lastSuccess.counts[key]}</dd></div>`).join('')}</dl>` : ''}
    <a class="text-link" href="${escape(runUrl)}" target="_blank" rel="noopener noreferrer">${runUrl === workflowUrl ? 'Historie běhů' : 'Protokol posledního běhu'}</a>
  </section>`;
}

export const dailyProvider = platform => ({ chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', copilot: 'Copilot' })[platform] || 'AI';

import { strict as assert } from 'node:assert';
import test from 'node:test';
import { dailyStatusPanel, dailyTiming } from '../public/daily.js';
import { articlePlatforms, createMagazine, featuredStory } from '../public/magazine.js';
import { inNewsPeriod, newsPeriod, pragueDay } from '../public/news-dates.js';

test('denní plán drží 06:15 v Praze při změně času a opakuje zmeškaný běh', () => {
  assert.equal(dailyTiming({}, new Date('2026-03-29T04:14:00Z')).next.toISOString(), '2026-03-29T04:15:00.000Z');
  assert.equal(dailyTiming({}, new Date('2026-10-25T05:14:00Z')).next.toISOString(), '2026-10-25T05:15:00.000Z');
  const status = { lastSuccess: { checkedAt: '2026-03-28T05:20:00Z' } };
  const retry = dailyTiming(status, new Date('2026-03-29T04:30:00Z'));
  assert.equal(retry.retry, true);
  assert.equal(retry.next.toISOString(), '2026-03-29T05:25:00.000Z');
  assert.equal(retry.stale, false);
  assert.equal(dailyTiming(status, new Date('2026-03-29T05:26:00Z')).next.toISOString(), '2026-03-29T06:35:00.000Z');
  assert.equal(dailyTiming(status, new Date('2026-03-29T07:36:00Z')).stale, true);
  status.lastSuccess.checkedAt = '2026-03-29T04:20:00Z';
  assert.equal(dailyTiming(status, new Date('2026-03-29T04:30:00Z')).next.toISOString(), '2026-03-30T04:15:00.000Z');
});

test('panel rozlišuje neúspěšný pokus od posledního vydání a zobrazuje i nulové počty', () => {
  const state = { publicPages: true, dailyStatusLoaded: true, dailyStatus: {
    lastSuccess: { checkedAt: '2026-10-24T04:20:00Z', counts: { news: 0, videos: 2 } },
    lastAttempt: { checkedAt: '2026-10-25T06:20:00Z', outcome: 'error', warnings: ['Výpadek <zdroje>.'],
      runUrl: 'https://github.com/novotnyradiim-hub/o-klik-min/actions/runs/10' },
  } };
  const html = dailyStatusPanel({ state, date: String, time: String, now: new Date('2026-10-25T08:36:00Z'),
    escape: value => String(value).replaceAll('<', '&lt;'), safeHttpsUrl: url => url?.startsWith('https://') ? url : '' });
  assert.match(html, /Poslední aktualizace selhala/);
  assert.match(html, /Obsah je zastaralý/);
  assert.match(html, /Novinky<\/dt><dd>0<\/dd>/);
  assert.match(html, /Videa<\/dt><dd>2<\/dd>/);
  assert.match(html, /Výpadek &lt;zdroje>/);
  assert.match(html, /actions\/runs\/10/);
});

test('panel potvrzuje úspěšnou publikaci i bez volitelného Gemini', () => {
  const checkedAt = '2026-10-25T06:20:00Z';
  const state = { publicPages: true, dailyStatusLoaded: true, dailyStatus: {
    lastSuccess: { checkedAt, counts: { prompts: 4 } },
    lastAttempt: { checkedAt, outcome: 'success', editor: 'deterministic', editorReason: 'key-missing' },
  } };
  const html = dailyStatusPanel({
    state, escape: String, date: String, time: String, safeHttpsUrl: () => '',
    now: new Date('2026-10-25T08:36:00Z'),
  });
  assert.match(html, /Aktualizace proběhla/);
  assert.match(html, /Prompty<\/dt><dd>4<\/dd>/);
  assert.doesNotMatch(html, /Gemini|klíč/iu);
});

test('datum zprávy a začátek týdne respektují půlnoc v Praze po změně času', () => {
  const now = new Date('2026-03-29T22:30:00Z');
  const sunday = { publishedAt: '2026-03-29T21:59:59Z' };
  const monday = { publishedAt: '2026-03-29T22:00:00Z' };
  const week = newsPeriod('week', now);
  assert.deepEqual(week, { from: '2026-03-30', to: '2026-03-30' });
  assert.equal(pragueDay(sunday.publishedAt), '2026-03-29');
  assert.equal(inNewsPeriod(sunday, week), false);
  assert.equal(inNewsPeriod(monday, week), true);
  assert.equal(inNewsPeriod(sunday, newsPeriod('month', now)), true);
  assert.equal(inNewsPeriod({ publishedAt: null }, week), false);
});

test('hlavní zprávu určuje skóre ověřených oznámení ze sedmi českých dnů', () => {
  const now = new Date('2026-03-31T23:10:00Z');
  const official = { status: 'released', sourceType: 'official' };
  const highest = { ...official, score: 90, publishedAt: '2026-03-25T22:02:00Z' };
  const tied = { ...highest, publishedAt: '2026-03-31' };
  const newest = { ...official, score: 75, publishedAt: '2026-04-01' };
  const older = { ...official, score: 100, publishedAt: '2026-03-25T21:59:59Z' };
  const community = { ...newest, score: 100, sourceType: 'community' };
  const leak = { ...newest, score: 100, status: 'leak' };
  const future = { ...newest, score: 100, publishedAt: '2026-04-01T04:00:00Z' };
  assert.equal(featuredStory([older, newest, highest, community, leak, tied, future], now), tied);
  assert.equal(featuredStory([newest, older], now), newest);
  assert.equal(featuredStory([older, { ...older, publishedAt: '2026-02-01' }, community], now), older);
  assert.equal(featuredStory([community, leak, future], now), undefined);
});

test('web seskupí Codex a Claude Code, odkáže na zdroj a nabídne návrat z prázdného období', () => {
  const state = {
    publicPages: true, voted: new Set(['claude-code']), digest: null,
    magazineNewsPlatform: 'all', magazinePeriod: 'all', magazineSort: 'newest', magazineLimit: 12,
  };
  const stories = [
    { id: 'codex', title: 'Codex release', toolLabel: 'Codex', platforms: ['chatgpt'], publishedAt: '2000-01-03',
      sourceType: 'official', sources: [{ name: 'OpenAI', url: 'https://openai.com/news/' }] },
    { id: 'claude-code', title: 'Claude Code release', toolLabel: 'Claude Code', platforms: ['claude'], publishedAt: '2000-01-01' },
    { id: 'other', title: 'Jiný nástroj', toolLabel: 'PDF nástroj', platforms: ['other'], publishedAt: '2000-01-02' },
  ];
  assert.deepEqual(articlePlatforms({ title: 'OpenAI Codex' }), ['chatgpt']);
  assert.deepEqual(articlePlatforms({ title: 'Jiný nástroj' }), ['other']);
  const magazine = createMagazine({
    state, modern: () => stories, escape: (value) => String(value ?? ''), date: String, time: String,
    score: () => 0, icon: () => '', statusNames: {}, storyLink: ({ id }) => `#novinka/${id}`,
    safeHttpsUrl: (url) => url?.startsWith('https://') ? url : '',
    ranked: (items) => items.toSorted((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
  });
  assert.match(magazine.feed(), /data-provider="chatgpt">Codex<\/span>/);
  assert.match(magazine.feed(), /data-provider="claude">Claude Code<\/span>/);
  assert.match(magazine.feed(), /data-provider="other">PDF nástroj<\/span>/);
  assert.match(magazine.feed(), /href="https:\/\/openai\.com\/news\/"/);
  assert.match(magazine.feed(), /Označeno jako užitečné/);
  assert.match(magazine.feed(), /Bez hodnocení/);
  state.magazineNewsPlatform = 'chatgpt';
  assert.doesNotMatch(magazine.feed(), /Claude Code release|Jiný nástroj/);
  state.magazinePeriod = 'today';
  assert.match(magazine.feed(), /Zobrazit poslední dostupné novinky/);
});

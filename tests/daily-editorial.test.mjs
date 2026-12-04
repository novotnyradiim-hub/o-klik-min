import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { collectDailyEditorial } from '../scripts/update-daily.mjs';

const now = new Date('2026-03-29T22:30:00Z');
const previous = { checkedAt: null, prompts: [], tips: [], features: [], picks: [], ranking: [] };
const workingUrl = 'https://openai.com/index/document-test';
const article = (id, fields = {}) => ({
  id, title: 'ChatGPT kontroluje dokumenty podle podkladů', summary: 'Zkušební výstup lze porovnat s podklady.',
  kind: 'feature', status: 'rolling_out', platforms: ['chatgpt'], publishedAt: '2026-03-30',
  categories: ['Produktivita'], dimensions: { practical: 97, work: 94, time: 90 },
  application: 'Vlož anonymní podklady a porovnej jeden požadavek s očekávaným výsledkem.',
  sources: [{ official: true, name: 'OpenAI', url: workingUrl }],
  ...fields,
});
const videos = { items: [] };
const options = (news, fetcher, key) => ({ news: { items: news }, videos, now, fetcher, key });
const ok = () => new Response(null, { status: 200 });

test('daily curation checks first-party links, dates each range in Prague, and caps a same-day repeat', async () => {
  const queried = [];
  const fetcher = async url => {
    queried.push(url);
    if (url === workingUrl) {
      return new Response(null, { status: 301, headers: { location: 'https://www.openai.com/index/document-test' } });
    }
    if (url.endsWith('redirect-private')) {
      return new Response(null, { status: 301, headers: { location: 'https://127.0.0.1/admin' } });
    }
    return ok();
  };
  const archived = [
    article('current'),
    article('duplicate', { sources: [{ official: true, name: 'OpenAI', url: workingUrl + '?utm_source=test' }] }),
    article('old', { publishedAt: '2026-03-14', title: 'Starší doložený výstup',
      sources: [{ official: true, name: 'OpenAI', url: 'https://openai.com/index/old-report' }] }),
    article('in-future', { publishedAt: '2026-03-31', title: 'Událost v budoucnu',
      sources: [{ official: true, name: 'OpenAI', url: 'https://openai.com/index/tomorrow' }] }),
    article('private-redirect', { title: 'Neveřejný výstup',
      sources: [{ official: true, name: 'OpenAI', url: 'https://openai.com/index/redirect-private' }] }),
  ];
  const current = await collectDailyEditorial(previous, options(archived, fetcher));
  assert.equal(current.editorReason, 'key-missing');
  assert.deepEqual(current.weekly.from, '2026-03-24');
  assert.deepEqual(current.weekly.to, '2026-03-30');
  assert.deepEqual(current.monthly.from, '2026-03-01');
  assert.deepEqual(current.weekly.items.map(item => item.id), ['current']);
  assert.deepEqual(current.monthly.items.map(item => item.id), ['current', 'old']);
  assert.ok(queried.includes('https://www.openai.com/index/document-test'));
  assert.ok(!queried.some(url => /127\.0\.0\.1|tomorrow|googleapis/u.test(url)));
  assert.equal(current.prompts.length, 4);
  assert.equal(current.tips.length, 4);
  assert.ok(current.prompts.every(item => item.body.includes('[')));
  assert.ok(current.tips.every(item => item.steps.length > 1));
  assert.ok(current.ranking.every((item, index, list) => !index || item.score <= list[index - 1].score));
  assert.equal(current.features[0].addedAt, now.toISOString());
  const sameDay = new Date('2026-03-30T06:00:00Z');
  const repeat = await collectDailyEditorial(current, { ...options(archived, fetcher), now: sameDay });
  assert.deepEqual(repeat.prompts, current.prompts);
  assert.deepEqual(repeat.tips, current.tips);
  assert.equal(repeat.features[0].addedAt, current.features[0].addedAt);
});

test('Gemini can change practical text while source metadata stays anchored', async () => {
  const body = 'Z přiloženého vzorku [PODKLADY] vyber jeden ověřitelný požadavek. Zapiš ke každému očekávaný výsledek, krátký úryvek a otázku ke kontrole. Použij smyšlená data.';
  const example = 'Použij anonymizovaný zápis s požadavkem na nový termín.';
  let queries = 0;
  const result = await collectDailyEditorial(previous, options([article('confirmed')], async (url, request) => {
    if (!url.startsWith('https://generativelanguage.googleapis.com/')) return ok();
    queries++;
    const sent = JSON.parse(request.body);
    assert.equal(request.headers['x-goog-api-key'], 'test-free-tier-key');
    assert.equal(sent.tools, undefined);
    assert.match(url, /gemini-3\.5-flash-lite:generateContent$/u);
    const response = { entries: [{ id: 'foreign', body, example }, { id: 'zprava-confirmed', body, example, url: 'https://example.com' }] };
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(response) }] } }] });
  }, 'test-free-tier-key'));
  assert.equal(queries, 1);
  assert.equal(result.editor, 'gemini');
  assert.equal(result.aiCount, 1);
  assert.equal(result.prompts[0].body, body);
  assert.equal(result.prompts[0].url, workingUrl);
  assert.equal(result.prompts[0].publishedAt, '2026-03-30');
  assert.equal(result.prompts[0].usageExample, example);
  assert.ok(!JSON.stringify(result).includes('test-free-tier-key'));
  assert.ok(!JSON.stringify(result).includes('https://example.com'));
});

test('a provider rejection keeps the deterministic prompts and reports only a status code', async () => {
  const result = await collectDailyEditorial(previous, options([article('confirmed')], async url => (
    url.startsWith('https://generativelanguage.googleapis.com/') ? new Response('private API error', { status: 429 }) : ok()
  ), 'test-free-tier-key'));
  assert.equal(result.editor, 'gemini-unavailable');
  assert.equal(result.editorReason, 'HTTP 429');
  assert.ok(result.prompts[0].body.includes('[VLOŽ ANONYMIZOVANÝ VZOREK]'));
  assert.ok(!JSON.stringify(result).includes('private API error'));
});

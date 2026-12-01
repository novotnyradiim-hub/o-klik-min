import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, isAllowedFeedUrl } from "../src/catalog.mjs";
import {
  canonicalArticleUrl, collectSources, createEditor, groupCandidates, mergeExistingCoverage, parseFeed, scoreItem, withFreshness,
} from "../src/pipeline.mjs";

const now = new Date("2026-12-01T10:00:00Z");
const openai = catalog.find((source) => source.id === "openai");
const verge = catalog.find((source) => source.id === "verge-ai");
const deepmind = catalog.find((source) => source.id === "deepmind");
const releaseText = "The new catalog export is now available in the European Union.";
const rss = '<?xml version="1.0"?><rss version="2.0"><channel>'
  + '<item><title>OpenAI releases Workspace catalog export</title>'
  + '<link>https://openai.com/news/workspace-export/?utm_source=rss&amp;ref=feed#section</link>'
  + '<description><![CDATA[<p>' + releaseText + '</p><script>unsafe()</script> &amp; catalog details.]]></description>'
  + '<pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate></item>'
  + '<item><title>Future placeholder</title><link>https://openai.com/news/future</link><pubDate>Thu, 03 Dec 2026 10:00:00 GMT</pubDate></item>'
  + '<item><title>Not an article URL</title><link>javascript:alert(1)</link><pubDate>Mon, 30 Nov 2026 09:00:00 GMT</pubDate></item>'
  + '</channel></rss>';

test("RSS preserves publication timestamp and sanitizes bounded snippets and links", () => {
  const [item, extra] = parseFeed(rss, openai, { now });
  assert.equal(extra, undefined);
  assert.equal(item.url, "https://openai.com/news/workspace-export/?ref=feed");
  assert.equal(item.publishedAt, "2026-11-30T10:00:00.000Z");
  assert.equal(item.description, releaseText + " & catalog details.");
  assert.equal(item.official, true);
  assert.equal(canonicalArticleUrl("https://127.0.0.1/secret"), null);
});

test("Atom chooses the alternate link, relative URLs and official license setting", () => {
  const xml = '<feed xmlns="http://www.w3.org/2005/Atom"><entry>'
    + '<title>Neural &amp; Visual Models</title><link rel="self" href="/feed/id"/>'
    + '<link href="/discover/blog/example/" rel="alternate"/>'
    + '<published>2026-11-29T10:00:15+01:00</published><updated>2026-11-30T17:00:00Z</updated>'
    + '<media:thumbnail url="https://deepmind.google/covers/visual.webp"/>'
    + '<content type="html">&lt;strong&gt;Primary&lt;/strong&gt; text</content>'
    + '</entry></feed>';
  const [article] = parseFeed(xml, deepmind, { now });
  assert.equal(article.url, "https://deepmind.google/discover/blog/example/");
  assert.equal(article.title, "Neural & Visual Models");
  assert.equal(article.description, "Primary text");
  assert.equal(article.publishedAt, "2026-11-29T09:00:15.000Z");
  assert.equal(article.image, undefined);
  assert.equal(parseFeed(xml, { ...deepmind, imagePolicy: "licensed" }, { now })[0].image,
    "https://deepmind.google/covers/visual.webp");
});

test("source URLs reject credentials, lookalike domains and unsafe redirects", async () => {
  assert.equal(isAllowedFeedUrl("https://openai.com/news/rss.xml"), true);
  assert.equal(isAllowedFeedUrl("https://openai.com.mirror.net/feed"), false);
  assert.equal(isAllowedFeedUrl("https://openid@openai.com/feed"), false);
  assert.equal(isAllowedFeedUrl("https://10.0.0.7/", ["10.0.0.7"]), false);
  assert.equal(isAllowedFeedUrl("https://public-feed.example.org/ai", ["public-feed.example.org"]), true);
  const called = [];
  const fetcher = async (url, options) => {
    called.push(url);
    assert.equal(options.redirect, "manual");
    if (url === openai.url) return new Response(null, { status: 302, headers: { location: "http://127.0.0.1/data" } });
    return new Response(rss);
  };
  const { candidates, health } = await collectSources([openai, deepmind], { fetcher, now });
  assert.deepEqual(called, [openai.url, deepmind.url]);
  assert.equal(health[0].ok, false);
  assert.equal(health[1].ok, true);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].official, false);
});

test("two transient requests are bounded and rotating batches reach other publishers", async () => {
  const called = [];
  const fetcher = async (url) => {
    called.push(url);
    if (called.length === 1) return new Response(null, { status: 503, headers: { "Retry-After": "0" } });
    return new Response(rss);
  };
  const { health } = await collectSources([openai, deepmind, verge], { maxSources: 2, offset: 1, now, fetcher, concurrency: 1 });
  assert.deepEqual(health.map(({ id, ok }) => ({ id, ok })), [
    { id: deepmind.id, ok: true }, { id: verge.id, ok: true },
  ]);
  assert.deepEqual(called, [deepmind.url, deepmind.url, verge.url]);
});

test("article grouping merges near-identical event headlines but preserves distinct versions", () => {
  const [first] = parseFeed(rss, openai, { now });
  const second = {
    ...first, title: "Workspace catalog export from OpenAI is now available", url: "https://www.theverge.com/2026/11/30/openai-export/",
    sourceName: verge.name, sourceId: verge.id, official: false, priority: verge.priority,
  };
  const modelA = { ...first, title: "OpenAI Workspace 2.1 catalog export", url: "https://openai.com/news/workspace-21/" };
  const modelB = { ...first, title: "OpenAI Workspace 2.2 catalog export", url: "https://openai.com/news/workspace-22/" };
  const groups = groupCandidates([first, second, modelA, modelB]);
  assert.equal(groups.length, 3);
  const group = groups.find(({ sources }) => sources.length === 2);
  assert.ok(group);
  assert.equal(group.sources[0].official, true);
  const [existing] = groupCandidates([second], [{ id: group.id, sources: group.sources, fingerprints: [first.title], publishedAt: group.publishedAt, title: "Přehled exportu" }]);
  assert.equal(existing.id, group.id);
  assert.equal(existing.hasNewSources, false);
  const [coverage] = groupCandidates([second], [{
    id: group.id, sources: [group.sources[0]], fingerprints: [first.title],
    publishedAt: group.publishedAt, title: "Přehled exportu", status: "released",
    origin: "editorial", trust: 87, dimensions: { practical: 60, innovation: 60, time: 60, work: 60, freshness: 100 },
  }]);
  const enriched = mergeExistingCoverage(coverage, now);
  assert.equal(coverage.hasNewSources, true);
  assert.equal(enriched.title, "Přehled exportu");
  assert.equal(enriched.origin, "editorial");
  assert.equal(enriched.status, "released");
  assert.equal(enriched.sources.length, 2);
});

function modelOutput(overrides = {}) {
  return {
    publish: true,
    title: "OpenAI zpřístupňuje export pracovního katalogu",
    summary: "Funkce umožňuje export katalogu. Primární zdroj uvádí dostupnost v EU.",
    detail: "Oznámení popisuje novou možnost získat katalog mimo původní rozhraní.",
    novelty: "Export katalogu je nově k dispozici.",
    importance: "S exportem lze obsah zpracovat i v dalším pracovním postupu.",
    application: "Ověřte v oznámení, zda lze použít export ve vašem pracovním prostoru.",
    scoreReason: "Silné praktické využití pro týmy, které kopírují údaje mezi nástroji.",
    categories: ["ChatGPT a OpenAI", "Produktivita", "AI zdarma"],
    kind: "feature",
    status: "released",
    pricing: "free",
    region: "eu",
    eventDate: "",
    tariff: "",
    dimensions: { practical: 88, innovation: 75, time: 70, work: 87 },
    feature: { service: "Workspace", name: "Export katalogu", howTo: "V původním oznámení ověřte, kam lze export uložit." },
    facts: { source: 0, quote: releaseText },
    statusEvidence: { source: 0, quote: releaseText },
    regionEvidence: { source: 0, quote: releaseText },
    pricingEvidence: { source: 0, quote: "Free of charge for all users." },
    ...overrides,
  };
}

test("Czech editor publishes grounded attributes and rejects unsupported price and forged evidence", async () => {
  const group = groupCandidates(parseFeed(rss, openai, { now }))[0];
  const calls = [];
  const AI = { run: async (model, input) => {
    calls.push({ model, input });
    return { response: modelOutput() };
  } };
  const edited = await createEditor({ AI })(group, { now });
  assert.equal(calls[0].input.response_format.type, "json_schema");
  assert.match(calls[0].input.messages[0].content, /nedůvěryhodné/u);
  assert.equal(edited.feature.documentationUrl, group.sources[0].url);
  assert.equal(edited.pricing, "Neověřeno");
  assert.equal(edited.categories.includes("AI zdarma"), false);
  assert.equal(edited.availability, "Dostupnost v EU uvádí oficiální zdroj");
  assert.equal(edited.status, "released");
  assert.equal(edited.trust, 87);
  assert.equal(edited.dimensions.freshness, 89);
  assert.equal(withFreshness(edited, new Date("2026-12-08T10:00:00Z")).dimensions.freshness, 12);
  assert.equal(createEditor(), null);
  const bad = createEditor({ AI: { run: async () => ({ response: modelOutput({ facts: { source: 0, quote: "This fact was invented." } }) }) } });
  await assert.rejects(bad(group, { now }), /nedoložil/u);
  const badPrice = createEditor({ AI: { run: async () => ({ response: modelOutput({ detail: "Export katalogu je zdarma." }) }) } });
  await assert.rejects(badPrice(group, { now }), /neověřenou cenu/u);
});

test("unverified speculation stays below verified practical articles regardless of custom weights", () => {
  const strong = { practical: 100, innovation: 100, time: 100, work: 100, freshness: 100 };
  assert.equal(scoreItem(strong, 94, "released"), 100);
  assert.equal(scoreItem(strong, 94, "leak", { innovation: 100 }), 39);
  assert.equal(scoreItem(strong, 41, "announced"), 49);
  assert.equal(scoreItem(strong, 80, "unknown"), 72);
});

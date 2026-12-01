import { test } from "node:test";
import assert from "node:assert/strict";
import { createPeriodEditor } from "../src/period-editor.mjs";

const article = (id, overrides = {}) => ({
  id, title: "ChatGPT přidává export katalogu", summary: "Export přesouvá údaje z pracovního katalogu do souboru.",
  importance: "Data lze předat i bez kopírování po jednotlivých položkách.",
  publishedAt: "2026-11-30T23:30:00Z", score: 80, trust: 90, status: "released", kind: "feature",
  categories: ["ChatGPT a OpenAI"], sources: [{ url: "https://openai.com/news/" + id, official: true }],
  ...overrides,
});
const feature = { id: "feature-one", name: "Práce se soubory v ChatGPT", description: "Dlouhodobá možnost práce s tabulkovými soubory." };
const output = {
  title: "Export uvolňuje data pro další práci",
  summary: "Přehledu dominuje snazší předávání katalogových dat mezi nástroji.",
  highlights: [{ id: "today", text: "ChatGPT přidává export pracovního katalogu do souboru." }],
  recommendation: "Vyzkoušejte ověřit obsah exportu na vzorovém katalogu s nesenzitivními daty.",
};

test("period assistant respects Czech calendar dates and separates evergreen features from evidence", async () => {
  let context;
  const run = async (_model, input) => {
    context = JSON.parse(input.messages[1].content);
    assert.equal(input.response_format.type, "json_schema");
    return { response: JSON.stringify(output) };
  };
  const editor = createPeriodEditor({ AI: { run } });
  const result = await editor({
    period: "day", from: "2026-12-01", to: "2026-12-01", features: [feature],
    items: [
      article("today"),
      article("before", { publishedAt: "2026-11-30T22:30:00Z" }),
      article("rumor", { status: "speculation" }),
      article("copy", { sources: [{ url: "https://openai.com/news/today?utm_source=other" }] }),
    ],
  });
  assert.deepEqual(result, output);
  assert.deepEqual(context.news.map(({ id }) => id), ["today"]);
  assert.equal(context.news[0].date, "2026-12-01");
  assert.deepEqual(context.reference, [{ title: feature.name, description: feature.description }]);
});

test("period assistant refuses invented or evergreen references and unsupported numeric facts", async () => {
  const input = {
    period: "week", from: null, to: null, items: [article("today")], features: [feature],
  };
  const editor = (change) => createPeriodEditor({ AI: { run: async () => ({ response: { ...output, ...change } }) } });
  await assert.rejects(editor({ highlights: [{ id: "feature-one", text: "Funkce se v tomto týdnu objevila poprvé." }] })(input), /neznámou/u);
  await assert.rejects(editor({ highlights: [output.highlights[0], output.highlights[0]] })(input), /opakovanou/u);
  await assert.rejects(editor({ summary: "Tým díky funkci ušetří 40 hodin práce." })(input), /nedoložený/u);
  assert.equal(await editor({})({ ...input, items: [] }), null);
  assert.equal(createPeriodEditor({ AI: { run: async () => {} }, AI_ENABLED: "false" }), null);
});

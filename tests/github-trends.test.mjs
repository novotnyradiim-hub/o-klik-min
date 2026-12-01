import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { collectGitHubTrends, readGitHubTrends } from '../scripts/github-trends.mjs';

const emptyArchive = { version: 1, snapshots: [] };
const latestAt = '2026-03-29T22:30:00.000Z';
const repo = (id, stars, fullName = `org/project-${id}`) => ({ id, stars, fullName, description: '' });
const snapshot = (day, checkedAt, ...repositories) => ({ day, checkedAt, repositories });

test('public GitHub trends require two snapshots seven Prague calendar days apart', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'oklikmin-github-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'trends.json');

  assert.deepEqual(await readGitHubTrends(file), { checkedAt: null, from: null, to: null, projects: [] });
  const latest = snapshot('2026-03-30', latestAt,
    repo(1, 200, 'new-owner/new-name'), repo(2, 2000), repo(3, 10), repo(4, 8000), repo(5, 750), repo(6, 15), repo(7, 85), repo(8, 100000));
  const nearby = snapshot('2026-03-24', '2026-03-24T05:17:00.000Z', repo(1, 12));
  await writeFile(file, JSON.stringify({ version: 1, snapshots: [nearby, latest] }));
  assert.deepEqual(await readGitHubTrends(file), { checkedAt: latestAt, from: null, to: '2026-03-30', projects: [] });

  const earlier = snapshot('2026-03-23', '2026-03-22T23:30:00.000Z',
    repo(1, 100, 'old-owner/old-name'), repo(2, 1900), repo(3, 20), repo(4, 8000), repo(5, 680), repo(6, 4), repo(7, 55));
  await writeFile(file, JSON.stringify({ version: 1, snapshots: [earlier, nearby, latest] }));
  const result = await readGitHubTrends(file);
  assert.equal(result.from, '2026-03-23');
  assert.equal(result.to, '2026-03-30');
  assert.equal(result.checkedAt, latestAt);
  assert.deepEqual(result.projects.map((project) => [project.name, project.gained]), [
    ['project-2', 100], ['new-name', 100], ['project-5', 70], ['project-7', 30], ['project-6', 11],
  ]);
  assert.equal(result.projects[1].url, 'https://github.com/new-owner/new-name');

  const missingBaseline = snapshot('2026-04-01', '2026-04-01T04:17:00.000Z', repo(1, 150));
  await writeFile(file, JSON.stringify({ version: 1, snapshots: [earlier, nearby, latest, missingBaseline] }));
  assert.deepEqual(await readGitHubTrends(file), result);
});

test('collection uses bounded public GitHub searches and replaces same-day data', async () => {
  const searches = [];
  const fetcher = async (url, options) => {
    searches.push(url.searchParams.get('q'));
    assert.equal(url.origin + url.pathname, 'https://api.github.com/search/repositories');
    assert.equal(url.searchParams.get('sort'), 'stars');
    assert.equal(url.searchParams.get('per_page'), '20');
    assert.equal(options.headers.Authorization, 'Bearer fixture-token');
    return Response.json({
      incomplete_results: false,
      items: [{ id: 1, full_name: 'org/project', description: 'Useful\u0000project', stargazers_count: 111, private: false, archived: false, fork: false }],
    });
  };
  const previous = {
    version: 1,
    snapshots: [
      snapshot('2026-03-15', '2026-03-15T05:17:00.000Z', repo(1, 10)),
      snapshot('2026-03-23', '2026-03-23T05:17:00.000Z', repo(1, 30)),
      snapshot('2026-03-30', '2026-03-29T22:20:00.000Z', repo(1, 100)),
    ],
  };
  const updated = await collectGitHubTrends(previous, { fetcher, token: 'fixture-token', now: new Date(latestAt) });
  assert.equal(searches.length, 8);
  assert.equal(searches.filter((query) => query.includes('created:>=2026-01-29')).length, 4);
  assert.ok(searches.every((query) => query.includes('is:public archived:false fork:false')));
  assert.deepEqual(updated.snapshots.map(({ day }) => day), ['2026-03-23', '2026-03-30']);
  assert.deepEqual(updated.snapshots[1].repositories, [{ ...repo(1, 111, 'org/project'), description: 'Useful project' }]);
  assert.equal(previous.snapshots.length, 3);
  assert.equal(previous.snapshots.at(-1).repositories[0].stars, 100);

  const afterOutage = await collectGitHubTrends(updated, { fetcher, token: 'fixture-token', now: new Date('2026-04-20T04:17:00.000Z') });
  assert.deepEqual(afterOutage.snapshots.map(({ day }) => day), ['2026-03-23', '2026-03-30', '2026-04-20']);
});

test('a failed or incomplete search leaves the previous GitHub archive available', async () => {
  const fetcher = async (_url, options) => {
    assert.equal(options.headers.Authorization, undefined);
    return Response.json({ incomplete_results: true, items: [] });
  };
  await assert.rejects(collectGitHubTrends(emptyArchive, { fetcher, now: new Date(latestAt) }), /neúplná nebo neplatná data/);
  assert.deepEqual(emptyArchive.snapshots, []);
});

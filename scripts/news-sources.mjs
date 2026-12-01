import { catalog } from '../src/catalog.mjs';

const videoAndFeeds = new Map([
  ['openai', { platform: 'chatgpt' }],
  ['claude-resources', { platform: 'claude' }],
  ['claude-youtube', { platform: 'claude' }],
  ['openai-youtube', { platform: 'chatgpt' }],
]);

const releaseFeeds = new Map([
  ['anthropic-code', { repository: 'anthropics/claude-code', platform: 'claude', toolLabel: 'Claude Code' }],
  ['openai-codex', { repository: 'openai/codex', platform: 'chatgpt', toolLabel: 'Codex' }],
]);

export const newsSources = catalog.flatMap((source) => {
  if (videoAndFeeds.has(source.id)) return { ...source, ...videoAndFeeds.get(source.id), format: 'feed' };
  const release = releaseFeeds.get(source.id);
  if (!release) return [];

  // The releases API gives the publication date even for an edited release.
  return {
    ...source, ...release, format: 'github-releases',
    url: `https://api.github.com/repos/${release.repository}/releases?per_page=30`,
    publicUrl: `https://github.com/${release.repository}/releases`,
  };
});

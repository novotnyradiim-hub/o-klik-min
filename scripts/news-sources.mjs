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

// The releases API gives the publication date even for an edited release.
const githubReleases = ({ repository, ...source }) => ({
  ...source, repository, format: 'github-releases',
  url: `https://api.github.com/repos/${repository}/releases?per_page=30`,
  publicUrl: `https://github.com/${repository}/releases`,
});

const workspaceUpdates = 'https://workspaceupdates.googleblog.com';
const workspaceFeed = (id, label, toolLabel, priority) => ({
  id, name: `Google Workspace Updates · ${label}`, toolLabel, category: 'Gemini a Google',
  priority, official: true, enabled: true, platform: 'other', kind: 'news', format: 'feed',
  url: `${workspaceUpdates}/feeds/posts/default/-/${encodeURIComponent(label)}?alt=rss`,
  publicUrl: `${workspaceUpdates}/search/label/${encodeURIComponent(label)}`,
});

export const newsSources = [
  ...catalog.flatMap((source) => {
    if (videoAndFeeds.has(source.id)) return { ...source, ...videoAndFeeds.get(source.id), format: 'feed' };
    const release = releaseFeeds.get(source.id);
    return release ? githubReleases({ ...source, ...release }) : [];
  }),
  {
    id: 'openai-release-notes', name: 'OpenAI · poznámky k vydáním',
    category: 'ChatGPT a OpenAI', priority: 102, official: true, enabled: true,
    platform: 'chatgpt', kind: 'news', format: 'feed',
    url: 'https://openai.com/products/release-notes/rss.xml',
    publicUrl: 'https://openai.com/products/release-notes/',
  },
  {
    id: 'claude-blog', name: 'Claude · produktové novinky', toolLabel: 'Claude',
    category: 'Claude a Anthropic', priority: 101, official: true, enabled: true,
    platform: 'claude', kind: 'news', format: 'feed',
    url: 'https://claude.com/blog/rss.xml',
    publicUrl: 'https://claude.com/blog',
  },
  {
    id: 'microsoft-copilot', name: 'Microsoft Copilot Blog', toolLabel: 'Microsoft Copilot',
    category: 'Microsoft Copilot', priority: 94, official: true, enabled: true,
    platform: 'other', kind: 'news', format: 'feed',
    url: 'https://techcommunity.microsoft.com/t5/s/gxcuf89792/rss/board?board.id=microsoft-copilot-blog',
    publicUrl: 'https://techcommunity.microsoft.com/category/microsoft-copilot',
  },
  {
    id: 'microsoft-excel', name: 'Microsoft Excel Blog', toolLabel: 'Excel',
    category: 'Excel a kancelářské aplikace', priority: 93, official: true, enabled: true,
    platform: 'other', kind: 'news', format: 'feed',
    url: 'https://techcommunity.microsoft.com/t5/s/gxcuf89792/rss/board?board.id=excelblog',
    publicUrl: 'https://techcommunity.microsoft.com/category/microsoft365/blog/excelblog',
  },
  workspaceFeed('google-workspace-gemini', 'Gemini', 'Gemini', 91),
  workspaceFeed('google-workspace-drive', 'Google Drive', 'Google Drive', 92),
  workspaceFeed('google-workspace-sheets', 'Google Sheets', 'Google Sheets', 92),
  githubReleases({
    id: 'n8n-releases', name: 'n8n · vydání', toolLabel: 'n8n', category: 'Automatizace',
    priority: 90, official: true, enabled: true, platform: 'other', kind: 'tool',
    repository: 'n8n-io/n8n',
    releaseTagPattern: /^n8n@\d+\.\d+\.\d+$/u,
    releaseBodyPattern: /^### Features\s*$/imu,
  }),
];

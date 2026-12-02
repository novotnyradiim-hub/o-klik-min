import { extensions } from './extensions.js';
import { githubProjects } from './github-content.js';
import { articlePlatforms } from './magazine.js';

import { match } from './search-text.js';

const toolsFor = { chatgpt: 'ChatGPT OpenAI', claude: 'Claude Anthropic' };
const field = (...values) => values.flat(Infinity).filter(Boolean).join(' ');
const route = (section, id) => `#${section}/${encodeURIComponent(id)}`;

export function buildSearchIndex({ stories, tips, work, prompts, videos }) {
  const groups = [
    ['Novinky', stories.map(item => ({
      title: item.title, summary: item.summary || item.importance, href: route('novinka', item.id),
      tools: field(item.toolLabel, item.feature?.service, articlePlatforms(item).map(platform => toolsFor[platform])),
      topics: field(item.categories, item.feature?.name),
    }))],
    ['Tipy a triky', tips.map(item => ({
      title: item.title, summary: item.benefit || item.summary, href: route('tipy', item.id),
      tools: field(item.tools), topics: field(item.categories, item.tags, item.topic, item.summary),
    }))],
    ['Pracovní postupy', work.map(item => ({
      title: item.title, summary: item.description, href: route('prace', item.id),
      tools: field(prompts.find(prompt => prompt.id === item.promptId)?.model), topics: item.category,
    }))],
    ['Prompty', prompts.map(item => ({
      title: item.title, summary: item.description, href: route('prompty', item.id),
      tools: item.model, topics: field(item.category, item.tags),
    }))],
    ['Video návody', videos.map(item => ({
      title: item.title, summary: item.summary, href: item.url, tools: field(item.tools),
      topics: field(item.platform, item.author, item.tags),
    }))],
    ['Rozšíření', extensions.map(item => ({
      title: item.title, summary: item.description, href: route('rozsireni', item.id),
      tools: toolsFor[item.tool], topics: item.type,
    }))],
    ['GitHub', githubProjects.map(item => ({
      title: item.name, summary: item.summary, href: route('github', item.id),
      tools: field(item.tools, item.compatibility), topics: field(item.category, item.tags),
    }))],
  ];
  return groups.map(([label, items]) => ({
    label, items: items.map(item => ({
      ...item, titleKey: match(item.title), toolKey: match(item.tools),
      contextKey: match(field(item.summary, item.topics)),
    })),
  }));
}

export function searchContent(index, query) {
  const term = match(query).trim().replace(/\s+/g, ' ');
  if (!term) return [];
  const words = [...new Set(term.split(' '))];
  return index.map(({ label, items }) => ({
    label,
    items: items.flatMap(item => {
      const weights = words.map(word => item.titleKey.includes(word) ? 8
        : item.toolKey.includes(word) ? 5 : item.contextKey.includes(word) ? 1 : 0);
      if (weights.includes(0)) return [];
      const score = weights.reduce((sum, weight) => sum + weight, 0) + (item.titleKey.includes(term) ? 4 : 0);
      return [{ ...item, score }];
    }).sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'cs')),
  })).filter(group => group.items.length);
}

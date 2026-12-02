const feed = (id, name, url, priority, options = {}) => ({
  id,
  name,
  url,
  priority,
  official: true,
  enabled: true,
  kind: "news",
  imagePolicy: "none",
  ...options,
});

export const catalog = [
  feed("openai", "OpenAI News", "https://openai.com/news/rss.xml", 100),
  feed("claude-resources", "Claude · návody a zdroje", "https://claude.com/resources/articles/rss.xml", 99),
  feed("anthropic-code", "Anthropic · Claude Code", "https://github.com/anthropics/claude-code/releases.atom", 98, { kind: "tool" }),
  feed("openai-codex", "OpenAI · Codex", "https://github.com/openai/codex/releases.atom", 97, { kind: "tool" }),
  feed("claude-youtube", "Claude · YouTube", "https://www.youtube.com/feeds/videos.xml?channel_id=UCV03SRZXJEz-hchIAogeJOg", 96, { kind: "video" }),
  feed("openai-youtube", "OpenAI · YouTube", "https://www.youtube.com/feeds/videos.xml?channel_id=UCXZCJLdBC09xxGZ6gcdrc6A", 95, { kind: "video" }),
  feed("google-ai", "Google AI", "https://blog.google/innovation-and-ai/technology/ai/rss/", 94),
  feed("deepmind", "Google DeepMind", "https://deepmind.google/blog/rss.xml", 94),
  feed("github-copilot", "GitHub Copilot", "https://github.blog/changelog/label/copilot/feed/", 92, { kind: "tool" }),
  feed("microsoft-365", "Microsoft 365", "https://www.microsoft.com/en-us/microsoft-365/blog/feed/", 90),
  feed("autodesk-aec", "Autodesk · architektura a stavebnictví", "https://www.autodesk.com/blogs/aec/feed/", 89),
  feed("hugging-face", "Hugging Face", "https://huggingface.co/blog/feed.xml", 87),
  feed("ars-ai", "Ars Technica · AI", "https://arstechnica.com/ai/feed/", 85, { official: false }),
  feed("nvidia", "NVIDIA Blog", "https://blogs.nvidia.com/feed/", 81),
  feed("simon-willison", "Simon Willison", "https://simonwillison.net/atom/everything/", 80, { official: false }),
  feed("meta-engineering", "Meta Engineering · ML", "https://engineering.fb.com/category/ml-applications/feed/", 78),
  feed("deepmind-youtube", "Google DeepMind · YouTube", "https://www.youtube.com/feeds/videos.xml?channel_id=UCP7jMXSY2xbc3KCAE0MHQ-A", 77, { kind: "video" }),
  feed("mistral-releases", "Mistral AI · mistral-common", "https://github.com/mistralai/mistral-common/releases.atom", 74, { kind: "tool" }),
  feed("verge-ai", "The Verge · AI", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", 72, { official: false }),
  feed("techcrunch-ai", "TechCrunch · AI", "https://techcrunch.com/category/artificial-intelligence/feed/", 70, { enabled: false, official: false }),
  feed("google-research", "Google Research", "https://research.google/blog/rss/", 68, { enabled: false }),
  feed("aws-ml", "AWS Machine Learning", "https://aws.amazon.com/blogs/machine-learning/feed/", 66, { enabled: false }),
];

const knownFeedHosts = new Set([
  ...catalog.map((source) => new URL(source.url).hostname),
  "www.openai.com", "mistral.ai", "www.mistral.ai", "rss.arxiv.org",
  "azure.microsoft.com", "blogs.microsoft.com", "www.nvidia.com", "autodeskblog.wpengine.com",
  "www.claude.com", "www.wired.com", "techcommunity.microsoft.com", "workspaceupdates.googleblog.com",
]);

export function isPublicHostname(hostname) {
  const labels = hostname.split(".");
  return labels.length >= 2
    && labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label))
    && /^[a-z][a-z0-9-]*$/u.test(labels.at(-1))
    && !["local", "localhost", "internal", "test", "invalid", "example", "onion"].includes(labels.at(-1));
}

export function isAllowedFeedUrl(input, allowHosts = []) {
  try {
    const url = new URL(input);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash
      || url.href.length > 2000 || !isPublicHostname(url.hostname)) return false;
    if (knownFeedHosts.has(url.hostname)) return true;
    const additional = typeof allowHosts === "string" ? allowHosts.split(/[\s,]+/u) : allowHosts;
    return [...(additional ?? [])].some((host) => String(host).trim().toLowerCase() === url.hostname);
  } catch {
    return false;
  }
}

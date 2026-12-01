// Přehled sledovaných tvůrců. Vlastní RSS nebo Atom přidejte do tipFeeds.
export const tipCreators = [
  { id: 'simon-willison', name: 'Simon Willison', url: 'https://simonwillison.net/', platform: 'blog', language: 'EN' },
  { id: 'one-useful-thing', name: 'Ethan Mollick', url: 'https://www.oneusefulthing.org/', platform: 'newsletter', language: 'EN' },
  { id: 'pavel-minar', name: 'Pavel Minář', url: 'https://www.minar.cz/', platform: 'blog', language: 'CZ' },
  { id: 'jaromir-svetlik', name: 'Jaromír Světlík', url: 'https://jaromirsvetlik.cz/', platform: 'blog', language: 'CZ' },
  { id: 'promptovna', name: 'Promptovna', url: 'https://promptovna.cz/', platform: 'blog', language: 'CZ' },
  { id: 'ai-v-kostce', name: 'AI v kostce', url: 'https://www.youtube.com/@AIvkostce', platform: 'youtube', language: 'CZ' },
  { id: 'pavel-minar-video', name: 'Pavel Minář', url: 'https://www.youtube.com/@PavelMinar', platform: 'youtube', language: 'CZ' },
  { id: 'notvokzzy', name: '@notvokzzy', url: 'https://www.instagram.com/notvokzzy/', platform: 'instagram', language: 'CZ' },
];

// Veřejné kanály, které aplikace načítá v rámci aktualizace tipů.
export const tipFeeds = [
  { id: 'simon-atom', creatorId: 'simon-willison', url: 'https://simonwillison.net/atom/everything/', priority: 94 },
  { id: 'mollick-rss', creatorId: 'one-useful-thing', url: 'https://www.oneusefulthing.org/feed', priority: 88 },
  { id: 'minar-rss', creatorId: 'pavel-minar', url: 'https://www.minar.cz/feed/', priority: 93 },
  { id: 'svetlik-rss', creatorId: 'jaromir-svetlik', url: 'https://jaromirsvetlik.cz/feed/', priority: 95 },
  { id: 'promptovna-rss', creatorId: 'promptovna', url: 'https://promptovna.cz/rss.xml', priority: 92 },
  { id: 'ai-v-kostce-atom', creatorId: 'ai-v-kostce', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCbGD49lLTJkCZJal3Doikog', priority: 91 },
  { id: 'minar-video-atom', creatorId: 'pavel-minar-video', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCTli1bRIJXBn9ukrcQdhCcA', priority: 86 },
];

// Odkazy k prověření. Jeden záznam má tvar { url, creatorId?, feedId? }.
export const manualTipLinks = [];

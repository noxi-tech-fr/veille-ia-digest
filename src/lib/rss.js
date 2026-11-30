import Parser from 'rss-parser';

const parser = new Parser();
const USER_AGENT = 'Mozilla/5.0 (compatible; veille-ia-digest/1.0; +https://github.com/noxi-tech-fr/veille-ia-digest)';

/** Supprime les balises HTML et compacte les espaces. */
export function cleanText(html = '', max = 400) {
  const text = String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Lit un flux RSS/Atom et renvoie des articles normalisés. */
export async function fetchFeed(url) {
  // On télécharge nous-mêmes avec un délai maximal : un site lent ou qui
  // ne ferme pas la connexion ne bloque plus tout le digest.
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = (await res.text())
    // Certains flux contiennent des « & » non échappés, que le parseur refuse.
    .replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]*|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
  const feed = await parser.parseString(xml);
  const source = cleanText(feed.title || new URL(url).hostname, 60);
  return (feed.items || []).map((item) => ({
    title: cleanText(item.title, 200),
    link: item.link,
    summary: cleanText(item.contentSnippet || item.content || item.summary || '', 400),
    date: new Date(item.isoDate || item.pubDate || 0),
    source,
  }));
}

/** Garde les articles publiés après `since` et ayant un titre et un lien. */
export function filterRecent(items, since) {
  return items.filter(
    (it) => it.title && it.link && !Number.isNaN(it.date.getTime()) && it.date >= since,
  );
}

/** Retire les doublons (même lien ou même titre), en gardant le plus récent. */
export function dedupe(items) {
  const seen = new Set();
  const out = [];
  for (const it of [...items].sort((a, b) => b.date - a.date)) {
    const linkKey = it.link.replace(/[?#].*$/, '').replace(/\/$/, '');
    const titleKey = it.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (seen.has(linkKey) || seen.has(titleKey)) continue;
    seen.add(linkKey);
    seen.add(titleKey);
    out.push(it);
  }
  return out;
}

/**
 * Récupère tous les flux d'un salon. Un flux en erreur est ignoré
 * (et signalé dans `errors`) pour ne pas bloquer le digest.
 */
export async function collectArticles(feeds, since) {
  const errors = [];
  const results = await Promise.allSettled(feeds.map((url) => fetchFeed(url)));
  const items = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value);
    else errors.push({ url: feeds[i], error: r.reason?.message || String(r.reason) });
  });
  return { articles: dedupe(filterRecent(items, since)), errors };
}

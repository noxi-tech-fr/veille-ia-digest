/**
 * Vérifie tous les flux RSS de la config : statut et nombre d'articles
 * publiés ces dernières 24 h. Utile après avoir ajouté une source.
 */
import { allTopicChannels } from '../config/topics.js';
import { fetchFeed, filterRecent } from './lib/rss.js';

const since = new Date(Date.now() - 24 * 3600_000);
let broken = 0;

for (const channel of allTopicChannels) {
  console.log(`\n${channel.name}`);
  const results = await Promise.allSettled(channel.feeds.map((url) => fetchFeed(url)));
  results.forEach((r, i) => {
    const url = channel.feeds[i];
    if (r.status === 'fulfilled') {
      console.log(`  ✅ ${String(r.value.length).padStart(3)} articles, ${String(filterRecent(r.value, since).length).padStart(3)} sur 24 h  ${url}`);
    } else {
      broken++;
      console.log(`  ❌ ${url} : ${r.reason?.message}`);
    }
  });
}

console.log(`\n${broken} flux en erreur.`);
process.exit(0);

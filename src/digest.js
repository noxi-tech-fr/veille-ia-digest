/**
 * Digest quotidien : pour chaque salon thématique, lit les flux RSS des
 * dernières 24 h, les résume avec Gemini et publie le résultat sur Discord.
 *
 * Variables d'environnement : voir .env.example.
 * DRY_RUN=1 affiche les messages dans la console au lieu de les publier.
 */
import 'dotenv/config';
import { allTopicChannels } from '../config/topics.js';
import { collectArticles } from './lib/rss.js';
import { summarize, fallbackDigest } from './lib/gemini.js';
import { discordApi, buildMessage, parisHour, WEBHOOK_NAME } from './lib/discord.js';

const env = process.env;
const args = process.argv.slice(2);
const flag = (name, envName) => args.includes(`--${name}`) || ['1', 'true'].includes(String(env[envName]).trim());
// Options en arguments (--dry, --force) : fonctionnent sous Windows, Mac et Linux.
const DRY_RUN = flag('dry', 'DRY_RUN');
const LOOKBACK_HOURS = Number(env.LOOKBACK_HOURS || 24);
const MAX_POINTS = Number(env.MAX_POINTS || 5);
// Modèle principal, puis modèle(s) de secours si Gemini est surchargé.
const MODEL = env.GEMINI_MODEL || 'gemini-3.8-flash,gemini-flash-lite-latest';
// Pause entre deux appels Gemini, pour rester sous le quota gratuit.
const GEMINI_DELAY_MS = Number(env.GEMINI_DELAY_MS || 7000);
const TARGET_HOUR = Number(env.TARGET_HOUR || 7);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function required(name) {
  if (!env[name]) {
    console.error(`❌ Variable manquante : ${name} (voir .env.example)`);
    process.exit(1);
  }
  return env[name];
}

/** Associe chaque salon de la config à son salon Discord et à son webhook. */
async function resolveTargets(token, guildId) {
  const [channels, webhooks] = await Promise.all([
    discordApi(`/guilds/${guildId}/channels`, { token }),
    discordApi(`/guilds/${guildId}/webhooks`, { token }),
  ]);
  const byName = new Map(channels.filter((c) => c.type === 0 || c.type === 5).map((c) => [c.name, c]));
  const targets = new Map();
  for (const ch of allTopicChannels) {
    const dc = byName.get(ch.name);
    if (!dc) {
      console.warn(`⚠️  Salon introuvable sur le serveur : ${ch.name} (lance npm run setup)`);
      continue;
    }
    const hook = webhooks.find((w) => w.channel_id === dc.id && w.name === WEBHOOK_NAME && w.token);
    targets.set(ch.key, { channelId: dc.id, webhook: hook });
  }
  return targets;
}

async function publish(target, message, token) {
  if (target.webhook) {
    return discordApi(`/webhooks/${target.webhook.id}/${target.webhook.token}?wait=true`, {
      method: 'POST',
      body: message,
    });
  }
  // Pas de webhook : le bot publie lui-même (sans nom personnalisé).
  const { username, ...botMessage } = message;
  return discordApi(`/channels/${target.channelId}/messages`, { token, method: 'POST', body: botMessage });
}

async function main() {
  const manual = flag('force', 'FORCE_RUN');
  if (!manual && !DRY_RUN && parisHour() !== TARGET_HOUR) {
    // Le workflow tourne à 5 h et 6 h UTC pour couvrir l'heure d'été et
    // l'heure d'hiver : on ne publie que si c'est bien 7 h à Paris.
    console.log(`⏭️  Il est ${parisHour()} h à Paris, publication prévue à ${TARGET_HOUR} h : rien à faire.`);
    return;
  }

  const geminiKey = env.GEMINI_API_KEY;
  if (!geminiKey) console.warn('⚠️  GEMINI_API_KEY absente : digests sans résumé IA.');

  let token;
  let targets = new Map();
  if (!DRY_RUN) {
    token = required('DISCORD_TOKEN');
    targets = await resolveTargets(token, required('DISCORD_GUILD_ID'));
  }

  const only = env.ONLY ? env.ONLY.split(',').map((s) => s.trim()) : null;
  const channels = allTopicChannels.filter((c) => !only || only.includes(c.key));
  const since = new Date(Date.now() - LOOKBACK_HOURS * 3600_000);
  const report = { posted: 0, empty: 0, failed: 0, feedErrors: 0 };

  for (const [i, channel] of channels.entries()) {
    console.log(`\n▶ ${channel.name}`);
    try {
      const { articles, errors } = await collectArticles(channel.feeds, since);
      report.feedErrors += errors.length;
      errors.forEach((e) => console.warn(`  ⚠️  Flux ignoré ${e.url} : ${e.error}`));
      console.log(`  ${articles.length} article(s) récent(s)`);
      if (articles.length === 0) {
        report.empty++;
        continue;
      }

      const selection = articles.slice(0, 30);
      let digest;
      if (geminiKey) {
        try {
          if (i > 0) await sleep(GEMINI_DELAY_MS);
          digest = await summarize(channel, selection, { apiKey: geminiKey, model: MODEL, maxPoints: MAX_POINTS });
        } catch (err) {
          console.warn(`  ⚠️  Gemini : ${err.message}. Digest de secours utilisé.`);
        }
      }
      digest ??= fallbackDigest(selection, MAX_POINTS);

      const message = buildMessage(channel, digest, { articleCount: articles.length });
      if (DRY_RUN) {
        console.log(JSON.stringify(message.embeds[0], null, 2));
      } else {
        const target = targets.get(channel.key);
        if (!target) throw new Error('salon absent du serveur');
        await publish(target, message, token);
        console.log('  ✅ Publié');
      }
      report.posted++;
    } catch (err) {
      report.failed++;
      console.error(`  ❌ ${err.message}`);
    }
  }

  console.log(
    `\nBilan : ${report.posted} publié(s), ${report.empty} sans actualité, ${report.failed} en échec, ${report.feedErrors} flux en erreur.`,
  );
  if (report.failed > 0 && report.posted === 0) process.exit(1);
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

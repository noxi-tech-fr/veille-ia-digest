/**
 * Rangs selon l'activité : compte les nouveaux messages écrits dans les
 * salons de discussion et dans les fils, puis donne à chaque membre le rang
 * qui correspond (🌱 Nouveau dès 1 message, 🙂 Membre dès 10, 🦉 Aîné dès 100).
 *
 * Lancé toutes les heures par GitHub Actions : pas de bot à héberger.
 * Le compteur est gardé dans un fichier JSON posté par le bot dans le salon
 * privé 🤖・données-bot.
 */
import 'dotenv/config';
import { community } from '../config/topics.js';
import { ranks, dataChannel } from '../config/roles.js';
import { discordApi } from './lib/discord.js';
import { emptyState, countMessages, rankUpdates } from './lib/ranks.js';

const { DISCORD_TOKEN: token, DISCORD_GUILD_ID: guildId } = process.env;
const STATE_FILE = 'ranks-state.json';
const MAX_PAGES_PER_CHANNEL = 50;

if (!token || !guildId) {
  console.error('❌ DISCORD_TOKEN et DISCORD_GUILD_ID sont obligatoires (voir .env.example).');
  process.exit(1);
}

/** Dernier fichier d'état posté par le bot dans le salon de données. */
async function loadState(channelId, botId) {
  const messages = await discordApi(`/channels/${channelId}/messages?limit=20`, { token });
  const msg = messages.find((m) => m.author.id === botId && m.attachments?.some((a) => a.filename === STATE_FILE));
  if (!msg) return { state: emptyState(), messageId: null };
  const file = msg.attachments.find((a) => a.filename === STATE_FILE);
  const res = await fetch(file.url);
  if (!res.ok) throw new Error(`Lecture du compteur impossible (HTTP ${res.status})`);
  return { state: { ...emptyState(), ...(await res.json()) }, messageId: msg.id };
}

/** Poste le nouvel état puis supprime l'ancien message. */
async function saveState(channelId, state, previousId) {
  const form = new FormData();
  form.append('payload_json', JSON.stringify({ content: `Compteur de messages mis à jour (${new Date().toISOString()})` }));
  form.append('files[0]', new Blob([JSON.stringify(state)], { type: 'application/json' }), STATE_FILE);
  const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bot ${token}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Sauvegarde du compteur impossible : HTTP ${res.status} ${await res.text()}`);
  if (previousId) await discordApi(`/channels/${channelId}/messages/${previousId}`, { token, method: 'DELETE' }).catch(() => {});
}

/** Lit les messages d'un salon depuis le dernier passage. */
async function scanChannel(state, channel) {
  let read = 0;
  for (let page = 0; page < MAX_PAGES_PER_CHANNEL; page++) {
    const after = state.cursors[channel.id] ?? '0';
    const messages = await discordApi(`/channels/${channel.id}/messages?after=${after}&limit=100`, { token });
    if (messages.length === 0) break;
    countMessages(state, channel.id, messages);
    read += messages.length;
    if (messages.length < 100) break;
  }
  return read;
}

async function main() {
  const [me, channels, roles, active] = await Promise.all([
    discordApi('/users/@me', { token }),
    discordApi(`/guilds/${guildId}/channels`, { token }),
    discordApi(`/guilds/${guildId}/roles`, { token }),
    discordApi(`/guilds/${guildId}/threads/active`, { token }),
  ]);

  const data = channels.find((c) => c.name === dataChannel.name);
  if (!data) throw new Error(`Salon ${dataChannel.name} introuvable : lance d'abord npm run setup.`);

  // Salons où les membres écrivent + fils actifs (y compris dans les salons de veille).
  const chatNames = new Set(Object.values(community).flatMap((g) => g.channels.filter((c) => !c.readOnly).map((c) => c.name)));
  const toScan = [...channels.filter((c) => c.type === 0 && chatNames.has(c.name)), ...(active.threads || [])];

  const { state, messageId } = await loadState(data.id, me.id);
  let scanned = 0;
  for (const channel of toScan) {
    try {
      scanned += await scanChannel(state, channel);
    } catch (err) {
      console.warn(`⚠️  ${channel.name} ignoré : ${err.message}`);
    }
  }
  console.log(`${scanned} nouveau(x) message(s) lu(s) dans ${toScan.length} salon(s) et fil(s).`);

  const roleId = new Map(ranks.map((r) => [r.key, roles.find((role) => role.name === r.name)?.id]));
  const missing = ranks.filter((r) => !roleId.get(r.key));
  if (missing.length) throw new Error(`Rôles introuvables : ${missing.map((r) => r.name).join(', ')}. Lance npm run setup.`);

  for (const u of rankUpdates(state, ranks)) {
    const label = ranks.find((r) => r.key === u.to).name;
    try {
      await discordApi(`/guilds/${guildId}/members/${u.userId}/roles/${roleId.get(u.to)}`, { token, method: 'PUT' });
      if (u.from && roleId.get(u.from)) {
        await discordApi(`/guilds/${guildId}/members/${u.userId}/roles/${roleId.get(u.from)}`, { token, method: 'DELETE' });
      }
      console.log(`⬆️  ${u.userId} : ${label} (${u.count} messages)`);
      state.ranks[u.userId] = u.to;
    } catch (err) {
      // Membre parti du serveur (404) : on note le rang pour ne pas réessayer.
      // Autre erreur (permissions…) : on réessaiera au prochain passage.
      if (err.message.includes('HTTP 404')) state.ranks[u.userId] = u.to;
      console.warn(`⚠️  Rang non attribué à ${u.userId} : ${err.message.slice(0, 120)}`);
    }
  }

  await saveState(data.id, state, messageId);
  console.log('✅ Rangs à jour.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌', err.message);
    process.exit(1);
  });

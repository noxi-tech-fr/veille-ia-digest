/**
 * Installe (ou met à jour) le serveur Discord :
 *  1. crée les catégories et les salons décrits dans config/topics.js ;
 *  2. met les salons de veille en lecture seule (réactions et fils autorisés) ;
 *  3. crée un webhook « Veille & Co » par salon de veille ;
 *  4. publie les règles ;
 *  5. crée les rôles : Créatrice, Modération, rangs (selon les messages) et un rôle
 *     par catégorie de veille, plus un espace privé pour la modération ;
 *  6. active le mode Communauté et l'onboarding : chaque membre choisit ses
 *     sujets et reçoit le rôle qui lui ouvre les salons correspondants.
 *
 * Le script est idempotent : on peut le relancer après avoir modifié la config.
 */
import 'dotenv/config';
import {
  Client,
  GatewayIntentBits,
  ChannelType,
  PermissionFlagsBits,
  GuildFeature,
  GuildVerificationLevel,
  GuildExplicitContentFilter,
  GuildOnboardingMode,
  GuildOnboardingPromptType,
  SnowflakeUtil,
} from 'discord.js';
import { community, topics, rulesText, onboardingQuestion } from '../config/topics.js';
import { ownerRole, modRole, modCategory, dataChannel, ranks, topicRoleName } from '../config/roles.js';
import { WEBHOOK_NAME } from './lib/discord.js';

const { DISCORD_TOKEN, DISCORD_GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !DISCORD_GUILD_ID) {
  console.error('❌ DISCORD_TOKEN et DISCORD_GUILD_ID sont obligatoires (voir .env.example).');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const P = PermissionFlagsBits;

/** Permissions du bot dans les salons qu'il gère. */
const botOverwrite = (guild) => ({
  id: guild.members.me.id,
  allow: [P.ViewChannel, P.SendMessages, P.ManageWebhooks, P.EmbedLinks, P.ManageChannels],
});

/** Salon public en lecture seule (règles, annonces). */
function readOnlyOverwrites(guild, roles) {
  return [
    {
      id: guild.roles.everyone.id,
      deny: [P.SendMessages],
      allow: [P.ViewChannel, P.AddReactions],
    },
    { id: roles.mod.id, allow: [P.SendMessages, P.ManageMessages] },
    botOverwrite(guild),
  ];
}

/**
 * Salon de veille : invisible par défaut, visible et en lecture seule pour
 * les membres qui ont le rôle de la catégorie (réactions et fils autorisés).
 */
function topicOverwrites(guild, roles, topicRole) {
  return [
    { id: guild.roles.everyone.id, deny: [P.ViewChannel, P.SendMessages] },
    {
      id: topicRole.id,
      allow: [P.ViewChannel, P.ReadMessageHistory, P.AddReactions, P.CreatePublicThreads, P.SendMessagesInThreads],
    },
    { id: roles.mod.id, allow: [P.ViewChannel, P.ManageMessages, P.ManageThreads] },
    botOverwrite(guild),
  ];
}

/** Espace modération : réservé à la créatrice et à l'équipe de modération. */
function modOverwrites(guild, roles) {
  return [
    { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
    { id: roles.owner.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
    { id: roles.mod.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
    botOverwrite(guild),
  ];
}

/** Crée ou met à jour un rôle (retrouvé par son nom). */
async function ensureRole(guild, spec) {
  const data = {
    name: spec.name,
    colors: { primaryColor: spec.color ?? 0 },
    hoist: Boolean(spec.hoist),
    mentionable: false,
    permissions: (spec.permissions ?? []).map((p) => P[p]),
  };
  const existing = guild.roles.cache.find((r) => r.name === spec.name);
  if (existing) return existing.edit(data);
  console.log(`  + rôle ${spec.name}`);
  return guild.roles.create(data);
}

/** Range les rôles sous celui du bot, dans l'ordre donné (du haut vers le bas). */
async function orderRoles(guild, ordered) {
  const top = guild.members.me.roles.highest.position;
  try {
    await guild.roles.setPositions(ordered.map((role, i) => ({ role, position: Math.max(top - 1 - i, 1) })));
  } catch (err) {
    console.warn(`  ⚠️  Ordre des rôles non modifié (${err.message}). Range-les à la main dans Paramètres du serveur → Rôles, en gardant le rôle du bot tout en haut.`);
  }
}

async function ensureCategory(guild, name, position, permissionOverwrites = []) {
  const existing = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === name);
  if (existing) {
    await existing.permissionOverwrites.set(permissionOverwrites);
    return existing;
  }
  console.log(`  + catégorie ${name}`);
  return guild.channels.create({ name, type: ChannelType.GuildCategory, position, permissionOverwrites });
}

async function ensureTextChannel(guild, category, spec, permissionOverwrites = []) {
  const options = {
    topic: spec.topic ?? `${spec.description}. Résumé de l’actualité chaque matin à 7 h.`,
    parent: category.id,
    permissionOverwrites,
  };
  const existing = guild.channels.cache.find((c) => c.type === ChannelType.GuildText && c.name === spec.name);
  if (existing) {
    await existing.edit({ topic: options.topic, parent: category.id, lockPermissions: false });
    await existing.permissionOverwrites.set(options.permissionOverwrites);
    return existing;
  }
  console.log(`  + salon ${spec.name}`);
  return guild.channels.create({ name: spec.name, type: ChannelType.GuildText, ...options });
}

async function ensureWebhook(channel) {
  const hooks = await channel.fetchWebhooks();
  const mine = hooks.find((h) => h.name === WEBHOOK_NAME && h.owner?.id === channel.client.user.id);
  if (mine) return mine;
  console.log(`  + webhook ${channel.name}`);
  return channel.createWebhook({ name: WEBHOOK_NAME, avatar: channel.client.user.displayAvatarURL() });
}

async function ensureRules(channel) {
  const messages = await channel.messages.fetch({ limit: 10 });
  const mine = messages.find((m) => m.author.id === channel.client.user.id);
  if (mine) await mine.edit(rulesText);
  else await channel.send(rulesText);
}

async function enableCommunity(guild, rules, updates) {
  if (guild.features.includes(GuildFeature.Community)) {
    await guild.edit({ rulesChannel: rules, publicUpdatesChannel: updates });
    return;
  }
  console.log('  + activation du mode Communauté');
  await guild.edit({
    features: [...guild.features, GuildFeature.Community],
    verificationLevel: Math.max(guild.verificationLevel, GuildVerificationLevel.Low),
    explicitContentFilter: GuildExplicitContentFilter.AllMembers,
    rulesChannel: rules,
    publicUpdatesChannel: updates,
  });
}

/**
 * Discord limite le nombre de questions d'onboarding : on pose donc une
 * seule question, avec une réponse par catégorie. Chaque réponse donne le
 * rôle de la catégorie, qui rend ses salons visibles. Les membres changent
 * leurs choix à tout moment dans « Salons et rôles ».
 */
async function setupOnboarding(guild, defaultChannels, topicRoles, withEmoji = true) {
  const options = topics.map((cat) => ({
    // Discord exige un identifiant, même pour une nouvelle option.
    id: SnowflakeUtil.generate().toString(),
    title: cat.label,
    description: cat.channels.map((ch) => ch.title).join(', ').slice(0, 100),
    ...(withEmoji ? { emoji: cat.emoji } : {}),
    channels: [],
    roles: [topicRoles.get(cat.key).id],
  }));
  await guild.editOnboarding({
    enabled: true,
    mode: GuildOnboardingMode.OnboardingDefault,
    defaultChannels: defaultChannels.map((c) => c.id),
    prompts: [
      {
        id: SnowflakeUtil.generate().toString(),
        title: onboardingQuestion,
        type: GuildOnboardingPromptType.MultipleChoice,
        singleSelect: false,
        required: false,
        inOnboarding: true,
        options,
      },
    ],
  });
}

client.once('clientReady', async () => {
  try {
    const guild = await client.guilds.fetch(DISCORD_GUILD_ID);
    await guild.channels.fetch();
    await guild.members.fetchMe();
    console.log(`Serveur : ${guild.name}`);

    // 1. Rôles
    console.log('\nRôles');
    await guild.roles.fetch();
    const roles = { owner: await ensureRole(guild, ownerRole), mod: await ensureRole(guild, modRole) };
    const rankRoles = [];
    for (const rank of [...ranks].sort((a, b) => b.minMessages - a.minMessages)) rankRoles.push(await ensureRole(guild, rank));
    const topicRoles = new Map();
    for (const cat of topics) topicRoles.set(cat.key, await ensureRole(guild, { name: topicRoleName(cat) }));
    await orderRoles(guild, [roles.owner, roles.mod, ...rankRoles, ...topicRoles.values()]);
    const owner = await guild.fetchOwner();
    if (!owner.roles.cache.has(roles.owner.id)) {
      await owner.roles.add(roles.owner);
      console.log(`  + ${ownerRole.name} attribué à ${owner.user.username}`);
    }

    // 2. Salons d'accueil et de discussion
    const byKey = new Map();
    let position = 0;
    for (const group of Object.values(community)) {
      console.log(`\n${group.name}`);
      const cat = await ensureCategory(guild, group.name, position++);
      for (const spec of group.channels) {
        const overwrites = spec.readOnly ? readOnlyOverwrites(guild, roles) : [];
        byKey.set(spec.key, await ensureTextChannel(guild, cat, spec, overwrites));
      }
    }

    // 3. Salons de veille (visibles avec le rôle de la catégorie) + webhooks
    for (const group of topics) {
      console.log(`\n${group.name}`);
      const overwrites = topicOverwrites(guild, roles, topicRoles.get(group.key));
      const cat = await ensureCategory(guild, group.name, position++, overwrites);
      for (const spec of group.channels) {
        const channel = await ensureTextChannel(guild, cat, spec, overwrites);
        await ensureWebhook(channel);
      }
    }

    // 4. Espace modération privé
    console.log(`\n${modCategory.name}`);
    const modOw = modOverwrites(guild, roles);
    const modCat = await ensureCategory(guild, modCategory.name, position++, modOw);
    for (const spec of [...modCategory.channels, dataChannel]) await ensureTextChannel(guild, modCat, spec, modOw);

    // 5. Règles
    console.log('\nRègles et mode Communauté');
    await ensureRules(byKey.get('rules'));
    await enableCommunity(guild, byKey.get('rules'), byKey.get('announcements'));

    // 6. Onboarding : chacun choisit ses sujets (et reçoit les rôles)
    console.log('Onboarding');
    const defaults = [...byKey.values()];
    try {
      await setupOnboarding(guild, defaults, topicRoles);
    } catch (err) {
      console.warn(`  ⚠️  Onboarding avec emojis refusé (${err.message}), nouvel essai sans emojis.`);
      await setupOnboarding(guild, defaults, topicRoles, false);
    }

    console.log('\nPense à lancer « npm run ranks » pour donner leur rang aux membres déjà actifs.');
    console.log('\n✅ Serveur prêt ! Les digests arriveront chaque matin à 7 h.');
  } catch (err) {
    console.error('\n❌ Échec de l’installation :', err.message);
    if (err.rawError) console.error(JSON.stringify(err.rawError, null, 2));
    process.exitCode = 1;
  } finally {
    await client.destroy();
  }
});

client.login(DISCORD_TOKEN);

/**
 * Installe (ou met à jour) le serveur Discord :
 *  1. crée les catégories et les salons décrits dans config/topics.js ;
 *  2. met les salons de veille en lecture seule (réactions et fils autorisés) ;
 *  3. crée un webhook « Veille & Co » par salon de veille ;
 *  4. publie les règles ;
 *  5. active le mode Communauté et l'onboarding, pour que chaque membre
 *     choisisse les sujets qu'il veut suivre.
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
import { WEBHOOK_NAME } from './lib/discord.js';

const { DISCORD_TOKEN, DISCORD_GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !DISCORD_GUILD_ID) {
  console.error('❌ DISCORD_TOKEN et DISCORD_GUILD_ID sont obligatoires (voir .env.example).');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

/** Permissions de @everyone dans un salon en lecture seule. */
function readOnlyOverwrites(guild) {
  return [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.SendMessages],
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.AddReactions,
        PermissionFlagsBits.CreatePublicThreads,
        PermissionFlagsBits.SendMessagesInThreads,
      ],
    },
    {
      id: guild.members.me.id,
      allow: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.EmbedLinks],
    },
  ];
}

async function ensureCategory(guild, name, position) {
  const existing = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === name);
  if (existing) return existing;
  console.log(`  + catégorie ${name}`);
  return guild.channels.create({ name, type: ChannelType.GuildCategory, position });
}

async function ensureTextChannel(guild, category, spec, readOnly) {
  const options = {
    topic: spec.topic ?? `${spec.description}. Résumé de l’actualité chaque matin à 7 h.`,
    parent: category.id,
    permissionOverwrites: readOnly ? readOnlyOverwrites(guild) : [],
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
 * seule question, avec une réponse par catégorie qui affiche tous ses salons.
 * Les membres peuvent ensuite affiner salon par salon via « Parcourir les salons ».
 */
async function setupOnboarding(guild, defaultChannels, topicChannels, withEmoji = true) {
  const options = topics.map((cat) => ({
    // Discord exige un identifiant, même pour une nouvelle option.
    id: SnowflakeUtil.generate().toString(),
    title: cat.label,
    description: cat.channels.map((ch) => ch.title).join(', ').slice(0, 100),
    ...(withEmoji ? { emoji: cat.emoji } : {}),
    channels: cat.channels.map((ch) => topicChannels.get(ch.key).id),
    roles: [],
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

    // 1. Salons d'accueil et de discussion
    const byKey = new Map();
    let position = 0;
    for (const group of Object.values(community)) {
      console.log(`\n${group.name}`);
      const cat = await ensureCategory(guild, group.name, position++);
      for (const spec of group.channels) {
        byKey.set(spec.key, await ensureTextChannel(guild, cat, spec, Boolean(spec.readOnly)));
      }
    }

    // 2. Salons de veille + webhooks
    const topicChannels = new Map();
    for (const group of topics) {
      console.log(`\n${group.name}`);
      const cat = await ensureCategory(guild, group.name, position++);
      for (const spec of group.channels) {
        const channel = await ensureTextChannel(guild, cat, spec, true);
        await ensureWebhook(channel);
        topicChannels.set(spec.key, channel);
      }
    }

    // 3. Règles
    console.log('\nRègles et mode Communauté');
    await ensureRules(byKey.get('rules'));
    await enableCommunity(guild, byKey.get('rules'), byKey.get('announcements'));

    // 4. Onboarding : chacun choisit ses sujets
    console.log('Onboarding');
    const defaults = [...byKey.values()];
    try {
      await setupOnboarding(guild, defaults, topicChannels);
    } catch (err) {
      console.warn(`  ⚠️  Onboarding avec emojis refusé (${err.message}), nouvel essai sans emojis.`);
      await setupOnboarding(guild, defaults, topicChannels, false);
    }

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

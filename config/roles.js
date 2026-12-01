/**
 * Rôles du serveur.
 *
 * Ordre dans la liste des membres (du haut vers le bas) :
 *   Créatrice → Modération → rangs (du plus haut au plus bas) → rôles de sujets.
 */

/** Rôle de la créatrice : attribué automatiquement à la propriétaire du serveur. */
export const ownerRole = {
  name: '👑 Créatrice',
  color: 0xffb347,
  hoist: true,
};

/** Rôle de l'équipe de modération : à donner à la main aux modérateurs. */
export const modRole = {
  name: '🛡️ Modération',
  color: 0x5865f2,
  hoist: true,
  // Permissions accordées sur tout le serveur (noms des PermissionFlagsBits de discord.js).
  permissions: [
    'ViewAuditLog',
    'KickMembers',
    'BanMembers',
    'ModerateMembers',
    'ManageMessages',
    'ManageThreads',
    'ManageNicknames',
    'MuteMembers',
    'MoveMembers',
  ],
};

/** Espace privé réservé à la créatrice et à la modération. */
export const modCategory = {
  name: '🛡️ MODÉRATION',
  channels: [
    { key: 'modchat', name: '🛡️・mod-discussion', topic: 'Discussions de l’équipe de modération.' },
    { key: 'modlog', name: '📋・mod-journal', topic: 'Signalements, sanctions et décisions à garder en mémoire.' },
  ],
};

/**
 * Rangs selon le nombre de messages écrits sur le serveur (salons de
 * discussion et fils), mis à jour toutes les heures par `npm run ranks`
 * (GitHub Actions). `minMessages` = nombre de messages minimum.
 */
export const ranks = [
  { key: 'nouveau', name: '🌱 Nouveau', minMessages: 1, color: 0x9be7a0 },
  { key: 'membre', name: '🙂 Membre', minMessages: 10, color: 0x8fd3ff },
  { key: 'aine', name: '🦉 Aîné', minMessages: 100, color: 0xd6a4ff },
];

/** Salon privé où le bot garde le compteur de messages (fichier JSON). */
export const dataChannel = { key: 'botdata', name: '🤖・données-bot', topic: 'Compteur de messages du bot de rangs. Ne pas supprimer.' };

/** Nom du rôle donnant accès à une catégorie de veille. */
export const topicRoleName = (category) => `${category.emoji} ${category.label}`;

/**
 * Structure du serveur Discord et sources de veille.
 *
 * - `community` : salons de discussion (tout le monde peut écrire).
 * - `topics`    : catégories thématiques. Chaque salon reçoit un digest
 *                 quotidien généré à partir de ses flux RSS.
 *
 * Pour ajouter un sujet : ajoute un objet dans `channels` avec un `key`
 * unique, un `name` (nom du salon Discord) et au moins un flux RSS.
 * Relance ensuite `npm run setup` pour créer le salon sur le serveur.
 */

export const serverName = 'Veille & Co';

export const onboardingQuestion = 'Quels sujets veux-tu suivre ?';

/** Salons d'accueil et de discussion, créés en premier. */
export const community = {
  welcome: {
    name: '📌 BIENVENUE',
    channels: [
      {
        key: 'rules',
        name: '📜・règles',
        topic: 'Les règles du serveur. Lis-les avant de participer.',
        readOnly: true,
      },
      {
        key: 'announcements',
        name: '📣・annonces',
        topic: 'Nouveautés du serveur et du bot de veille.',
        readOnly: true,
      },
      {
        key: 'intro',
        name: '👋・présentations',
        topic: 'Présente-toi : qui tu es, ce qui te passionne, ce que tu veux suivre.',
      },
    ],
  },
  chat: {
    name: '💬 COMMUNAUTÉ',
    channels: [
      { key: 'general', name: '💬・général', topic: 'Discussions libres.' },
      { key: 'help', name: '🤝・entraide', topic: 'Pose tes questions, aide les autres.' },
      { key: 'links', name: '🔗・partage-de-liens', topic: 'Un article à partager ? C’est ici.' },
      {
        key: 'suggestions',
        name: '💡・suggestions-de-sources',
        topic: 'Propose un flux RSS ou un nouveau sujet de veille.',
      },
      { key: 'offtopic', name: '🎲・hors-sujet', topic: 'Tout le reste.' },
    ],
  },
};

export const rulesText = [
  '**Bienvenue sur Veille & Co !** 👋',
  '',
  'Chaque matin à 7 h, un bot publie un résumé de l’actualité dans chaque salon thématique. Choisis les sujets que tu veux suivre dans **Salons et rôles**, en haut de la liste des salons.',
  '',
  '**Règles**',
  '1. Respect et bienveillance envers tout le monde.',
  '2. Pas de spam, de pub non sollicitée ni de contenu illégal.',
  '3. Les salons de veille sont en lecture seule : réagis avec un emoji ou ouvre un fil pour en discuter.',
  '4. Cite tes sources quand tu partages une info.',
  '5. Les résumés sont générés par IA à partir de flux RSS publics : vérifie l’article d’origine avant de le relayer.',
  '',
  '**Rôles**',
  '👑 Créatrice et 🛡️ Modération : l’équipe qui veille au bon fonctionnement du serveur.',
  'Rangs selon ta participation : 🌱 Nouveau dès ton 1er message, 🙂 Membre à 10 messages, 🦉 Aîné à 100 messages (mis à jour toutes les heures).',
  'Rôles de sujets : ils t’ouvrent les salons de veille qui t’intéressent. Change-les quand tu veux dans **Salons et rôles**.',
].join('\n');

/**
 * Catégories thématiques. Chaque catégorie est une réponse possible à la
 * question d'onboarding « Quels sujets veux-tu suivre ? » (12 au maximum).
 */
export const topics = [
  {
    key: 'tech',
    name: '🤖 TECH & IA',
    label: 'Tech & IA',
    emoji: '🤖',
    channels: [
      {
        key: 'ia',
        name: '🧠・ia-générative',
        emoji: '🧠',
        title: 'IA générative',
        description: 'Modèles, outils et usages de l’IA',
        feeds: [
          'https://www.actuia.com/feed/',
          'https://www.blogdumoderateur.com/tools/intelligence-artificielle/feed/',
          'https://www.lemondeinformatique.fr/flux-rss/thematique/intelligence-artificielle/rss.xml',
          'https://huggingface.co/blog/feed.xml',
          'https://openai.com/news/rss.xml',
          'https://blog.google/technology/ai/rss/',
        ],
      },
      {
        key: 'automation',
        name: '⚙️・automation-nocode',
        emoji: '⚙️',
        title: 'Automation & no-code',
        description: 'n8n, Make, Zapier, agents et workflows',
        feeds: [
          'https://blog.n8n.io/rss/',
          'https://www.blogdumoderateur.com/tools/feed/',
          'https://zapier.com/blog/feeds/latest/',
        ],
      },
      {
        key: 'dev',
        name: '💻・dev-web',
        emoji: '💻',
        title: 'Développement web',
        description: 'JavaScript, React, Node.js, frameworks',
        feeds: [
          'https://www.alsacreations.com/rss/actualites.xml',
          'https://dev.to/feed/tag/webdev',
          'https://github.blog/feed/',
          'https://vercel.com/atom',
        ],
      },
      {
        key: 'cyber',
        name: '🔐・cybersécurité',
        emoji: '🔐',
        title: 'Cybersécurité',
        description: 'Failles, alertes et bonnes pratiques',
        feeds: [
          'https://www.cert.ssi.gouv.fr/feed/',
          'https://www.zataz.com/feed/',
          'https://www.lemagit.fr/rss/ContentSyndication.xml',
        ],
      },
      {
        key: 'technews',
        name: '📱・tech-générale',
        emoji: '📱',
        title: 'Tech & numérique',
        description: 'Smartphones, logiciels, géants du web',
        feeds: [
          'https://www.numerama.com/feed/',
          'https://www.frandroid.com/feed',
          'https://www.01net.com/actualites/feed/',
          'https://www.presse-citron.net/feed/',
        ],
      },
    ],
  },
  {
    key: 'jobs',
    name: '🎓 ÉTUDES & EMPLOI',
    label: 'Études & emploi',
    emoji: '🎓',
    channels: [
      {
        key: 'alternance',
        name: '💼・alternance-emploi',
        emoji: '💼',
        title: 'Alternance & emploi',
        description: 'Marché de l’emploi, alternance, recrutement tech',
        feeds: [
          'https://www.francetvinfo.fr/economie/emploi.rss',
        ],
      },
      {
        key: 'etudes',
        name: '📚・études',
        emoji: '📚',
        title: 'Études & formation',
        description: 'Vie étudiante, orientation, formations',
        feeds: [
          'https://www.lemonde.fr/campus/rss_full.xml',
          'https://www.francetvinfo.fr/societe/education.rss',
        ],
      },
    ],
  },
  {
    key: 'news',
    name: '🌍 ACTUALITÉS',
    label: 'Actualités',
    emoji: '🌍',
    channels: [
      {
        key: 'france',
        name: '🇫🇷・france',
        emoji: '🇫🇷',
        title: 'France',
        description: 'Politique et société en France',
        feeds: [
          'https://www.francetvinfo.fr/france.rss',
          'https://www.lemonde.fr/politique/rss_full.xml',
          'https://www.lemonde.fr/societe/rss_full.xml',
        ],
      },
      {
        key: 'monde',
        name: '🌐・monde',
        emoji: '🌐',
        title: 'International',
        description: 'Ce qui se passe dans le monde',
        feeds: [
          'https://www.francetvinfo.fr/monde.rss',
          'https://www.lemonde.fr/international/rss_full.xml',
        ],
      },
      {
        key: 'eco',
        name: '📈・économie',
        emoji: '📈',
        title: 'Économie',
        description: 'Entreprises, marchés, consommation',
        feeds: [
          'https://www.francetvinfo.fr/economie.rss',
          'https://www.lemonde.fr/economie/rss_full.xml',
        ],
      },
    ],
  },
  {
    key: 'science',
    name: '🔬 SCIENCES & PLANÈTE',
    label: 'Sciences & planète',
    emoji: '🔬',
    channels: [
      {
        key: 'sciences',
        name: '🔭・sciences',
        emoji: '🔭',
        title: 'Sciences',
        description: 'Espace, recherche, découvertes',
        feeds: [
          'https://www.futura-sciences.com/rss/actualites.xml',
          'https://www.lemonde.fr/sciences/rss_full.xml',
          'https://www.francetvinfo.fr/sciences.rss',
        ],
      },
      {
        key: 'sante',
        name: '🩺・santé',
        emoji: '🩺',
        title: 'Santé',
        description: 'Santé, médecine, bien-être',
        feeds: [
          'https://www.francetvinfo.fr/sante.rss',
          'https://www.lemonde.fr/sante/rss_full.xml',
        ],
      },
      {
        key: 'planete',
        name: '🌱・environnement',
        emoji: '🌱',
        title: 'Environnement',
        description: 'Climat, biodiversité, énergie',
        feeds: [
          'https://www.lemonde.fr/planete/rss_full.xml',
          'https://reporterre.net/spip.php?page=backend',
          'https://www.francetvinfo.fr/environnement.rss',
        ],
      },
    ],
  },
  {
    key: 'culture',
    name: '🎮 CULTURE & LOISIRS',
    label: 'Culture & loisirs',
    emoji: '🎮',
    channels: [
      {
        key: 'gaming',
        name: '🎮・jeux-vidéo',
        emoji: '🎮',
        title: 'Jeux vidéo',
        description: 'Sorties, tests et industrie du jeu',
        feeds: [
          'https://www.jeuxvideo.com/rss/rss.xml',
          'https://www.lemonde.fr/jeux-video/rss_full.xml',
          'https://www.gamekult.com/feed.xml',
        ],
      },
      {
        key: 'cinema',
        name: '🎬・cinéma-séries',
        emoji: '🎬',
        title: 'Cinéma & séries',
        description: 'Films, séries et plateformes',
        feeds: [
          'https://www.allocine.fr/rss/news.xml',
          'https://www.lemonde.fr/cinema/rss_full.xml',
        ],
      },
      {
        key: 'livres',
        name: '📖・livres-manga',
        emoji: '📖',
        title: 'Livres & manga',
        description: 'Romans, BD, manga et anime',
        feeds: [
          'https://www.lemonde.fr/livres/rss_full.xml',
          'https://www.francetvinfo.fr/culture/livres.rss',
          'https://www.animenewsnetwork.com/news/rss.xml',
        ],
      },
      {
        key: 'musique',
        name: '🎵・musique',
        emoji: '🎵',
        title: 'Musique',
        description: 'Sorties, concerts et artistes',
        feeds: [
          'https://www.francetvinfo.fr/culture/musique.rss',
          'https://www.lemonde.fr/musiques/rss_full.xml',
        ],
      },
      {
        key: 'sport',
        name: '⚽・sport',
        emoji: '⚽',
        title: 'Sport',
        description: 'Football, rugby, tennis et plus',
        feeds: [
          'https://www.lemonde.fr/sport/rss_full.xml',
          'https://www.francetvinfo.fr/sports.rss',
        ],
      },
    ],
  },
];

/** Tous les salons de veille, à plat. */
export const allTopicChannels = topics.flatMap((cat) =>
  cat.channels.map((ch) => ({ ...ch, category: cat.name })),
);

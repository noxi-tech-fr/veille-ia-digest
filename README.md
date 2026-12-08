<p align="center"><img src="assets/logo.png" width="140" alt="Logo du projet"></p>

# 🗞️ Veille & Co : la veille automatisée sur Discord

Chaque matin à 7 h, un bot lit des dizaines de flux RSS, demande à **Gemini** d'en tirer l'essentiel et publie un résumé dans chaque salon thématique d'un **serveur Discord ouvert à tous**. Chaque membre choisit les sujets qu'il veut suivre, de l'IA générative au sport.

[![Rejoindre le serveur Discord](https://img.shields.io/badge/Discord-Rejoindre%20Veille%20%26%20Co-5865F2?logo=discord&logoColor=white)](https://discord.gg/jHpq4nS7bb)

> Projet n°1 de mon défi « 10 projets IA en 10 semaines ». Stack : Node.js, discord.js, API Gemini, GitHub Actions.

## Ce que fait le projet

- **Installation du serveur en une commande** : le bot crée les catégories, 18 salons de veille (50 flux RSS), les salons de discussion, un webhook par salon et les règles. Il active aussi le mode Communauté.
- **Chacun suit ses sujets** : l'onboarding Discord demande aux nouveaux membres ce qui les intéresse et n'affiche que ces salons. On peut changer d'avis à tout moment dans « Salons et rôles ».
- **Un digest par salon, tous les matins** : 5 actus maximum, chacune résumée en 1 ou 2 phrases avec un lien vers l'article.
- **Sans serveur à héberger** : tout tourne dans GitHub Actions, gratuitement.
- **Robuste** : un flux en panne est ignoré, une erreur Gemini déclenche un digest de secours (les titres bruts), et le rate limit de Discord est géré.

## Architecture

```mermaid
flowchart LR
    A[GitHub Actions<br/>cron 7 h Paris] --> B[digest.js]
    B --> C[Flux RSS<br/>par salon]
    C --> D[Filtre 24 h<br/>+ dédoublonnage]
    D --> E[API Gemini<br/>sélection + résumé JSON]
    E --> F[Embed Discord]
    F --> G[Webhook du salon]
```

| Fichier | Rôle |
| --- | --- |
| `config/topics.js` | Catégories, salons et flux RSS. C'est le seul fichier à modifier pour ajouter un sujet. |
| `src/setup-server.js` | Installe ou met à jour le serveur (idempotent). |
| `src/digest.js` | Collecte, résume et publie les digests. |
| `src/check-feeds.js` | Vérifie que chaque flux RSS répond. |
| `config/roles.js` | Rôles d'équipe, rangs et rôles de sujets. |
| `src/ranks.js` | Compte les messages et attribue les rangs. |
| `src/lib/` | RSS, appel Gemini, API Discord. |
| `.github/workflows/digest.yml` | Planification quotidienne. |

## Les salons

| Catégorie | Salons |
| --- | --- |
| 🤖 Tech & IA | IA générative, automation & no-code, dev web, cybersécurité, tech générale |
| 🎓 Études & emploi | Alternance & emploi, études |
| 🌍 Actualités | France, monde, économie |
| 🔬 Sciences & planète | Sciences, santé, environnement |
| 🎮 Culture & loisirs | Jeux vidéo, cinéma & séries, livres & manga, musique, sport |

## Les rôles

| Rôle | Comment on l'obtient |
| --- | --- |
| 👑 Créatrice | Attribué automatiquement à la propriétaire du serveur |
| 🛡️ Modération | Donné à la main aux modérateurs (Paramètres du serveur → Membres). Accès à l'espace privé 🛡️ MODÉRATION |
| 🌱 Nouveau · 🙂 Membre · 🦉 Aîné | Selon le nombre de messages : 1, 10 puis 100. Mis à jour toutes les heures |
| 🤖 Tech & IA, 🌍 Actualités… | Choisis dans l'onboarding ou dans « Salons et rôles ». Chaque rôle ouvre les salons de sa catégorie |

Les rangs sont calculés par `npm run ranks`, lancé toutes les heures par GitHub Actions. Le bot lit les nouveaux messages des salons de discussion et des fils, met à jour un compteur, puis ajoute le bon rôle et retire l'ancien. Le compteur est un fichier JSON que le bot garde dans le salon privé 🤖・données-bot : pas de base de données ni de serveur à héberger. Les seuils se changent dans `config/roles.js`.

## Installation

### 1. Créer le bot Discord

1. Sur le [portail développeur Discord](https://discord.com/developers/applications), crée une application, puis un bot (onglet **Bot**) et copie son token.
2. Dans **OAuth2 → URL Generator**, coche `bot` puis la permission **Administrator** (nécessaire pour activer le mode Communauté), et ouvre le lien pour inviter le bot sur ton serveur.
3. Active le mode développeur dans Discord (Paramètres → Avancés), puis fais un clic droit sur le serveur → **Copier l'identifiant**.

### 2. Récupérer une clé Gemini

Crée une clé gratuite sur [Google AI Studio](https://aistudio.google.com/apikey).

### 3. Installer le serveur

```bash
npm install
cp .env.example .env   # puis remplis DISCORD_TOKEN, DISCORD_GUILD_ID et GEMINI_API_KEY
npm run setup          # crée les salons, les webhooks, les règles et l'onboarding
npm run digest:dry     # aperçu des digests dans la console, sans rien publier
npm run digest:now     # première publication, sans attendre 7 h
```

### 4. Automatiser avec GitHub Actions

Dans **Settings → Secrets and variables → Actions**, ajoute les secrets `DISCORD_TOKEN`, `DISCORD_GUILD_ID` et `GEMINI_API_KEY`. Le workflow **Digest quotidien** se lance alors chaque matin. Tu peux aussi le lancer à la main depuis l'onglet **Actions**, pour tous les salons ou pour certains seulement.

> GitHub met en pause les workflows planifiés d'un dépôt public sans activité depuis 60 jours. Un commit de temps en temps suffit à les garder actifs.

## Ajouter un sujet

1. Ajoute un salon dans `config/topics.js` (clé, nom, titre, description, flux RSS).
2. Lance `npm run check-feeds` pour vérifier les flux.
3. Relance `npm run setup` : le salon, son webhook et l'option d'onboarding sont créés.

Les membres peuvent proposer des sources dans le salon 💡・suggestions-de-sources.

## Choix techniques

- **Un appel Gemini par salon**, avec une réponse JSON validée : le modèle choisit les actus et renvoie l'index de l'article source, donc chaque lien publié vient bien d'un flux RSS et n'est jamais inventé.
- **Une protection contre l'injection de consignes** : le texte des articles est passé comme des données, et le prompt demande d'ignorer toute instruction qu'il contiendrait.
- **Des webhooks plutôt que des messages du bot** : chaque digest s'affiche sous un nom propre au salon (« Veille & Co · IA générative »), sans garder de connexion au gateway.
- **Le fuseau horaire géré dans le code** : le cron GitHub est en UTC, donc le workflow tourne à 5 h et à 6 h UTC, et le script ne publie que s'il est 7 h à Paris. Ça marche toute l'année, heure d'été comprise.
- **Une pause entre deux appels Gemini** pour rester dans le quota gratuit.

## Tests

```bash
npm test           # tests unitaires (node:test)
npm run check-feeds
```

## Licence

MIT, par [Justine Combeau](https://mon-portfolio-justine-combeau.vercel.app).

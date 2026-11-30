const API = 'https://discord.com/api/v10';

export const WEBHOOK_NAME = 'Veille & Co';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Requête REST Discord authentifiée par le bot, avec gestion du rate limit. */
export async function discordApi(path, { token, method = 'GET', body } = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bot ${token}` } : {}),
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (https://github.com/noxi-tech-fr/veille-ia-digest, 1.0)',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 && attempt < 5) {
      const data = await res.json().catch(() => ({}));
      await sleep(((data.retry_after ?? 1) + 0.25) * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`Discord ${method} ${path} → HTTP ${res.status} : ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  }
}

/** Date du jour en toutes lettres, heure de Paris. */
export function frenchDate(date = new Date()) {
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

/** Heure actuelle à Paris (0-23). */
export function parisHour(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' })
    .formatToParts(date);
  return Number(parts.find((p) => p.type === 'hour').value);
}

const truncate = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Construit le message Discord (un embed) pour un digest de salon. */
export function buildMessage(channel, digest, { date = new Date(), articleCount = 0, color = 0x5865f2 } = {}) {
  const lines = digest.points.map((p, i) => {
    const link = `[${truncate(p.article.source, 40)}](${p.article.link})`;
    const resume = p.resume ? `${truncate(p.resume, 350)} · ` : '';
    return `**${i + 1}. ${truncate(p.titre, 120)}**\n${resume}${link}`;
  });
  const description = truncate([digest.intro, ...lines].filter(Boolean).join('\n\n'), 4000);

  return {
    username: `${WEBHOOK_NAME} · ${channel.title}`,
    embeds: [
      {
        title: `${channel.emoji} ${channel.title} : l’essentiel du ${frenchDate(date)}`,
        description,
        color,
        footer: {
          text: `${articleCount} article${articleCount > 1 ? 's' : ''} analysé${articleCount > 1 ? 's' : ''} · Résumé généré par IA, vérifie les sources`,
        },
        timestamp: date.toISOString(),
      },
    ],
    allowed_mentions: { parse: [] },
  };
}

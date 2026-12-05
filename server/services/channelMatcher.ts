import type { Channel, TelecasterInfo } from '../../shared/types.js';
import { getChannelHealth } from './healthMonitor.js';

export interface LeagueConfig {
  code: string;
  name: string;
  priority: number;
  broadcasters: { name: string; region: string }[];
}

export const FOOTBALL_LEAGUES: LeagueConfig[] = [
  {
    code: 'uefa.champions',
    name: 'UEFA Champions League',
    priority: 1,
    broadcasters: [
      { name: 'CBS Sports', region: 'US' },
      { name: 'TNT Sports', region: 'UK' },
      { name: 'beIN Sports', region: 'MENA / FR' },
      { name: 'Canal+ Sport', region: 'EU' },
      { name: 'DAZN', region: 'DE / PT / CA' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Eleven Sports', region: 'PL / BE' },
      { name: 'Sport TV', region: 'PT' },
    ],
  },
  {
    code: 'eng.1',
    name: 'English Premier League',
    priority: 2,
    broadcasters: [
      { name: 'Sky Sports', region: 'UK' },
      { name: 'TNT Sports', region: 'UK' },
      { name: 'beIN Sports', region: 'MENA / TR' },
      { name: 'Canal+ Sport', region: 'FR / PL / SK' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'DAZN', region: 'ES / PT / CA' },
      { name: 'Setanta', region: 'Eurasia' },
    ],
  },
  {
    code: 'esp.1',
    name: 'Spanish La Liga',
    priority: 3,
    broadcasters: [
      { name: 'ESPN', region: 'US / LATAM' },
      { name: 'Movistar', region: 'ES' },
      { name: 'DAZN', region: 'ES / DE' },
      { name: 'beIN Sports', region: 'MENA / FR' },
      { name: 'Canal+ Sport', region: 'PL / SK' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Eleven Sports', region: 'PL / PT' },
    ],
  },
  {
    code: 'ita.1',
    name: 'Italian Serie A',
    priority: 4,
    broadcasters: [
      { name: 'CBS Sports', region: 'US' },
      { name: 'DAZN', region: 'IT / DE' },
      { name: 'TNT Sports', region: 'UK' },
      { name: 'beIN Sports', region: 'MENA / FR' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Eleven Sports', region: 'PL' },
      { name: 'Match! Football', region: 'RU' },
    ],
  },
  {
    code: 'ger.1',
    name: 'German Bundesliga',
    priority: 5,
    broadcasters: [
      { name: 'Sky Sport', region: 'DE / AT' },
      { name: 'DAZN', region: 'DE / AT' },
      { name: 'ESPN', region: 'US / LATAM' },
      { name: 'beIN Sports', region: 'MENA / FR' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Eleven Sports', region: 'PL' },
      { name: 'Setanta', region: 'Eurasia' },
    ],
  },
  {
    code: 'fra.1',
    name: 'French Ligue 1',
    priority: 6,
    broadcasters: [
      { name: 'beIN Sports', region: 'US / MENA / FR' },
      { name: 'DAZN', region: 'FR / DE' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Eleven Sports', region: 'PL' },
      { name: 'Digi Sport', region: 'RO' },
    ],
  },
  {
    code: 'uefa.europa',
    name: 'UEFA Europa League',
    priority: 7,
    broadcasters: [
      { name: 'CBS Sports', region: 'US' },
      { name: 'TNT Sports', region: 'UK' },
      { name: 'beIN Sports', region: 'MENA' },
      { name: 'Canal+ Sport', region: 'FR / PL' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Sport TV', region: 'PT' },
    ],
  },
  {
    code: 'usa.1',
    name: 'MLS',
    priority: 8,
    broadcasters: [
      { name: 'Apple TV', region: 'Global' },
      { name: 'FOX Sports', region: 'US' },
      { name: 'TUDN', region: 'US / MX' },
      { name: 'ESPN', region: 'LATAM' },
    ],
  },
];

const BROADCASTER_ALIASES: Record<string, string[]> = {
  peacock: ['nbc', 'cbs sports', 'telemundo'],
  nbc: ['nbc', 'universo', 'telemundo'],
  'usa net': ['usa network', 'nbc'],
  'usa network': ['usa network', 'nbc'],
  universo: ['universo', 'telemundo'],
  'cbs sports': ['cbs sports golazo', 'cbs sports hq', 'cbs'],
  cbs: ['cbs sports golazo', 'cbs sports hq', 'cbs'],
  'paramount+': ['cbs sports golazo', 'cbs sports hq'],
  'bein sports': ['bein sport', 'bein'],
  bein: ['bein sport', 'bein'],
  espn: ['espn'],
  'espn+': ['espn', 'espn deportes'],
  'espn deportes': ['espn deportes', 'espn'],
  'fox sports': ['fox sport', 'fox deportes', 'fs1', 'fs2'],
  fs1: ['fs1', 'fox sport'],
  'sky sports': ['sky sport'],
  'sky sport': ['sky sport'],
  'tnt sports': ['tnt sport', 'tnt'],
  'canal+ sport': ['canal+ sport', 'canal+ foot'],
  'arena sport': ['arena sport'],
  'digi sport': ['digi sport'],
  'eleven sports': ['eleven sport'],
  dazn: ['dazn'],
  movistar: ['movistar', 'laliga'],
  'sport tv': ['sport tv'],
  supersport: ['supersport'],
  setanta: ['setanta'],
  tudn: ['tudn', 'univision'],
  'match! football': ['match! football', 'match!'],
};

function getKeywordsForBroadcaster(name: string): string[] {
  const lower = name.trim().toLowerCase();
  if (BROADCASTER_ALIASES[lower]) {
    return BROADCASTER_ALIASES[lower];
  }
  for (const [key, aliases] of Object.entries(BROADCASTER_ALIASES)) {
    if (lower.includes(key)) return aliases;
  }
  const cleaned = lower.replace(/\+/g, '').replace(/[^a-z0-9 ]/g, ' ').trim();
  return cleaned.length >= 3 ? [cleaned] : [];
}

const EXCLUDED_NON_FOOTBALL_CHANNEL_TERMS =
  /\b(f1|formula|nfl|nba|nhl|mlb|golf|darts|combat|mma|ufc|boxing|cricket|tennis|racing|moto|cornhole|rugby|hockey|baseball|basketball|wrestling|poker|snooker|esports)\b/i;

function scoreChannel(ch: Channel, keywords: string[]): number {
  const lowerName = ch.cleanName.toLowerCase();
  if (EXCLUDED_NON_FOOTBALL_CHANNEL_TERMS.test(lowerName)) {
    return 0;
  }
  let matched = false;
  let score = 0;

  for (const kw of keywords) {
    if (lowerName === kw) {
      matched = true;
      score += 60;
      break;
    }
    if (lowerName.includes(kw)) {
      matched = true;
      score += 45;
      break;
    }
  }

  if (!matched) return 0;
  if (!ch.isGeoBlocked) score += 20;
  if (!ch.isNot247) score += 10;
  if (ch.quality === '4K') score += 12;
  else if (ch.quality === '1080p') score += 10;
  else if (ch.quality === '720p') score += 6;
  if (!ch.isHttpStream) score += 5;
  if (ch.isFootballFocused) score += 5;

  const health = getChannelHealth(ch);
  if (health.status === 'online') score += 35;
  else if (health.status === 'slow') score += 12;
  else if (health.status === 'offline') score -= 65;

  // Funnel concurrent viewers onto the already-hot shared server stream cache
  if ((health.activeViewers ?? 0) > 0 && health.status !== 'offline') {
    score += 40 + Math.min(20, (health.activeViewers ?? 0) * 4);
  }

  return score;
}

export function matchChannelsForBroadcaster(
  broadcasterName: string,
  sportsChannels: Channel[],
  limit = 4
): Channel[] {
  const keywords = getKeywordsForBroadcaster(broadcasterName);
  if (!keywords.length) return [];

  const scored: { ch: Channel; score: number }[] = [];
  for (const ch of sportsChannels) {
    const score = scoreChannel(ch, keywords);
    if (score > 0) {
      scored.push({ ch: { ...ch, health: getChannelHealth(ch) }, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.ch.cleanName.localeCompare(b.ch.cleanName));
  return scored.slice(0, limit).map((item) => item.ch);
}

export function buildMatchTelecasters(
  leagueCode: string,
  feedBroadcasters: { name: string; region?: string }[],
  sportsChannels: Channel[]
): { telecasters: TelecasterInfo[]; suggestedChannels: Channel[] } {
  const telecasters: TelecasterInfo[] = [];
  const seenNames = new Set<string>();
  const suggestedMap = new Map<string, Channel>();

  for (const fb of feedBroadcasters) {
    const key = fb.name.trim().toLowerCase();
    if (!key || seenNames.has(key)) continue;
    seenNames.add(key);
    const matched = matchChannelsForBroadcaster(fb.name, sportsChannels, 4);
    for (const ch of matched) {
      if (!suggestedMap.has(ch.id)) suggestedMap.set(ch.id, ch);
    }
    telecasters.push({
      name: fb.name.trim(),
      region: fb.region?.toUpperCase(),
      type: 'feed',
      matchedChannels: matched,
    });
  }

  const leagueCfg = FOOTBALL_LEAGUES.find((l) => l.code === leagueCode);
  if (leagueCfg) {
    for (const lb of leagueCfg.broadcasters) {
      const key = lb.name.trim().toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      const matched = matchChannelsForBroadcaster(lb.name, sportsChannels, 4);
      for (const ch of matched) {
        if (!suggestedMap.has(ch.id)) suggestedMap.set(ch.id, ch);
      }
      telecasters.push({
        name: lb.name,
        region: lb.region,
        type: 'league-guide',
        matchedChannels: matched,
      });
    }
  }

  // Ensure suggested channels fallback includes premier healthy football channels if specific match yielded few hits
  if (suggestedMap.size < 4) {
    const fallbackMatches = sportsChannels
      .filter((ch) => ch.isFootballFocused && !ch.isGeoBlocked)
      .map((ch) => ({ ...ch, health: getChannelHealth(ch) }))
      .sort((a, b) => (b.health?.score ?? 0) - (a.health?.score ?? 0))
      .slice(0, 8);
    for (const ch of fallbackMatches) {
      if (!suggestedMap.has(ch.id)) suggestedMap.set(ch.id, ch);
      if (suggestedMap.size >= 8) break;
    }
  }

  return {
    telecasters,
    suggestedChannels: [...suggestedMap.values()]
      .sort(
        (a, b) =>
          (b.health?.score ?? 0) - (a.health?.score ?? 0) ||
          (b.health?.activeViewers ?? 0) - (a.health?.activeViewers ?? 0)
      )
      .slice(0, 8),
  };
}

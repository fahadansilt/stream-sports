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
      { name: 'Polsat Sport', region: 'PL' },
      { name: 'Prima Sport', region: 'RO' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Max Sport', region: 'BG' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'beIN Sports', region: 'MENA / FR' },
      { name: 'Canal+ Sport', region: 'EU' },
      { name: 'DAZN', region: 'DE / PT / CA' },
      { name: 'Eleven Sports', region: 'PL / BE' },
      { name: 'Sport TV', region: 'PT' },
      { name: 'Setanta', region: 'Eurasia' },
    ],
  },
  {
    code: 'eng.1',
    name: 'English Premier League',
    priority: 2,
    broadcasters: [
      { name: 'Sky Sports', region: 'UK' },
      { name: 'TNT Sports', region: 'UK' },
      { name: 'Spiler', region: 'HU' },
      { name: 'Match4', region: 'HU' },
      { name: 'Arena4', region: 'HU' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Setanta', region: 'Eurasia' },
      { name: 'Prima Sport', region: 'RO' },
      { name: 'Voyo', region: 'SK / CZ' },
      { name: 'ESPN', region: 'LATAM / BR' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Premier Sports', region: 'IE' },
      { name: 'Canal+ Sport', region: 'FR / PL / SK' },
      { name: 'beIN Sports', region: 'MENA / TR' },
      { name: 'DAZN', region: 'ES / PT' },
      { name: 'Match! Premier', region: 'RU' },
    ],
  },
  {
    code: 'esp.1',
    name: 'Spanish La Liga',
    priority: 3,
    broadcasters: [
      { name: 'ESPN', region: 'US / LATAM' },
      { name: 'Eleven Sports', region: 'PL / PT' },
      { name: 'Prima Sport', region: 'RO' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Max Sport', region: 'BG' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Spiler', region: 'HU' },
      { name: 'Setanta', region: 'Eurasia' },
      { name: 'Movistar', region: 'ES' },
      { name: 'DAZN', region: 'ES / DE' },
      { name: 'beIN Sports', region: 'MENA / FR' },
      { name: 'Canal+ Sport', region: 'PL / SK' },
    ],
  },
  {
    code: 'ita.1',
    name: 'Italian Serie A',
    priority: 4,
    broadcasters: [
      { name: 'CBS Sports', region: 'US' },
      { name: 'Eleven Sports', region: 'PL' },
      { name: 'Prima Sport', region: 'RO' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Max Sport', region: 'BG' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Arena4', region: 'HU' },
      { name: 'Match4', region: 'HU' },
      { name: 'ESPN', region: 'LATAM' },
      { name: 'DAZN', region: 'IT / DE' },
      { name: 'TNT Sports', region: 'UK' },
      { name: 'beIN Sports', region: 'MENA / FR' },
      { name: 'Match! Football', region: 'RU' },
    ],
  },
  {
    code: 'ger.1',
    name: 'German Bundesliga',
    priority: 5,
    broadcasters: [
      { name: 'Eleven Sports', region: 'PL' },
      { name: 'Prima Sport', region: 'RO' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Arena4', region: 'HU' },
      { name: 'Match4', region: 'HU' },
      { name: 'ESPN', region: 'US / LATAM' },
      { name: 'Setanta', region: 'Eurasia' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Sport1', region: 'CZ / HU' },
      { name: 'Sport2', region: 'CZ / HU' },
      { name: 'Sky Sport', region: 'DE / AT' },
      { name: 'DAZN', region: 'DE / AT' },
      { name: 'beIN Sports', region: 'MENA / FR' },
    ],
  },
  {
    code: 'fra.1',
    name: 'French Ligue 1',
    priority: 6,
    broadcasters: [
      { name: 'beIN Sports', region: 'US / MENA / FR' },
      { name: 'Eleven Sports', region: 'PL' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'Prima Sport', region: 'RO' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'ESPN', region: 'LATAM' },
      { name: 'DAZN', region: 'FR / DE' },
      { name: 'Setanta', region: 'Eurasia' },
      { name: 'Match4', region: 'HU' },
    ],
  },
  {
    code: 'uefa.europa',
    name: 'UEFA Europa League',
    priority: 7,
    broadcasters: [
      { name: 'CBS Sports', region: 'US' },
      { name: 'Polsat Sport', region: 'PL' },
      { name: 'Prima Sport', region: 'RO' },
      { name: 'Digi Sport', region: 'RO' },
      { name: 'Max Sport', region: 'BG' },
      { name: 'Arena Sport', region: 'Balkans' },
      { name: 'M4 Sport', region: 'HU' },
      { name: 'Sport1', region: 'CZ / HU' },
      { name: 'Sport2', region: 'CZ / HU' },
      { name: 'TNT Sports', region: 'UK' },
      { name: 'beIN Sports', region: 'MENA' },
      { name: 'Canal+ Sport', region: 'FR / PL' },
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
  peacock: ['peacock', 'nbc', 'usa network', 'telemundo', 'universo'],
  nbc: ['nbc', 'usa network', 'telemundo'],
  'usa net': ['usa network', 'nbc'],
  'usa network': ['usa network', 'nbc'],
  universo: ['universo', 'telemundo'],
  'cbs sports': ['cbs sports golazo', 'golazo network', 'cbs sports'],
  cbs: ['cbs sports golazo', 'golazo network', 'cbs sports'],
  'paramount+': ['cbs sports golazo', 'golazo network'],
  'bein sports': ['bein sports', 'bein sport', 'bein'],
  bein: ['bein sports', 'bein sport', 'bein'],
  espn: ['espn'],
  'espn+': ['espn', 'espn deportes'],
  'espn deportes': ['espn deportes', 'espn'],
  'fox sports': ['fox sports', 'fox sport', 'fox deportes', 'fs1', 'fs2'],
  fs1: ['fs1', 'fox sport'],
  'sky sports': ['sky sports', 'sky sport'],
  'sky sport': ['sky sport', 'sky sports'],
  'tnt sports': ['tnt sports', 'tnt sport'],
  'canal+ sport': ['canal+ sport', 'canal+ foot'],
  'arena sport': ['arena sport'],
  'digi sport': ['digi sport'],
  'prima sport': ['prima sport'],
  'eleven sports': ['eleven sports', 'eleven sport'],
  'polsat sport': ['polsat sport premium', 'polsat sport'],
  'max sport': ['max sport'],
  spiler: ['spiler'],
  voyo: ['voyo sport', 'voyo'],
  match4: ['match4'],
  arena4: ['arena4'],
  'm4 sport': ['m4 sport'],
  'premier sports': ['premier sports'],
  'match! premier': ['match! premier'],
  sport1: ['sport1', 'sport 1'],
  sport2: ['sport2', 'sport 2'],
  dazn: ['dazn'],
  movistar: ['movistar', 'laliga'],
  'sport tv': ['sport tv'],
  supersport: ['supersport'],
  setanta: ['setanta sports', 'setanta'],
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

// Free 24/7 FAST studio/highlights/news desks that do not broadcast live top-tier matches
const EXCLUDED_FAST_OR_NEWS_TERMS =
  /\b(news|hq|xtra|pluto|heldinnen|highlights?|vault|comedy)\b|nbc sports now|fubo sports network/i;

const LATAM_REGION_TERMS =
  /\b(argentina|chile|bolivia|mexico|colombia|brazil|brasil|peru|ecuador|uruguay|latin america)\b|argentinahd/i;

const US_ONLY_ESPN_TERMS = /\b(united states|espnu|ocho)\b/i;

function isEligibleMatchChannel(
  ch: Channel,
  targetRegion?: string
): boolean {
  const lowerName = ch.cleanName.toLowerCase();
  if (
    EXCLUDED_NON_FOOTBALL_CHANNEL_TERMS.test(lowerName) ||
    EXCLUDED_FAST_OR_NEWS_TERMS.test(lowerName)
  ) {
    return false;
  }

  const regionUpper = (targetRegion ?? '').toUpperCase();
  const expectsEuropeOrUk = /\b(UK|IE|EU|PL|SK|CZ|RO|HU|BG|DE|AT|ES|PT|FR|IT|BALKANS|EURASIA|RU|MENA)\b/.test(
    regionUpper
  );
  if (expectsEuropeOrUk && LATAM_REGION_TERMS.test(lowerName)) {
    return false;
  }
  if (
    regionUpper.includes('LATAM') &&
    !regionUpper.includes('US') &&
    US_ONLY_ESPN_TERMS.test(lowerName)
  ) {
    return false;
  }

  return getChannelHealth(ch).status !== 'offline';
}

function scoreChannel(
  ch: Channel,
  keywords: string[],
  targetRegion?: string
): number {
  if (!isEligibleMatchChannel(ch, targetRegion)) {
    return 0;
  }
  const lowerName = ch.cleanName.toLowerCase();
  const regionUpper = (targetRegion ?? '').toUpperCase();
  const health = getChannelHealth(ch);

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
  if (regionUpper.includes('LATAM') && LATAM_REGION_TERMS.test(lowerName)) {
    score += 20;
  }

  if (health.status === 'online') score += 120;
  else if (health.status === 'slow') score += 50;

  // Funnel concurrent viewers onto the already-hot shared server stream cache
  if ((health.activeViewers ?? 0) > 0) {
    score += 40 + Math.min(20, (health.activeViewers ?? 0) * 4);
  }

  return score;
}

export function matchChannelsForBroadcaster(
  broadcasterName: string,
  sportsChannels: Channel[],
  limit = 4,
  region?: string
): Channel[] {
  const keywords = getKeywordsForBroadcaster(broadcasterName);
  if (!keywords.length) return [];

  const scored: { ch: Channel; score: number }[] = [];
  for (const ch of sportsChannels) {
    const score = scoreChannel(ch, keywords, region);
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
    const matched = matchChannelsForBroadcaster(fb.name, sportsChannels, 4, fb.region);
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
      const matched = matchChannelsForBroadcaster(lb.name, sportsChannels, 4, lb.region);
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

  // Backfill with verified online (or any non-offline if none matched) football channels when < 4 matched
  if (suggestedMap.size < 4) {
    const fallbackRegion = leagueCode === 'usa.1' ? 'US' : 'EU';
    const requireVerified = suggestedMap.size > 0;
    const fallbackMatches = sportsChannels
      .filter((ch) => {
        if (!ch.isFootballFocused || ch.isGeoBlocked) return false;
        if (!isEligibleMatchChannel(ch, fallbackRegion)) return false;
        if (requireVerified) {
          const st = getChannelHealth(ch).status;
          return st === 'online' || st === 'slow';
        }
        return true;
      })
      .map((ch) => ({ ...ch, health: getChannelHealth(ch) }))
      .sort((a, b) => (b.health?.score ?? 0) - (a.health?.score ?? 0))
      .slice(0, 8);
    for (const ch of fallbackMatches) {
      if (!suggestedMap.has(ch.id)) suggestedMap.set(ch.id, ch);
      if (suggestedMap.size >= 8) break;
    }
  }

  const statusPriority = (status?: string) =>
    status === 'online' ? 3 : status === 'slow' ? 2 : status === 'unknown' ? 1 : 0;

  const sortedSuggested = [...suggestedMap.values()]
    .filter((ch) => (ch.health?.status ?? 'unknown') !== 'offline')
    .sort(
      (a, b) =>
        statusPriority(b.health?.status) - statusPriority(a.health?.status) ||
        (b.health?.activeViewers ?? 0) - (a.health?.activeViewers ?? 0) ||
        (b.health?.score ?? 0) - (a.health?.score ?? 0) ||
        a.cleanName.localeCompare(b.cleanName)
    )
    .slice(0, 10);

  return {
    telecasters,
    suggestedChannels: sortedSuggested,
  };
}

import type { Channel, FootballMatch, MatchesResponse } from '../../shared/types.js';
import { config } from '../config.js';
import { FOOTBALL_LEAGUES, buildMatchTelecasters } from './channelMatcher.js';
import { getPlaylist } from './m3uParser.js';

interface EspnCompetitor {
  homeAway?: string;
  score?: string;
  team?: {
    displayName?: string;
    shortDisplayName?: string;
    logo?: string;
    color?: string;
  };
}

interface EspnBroadcast {
  names?: string[];
}

interface EspnGeoBroadcast {
  region?: string;
  media?: {
    shortName?: string;
  };
}

interface EspnEvent {
  id?: string;
  date?: string;
  name?: string;
  status?: {
    displayClock?: string;
    type?: {
      state?: string;
      shortDetail?: string;
    };
  };
  competitions?: {
    venue?: {
      fullName?: string;
    };
    competitors?: EspnCompetitor[];
    broadcasts?: EspnBroadcast[];
    geoBroadcasts?: EspnGeoBroadcast[];
  }[];
}

interface EspnScoreboardResponse {
  leagues?: {
    name?: string;
    logos?: { href?: string }[];
  }[];
  events?: EspnEvent[];
}

interface CachedMatches {
  data: MatchesResponse;
  expiresAt: number;
}

let cachedMatches: CachedMatches | null = null;
let inflightPromise: Promise<MatchesResponse> | null = null;

function formatDateYYYYMMDD(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function normalizeEspnEvent(
  ev: EspnEvent,
  leagueCode: string,
  leagueName: string,
  leagueLogo: string,
  sportsChannels: Channel[]
): FootballMatch | null {
  if (!ev.id || !ev.date) return null;
  const comp = ev.competitions?.[0];
  const competitors = comp?.competitors ?? [];
  const homeRaw = competitors.find((c) => c.homeAway === 'home') ?? competitors[0];
  const awayRaw = competitors.find((c) => c.homeAway === 'away') ?? competitors[1];
  if (!homeRaw?.team || !awayRaw?.team) return null;

  const rawState = ev.status?.type?.state?.toLowerCase() ?? 'pre';
  const status: FootballMatch['status'] =
    rawState === 'in' ? 'live' : rawState === 'post' ? 'finished' : 'upcoming';

  const feedBroadcasters: { name: string; region?: string }[] = [];
  for (const gb of comp?.geoBroadcasts ?? []) {
    if (gb.media?.shortName) {
      feedBroadcasters.push({ name: gb.media.shortName, region: gb.region });
    }
  }
  for (const b of comp?.broadcasts ?? []) {
    for (const n of b.names ?? []) {
      feedBroadcasters.push({ name: n, region: 'US' });
    }
  }

  const { telecasters, suggestedChannels } = buildMatchTelecasters(
    leagueCode,
    feedBroadcasters,
    sportsChannels
  );

  return {
    id: `${leagueCode}:${ev.id}`,
    leagueCode,
    leagueName,
    leagueLogo,
    startTime: ev.date,
    status,
    statusDetail: ev.status?.type?.shortDetail ?? (status === 'upcoming' ? 'Scheduled' : ''),
    clock: ev.status?.displayClock ?? '',
    venue: comp?.venue?.fullName ?? null,
    homeTeam: {
      name: homeRaw.team.displayName ?? homeRaw.team.shortDisplayName ?? 'Home',
      shortName: homeRaw.team.shortDisplayName ?? homeRaw.team.displayName ?? 'HOME',
      logo: homeRaw.team.logo ?? '',
      score: homeRaw.score ?? '0',
      color: homeRaw.team.color,
    },
    awayTeam: {
      name: awayRaw.team.displayName ?? awayRaw.team.shortDisplayName ?? 'Away',
      shortName: awayRaw.team.shortDisplayName ?? awayRaw.team.displayName ?? 'AWAY',
      logo: awayRaw.team.logo ?? '',
      score: awayRaw.score ?? '0',
      color: awayRaw.team.color,
    },
    telecasters,
    suggestedChannels,
  };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'PitchCast-Football/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLeagueFixtures(
  leagueCode: string,
  fallbackName: string,
  dateStrings: string[],
  sportsChannels: Channel[]
): Promise<FootballMatch[]> {
  const urls = [
    `https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueCode}/scoreboard`,
    ...dateStrings.map(
      (d) =>
        `https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueCode}/scoreboard?dates=${d}`
    ),
  ];

  const results = await Promise.allSettled(
    urls.map((u) => fetchJsonWithTimeout<EspnScoreboardResponse>(u))
  );

  const byId = new Map<string, FootballMatch>();
  for (const res of results) {
    if (res.status !== 'fulfilled') continue;
    const data = res.value;
    const leagueMeta = data.leagues?.[0];
    const leagueName = leagueMeta?.name || fallbackName;
    const leagueLogo = leagueMeta?.logos?.[0]?.href || '';
    for (const ev of data.events ?? []) {
      const normalized = normalizeEspnEvent(
        ev,
        leagueCode,
        leagueName,
        leagueLogo,
        sportsChannels
      );
      if (normalized && !byId.has(normalized.id)) {
        byId.set(normalized.id, normalized);
      }
    }
  }

  return [...byId.values()];
}

export async function getFootballMatches(forceRefresh = false): Promise<MatchesResponse> {
  if (!forceRefresh && cachedMatches && cachedMatches.expiresAt > Date.now()) {
    return cachedMatches.data;
  }

  if (inflightPromise) {
    if (cachedMatches) return cachedMatches.data;
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      let sportsChannels: Channel[] = [];
      try {
        const playlist = await getPlaylist();
        sportsChannels = playlist.channels.filter((ch) =>
          ch.categories.some((c) => c.toLowerCase() === 'sports')
        );
      } catch {
        sportsChannels = [];
      }

      const now = new Date();
      const dateStrings: string[] = [];
      for (let offset = 0; offset <= 3; offset++) {
        const d = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
        dateStrings.push(formatDateYYYYMMDD(d));
      }

      const leagueResults = await Promise.allSettled(
        FOOTBALL_LEAGUES.map((lg) =>
          fetchLeagueFixtures(lg.code, lg.name, dateStrings, sportsChannels)
        )
      );

      const allMatches: FootballMatch[] = [];
      for (const r of leagueResults) {
        if (r.status === 'fulfilled') {
          allMatches.push(...r.value);
        }
      }

      const priorityMap = new Map(FOOTBALL_LEAGUES.map((l) => [l.code, l.priority]));
      const statusOrder = { live: 0, upcoming: 1, finished: 2 };

      allMatches.sort((a, b) => {
        const sDiff = statusOrder[a.status] - statusOrder[b.status];
        if (sDiff !== 0) return sDiff;
        if (a.status === 'upcoming') {
          const tDiff = new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
          if (tDiff !== 0) return tDiff;
        }
        if (a.status === 'finished') {
          const tDiff = new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
          if (tDiff !== 0) return tDiff;
        }
        return (priorityMap.get(a.leagueCode) ?? 99) - (priorityMap.get(b.leagueCode) ?? 99);
      });

      const leagueCounts = new Map<string, { code: string; name: string; count: number }>();
      let live = 0;
      let upcoming = 0;
      let finished = 0;

      for (const m of allMatches) {
        if (m.status === 'live') live++;
        else if (m.status === 'upcoming') upcoming++;
        else finished++;

        const existing = leagueCounts.get(m.leagueCode);
        if (existing) existing.count++;
        else leagueCounts.set(m.leagueCode, { code: m.leagueCode, name: m.leagueName, count: 1 });
      }

      const response: MatchesResponse = {
        matches: allMatches,
        leagues: [...leagueCounts.values()].sort(
          (a, b) => (priorityMap.get(a.code) ?? 99) - (priorityMap.get(b.code) ?? 99)
        ),
        counts: { live, upcoming, finished },
        fetchedAt: new Date().toISOString(),
      };

      const ttl = live > 0 ? config.matchesCacheLiveTtlMs : config.matchesCacheIdleTtlMs;
      cachedMatches = {
        data: response,
        expiresAt: Date.now() + ttl,
      };
      return response;
    } catch (err) {
      if (cachedMatches) return cachedMatches.data;
      throw err;
    } finally {
      inflightPromise = null;
    }
  })();

  if (cachedMatches && !forceRefresh) return cachedMatches.data;
  return inflightPromise;
}

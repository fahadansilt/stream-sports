export type ChannelQuality = '4K' | '1080p' | '720p' | '576p' | '480p' | 'SD';

export type HealthStatus = 'online' | 'slow' | 'offline' | 'unknown';

export interface ChannelHealth {
  status: HealthStatus;
  score: number;
  latencyMs: number | null;
  checkedAt: string | null;
  activeViewers?: number;
  reason?: string;
}

export interface ChannelHeaders {
  userAgent?: string;
  referrer?: string;
}

export interface Channel {
  id: string;
  name: string;
  cleanName: string;
  streamUrl: string;
  logo: string;
  tvgId: string;
  categories: string[];
  countryCode: string | null;
  countryName: string | null;
  countryFlag: string | null;
  quality: ChannelQuality | null;
  isGeoBlocked: boolean;
  isNot247: boolean;
  isFootballFocused: boolean;
  isHttpStream: boolean;
  headers: ChannelHeaders;
  sourceId: string;
  health?: ChannelHealth;
}

export interface TelecasterInfo {
  name: string;
  region?: string;
  type: 'feed' | 'league-guide';
  matchedChannels: Channel[];
}

export interface MatchTeam {
  name: string;
  shortName: string;
  logo: string;
  score: string;
  color?: string;
}

export interface FootballMatch {
  id: string;
  leagueCode: string;
  leagueName: string;
  leagueLogo: string;
  startTime: string;
  status: 'live' | 'upcoming' | 'finished';
  statusDetail: string;
  clock: string;
  venue: string | null;
  homeTeam: MatchTeam;
  awayTeam: MatchTeam;
  telecasters: TelecasterInfo[];
  suggestedChannels: Channel[];
}

export interface ChannelsResponse {
  channels: Channel[];
  total: number;
  page: number;
  limit: number;
  categories: { name: string; count: number }[];
  countries: { code: string; name: string; flag: string; count: number }[];
  counts: {
    all: number;
    sports: number;
    football: number;
  };
  healthSummary?: {
    online: number;
    slow: number;
    offline: number;
    unknown: number;
    sweeping: boolean;
  };
  fetchedAt: string;
}

export interface StreamCacheStats {
  entries: number;
  usedBytes: number;
  maxBytes: number;
  hits: number;
  misses: number;
  coalesced: number;
}

export interface PresenceSnapshot {
  totalUsers: number;
  totalWatching: number;
  byChannel: Record<string, number>;
  updatedAt: string;
}

export interface MatchesResponse {
  matches: FootballMatch[];
  leagues: { code: string; name: string; count: number }[];
  counts: {
    live: number;
    upcoming: number;
    finished: number;
  };
  fetchedAt: string;
}

export interface ProbeResult {
  channelId: string;
  online: boolean;
  statusCode: number | null;
  contentType: string | null;
  latencyMs: number;
  checkedAt: string;
  reason?: string;
}

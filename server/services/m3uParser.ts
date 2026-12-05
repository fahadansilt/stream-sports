import crypto from 'node:crypto';
import type { Channel, ChannelHeaders, ChannelQuality } from '../../shared/types.js';
import { config } from '../config.js';
import { assertSafeUrl } from '../utils/ssrfGuard.js';

export interface CountryMeta {
  name: string;
  flag: string;
}

interface CachedPlaylist {
  channels: Channel[];
  byId: Map<string, Channel>;
  categories: { name: string; count: number }[];
  countries: { code: string; name: string; flag: string; count: number }[];
  counts: { all: number; sports: number; football: number };
  looksLikeHlsManifest?: boolean;
  fetchedAt: string;
  expiresAt: number;
}

const FOOTBALL_NAME_KEYWORDS = [
  'football',
  'futbol',
  'futebol',
  'soccer',
  'golazo',
  'gol ',
  'laliga',
  'serie a',
  'bundesliga',
  'premier league',
  'champions',
  'uefa',
  'fifa',
  'real madrid',
  'rmtv',
  'barca',
  'liverpool',
  'man utd',
  'bein',
  'cbs sports',
  'canal+ sport',
  'arena sport',
  'digi sport',
  'prima sport',
  'eleven sports',
  'sport tv',
  'dazn',
  'sky sport',
  'tnt sport',
  'movistar',
  'espn',
  'fox sport',
  'fox deportes',
  'tudn',
  'tyc',
  'match!',
  's sport',
  'trt spor',
  'supersport',
  'sportdigital',
  'setanta',
  'spiler',
  'voyo',
  'match4',
  'arena4',
  'polsat sport',
  'max sport',
  'dsports',
  'm4 sport',
  'sport1',
  'sport2',
  '5sport',
  '5live',
  '5plus',
  '5gold',
  '5max',
  '5stars',
  'unbeaten',
  'fanatiz',
  'gol tv',
];

const NON_FOOTBALL_SUBSPORT_KEYWORDS = [
  'f1',
  'formula',
  'nfl',
  'nba',
  'nhl',
  'mlb',
  'golf',
  'darts',
  'combat',
  'mma',
  'ufc',
  'boxing',
  'cricket',
  'tennis',
  'racing',
  'motorsport',
  'moto',
  'cornhole',
  'pickleball',
  'bowling',
  'rugby',
  'hockey',
  'baseball',
  'basketball',
  'wrestling',
  'poker',
  'billiard',
  'snooker',
  'esports',
  'gaming',
];

export function isFootballChannel(name: string, categories: string[]): boolean {
  const isSportsCategory = categories.some((c) => c.toLowerCase() === 'sports');
  const lower = name.toLowerCase();
  if (
    lower.includes('football') ||
    lower.includes('futbol') ||
    lower.includes('futebol') ||
    lower.includes('soccer') ||
    lower.includes('golazo') ||
    lower.includes('fifa')
  ) {
    return true;
  }
  if (!isSportsCategory) return false;
  if (NON_FOOTBALL_SUBSPORT_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower))) {
    return false;
  }
  return FOOTBALL_NAME_KEYWORDS.some((kw) => lower.includes(kw));
}

function splitExtinfLine(line: string): { attrSection: string; displayName: string } {
  const afterDirective = line.replace(/^#EXTINF:[^\s,]*/i, '').trim();
  let inQuotes = false;
  for (let i = 0; i < afterDirective.length; i++) {
    const ch = afterDirective[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      return {
        attrSection: afterDirective.slice(0, i).trim(),
        displayName: afterDirective.slice(i + 1).trim(),
      };
    }
  }
  return { attrSection: afterDirective, displayName: 'Unnamed Channel' };
}

function parseAttributes(attrSection: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrSection)) !== null) {
    attrs[match[1].toLowerCase()] = match[2];
  }
  return attrs;
}

function extractQuality(rawName: string): ChannelQuality | null {
  const upper = rawName.toUpperCase();
  if (/\b4K\b|\b2160P\b|\bUHD\b/.test(upper)) return '4K';
  if (/\b1080[PI]?\b/.test(upper)) return '1080p';
  if (/\b720[PI]?\b/.test(upper)) return '720p';
  if (/\b576[PI]?\b/.test(upper)) return '576p';
  if (/\b480[PI]?\b/.test(upper)) return '480p';
  if (/\bSD\b/.test(upper)) return 'SD';
  return null;
}

function cleanDisplayName(rawName: string): string {
  return rawName
    .replace(/\((?:4K|2160p|1080[pi]|720[pi]|576[pi]|480[pi]|360p|270p|240p|SD|HD)\)/gi, '')
    .replace(/\[(?:Geo-blocked|Not 24\/7)\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function extractCountryCode(tvgId: string): string | null {
  if (!tvgId) return null;
  const base = tvgId.split('@')[0];
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx === -1) return null;
  const code = base.slice(dotIdx + 1).trim().toLowerCase();
  if (/^[a-z]{2}$/.test(code)) return code;
  return null;
}

function countryCodeToFlag(code: string): string {
  const upper = code.toUpperCase();
  if (upper === 'UK') return '🇬🇧';
  if (!/^[A-Z]{2}$/.test(upper)) return '🌐';
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65
  );
}

export function makeChannelId(sourceId: string, streamUrl: string, name: string): string {
  return crypto
    .createHash('sha1')
    .update(`${sourceId}|${streamUrl}|${name}`)
    .digest('hex')
    .slice(0, 14);
}

export function parseM3U(
  rawText: string,
  options: {
    sourceId?: string;
    countriesMap?: Map<string, CountryMeta>;
  } = {}
): Channel[] {
  const sourceId = options.sourceId ?? 'default';
  const countriesMap = options.countriesMap ?? new Map<string, CountryMeta>();
  const lines = rawText.split(/\r?\n/);
  const channels: Channel[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (line.startsWith('#EXTINF')) {
      const { attrSection, displayName } = splitExtinfLine(line);
      const attrs = parseAttributes(attrSection);
      const headers: ChannelHeaders = {};
      if (attrs['http-user-agent']) headers.userAgent = attrs['http-user-agent'];
      if (attrs['http-referrer']) headers.referrer = attrs['http-referrer'];

      let j = i + 1;
      let streamUrl = '';
      while (j < lines.length) {
        const nextLine = lines[j].trim();
        if (!nextLine) {
          j++;
          continue;
        }
        if (nextLine.startsWith('#EXTVLCOPT:')) {
          const opt = nextLine.slice('#EXTVLCOPT:'.length);
          const eqIdx = opt.indexOf('=');
          if (eqIdx !== -1) {
            const key = opt.slice(0, eqIdx).trim().toLowerCase();
            const val = opt.slice(eqIdx + 1).trim();
            if (key === 'http-user-agent') headers.userAgent = val;
            if (key === 'http-referrer' || key === 'http-referer') headers.referrer = val;
          }
          j++;
          continue;
        }
        if (nextLine.startsWith('#')) {
          if (nextLine.startsWith('#EXTINF')) break;
          j++;
          continue;
        }
        streamUrl = nextLine;
        j++;
        break;
      }

      if (streamUrl && (streamUrl.startsWith('http://') || streamUrl.startsWith('https://'))) {
        const rawCategories = (attrs['group-title'] ?? 'Uncategorized')
          .split(';')
          .map((c) => c.trim())
          .filter(Boolean);
        const categories = rawCategories.length > 0 ? rawCategories : ['Uncategorized'];
        const tvgId = attrs['tvg-id'] ?? '';
        const countryCode = extractCountryCode(tvgId);
        const countryMeta = countryCode
          ? countriesMap.get(countryCode) ?? countriesMap.get(countryCode === 'uk' ? 'gb' : countryCode)
          : undefined;

        const cleanName = cleanDisplayName(displayName) || displayName;
        channels.push({
          id: makeChannelId(sourceId, streamUrl, displayName),
          name: displayName,
          cleanName,
          streamUrl,
          logo: attrs['tvg-logo'] ?? '',
          tvgId,
          categories,
          countryCode,
          countryName: countryMeta?.name ?? (countryCode ? countryCode.toUpperCase() : null),
          countryFlag: countryMeta?.flag ?? (countryCode ? countryCodeToFlag(countryCode) : null),
          quality: extractQuality(displayName) ?? extractQuality(tvgId),
          isGeoBlocked: /\[geo-blocked\]/i.test(displayName),
          isNot247: /\[not 24\/7\]/i.test(displayName),
          isFootballFocused: isFootballChannel(displayName, categories),
          isHttpStream: streamUrl.startsWith('http://'),
          headers,
          sourceId,
        });
      }
      i = j;
    } else {
      i++;
    }
  }

  return channels;
}

const playlistCache = new Map<string, CachedPlaylist>();
const channelGlobalIndex = new Map<string, Channel>();
let countriesCache: { map: Map<string, CountryMeta>; expiresAt: number } | null = null;
const inflightFetches = new Map<string, Promise<CachedPlaylist>>();

async function loadCountriesMap(): Promise<Map<string, CountryMeta>> {
  if (countriesCache && countriesCache.expiresAt > Date.now()) {
    return countriesCache.map;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(config.countriesApiUrl, {
      headers: { 'User-Agent': 'PitchCast-Football/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = (await res.json()) as { name: string; code: string; flag?: string }[];
    const map = new Map<string, CountryMeta>();
    for (const item of list) {
      if (!item.code) continue;
      const lower = item.code.toLowerCase();
      const meta = {
        name: item.name,
        flag: item.flag || countryCodeToFlag(lower),
      };
      map.set(lower, meta);
      if (lower === 'gb') {
        map.set('uk', meta);
      }
    }
    countriesCache = { map, expiresAt: Date.now() + 24 * 60 * 60 * 1000 };
    return map;
  } catch {
    return countriesCache?.map ?? new Map<string, CountryMeta>();
  }
}

function buildPlaylistSummary(channels: Channel[]): CachedPlaylist {
  const byId = new Map<string, Channel>();
  const categoryCounts = new Map<string, number>();
  const countryMap = new Map<string, { code: string; name: string; flag: string; count: number }>();

  let sports = 0;
  let football = 0;

  for (const ch of channels) {
    byId.set(ch.id, ch);
    channelGlobalIndex.set(ch.id, ch);
    if (ch.categories.some((c) => c.toLowerCase() === 'sports')) sports++;
    if (ch.isFootballFocused) football++;
    for (const cat of ch.categories) {
      categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
    }
    if (ch.countryCode) {
      const existing = countryMap.get(ch.countryCode);
      if (existing) {
        existing.count++;
      } else {
        countryMap.set(ch.countryCode, {
          code: ch.countryCode,
          name: ch.countryName ?? ch.countryCode.toUpperCase(),
          flag: ch.countryFlag ?? countryCodeToFlag(ch.countryCode),
          count: 1,
        });
      }
    }
  }

  // Keep global index bounded so custom playlists cannot grow memory unbounded
  if (channelGlobalIndex.size > 40000) {
    const excess = channelGlobalIndex.size - 25000;
    let removed = 0;
    for (const key of channelGlobalIndex.keys()) {
      channelGlobalIndex.delete(key);
      removed++;
      if (removed >= excess) break;
    }
  }

  const categories = [...categoryCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const countries = [...countryMap.values()].sort((a, b) => b.count - a.count);

  return {
    channels,
    byId,
    categories,
    countries,
    counts: {
      all: channels.length,
      sports,
      football,
    },
    fetchedAt: new Date().toISOString(),
    expiresAt: Date.now() + config.m3uCacheTtlMs,
  };
}

export async function getPlaylist(sourceUrl?: string): Promise<CachedPlaylist> {
  const targetUrl = sourceUrl?.trim() || config.defaultM3uUrl;
  const isDefault = targetUrl === config.defaultM3uUrl;

  if (!isDefault && !config.allowCustomM3u) {
    throw new Error('Custom M3U sources are disabled by server configuration');
  }

  await assertSafeUrl(targetUrl);

  const cached = playlistCache.get(targetUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const existingFetch = inflightFetches.get(targetUrl);
  if (existingFetch) {
    if (cached) return cached;
    return existingFetch;
  }

  const fetchPromise = (async () => {
    try {
      const [countriesMap, m3uRes] = await Promise.all([
        loadCountriesMap(),
        (async () => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 25000);
          try {
            const res = await fetch(targetUrl, {
              headers: { 'User-Agent': 'PitchCast-Football/1.0' },
              signal: controller.signal,
            });
            if (!res.ok) throw new Error(`Failed to fetch M3U (${res.status})`);
            return await res.text();
          } finally {
            clearTimeout(timer);
          }
        })(),
      ]);

      const sourceId = isDefault
        ? 'default'
        : crypto.createHash('sha1').update(targetUrl).digest('hex').slice(0, 8);
      const parsed = parseM3U(m3uRes, { sourceId, countriesMap });
      const summary = buildPlaylistSummary(parsed);
      summary.looksLikeHlsManifest =
        parsed.length === 0 &&
        /#EXT-X-(?:STREAM-INF|TARGETDURATION|MEDIA-SEQUENCE|ENDLIST)/i.test(m3uRes);

      if (!playlistCache.has(targetUrl) && playlistCache.size >= 15) {
        const oldestKey = playlistCache.keys().next().value;
        if (oldestKey && oldestKey !== config.defaultM3uUrl) {
          playlistCache.delete(oldestKey);
        }
      }
      playlistCache.set(targetUrl, summary);
      return summary;
    } catch (err) {
      if (cached) {
        return cached;
      }
      throw err;
    } finally {
      inflightFetches.delete(targetUrl);
    }
  })();

  inflightFetches.set(targetUrl, fetchPromise);
  if (cached) {
    return cached;
  }
  return fetchPromise;
}

export async function registerDirectChannel(input: {
  streamUrl: string;
  name?: string;
  headers?: ChannelHeaders;
}): Promise<Channel> {
  if (!config.allowCustomM3u) {
    throw new Error('Custom stream URLs are disabled by server configuration');
  }

  const trimmedUrl = input.streamUrl.trim();
  const parsedUrl = await assertSafeUrl(trimmedUrl);

  const sanitizedHeaders: ChannelHeaders = {};
  if (input.headers?.referrer) {
    const refTrimmed = input.headers.referrer.replace(/[\r\n]+/g, '').trim();
    if (refTrimmed) {
      let refParsed: URL;
      try {
        refParsed = new URL(refTrimmed);
      } catch {
        throw new Error('Invalid Referer URL format');
      }
      if (refParsed.protocol !== 'http:' && refParsed.protocol !== 'https:') {
        throw new Error('Referer URL must use http or https');
      }
      sanitizedHeaders.referrer = refParsed.toString();
    }
  }
  if (input.headers?.userAgent) {
    const ua = input.headers.userAgent.replace(/[\r\n]+/g, '').trim().slice(0, 240);
    if (ua) sanitizedHeaders.userAgent = ua;
  }

  const rawName = (input.name ?? '').replace(/[\r\n]+/g, '').trim().slice(0, 80);
  const cleanName = rawName || parsedUrl.hostname;
  const headerFingerprint = `${sanitizedHeaders.referrer ?? ''}|${sanitizedHeaders.userAgent ?? ''}`;
  const id = `direct-${makeChannelId('direct', `${parsedUrl.toString()}|${headerFingerprint}`, cleanName)}`;

  const channel: Channel = {
    id,
    name: cleanName,
    cleanName,
    streamUrl: parsedUrl.toString(),
    logo: '',
    tvgId: '',
    categories: ['Sports'],
    countryCode: null,
    countryName: 'Custom Stream',
    countryFlag: '📡',
    quality: extractQuality(parsedUrl.pathname),
    isGeoBlocked: false,
    isNot247: false,
    isFootballFocused: true,
    isHttpStream: parsedUrl.protocol === 'http:',
    headers: sanitizedHeaders,
    sourceId: 'direct',
  };

  if (channelGlobalIndex.size > 40000) {
    const firstKey = channelGlobalIndex.keys().next().value;
    if (firstKey) channelGlobalIndex.delete(firstKey);
  }
  channelGlobalIndex.set(channel.id, channel);

  return channel;
}

export async function getChannelById(id: string): Promise<Channel | null> {
  const fromGlobal = channelGlobalIndex.get(id);
  if (fromGlobal) return fromGlobal;
  const defaultPlaylist = await getPlaylist();
  return defaultPlaylist.byId.get(id) ?? null;
}

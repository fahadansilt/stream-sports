import crypto from 'node:crypto';

export const config = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  defaultM3uUrl:
    process.env.DEFAULT_M3U_URL ?? 'https://iptv-org.github.io/iptv/index.m3u',
  countriesApiUrl:
    process.env.COUNTRIES_API_URL ?? 'https://iptv-org.github.io/api/countries.json',
  m3uCacheTtlMs: Number(process.env.M3U_CACHE_TTL_MS ?? 30 * 60 * 1000),
  matchesCacheLiveTtlMs: Number(process.env.MATCHES_LIVE_TTL_MS ?? 45 * 1000),
  matchesCacheIdleTtlMs: Number(process.env.MATCHES_IDLE_TTL_MS ?? 5 * 60 * 1000),
  allowCustomM3u: (process.env.ALLOW_CUSTOM_M3U ?? 'true').toLowerCase() !== 'false',
  proxyHmacSecret:
    process.env.PROXY_HMAC_SECRET || crypto.randomBytes(32).toString('hex'),
  assetTokenTtlMs: Number(process.env.ASSET_TOKEN_TTL_MS ?? 4 * 60 * 60 * 1000),
  upstreamTimeoutMs: Number(process.env.UPSTREAM_TIMEOUT_MS ?? 15000),
  streamCacheMaxBytes:
    Math.max(16, Number(process.env.STREAM_CACHE_MAX_MB ?? 200)) * 1024 * 1024,
  streamPlaylistCacheTtlMs: Number(process.env.STREAM_PLAYLIST_TTL_MS ?? 1500),
  streamSegmentCacheTtlMs: Number(process.env.STREAM_SEGMENT_TTL_MS ?? 25000),
  healthSweepIntervalMs: Number(process.env.HEALTH_SWEEP_INTERVAL_MS ?? 10 * 60 * 1000),
  healthProbeTimeoutMs: Number(process.env.HEALTH_PROBE_TIMEOUT_MS ?? 4000),
};

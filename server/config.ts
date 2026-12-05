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
};

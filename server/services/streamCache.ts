import crypto from 'node:crypto';
import type { ChannelHeaders, StreamCacheStats } from '../../shared/types.js';
import { config } from '../config.js';

export interface CachedStreamAsset {
  status: number;
  contentType: string;
  body: Buffer;
  finalUrl: string;
  isPlaylist: boolean;
  ttlMs: number;
  expiresAt: number;
  sizeBytes: number;
}

export type CacheStatus = 'HIT' | 'COALESCE' | 'MISS' | 'BYPASS';

export interface FetchCacheResult {
  asset: CachedStreamAsset;
  cacheStatus: CacheStatus;
}

export interface StreamCacheOptions {
  maxBytes: number;
  maxEntryBytes?: number;
  defaultPlaylistTtlMs: number;
  defaultSegmentTtlMs: number;
}

export function buildStreamCacheKey(url: string, headers?: ChannelHeaders): string {
  return crypto
    .createHash('sha1')
    .update(`${url}|${headers?.userAgent ?? ''}|${headers?.referrer ?? ''}`)
    .digest('hex');
}

export class SharedStreamCache {
  private readonly cache = new Map<string, CachedStreamAsset>();
  private readonly inflight = new Map<string, Promise<CachedStreamAsset>>();
  private readonly maxBytes: number;
  private readonly maxEntryBytes: number;
  private readonly defaultPlaylistTtlMs: number;
  private readonly defaultSegmentTtlMs: number;
  private usedBytes = 0;
  private hits = 0;
  private misses = 0;
  private coalesced = 0;

  constructor(options: StreamCacheOptions) {
    this.maxBytes = options.maxBytes;
    this.maxEntryBytes = options.maxEntryBytes ?? Math.min(12 * 1024 * 1024, options.maxBytes);
    this.defaultPlaylistTtlMs = options.defaultPlaylistTtlMs;
    this.defaultSegmentTtlMs = options.defaultSegmentTtlMs;
  }

  private pruneExpired(now: number): void {
    for (const [key, entry] of this.cache.entries()) {
      if (entry.expiresAt <= now) {
        this.cache.delete(key);
        this.usedBytes -= entry.sizeBytes;
      }
    }
  }

  private setEntry(key: string, entry: CachedStreamAsset): void {
    if (entry.sizeBytes > this.maxEntryBytes || entry.sizeBytes > this.maxBytes) {
      return;
    }

    const existing = this.cache.get(key);
    if (existing) {
      this.usedBytes -= existing.sizeBytes;
      this.cache.delete(key);
    }

    const now = Date.now();
    this.pruneExpired(now);

    while (this.usedBytes + entry.sizeBytes > this.maxBytes && this.cache.size > 0) {
      const oldestKey = this.cache.keys().next().value;
      if (!oldestKey) break;
      const oldest = this.cache.get(oldestKey);
      this.cache.delete(oldestKey);
      if (oldest) this.usedBytes -= oldest.sizeBytes;
    }

    this.cache.set(key, entry);
    this.usedBytes += entry.sizeBytes;
  }

  async getOrFetch(
    key: string,
    fetcher: () => Promise<Omit<CachedStreamAsset, 'expiresAt' | 'sizeBytes' | 'ttlMs'> & { ttlMs?: number }>
  ): Promise<FetchCacheResult> {
    const now = Date.now();
    const cached = this.cache.get(key);
    if (cached) {
      if (cached.expiresAt > now) {
        // Refresh LRU order
        this.cache.delete(key);
        this.cache.set(key, cached);
        this.hits++;
        return { asset: cached, cacheStatus: 'HIT' };
      }
      this.cache.delete(key);
      this.usedBytes -= cached.sizeBytes;
    }

    const pending = this.inflight.get(key);
    if (pending) {
      this.coalesced++;
      const asset = await pending;
      return { asset, cacheStatus: 'COALESCE' };
    }

    this.misses++;
    const promise = (async () => {
      const raw = await fetcher();
      const ttlMs =
        raw.ttlMs ??
        (raw.isPlaylist ? this.defaultPlaylistTtlMs : this.defaultSegmentTtlMs);
      const entry: CachedStreamAsset = {
        status: raw.status,
        contentType: raw.contentType,
        body: raw.body,
        finalUrl: raw.finalUrl,
        isPlaylist: raw.isPlaylist,
        ttlMs,
        sizeBytes: raw.body.byteLength,
        expiresAt: Date.now() + ttlMs,
      };
      if (entry.status >= 200 && entry.status < 300 && entry.ttlMs > 0) {
        this.setEntry(key, entry);
      }
      return entry;
    })();

    this.inflight.set(key, promise);
    try {
      const asset = await promise;
      return { asset, cacheStatus: 'MISS' };
    } finally {
      this.inflight.delete(key);
    }
  }

  getStats(): StreamCacheStats {
    this.pruneExpired(Date.now());
    return {
      entries: this.cache.size,
      usedBytes: this.usedBytes,
      maxBytes: this.maxBytes,
      hits: this.hits,
      misses: this.misses,
      coalesced: this.coalesced,
    };
  }

  clear(): void {
    this.cache.clear();
    this.inflight.clear();
    this.usedBytes = 0;
  }
}

export const sharedStreamCache = new SharedStreamCache({
  maxBytes: config.streamCacheMaxBytes,
  defaultPlaylistTtlMs: config.streamPlaylistCacheTtlMs,
  defaultSegmentTtlMs: config.streamSegmentCacheTtlMs,
});

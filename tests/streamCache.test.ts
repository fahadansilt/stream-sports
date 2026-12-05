import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SharedStreamCache, buildStreamCacheKey } from '../server/services/streamCache.js';

describe('SharedStreamCache', () => {
  it('coalesces concurrent requests for the same asset into 1 upstream fetch and hits cache thereafter', async () => {
    const cache = new SharedStreamCache({
      maxBytes: 1024 * 1024,
      defaultPlaylistTtlMs: 2000,
      defaultSegmentTtlMs: 10000,
    });

    let upstreamCalls = 0;
    const key = buildStreamCacheKey('https://cdn.example.com/seg100.ts');

    const fetcher = async () => {
      upstreamCalls++;
      await new Promise((r) => setTimeout(r, 35));
      return {
        status: 200,
        contentType: 'video/mp2t',
        body: Buffer.from('segment-bytes-100'),
        finalUrl: 'https://cdn.example.com/seg100.ts',
        isPlaylist: false,
      };
    };

    // 8 concurrent viewers ask for the exact same segment simultaneously
    const results = await Promise.all(
      Array.from({ length: 8 }, () => cache.getOrFetch(key, fetcher))
    );

    assert.equal(upstreamCalls, 1);
    assert.equal(results.filter((r) => r.cacheStatus === 'MISS').length, 1);
    assert.equal(results.filter((r) => r.cacheStatus === 'COALESCE').length, 7);

    // 9th viewer arrives shortly after -> served straight from RAM cache
    const lateHit = await cache.getOrFetch(key, fetcher);
    assert.equal(upstreamCalls, 1);
    assert.equal(lateHit.cacheStatus, 'HIT');
    assert.equal(lateHit.asset.body.toString(), 'segment-bytes-100');

    const stats = cache.getStats();
    assert.equal(stats.hits, 1);
    assert.equal(stats.misses, 1);
    assert.equal(stats.coalesced, 7);
  });

  it('evicts oldest LRU entries when maxBytes budget is exceeded', async () => {
    const cache = new SharedStreamCache({
      maxBytes: 25,
      defaultPlaylistTtlMs: 5000,
      defaultSegmentTtlMs: 5000,
    });

    const mkFetcher = (txt: string) => async () => ({
      status: 200,
      contentType: 'video/mp2t',
      body: Buffer.from(txt),
      finalUrl: 'https://cdn.example.com/' + txt,
      isPlaylist: false,
    });

    await cache.getOrFetch('k1', mkFetcher('1234567890')); // 10 bytes
    await cache.getOrFetch('k2', mkFetcher('abcdefghij')); // 10 bytes (20 total)
    await cache.getOrFetch('k1', mkFetcher('1234567890')); // touch k1 so k2 is LRU
    await cache.getOrFetch('k3', mkFetcher('klmnopqrst')); // 10 bytes -> evicts k2

    const stats = cache.getStats();
    assert.ok(stats.usedBytes <= 25);
    assert.equal(stats.entries, 2);

    // k1 is still a HIT
    const hit1 = await cache.getOrFetch('k1', mkFetcher('1234567890'));
    assert.equal(hit1.cacheStatus, 'HIT');
  });
});

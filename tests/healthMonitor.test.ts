import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { Channel } from '../shared/types.js';
import {
  recordHealthObservation,
  recordViewerActivity,
  resetHealthMonitorForTest,
  sortChannels,
} from '../server/services/healthMonitor.js';

function makeChannel(id: string, name: string, opts: Partial<Channel> = {}): Channel {
  return {
    id,
    name,
    cleanName: name,
    streamUrl: `https://example.com/${id}.m3u8`,
    logo: '',
    tvgId: `${id}.uk@HD`,
    categories: ['Sports'],
    countryCode: 'uk',
    countryName: 'United Kingdom',
    countryFlag: '🇬🇧',
    quality: '1080p',
    isGeoBlocked: false,
    isNot247: false,
    isFootballFocused: true,
    isHttpStream: false,
    headers: {},
    sourceId: 'test',
    ...opts,
  };
}

describe('healthMonitor & availability sorting', () => {
  beforeEach(() => {
    resetHealthMonitorForTest();
  });

  it('sorts verified fast online streams ahead of slow, unknown, and offline streams', () => {
    const offlineCh = makeChannel('ch-off', 'A Offline Channel');
    const slowCh = makeChannel('ch-slow', 'B Slow Channel');
    const unknownCh = makeChannel('ch-unk', 'C Unknown Channel');
    const fastCh = makeChannel('ch-fast', 'D Fast Channel', { quality: '720p' });

    recordHealthObservation(offlineCh, { online: false, latencyMs: 4000, reason: 'HTTP 403' });
    recordHealthObservation(slowCh, { online: true, latencyMs: 2100 });
    recordHealthObservation(fastCh, { online: true, latencyMs: 140 });

    const sorted = sortChannels([offlineCh, slowCh, unknownCh, fastCh], 'availability');

    assert.deepEqual(
      sorted.map((c) => c.id),
      ['ch-fast', 'ch-slow', 'ch-unk', 'ch-off']
    );
    assert.equal(sorted[0].health?.status, 'online');
    assert.equal(sorted[1].health?.status, 'slow');
    assert.equal(sorted[2].health?.status, 'unknown');
    assert.equal(sorted[3].health?.status, 'offline');
  });

  it('supports sorting by quality while breaking ties via availability score', () => {
    const ch720 = makeChannel('ch-720', 'Channel 720', { quality: '720p' });
    const ch4kOff = makeChannel('ch-4k-off', 'Channel 4K Offline', { quality: '4K' });
    const ch4kOn = makeChannel('ch-4k-on', 'Channel 4K Online', { quality: '4K' });

    recordHealthObservation(ch4kOff, { online: false, latencyMs: 1200, reason: 'HTTP 404' });
    recordHealthObservation(ch4kOn, { online: true, latencyMs: 220 });

    const sorted = sortChannels([ch720, ch4kOff, ch4kOn], 'quality');
    assert.deepEqual(
      sorted.map((c) => c.id),
      ['ch-4k-on', 'ch-4k-off', 'ch-720']
    );
  });

  it('promotes an online stream with active cached viewers to converge traffic', () => {
    const idleOnline = makeChannel('ch-idle', 'Channel Idle');
    const hotOnline = makeChannel('ch-hot', 'Channel Hot');
    const offlineHot = makeChannel('ch-dead', 'Channel Dead');

    recordHealthObservation(idleOnline, { online: true, latencyMs: 250 });
    recordHealthObservation(hotOnline, { online: true, latencyMs: 280 });
    recordHealthObservation(offlineHot, { online: false, latencyMs: 500, reason: 'HTTP 403' });

    recordViewerActivity(hotOnline.id, 'viewer-1');
    recordViewerActivity(hotOnline.id, 'viewer-2');
    recordViewerActivity(offlineHot.id, 'viewer-3');

    const sorted = sortChannels([idleOnline, hotOnline, offlineHot], 'availability');
    assert.deepEqual(
      sorted.map((c) => c.id),
      ['ch-hot', 'ch-idle', 'ch-dead']
    );
    assert.equal(sorted[0].health?.activeViewers, 2);
  });
});

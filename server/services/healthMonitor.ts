import type { Channel, ChannelHealth, HealthStatus } from '../../shared/types.js';
import { config } from '../config.js';
import { fetchWithSafeRedirects } from '../utils/httpFetch.js';

export type ChannelSortMode = 'availability' | 'quality' | 'name';

const healthMap = new Map<string, ChannelHealth>();
const viewerActivity = new Map<string, Map<string, number>>();
const revisionListeners = new Set<(revision: number) => void>();
let externalViewerCountProvider: ((channelId: string) => number) | null = null;
let sweepInFlight: Promise<void> | null = null;
let lastSweepAt = 0;
let isSweeping = false;
let healthRevision = 0;

export function getHealthRevision(): number {
  return healthRevision;
}

export function onHealthRevisionChange(
  listener: (revision: number) => void
): () => void {
  revisionListeners.add(listener);
  return () => {
    revisionListeners.delete(listener);
  };
}

function commitHealthBatch(entries: Array<[string, ChannelHealth]>): void {
  if (!entries.length) return;
  for (const [channelId, health] of entries) {
    setChannelHealth(channelId, health);
  }
  healthRevision++;
  for (const listener of revisionListeners) {
    try {
      listener(healthRevision);
    } catch {
      // ignore listener failures
    }
  }
}

const VIEWER_WINDOW_MS = 20000;

export function registerPresenceViewerProvider(
  provider: (channelId: string) => number
): void {
  externalViewerCountProvider = provider;
}

export function getHeuristicUnknownHealth(channel: Channel): ChannelHealth {
  let score = 35;
  if (!channel.isGeoBlocked) score += 8;
  if (!channel.isNot247) score += 3;
  if (channel.quality === '4K' || channel.quality === '1080p') score += 4;
  else if (channel.quality === '720p') score += 2;
  return {
    status: 'unknown',
    score,
    latencyMs: null,
    checkedAt: null,
    activeViewers: getActiveViewerCount(channel.id),
  };
}

export function computeChannelHealth(
  channel: Channel,
  input: {
    online: boolean;
    latencyMs: number | null;
    reason?: string;
    checkedAt?: string;
  }
): ChannelHealth {
  const checkedAt = input.checkedAt ?? new Date().toISOString();

  if (!input.online) {
    return {
      status: 'offline',
      score: channel.isGeoBlocked ? 2 : 6,
      latencyMs: input.latencyMs,
      checkedAt,
      activeViewers: getActiveViewerCount(channel.id),
      reason: input.reason ?? 'Offline',
    };
  }

  const latency = input.latencyMs ?? 800;
  let status: HealthStatus = 'online';
  let score = 60;

  if (latency < 350) score += 25;
  else if (latency < 900) score += 18;
  else if (latency < 1600) score += 10;
  else {
    score += 3;
    status = 'slow';
  }

  if (!channel.isGeoBlocked) score += 10;
  if (channel.quality === '4K' || channel.quality === '1080p') score += 5;
  else if (channel.quality === '720p') score += 3;

  return {
    status,
    score: Math.min(100, Math.max(0, score)),
    latencyMs: latency,
    checkedAt,
    activeViewers: getActiveViewerCount(channel.id),
  };
}

export function recordViewerActivity(channelId: string, viewerKey: string): void {
  const now = Date.now();
  let map = viewerActivity.get(channelId);
  if (!map) {
    map = new Map<string, number>();
    viewerActivity.set(channelId, map);
  }
  map.set(viewerKey, now);
  if (map.size > 500) {
    for (const [k, ts] of map.entries()) {
      if (now - ts > VIEWER_WINDOW_MS) map.delete(k);
    }
  }
}

export function getActiveViewerCount(channelId: string): number {
  const map = viewerActivity.get(channelId);
  let proxyCount = 0;
  if (map) {
    const now = Date.now();
    for (const [k, ts] of map.entries()) {
      if (now - ts <= VIEWER_WINDOW_MS) proxyCount++;
      else map.delete(k);
    }
  }
  const presenceCount = externalViewerCountProvider
    ? externalViewerCountProvider(channelId)
    : 0;
  return Math.max(proxyCount, presenceCount);
}

export function getChannelHealth(channel: Channel): ChannelHealth {
  const activeViewers = getActiveViewerCount(channel.id);
  const cached = healthMap.get(channel.id);
  if (!cached) {
    const base = getHeuristicUnknownHealth(channel);
    const boost = activeViewers > 0 ? Math.min(12, activeViewers * 4) : 0;
    return {
      ...base,
      score: Math.min(100, base.score + boost),
      activeViewers,
    };
  }
  const boost =
    activeViewers > 0 && cached.status !== 'offline'
      ? Math.min(14, activeViewers * 4)
      : 0;
  return {
    ...cached,
    score: Math.min(100, cached.score + boost),
    activeViewers,
  };
}

export function setChannelHealth(channelId: string, health: ChannelHealth): void {
  if (healthMap.size > 5000 && !healthMap.has(channelId)) {
    const oldest = healthMap.keys().next().value;
    if (oldest) healthMap.delete(oldest);
  }
  healthMap.set(channelId, health);
}

export function recordHealthObservation(
  channel: Channel,
  input: { online: boolean; latencyMs: number | null; reason?: string },
  record = true
): ChannelHealth {
  const health = computeChannelHealth(channel, input);
  if (record) {
    setChannelHealth(channel.id, health);
  }
  return health;
}

export async function probeChannelHealth(
  channel: Channel,
  record = true
): Promise<ChannelHealth> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.healthProbeTimeoutMs);

  try {
    const { response, finalUrl } = await fetchWithSafeRedirects(
      channel.streamUrl,
      channel.headers,
      controller.signal,
      undefined,
      config.healthProbeTimeoutMs
    );
    const latencyMs = Date.now() - start;

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return recordHealthObservation(
        channel,
        {
          online: false,
          latencyMs,
          reason: `HTTP ${response.status}`,
        },
        record
      );
    }

    const ct = (response.headers.get('content-type') ?? '').toLowerCase();
    const looksPlaylist =
      ct.includes('mpegurl') ||
      finalUrl.split('?')[0].toLowerCase().endsWith('.m3u8');

    // Read only the first chunk with a hard deadline so slow streams cannot stall probes
    let firstChunk = '';
    if (response.body) {
      const reader = response.body.getReader();
      try {
        const readRes = await Promise.race([
          reader.read(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Stream body timeout')), Math.max(500, config.healthProbeTimeoutMs - latencyMs))
          ),
        ]);
        if (readRes?.value && looksPlaylist) {
          firstChunk = new TextDecoder().decode(readRes.value.slice(0, 4096));
        }
      } finally {
        void reader.cancel().catch(() => undefined);
      }
    }

    if (looksPlaylist && firstChunk.trim().length > 0 && !firstChunk.trimStart().startsWith('#EXTM3U')) {
      return recordHealthObservation(
        channel,
        {
          online: false,
          latencyMs,
          reason: 'Invalid M3U8 manifest',
        },
        record
      );
    }

    return recordHealthObservation(
      channel,
      {
        online: true,
        latencyMs,
      },
      record
    );
  } catch (err) {
    return recordHealthObservation(
      channel,
      {
        online: false,
        latencyMs: Date.now() - start,
        reason: err instanceof Error ? err.message : 'Timeout',
      },
      record
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function sweepChannels(
  channels: Channel[],
  concurrency = 6,
  deferCommit = false
): Promise<void> {
  if (!channels.length) return;
  let index = 0;
  const workerCount = Math.min(concurrency, channels.length);
  const staged: Array<[string, ChannelHealth]> = [];

  const workers = Array.from({ length: workerCount }, async () => {
    while (index < channels.length) {
      const current = channels[index++];
      if (!current) break;
      const health = await probeChannelHealth(current, !deferCommit).catch(() => null);
      if (deferCommit && health) {
        staged.push([current.id, health]);
      }
    }
  });

  await Promise.all(workers);

  if (deferCommit) {
    commitHealthBatch(staged);
  }
}

export async function ensureFootballSweep(
  channels: Channel[],
  force = false
): Promise<void> {
  const now = Date.now();
  if (!force && now - lastSweepAt < config.healthSweepIntervalMs) {
    return;
  }
  if (sweepInFlight) {
    return sweepInFlight;
  }

  const targets = channels.filter((c) => c.isFootballFocused).slice(0, 260);
  if (!targets.length) return;

  isSweeping = true;
  sweepInFlight = sweepChannels(targets, 20, true)
    .then(() => {
      lastSweepAt = Date.now();
    })
    .finally(() => {
      isSweeping = false;
      sweepInFlight = null;
    });

  return sweepInFlight;
}

export async function waitForInitialSweep(maxWaitMs = 4500): Promise<void> {
  if (healthRevision > 0 || !sweepInFlight) return;
  await Promise.race([
    sweepInFlight.catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
  ]);
}

export function attachHealth(channels: Channel[]): Channel[] {
  return channels.map((ch) => ({
    ...ch,
    health: getChannelHealth(ch),
  }));
}

const STATUS_RANK: Record<HealthStatus, number> = {
  online: 0,
  slow: 1,
  unknown: 2,
  offline: 3,
};

const QUALITY_RANK: Record<string, number> = {
  '4K': 6,
  '1080p': 5,
  '720p': 4,
  '576p': 3,
  '480p': 2,
  SD: 1,
};

export function sortChannels(
  channels: Channel[],
  mode: ChannelSortMode = 'availability'
): Channel[] {
  const withHealth = attachHealth(channels);

  if (mode === 'name') {
    return withHealth.sort((a, b) => a.cleanName.localeCompare(b.cleanName));
  }

  if (mode === 'quality') {
    return withHealth.sort((a, b) => {
      const qDiff =
        (QUALITY_RANK[b.quality ?? ''] ?? 0) - (QUALITY_RANK[a.quality ?? ''] ?? 0);
      if (qDiff !== 0) return qDiff;
      const sDiff = (b.health?.score ?? 0) - (a.health?.score ?? 0);
      if (sDiff !== 0) return sDiff;
      return a.cleanName.localeCompare(b.cleanName);
    });
  }

  // Default: 'availability' (cached active online fastest first -> slow -> unknown -> offline)
  return withHealth.sort((a, b) => {
    const ha = a.health!;
    const hb = b.health!;
    const scoreDiff = hb.score - ha.score;
    if (scoreDiff !== 0) return scoreDiff;

    const viewerDiff = (hb.activeViewers ?? 0) - (ha.activeViewers ?? 0);
    if (viewerDiff !== 0) return viewerDiff;

    const stDiff = STATUS_RANK[ha.status] - STATUS_RANK[hb.status];
    if (stDiff !== 0) return stDiff;

    const latA = ha.latencyMs ?? 99999;
    const latB = hb.latencyMs ?? 99999;
    if (latA !== latB) return latA - latB;

    return a.cleanName.localeCompare(b.cleanName);
  });
}

export function summarizeHealth(channels: Channel[]): {
  online: number;
  slow: number;
  offline: number;
  unknown: number;
  sweeping: boolean;
} {
  let online = 0;
  let slow = 0;
  let offline = 0;
  let unknown = 0;

  for (const ch of channels) {
    const st = ch.health?.status ?? getChannelHealth(ch).status;
    if (st === 'online') online++;
    else if (st === 'slow') slow++;
    else if (st === 'offline') offline++;
    else unknown++;
  }

  return { online, slow, offline, unknown, sweeping: isSweeping };
}

export function resetHealthMonitorForTest(): void {
  healthMap.clear();
  viewerActivity.clear();
  revisionListeners.clear();
  lastSweepAt = 0;
  isSweeping = false;
  sweepInFlight = null;
  healthRevision = 0;
}

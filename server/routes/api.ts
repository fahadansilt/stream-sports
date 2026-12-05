import { Router } from 'express';
import type { ChannelsResponse } from '../../shared/types.js';
import {
  type ChannelSortMode,
  ensureFootballSweep,
  probeChannelHealth,
  recordHealthObservation,
  sortChannels,
  summarizeHealth,
} from '../services/healthMonitor.js';
import { getFootballMatches } from '../services/matchesService.js';
import {
  getChannelById,
  getPlaylist,
  registerDirectChannel,
} from '../services/m3uParser.js';
import { presenceTracker } from '../services/presenceService.js';
import { probeChannelStream } from '../services/probeService.js';
import { sharedStreamCache } from '../services/streamCache.js';
import {
  handleAssetProxy,
  handleChannelPlaylistProxy,
} from '../services/streamProxy.js';
import { SsrfError } from '../utils/ssrfGuard.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/stream/cache-stats', (_req, res) => {
  res.json(sharedStreamCache.getStats());
});

apiRouter.get('/presence', (_req, res) => {
  res.json(presenceTracker.getSnapshot());
});

apiRouter.get('/presence/stream', (req, res) => {
  const clientId =
    typeof req.query.clientId === 'string' && req.query.clientId.trim()
      ? req.query.clientId.trim().slice(0, 64)
      : `anon-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const channelId =
    typeof req.query.channelId === 'string' && req.query.channelId.trim()
      ? req.query.channelId.trim().slice(0, 64)
      : null;

  presenceTracker.registerClient(clientId, channelId, res);
});

apiRouter.post('/presence/watch', (req, res) => {
  const clientId =
    typeof req.body?.clientId === 'string' && req.body.clientId.trim()
      ? req.body.clientId.trim().slice(0, 64)
      : '';
  if (!clientId) {
    res.status(400).json({ error: 'clientId is required' });
    return;
  }
  const channelId =
    typeof req.body?.channelId === 'string' && req.body.channelId.trim()
      ? req.body.channelId.trim().slice(0, 64)
      : null;

  const snapshot = presenceTracker.updateSessionWatch(clientId, channelId);
  res.json(snapshot);
});

apiRouter.post('/presence/leave', (req, res) => {
  const queryId = typeof req.query.clientId === 'string' ? req.query.clientId.trim() : '';
  const bodyId = typeof req.body?.clientId === 'string' ? req.body.clientId.trim() : '';
  const clientId = (bodyId || queryId).slice(0, 64);
  if (clientId) {
    presenceTracker.removeSession(clientId);
  }
  res.status(204).end();
});

apiRouter.get('/channels', async (req, res) => {
  try {
    const scope = typeof req.query.scope === 'string' ? req.query.scope : 'football';
    const category =
      typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const country =
      typeof req.query.country === 'string' ? req.query.country.trim().toLowerCase() : '';
    const quality =
      typeof req.query.quality === 'string' ? req.query.quality.trim().toUpperCase() : '';
    const sortParam = typeof req.query.sort === 'string' ? req.query.sort : 'availability';
    const sortMode: ChannelSortMode =
      sortParam === 'quality' || sortParam === 'name' ? sortParam : 'availability';
    const hideGeoBlocked = req.query.hideGeoBlocked === 'true';
    const hideNot247 = req.query.hideNot247 === 'true';
    const sourceUrl =
      typeof req.query.sourceUrl === 'string' ? req.query.sourceUrl.trim() : undefined;
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 60) || 60));

    const playlist = await getPlaylist(sourceUrl || undefined);
    // Ensure background availability sweep runs periodically without blocking response
    void ensureFootballSweep(playlist.channels).catch(() => undefined);

    let scoped = playlist.channels;
    if (category && category.toLowerCase() !== 'all') {
      const catLower = category.toLowerCase();
      scoped = scoped.filter((ch) =>
        ch.categories.some((c) => c.toLowerCase() === catLower)
      );
    } else if (scope === 'football') {
      scoped = scoped.filter((ch) => ch.isFootballFocused);
    } else if (scope === 'sports') {
      scoped = scoped.filter((ch) =>
        ch.categories.some((c) => c.toLowerCase() === 'sports')
      );
    }

    const countryFacetsMap = new Map<
      string,
      { code: string; name: string; flag: string; count: number }
    >();
    for (const ch of scoped) {
      if (!ch.countryCode) continue;
      const existing = countryFacetsMap.get(ch.countryCode);
      if (existing) {
        existing.count++;
      } else {
        countryFacetsMap.set(ch.countryCode, {
          code: ch.countryCode,
          name: ch.countryName ?? ch.countryCode.toUpperCase(),
          flag: ch.countryFlag ?? '🌐',
          count: 1,
        });
      }
    }

    let filtered = scoped;
    if (q) {
      filtered = filtered.filter(
        (ch) =>
          ch.cleanName.toLowerCase().includes(q) ||
          ch.name.toLowerCase().includes(q) ||
          (ch.countryName?.toLowerCase().includes(q) ?? false) ||
          ch.tvgId.toLowerCase().includes(q)
      );
    }
    if (country) {
      filtered = filtered.filter((ch) => ch.countryCode === country);
    }
    if (quality) {
      filtered = filtered.filter((ch) => (ch.quality ?? '').toUpperCase() === quality);
    }
    if (hideGeoBlocked) {
      filtered = filtered.filter((ch) => !ch.isGeoBlocked);
    }
    if (hideNot247) {
      filtered = filtered.filter((ch) => !ch.isNot247);
    }

    const sorted = sortChannels(filtered, sortMode);
    const total = sorted.length;
    const start = (page - 1) * limit;
    const paginated = sorted.slice(start, start + limit);

    const body: ChannelsResponse = {
      channels: paginated,
      total,
      page,
      limit,
      categories: playlist.categories,
      countries: [...countryFacetsMap.values()].sort((a, b) => b.count - a.count),
      counts: playlist.counts,
      healthSummary: summarizeHealth(sorted),
      fetchedAt: playlist.fetchedAt,
    };

    res.json(body);
  } catch (err) {
    if (err instanceof SsrfError) {
      res.status(403).json({ error: err.message });
      return;
    }
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to load playlist channels',
    });
  }
});

apiRouter.post('/channels/recheck', async (_req, res) => {
  try {
    const playlist = await getPlaylist();
    void ensureFootballSweep(playlist.channels, true).catch(() => undefined);
    const footballChannels = playlist.channels.filter((c) => c.isFootballFocused);
    res.json({
      ok: true,
      healthSummary: summarizeHealth(footballChannels),
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to start availability sweep',
    });
  }
});

apiRouter.post('/channels/:id/telemetry', async (req, res) => {
  try {
    const channel = await getChannelById(req.params.id);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found' });
      return;
    }
    const ok = Boolean(req.body?.ok);
    const latencyMs =
      typeof req.body?.latencyMs === 'number' && Number.isFinite(req.body.latencyMs)
        ? Math.max(0, Math.min(30000, Math.round(req.body.latencyMs)))
        : null;
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 100) : undefined;

    const health = recordHealthObservation(channel, { online: ok, latencyMs, reason });
    res.json({ ok: true, health });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Telemetry update failed',
    });
  }
});

apiRouter.get('/channels/:id/probe', async (req, res) => {
  try {
    const result = await probeChannelStream(req.params.id);
    if (!result) {
      res.status(404).json({ error: 'Channel not found' });
      return;
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to probe stream',
    });
  }
});

apiRouter.post('/channels/direct', async (req, res) => {
  try {
    const streamUrl =
      typeof req.body?.streamUrl === 'string' ? req.body.streamUrl.trim() : '';
    if (!streamUrl) {
      res.status(400).json({ error: 'Stream URL is required' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name : undefined;
    const rawHeaders = req.body?.headers;
    const headers =
      rawHeaders && typeof rawHeaders === 'object'
        ? {
            referrer:
              typeof rawHeaders.referrer === 'string' ? rawHeaders.referrer : undefined,
            userAgent:
              typeof rawHeaders.userAgent === 'string' ? rawHeaders.userAgent : undefined,
          }
        : undefined;

    const channel = await registerDirectChannel({ streamUrl, name, headers });
    const health = await probeChannelHealth(channel).catch(() => ({
      status: 'offline' as const,
      score: 5,
      latencyMs: null,
      checkedAt: new Date().toISOString(),
      reason: 'Probe failed',
    }));

    res.json({
      channel: { ...channel, health },
      probe: {
        channelId: channel.id,
        online: health.status === 'online' || health.status === 'slow',
        statusCode: null,
        contentType: null,
        latencyMs: health.latencyMs ?? 0,
        checkedAt: health.checkedAt ?? new Date().toISOString(),
        reason: health.reason,
      },
    });
  } catch (err) {
    if (err instanceof SsrfError) {
      res.status(403).json({ error: err.message });
      return;
    }
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to register direct stream URL',
    });
  }
});

apiRouter.post('/sources/preview', async (req, res) => {
  try {
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!url) {
      res.status(400).json({ error: 'Playlist URL is required' });
      return;
    }
    const playlist = await getPlaylist(url);
    if (playlist.channels.length === 0) {
      if (playlist.looksLikeHlsManifest) {
        res.status(422).json({
          isDirectStream: true,
          error:
            'This URL is a single HLS stream (.m3u8), not an #EXTINF channel directory. Switch to "Direct Stream URL" to test or play it.',
        });
        return;
      }
      res.status(422).json({ error: 'No valid HTTP/HTTPS streams found in that M3U playlist' });
      return;
    }
    res.json({
      ok: true,
      url,
      counts: playlist.counts,
      categories: playlist.categories.slice(0, 15),
    });
  } catch (err) {
    if (err instanceof SsrfError) {
      res.status(403).json({ error: err.message });
      return;
    }
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to load custom M3U URL',
    });
  }
});

apiRouter.get('/matches', async (req, res) => {
  try {
    const league =
      typeof req.query.league === 'string' ? req.query.league.trim() : '';
    const status =
      typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
    const forceRefresh = req.query.refresh === 'true';

    const data = await getFootballMatches(forceRefresh);
    let matches = data.matches;
    if (league && league !== 'all') {
      matches = matches.filter((m) => m.leagueCode === league);
    }
    if (status === 'live' || status === 'upcoming' || status === 'finished') {
      matches = matches.filter((m) => m.status === status);
    }

    res.json({
      ...data,
      matches,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to load football fixtures',
    });
  }
});

apiRouter.get('/stream/channel/:channelId/playlist.m3u8', handleChannelPlaylistProxy);
apiRouter.get('/stream/asset', handleAssetProxy);

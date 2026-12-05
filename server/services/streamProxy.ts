import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Request, Response } from 'express';
import type { Channel, ChannelHeaders } from '../../shared/types.js';
import { config } from '../config.js';
import { fetchWithSafeRedirects } from '../utils/httpFetch.js';
import {
  SsrfError,
  signAssetToken,
  verifyAssetToken,
} from '../utils/ssrfGuard.js';
import { recordHealthObservation, recordViewerActivity } from './healthMonitor.js';
import { getChannelById } from './m3uParser.js';
import { buildStreamCacheKey, sharedStreamCache } from './streamCache.js';

export { fetchWithSafeRedirects };

function makeAssetProxyPath(
  resolvedUrl: string,
  headers?: ChannelHeaders,
  channelId?: string
): string {
  const token = signAssetToken(resolvedUrl, headers, config.assetTokenTtlMs, channelId);
  return `/api/stream/asset?token=${encodeURIComponent(token)}`;
}

export function rewriteM3u8Playlist(
  playlistBody: string,
  baseUrl: string,
  headers?: ChannelHeaders,
  channelId?: string
): string {
  const lines = playlistBody.split(/\r?\n/);
  const rewritten: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      rewritten.push(rawLine);
      continue;
    }

    if (trimmed.startsWith('#')) {
      const updatedTag = rawLine.replace(/URI="([^"]+)"/gi, (_match, rawUri: string) => {
        try {
          const abs = new URL(rawUri, baseUrl).toString();
          return `URI="${makeAssetProxyPath(abs, headers, channelId)}"`;
        } catch {
          return `URI="${rawUri}"`;
        }
      });
      rewritten.push(updatedTag);
      continue;
    }

    try {
      const abs = new URL(trimmed, baseUrl).toString();
      rewritten.push(makeAssetProxyPath(abs, headers, channelId));
    } catch {
      rewritten.push(rawLine);
    }
  }

  return rewritten.join('\n');
}

function isM3u8Response(url: string, contentType: string | null, firstChunkText?: string): boolean {
  const ct = (contentType ?? '').toLowerCase();
  if (
    ct.includes('mpegurl') ||
    ct.includes('vnd.apple.mpegurl') ||
    ct.includes('x-mpegurl')
  ) {
    return true;
  }
  const cleanPath = url.split('?')[0].toLowerCase();
  if (cleanPath.endsWith('.m3u8') || cleanPath.endsWith('.m3u')) {
    return true;
  }
  if (firstChunkText && firstChunkText.trimStart().startsWith('#EXTM3U')) {
    return true;
  }
  return false;
}

async function fetchUpstreamAssetForCache(
  upstreamUrl: string,
  headers: ChannelHeaders | undefined,
  channelId?: string,
  channelObj?: Channel
) {
  const start = Date.now();
  const { response: upstreamRes, finalUrl } = await fetchWithSafeRedirects(
    upstreamUrl,
    headers
  );
  const latencyMs = Date.now() - start;

  if (!upstreamRes.ok) {
    await upstreamRes.body?.cancel().catch(() => undefined);
    if (channelObj) {
      recordHealthObservation(channelObj, {
        online: false,
        latencyMs,
        reason: `HTTP ${upstreamRes.status}`,
      });
    }
    return {
      status: upstreamRes.status,
      contentType: 'application/json; charset=utf-8',
      body: Buffer.from(
        JSON.stringify({
          error: `Upstream stream returned HTTP ${upstreamRes.status}`,
          status: upstreamRes.status,
        }),
        'utf8'
      ),
      finalUrl,
      isPlaylist: false,
      ttlMs: 0,
    };
  }

  const contentType = upstreamRes.headers.get('content-type');
  const looksLikePlaylist = isM3u8Response(finalUrl, contentType);

  if (looksLikePlaylist) {
    const bodyText = await upstreamRes.text();
    if (bodyText.trimStart().startsWith('#EXTM3U')) {
      const isMaster = bodyText.includes('#EXT-X-STREAM-INF');
      const rewritten = rewriteM3u8Playlist(bodyText, finalUrl, headers, channelId);
      if (channelObj) {
        recordHealthObservation(channelObj, { online: true, latencyMs });
      }
      return {
        status: 200,
        contentType: 'application/vnd.apple.mpegurl; charset=utf-8',
        body: Buffer.from(rewritten, 'utf8'),
        finalUrl,
        isPlaylist: true,
        ttlMs: isMaster ? 12000 : config.streamPlaylistCacheTtlMs,
      };
    }

    if (channelObj) {
      recordHealthObservation(channelObj, { online: true, latencyMs });
    }
    return {
      status: 200,
      contentType: contentType || 'text/plain; charset=utf-8',
      body: Buffer.from(bodyText, 'utf8'),
      finalUrl,
      isPlaylist: false,
      ttlMs: config.streamPlaylistCacheTtlMs,
    };
  }

  // Binary media segment (.ts, .m4s, .aac, AES key)
  const arrBuf = await upstreamRes.arrayBuffer();
  return {
    status: upstreamRes.status,
    contentType: contentType || 'video/mp2t',
    body: Buffer.from(arrBuf),
    finalUrl,
    isPlaylist: false,
    ttlMs: config.streamSegmentCacheTtlMs,
  };
}

async function sendDirectBypassStream(
  upstreamUrl: string,
  headers: ChannelHeaders | undefined,
  req: Request,
  res: Response
): Promise<void> {
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  const rangeHeader =
    typeof req.headers.range === 'string' ? req.headers.range : undefined;

  const { response: upstreamRes } = await fetchWithSafeRedirects(
    upstreamUrl,
    headers,
    abortController.signal,
    rangeHeader
  );

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-PitchCast-Cache', 'BYPASS');

  if (!upstreamRes.ok) {
    await upstreamRes.body?.cancel().catch(() => undefined);
    res.status(upstreamRes.status).json({
      error: `Upstream stream returned HTTP ${upstreamRes.status}`,
      status: upstreamRes.status,
    });
    return;
  }

  res.status(upstreamRes.status);
  const contentType = upstreamRes.headers.get('content-type');
  res.setHeader('Content-Type', contentType || 'video/mp2t');
  const contentLength = upstreamRes.headers.get('content-length');
  if (contentLength) res.setHeader('Content-Length', contentLength);
  const acceptRanges = upstreamRes.headers.get('accept-ranges');
  if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
  const contentRange = upstreamRes.headers.get('content-range');
  if (contentRange) res.setHeader('Content-Range', contentRange);

  if (!upstreamRes.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(
    upstreamRes.body as unknown as import('node:stream/web').ReadableStream
  );
  try {
    await pipeline(nodeStream, res);
  } catch (err) {
    if (!abortController.signal.aborted && !res.headersSent) {
      throw err;
    }
  }
}

async function sendUpstreamStream(
  upstreamUrl: string,
  headers: ChannelHeaders | undefined,
  req: Request,
  res: Response,
  channelId?: string,
  channelObj?: Channel
): Promise<void> {
  if (typeof req.headers.range === 'string' && req.headers.range.length > 0) {
    await sendDirectBypassStream(upstreamUrl, headers, req, res);
    return;
  }

  const cacheKey = buildStreamCacheKey(upstreamUrl, headers);
  const { asset, cacheStatus } = await sharedStreamCache.getOrFetch(cacheKey, () =>
    fetchUpstreamAssetForCache(upstreamUrl, headers, channelId, channelObj)
  );

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-PitchCast-Cache', cacheStatus);
  res.setHeader('Content-Type', asset.contentType);
  res.setHeader('Content-Length', String(asset.body.byteLength));
  res.status(asset.status).send(asset.body);
}

export async function handleChannelPlaylistProxy(req: Request, res: Response): Promise<void> {
  try {
    const channel = await getChannelById(req.params.channelId);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found in active playlists' });
      return;
    }
    recordViewerActivity(channel.id, req.ip || 'viewer');
    await sendUpstreamStream(
      channel.streamUrl,
      channel.headers,
      req,
      res,
      channel.id,
      channel
    );
  } catch (err) {
    if (res.headersSent) return;
    if (err instanceof SsrfError) {
      res.status(403).json({ error: err.message });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Stream proxy failure';
    res.status(502).json({ error: msg });
  }
}

export async function handleAssetProxy(req: Request, res: Response): Promise<void> {
  try {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    if (!token) {
      res.status(400).json({ error: 'Missing stream asset token' });
      return;
    }
    const payload = verifyAssetToken(token);
    if (payload.cid) {
      recordViewerActivity(payload.cid, req.ip || 'viewer');
    }
    await sendUpstreamStream(payload.u, payload.h, req, res, payload.cid);
  } catch (err) {
    if (res.headersSent) return;
    if (err instanceof SsrfError) {
      res.status(403).json({ error: err.message });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Asset proxy failure';
    res.status(502).json({ error: msg });
  }
}

import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Request, Response } from 'express';
import type { ChannelHeaders } from '../../shared/types.js';
import { config } from '../config.js';
import { getChannelById } from './m3uParser.js';
import {
  SsrfError,
  assertSafeUrl,
  signAssetToken,
  verifyAssetToken,
} from '../utils/ssrfGuard.js';

function buildUpstreamHeaders(
  customHeaders?: ChannelHeaders,
  clientRange?: string
): Record<string, string> {
  const out: Record<string, string> = {
    'User-Agent':
      customHeaders?.userAgent ||
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept: '*/*',
  };
  if (customHeaders?.referrer) {
    out['Referer'] = customHeaders.referrer;
    try {
      out['Origin'] = new URL(customHeaders.referrer).origin;
    } catch {
      // ignore malformed referrer origin
    }
  }
  if (clientRange) {
    out['Range'] = clientRange;
  }
  return out;
}

export async function fetchWithSafeRedirects(
  targetUrl: string,
  customHeaders?: ChannelHeaders,
  signal?: AbortSignal,
  clientRange?: string
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = targetUrl;
  const maxRedirects = 5;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafeUrl(currentUrl);

    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), config.upstreamTimeoutMs);
    const onParentAbort = () => timeoutController.abort();
    signal?.addEventListener('abort', onParentAbort, { once: true });

    let res: globalThis.Response;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        headers: buildUpstreamHeaders(customHeaders, clientRange),
        redirect: 'manual',
        signal: timeoutController.signal,
      });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onParentAbort);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      await res.body?.cancel().catch(() => undefined);
      if (!location) {
        return { response: res, finalUrl: currentUrl };
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  throw new Error('Too many redirects from upstream stream');
}

function makeAssetProxyPath(resolvedUrl: string, headers?: ChannelHeaders): string {
  const token = signAssetToken(resolvedUrl, headers);
  return `/api/stream/asset?token=${encodeURIComponent(token)}`;
}

export function rewriteM3u8Playlist(
  playlistBody: string,
  baseUrl: string,
  headers?: ChannelHeaders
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
      // Rewrite URI="..." inside #EXT-X-KEY, #EXT-X-MAP, #EXT-X-MEDIA, #EXT-X-I-FRAME-STREAM-INF, etc.
      const updatedTag = rawLine.replace(/URI="([^"]+)"/gi, (_match, rawUri: string) => {
        try {
          const abs = new URL(rawUri, baseUrl).toString();
          return `URI="${makeAssetProxyPath(abs, headers)}"`;
        } catch {
          return `URI="${rawUri}"`;
        }
      });
      rewritten.push(updatedTag);
      continue;
    }

    // Stream segment or child playlist URI line
    try {
      const abs = new URL(trimmed, baseUrl).toString();
      rewritten.push(makeAssetProxyPath(abs, headers));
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

async function sendUpstreamStream(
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

  const { response: upstreamRes, finalUrl } = await fetchWithSafeRedirects(
    upstreamUrl,
    headers,
    abortController.signal,
    rangeHeader
  );

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (!upstreamRes.ok) {
    await upstreamRes.body?.cancel().catch(() => undefined);
    res.status(upstreamRes.status).json({
      error: `Upstream stream returned HTTP ${upstreamRes.status}`,
      status: upstreamRes.status,
    });
    return;
  }

  const contentType = upstreamRes.headers.get('content-type');
  const looksLikePlaylist = isM3u8Response(finalUrl, contentType);

  if (looksLikePlaylist) {
    const bodyText = await upstreamRes.text();
    if (bodyText.trimStart().startsWith('#EXTM3U')) {
      const rewritten = rewriteM3u8Playlist(bodyText, finalUrl, headers);
      res.status(200);
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.send(rewritten);
      return;
    }
    res.status(200);
    if (contentType) res.setHeader('Content-Type', contentType);
    res.send(bodyText);
    return;
  }

  res.status(upstreamRes.status);
  if (contentType) {
    res.setHeader('Content-Type', contentType);
  } else {
    res.setHeader('Content-Type', 'video/mp2t');
  }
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

export async function handleChannelPlaylistProxy(req: Request, res: Response): Promise<void> {
  try {
    const channel = await getChannelById(req.params.channelId);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found in active playlists' });
      return;
    }
    await sendUpstreamStream(channel.streamUrl, channel.headers, req, res);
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
    await sendUpstreamStream(payload.u, payload.h, req, res);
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

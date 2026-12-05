import type { ChannelHeaders } from '../../shared/types.js';
import { config } from '../config.js';
import { assertSafeUrl } from './ssrfGuard.js';

export function buildUpstreamHeaders(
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
  clientRange?: string,
  timeoutMs: number = config.upstreamTimeoutMs
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = targetUrl;
  const maxRedirects = 5;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafeUrl(currentUrl);

    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), timeoutMs);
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

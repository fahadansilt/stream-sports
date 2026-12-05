import type { ProbeResult } from '../../shared/types.js';
import { getChannelById } from './m3uParser.js';
import { fetchWithSafeRedirects } from './streamProxy.js';

const probeCache = new Map<string, { result: ProbeResult; expiresAt: number }>();
const PROBE_TTL_MS = 10 * 60 * 1000;

export async function probeChannelStream(channelId: string): Promise<ProbeResult | null> {
  const existing = probeCache.get(channelId);
  if (existing && existing.expiresAt > Date.now()) {
    return existing.result;
  }

  const channel = await getChannelById(channelId);
  if (!channel) return null;

  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  let result: ProbeResult;
  try {
    const { response } = await fetchWithSafeRedirects(
      channel.streamUrl,
      channel.headers,
      controller.signal
    );
    const latencyMs = Date.now() - start;
    const contentType = response.headers.get('content-type');
    await response.body?.cancel().catch(() => undefined);

    result = {
      channelId,
      online: response.ok,
      statusCode: response.status,
      contentType,
      latencyMs,
      checkedAt: new Date().toISOString(),
      reason: response.ok ? undefined : `HTTP ${response.status}`,
    };
  } catch (err) {
    result = {
      channelId,
      online: false,
      statusCode: null,
      contentType: null,
      latencyMs: Date.now() - start,
      checkedAt: new Date().toISOString(),
      reason: err instanceof Error ? err.message : 'Connection failed',
    };
  } finally {
    clearTimeout(timer);
  }

  if (probeCache.size > 1000) {
    const oldest = probeCache.keys().next().value;
    if (oldest) probeCache.delete(oldest);
  }
  probeCache.set(channelId, { result, expiresAt: Date.now() + PROBE_TTL_MS });
  return result;
}

import type { ProbeResult } from '../../shared/types.js';
import { getChannelHealth, probeChannelHealth } from './healthMonitor.js';
import { getChannelById } from './m3uParser.js';

const PROBE_FRESH_MS = 3 * 60 * 1000;

export async function probeChannelStream(channelId: string): Promise<ProbeResult | null> {
  const channel = await getChannelById(channelId);
  if (!channel) return null;

  const existing = getChannelHealth(channel);
  if (
    existing.checkedAt &&
    Date.now() - new Date(existing.checkedAt).getTime() < PROBE_FRESH_MS
  ) {
    return {
      channelId,
      online: existing.status === 'online' || existing.status === 'slow',
      statusCode: existing.status === 'offline' ? null : 200,
      contentType: null,
      latencyMs: existing.latencyMs ?? 0,
      checkedAt: existing.checkedAt,
      reason: existing.reason,
    };
  }

  const checked = await probeChannelHealth(channel);
  return {
    channelId,
    online: checked.status === 'online' || checked.status === 'slow',
    statusCode: checked.status === 'offline' ? null : 200,
    contentType: null,
    latencyMs: checked.latencyMs ?? 0,
    checkedAt: checked.checkedAt ?? new Date().toISOString(),
    reason: checked.reason,
  };
}

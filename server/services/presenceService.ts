import type { Response } from 'express';
import type { PresenceSnapshot } from '../../shared/types.js';
import {
  onHealthRevisionChange,
  registerPresenceViewerProvider,
} from './healthMonitor.js';

interface SessionState {
  channelId: string | null;
  lastSeenAt: number;
}

interface SseClient {
  sessionId: string;
  res: Response;
}

const SESSION_TTL_MS = 25000;
const HEARTBEAT_MS = 10000;

export class PresenceTracker {
  private readonly sessions = new Map<string, SessionState>();
  private readonly sseClients = new Set<SseClient>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.heartbeatTimer = setInterval(() => {
      const pruned = this.pruneStaleSessions();
      if (pruned) {
        this.broadcast();
      }
      for (const client of this.sseClients) {
        try {
          client.res.write(': ping\n\n');
        } catch {
          this.sseClients.delete(client);
        }
      }
    }, HEARTBEAT_MS);
    this.heartbeatTimer.unref?.();
  }

  private pruneStaleSessions(now = Date.now()): boolean {
    let changed = false;
    const connectedIds = new Set<string>();
    for (const c of this.sseClients) {
      connectedIds.add(c.sessionId);
    }
    for (const [id, st] of this.sessions.entries()) {
      if (!connectedIds.has(id) && now - st.lastSeenAt > SESSION_TTL_MS) {
        this.sessions.delete(id);
        changed = true;
      }
    }
    return changed;
  }

  getSnapshot(): PresenceSnapshot {
    this.pruneStaleSessions();
    const byChannel: Record<string, number> = {};
    let totalWatching = 0;

    for (const st of this.sessions.values()) {
      if (st.channelId) {
        totalWatching++;
        byChannel[st.channelId] = (byChannel[st.channelId] ?? 0) + 1;
      }
    }

    return {
      totalUsers: this.sessions.size,
      totalWatching,
      byChannel,
      updatedAt: new Date().toISOString(),
    };
  }

  getChannelViewerCount(channelId: string): number {
    this.pruneStaleSessions();
    let count = 0;
    for (const st of this.sessions.values()) {
      if (st.channelId === channelId) count++;
    }
    return count;
  }

  private broadcastEvent(eventName: string, data: unknown): void {
    if (this.sseClients.size === 0) return;
    const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.sseClients) {
      try {
        client.res.write(payload);
      } catch {
        this.sseClients.delete(client);
      }
    }
  }

  broadcast(): void {
    if (this.sseClients.size === 0) return;
    this.broadcastEvent('presence', this.getSnapshot());
  }

  broadcastCatalogRefresh(revision: number): void {
    this.broadcastEvent('catalog-refresh', { revision });
  }

  registerClient(sessionId: string, channelId: string | null, res: Response): void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const prev = this.sessions.get(sessionId);
    const cleanChannelId = channelId?.trim() || prev?.channelId || null;
    this.sessions.set(sessionId, {
      channelId: cleanChannelId,
      lastSeenAt: Date.now(),
    });

    const entry: SseClient = { sessionId, res };
    this.sseClients.add(entry);

    this.broadcast();

    res.on('close', () => {
      this.sseClients.delete(entry);
      const stillConnected = [...this.sseClients].some(
        (c) => c.sessionId === sessionId
      );
      if (!stillConnected) {
        this.sessions.delete(sessionId);
      }
      this.broadcast();
    });
  }

  updateSessionWatch(sessionId: string, channelId: string | null): PresenceSnapshot {
    const cleanChannelId = channelId?.trim() || null;
    const prev = this.sessions.get(sessionId);
    const changed = !prev || prev.channelId !== cleanChannelId;
    this.sessions.set(sessionId, {
      channelId: cleanChannelId,
      lastSeenAt: Date.now(),
    });
    if (changed) {
      this.broadcast();
    }
    return this.getSnapshot();
  }

  removeSession(sessionId: string): void {
    const existed = this.sessions.delete(sessionId);
    if (existed) this.broadcast();
  }

  resetForTest(): void {
    this.sessions.clear();
    this.sseClients.clear();
  }
}

export const presenceTracker = new PresenceTracker();
registerPresenceViewerProvider((channelId) =>
  presenceTracker.getChannelViewerCount(channelId)
);
onHealthRevisionChange((revision) => {
  presenceTracker.broadcastCatalogRefresh(revision);
});

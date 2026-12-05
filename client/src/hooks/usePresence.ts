import { useCallback, useEffect, useRef, useState } from 'react';
import type { PresenceSnapshot } from '../types';

function createUniqueTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const EMPTY_PRESENCE: PresenceSnapshot = {
  totalUsers: 1,
  totalWatching: 0,
  byChannel: {},
  updatedAt: '',
};

export function usePresence(
  activeChannelId: string | null,
  onCatalogRefresh?: () => void
) {
  const [presence, setPresence] = useState<PresenceSnapshot>(EMPTY_PRESENCE);
  // Always generate a fresh ID per tab instance (safe even when tabs are duplicated)
  const clientIdRef = useRef<string | null>(null);
  if (!clientIdRef.current) {
    clientIdRef.current = createUniqueTabId();
  }
  const latestChannelIdRef = useRef<string | null>(activeChannelId);
  latestChannelIdRef.current = activeChannelId;
  const onCatalogRefreshRef = useRef(onCatalogRefresh);
  onCatalogRefreshRef.current = onCatalogRefresh;

  const syncWatchHeartbeat = useCallback(async (channelId: string | null) => {
    const clientId = clientIdRef.current;
    if (!clientId) return;
    try {
      const res = await fetch('/api/presence/watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, channelId }),
      });
      if (res.ok) {
        const data = (await res.json()) as PresenceSnapshot;
        if (typeof data.totalUsers === 'number') {
          setPresence(data);
        }
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    const clientId = clientIdRef.current!;
    const params = new URLSearchParams({ clientId });
    if (latestChannelIdRef.current) {
      params.set('channelId', latestChannelIdRef.current);
    }

    const es = new EventSource(`/api/presence/stream?${params.toString()}`);
    const onPresence = (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as PresenceSnapshot;
        if (typeof parsed.totalUsers === 'number') {
          setPresence(parsed);
        }
      } catch {
        // ignore malformed frames
      }
    };
    es.addEventListener('presence', onPresence);

    const onCatalog = () => {
      onCatalogRefreshRef.current?.();
    };
    es.addEventListener('catalog-refresh', onCatalog);

    // Fallback heartbeat every 5s so proxies/mobile browsers always stay in sync even if SSE stalls
    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void syncWatchHeartbeat(latestChannelIdRef.current);
      }
    }, 5000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncWatchHeartbeat(latestChannelIdRef.current);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onPageHide = () => {
      const url = `/api/presence/leave?clientId=${encodeURIComponent(clientId)}`;
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon(url, '');
      }
    };
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      es.removeEventListener('presence', onPresence);
      es.removeEventListener('catalog-refresh', onCatalog);
      es.close();
    };
  }, [syncWatchHeartbeat]);

  useEffect(() => {
    void syncWatchHeartbeat(activeChannelId);
  }, [activeChannelId, syncWatchHeartbeat]);

  return presence;
}

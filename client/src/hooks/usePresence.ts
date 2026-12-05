import { useEffect, useRef, useState } from 'react';
import type { PresenceSnapshot } from '../types';

const TAB_ID_KEY = 'pitchcast_tab_id_v1';

function getTabClientId(): string {
  try {
    const existing = sessionStorage.getItem(TAB_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(TAB_ID_KEY, generated);
    return generated;
  } catch {
    return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

const EMPTY_PRESENCE: PresenceSnapshot = {
  totalUsers: 1,
  totalWatching: 0,
  byChannel: {},
  updatedAt: '',
};

export function usePresence(activeChannelId: string | null) {
  const [presence, setPresence] = useState<PresenceSnapshot>(EMPTY_PRESENCE);
  const clientIdRef = useRef<string | null>(null);
  if (!clientIdRef.current) {
    clientIdRef.current = getTabClientId();
  }
  const latestChannelIdRef = useRef<string | null>(activeChannelId);
  latestChannelIdRef.current = activeChannelId;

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
        setPresence(parsed);
      } catch {
        // ignore malformed frames
      }
    };
    es.addEventListener('presence', onPresence);

    return () => {
      es.removeEventListener('presence', onPresence);
      es.close();
    };
  }, []);

  useEffect(() => {
    const clientId = clientIdRef.current;
    if (!clientId) return;
    void fetch('/api/presence/watch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, channelId: activeChannelId }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PresenceSnapshot | null) => {
        if (data && typeof data.totalUsers === 'number') {
          setPresence(data);
        }
      })
      .catch(() => undefined);
  }, [activeChannelId]);

  return presence;
}

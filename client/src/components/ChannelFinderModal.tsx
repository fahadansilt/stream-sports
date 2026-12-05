import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Globe2,
  Play,
  Radio,
  ShieldAlert,
  Tv,
  X,
} from 'lucide-react';
import type { Channel, FootballMatch, PresenceSnapshot, ProbeResult } from '../types';
import { ChannelLogo } from './PitchDecoration';

interface ChannelFinderModalProps {
  match: FootballMatch | null;
  onClose: () => void;
  onPlayChannel: (channel: Channel, matchContext?: FootballMatch) => void;
  presence?: PresenceSnapshot;
}

export const ChannelFinderModal: React.FC<ChannelFinderModalProps> = ({
  match,
  onClose,
  onPlayChannel,
  presence,
}) => {
  const [probes, setProbes] = useState<Record<string, ProbeResult | 'loading'>>({});

  if (!match) return null;

  const feedTelecasters = match.telecasters.filter((t) => t.type === 'feed');
  const guideTelecasters = match.telecasters.filter((t) => t.type === 'league-guide');
  const activeGuideTelecasters = guideTelecasters.filter((t) => t.matchedChannels.length > 0);
  const unavailableGuideTelecasters = guideTelecasters.filter(
    (t) => t.matchedChannels.length === 0
  );

  const handleProbe = async (channelId: string) => {
    setProbes((prev) => ({ ...prev, [channelId]: 'loading' }));
    try {
      const res = await fetch(`/api/channels/${encodeURIComponent(channelId)}/probe`);
      const data = (await res.json()) as ProbeResult;
      setProbes((prev) => ({ ...prev, [channelId]: data }));
    } catch {
      setProbes((prev) => ({
        ...prev,
        [channelId]: {
          channelId,
          online: false,
          statusCode: null,
          contentType: null,
          latencyMs: 0,
          checkedAt: new Date().toISOString(),
          reason: 'Request failed',
        },
      }));
    }
  };

  const renderChannelRow = (ch: Channel) => {
    const probe = probes[ch.id];
    const viewers = Math.max(
      ch.health?.activeViewers ?? 0,
      presence?.byChannel[ch.id] ?? 0
    );
    return (
      <div
        key={ch.id}
        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 transition hover:border-[var(--border-strong)]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <ChannelLogo src={ch.logo} name={ch.cleanName} sizeClass="h-8 w-8" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {ch.cleanName}
              </span>
              {ch.countryFlag && <span className="text-xs">{ch.countryFlag}</span>}
              {ch.quality && (
                <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[var(--text-secondary)]">
                  {ch.quality}
                </span>
              )}
              {ch.isGeoBlocked && (
                <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-gold)]">
                  Geo-blocked
                </span>
              )}
              {viewers >= 1 && (
                <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-emerald-500">
                  {viewers} live
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {ch.countryName ?? 'International'} •{' '}
              {ch.isHttpStream ? 'HTTP via Server Proxy' : 'HTTPS Stream'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {probe === 'loading' ? (
            <span className="text-[11px] text-[var(--text-muted)]">Checking...</span>
          ) : probe ? (
            <span
              className={`inline-flex items-center gap-1 font-mono-num text-[11px] font-medium ${
                probe.online ? 'text-emerald-500' : 'text-[var(--accent-live)]'
              }`}
            >
              {probe.online ? (
                <>
                  <CheckCircle2 className="h-3 w-3" />
                  {probe.latencyMs}ms
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3 w-3" />
                  {probe.reason || 'Offline'}
                </>
              )}
            </span>
          ) : ch.health?.status === 'online' ? (
            <button
              type="button"
              onClick={() => handleProbe(ch.id)}
              title="Server verified online — click to re-test"
              className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono-num text-[11px] font-medium text-emerald-500 hover:bg-emerald-500/20"
            >
              <CheckCircle2 className="h-3 w-3" />
              {ch.health.latencyMs ? `${ch.health.latencyMs}ms` : 'Online'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleProbe(ch.id)}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Activity className="h-3 w-3" />
              Test
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onPlayChannel(ch, match);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded bg-[var(--cta-bg)] px-3 py-1.5 text-xs font-bold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
          >
            <Play className="h-3 w-3 fill-current" />
            Watch
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="studio-panel max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-lg shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-5 py-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-live)]">
              <Radio className="h-3.5 w-3.5" />
              <span>{match.leagueName} • Telecasters</span>
            </div>
            <h3 className="mt-0.5 font-broadcast text-xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
              {match.homeTeam.name} vs {match.awayTeam.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Close telecaster modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-5">
          {match.suggestedChannels.length > 0 && (
            <section>
              <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-500">
                <Radio className="h-4 w-4" />
                <span>Recommended Live Match Channels ({match.suggestedChannels.length})</span>
              </div>
              <div className="space-y-2">{match.suggestedChannels.map(renderChannelRow)}</div>
            </section>
          )}

          {feedTelecasters.length > 0 && (
            <section>
              <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <Tv className="h-4 w-4 text-[var(--accent-live)]" />
                <span>Official Match Feed Broadcasters</span>
              </div>
              <div className="space-y-3">
                {feedTelecasters.map((t) => (
                  <div
                    key={t.name}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-broadcast text-base font-bold uppercase text-[var(--text-primary)]">
                        {t.name}
                      </span>
                      {t.region && (
                        <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                          {t.region}
                        </span>
                      )}
                    </div>
                    {t.matchedChannels.length > 0 ? (
                      <div className="space-y-2">{t.matchedChannels.map(renderChannelRow)}</div>
                    ) : (
                      <p className="text-xs text-[var(--text-muted)]">
                        No online stream for &ldquo;{t.name}&rdquo; in active playlist — use recommended or international broadcasters above/below.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <Globe2 className="h-4 w-4" />
              <span>Available International Competition Broadcasters</span>
            </div>
            {activeGuideTelecasters.length > 0 ? (
              <div className="space-y-3">
                {activeGuideTelecasters.map((t) => (
                  <div
                    key={t.name}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-broadcast text-base font-bold uppercase text-[var(--text-primary)]">
                        {t.name}
                      </span>
                      {t.region && (
                        <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                          {t.region}
                        </span>
                      )}
                    </div>
                    <div className="space-y-2">{t.matchedChannels.map(renderChannelRow)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-xs text-[var(--text-muted)]">
                No regional broadcaster stream verified online in current playlist.
              </p>
            )}

            {unavailableGuideTelecasters.length > 0 && (
              <div className="mt-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Other Official Rightsholders (offline / not in M3U):{' '}
                </span>
                {unavailableGuideTelecasters
                  .map((t) => (t.region ? `${t.name} (${t.region})` : t.name))
                  .join(' • ')}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

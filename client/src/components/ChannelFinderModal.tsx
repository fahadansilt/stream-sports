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
import type { Channel, FootballMatch, ProbeResult } from '../types';
import { ChannelLogo } from './PitchDecoration';

interface ChannelFinderModalProps {
  match: FootballMatch | null;
  onClose: () => void;
  onPlayChannel: (channel: Channel, matchContext?: FootballMatch) => void;
}

export const ChannelFinderModal: React.FC<ChannelFinderModalProps> = ({
  match,
  onClose,
  onPlayChannel,
}) => {
  const [probes, setProbes] = useState<Record<string, ProbeResult | 'loading'>>({});

  if (!match) return null;

  const feedTelecasters = match.telecasters.filter((t) => t.type === 'feed');
  const guideTelecasters = match.telecasters.filter((t) => t.type === 'league-guide');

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
    return (
      <div
        key={ch.id}
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0A1117] px-3 py-2.5 transition hover:border-emerald-400/40"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <ChannelLogo src={ch.logo} sizeClass="h-8 w-8" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-white">
                {ch.cleanName}
              </span>
              {ch.countryFlag && <span className="text-xs">{ch.countryFlag}</span>}
              {ch.quality && (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                  {ch.quality}
                </span>
              )}
              {ch.isGeoBlocked && (
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                  Geo-blocked
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {ch.countryName ?? 'International'} •{' '}
              {ch.isHttpStream ? 'HTTP via Server Proxy' : 'HTTPS Stream'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {probe === 'loading' ? (
            <span className="text-[11px] text-slate-400">Checking...</span>
          ) : probe ? (
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium ${
                probe.online
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              {probe.online ? (
                <>
                  <CheckCircle2 className="h-3 w-3" />
                  Online ({probe.latencyMs}ms)
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3 w-3" />
                  {probe.reason || 'Offline'}
                </>
              )}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => handleProbe(ch.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Watch
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-emerald-500/25 bg-[#091016] shadow-2xl">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#091016]/95 px-5 py-4 backdrop-blur">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Radio className="h-3.5 w-3.5" />
              <span>{match.leagueName} • Match Telecasters</span>
            </div>
            <h3 className="mt-0.5 font-display text-lg font-bold text-white">
              {match.homeTeam.name} vs {match.awayTeam.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white"
            aria-label="Close telecaster modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-5">
          {/* Official Feed Telecasters */}
          <section>
            <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Tv className="h-4 w-4 text-emerald-400" />
              <span>Official Live Feed Telecasters</span>
            </div>
            {feedTelecasters.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-slate-400">
                No match-specific feed telecaster was listed in the live fixture API yet. Check the regional competition broadcasters and matched IPTV channels below.
              </p>
            ) : (
              <div className="space-y-3">
                {feedTelecasters.map((t) => (
                  <div
                    key={t.name}
                    className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-white">
                        {t.name}
                      </span>
                      {t.region && (
                        <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                          {t.region}
                        </span>
                      )}
                    </div>
                    {t.matchedChannels.length > 0 ? (
                      <div className="space-y-2">
                        {t.matchedChannels.map(renderChannelRow)}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        No direct stream named &ldquo;{t.name}&rdquo; in the current M3U playlist — try the regional league broadcasters below.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Regional League Broadcasters */}
          <section>
            <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Globe2 className="h-4 w-4 text-cyan-400" />
              <span>Global League Broadcasters &amp; Matched IPTV Channels</span>
            </div>
            <div className="space-y-3">
              {guideTelecasters.map((t) => (
                <div
                  key={t.name}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-3"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-slate-100">
                      {t.name}
                    </span>
                    {t.region && (
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                        {t.region}
                      </span>
                    )}
                  </div>
                  {t.matchedChannels.length > 0 ? (
                    <div className="space-y-2">
                      {t.matchedChannels.map(renderChannelRow)}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No matching channel currently available in active M3U playlist.
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Suggested Playlist Streams Fallback */}
          {match.suggestedChannels.length > 0 && (
            <section>
              <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Radio className="h-4 w-4 text-amber-400" />
                <span>Recommended Football Streams in Playlist</span>
              </div>
              <div className="space-y-2">
                {match.suggestedChannels.map(renderChannelRow)}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

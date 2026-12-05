import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  Play,
  Radio,
  RefreshCw,
  Trophy,
  Tv,
} from 'lucide-react';
import type { Channel, FootballMatch, MatchesResponse } from '../types';
import { FootballCrestIcon, PitchLineOverlay } from './PitchDecoration';

interface MatchCenterProps {
  matchesData: MatchesResponse | null;
  loading: boolean;
  error: string | null;
  selectedStatus: 'all' | 'live' | 'upcoming' | 'finished';
  onStatusChange: (status: 'all' | 'live' | 'upcoming' | 'finished') => void;
  selectedLeague: string;
  onLeagueChange: (leagueCode: string) => void;
  onRefresh: () => void;
  onPlayChannel: (channel: Channel, matchContext?: FootballMatch) => void;
  onOpenTelecasters: (match: FootballMatch) => void;
}

function formatCountdown(targetIso: string, nowMs: number): string {
  const diff = new Date(targetIso).getTime() - nowMs;
  if (diff <= 0) return 'Starting Soon';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hrs)}h ${pad(mins)}m`;
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

function formatLocalKickoff(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Today • ${timeStr}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow • ${timeStr}`;
  return `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} • ${timeStr}`;
}

export const MatchCenter: React.FC<MatchCenterProps> = ({
  matchesData,
  loading,
  error,
  selectedStatus,
  onStatusChange,
  selectedLeague,
  onLeagueChange,
  onRefresh,
  onPlayChannel,
  onOpenTelecasters,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const allMatches = matchesData?.matches ?? [];
  const filteredMatches = allMatches.filter((m) => {
    if (selectedStatus !== 'all' && m.status !== selectedStatus) return false;
    if (selectedLeague !== 'all' && m.leagueCode !== selectedLeague) return false;
    return true;
  });

  const spotlightMatch =
    allMatches.find((m) => m.status === 'live') ??
    allMatches.find((m) => m.status === 'upcoming') ??
    allMatches[0] ??
    null;

  return (
    <section
      id="match-center"
      className="mx-auto max-w-[1440px] scroll-mt-20 space-y-5 px-4 pt-7 sm:px-6"
    >
      {/* Section Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-400">
            <Trophy className="h-3.5 w-3.5" />
            <span>Football Matchday Center</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Live &amp; Upcoming Football Fixtures
          </h1>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-400/40 hover:text-emerald-300 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Fixtures
        </button>
      </div>

      {/* Spotlight Hero Stadium Card */}
      {spotlightMatch && (
        <div className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-[#0B171D] via-[#091217] to-[#060B0E] p-5 shadow-2xl sm:p-6">
          <PitchLineOverlay className="absolute inset-0 h-full w-full opacity-75" />

          <div className="relative z-10 flex flex-col gap-5">
            {/* Top League & Status Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {spotlightMatch.leagueLogo ? (
                  <img
                    src={spotlightMatch.leagueLogo}
                    alt=""
                    className="h-6 w-6 rounded bg-white/90 p-0.5 object-contain"
                  />
                ) : (
                  <FootballCrestIcon className="h-5 w-5 text-emerald-400" />
                )}
                <span className="font-display text-sm font-bold uppercase tracking-wider text-emerald-300">
                  {spotlightMatch.leagueName}
                </span>
                <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-emerald-200">
                  {spotlightMatch.status === 'live' ? 'Live Spotlight' : 'Featured Kickoff'}
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-300">
                {spotlightMatch.venue && (
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                    {spotlightMatch.venue}
                  </span>
                )}
                {spotlightMatch.status === 'live' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1 font-mono-num text-xs font-extrabold text-slate-950">
                    <span className="h-2 w-2 rounded-full bg-slate-950 animate-live-dot" />
                    LIVE {spotlightMatch.clock || spotlightMatch.statusDetail}
                  </span>
                ) : spotlightMatch.status === 'upcoming' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 font-mono-num text-xs font-bold text-amber-200">
                    <Clock className="h-3.5 w-3.5" />
                    Kickoff in {formatCountdown(spotlightMatch.startTime, nowMs)}
                  </span>
                ) : (
                  <span className="rounded-full bg-white/10 px-3 py-1 font-mono-num text-xs font-bold text-slate-200">
                    {spotlightMatch.statusDetail || 'FT'}
                  </span>
                )}
              </div>
            </div>

            {/* Teams & Scoreboard */}
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-11">
              {/* Home Team */}
              <div className="flex items-center justify-center gap-3 md:col-span-4 md:justify-end">
                <div className="text-center md:text-right">
                  <p className="font-display text-lg font-extrabold text-white sm:text-2xl">
                    {spotlightMatch.homeTeam.name}
                  </p>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Home
                  </span>
                </div>
                {spotlightMatch.homeTeam.logo ? (
                  <img
                    src={spotlightMatch.homeTeam.logo}
                    alt={spotlightMatch.homeTeam.name}
                    className="h-14 w-14 shrink-0 object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.65)] sm:h-16 sm:w-16"
                  />
                ) : (
                  <FootballCrestIcon className="h-12 w-12 text-emerald-400" />
                )}
              </div>

              {/* Center Score / Time */}
              <div className="flex flex-col items-center justify-center md:col-span-3">
                {spotlightMatch.status === 'upcoming' ? (
                  <div className="rounded-2xl border border-white/15 bg-[#060B0E]/85 px-5 py-2.5 text-center backdrop-blur">
                    <span className="font-display text-xl font-extrabold tracking-widest text-emerald-400">
                      VS
                    </span>
                    <p className="mt-0.5 font-mono-num text-xs font-semibold text-slate-200">
                      {formatLocalKickoff(spotlightMatch.startTime)}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-emerald-400/30 bg-[#060B0E]/90 px-6 py-2.5 text-center backdrop-blur">
                    <div className="font-mono-num text-3xl font-extrabold tracking-wider text-white sm:text-4xl">
                      {spotlightMatch.homeTeam.score}{' '}
                      <span className="text-emerald-400">:</span>{' '}
                      {spotlightMatch.awayTeam.score}
                    </div>
                    <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                      {spotlightMatch.statusDetail}
                    </p>
                  </div>
                )}
              </div>

              {/* Away Team */}
              <div className="flex items-center justify-center gap-3 md:col-span-4 md:justify-start">
                {spotlightMatch.awayTeam.logo ? (
                  <img
                    src={spotlightMatch.awayTeam.logo}
                    alt={spotlightMatch.awayTeam.name}
                    className="h-14 w-14 shrink-0 object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.65)] sm:h-16 sm:w-16"
                  />
                ) : (
                  <FootballCrestIcon className="h-12 w-12 text-cyan-400" />
                )}
                <div className="text-center md:text-left">
                  <p className="font-display text-lg font-extrabold text-white sm:text-2xl">
                    {spotlightMatch.awayTeam.name}
                  </p>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Away
                  </span>
                </div>
              </div>
            </div>

            {/* Spotlight Telecasters Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#060B0E]/80 px-4 py-3 backdrop-blur">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Tv className="h-3.5 w-3.5 text-emerald-400" />
                  Telecasters:
                </span>
                {spotlightMatch.telecasters
                  .filter((t) => t.type === 'feed')
                  .slice(0, 4)
                  .map((t) => (
                    <span
                      key={t.name}
                      className="rounded-md border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-xs font-semibold text-cyan-200"
                    >
                      {t.name}
                    </span>
                  ))}
                {spotlightMatch.telecasters.filter((t) => t.type === 'feed').length ===
                  0 && (
                  <span className="text-xs text-slate-400">
                    {spotlightMatch.telecasters
                      .slice(0, 4)
                      .map((t) => t.name)
                      .join(' • ')}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {spotlightMatch.suggestedChannels.slice(0, 3).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onPlayChannel(ch, spotlightMatch)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    {ch.cleanName}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onOpenTelecasters(spotlightMatch)}
                  className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-400/40 hover:text-white"
                >
                  All Telecasters
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar: Status + Leagues */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `All (${allMatches.length})` },
            {
              id: 'live',
              label: `Live Now (${matchesData?.counts.live ?? 0})`,
              live: true,
            },
            {
              id: 'upcoming',
              label: `Upcoming (${matchesData?.counts.upcoming ?? 0})`,
            },
            {
              id: 'finished',
              label: `Recent Results (${matchesData?.counts.finished ?? 0})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                onStatusChange(tab.id as 'all' | 'live' | 'upcoming' | 'finished')
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                selectedStatus === tab.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-white/10 bg-[#0B1319] text-slate-300 hover:border-emerald-400/35 hover:text-white'
              }`}
            >
              {tab.live && (matchesData?.counts.live ?? 0) > 0 && (
                <span
                  className={`h-2 w-2 rounded-full animate-live-dot ${
                    selectedStatus === tab.id ? 'bg-slate-950' : 'bg-emerald-400'
                  }`}
                />
              )}
              {tab.label}
            </button>
          ))}
        </div>

        {/* League Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => onLeagueChange('all')}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              selectedLeague === 'all'
                ? 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                : 'border border-white/10 bg-[#0B1319] text-slate-400 hover:text-white'
            }`}
          >
            All Leagues
          </button>
          {(matchesData?.leagues ?? []).map((lg) => (
            <button
              key={lg.code}
              type="button"
              onClick={() => onLeagueChange(lg.code)}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                selectedLeague === lg.code
                  ? 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                  : 'border border-white/10 bg-[#0B1319] text-slate-400 hover:text-white'
              }`}
            >
              {lg.name} ({lg.count})
            </button>
          ))}
        </div>
      </div>

      {/* Matches Grid */}
      {error && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          {error}
        </div>
      )}

      {loading && allMatches.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
            />
          ))}
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#091016] p-8 text-center">
          <Calendar className="mx-auto h-8 w-8 text-slate-500" />
          <p className="mt-2 font-display text-base font-bold text-slate-200">
            No fixtures match the current filter
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Try switching to &ldquo;All&rdquo; or selecting another football competition.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredMatches.slice(0, 18).map((match) => {
            const feedTelecasters = match.telecasters.filter((t) => t.type === 'feed');
            const displayTelecasters =
              feedTelecasters.length > 0
                ? feedTelecasters
                : match.telecasters.slice(0, 4);

            return (
              <article
                key={match.id}
                className={`pitch-card flex flex-col justify-between rounded-2xl p-4 transition ${
                  match.status === 'live'
                    ? 'border-emerald-400/40 shadow-[0_0_24px_rgba(16,185,129,0.12)]'
                    : ''
                }`}
              >
                <div>
                  {/* Card Top: League + Match Status */}
                  <div className="flex items-center justify-between gap-2 border-b border-white/5 pb-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      {match.leagueLogo ? (
                        <img
                          src={match.leagueLogo}
                          alt=""
                          className="h-4 w-4 rounded bg-white/90 p-0.5 object-contain"
                        />
                      ) : (
                        <FootballCrestIcon className="h-4 w-4 text-emerald-400" />
                      )}
                      <span className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-300">
                        {match.leagueName}
                      </span>
                    </div>

                    {match.status === 'live' ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 font-mono-num text-[11px] font-extrabold text-slate-950">
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-950 animate-live-dot" />
                        LIVE {match.clock || match.statusDetail}
                      </span>
                    ) : match.status === 'upcoming' ? (
                      <span className="shrink-0 font-mono-num text-[11px] font-semibold text-amber-300">
                        {formatLocalKickoff(match.startTime)}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 font-mono-num text-[11px] font-bold text-slate-300">
                        {match.statusDetail || 'FT'}
                      </span>
                    )}
                  </div>

                  {/* Teams & Scoreboard */}
                  <div className="my-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {match.homeTeam.logo ? (
                          <img
                            src={match.homeTeam.logo}
                            alt=""
                            className="h-7 w-7 shrink-0 object-contain"
                          />
                        ) : (
                          <FootballCrestIcon className="h-6 w-6 text-emerald-400" />
                        )}
                        <span className="truncate font-display text-sm font-bold text-white">
                          {match.homeTeam.name}
                        </span>
                      </div>
                      <span className="font-mono-num text-base font-extrabold text-white">
                        {match.status === 'upcoming' ? '–' : match.homeTeam.score}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {match.awayTeam.logo ? (
                          <img
                            src={match.awayTeam.logo}
                            alt=""
                            className="h-7 w-7 shrink-0 object-contain"
                          />
                        ) : (
                          <FootballCrestIcon className="h-6 w-6 text-cyan-400" />
                        )}
                        <span className="truncate font-display text-sm font-bold text-white">
                          {match.awayTeam.name}
                        </span>
                      </div>
                      <span className="font-mono-num text-base font-extrabold text-white">
                        {match.status === 'upcoming' ? '–' : match.awayTeam.score}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Telecasters & Playable IPTV Matches */}
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Radio className="h-3 w-3 text-emerald-400" />
                      {match.status === 'live'
                        ? 'Live Telecasters'
                        : 'TV Telecasters'}
                    </span>
                    {match.venue && (
                      <span className="max-w-[55%] truncate text-[10px] text-slate-500">
                        {match.venue}
                      </span>
                    )}
                  </div>

                  {/* Official broadcaster chips */}
                  <div className="flex flex-wrap gap-1">
                    {displayTelecasters.slice(0, 4).map((t) => (
                      <span
                        key={t.name}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          t.type === 'feed'
                            ? 'border border-cyan-400/30 bg-cyan-500/10 text-cyan-200'
                            : 'border border-white/10 bg-white/5 text-slate-300'
                        }`}
                      >
                        {t.name}
                      </span>
                    ))}
                  </div>

                  {/* Watchable matched IPTV streams */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                    <div className="flex flex-wrap gap-1">
                      {match.suggestedChannels.slice(0, 2).map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => onPlayChannel(ch, match)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
                        >
                          <Play className="h-2.5 w-2.5 fill-current" />
                          {ch.cleanName}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenTelecasters(match)}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-400/40 hover:text-emerald-300"
                    >
                      All Channels
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

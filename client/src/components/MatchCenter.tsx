import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronRight, MapPin, Play, RefreshCw, Tv } from 'lucide-react';
import type { Channel, FootballMatch, MatchesResponse, PresenceSnapshot } from '../types';
import { normalizeTeamColor } from './PitchDecoration';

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
  presence: PresenceSnapshot;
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

function formatLocalKickoff(iso: string): { dayLabel: string; timeStr: string } {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return { dayLabel: 'Today', timeStr };
  if (d.toDateString() === tomorrow.toDateString()) return { dayLabel: 'Tomorrow', timeStr };
  return {
    dayLabel: d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
    timeStr,
  };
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
  presence,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const allMatches = matchesData?.matches ?? [];
  const filteredMatches = useMemo(
    () =>
      allMatches.filter((m) => {
        if (selectedStatus !== 'all' && m.status !== selectedStatus) return false;
        if (selectedLeague !== 'all' && m.leagueCode !== selectedLeague) return false;
        return true;
      }),
    [allMatches, selectedStatus, selectedLeague]
  );

  // Group fixtures by competition for a crisp Score Centre table layout
  const groupedLeagues = useMemo(() => {
    const groups = new Map<
      string,
      { code: string; name: string; logo: string; items: FootballMatch[] }
    >();
    for (const m of filteredMatches.slice(0, 32)) {
      const existing = groups.get(m.leagueCode);
      if (existing) {
        existing.items.push(m);
      } else {
        groups.set(m.leagueCode, {
          code: m.leagueCode,
          name: m.leagueName,
          logo: m.leagueLogo,
          items: [m],
        });
      }
    }
    return [...groups.values()];
  }, [filteredMatches]);

  const spotlightMatch =
    allMatches.find((m) => m.status === 'live') ??
    allMatches.find((m) => m.status === 'upcoming') ??
    allMatches[0] ??
    null;

  const homeColor = normalizeTeamColor(spotlightMatch?.homeTeam.color, '#E2E8F0');
  const awayColor = normalizeTeamColor(spotlightMatch?.awayTeam.color, '#94A3B8');

  return (
    <section
      id="match-center"
      className="mx-auto max-w-[1440px] scroll-mt-16 space-y-5 px-4 pt-5 sm:px-6"
    >
      {/* Featured Matchday Broadcast Banner */}
      {spotlightMatch && (
        <div className="relative overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[#0A0C10] text-white shadow-xl">
          <img
            src="/stadium-hero.jpg"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: 'var(--hero-overlay)' }}
          />

          <div className="relative z-10 flex flex-col gap-5 p-5 sm:p-7">
            {/* Top Meta Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                {spotlightMatch.leagueLogo && (
                  <img
                    src={spotlightMatch.leagueLogo}
                    alt=""
                    className="h-5 w-5 rounded bg-white p-0.5 object-contain"
                  />
                )}
                <span className="font-broadcast text-base font-bold uppercase tracking-wider text-slate-100">
                  {spotlightMatch.leagueName}
                </span>
                <span className="border-l border-white/20 pl-2.5 text-[11px] font-semibold uppercase tracking-widest text-amber-300">
                  {spotlightMatch.status === 'live' ? 'Live Broadcast' : 'Featured Matchday'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                {spotlightMatch.venue && (
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {spotlightMatch.venue}
                  </span>
                )}
                {spotlightMatch.status === 'live' ? (
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#E11D48] px-2.5 py-1 font-mono-num text-xs font-bold text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-broadcast-dot" />
                    LIVE {spotlightMatch.clock || spotlightMatch.statusDetail}
                  </span>
                ) : spotlightMatch.status === 'upcoming' ? (
                  <span className="rounded border border-white/20 bg-black/50 px-2.5 py-1 font-mono-num text-xs font-semibold text-amber-300">
                    KICKOFF IN {formatCountdown(spotlightMatch.startTime, nowMs)}
                  </span>
                ) : (
                  <span className="rounded bg-white/15 px-2.5 py-1 font-mono-num text-xs font-bold">
                    {spotlightMatch.statusDetail || 'FT'}
                  </span>
                )}
              </div>
            </div>

            {/* Scoreboard Matchup with Club Jersey Color Bars */}
            <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-11">
              {/* Home Club */}
              <div className="flex items-center justify-center gap-3.5 md:col-span-4 md:justify-end">
                <div className="text-center md:text-right">
                  <h1 className="font-broadcast text-2xl font-extrabold uppercase tracking-wide text-white sm:text-3xl">
                    {spotlightMatch.homeTeam.name}
                  </h1>
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                    Home
                  </span>
                </div>
                {spotlightMatch.homeTeam.logo && (
                  <img
                    src={spotlightMatch.homeTeam.logo}
                    alt={spotlightMatch.homeTeam.name}
                    className="h-14 w-14 shrink-0 object-contain drop-shadow-lg sm:h-16 sm:w-16"
                  />
                )}
                <div
                  className="hidden h-12 w-1.5 rounded-sm md:block"
                  style={{ backgroundColor: homeColor }}
                />
              </div>

              {/* Center Score / Kickoff */}
              <div className="flex flex-col items-center justify-center md:col-span-3">
                {spotlightMatch.status === 'upcoming' ? (
                  <div className="rounded border border-white/15 bg-black/55 px-6 py-2.5 text-center backdrop-blur-sm">
                    <span className="font-broadcast text-xl font-extrabold tracking-widest text-slate-300">
                      VS
                    </span>
                    <p className="font-mono-num text-xs font-semibold text-white">
                      {formatLocalKickoff(spotlightMatch.startTime).dayLabel} •{' '}
                      {formatLocalKickoff(spotlightMatch.startTime).timeStr}
                    </p>
                  </div>
                ) : (
                  <div className="rounded border border-white/20 bg-black/65 px-7 py-2.5 text-center backdrop-blur-sm">
                    <div className="font-mono-num text-3xl font-extrabold tracking-wider text-white sm:text-4xl">
                      {spotlightMatch.homeTeam.score} – {spotlightMatch.awayTeam.score}
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-rose-400">
                      {spotlightMatch.statusDetail}
                    </p>
                  </div>
                )}
              </div>

              {/* Away Club */}
              <div className="flex items-center justify-center gap-3.5 md:col-span-4 md:justify-start">
                <div
                  className="hidden h-12 w-1.5 rounded-sm md:block"
                  style={{ backgroundColor: awayColor }}
                />
                {spotlightMatch.awayTeam.logo && (
                  <img
                    src={spotlightMatch.awayTeam.logo}
                    alt={spotlightMatch.awayTeam.name}
                    className="h-14 w-14 shrink-0 object-contain drop-shadow-lg sm:h-16 sm:w-16"
                  />
                )}
                <div className="text-center md:text-left">
                  <h2 className="font-broadcast text-2xl font-extrabold uppercase tracking-wide text-white sm:text-3xl">
                    {spotlightMatch.awayTeam.name}
                  </h2>
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                    Away
                  </span>
                </div>
              </div>
            </div>

            {/* Official Telecasters + Watch Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-white/10 bg-black/55 px-4 py-2.5 backdrop-blur-sm">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-300">
                  <Tv className="h-3.5 w-3.5 text-amber-400" />
                  Telecasters:
                </span>
                {(spotlightMatch.telecasters.some((t) => t.matchedChannels.length > 0)
                  ? spotlightMatch.telecasters.filter((t) => t.matchedChannels.length > 0)
                  : spotlightMatch.telecasters
                )
                  .slice(0, 4)
                  .map((t) => (
                    <span
                      key={t.name}
                      className="rounded border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white"
                    >
                      {t.name}
                    </span>
                  ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {spotlightMatch.suggestedChannels.slice(0, 2).map((ch) => {
                  const viewers = Math.max(
                    ch.health?.activeViewers ?? 0,
                    presence.byChannel[ch.id] ?? 0
                  );
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onPlayChannel(ch, spotlightMatch)}
                      className="inline-flex items-center gap-1.5 rounded bg-white px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-slate-200"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      {ch.health?.status === 'online' && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      )}
                      <span>Watch • {ch.cleanName}</span>
                      {viewers >= 1 && (
                        <span className="rounded bg-slate-900/10 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-900">
                          {viewers} live
                        </span>
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => onOpenTelecasters(spotlightMatch)}
                  className="inline-flex items-center gap-1 rounded border border-white/20 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
                >
                  All Telecasters ({spotlightMatch.suggestedChannels.length})
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Matchday Controls Bar */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `All Fixtures (${allMatches.length})` },
            { id: 'live', label: `Live (${matchesData?.counts.live ?? 0})`, live: true },
            { id: 'upcoming', label: `Upcoming (${matchesData?.counts.upcoming ?? 0})` },
            { id: 'finished', label: `Results (${matchesData?.counts.finished ?? 0})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                onStatusChange(tab.id as 'all' | 'live' | 'upcoming' | 'finished')
              }
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                selectedStatus === tab.id
                  ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.live && (matchesData?.counts.live ?? 0) > 0 && (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-live)] animate-broadcast-dot" />
              )}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <select
            value={selectedLeague}
            onChange={(e) => onLeagueChange(e.target.value)}
            aria-label="Filter by football competition"
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
          >
            <option value="all">All Competitions ({allMatches.length})</option>
            {(matchesData?.leagues ?? []).map((lg) => (
              <option key={lg.code} value={lg.code}>
                {lg.name} ({lg.count})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Fixtures Error / Loading / Grouped League Rows */}
      {error && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-400">
          {error}
        </div>
      )}

      {loading && allMatches.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="studio-panel h-36 animate-pulse rounded-lg"
            />
          ))}
        </div>
      ) : groupedLeagues.length === 0 ? (
        <div className="studio-panel rounded-lg p-8 text-center">
          <Calendar className="mx-auto h-7 w-7 text-[var(--text-muted)]" />
          <p className="mt-2 font-broadcast text-lg font-bold uppercase text-[var(--text-primary)]">
            No Fixtures Found
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Switch competition or status filters to see upcoming football matches.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedLeagues.map((group) => (
            <div key={group.code} className="studio-panel overflow-hidden rounded-lg">
              {/* Competition Header Band */}
              <div className="flex items-center justify-between bg-[var(--bg-surface-elevated)] px-4 py-2">
                <div className="flex items-center gap-2.5">
                  {group.logo && (
                    <img
                      src={group.logo}
                      alt=""
                      className="h-4 w-4 rounded bg-white p-0.5 object-contain"
                    />
                  )}
                  <h3 className="font-broadcast text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    {group.name}
                  </h3>
                </div>
                <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                  {group.items.length} {group.items.length === 1 ? 'fixture' : 'fixtures'}
                </span>
              </div>

              {/* Fixture Rows */}
              <div>
                {group.items.map((match) => {
                  const ko = formatLocalKickoff(match.startTime);
                  const activeTelecasters = match.telecasters.filter(
                    (t) => t.matchedChannels.length > 0
                  );
                  const shownTelecasters = (
                    activeTelecasters.length ? activeTelecasters : match.telecasters
                  ).slice(0, 3);
                  const hColor = normalizeTeamColor(match.homeTeam.color, '#64748B');
                  const aColor = normalizeTeamColor(match.awayTeam.color, '#64748B');

                  return (
                    <article
                      key={match.id}
                      className="studio-row grid grid-cols-1 items-center gap-3 px-4 py-3 md:grid-cols-12"
                    >
                      {/* Time / Live Clock */}
                      <div className="flex items-center justify-between md:col-span-2 md:block">
                        {match.status === 'live' ? (
                          <span className="inline-flex items-center gap-1.5 rounded bg-[var(--accent-live)] px-2 py-0.5 font-mono-num text-[11px] font-bold text-white">
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-broadcast-dot" />
                            {match.clock || match.statusDetail || 'LIVE'}
                          </span>
                        ) : match.status === 'upcoming' ? (
                          <div>
                            <div className="font-mono-num text-xs font-bold text-[var(--text-primary)]">
                              {ko.timeStr}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {ko.dayLabel}
                            </div>
                          </div>
                        ) : (
                          <span className="rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono-num text-[11px] font-bold text-[var(--text-secondary)]">
                            {match.statusDetail || 'FT'}
                          </span>
                        )}

                        {match.venue && (
                          <span className="truncate text-[11px] text-[var(--text-muted)] md:hidden">
                            {match.venue}
                          </span>
                        )}
                      </div>

                      {/* Teams & Scoreline (click to inspect match channels) */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => onOpenTelecasters(match)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenTelecasters(match);
                          }
                        }}
                        title="View all telecasters and live channels for this match"
                        className="flex cursor-pointer items-center gap-3 rounded py-0.5 transition hover:bg-[var(--bg-surface-hover)] md:col-span-5"
                      >
                        {/* Home */}
                        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                          <span className="truncate text-right text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                            {match.homeTeam.name}
                          </span>
                          {match.homeTeam.logo && (
                            <img
                              src={match.homeTeam.logo}
                              alt=""
                              className="h-6 w-6 shrink-0 object-contain"
                            />
                          )}
                          <span
                            className="h-5 w-1 shrink-0 rounded-full"
                            style={{ backgroundColor: hColor }}
                          />
                        </div>

                        {/* Center Score / VS */}
                        <div className="w-14 shrink-0 text-center font-mono-num text-xs font-bold">
                          {match.status === 'upcoming' ? (
                            <span className="text-[var(--text-muted)]">VS</span>
                          ) : (
                            <span className="rounded bg-[var(--bg-inset)] px-2 py-1 text-[var(--text-primary)]">
                              {match.homeTeam.score}-{match.awayTeam.score}
                            </span>
                          )}
                        </div>

                        {/* Away */}
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span
                            className="h-5 w-1 shrink-0 rounded-full"
                            style={{ backgroundColor: aColor }}
                          />
                          {match.awayTeam.logo && (
                            <img
                              src={match.awayTeam.logo}
                              alt=""
                              className="h-6 w-6 shrink-0 object-contain"
                            />
                          )}
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                            {match.awayTeam.name}
                          </span>
                        </div>
                      </div>

                      {/* Official Telecasters */}
                      <div className="flex flex-wrap items-center gap-1.5 md:col-span-2">
                        {shownTelecasters.map((t) => (
                          <span
                            key={t.name}
                            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]"
                          >
                            {t.name}
                          </span>
                        ))}
                      </div>

                      {/* Watchable IPTV Channels + Modal Trigger */}
                      <div className="flex flex-wrap items-center justify-end gap-1.5 md:col-span-3">
                        {match.suggestedChannels.slice(0, 1).map((ch) => {
                          const viewers = Math.max(
                            ch.health?.activeViewers ?? 0,
                            presence.byChannel[ch.id] ?? 0
                          );
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => onPlayChannel(ch, match)}
                              className="inline-flex max-w-[195px] items-center gap-1.5 truncate rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--cta-bg)] hover:text-[var(--cta-text)]"
                            >
                              <Play className="h-2.5 w-2.5 shrink-0 fill-current" />
                              {ch.health?.status === 'online' && (
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                              )}
                              <span className="truncate">{ch.cleanName}</span>
                              {viewers >= 1 && (
                                <span className="shrink-0 font-mono-num text-[10px] opacity-75">
                                  ({viewers})
                                </span>
                              )}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => onOpenTelecasters(match)}
                          className="rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        >
                          Telecasters
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

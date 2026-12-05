import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Filter,
  Globe2,
  Play,
  ShieldAlert,
  Star,
  Tv,
} from 'lucide-react';
import type { Channel, ChannelsResponse, ProbeResult } from '../types';
import { ChannelLogo, FootballCrestIcon } from './PitchDecoration';

interface ChannelDirectoryProps {
  data: ChannelsResponse | null;
  loading: boolean;
  error: string | null;
  activeChannelId: string | null;
  scope: 'football' | 'sports' | 'all';
  onScopeChange: (scope: 'football' | 'sports' | 'all') => void;
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  selectedCountry: string;
  onCountryChange: (country: string) => void;
  selectedQuality: string;
  onQualityChange: (q: string) => void;
  hideGeoBlocked: boolean;
  onHideGeoBlockedChange: (v: boolean) => void;
  hideNot247: boolean;
  onHideNot247Change: (v: boolean) => void;
  favoritesOnly: boolean;
  onFavoritesOnlyChange: (v: boolean) => void;
  favoriteIds: string[];
  onToggleFavorite: (id: string) => void;
  page: number;
  onPageChange: (page: number) => void;
  onSelectChannel: (channel: Channel) => void;
}

export const ChannelDirectory: React.FC<ChannelDirectoryProps> = ({
  data,
  loading,
  error,
  activeChannelId,
  scope,
  onScopeChange,
  selectedCategory,
  onCategoryChange,
  selectedCountry,
  onCountryChange,
  selectedQuality,
  onQualityChange,
  hideGeoBlocked,
  onHideGeoBlockedChange,
  hideNot247,
  onHideNot247Change,
  favoritesOnly,
  onFavoritesOnlyChange,
  favoriteIds,
  onToggleFavorite,
  page,
  onPageChange,
  onSelectChannel,
}) => {
  const [probes, setProbes] = useState<Record<string, ProbeResult | 'loading'>>({});

  const rawChannels = data?.channels ?? [];
  const channels = favoritesOnly
    ? rawChannels.filter((ch) => favoriteIds.includes(ch.id))
    : rawChannels;

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  const handleProbe = async (e: React.MouseEvent, channelId: string) => {
    e.stopPropagation();
    setProbes((prev) => ({ ...prev, [channelId]: 'loading' }));
    try {
      const res = await fetch(`/api/channels/${encodeURIComponent(channelId)}/probe`);
      const result = (await res.json()) as ProbeResult;
      setProbes((prev) => ({ ...prev, [channelId]: result }));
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
          reason: 'Check failed',
        },
      }));
    }
  };

  return (
    <section
      id="channel-directory"
      className="mx-auto max-w-[1440px] scroll-mt-20 space-y-5 px-4 py-8 sm:px-6"
    >
      {/* Header & Scope Tabs */}
      <div className="flex flex-col gap-4 border-t border-white/10 pt-7 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-400">
            <Tv className="h-3.5 w-3.5" />
            <span>Live IPTV Channels Directory</span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-white">
            Football &amp; Sports Broadcast Channels
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Parsed from iptv-org playlist • HTTP streams automatically routed through server HLS proxy
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onScopeChange('football')}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              scope === 'football'
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-white/10 bg-[#0B1319] text-slate-300 hover:border-emerald-400/40'
            }`}
          >
            Football Networks ({data?.counts.football ?? '—'})
          </button>
          <button
            type="button"
            onClick={() => onScopeChange('sports')}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              scope === 'sports'
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-white/10 bg-[#0B1319] text-slate-300 hover:border-emerald-400/40'
            }`}
          >
            All Sports ({data?.counts.sports ?? '—'})
          </button>
          <button
            type="button"
            onClick={() => onScopeChange('all')}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              scope === 'all'
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-white/10 bg-[#0B1319] text-slate-300 hover:border-emerald-400/40'
            }`}
          >
            All Categories ({data?.counts.all ?? '—'})
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-white/10 bg-[#091117]/90 p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
          <Filter className="h-3.5 w-3.5 text-emerald-400" />
          <span>Filters:</span>
        </div>

        {scope === 'all' && (
          <select
            value={selectedCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            aria-label="Filter by category"
            className="rounded-xl border border-white/10 bg-[#0E1820] px-3 py-1.5 text-xs font-semibold text-slate-200 outline-none focus:border-emerald-400"
          >
            <option value="All">All Categories</option>
            {(data?.categories ?? []).map((cat) => (
              <option key={cat.name} value={cat.name}>
                {cat.name} ({cat.count})
              </option>
            ))}
          </select>
        )}

        <div className="flex items-center gap-1.5">
          <Globe2 className="h-3.5 w-3.5 text-cyan-400" />
          <select
            value={selectedCountry}
            onChange={(e) => onCountryChange(e.target.value)}
            aria-label="Filter by country"
            className="rounded-xl border border-white/10 bg-[#0E1820] px-3 py-1.5 text-xs font-semibold text-slate-200 outline-none focus:border-emerald-400"
          >
            <option value="">All Countries</option>
            {(data?.countries ?? []).map((c) => (
              <option key={c.code} value={c.code}>
                {c.flag} {c.name} ({c.count})
              </option>
            ))}
          </select>
        </div>

        <select
          value={selectedQuality}
          onChange={(e) => onQualityChange(e.target.value)}
          aria-label="Filter by quality"
          className="rounded-xl border border-white/10 bg-[#0E1820] px-3 py-1.5 text-xs font-semibold text-slate-200 outline-none focus:border-emerald-400"
        >
          <option value="">All Qualities</option>
          <option value="4K">4K UHD</option>
          <option value="1080P">1080p HD</option>
          <option value="720P">720p HD</option>
          <option value="576P">576p</option>
          <option value="480P">480p</option>
        </select>

        <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={hideGeoBlocked}
            onChange={(e) => onHideGeoBlockedChange(e.target.checked)}
            className="accent-emerald-500"
          />
          Hide Geo-blocked
        </label>

        <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={hideNot247}
            onChange={(e) => onHideNot247Change(e.target.checked)}
            className="accent-emerald-500"
          />
          24/7 Only
        </label>

        <button
          type="button"
          onClick={() => onFavoritesOnlyChange(!favoritesOnly)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
            favoritesOnly
              ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-amber-400/35'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-current' : ''}`} />
          Favorites ({favoriteIds.length})
        </button>

        <span className="ml-auto font-mono-num text-xs text-slate-400">
          {data ? `${data.total} channels` : ''}
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Channel Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
            />
          ))}
        </div>
      ) : channels.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#091016] p-10 text-center">
          <FootballCrestIcon className="mx-auto h-10 w-10 text-slate-600" />
          <p className="mt-2 font-display text-base font-bold text-slate-200">
            No channels found for your filters
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Try clearing the search query or switching to All Sports.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {channels.map((ch) => {
            const isActive = ch.id === activeChannelId;
            const fav = favoriteIds.includes(ch.id);
            const probe = probes[ch.id];

            return (
              <div
                key={ch.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectChannel(ch)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectChannel(ch);
                  }
                }}
                className={`pitch-card group flex cursor-pointer flex-col justify-between rounded-2xl p-3.5 transition ${
                  isActive
                    ? 'border-emerald-400 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.2)]'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <ChannelLogo src={ch.logo} sizeClass="h-11 w-11" />

                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm font-bold text-white group-hover:text-emerald-300">
                        {ch.cleanName}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span>
                          {ch.countryFlag || '🌐'} {ch.countryName || 'Global'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(ch.id);
                    }}
                    aria-label="Favorite channel"
                    className={`rounded-lg p-1.5 transition ${
                      fav
                        ? 'text-amber-300'
                        : 'text-slate-500 opacity-70 hover:text-amber-300 group-hover:opacity-100'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${fav ? 'fill-current' : ''}`} />
                  </button>
                </div>

                {/* Badges + Watch / Probe row */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {ch.quality && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                        {ch.quality}
                      </span>
                    )}
                    {ch.isHttpStream && (
                      <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200">
                        PROXIED
                      </span>
                    )}
                    {ch.isGeoBlocked && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                        Geo
                      </span>
                    )}
                    {ch.isNot247 && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                        Event
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {probe === 'loading' ? (
                      <span className="text-[10px] text-slate-400">...</span>
                    ) : probe ? (
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                          probe.online ? 'text-emerald-300' : 'text-rose-300'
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
                            Off
                          </>
                        )}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleProbe(e, ch.id)}
                        title="Test stream connectivity"
                        className="rounded-lg border border-white/10 p-1 text-slate-400 hover:border-cyan-400/40 hover:text-cyan-200"
                      >
                        <Activity className="h-3 w-3" />
                      </button>
                    )}

                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        isActive
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-emerald-500/15 text-emerald-300 group-hover:bg-emerald-500 group-hover:text-slate-950'
                      }`}
                    >
                      <Play className="h-3 w-3 fill-current" />
                      {isActive ? 'Playing' : 'Watch'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && !favoritesOnly && (
        <div className="flex items-center justify-center gap-2 pt-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="rounded-xl border border-white/10 bg-[#0B1319] px-3.5 py-1.5 text-xs font-semibold text-slate-200 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="font-mono-num text-xs text-slate-400">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="rounded-xl border border-white/10 bg-[#0B1319] px-3.5 py-1.5 text-xs font-semibold text-slate-200 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
};

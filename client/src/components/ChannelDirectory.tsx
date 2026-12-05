import React, { useState } from 'react';
import {
  Activity,
  ArrowUpDown,
  CheckCircle2,
  Filter,
  Globe2,
  Play,
  RefreshCw,
  ShieldAlert,
  Star,
  Tv,
  Users,
} from 'lucide-react';
import type { Channel, ChannelsResponse, PresenceSnapshot, ProbeResult } from '../types';
import { ChannelLogo } from './PitchDecoration';

export type SortMode = 'availability' | 'quality' | 'name';

interface ChannelDirectoryProps {
  data: ChannelsResponse | null;
  loading: boolean;
  error: string | null;
  activeChannelId: string | null;
  scope: 'football' | 'sports' | 'all';
  onScopeChange: (scope: 'football' | 'sports' | 'all') => void;
  sortBy: SortMode;
  onSortByChange: (sort: SortMode) => void;
  onRecheckHealth: () => void;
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
  presence: PresenceSnapshot;
}

export const ChannelDirectory: React.FC<ChannelDirectoryProps> = ({
  data,
  loading,
  error,
  activeChannelId,
  scope,
  onScopeChange,
  sortBy,
  onSortByChange,
  onRecheckHealth,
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
  presence,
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
      className="mx-auto max-w-[1440px] scroll-mt-16 space-y-4 px-4 py-8 sm:px-6"
    >
      {/* Header & Scope Tabs */}
      <div className="flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-7 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
            <Tv className="h-3.5 w-3.5 text-[var(--accent-live)]" />
            <span>Broadcast Guide</span>
          </div>
          <h2 className="mt-0.5 font-broadcast text-2xl font-extrabold uppercase tracking-wide text-[var(--text-primary)]">
            Live TV Channels
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'football' as const, label: `Football (${data?.counts.football ?? '—'})` },
            { id: 'sports' as const, label: `All Sports (${data?.counts.sports ?? '—'})` },
            { id: 'all' as const, label: `All Categories (${data?.counts.all ?? '—'})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onScopeChange(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                scope === tab.id
                  ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="studio-panel flex flex-wrap items-center gap-2.5 rounded-lg p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
          <Filter className="h-3.5 w-3.5" />
          <span>Filter:</span>
        </div>

        {scope === 'all' && (
          <select
            value={selectedCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            aria-label="Filter by category"
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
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
          <Globe2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <select
            value={selectedCountry}
            onChange={(e) => onCountryChange(e.target.value)}
            aria-label="Filter by country"
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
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
          className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
        >
          <option value="">All Qualities</option>
          <option value="4K">4K UHD</option>
          <option value="1080P">1080p HD</option>
          <option value="720P">720p HD</option>
          <option value="576P">576p</option>
          <option value="480P">480p</option>
        </select>

        <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={hideGeoBlocked}
            onChange={(e) => onHideGeoBlockedChange(e.target.checked)}
            className="accent-[var(--text-primary)]"
          />
          Hide Geo-blocked
        </label>

        <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={hideNot247}
            onChange={(e) => onHideNot247Change(e.target.checked)}
            className="accent-[var(--text-primary)]"
          />
          24/7 Only
        </label>

        <div className="flex items-center gap-1.5">
          <ArrowUpDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <select
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value as SortMode)}
            aria-label="Sort channels"
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
          >
            <option value="availability">Sort: Availability &amp; Speed</option>
            <option value="quality">Sort: Quality (4K / 1080p)</option>
            <option value="name">Sort: Name (A–Z)</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => onFavoritesOnlyChange(!favoritesOnly)}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
            favoritesOnly
              ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-current' : ''}`} />
          Favorites ({favoriteIds.length})
        </button>

        <div className="ml-auto flex items-center gap-2 font-mono-num text-xs text-[var(--text-muted)]">
          {data?.healthSummary && (
            <button
              type="button"
              onClick={onRecheckHealth}
              title="Re-check stream availability"
              className="inline-flex items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RefreshCw
                className={`h-3 w-3 ${data.healthSummary.sweeping ? 'animate-spin' : ''}`}
              />
              {data.healthSummary.sweeping
                ? 'Checking...'
                : `${data.healthSummary.online + data.healthSummary.slow} Online`}
            </button>
          )}
          <span>{data ? `${data.total} channels` : ''}</span>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-400">
          {error}
        </div>
      )}

      {/* EPG Channel Tiles Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="studio-panel h-24 animate-pulse rounded-md" />
          ))}
        </div>
      ) : channels.length === 0 ? (
        <div className="studio-panel rounded-lg p-10 text-center">
          <Tv className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
          <p className="mt-2 font-broadcast text-lg font-bold uppercase text-[var(--text-primary)]">
            No Channels Found
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Try clearing your search query or switching to All Sports.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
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
                className={`studio-panel group flex cursor-pointer flex-col justify-between rounded-md p-3 transition ${
                  isActive
                    ? 'border-[var(--accent-live)] bg-[var(--accent-live-soft)]'
                    : 'hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <ChannelLogo
                      src={ch.logo}
                      name={ch.cleanName}
                      sizeClass="h-10 w-10"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {ch.cleanName}
                      </h3>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {ch.countryFlag || '🌐'} {ch.countryName || 'International'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(ch.id);
                    }}
                    aria-label="Favorite channel"
                    className={`rounded p-1 transition ${
                      fav
                        ? 'text-[var(--accent-gold)]'
                        : 'text-[var(--text-muted)] opacity-0 hover:text-[var(--accent-gold)] group-hover:opacity-100'
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${fav ? 'fill-current' : ''}`} />
                  </button>
                </div>

                {/* Metadata + Subtle Watch Cue */}
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {ch.quality && (
                      <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[var(--text-secondary)]">
                        {ch.quality}
                      </span>
                    )}
                    {ch.isHttpStream && (
                      <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                        PROXY
                      </span>
                    )}
                    {ch.isGeoBlocked && (
                      <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-gold)]">
                        GEO
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {probe === 'loading' ? (
                      <span className="text-[10px] text-[var(--text-muted)]">...</span>
                    ) : probe ? (
                      <span
                        className={`inline-flex items-center gap-1 font-mono-num text-[10px] font-semibold ${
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
                            Off
                          </>
                        )}
                      </span>
                    ) : ch.health && ch.health.status !== 'unknown' ? (
                      <span
                        title={
                          ch.health.reason ||
                          `Checked ${ch.health.checkedAt ? new Date(ch.health.checkedAt).toLocaleTimeString() : ''}`
                        }
                        className={`inline-flex items-center gap-1 font-mono-num text-[10px] font-semibold ${
                          ch.health.status === 'online'
                            ? 'text-emerald-500'
                            : ch.health.status === 'slow'
                              ? 'text-[var(--accent-gold)]'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            ch.health.status === 'online'
                              ? 'bg-emerald-500'
                              : ch.health.status === 'slow'
                                ? 'bg-[var(--accent-gold)]'
                                : 'bg-rose-500/70'
                          }`}
                        />
                        {ch.health.status === 'offline'
                          ? 'Offline'
                          : ch.health.latencyMs !== null
                            ? `${ch.health.latencyMs}ms`
                            : 'Online'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleProbe(e, ch.id)}
                        title="Check signal"
                        className="rounded p-1 text-[var(--text-muted)] opacity-60 hover:text-[var(--text-primary)] hover:opacity-100"
                      >
                        <Activity className="h-3 w-3" />
                      </button>
                    )}

                    {Math.max(ch.health?.activeViewers ?? 0, presence.byChannel[ch.id] ?? 0) >= 1 && (
                      <span
                        title="Real-time viewers sharing live server cache"
                        className="inline-flex items-center gap-0.5 font-mono-num text-[10px] text-[var(--text-secondary)]"
                      >
                        <Users className="h-3 w-3 text-emerald-500" />
                        {Math.max(ch.health?.activeViewers ?? 0, presence.byChannel[ch.id] ?? 0)}
                      </span>
                    )}

                    {isActive ? (
                      <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-live)] px-2 py-0.5 font-mono-num text-[10px] font-bold uppercase text-white">
                        ON AIR
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                        <Play className="h-3 w-3 fill-current" />
                        Watch
                      </span>
                    )}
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
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
          >
            Previous
          </button>
          <span className="font-mono-num text-xs text-[var(--text-muted)]">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
};

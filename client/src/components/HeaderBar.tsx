import React, { useEffect, useRef, useState } from 'react';
import {
  ListPlus,
  Moon,
  PanelTopClose,
  PanelTopOpen,
  Search,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { ThemeMode } from '../hooks/useFavorites';
import type { PresenceSnapshot } from '../types';
import { BroadcastShieldIcon } from './PitchDecoration';

interface HeaderBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  liveMatchesCount: number;
  playlistScope: 'football' | 'sports' | 'all';
  onScopeChange: (scope: 'football' | 'sports' | 'all') => void;
  counts: { all: number; sports: number; football: number };
  hasCustomM3u: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCustomM3u: () => void;
  onJumpToLiveMatches: () => void;
  isVideoPlaying: boolean;
  activeChannelName: string | null;
  minimized: boolean;
  onToggleMinimized: () => void;
  onCloseVideo: () => void;
  presence: PresenceSnapshot;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  searchQuery,
  onSearchChange,
  liveMatchesCount,
  playlistScope,
  onScopeChange,
  counts,
  hasCustomM3u,
  theme,
  onToggleTheme,
  onOpenCustomM3u,
  onJumpToLiveMatches,
  isVideoPlaying,
  activeChannelName,
  minimized,
  onToggleMinimized,
  onCloseVideo,
  presence,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (isVideoPlaying && minimized) {
    return (
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--header-bg)] backdrop-blur-md">
        <div className="mx-auto flex h-9 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-live)] animate-broadcast-dot" />
            <span className="font-broadcast text-sm font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
              PitchCast
            </span>
            {activeChannelName && (
              <span className="truncate border-l border-[var(--border-hairline)] pl-2 text-[11px] font-medium text-[var(--text-secondary)]">
                {activeChannelName}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              title={`${presence.totalUsers} online (${presence.totalWatching} watching video)`}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--text-secondary)]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {presence.totalUsers}
            </span>

            <button
              type="button"
              onClick={onToggleMinimized}
              aria-label="Expand top header"
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <PanelTopOpen className="h-3 w-3" />
              <span>Show Header</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
            </button>

            <button
              type="button"
              onClick={onCloseVideo}
              aria-label="Close video player"
              title="Close player"
              className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--header-bg)] backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Broadcast Masthead */}
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--accent-live)] text-white">
            <BroadcastShieldIcon className="h-4 w-4" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-broadcast text-2xl font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
              PitchCast
            </span>
            <span className="hidden border-l border-[var(--border-hairline)] pl-2.5 text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)] sm:inline-block">
              Football Broadcast
            </span>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative order-3 w-full md:order-2 md:max-w-xs lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search channels or countries ( / )"
            className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)]"
          />
        </div>

        {/* Right Controls */}
        <div className="order-2 flex items-center gap-2 md:order-3">
          <div
            data-testid="live-users-badge"
            title={`${presence.totalUsers} users online • ${presence.totalWatching} currently watching`}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 font-mono-num text-[11px] font-semibold text-[var(--text-primary)]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-broadcast-dot" />
            <Users className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>{presence.totalUsers}</span>
            <span className="hidden text-[10px] font-medium text-[var(--text-secondary)] sm:inline">
              online
            </span>
          </div>

          {liveMatchesCount > 0 && (
            <button
              type="button"
              onClick={onJumpToLiveMatches}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-live)] px-2.5 py-1.5 font-mono-num text-[11px] font-bold uppercase tracking-wider text-white transition hover:opacity-90"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-broadcast-dot" />
              {liveMatchesCount} Live
            </button>
          )}

          <div className="hidden items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 xl:flex">
            {[
              { id: 'football' as const, label: `Football (${counts.football || '—'})` },
              { id: 'sports' as const, label: `Sports (${counts.sports || '—'})` },
              { id: 'all' as const, label: `All (${counts.all || '—'})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onScopeChange(item.id)}
                className={`rounded px-2.5 py-1 text-[11px] font-semibold transition ${
                  playlistScope === item.id
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenCustomM3u}
            title="Open Custom Stream URL or M3U Playlist"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
              hasCustomM3u
                ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ListPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {hasCustomM3u ? 'Custom M3U' : 'Playlist / URL'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Matchday Light' : 'Switch to Broadcast Dark'}
            aria-label="Toggle color theme"
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {isVideoPlaying && (
            <button
              type="button"
              onClick={onToggleMinimized}
              title="Minimize header while playing video"
              aria-label="Minimize top header"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <PanelTopClose className="h-3.5 w-3.5" />
              <span>Min</span>
            </button>
          )}

          <div className="hidden border-l border-[var(--border-hairline)] pl-2.5 font-mono-num text-xs text-[var(--text-secondary)] sm:block">
            {clock}
          </div>
        </div>
      </div>
    </header>
  );
};

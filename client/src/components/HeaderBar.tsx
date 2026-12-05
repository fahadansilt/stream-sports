import React, { useEffect, useRef, useState } from 'react';
import { ListPlus, Radio, Search, Tv } from 'lucide-react';
import { FootballCrestIcon } from './PitchDecoration';

interface HeaderBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  liveMatchesCount: number;
  playlistScope: 'football' | 'sports' | 'all';
  onScopeChange: (scope: 'football' | 'sports' | 'all') => void;
  counts: { all: number; sports: number; football: number };
  hasCustomM3u: boolean;
  onOpenCustomM3u: () => void;
  onJumpToLiveMatches: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  searchQuery,
  onSearchChange,
  liveMatchesCount,
  playlistScope,
  onScopeChange,
  counts,
  hasCustomM3u,
  onOpenCustomM3u,
  onJumpToLiveMatches,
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

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-500/15 bg-[#060B0E]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.25)]">
            <FootballCrestIcon className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-extrabold tracking-tight text-white">
                PITCH<span className="text-emerald-400">CAST</span>
              </span>
              <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-emerald-300 sm:inline-block">
                Football IPTV
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Live Matchday Telecasters &amp; Stadium Stream Hub
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="relative order-3 w-full md:order-2 md:max-w-sm lg:max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search football channels, networks, countries... ( / )"
            className="w-full rounded-xl border border-white/10 bg-[#0C141A] py-2 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-400/50 focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        {/* Right controls */}
        <div className="order-2 flex items-center gap-2 md:order-3">
          {liveMatchesCount > 0 && (
            <button
              type="button"
              onClick={onJumpToLiveMatches}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-live-dot" />
              <span className="font-mono-num">{liveMatchesCount} LIVE</span>
            </button>
          )}

          {/* Scope switcher */}
          <div className="hidden items-center rounded-xl border border-white/10 bg-[#0B1218] p-0.5 xl:flex">
            <button
              type="button"
              onClick={() => onScopeChange('football')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                playlistScope === 'football'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Football ({counts.football || '—'})
            </button>
            <button
              type="button"
              onClick={() => onScopeChange('sports')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                playlistScope === 'sports'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              All Sports ({counts.sports || '—'})
            </button>
            <button
              type="button"
              onClick={() => onScopeChange('all')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                playlistScope === 'all'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Tv className="mr-1 inline h-3 w-3" />
              All M3U ({counts.all || '—'})
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenCustomM3u}
            title="Manage M3U Playlist Source"
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              hasCustomM3u
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                : 'border-white/10 bg-white/5 text-slate-200 hover:border-emerald-400/40 hover:bg-emerald-500/10'
            }`}
          >
            <ListPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {hasCustomM3u ? 'Custom M3U' : 'Playlist'}
            </span>
          </button>

          <div className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-[#0B1218] px-2.5 py-1.5 text-xs text-slate-300 sm:flex">
            <Radio className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-mono-num">{clock}</span>
          </div>
        </div>
      </div>
    </header>
  );
};

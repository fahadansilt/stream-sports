import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChannelDirectory, type SortMode } from './components/ChannelDirectory';
import { ChannelFinderModal } from './components/ChannelFinderModal';
import { CustomPlaylistModal } from './components/CustomPlaylistModal';
import { HeaderBar } from './components/HeaderBar';
import { MatchCenter } from './components/MatchCenter';
import { ScoreTicker } from './components/ScoreTicker';
import { VideoTheater } from './components/VideoTheater';
import { useCustomM3uStorage, useFavorites, useTheme } from './hooks/useFavorites';
import { usePresence } from './hooks/usePresence';
import type { Channel, ChannelsResponse, FootballMatch, MatchesResponse } from './types';

export const App: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const { favoriteIds, toggleFavorite, isFavorite } = useFavorites();
  const { customSourceUrl, saveCustomSourceUrl } = useCustomM3uStorage();

  const [matchesData, setMatchesData] = useState<MatchesResponse | null>(null);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [matchStatusFilter, setMatchStatusFilter] = useState<
    'all' | 'live' | 'upcoming' | 'finished'
  >('all');
  const [selectedLeague, setSelectedLeague] = useState('all');

  const [channelsData, setChannelsData] = useState<ChannelsResponse | null>(null);
  const [channelsLoading, setChannelsLoading] = useState(true);
  const [channelsError, setChannelsError] = useState<string | null>(null);
  const [scope, setScope] = useState<'football' | 'sports' | 'all'>('football');
  const [sortBy, setSortBy] = useState<SortMode>('availability');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('');
  const [selectedQuality, setSelectedQuality] = useState('');
  const [hideGeoBlocked, setHideGeoBlocked] = useState(false);
  const [hideNot247, setHideNot247] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [startDirectMode, setStartDirectMode] = useState(false);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [telecasterModalMatchId, setTelecasterModalMatchId] = useState<string | null>(null);
  const [defaultFootballChannels, setDefaultFootballChannels] = useState<Channel[]>([]);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [headerMinimized, setHeaderMinimized] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchMatches = useCallback(async (forceRefresh = false) => {
    setMatchesLoading(true);
    setMatchesError(null);
    try {
      const url = forceRefresh ? '/api/matches?refresh=true' : '/api/matches';
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load matches');
      setMatchesData(data as MatchesResponse);
    } catch (err) {
      setMatchesError(
        err instanceof Error ? err.message : 'Unable to load football fixtures'
      );
    } finally {
      setMatchesLoading(false);
    }
  }, []);

  const fetchChannels = useCallback(async () => {
    setChannelsLoading(true);
    setChannelsError(null);
    try {
      const params = new URLSearchParams({
        scope,
        sort: sortBy,
        page: String(page),
        limit: '48',
      });
      if (scope === 'all' && selectedCategory !== 'All') {
        params.set('category', selectedCategory);
      }
      if (debouncedQuery) params.set('q', debouncedQuery);
      if (selectedCountry) params.set('country', selectedCountry);
      if (selectedQuality) params.set('quality', selectedQuality);
      if (hideGeoBlocked) params.set('hideGeoBlocked', 'true');
      if (hideNot247) params.set('hideNot247', 'true');
      if (customSourceUrl) params.set('sourceUrl', customSourceUrl);

      const res = await fetch(`/api/channels?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load channels');
      const typed = data as ChannelsResponse;
      setChannelsData(typed);
      if (
        scope === 'football' &&
        page === 1 &&
        !debouncedQuery &&
        !selectedCountry &&
        !selectedQuality &&
        !hideGeoBlocked &&
        !hideNot247
      ) {
        setDefaultFootballChannels(typed.channels.filter((c) => !c.isGeoBlocked).slice(0, 12));
      }
    } catch (err) {
      setChannelsError(
        err instanceof Error ? err.message : 'Unable to load IPTV channels'
      );
    } finally {
      setChannelsLoading(false);
    }
  }, [
    scope,
    selectedCategory,
    debouncedQuery,
    selectedCountry,
    selectedQuality,
    hideGeoBlocked,
    hideNot247,
    customSourceUrl,
    sortBy,
    page,
  ]);

  const handleCatalogRefresh = useCallback(() => {
    void fetchChannels();
    void fetchMatches();
  }, [fetchChannels, fetchMatches]);

  const presence = usePresence(activeChannel?.id ?? null, handleCatalogRefresh);

  useEffect(() => {
    void fetchMatches();
    const interval = setInterval(() => void fetchMatches(), 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchMatches]);

  useEffect(() => {
    void fetchChannels();
  }, [fetchChannels]);

  // Fallback refresh while background health sweep is active
  useEffect(() => {
    if (!channelsData?.healthSummary?.sweeping) return;
    const t = setTimeout(() => {
      void fetchChannels();
      void fetchMatches();
    }, 5000);
    return () => clearTimeout(t);
  }, [channelsData?.healthSummary?.sweeping, fetchChannels, fetchMatches]);

  const handleRecheckHealth = useCallback(async () => {
    try {
      await fetch('/api/channels/recheck', { method: 'POST' });
      void fetchChannels();
    } catch {
      // ignore
    }
  }, [fetchChannels]);

  const handleScopeChange = (nextScope: 'football' | 'sports' | 'all') => {
    setScope(nextScope);
    setSelectedCategory('All');
    setSelectedCountry('');
    setPage(1);
  };

  const handlePlayChannel = useCallback(
    (channel: Channel, matchCtx?: FootballMatch, preferDirect = false) => {
      setStartDirectMode(preferDirect);
      setActiveChannel(channel);
      setActiveMatchId(matchCtx?.id ?? null);
      requestAnimationFrame(() => {
        document
          .getElementById('stadium-theater')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    },
    []
  );

  const handleClosePlayer = useCallback(() => {
    setActiveChannel(null);
    setStartDirectMode(false);
    setActiveMatchId(null);
    setHeaderMinimized(false);
  }, []);

  const activeMatchContext = useMemo(
    () => (activeMatchId ? matchesData?.matches.find((m) => m.id === activeMatchId) ?? null : null),
    [activeMatchId, matchesData]
  );

  const telecasterModalMatch = useMemo(
    () =>
      telecasterModalMatchId
        ? matchesData?.matches.find((m) => m.id === telecasterModalMatchId) ?? null
        : null,
    [telecasterModalMatchId, matchesData]
  );

  const liveMatches = useMemo(
    () => (matchesData?.matches ?? []).filter((m) => m.status === 'live'),
    [matchesData]
  );

  const backupChannels = useMemo(
    () =>
      defaultFootballChannels.length
        ? defaultFootballChannels
        : (channelsData?.channels ?? []).filter((c) => !c.isGeoBlocked).slice(0, 10),
    [defaultFootballChannels, channelsData]
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <HeaderBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        liveMatchesCount={matchesData?.counts.live ?? 0}
        playlistScope={scope}
        onScopeChange={handleScopeChange}
        counts={channelsData?.counts ?? { all: 0, sports: 0, football: 0 }}
        hasCustomM3u={Boolean(customSourceUrl)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenCustomM3u={() => setCustomModalOpen(true)}
        onJumpToLiveMatches={() => {
          setMatchStatusFilter('live');
          document
            .getElementById('match-center')
            ?.scrollIntoView({ behavior: 'smooth' });
        }}
        isVideoPlaying={Boolean(activeChannel)}
        activeChannelName={activeChannel?.cleanName ?? null}
        minimized={headerMinimized}
        onToggleMinimized={() => setHeaderMinimized((v) => !v)}
        onCloseVideo={handleClosePlayer}
        presence={presence}
      />

      {!(Boolean(activeChannel) && headerMinimized) && (
        <ScoreTicker
          matches={matchesData?.matches ?? []}
          onSelectMatch={(m) => setTelecasterModalMatchId(m.id)}
        />
      )}

      <main className="pb-12">
        <VideoTheater
          channel={activeChannel}
          matchContext={activeMatchContext}
          backupChannels={backupChannels}
          liveMatches={liveMatches}
          isFavorite={isFavorite}
          onToggleFavorite={toggleFavorite}
          onSelectChannel={handlePlayChannel}
          onClosePlayer={handleClosePlayer}
          onOpenMatchTelecasters={(m) => setTelecasterModalMatchId(m.id)}
          headerMinimized={headerMinimized}
          onToggleHeaderMinimized={() => setHeaderMinimized((v) => !v)}
          presence={presence}
          startDirect={startDirectMode}
        />

        <MatchCenter
          matchesData={matchesData}
          loading={matchesLoading}
          error={matchesError}
          selectedStatus={matchStatusFilter}
          onStatusChange={setMatchStatusFilter}
          selectedLeague={selectedLeague}
          onLeagueChange={setSelectedLeague}
          onRefresh={() => void fetchMatches(true)}
          onPlayChannel={handlePlayChannel}
          onOpenTelecasters={(m) => setTelecasterModalMatchId(m.id)}
          presence={presence}
        />

        <ChannelDirectory
          data={channelsData}
          loading={channelsLoading}
          error={channelsError}
          activeChannelId={activeChannel?.id ?? null}
          scope={scope}
          onScopeChange={handleScopeChange}
          sortBy={sortBy}
          onSortByChange={(nextSort) => {
            setSortBy(nextSort);
            setPage(1);
          }}
          onRecheckHealth={() => void handleRecheckHealth()}
          selectedCategory={selectedCategory}
          onCategoryChange={(c) => {
            setSelectedCategory(c);
            setPage(1);
          }}
          selectedCountry={selectedCountry}
          onCountryChange={(c) => {
            setSelectedCountry(c);
            setPage(1);
          }}
          selectedQuality={selectedQuality}
          onQualityChange={(q) => {
            setSelectedQuality(q);
            setPage(1);
          }}
          hideGeoBlocked={hideGeoBlocked}
          onHideGeoBlockedChange={(v) => {
            setHideGeoBlocked(v);
            setPage(1);
          }}
          hideNot247={hideNot247}
          onHideNot247Change={(v) => {
            setHideNot247(v);
            setPage(1);
          }}
          favoritesOnly={favoritesOnly}
          onFavoritesOnlyChange={setFavoritesOnly}
          favoriteIds={favoriteIds}
          onToggleFavorite={toggleFavorite}
          page={page}
          onPageChange={setPage}
          onSelectChannel={(ch) => handlePlayChannel(ch)}
          presence={presence}
        />
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-inset)] py-6 text-center text-xs text-[var(--text-muted)]">
        <p>
          PitchCast Football Broadcast Hub • Indexed from{' '}
          <span className="text-[var(--text-secondary)]">iptv-org/iptv</span> • Fixture schedules &amp; telecasters via public football feeds
        </p>
      </footer>

      <ChannelFinderModal
        match={telecasterModalMatch}
        onClose={() => setTelecasterModalMatchId(null)}
        onPlayChannel={handlePlayChannel}
        presence={presence}
      />

      <CustomPlaylistModal
        isOpen={customModalOpen}
        currentCustomUrl={customSourceUrl}
        onClose={() => setCustomModalOpen(false)}
        onApplyCustomUrl={(url) => {
          saveCustomSourceUrl(url);
          setPage(1);
        }}
        onPlayDirectChannel={(channel, preferDirect) => {
          handlePlayChannel(channel, undefined, preferDirect);
        }}
      />
    </div>
  );
};

export default App;

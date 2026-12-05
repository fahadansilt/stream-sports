import React, { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Activity,
  AlertTriangle,
  Captions,
  Check,
  Maximize,
  Minimize,
  Monitor,
  PanelTopClose,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCw,
  Settings,
  ShieldCheck,
  Star,
  Users,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Channel, FootballMatch, PresenceSnapshot, ProbeResult } from '../types';
import { ChannelLogo } from './PitchDecoration';

interface VideoTheaterProps {
  channel: Channel | null;
  matchContext: FootballMatch | null;
  backupChannels: Channel[];
  liveMatches: FootballMatch[];
  isFavorite: (id: string) => boolean;
  onToggleFavorite: (id: string) => void;
  onSelectChannel: (channel: Channel, matchContext?: FootballMatch) => void;
  onClosePlayer: () => void;
  onOpenMatchTelecasters: (match: FootballMatch) => void;
  headerMinimized: boolean;
  onToggleHeaderMinimized: () => void;
  presence: PresenceSnapshot;
  startDirect?: boolean;
}

interface QualityLevel {
  index: number;
  label: string;
}

export const VideoTheater: React.FC<VideoTheaterProps> = ({
  channel,
  matchContext,
  backupChannels,
  liveMatches,
  isFavorite,
  onToggleFavorite,
  onSelectChannel,
  onClosePlayer,
  onOpenMatchTelecasters,
  headerMinimized,
  onToggleHeaderMinimized,
  presence,
  startDirect = false,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastTouchRef = useRef<number>(0);

  const [useProxy, setUseProxy] = useState(true);
  const [theaterMode, setTheaterMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isCssFullscreen, setIsCssFullscreen] = useState(false);
  const effectiveFullscreen = isFullscreen || isCssFullscreen;
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1);
  const [activeAutoLabel, setActiveAutoLabel] = useState<string>('Auto');
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [probing, setProbing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleControlsHide = useCallback(() => {
    clearHideTimer();
    if (!isPlaying || settingsOpen) return;
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3200);
  }, [clearHideTimer, isPlaying, settingsOpen]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleControlsHide();
  }, [scheduleControlsHide]);

  useEffect(() => {
    if (!isPlaying || settingsOpen) {
      clearHideTimer();
      setControlsVisible(true);
    } else {
      scheduleControlsHide();
    }
    return () => clearHideTimer();
  }, [isPlaying, settingsOpen, clearHideTimer, scheduleControlsHide]);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const active = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(active);
      if (active) {
        setIsCssFullscreen(false);
      } else {
        try {
          (screen.orientation as unknown as { unlock?: () => void })?.unlock?.();
        } catch {
          // ignore orientation unlock errors
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  // Enforce Server Proxy as default (unless explicitly launched in Direct Mode) and disable captions on switch
  useEffect(() => {
    if (!channel) {
      setIsCssFullscreen(false);
      return;
    }
    setUseProxy(!startDirect);
    setCaptionsEnabled(false);
    setSettingsOpen(false);
    setProbe(null);
    setActiveAutoLabel('Auto');
    setControlsVisible(true);
  }, [channel?.id, startDirect]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel) return;

    setLoading(true);
    setErrorMsg(null);
    setLevels([]);
    setCurrentLevel(-1);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const playbackUrl = useProxy
      ? `/api/stream/channel/${encodeURIComponent(channel.id)}/playlist.m3u8`
      : channel.streamUrl;

    const syncTextTracks = () => {
      const tracks = video.textTracks;
      if (!tracks) return;
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].mode = captionsEnabled ? 'showing' : 'disabled';
      }
    };
    syncTextTracks();
    const onAddTrack = () => syncTextTracks();
    video.textTracks?.addEventListener?.('addtrack', onAddTrack);

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        manifestLoadingTimeOut: 14000,
        levelLoadingTimeOut: 14000,
        fragLoadingTimeOut: 14000,
        enableWebVTT: captionsEnabled,
        enableIMSC1: captionsEnabled,
        enableCEA708Captions: captionsEnabled,
        renderTextTracksNatively: captionsEnabled,
      });
      hls.subtitleDisplay = captionsEnabled;
      if (!captionsEnabled) {
        hls.subtitleTrack = -1;
      }
      hlsRef.current = hls;

      const loadStartMs = Date.now();
      let reportedOk = false;

      hls.loadSource(playbackUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        setLoading(false);
        if (!reportedOk) {
          reportedOk = true;
          void fetch(`/api/channels/${encodeURIComponent(channel.id)}/telemetry`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ok: true, latencyMs: Date.now() - loadStartMs }),
          }).catch(() => undefined);
        }
        setLevels(
          data.levels.map((lvl, idx) => ({
            index: idx,
            label: lvl.height
              ? `${lvl.height}p`
              : `${Math.round((lvl.bitrate || 0) / 1000)}k`,
          }))
        );
        video.volume = volume;
        video.muted = isMuted;
        void video.play().catch(() => {
          video.muted = true;
          setIsMuted(true);
          void video.play().catch(() => undefined);
        });
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const lvl = hls.levels?.[data.level];
        if (lvl?.height) {
          setActiveAutoLabel(`${lvl.height}p`);
        }
      });

      let networkRetries = 0;
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 1) {
          networkRetries++;
          hls.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }

        setLoading(false);
        const code = data.response?.code;
        void fetch(`/api/channels/${encodeURIComponent(channel.id)}/telemetry`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ok: false,
            latencyMs: null,
            reason: code ? `HTTP ${code}` : data.details || 'Playback error',
          }),
        }).catch(() => undefined);
        if (code === 403 || code === 451) {
          setErrorMsg(
            `Stream blocked by broadcaster (HTTP ${code}${channel.isGeoBlocked ? ' — Geo-blocked' : ''}). Switch to an alternate feed below.`
          );
        } else if (code === 404) {
          setErrorMsg('Stream manifest returned HTTP 404. This channel may currently be offline.');
        } else if (!useProxy) {
          setErrorMsg('Direct playback was blocked by browser CORS or mixed content. Switch back to Server Proxy.');
        } else {
          setErrorMsg(
            `Upstream connection failed (${data.details || 'timeout'}). Try another feed from the zapper.`
          );
        }
      });

      return () => {
        video.textTracks?.removeEventListener?.('addtrack', onAddTrack);
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = playbackUrl;
      const onLoaded = () => {
        syncTextTracks();
        setLoading(false);
        void video.play().catch(() => undefined);
      };
      const onError = () => {
        setLoading(false);
        setErrorMsg('Native HLS stream failed to load. Try a backup feed.');
      };
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('error', onError);
      return () => {
        video.textTracks?.removeEventListener?.('addtrack', onAddTrack);
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onError);
      };
    }

    setLoading(false);
    setErrorMsg('HLS playback is not supported in this browser.');
    return () => {
      video.textTracks?.removeEventListener?.('addtrack', onAddTrack);
    };
  }, [channel?.id, useProxy, reloadKey, captionsEnabled]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play();
    else video.pause();
    revealControls();
  }, [revealControls]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const next = !isMuted;
    video.muted = next;
    setIsMuted(next);
    revealControls();
  }, [isMuted, revealControls]);

  const handleVolumeChange = useCallback(
    (val: number) => {
      setVolume(val);
      if (videoRef.current) {
        videoRef.current.volume = val;
        if (val > 0 && isMuted) {
          videoRef.current.muted = false;
          setIsMuted(false);
        } else if (val === 0 && !isMuted) {
          videoRef.current.muted = true;
          setIsMuted(true);
        }
      }
      revealControls();
    },
    [isMuted, revealControls]
  );

  const handleFullscreen = useCallback(async () => {
    const el = containerRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!el) return;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };

    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) {
        await doc.exitFullscreen().catch(() => undefined);
      } else {
        await Promise.resolve(doc.webkitExitFullscreen?.()).catch(() => undefined);
      }
      setIsCssFullscreen(false);
    } else if (isCssFullscreen) {
      setIsCssFullscreen(false);
      try {
        (screen.orientation as unknown as { unlock?: () => void })?.unlock?.();
      } catch {
        // ignore orientation unlock errors
      }
    } else {
      let nativeEntered = false;
      try {
        if (typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
          nativeEntered = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
        } else if (typeof el.webkitRequestFullscreen === 'function') {
          await Promise.resolve(el.webkitRequestFullscreen());
          nativeEntered = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
        }
      } catch {
        nativeEntered = false;
      }

      if (!nativeEntered) {
        setIsCssFullscreen(true);
      }

      try {
        await (
          screen.orientation as unknown as { lock?: (o: string) => Promise<void> }
        )?.lock?.('landscape');
      } catch {
        // unsupported outside mobile PWA/fullscreen
      }
    }
    revealControls();
  }, [isCssFullscreen, revealControls]);

  // Keyboard shortcuts when video theater is open
  useEffect(() => {
    if (!channel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape' && isCssFullscreen) {
        setIsCssFullscreen(false);
      } else if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        void handleFullscreen();
      } else if (e.key.toLowerCase() === 'c') {
        setCaptionsEnabled((c) => !c);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [channel, isCssFullscreen, togglePlay, toggleMute, handleFullscreen]);

  // On-demand render: eliminate giant black placeholder box until user picks a channel
  if (!channel) return null;

  const handleLevelChange = (lvlIdx: number) => {
    setCurrentLevel(lvlIdx);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = lvlIdx;
    }
    setSettingsOpen(false);
    revealControls();
  };

  const handlePip = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    } else {
      await video.requestPictureInPicture().catch(() => undefined);
    }
    revealControls();
  };

  const handleRunProbe = async () => {
    setProbing(true);
    try {
      const res = await fetch(`/api/channels/${encodeURIComponent(channel.id)}/probe`);
      const data = (await res.json()) as ProbeResult;
      setProbe(data);
    } catch {
      setProbe(null);
    } finally {
      setProbing(false);
    }
  };

  const handleVideoSurfaceClick = () => {
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    // On touch taps, toggle controls cleanly instead of accidentally pausing
    if (Date.now() - lastTouchRef.current < 650) {
      if (controlsVisible && isPlaying) {
        clearHideTimer();
        setControlsVisible(false);
      } else {
        revealControls();
      }
      return;
    }
    togglePlay();
  };

  const quickBackups = (
    matchContext?.suggestedChannels.length ? matchContext.suggestedChannels : backupChannels
  )
    .filter((b) => b.id !== channel.id)
    .slice(0, 6);

  const effectiveVolume = isMuted ? 0 : volume;
  const activeQualityLabel =
    currentLevel === -1
      ? levels.length > 0 && activeAutoLabel !== 'Auto'
        ? `Auto (${activeAutoLabel})`
        : 'Auto'
      : levels.find((l) => l.index === currentLevel)?.label || 'HD';

  const VolumeIcon =
    effectiveVolume === 0 ? VolumeX : effectiveVolume < 0.5 ? Volume1 : Volume2;

  const liveChannelViewers = Math.max(
    channel.health?.activeViewers ?? 0,
    presence.byChannel[channel.id] ?? 0,
    1
  );

  return (
    <section
      id="stadium-theater"
      className={`mx-auto max-w-[1440px] px-2 pt-2 sm:px-6 sm:pt-4 ${
        headerMinimized ? 'scroll-mt-11' : 'scroll-mt-32 md:scroll-mt-16'
      }`}
    >
      <div
        className={`grid gap-4 ${
          theaterMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
        }`}
      >
        {/* Broadcast Monitor Frame */}
        <div
          ref={containerRef}
          className={`flex flex-col overflow-hidden ${
            isCssFullscreen && !isFullscreen
              ? 'fixed inset-0 z-[100] h-[100dvh] w-[100vw] bg-black'
              : isFullscreen
                ? 'h-full w-full bg-black'
                : theaterMode
                  ? 'studio-panel col-span-1 rounded-lg shadow-2xl'
                  : 'studio-panel rounded-lg shadow-2xl lg:col-span-8 xl:col-span-9'
          }`}
        >
          {/* Compact Top Broadcast Chyron (omitted in fullscreen for unobstructed viewing) */}
          {!effectiveFullscreen && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-3 py-1.5 sm:px-4 sm:py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <ChannelLogo
                src={channel.logo}
                name={channel.cleanName}
                sizeClass="h-7 w-7 sm:h-8 sm:w-8"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-live)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold uppercase tracking-wider text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-broadcast-dot" />
                    ON AIR
                  </span>
                  <h2 className="truncate font-broadcast text-base font-bold uppercase tracking-wide text-[var(--text-primary)] sm:text-lg">
                    {channel.cleanName}
                  </h2>
                  {channel.countryFlag && <span className="text-xs">{channel.countryFlag}</span>}
                  {channel.quality && (
                    <span className="hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[var(--text-secondary)] sm:inline-block">
                      {channel.quality}
                    </span>
                  )}
                  <span
                    data-testid="channel-live-viewers"
                    title="Real-time viewers watching this stream"
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--text-secondary)]"
                  >
                    <Users className="h-3 w-3 text-emerald-500" />
                    {liveChannelViewers} watching
                  </span>
                </div>
                {matchContext && (
                  <p className="truncate text-[10px] font-medium text-[var(--text-secondary)] sm:text-[11px]">
                    {matchContext.homeTeam.shortName} vs {matchContext.awayTeam.shortName} •{' '}
                    {matchContext.leagueName}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!headerMinimized && !isFullscreen && (
                <button
                  type="button"
                  onClick={onToggleHeaderMinimized}
                  title="Minimize top header"
                  aria-label="Minimize top header"
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <PanelTopClose className="h-3.5 w-3.5" />
                  <span>Min Header</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setUseProxy((p) => !p)}
                title="Server Proxy is default for CORS, HTTP streams, and custom headers"
                className={`hidden items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition sm:inline-flex ${
                  useProxy
                    ? 'border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)]'
                    : 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{useProxy ? 'Proxy (Default)' : 'Direct Mode'}</span>
              </button>

              <button
                type="button"
                onClick={handleRunProbe}
                disabled={probing}
                className="hidden items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] sm:inline-flex"
              >
                <Activity className="h-3.5 w-3.5" />
                {probing
                  ? 'Testing...'
                  : probe
                    ? probe.online
                      ? `${probe.latencyMs}ms`
                      : probe.reason || 'Offline'
                    : 'Signal'}
              </button>

              <button
                type="button"
                onClick={() => onToggleFavorite(channel.id)}
                className={`rounded border p-1.5 transition ${
                  isFavorite(channel.id)
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                aria-label="Toggle favorite channel"
              >
                <Star className={`h-3.5 w-3.5 ${isFavorite(channel.id) ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={onClosePlayer}
                title="Close broadcast monitor"
                aria-label="Close broadcast monitor"
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          )}

          {/* 16:9 Broadcast Video Canvas with Floating Glass Controllers */}
          <div
            onMouseMove={revealControls}
            onMouseLeave={() => {
              if (isPlaying && !settingsOpen) setControlsVisible(false);
            }}
            onTouchStart={() => {
              lastTouchRef.current = Date.now();
            }}
            className={`relative w-full select-none overflow-hidden bg-black ${
              effectiveFullscreen
                ? 'h-full flex-1 max-h-none'
                : theaterMode
                  ? 'aspect-video max-h-[82dvh]'
                  : headerMinimized
                    ? 'aspect-video max-h-[min(78dvh,calc(100dvh-106px))]'
                    : 'aspect-video max-h-[min(72dvh,calc(100dvh-166px))]'
            }`}
          >
            <video
              key={`${channel.id}-${useProxy ? 'proxy' : 'direct'}-${reloadKey}`}
              ref={videoRef}
              playsInline
              onClick={handleVideoSurfaceClick}
              onDoubleClick={() => void handleFullscreen()}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              className="h-full w-full cursor-pointer object-contain"
            />

            {/* Loading Spinner */}
            {loading && !errorMsg && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px]">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/80 border-t-transparent" />
                <p className="mt-3 font-mono-num text-[11px] font-semibold uppercase tracking-widest text-slate-200">
                  Tuning Broadcast Feed
                </p>
              </div>
            )}

            {/* Center Frosted Glass Play/Pause Pill */}
            {!loading && !errorMsg && (!isPlaying || controlsVisible) && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlay();
                  }}
                  aria-label={isPlaying ? 'Pause stream' : 'Play stream'}
                  className={`pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white shadow-2xl backdrop-blur-md transition duration-200 hover:scale-105 hover:bg-black/75 sm:h-14 sm:w-14 ${
                    !isPlaying ? 'opacity-100 scale-100' : 'opacity-85 md:opacity-0'
                  }`}
                >
                  {isPlaying ? (
                    <Pause className="h-5 w-5 fill-current sm:h-6 sm:w-6" />
                  ) : (
                    <Play className="ml-0.5 h-5 w-5 fill-current sm:h-6 sm:w-6" />
                  )}
                </button>
              </div>
            )}

            {/* Stream Error / Recovery Overlay */}
            {errorMsg && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#0A0C10]/95 p-4 text-center sm:p-6">
                <div className="max-w-lg space-y-2.5 sm:space-y-3">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-400">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <h4 className="font-broadcast text-lg font-bold uppercase tracking-wide text-white sm:text-xl">
                    Feed Unavailable — {channel.cleanName}
                  </h4>
                  <p className="text-xs leading-relaxed text-slate-300">{errorMsg}</p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setReloadKey((k) => k + 1)}
                      className="inline-flex items-center gap-1.5 rounded bg-white px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-slate-200"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry Feed
                    </button>
                    {!channel.isHttpStream && (
                      <button
                        type="button"
                        onClick={() => setUseProxy((p) => !p)}
                        className="rounded border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                      >
                        {useProxy ? 'Try Direct Mode' : 'Try Server Proxy'}
                      </button>
                    )}
                  </div>

                  {quickBackups.length > 0 && (
                    <div className="pt-2">
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                        Alternate Football Channels
                      </p>
                      <div className="flex flex-wrap justify-center gap-1.5">
                        {quickBackups.map((bk) => (
                          <button
                            key={bk.id}
                            type="button"
                            onClick={() => onSelectChannel(bk, matchContext ?? undefined)}
                            className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white hover:text-slate-950"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            {bk.cleanName}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Quality & Stream Settings Popover */}
            {settingsOpen && !errorMsg && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-12 right-2.5 z-30 w-56 overflow-hidden rounded-lg border border-white/15 bg-[#0B0E14]/95 text-xs text-slate-100 shadow-2xl backdrop-blur-xl sm:bottom-14 sm:right-4"
              >
                <div className="border-b border-white/10 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Stream Settings
                </div>

                {levels.length > 0 && (
                  <div className="max-h-40 overflow-y-auto border-b border-white/10 py-1">
                    <button
                      type="button"
                      onClick={() => handleLevelChange(-1)}
                      className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
                    >
                      <span>Auto Quality</span>
                      {currentLevel === -1 && <Check className="h-3.5 w-3.5 text-white" />}
                    </button>
                    {levels.map((lvl) => (
                      <button
                        key={lvl.index}
                        type="button"
                        onClick={() => handleLevelChange(lvl.index)}
                        className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
                      >
                        <span className="font-mono-num">{lvl.label}</span>
                        {currentLevel === lvl.index && (
                          <Check className="h-3.5 w-3.5 text-white" />
                        )}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-0.5 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setUseProxy((p) => !p);
                      setSettingsOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
                  >
                    <span>Delivery Mode</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold">
                      {useProxy ? 'Proxy' : 'Direct'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setReloadKey((k) => k + 1);
                      setSettingsOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
                  >
                    <span>Sync to Live</span>
                    <RotateCw className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                </div>
              </div>
            )}

            {/* Premium Floating Bottom Control Overlay */}
            {!errorMsg && (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2.5 pb-2 pt-8 transition-opacity duration-200 sm:px-4 sm:pb-2.5 ${
                  controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              >
                {/* Live Broadcast Accent Line */}
                <div className="mb-2 h-[3px] w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isPlaying ? 'w-full bg-[#E11D48]' : 'w-1/3 bg-white/60'
                    }`}
                  />
                </div>

                {/* Single-Row Responsive Control Dock */}
                <div className="flex flex-nowrap items-center justify-between gap-2 text-white">
                  {/* Left Controls */}
                  <div className="flex min-w-0 items-center gap-1 sm:gap-2">
                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/25"
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4 fill-current" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      )}
                    </button>

                    {/* Custom Styled Volume Slider */}
                    <div className="group/vol flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={toggleMute}
                        aria-label={isMuted ? 'Unmute' : 'Mute'}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 hover:text-white"
                      >
                        <VolumeIcon
                          className={`h-4 w-4 ${isMuted ? 'text-rose-400' : ''}`}
                        />
                      </button>

                      <div className="relative hidden h-6 w-20 items-center sm:flex">
                        <div className="h-1 w-full overflow-hidden rounded-full bg-white/25">
                          <div
                            className="h-full rounded-full bg-white transition-all duration-75"
                            style={{ width: `${Math.round(effectiveVolume * 100)}%` }}
                          />
                        </div>
                        <div
                          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full bg-white shadow-md transition-transform group-hover/vol:scale-110"
                          style={{ left: `${Math.round(effectiveVolume * 100)}%` }}
                        />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={effectiveVolume}
                          onChange={(e) => handleVolumeChange(Number(e.target.value))}
                          aria-label="Volume"
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                      </div>
                    </div>

                    {/* Live Indicator Pill */}
                    <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-2 py-0.5 backdrop-blur-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#E11D48] animate-broadcast-dot" />
                      <span className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-white">
                        LIVE
                      </span>
                      {channel.quality && (
                        <span className="hidden border-l border-white/20 pl-1.5 font-mono-num text-[10px] text-white/80 sm:inline">
                          {channel.quality}
                        </span>
                      )}
                      <span className="hidden border-l border-white/20 pl-1.5 font-mono-num text-[10px] text-emerald-300 md:inline">
                        {liveChannelViewers} watching
                      </span>
                    </div>
                  </div>

                  {/* Right Controls */}
                  <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCaptionsEnabled((c) => !c)}
                      title={
                        captionsEnabled ? 'Disable closed captions' : 'Enable closed captions'
                      }
                      aria-label="Toggle closed captions"
                      className={`flex h-8 items-center gap-1 rounded-full px-2 text-[11px] font-bold transition hover:bg-white/15 ${
                        captionsEnabled
                          ? 'bg-white/20 text-white underline decoration-[#E11D48] decoration-2 underline-offset-4'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <Captions className="h-4 w-4" />
                      <span className="hidden sm:inline">CC</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen((o) => !o);
                        revealControls();
                      }}
                      title="Quality and stream settings"
                      aria-label="Video quality and settings"
                      className={`flex h-8 items-center gap-1 rounded-full px-2 text-[11px] font-semibold transition hover:bg-white/15 ${
                        settingsOpen ? 'bg-white/20 text-white' : 'text-white/90'
                      }`}
                    >
                      <Settings
                        className={`h-4 w-4 transition-transform ${
                          settingsOpen ? 'rotate-45' : ''
                        }`}
                      />
                      <span className="font-mono-num text-[10px] sm:text-[11px]">
                        {activeQualityLabel}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReloadKey((k) => k + 1)}
                      title="Reload / Sync to Live"
                      aria-label="Reload stream"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handlePip()}
                      title="Picture in Picture"
                      aria-label="Picture in Picture"
                      className="hidden h-8 w-8 items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white sm:flex"
                    >
                      <PictureInPicture2 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setTheaterMode((t) => !t)}
                      title="Theater Mode"
                      aria-label="Theater Mode"
                      className={`hidden h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/15 lg:flex ${
                        theaterMode ? 'bg-white/20 text-white' : 'text-white/85'
                      }`}
                    >
                      <Monitor className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleFullscreen()}
                      title={effectiveFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                      aria-label={effectiveFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/25"
                    >
                      {effectiveFullscreen ? (
                        <Minimize className="h-4 w-4" />
                      ) : (
                        <Maximize className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right-Hand Broadcast Zapper Rail */}
        {!theaterMode && !effectiveFullscreen && (
          <aside className="studio-panel flex flex-col rounded-lg lg:col-span-4 xl:col-span-3">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5">
              <span className="font-broadcast text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                {matchContext ? 'Match Channels' : 'Switch Feed'}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                {matchContext
                  ? `${matchContext.homeTeam.shortName} vs ${matchContext.awayTeam.shortName}`
                  : 'Channel Desk'}
              </span>
            </div>

            <div className="flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto">
              {matchContext && matchContext.suggestedChannels.length > 0 && (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {matchContext.suggestedChannels.map((ch) => {
                    const active = ch.id === channel.id;
                    const viewers = Math.max(
                      ch.health?.activeViewers ?? 0,
                      presence.byChannel[ch.id] ?? 0
                    );
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onSelectChannel(ch, matchContext)}
                        className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition ${
                          active
                            ? 'bg-[var(--accent-live-soft)] text-[var(--text-primary)]'
                            : 'hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {active && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-live)]" />
                          )}
                          <span className="text-xs">{ch.countryFlag || '⚽'}</span>
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {ch.cleanName}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5 font-mono-num text-[10px]">
                          {viewers >= 1 && (
                            <span className="text-emerald-500">{viewers}</span>
                          )}
                          <span className="text-[var(--text-muted)]">
                            {ch.quality || 'LIVE'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {!matchContext &&
                liveMatches.slice(0, 2).map((m) => (
                <div key={m.id} className="p-3">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                    <span className="truncate text-[var(--text-secondary)]">
                      {m.leagueName}
                    </span>
                    <span className="font-mono-num text-[var(--accent-live)]">
                      LIVE {m.clock || m.statusDetail}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                    <span>
                      {m.homeTeam.shortName} vs {m.awayTeam.shortName}
                    </span>
                    <span className="font-mono-num">
                      {m.homeTeam.score}-{m.awayTeam.score}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {m.suggestedChannels.slice(0, 2).map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onSelectChannel(ch, m)}
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--cta-bg)] hover:text-[var(--cta-text)]"
                      >
                        {ch.cleanName}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => onOpenMatchTelecasters(m)}
                      className="rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Telecasters
                    </button>
                  </div>
                </div>
              ))}

              {!matchContext &&
                backupChannels.slice(0, 8).map((ch) => {
                  const active = ch.id === channel.id;
                  const viewers = Math.max(
                    ch.health?.activeViewers ?? 0,
                    presence.byChannel[ch.id] ?? 0
                  );
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectChannel(ch)}
                      className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition ${
                        active
                          ? 'bg-[var(--accent-live-soft)] text-[var(--text-primary)]'
                          : 'hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {active && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-live)]" />
                        )}
                        <span className="text-xs">{ch.countryFlag || '⚽'}</span>
                        <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {ch.cleanName}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 font-mono-num text-[10px]">
                        {viewers >= 1 && (
                          <span className="text-emerald-500">{viewers}</span>
                        )}
                        <span className="text-[var(--text-muted)]">
                          {ch.quality || 'LIVE'}
                        </span>
                      </div>
                    </button>
                  );
                })}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
};

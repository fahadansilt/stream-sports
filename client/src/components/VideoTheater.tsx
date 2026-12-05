import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Activity,
  AlertTriangle,
  Captions,
  Maximize,
  Monitor,
  PanelTopClose,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  ShieldCheck,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Channel, FootballMatch, ProbeResult } from '../types';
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
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [useProxy, setUseProxy] = useState(true);
  const [theaterMode, setTheaterMode] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1);
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [probing, setProbing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);

  // Enforce Server Proxy as default and disable captions whenever switching channels
  useEffect(() => {
    if (!channel) return;
    setUseProxy(true);
    setCaptionsEnabled(false);
    setProbe(null);
  }, [channel?.id]);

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

    // Ensure browser native textTracks stay disabled unless user explicitly turns CC on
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

  // On-demand render: eliminate giant black placeholder box until user picks a channel
  if (!channel) return null;

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play();
    else video.pause();
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const next = !isMuted;
    video.muted = next;
    setIsMuted(next);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      if (val > 0 && isMuted) {
        videoRef.current.muted = false;
        setIsMuted(false);
      }
    }
  };

  const handleLevelChange = (lvlIdx: number) => {
    setCurrentLevel(lvlIdx);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = lvlIdx;
    }
  };

  const handlePip = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    } else {
      await video.requestPictureInPicture().catch(() => undefined);
    }
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen().catch(() => undefined);
    }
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

  const quickBackups = (
    matchContext?.suggestedChannels.length ? matchContext.suggestedChannels : backupChannels
  )
    .filter((b) => b.id !== channel.id)
    .slice(0, 6);

  return (
    <section
      id="stadium-theater"
      className={`mx-auto max-w-[1440px] px-2.5 pt-2.5 sm:px-6 sm:pt-5 ${
        headerMinimized ? 'scroll-mt-12' : 'scroll-mt-28 md:scroll-mt-16'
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
          className={`studio-panel overflow-hidden rounded-lg shadow-xl ${
            theaterMode ? 'col-span-1' : 'lg:col-span-8 xl:col-span-9'
          }`}
        >
          {/* Broadcast Chyron Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-3 py-2 sm:px-4 sm:py-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <ChannelLogo
                src={channel.logo}
                name={channel.cleanName}
                sizeClass="h-8 w-8"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-live)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold uppercase tracking-wider text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-broadcast-dot" />
                    ON AIR
                  </span>
                  <h2 className="truncate font-broadcast text-lg font-bold uppercase tracking-wide text-[var(--text-primary)]">
                    {channel.cleanName}
                  </h2>
                  {channel.countryFlag && <span className="text-xs">{channel.countryFlag}</span>}
                  {channel.quality && (
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[var(--text-secondary)]">
                      {channel.quality}
                    </span>
                  )}
                  {(channel.health?.activeViewers ?? 0) > 1 && (
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-num text-[10px] font-medium text-[var(--text-secondary)]">
                      {channel.health?.activeViewers} watching
                    </span>
                  )}
                </div>
                {matchContext && (
                  <p className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                    {matchContext.homeTeam.shortName} vs {matchContext.awayTeam.shortName} •{' '}
                    {matchContext.leagueName}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!headerMinimized && (
                <button
                  type="button"
                  onClick={onToggleHeaderMinimized}
                  title="Minimize top header"
                  aria-label="Minimize top header"
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] md:hidden"
                >
                  <PanelTopClose className="h-3.5 w-3.5" />
                  <span>Min Header</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setUseProxy((p) => !p)}
                title="Server Proxy is default for CORS, HTTP streams, and custom headers"
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition ${
                  useProxy
                    ? 'border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)]'
                    : 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="sm:hidden">{useProxy ? 'Proxy' : 'Direct'}</span>
                <span className="hidden sm:inline">
                  {useProxy ? 'Proxy (Default)' : 'Direct Mode'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleRunProbe}
                disabled={probing}
                className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Activity className="h-3.5 w-3.5" />
                {probing
                  ? 'Testing...'
                  : probe
                    ? probe.online
                      ? `${probe.latencyMs}ms OK`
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

          {/* 16:9 Broadcast Canvas */}
          <div className="relative aspect-video w-full bg-black">
            <video
              key={`${channel.id}-${useProxy ? 'proxy' : 'direct'}-${reloadKey}`}
              ref={videoRef}
              playsInline
              onClick={togglePlay}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              className="h-full w-full cursor-pointer object-contain"
            />

            {loading && !errorMsg && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/65">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <p className="mt-3 font-mono-num text-xs font-semibold uppercase tracking-widest text-slate-300">
                  Tuning Broadcast Feed
                </p>
              </div>
            )}

            {errorMsg && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0A0C10]/95 p-5 text-center">
                <div className="max-w-lg space-y-3">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-400">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <h4 className="font-broadcast text-xl font-bold uppercase tracking-wide text-white">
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
                    <div className="pt-3">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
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
          </div>

          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-4 py-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="rounded bg-[var(--cta-bg)] p-1.5 text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleMute}
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? (
                  <VolumeX className="h-4 w-4 text-[var(--accent-live)]" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="w-20 accent-[var(--text-primary)]"
              />
            </div>

            <div className="flex items-center gap-2">
              {levels.length > 0 && (
                <select
                  value={currentLevel}
                  onChange={(e) => handleLevelChange(Number(e.target.value))}
                  aria-label="Video quality"
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] outline-none"
                >
                  <option value={-1}>Auto Quality</option>
                  {levels.map((lvl) => (
                    <option key={lvl.index} value={lvl.index}>
                      {lvl.label}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setCaptionsEnabled((c) => !c)}
                title={captionsEnabled ? 'Disable closed captions' : 'Enable closed captions'}
                aria-label="Toggle closed captions"
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-bold transition ${
                  captionsEnabled
                    ? 'border-[var(--border-strong)] bg-[var(--cta-bg)] text-[var(--cta-text)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Captions className="h-3.5 w-3.5" />
                <span>CC</span>
              </button>

              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                title="Reload stream"
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handlePip}
                title="Picture in Picture"
                className="hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] sm:inline-flex"
              >
                <PictureInPicture2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setTheaterMode((t) => !t)}
                title="Theater Mode"
                className={`hidden rounded border p-1.5 lg:inline-flex ${
                  theaterMode
                    ? 'border-[var(--border-strong)] bg-[var(--cta-bg)] text-[var(--cta-text)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handleFullscreen}
                title="Fullscreen"
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Maximize className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right-Hand Broadcast Zapper Rail */}
        {!theaterMode && (
          <aside className="studio-panel flex flex-col rounded-lg lg:col-span-4 xl:col-span-3">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5">
              <span className="font-broadcast text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Switch Feed
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">Channel Desk</span>
            </div>

            <div className="flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto">
              {liveMatches.slice(0, 2).map((m) => (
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

              {backupChannels.slice(0, 8).map((ch) => {
                const active = ch.id === channel.id;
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
                    <span className="shrink-0 font-mono-num text-[10px] text-[var(--text-muted)]">
                      {ch.quality || 'LIVE'}
                    </span>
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

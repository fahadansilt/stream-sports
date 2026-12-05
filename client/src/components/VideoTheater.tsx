import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Activity,
  AlertTriangle,
  Maximize,
  Monitor,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  RefreshCw,
  ShieldCheck,
  Star,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Channel, FootballMatch, ProbeResult } from '../types';
import { ChannelLogo, FootballCrestIcon, PitchLineOverlay } from './PitchDecoration';

interface VideoTheaterProps {
  channel: Channel | null;
  matchContext: FootballMatch | null;
  backupChannels: Channel[];
  liveMatches: FootballMatch[];
  isFavorite: (id: string) => boolean;
  onToggleFavorite: (id: string) => void;
  onSelectChannel: (channel: Channel, matchContext?: FootballMatch) => void;
  onOpenMatchTelecasters: (match: FootballMatch) => void;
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
  onOpenMatchTelecasters,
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

  // Force server proxy automatically for HTTP streams or channels requiring custom headers
  useEffect(() => {
    if (!channel) return;
    if (channel.isHttpStream || channel.headers.userAgent || channel.headers.referrer) {
      setUseProxy(true);
    }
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

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        manifestLoadingTimeOut: 14000,
        levelLoadingTimeOut: 14000,
        fragLoadingTimeOut: 14000,
      });
      hlsRef.current = hls;

      hls.loadSource(playbackUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        setLoading(false);
        const parsedLevels = data.levels.map((lvl, idx) => ({
          index: idx,
          label: lvl.height
            ? `${lvl.height}p`
            : `${Math.round((lvl.bitrate || 0) / 1000)}k`,
        }));
        setLevels(parsedLevels);
        video.volume = volume;
        video.muted = isMuted;
        void video.play().catch(() => {
          // Autoplay with audio may be blocked by browser policy; mute fallback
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
        if (code === 403 || code === 451) {
          setErrorMsg(
            `Stream blocked by broadcaster (HTTP ${code}${channel.isGeoBlocked ? ' — Geo-blocked' : ''}). Try switching to another channel below.`
          );
        } else if (code === 404) {
          setErrorMsg('Stream playlist not found (HTTP 404). This channel may be offline right now.');
        } else if (!useProxy) {
          setErrorMsg('Direct playback blocked (CORS or mixed HTTP). Try switching back to Server Proxy.');
        } else {
          setErrorMsg(
            `Unable to connect to stream (${data.details || 'upstream timeout'}). Try a backup football channel.`
          );
        }
      });

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = playbackUrl;
      const onLoaded = () => {
        setLoading(false);
        void video.play().catch(() => undefined);
      };
      const onError = () => {
        setLoading(false);
        setErrorMsg('Native HLS stream failed to load. Try a backup channel.');
      };
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('error', onError);
      return () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onError);
      };
    }

    setLoading(false);
    setErrorMsg('HLS playback is not supported in this browser.');
    return undefined;
  }, [channel?.id, useProxy, reloadKey]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
    } else {
      video.pause();
    }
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
    if (!channel) return;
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
    .filter((b) => b.id !== channel?.id)
    .slice(0, 6);

  return (
    <section
      id="stadium-theater"
      className="mx-auto max-w-[1440px] scroll-mt-20 px-4 pt-5 sm:px-6"
    >
      <div
        className={`grid gap-4 ${
          theaterMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
        }`}
      >
        {/* Main Player Card */}
        <div
          ref={containerRef}
          className={`relative overflow-hidden rounded-2xl bg-[#04080B] stadium-floodlight ${
            theaterMode ? 'col-span-1' : 'lg:col-span-8 xl:col-span-9'
          }`}
        >
          {/* Top Channel & Match Context Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/15 bg-[#091117]/95 px-4 py-2.5">
            {channel ? (
              <div className="flex min-w-0 items-center gap-3">
                <ChannelLogo src={channel.logo} sizeClass="h-8 w-8" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-live-dot" />
                      ON AIR
                    </span>
                    <h2 className="truncate font-display text-sm font-bold text-white sm:text-base">
                      {channel.cleanName}
                    </h2>
                    {channel.countryFlag && <span>{channel.countryFlag}</span>}
                    {channel.quality && (
                      <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                        {channel.quality}
                      </span>
                    )}
                  </div>
                  {matchContext && (
                    <p className="truncate text-[11px] text-cyan-300">
                      Match Context: {matchContext.homeTeam.shortName} vs{' '}
                      {matchContext.awayTeam.shortName} ({matchContext.leagueName})
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
                <FootballCrestIcon className="h-5 w-5 text-emerald-400" />
                <span>Stadium Broadcast Theater — Select a match telecaster or channel</span>
              </div>
            )}

            {channel && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUseProxy((p) => !p)}
                  title="Toggle Server HLS Proxy vs Direct Browser Fetch"
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    useProxy
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {useProxy ? 'Server Proxy ON' : 'Direct Mode'}
                </button>

                <button
                  type="button"
                  onClick={handleRunProbe}
                  disabled={probing}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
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
                  className={`rounded-lg border p-1.5 transition ${
                    isFavorite(channel.id)
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                  }`}
                  aria-label="Toggle favorite channel"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${isFavorite(channel.id) ? 'fill-current' : ''}`}
                  />
                </button>
              </div>
            )}
          </div>

          {/* Video Canvas */}
          <div className="relative aspect-video w-full bg-[#030709]">
            {!channel ? (
              <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden p-6 text-center">
                <PitchLineOverlay className="absolute inset-0 h-full w-full opacity-80" />
                <div className="relative z-10 max-w-md space-y-3">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-400 shadow-[0_0_30px_rgba(16,185,129,0.25)]">
                    <FootballCrestIcon className="h-8 w-8" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">
                    Kickoff Ready — Pick Any Football Channel
                  </h3>
                  <p className="text-sm text-slate-400">
                    Click a matched telecaster on any live or upcoming fixture below, or choose a football network from the channel directory to start streaming through the server HLS proxy.
                  </p>
                  {backupChannels.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                      {backupChannels.slice(0, 3).map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => onSelectChannel(ch)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500 hover:text-slate-950"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {ch.cleanName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  onClick={togglePlay}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  className="h-full w-full cursor-pointer object-contain"
                />

                {loading && !errorMsg && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px]">
                    <div className="h-10 w-10 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
                    <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Connecting to Broadcast Feed...
                    </p>
                  </div>
                )}

                {errorMsg && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#060B0E]/92 p-5 text-center backdrop-blur-sm">
                    <PitchLineOverlay className="absolute inset-0 h-full w-full opacity-35" />
                    <div className="relative z-10 max-w-lg space-y-3">
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-amber-400/40 bg-amber-500/15 text-amber-300">
                        <AlertTriangle className="h-5 w-5" />
                      </div>
                      <h4 className="font-display text-base font-bold text-white">
                        Stream Unavailable on {channel.cleanName}
                      </h4>
                      <p className="text-xs leading-relaxed text-slate-300">
                        {errorMsg}
                      </p>
                      <div className="flex flex-wrap justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setReloadKey((k) => k + 1)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Retry Stream
                        </button>
                        {channel && !channel.isHttpStream && (
                          <button
                            type="button"
                            onClick={() => setUseProxy((p) => !p)}
                            className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                          >
                            {useProxy ? 'Try Direct Mode' : 'Try Server Proxy'}
                          </button>
                        )}
                      </div>

                      {quickBackups.length > 0 && (
                        <div className="pt-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Switch to Backup Football Channel
                          </p>
                          <div className="flex flex-wrap justify-center gap-1.5">
                            {quickBackups.map((bk) => (
                              <button
                                key={bk.id}
                                type="button"
                                onClick={() => onSelectChannel(bk, matchContext ?? undefined)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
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
              </>
            )}
          </div>

          {/* Custom Controls Bar */}
          {channel && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#080F14] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="rounded-lg bg-emerald-500 p-1.5 text-slate-950 transition hover:bg-emerald-400"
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
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 hover:text-white"
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4 text-rose-300" />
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
                  className="w-20 accent-emerald-400"
                />
              </div>

              <div className="flex items-center gap-2">
                {levels.length > 0 && (
                  <select
                    value={currentLevel}
                    onChange={(e) => handleLevelChange(Number(e.target.value))}
                    aria-label="Video quality"
                    className="rounded-lg border border-white/10 bg-[#0D161D] px-2.5 py-1 text-xs font-semibold text-slate-200 outline-none focus:border-emerald-400"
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
                  onClick={() => setReloadKey((k) => k + 1)}
                  title="Reload stream"
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handlePip}
                  title="Picture in Picture"
                  className="hidden rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white sm:inline-flex"
                >
                  <PictureInPicture2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setTheaterMode((t) => !t)}
                  title="Theater Mode"
                  className={`hidden rounded-lg border p-1.5 lg:inline-flex ${
                    theaterMode
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                  }`}
                >
                  <Monitor className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleFullscreen}
                  title="Fullscreen"
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white"
                >
                  <Maximize className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right-hand Matchday Zapper Sidebar */}
        {!theaterMode && (
          <aside className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#091117]/95 p-3.5 lg:col-span-4 xl:col-span-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                  Matchday Zapper
                </h3>
              </div>
              <span className="text-[11px] text-slate-400">Quick Switch</span>
            </div>

            {/* Live Football Fixtures in Sidebar */}
            {liveMatches.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                  Live Football &amp; Telecasters
                </p>
                {liveMatches.slice(0, 3).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-2.5"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="truncate text-slate-300">{m.leagueName}</span>
                      <span className="font-mono-num text-emerald-400">
                        LIVE {m.clock || m.statusDetail}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs font-bold text-white">
                      <span className="truncate">
                        {m.homeTeam.shortName} vs {m.awayTeam.shortName}
                      </span>
                      <span className="font-mono-num text-emerald-300">
                        {m.homeTeam.score}-{m.awayTeam.score}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {m.suggestedChannels.slice(0, 2).map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => onSelectChannel(ch, m)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500 hover:text-slate-950"
                        >
                          <Play className="h-2.5 w-2.5 fill-current" />
                          {ch.cleanName}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => onOpenMatchTelecasters(m)}
                        className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:text-white"
                      >
                        Telecasters
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Football Networks */}
            <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Top Football Networks
              </p>
              {backupChannels.slice(0, 7).map((ch) => {
                const active = channel?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectChannel(ch)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                      active
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-white'
                        : 'border-white/5 bg-white/[0.02] text-slate-300 hover:border-emerald-400/30 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-xs">{ch.countryFlag || '⚽'}</span>
                      <span className="truncate text-xs font-semibold">
                        {ch.cleanName}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono-num text-[10px] text-emerald-300">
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

import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { Channel, ProbeResult } from '../types';

interface CustomPlaylistModalProps {
  isOpen: boolean;
  currentCustomUrl: string;
  onClose: () => void;
  onApplyCustomUrl: (url: string) => void;
  onPlayDirectChannel: (channel: Channel, preferDirect?: boolean) => void;
}

interface SavedDirectStream {
  url: string;
  name: string;
  referrer?: string;
  userAgent?: string;
}

const SAVED_DIRECT_KEY = 'pitchcast_saved_direct_streams_v1';

function loadSavedDirectStreams(): SavedDirectStream[] {
  try {
    const raw = localStorage.getItem(SAVED_DIRECT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedDirectStream =>
        Boolean(item && typeof item.url === 'string' && typeof item.name === 'string')
    );
  } catch {
    return [];
  }
}

export const CustomPlaylistModal: React.FC<CustomPlaylistModalProps> = ({
  isOpen,
  currentCustomUrl,
  onClose,
  onApplyCustomUrl,
  onPlayDirectChannel,
}) => {
  const [activeTab, setActiveTab] = useState<'direct' | 'playlist'>(
    currentCustomUrl ? 'playlist' : 'direct'
  );

  // Direct stream form state
  const [directUrl, setDirectUrl] = useState('');
  const [directName, setDirectName] = useState('');
  const [referrerInput, setReferrerInput] = useState('');
  const [userAgentInput, setUserAgentInput] = useState('');
  const [showAdvancedHeaders, setShowAdvancedHeaders] = useState(false);
  const [directBusy, setDirectBusy] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);
  const [directProbeWarning, setDirectProbeWarning] = useState<{
    channel: Channel;
    reason: string;
  } | null>(null);
  const [savedDirectStreams, setSavedDirectStreams] = useState<SavedDirectStream[]>(() =>
    loadSavedDirectStreams()
  );

  // M3U playlist form state
  const [urlInput, setUrlInput] = useState(currentCustomUrl);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestSwitchToDirect, setSuggestSwitchToDirect] = useState(false);
  const [previewInfo, setPreviewInfo] = useState<{
    all: number;
    sports: number;
    football: number;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setUrlInput(currentCustomUrl);
      setDirectError(null);
      setDirectProbeWarning(null);
      setError(null);
      setSuggestSwitchToDirect(false);
    }
  }, [isOpen, currentCustomUrl]);

  if (!isOpen) return null;

  const persistSavedStreams = (next: SavedDirectStream[]) => {
    setSavedDirectStreams(next);
    try {
      localStorage.setItem(SAVED_DIRECT_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const registerAndLaunchDirectStream = async (
    payload: SavedDirectStream,
    allowPromptOnOffline: boolean
  ) => {
    setDirectBusy(true);
    setDirectError(null);
    setDirectProbeWarning(null);

    try {
      const res = await fetch('/api/channels/direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamUrl: payload.url,
          name: payload.name || undefined,
          headers:
            payload.referrer || payload.userAgent
              ? {
                  referrer: payload.referrer || undefined,
                  userAgent: payload.userAgent || undefined,
                }
              : undefined,
        }),
      });

      const data = (await res.json()) as {
        channel?: Channel;
        probe?: ProbeResult;
        error?: string;
      };
      if (!res.ok || !data.channel) {
        throw new Error(data.error || 'Unable to prepare stream URL');
      }

      const entry: SavedDirectStream = {
        url: data.channel.streamUrl,
        name: data.channel.cleanName,
        referrer: payload.referrer || undefined,
        userAgent: payload.userAgent || undefined,
      };
      const updated = [
        entry,
        ...savedDirectStreams.filter((item) => item.url !== entry.url),
      ].slice(0, 12);
      persistSavedStreams(updated);

      if (data.probe?.online || !allowPromptOnOffline) {
        onPlayDirectChannel(data.channel, false);
        onClose();
        return;
      }

      setDirectProbeWarning({
        channel: data.channel,
        reason: data.probe?.reason || 'Upstream blocked or unreachable from server',
      });
    } catch (err) {
      setDirectError(err instanceof Error ? err.message : 'Unable to register stream URL');
    } finally {
      setDirectBusy(false);
    }
  };

  const handleDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = directUrl.trim();
    if (!trimmed) {
      setDirectError('Please enter an HTTP or HTTPS stream URL (.m3u8).');
      return;
    }

    await registerAndLaunchDirectStream(
      {
        url: trimmed,
        name: directName.trim(),
        referrer: referrerInput.trim() || undefined,
        userAgent: userAgentInput.trim() || undefined,
      },
      true
    );
  };

  const handleRemoveSavedStream = (url: string) => {
    persistSavedStreams(savedDirectStreams.filter((item) => item.url !== url));
  };

  const handleTestAndSavePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      onApplyCustomUrl('');
      onClose();
      return;
    }

    setTesting(true);
    setError(null);
    setSuggestSwitchToDirect(false);
    setPreviewInfo(null);

    try {
      const res = await fetch('/api/sources/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.isDirectStream) {
          setSuggestSwitchToDirect(true);
        }
        throw new Error(data.error || 'Failed to validate M3U playlist');
      }
      setPreviewInfo(data.counts);
      onApplyCustomUrl(trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load playlist');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="studio-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-[var(--accent-live)]" />
            <h3 className="font-broadcast text-xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
              Custom Stream &amp; Playlist
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('direct')}
            className={`inline-flex items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'direct'
                ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Play Stream (.m3u8)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('playlist')}
            className={`inline-flex items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'playlist'
                ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            M3U Playlist (.m3u)
          </button>
        </div>

        {activeTab === 'direct' ? (
          <div className="mt-4 space-y-4">
            <form onSubmit={handleDirectSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="direct-stream-url"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
                >
                  Direct HLS / Media URL (.m3u8)
                </label>
                <input
                  id="direct-stream-url"
                  type="url"
                  required
                  value={directUrl}
                  onChange={(e) => setDirectUrl(e.target.value)}
                  placeholder="https://example.com/live/index.m3u8"
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
                />
              </div>

              <div>
                <label
                  htmlFor="direct-stream-name"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
                >
                  Channel Name (Optional)
                </label>
                <input
                  id="direct-stream-name"
                  type="text"
                  value={directName}
                  onChange={(e) => setDirectName(e.target.value)}
                  placeholder="e.g. Custom Football Feed"
                  maxLength={80}
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
                />
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvancedHeaders((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showAdvancedHeaders ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  Optional Request Headers (Referer / User-Agent)
                </button>

                {showAdvancedHeaders && (
                  <div className="mt-2 space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
                    <div>
                      <label
                        htmlFor="direct-stream-referrer"
                        className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                      >
                        Referer URL
                      </label>
                      <input
                        id="direct-stream-referrer"
                        type="url"
                        value={referrerInput}
                        onChange={(e) => setReferrerInput(e.target.value)}
                        placeholder="https://player-origin.example/"
                        className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="direct-stream-ua"
                        className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                      >
                        User-Agent
                      </label>
                      <input
                        id="direct-stream-ua"
                        type="text"
                        value={userAgentInput}
                        onChange={(e) => setUserAgentInput(e.target.value)}
                        placeholder="Optional custom User-Agent"
                        maxLength={240}
                        className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {directError && (
                <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                  {directError}
                </div>
              )}

              {directProbeWarning && (
                <div className="space-y-2 rounded-md border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-300">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div>
                      <p className="font-semibold">
                        Server probe reported: {directProbeWarning.reason}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        If the upstream server blocks server/datacenter IPs or Cloudflare, you can still test Direct Mode from your browser IP if CORS and HTTPS permit it.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onPlayDirectChannel(directProbeWarning.channel, true);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded bg-[var(--cta-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Try Direct Mode
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPlayDirectChannel(directProbeWarning.channel, false);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      Open in Proxy Anyway
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={directBusy}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--cta-bg)] px-4 py-2 text-xs font-bold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {directBusy ? 'Checking Stream...' : 'Test & Watch'}
                </button>
              </div>
            </form>

            {savedDirectStreams.length > 0 && (
              <div className="border-t border-[var(--border-hairline)] pt-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Saved Direct Streams
                </p>
                <div className="space-y-1.5">
                  {savedDirectStreams.map((item) => (
                    <div
                      key={item.url}
                      className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {item.name}
                        </p>
                        <p className="truncate text-[10px] text-[var(--text-muted)]">
                          {item.url}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={directBusy}
                          onClick={() => void registerAndLaunchDirectStream(item, true)}
                          className="inline-flex items-center gap-1 rounded bg-[var(--cta-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--cta-text)] hover:bg-[var(--cta-hover)] disabled:opacity-50"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          Watch
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSavedStream(item.url)}
                          aria-label={`Remove ${item.name}`}
                          className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-[var(--text-muted)] hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleTestAndSavePlaylist} className="mt-4 space-y-4">
            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-xs text-[var(--text-secondary)]">
              <span className="font-bold text-[var(--text-primary)]">Default Source:</span>{' '}
              <code className="break-all text-[var(--text-secondary)]">
                https://iptv-org.github.io/iptv/index.m3u
              </code>
            </div>

            <div>
              <label
                htmlFor="custom-m3u-url"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
              >
                Custom M3U Channel Directory URL (.m3u)
              </label>
              <input
                id="custom-m3u-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/my-football.m3u"
                className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            {error && (
              <div className="space-y-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                <p>{error}</p>
                {suggestSwitchToDirect && (
                  <button
                    type="button"
                    onClick={() => {
                      setDirectUrl(urlInput.trim());
                      setActiveTab('direct');
                    }}
                    className="inline-flex items-center gap-1 rounded bg-[var(--cta-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
                  >
                    <Radio className="h-3 w-3" />
                    Switch to Play Stream (.m3u8)
                  </button>
                )}
              </div>
            )}

            {previewInfo && (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
                Loaded {previewInfo.all} channels ({previewInfo.sports} sports,{' '}
                {previewInfo.football} football).
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setUrlInput('');
                  onApplyCustomUrl('');
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Use Default iptv-org
              </button>

              <button
                type="submit"
                disabled={testing}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--cta-bg)] px-4 py-2 text-xs font-bold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {testing ? 'Validating M3U...' : 'Save & Load'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

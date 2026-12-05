import React, { useState } from 'react';
import { Check, Link2, RotateCcw, X } from 'lucide-react';

interface CustomPlaylistModalProps {
  isOpen: boolean;
  currentCustomUrl: string;
  onClose: () => void;
  onApplyCustomUrl: (url: string) => void;
}

export const CustomPlaylistModal: React.FC<CustomPlaylistModalProps> = ({
  isOpen,
  currentCustomUrl,
  onClose,
  onApplyCustomUrl,
}) => {
  const [urlInput, setUrlInput] = useState(currentCustomUrl);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewInfo, setPreviewInfo] = useState<{
    all: number;
    sports: number;
    football: number;
  } | null>(null);

  if (!isOpen) return null;

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      onApplyCustomUrl('');
      onClose();
      return;
    }

    setTesting(true);
    setError(null);
    setPreviewInfo(null);

    try {
      const res = await fetch('/api/sources/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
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
      <div className="w-full max-w-lg rounded-2xl border border-emerald-500/25 bg-[#091016] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-lg font-bold text-white">
              IPTV Playlist Source
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleTestAndSave} className="mt-4 space-y-4">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-300">
            <span className="font-semibold text-emerald-400">Default Playlist:</span>{' '}
            <code className="break-all text-slate-200">
              https://iptv-org.github.io/iptv/index.m3u
            </code>
          </div>

          <div>
            <label
              htmlFor="custom-m3u-url"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Custom M3U / M3U8 Playlist URL (Optional)
            </label>
            <input
              id="custom-m3u-url"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/my-sports.m3u"
              className="w-full rounded-xl border border-white/15 bg-[#0C141A] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-400"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {previewInfo && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Use Default iptv-org
            </button>

            <button
              type="submit"
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {testing ? 'Validating M3U...' : 'Save & Load Playlist'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

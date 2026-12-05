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
      <div className="studio-panel w-full max-w-lg rounded-lg p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-[var(--accent-live)]" />
            <h3 className="font-broadcast text-xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
              IPTV Playlist Source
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

        <form onSubmit={handleTestAndSave} className="mt-4 space-y-4">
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
              Custom M3U / M3U8 Playlist URL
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
            <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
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
      </div>
    </div>
  );
};

import React from 'react';
import type { FootballMatch } from '../types';

interface ScoreTickerProps {
  matches: FootballMatch[];
  onSelectMatch: (match: FootballMatch) => void;
}

function shortTeamLabel(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  const last = words[words.length - 1];
  return last.slice(0, 3).toUpperCase();
}

export const ScoreTicker: React.FC<ScoreTickerProps> = ({
  matches,
  onSelectMatch,
}) => {
  if (!matches.length) return null;

  const tickerItems = matches.slice(0, 14);

  return (
    <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)]">
      <div className="mx-auto flex max-w-[1440px] items-center">
        <div className="hidden shrink-0 items-center gap-2 border-r border-[var(--border-hairline)] px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)] sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-live)]" />
          <span>Matchday Wire</span>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto px-3 py-1.5">
          {tickerItems.map((m) => {
            const kickoff = new Date(m.startTime).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });
            const isLive = m.status === 'live';

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMatch(m)}
                title={`${m.homeTeam.name} vs ${m.awayTeam.name} — Click for telecasters`}
                className="flex shrink-0 items-center gap-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
              >
                <span className="font-semibold text-[var(--text-primary)]">
                  {shortTeamLabel(m.homeTeam.shortName)}
                </span>
                {m.status === 'upcoming' ? (
                  <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                    {kickoff}
                  </span>
                ) : (
                  <span className="font-mono-num font-bold text-[var(--text-primary)]">
                    {m.homeTeam.score}-{m.awayTeam.score}
                  </span>
                )}
                <span className="font-semibold text-[var(--text-primary)]">
                  {shortTeamLabel(m.awayTeam.shortName)}
                </span>
                {isLive && (
                  <span className="rounded bg-[var(--accent-live)] px-1 py-0.5 font-mono-num text-[9px] font-bold text-white">
                    {m.clock || 'LIVE'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

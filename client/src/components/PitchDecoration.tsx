import React, { useState } from 'react';

export const BroadcastShieldIcon: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M6 5h20v12.5c0 6.2-4.2 10-10 12-5.8-2-10-5.8-10-12V5z"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <circle cx="16" cy="15" r="4" fill="currentColor" />
  </svg>
);

export function normalizeTeamColor(raw?: string, fallback = '#64748B'): string {
  if (!raw) return fallback;
  const cleaned = raw.replace(/^#/, '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`;
  }
  return fallback;
}

export const ChannelLogo: React.FC<{
  src?: string;
  alt?: string;
  name?: string;
  sizeClass?: string;
}> = ({ src, alt = '', name = 'TV', sizeClass = 'h-10 w-10' }) => {
  const [failed, setFailed] = useState(false);

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'TV';

  if (!src || failed) {
    return (
      <div
        className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] font-broadcast text-xs font-bold tracking-wider text-[var(--text-secondary)]`}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] object-contain p-1`}
    />
  );
};

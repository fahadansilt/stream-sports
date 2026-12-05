import React, { useState } from 'react';

export const FootballCrestIcon: React.FC<{ className?: string }> = ({
  className = 'w-6 h-6',
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="32" cy="32" r="27" stroke="currentColor" strokeWidth="3" />
    <polygon
      points="32,17 45,26.5 40,42 24,42 19,26.5"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path
      d="M32 5V17M32 59V48M5 24L19 26.5M59 24L45 26.5M12 52L24 42M52 52L40 42"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

/** Subtle tactical football pitch chalk-lines backdrop for spotlight & matchday headers */
export const PitchLineOverlay: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <svg
    viewBox="0 0 1200 400"
    preserveAspectRatio="xMidYMid slice"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`pointer-events-none select-none ${className}`}
    aria-hidden="true"
  >
    {/* Outer touchline & goal lines */}
    <rect
      x="24"
      y="20"
      width="1152"
      height="360"
      rx="10"
      stroke="rgba(16, 185, 129, 0.16)"
      strokeWidth="2"
    />
    {/* Halfway line */}
    <line
      x1="600"
      y1="20"
      x2="600"
      y2="380"
      stroke="rgba(16, 185, 129, 0.14)"
      strokeWidth="2"
    />
    {/* Center circle & spot */}
    <circle
      cx="600"
      cy="200"
      r="76"
      stroke="rgba(16, 185, 129, 0.16)"
      strokeWidth="2"
    />
    <circle cx="600" cy="200" r="4" fill="rgba(16, 185, 129, 0.25)" />
    {/* Left penalty area & 6-yard box */}
    <rect
      x="24"
      y="95"
      width="145"
      height="210"
      stroke="rgba(16, 185, 129, 0.12)"
      strokeWidth="2"
    />
    <rect
      x="24"
      y="145"
      width="56"
      height="110"
      stroke="rgba(16, 185, 129, 0.1)"
      strokeWidth="1.5"
    />
    <path
      d="M169 145 A58 58 0 0 1 169 255"
      stroke="rgba(16, 185, 129, 0.12)"
      strokeWidth="2"
    />
    {/* Right penalty area & 6-yard box */}
    <rect
      x="1031"
      y="95"
      width="145"
      height="210"
      stroke="rgba(16, 185, 129, 0.12)"
      strokeWidth="2"
    />
    <rect
      x="1120"
      y="145"
      width="56"
      height="110"
      stroke="rgba(16, 185, 129, 0.1)"
      strokeWidth="1.5"
    />
    <path
      d="M1031 145 A58 58 0 0 0 1031 255"
      stroke="rgba(16, 185, 129, 0.12)"
      strokeWidth="2"
    />
    {/* Corner arcs */}
    <path d="M24 38 A18 18 0 0 0 42 20" stroke="rgba(16, 185, 129, 0.16)" strokeWidth="2" />
    <path d="M1158 20 A18 18 0 0 0 1176 38" stroke="rgba(16, 185, 129, 0.16)" strokeWidth="2" />
    <path d="M42 380 A18 18 0 0 0 24 362" stroke="rgba(16, 185, 129, 0.16)" strokeWidth="2" />
    <path d="M1176 362 A18 18 0 0 0 1158 380" stroke="rgba(16, 185, 129, 0.16)" strokeWidth="2" />
  </svg>
);

export const ChannelLogo: React.FC<{
  src?: string;
  alt?: string;
  sizeClass?: string;
}> = ({ src, alt = '', sizeClass = 'h-11 w-11' }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-400`}
      >
        <FootballCrestIcon className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-xl border border-white/10 bg-white/[0.04] object-contain p-1.5`}
    />
  );
};

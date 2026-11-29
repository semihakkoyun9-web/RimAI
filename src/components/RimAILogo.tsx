import { useId } from 'react';

interface RimAILogoProps {
  className?: string;
}

/**
 * Custom geometric RimAI brand mark — luminous cyan-to-cobalt orbital rim with a sharp "R" prism core.
 * Uses React useId() so SVG gradient IDs never collide when multiple logos exist (e.g. hidden desktop sidebar on mobile).
 */
export function RimAILogo({ className = 'h-7 w-7' }: RimAILogoProps) {
  const uid = useId().replace(/:/g, '');
  const ringId = `rimai-ring-${uid}`;
  const coreId = `rimai-core-${uid}`;
  const glowId = `rimai-glow-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ringId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
        <linearGradient id={coreId} x1="20" y1="16" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#bae6fd" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#081226" stopOpacity="0.95" />
        </radialGradient>
      </defs>

      <rect x="4" y="4" width="56" height="56" rx="18" fill={`url(#${glowId})`} />

      <rect
        x="5.5"
        y="5.5"
        width="53"
        height="53"
        rx="16.5"
        stroke={`url(#${ringId})`}
        strokeWidth="2.5"
      />

      <path
        d="M15 21C19 14.5 26 11 34 11.5C43 12 50 18.5 51.5 27.5"
        stroke="#67e8f9"
        strokeOpacity="0.55"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      <path
        d="M21 46V19H34.5C39.8 19 43.5 22.2 43.5 27.2C43.5 31.1 41.1 33.9 37.3 34.9L44.5 46H38.1L31.7 35.6H26.4V46H21ZM26.4 31H33.9C36.6 31 38.2 29.6 38.2 27.3C38.2 25 36.6 23.6 33.9 23.6H26.4V31Z"
        fill={`url(#${coreId})`}
      />

      <circle cx="48" cy="17" r="3" fill="#67e8f9" />
    </svg>
  );
}

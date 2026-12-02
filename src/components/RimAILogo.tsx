import { useId } from 'react';

interface RimAILogoProps {
  className?: string;
}

/**
 * Minimalist, sculptural RimAI emblem (no heavy outer box — inspired by flagship AI marks).
 * A luminous bioluminescent ocean-blue orbital ring cradling a sharp 4-point celestial prism.
 */
export function RimAILogo({ className = 'h-7 w-7' }: RimAILogoProps) {
  const uid = useId().replace(/:/g, '');
  const gradPrimary = `rim-pri-${uid}`;
  const gradGlow = `rim-glw-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradPrimary} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="35%" stopColor="#38bdf8" />
          <stop offset="72%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
        <radialGradient id={gradGlow} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft bioluminescent aura */}
      <circle cx="32" cy="32" r="28" fill={`url(#${gradGlow})`} />

      {/* Open orbital rim arc (sleek, airy, no boxy frame) */}
      <path
        d="M49.5 19.5A22 22 0 1 0 53.5 34.5"
        stroke={`url(#${gradPrimary})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Sculptural 4-point bioluminescent prism core */}
      <path
        d="M32 13.5C33.4 23.6 40.4 30.6 50.5 32C40.4 33.4 33.4 40.4 32 50.5C30.6 40.4 23.6 33.4 13.5 32C23.6 30.6 30.6 23.6 32 13.5Z"
        fill={`url(#${gradPrimary})`}
      />

      {/* Pure ice-white inner core spark */}
      <circle cx="32" cy="32" r="3.2" fill="#f0f9ff" />

      {/* Tiny orbital satellite dot */}
      <circle cx="51.5" cy="21" r="2.6" fill="#7dd3fc" />
    </svg>
  );
}

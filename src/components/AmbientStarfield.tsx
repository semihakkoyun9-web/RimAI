import type { CSSProperties } from 'react';

interface YakamozMote {
  x: number;
  size: number;
  dur: string;
  delay: string;
  driftX: string;
  tone: 'sapphire' | 'ice' | 'cyan';
}

const YAKAMOZ_MOTES: YakamozMote[] = [
  { x: 5, size: 3.5, dur: '14s', delay: '-2s', driftX: '22px', tone: 'sapphire' },
  { x: 11, size: 2.5, dur: '11s', delay: '-6s', driftX: '-16px', tone: 'ice' },
  { x: 18, size: 4, dur: '17s', delay: '-9s', driftX: '18px', tone: 'cyan' },
  { x: 24, size: 3, dur: '13s', delay: '-3s', driftX: '-20px', tone: 'sapphire' },
  { x: 31, size: 4.5, dur: '19s', delay: '-12s', driftX: '24px', tone: 'ice' },
  { x: 38, size: 2.5, dur: '12s', delay: '-5s', driftX: '-14px', tone: 'cyan' },
  { x: 45, size: 3.5, dur: '16s', delay: '-8s', driftX: '16px', tone: 'sapphire' },
  { x: 52, size: 3, dur: '14s', delay: '-1s', driftX: '-18px', tone: 'ice' },
  { x: 59, size: 4, dur: '18s', delay: '-10s', driftX: '20px', tone: 'cyan' },
  { x: 66, size: 2.5, dur: '11s', delay: '-4s', driftX: '-15px', tone: 'sapphire' },
  { x: 73, size: 4.5, dur: '20s', delay: '-13s', driftX: '22px', tone: 'ice' },
  { x: 80, size: 3, dur: '15s', delay: '-7s', driftX: '-19px', tone: 'cyan' },
  { x: 87, size: 3.5, dur: '16s', delay: '-11s', driftX: '15px', tone: 'sapphire' },
  { x: 94, size: 2.5, dur: '12s', delay: '-3s', driftX: '-14px', tone: 'ice' },
  { x: 15, size: 2, dur: '9.5s', delay: '-5s', driftX: '12px', tone: 'ice' },
  { x: 42, size: 2, dur: '10.5s', delay: '-7s', driftX: '-12px', tone: 'cyan' },
  { x: 69, size: 2, dur: '10s', delay: '-2s', driftX: '14px', tone: 'sapphire' },
  { x: 89, size: 2, dur: '11.5s', delay: '-8s', driftX: '-10px', tone: 'ice' },
];

/**
 * Minimalist Deep-Ocean Bioluminescence (Yakamoz & Sapphire Abyss):
 * Clean dark midnight-ocean canvas with a centered breathing sapphire aura,
 * drifting translucent bioluminescent jellyfish, shimmering yakamoz current ribbons,
 * and rising electric-blue plankton motes.
 */
export function AmbientStarfield() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden select-none bg-[#030712]"
    >
      {/* Subtle minimalist Gemini-style centered deep-ocean sapphire aura */}
      <div className="animate-aurora absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[540px] w-[760px] rounded-full bg-blue-600/18 blur-[145px]" />
      <div className="animate-aurora-alt absolute -top-28 left-1/3 h-[380px] w-[460px] rounded-full bg-sky-500/14 blur-[130px]" />
      <div className="animate-aurora-alt absolute -bottom-24 right-1/4 h-[360px] w-[520px] rounded-full bg-indigo-600/14 blur-[135px]" />

      {/* Delicate swaying underwater ocean light beam from above */}
      <div
        className="animate-caustic-sway absolute -top-24 left-[36%] h-[74vh] w-64 -rotate-6 bg-gradient-to-b from-sky-400/14 via-blue-500/6 to-transparent blur-3xl"
        style={{ '--caustic-dur': '12s' } as CSSProperties}
      />

      {/* Ethereal Translucent Bioluminescent Jellyfish #1 (Right Deep Ocean) */}
      <svg
        viewBox="0 0 180 240"
        fill="none"
        className="animate-jelly-float absolute right-[8%] top-[14%] h-44 w-32 md:h-56 md:w-44 opacity-30"
        style={{ '--jelly-dur': '15s' } as CSSProperties}
      >
        <defs>
          <radialGradient id="jellyBell1" cx="50%" cy="35%" r="60%">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.06" />
          </radialGradient>
          <linearGradient id="jellyTent1" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M28 84C28 42 56 18 90 18C124 18 152 42 152 84C135 94 114 90 90 94C66 90 45 94 28 84Z"
          fill="url(#jellyBell1)"
          stroke="#7dd3fc"
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />
        <path
          d="M52 72C60 50 74 36 90 36C106 36 120 50 128 72"
          stroke="#e0f2fe"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M54 90C46 130 64 166 50 218M76 94C72 140 88 175 78 230M104 94C110 138 96 176 108 228M126 90C136 132 118 168 132 214"
          stroke="url(#jellyTent1)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>

      {/* Ethereal Translucent Bioluminescent Jellyfish #2 (Left Abyssal Drift) */}
      <svg
        viewBox="0 0 180 240"
        fill="none"
        className="animate-jelly-float-alt hidden sm:block absolute left-[12%] bottom-[16%] h-36 w-28 opacity-22"
        style={{ '--jelly-dur': '19s', animationDelay: '-6s' } as CSSProperties}
      >
        <defs>
          <radialGradient id="jellyBell2" cx="50%" cy="35%" r="60%">
            <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.78" />
            <stop offset="55%" stopColor="#2563eb" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.05" />
          </radialGradient>
        </defs>
        <path
          d="M34 82C34 44 59 22 90 22C121 22 146 44 146 82C130 92 110 88 90 92C70 88 50 92 34 82Z"
          fill="url(#jellyBell2)"
          stroke="#60a5fa"
          strokeOpacity="0.5"
          strokeWidth="1.2"
        />
        <path
          d="M62 90C56 128 70 162 60 210M90 92C86 136 98 174 90 224M118 90C124 128 110 162 120 208"
          stroke="#60a5fa"
          strokeOpacity="0.38"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>

      {/* Shimmering Yakamoz Electric-Blue Bioluminescent Shoreline Current Ribbon */}
      <svg
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        className="animate-bio-wave absolute bottom-0 left-0 h-32 w-[124%] -ml-[12%] opacity-45"
      >
        <defs>
          <linearGradient id="yakamozLine" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0" />
            <stop offset="28%" stopColor="#38bdf8" stopOpacity="0.65" />
            <stop offset="52%" stopColor="#e0f2fe" stopOpacity="0.9" />
            <stop offset="76%" stopColor="#3b82f6" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="yakamozFill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#030712" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0,120 C260,65 520,170 780,105 C1040,40 1240,150 1440,95 L1440,240 L0,240 Z"
          fill="url(#yakamozFill)"
        />
        <path
          d="M0,120 C260,65 520,170 780,105 C1040,40 1240,150 1440,95"
          stroke="url(#yakamozLine)"
          strokeWidth="2"
          fill="none"
        />
        <path
          d="M0,155 C300,115 580,195 880,140 C1120,95 1290,175 1440,135"
          stroke="url(#yakamozLine)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          fill="none"
        />
      </svg>

      {/* Rising Electric-Blue Yakamoz Bioluminescent Plankton Motes */}
      {YAKAMOZ_MOTES.map((m, idx) => (
        <span
          key={idx}
          className={
            m.tone === 'ice'
              ? 'animate-bio-rise absolute bottom-[-20px] rounded-full bg-sky-100/95 shadow-[0_0_12px_3px_rgba(147,197,253,0.9)]'
              : m.tone === 'cyan'
                ? 'animate-bio-rise absolute bottom-[-20px] rounded-full bg-sky-400/90 shadow-[0_0_14px_3px_rgba(56,189,248,0.85)]'
                : 'animate-bio-rise absolute bottom-[-20px] rounded-full bg-blue-400/90 shadow-[0_0_14px_3px_rgba(59,130,246,0.9)]'
          }
          style={
            {
              left: `${m.x}%`,
              width: `${m.size}px`,
              height: `${m.size}px`,
              '--bio-dur': m.dur,
              '--bio-delay': m.delay,
              '--bio-drift': m.driftX,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

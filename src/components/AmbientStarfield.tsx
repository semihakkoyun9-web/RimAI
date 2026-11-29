import type { CSSProperties } from 'react';

const STARS = [
  { x: 8, y: 12, size: 2, dur: '3.8s', delay: '0.2s' },
  { x: 16, y: 28, size: 1.5, dur: '5.1s', delay: '1.1s' },
  { x: 24, y: 9, size: 2.5, dur: '4.4s', delay: '0.6s' },
  { x: 31, y: 42, size: 1.5, dur: '6.2s', delay: '2.0s' },
  { x: 39, y: 18, size: 2, dur: '4.9s', delay: '0.4s' },
  { x: 46, y: 66, size: 1.5, dur: '5.5s', delay: '1.7s' },
  { x: 52, y: 11, size: 2.5, dur: '3.9s', delay: '0.9s' },
  { x: 59, y: 34, size: 1.5, dur: '5.8s', delay: '2.4s' },
  { x: 67, y: 15, size: 2, dur: '4.2s', delay: '0.3s' },
  { x: 74, y: 48, size: 2, dur: '5.3s', delay: '1.5s' },
  { x: 81, y: 22, size: 2.5, dur: '4.0s', delay: '0.8s' },
  { x: 89, y: 14, size: 1.5, dur: '6.0s', delay: '2.2s' },
  { x: 93, y: 39, size: 2, dur: '4.7s', delay: '1.2s' },
  { x: 12, y: 58, size: 2, dur: '5.0s', delay: '0.7s' },
  { x: 21, y: 76, size: 1.5, dur: '4.3s', delay: '1.9s' },
  { x: 34, y: 84, size: 2, dur: '5.7s', delay: '0.5s' },
  { x: 48, y: 88, size: 1.5, dur: '4.6s', delay: '2.1s' },
  { x: 63, y: 74, size: 2, dur: '5.2s', delay: '1.0s' },
  { x: 77, y: 82, size: 2.5, dur: '4.1s', delay: '1.6s' },
  { x: 87, y: 68, size: 1.5, dur: '5.9s', delay: '0.3s' },
  { x: 94, y: 86, size: 2, dur: '4.5s', delay: '1.4s' },
  { x: 6, y: 88, size: 1.5, dur: '5.4s', delay: '2.6s' },
];

export function AmbientStarfield() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden select-none"
    >
      {/* Living breathing blue / cyan aurora clouds */}
      <div className="animate-aurora absolute -top-32 left-1/4 h-[460px] w-[520px] rounded-full bg-sky-500/18 blur-[120px]" />
      <div className="animate-aurora-alt absolute bottom-0 right-1/5 h-[420px] w-[480px] rounded-full bg-blue-600/16 blur-[130px]" />
      <div className="animate-aurora absolute top-1/2 -left-24 h-[320px] w-[360px] rounded-full bg-cyan-400/10 blur-[110px]" />

      {/* Gentle twinkling deep-space stars */}
      {STARS.map((s, idx) => (
        <span
          key={idx}
          className="animate-star absolute rounded-full bg-cyan-100 shadow-[0_0_8px_rgba(125,211,252,0.85)]"
          style={
            {
              left: `${s.x}%`,
              top: `${s.y}%`,
              width: `${s.size}px`,
              height: `${s.size}px`,
              '--twinkle-dur': s.dur,
              '--twinkle-delay': s.delay,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

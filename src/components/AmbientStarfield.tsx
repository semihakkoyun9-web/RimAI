import type { CSSProperties } from 'react';

interface BioParticle {
  x: number;
  size: number;
  dur: string;
  delay: string;
  driftX: string;
  kind: 'spore' | 'bubble' | 'emerald';
}

const BIO_PARTICLES: BioParticle[] = [
  { x: 6, size: 5, dur: '15s', delay: '-2s', driftX: '18px', kind: 'spore' },
  { x: 13, size: 8, dur: '19s', delay: '-8s', driftX: '-22px', kind: 'bubble' },
  { x: 19, size: 4, dur: '13s', delay: '-4s', driftX: '14px', kind: 'emerald' },
  { x: 26, size: 6, dur: '17s', delay: '-11s', driftX: '-16px', kind: 'spore' },
  { x: 33, size: 9, dur: '22s', delay: '-5s', driftX: '24px', kind: 'bubble' },
  { x: 41, size: 4, dur: '14s', delay: '-9s', driftX: '-14px', kind: 'emerald' },
  { x: 48, size: 6, dur: '18s', delay: '-1s', driftX: '20px', kind: 'spore' },
  { x: 54, size: 7, dur: '20s', delay: '-14s', driftX: '-18px', kind: 'bubble' },
  { x: 61, size: 5, dur: '16s', delay: '-6s', driftX: '16px', kind: 'emerald' },
  { x: 68, size: 4, dur: '12s', delay: '-3s', driftX: '-12px', kind: 'spore' },
  { x: 74, size: 10, dur: '24s', delay: '-10s', driftX: '22px', kind: 'bubble' },
  { x: 80, size: 5, dur: '15s', delay: '-7s', driftX: '-20px', kind: 'emerald' },
  { x: 87, size: 6, dur: '18s', delay: '-13s', driftX: '15px', kind: 'spore' },
  { x: 93, size: 8, dur: '21s', delay: '-4s', driftX: '-16px', kind: 'bubble' },
  { x: 22, size: 3.5, dur: '11s', delay: '-6s', driftX: '10px', kind: 'spore' },
  { x: 71, size: 3.5, dur: '13s', delay: '-9s', driftX: '-12px', kind: 'emerald' },
];

/**
 * Bioluminescent Deep-Sea ambient background:
 * Abyssal ocean gradient, swaying underwater caustic light shafts,
 * breathing bioluminescent currents, and rising glowing plankton spores & bubbles.
 */
export function AmbientStarfield() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden select-none bg-gradient-to-b from-[#031822] via-[#020f17] to-[#01070d]"
    >
      {/* Gently swaying underwater caustic light rays from the surface */}
      <div
        className="animate-caustic-sway absolute -top-24 left-[12%] h-[78vh] w-40 -rotate-12 bg-gradient-to-b from-teal-300/18 via-cyan-400/8 to-transparent blur-2xl"
        style={{ '--caustic-dur': '11s' } as CSSProperties}
      />
      <div
        className="animate-caustic-sway absolute -top-28 left-[46%] h-[85vh] w-56 rotate-6 bg-gradient-to-b from-emerald-300/14 via-teal-400/7 to-transparent blur-3xl"
        style={{ '--caustic-dur': '14s', animationDelay: '-4s' } as CSSProperties}
      />
      <div
        className="animate-caustic-sway absolute -top-20 right-[10%] h-[72vh] w-44 rotate-12 bg-gradient-to-b from-cyan-300/16 via-teal-500/6 to-transparent blur-2xl"
        style={{ '--caustic-dur': '13s', animationDelay: '-7s' } as CSSProperties}
      />

      {/* Deep-sea bioluminescent current clouds */}
      <div className="animate-aurora absolute -top-24 left-1/4 h-[460px] w-[520px] rounded-full bg-teal-400/18 blur-[125px]" />
      <div className="animate-aurora-alt absolute top-1/3 left-1/2 -translate-x-1/2 h-[320px] w-[440px] rounded-full bg-emerald-300/[0.08] blur-[115px]" />
      <div className="animate-aurora-alt absolute bottom-0 right-1/6 h-[420px] w-[500px] rounded-full bg-cyan-500/16 blur-[130px]" />
      <div className="animate-aurora absolute top-1/2 -left-24 h-[340px] w-[380px] rounded-full bg-teal-300/14 blur-[115px]" />

      {/* Undulating translucent bioluminescent deep-sea current waves */}
      <svg
        viewBox="0 0 1440 500"
        preserveAspectRatio="none"
        className="animate-bio-wave absolute bottom-0 left-0 h-[42vh] w-[120%] -ml-[10%] opacity-30"
      >
        <defs>
          <linearGradient id="bioWaveGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#14b8a6" stopOpacity="0" />
            <stop offset="35%" stopColor="#2dd4bf" stopOpacity="0.45" />
            <stop offset="65%" stopColor="#34d399" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bioWaveGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0" />
            <stop offset="45%" stopColor="#5eead4" stopOpacity="0.32" />
            <stop offset="80%" stopColor="#0d9488" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0,260 C240,180 480,340 720,250 C960,160 1200,320 1440,230 L1440,500 L0,500 Z"
          fill="url(#bioWaveGrad1)"
        />
        <path
          d="M0,330 C300,260 540,400 840,310 C1080,240 1260,360 1440,300 L1440,500 L0,500 Z"
          fill="url(#bioWaveGrad2)"
        />
      </svg>

      {/* Rising bioluminescent plankton spores & deep-sea micro-bubbles */}
      {BIO_PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className={
            p.kind === 'bubble'
              ? 'animate-bio-rise absolute bottom-[-24px] rounded-full border border-teal-200/45 bg-teal-300/10 shadow-[inset_0_1px_2px_rgba(240,253,250,0.6),0_0_10px_rgba(45,212,191,0.35)]'
              : p.kind === 'emerald'
                ? 'animate-bio-rise absolute bottom-[-24px] rounded-full bg-emerald-300/85 shadow-[0_0_14px_3px_rgba(52,211,153,0.75)]'
                : 'animate-bio-rise absolute bottom-[-24px] rounded-full bg-teal-200/90 shadow-[0_0_14px_3px_rgba(45,212,191,0.8)]'
          }
          style={
            {
              left: `${p.x}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              '--bio-dur': p.dur,
              '--bio-delay': p.delay,
              '--bio-drift': p.driftX,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

import { useEffect, useRef } from 'react';

/**
 * Pure Subtle Underwater Bioluminescent Ocean Effect (Canvas + SVG Water Caustics):
 * No bubbles, no jellyfish, no stars — just an unmistakable, gentle underwater
 * feeling with real-time flowing bioluminescent blue water ripples, shimmering
 * yakamoz wave crests, and soft refracted underwater light caustics.
 */
export function AmbientStarfield() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let width = 0;
    let height = 0;

    // Render at a gentle internal resolution for silky-smooth, organic water softness & low CPU
    const SCALE = 0.32;
    let cw = 1;
    let ch = 1;
    let imgData: ImageData | null = null;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      cw = Math.max(120, Math.floor(width * SCALE));
      ch = Math.max(80, Math.floor(height * SCALE));
      canvas.width = cw;
      canvas.height = ch;
      imgData = ctx.createImageData(cw, ch);
    };

    resize();
    window.addEventListener('resize', resize);

    let t = 0;
    const renderFrame = () => {
      if (!imgData) return;
      const data = imgData.data;

      // Subtle, unmistakable underwater caustics + bioluminescent yakamoz water shimmer
      for (let y = 0; y < ch; y++) {
        const ny = y / ch;
        // Underwater depth gradient: lighter sunlit/bioluminescent surface above, deeper ocean abyss below,
        // plus a soft bioluminescent yakamoz glow along the lower water currents.
        const surfaceDepth = Math.pow(1 - ny, 1.55);
        const yakamozBand = Math.exp(-Math.pow((ny - 0.82) / 0.24, 2));

        for (let x = 0; x < cw; x++) {
          const nx = x / cw;

          // Layered organic underwater caustic interference waves (domain-warped water refraction)
          const wx = nx * 5.2 + Math.sin(ny * 4.4 + t * 0.42) * 0.45;
          const wy = ny * 4.6 + Math.cos(nx * 3.8 - t * 0.36) * 0.42;

          const w1 = Math.sin(wx * 2.6 + wy * 1.9 + t * 0.65);
          const w2 = Math.sin(wx * 3.4 - wy * 2.8 - t * 0.52);
          const w3 = Math.cos((wx + wy) * 3.9 + t * 0.48);

          // Sharp caustic ridge lines (classic underwater swimming-pool / deep-ocean light web)
          const causticRaw = 1 - Math.abs(w1 + w2 * 0.72 + w3 * 0.55) / 2.27;
          const caustic = Math.pow(Math.max(0, causticRaw), 4.2);

          // Flowing bioluminescent water wave crests (like glowing blue yakamoz ripples)
          const ripple =
            Math.sin(nx * 7.5 + ny * 3.2 - t * 0.78 + Math.sin(ny * 6.0 + t * 0.35) * 0.9) * 0.5 +
            0.5;
          const yakamozGlow = Math.pow(ripple, 5.0) * yakamozBand * 0.55;

          // Combine gentle, dark underwater lighting (whisper-subtle so it never strains the eyes)
          const intensity = caustic * (0.16 + surfaceDepth * 0.24) + yakamozGlow * 0.65;

          // Ultra-deep midnight ocean base + subdued bioluminescent sapphire/cyan crests
          const r = Math.min(255, Math.floor(2 + surfaceDepth * 3 + intensity * 38));
          const g = Math.min(255, Math.floor(5 + surfaceDepth * 12 + intensity * 105));
          const b = Math.min(255, Math.floor(12 + surfaceDepth * 26 + intensity * 175));

          const idx = (y * cw + x) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }

      ctx.putImageData(imgData, 0, 0);

      if (!prefersReduced) {
        t += 0.022;
        animId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      window.removeEventListener('resize', resize);
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden select-none bg-[#02050d]"
    >
      {/* Real-time subtle dark underwater caustics & bioluminescent water ripple canvas */}
      <canvas
        ref={canvasRef}
        className="h-full w-full object-cover opacity-36 blur-[2px] scale-[1.02]"
      />

      {/* Very soft diagonal underwater refraction shafts */}
      <div
        className="animate-caustic-sway absolute -top-24 left-[18%] h-[72vh] w-64 -rotate-12 bg-gradient-to-b from-sky-300/[0.06] via-blue-500/[0.025] to-transparent blur-3xl"
        style={{ '--caustic-dur': '12s' } as React.CSSProperties}
      />
      <div
        className="animate-caustic-sway absolute -top-28 right-[20%] h-[68vh] w-56 rotate-8 bg-gradient-to-b from-cyan-300/[0.05] via-blue-600/[0.02] to-transparent blur-3xl"
        style={{ '--caustic-dur': '15s', animationDelay: '-5s' } as React.CSSProperties}
      />

      {/* Deep calm dark ocean veil + vignette so the screen is ultra-comfortable on the eyes */}
      <div className="absolute inset-0 bg-[#02050d]/42" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,transparent_12%,rgba(2,5,13,0.78)_100%)]" />
    </div>
  );
}

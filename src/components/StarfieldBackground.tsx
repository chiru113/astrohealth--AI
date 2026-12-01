import { useEffect, useRef } from 'react';
import type { AppMode } from '../types/astrohealth.ts';
import { MEDIA_ASSETS } from '../assets/media.ts';

export function StarfieldBackground({ appMode = 'space' }: { appMode?: AppMode }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationId = 0;

    interface Star {
      x: number;
      y: number;
      r: number;
      alpha: number;
      delta: number;
    }

    let stars: Star[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(110, Math.floor((window.innerWidth * window.innerHeight) / 16000));
      stars = Array.from({ length: count }, (_, i) => ({
        x: (((i * 7919) % 1000) / 1000) * window.innerWidth,
        y: (((i * 6271) % 1000) / 1000) * window.innerHeight,
        r: i % 7 === 0 ? 1.4 : 0.85,
        alpha: 0.16 + ((i * 31) % 10) * 0.04,
        delta: (i % 2 === 0 ? 1 : -1) * (0.002 + (i % 5) * 0.0008),
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (const s of stars) {
        if (!prefersReducedMotion) {
          s.alpha += s.delta;
          if (s.alpha > 0.55 || s.alpha < 0.12) {
            s.delta *= -1;
          }
        }
        ctx.fillStyle = `rgba(186, 230, 253, ${s.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!prefersReducedMotion) {
        animationId = requestAnimationFrame(draw);
      }
    };

    resize();
    draw();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (animationId) cancelAnimationFrame(animationId);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {appMode === 'earth' ? (
        <>
          <img
            src={MEDIA_ASSETS.earthModeBackdrop}
            alt=""
            className="h-full w-full object-cover opacity-25 scale-105 transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#070B14]/85 via-[#07090E]/82 to-[#060911]/95" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.14),transparent_55%)]" />
        </>
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(6,182,212,0.09),transparent_48%),radial-gradient(ellipse_at_bottom_left,rgba(59,130,246,0.08),transparent_52%)]" />
      )}
      <canvas
        ref={canvasRef}
        className={`block h-full w-full ${appMode === 'earth' ? 'opacity-35' : 'opacity-85'}`}
      />
    </div>
  );
}

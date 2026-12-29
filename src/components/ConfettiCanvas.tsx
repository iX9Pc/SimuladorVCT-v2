import { useEffect, useRef } from "react";

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface ConfettiCanvasProps {
  active: boolean;
  accentColor?: string;
  secondaryColor?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Lightweight GPU-friendly canvas confetti burst for official title celebrations.
 * Automatically honors prefers-reduced-motion and cleans up on unmount.
 */
export function ConfettiCanvas({
  active,
  accentColor = "#F5B731",
  secondaryColor = "#38BDF8",
  durationMs = 3600,
  className = "fixed inset-0 z-50"
}: ConfettiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    if (typeof window === "undefined") return;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduceMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const palette = [
      accentColor,
      secondaryColor,
      "#F5B731",
      "#FDE68A",
      "#F8FAFC",
      "#EF4444"
    ];

    const particles: ConfettiParticle[] = [];
    const spawnBurst = (originX: number, originY: number, dirBias: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + dirBias + (Math.random() - 0.5) * 1.15;
        const speed = 5.5 + Math.random() * 10.5;
        particles.push({
          x: originX + (Math.random() - 0.5) * 40,
          y: originY + (Math.random() - 0.5) * 20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - Math.random() * 2.5,
          w: 6 + Math.random() * 6,
          h: 3.5 + Math.random() * 4,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.22,
          tilt: Math.random() * Math.PI * 2,
          vTilt: 0.08 + Math.random() * 0.14,
          alpha: 1,
          life: 0,
          maxLife: durationMs * (0.72 + Math.random() * 0.35)
        });
      }
    };

    // Dual side cannons + celebratory top shower
    spawnBurst(width * 0.16, height * 0.62, 0.42, 42);
    spawnBurst(width * 0.84, height * 0.62, -0.42, 42);
    spawnBurst(width * 0.5, height * 0.18, 0, 36);

    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now: number) => {
      const dt = Math.min(34, now - lastTime);
      const step = dt / 16.67;
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      let aliveCount = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife || p.y > height + 40) continue;

        aliveCount++;
        p.vy += 0.22 * step; // gravity
        p.vx *= Math.pow(0.985, step); // air drag
        p.vy *= Math.pow(0.992, step);
        p.x += p.vx * step + Math.sin(p.tilt) * 0.65 * step;
        p.y += p.vy * step;
        p.rotation += p.vRot * step;
        p.tilt += p.vTilt * step;

        const progress = p.life / p.maxLife;
        p.alpha = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const scaleY = Math.cos(p.tilt);
        ctx.scale(1, Math.max(0.18, Math.abs(scaleY)));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (aliveCount > 0 && now - startTime < durationMs + 900) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [active, accentColor, secondaryColor, durationMs]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
    />
  );
}

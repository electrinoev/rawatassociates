import React, { useEffect, useRef } from 'react';
import { ActiveFestivalState } from '../data/festivals';

interface FestivalCanvas3DProps {
  activeFestival: ActiveFestivalState | null;
  enabled: boolean;
}

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
  kind: 'orb' | 'spark' | 'petal' | 'diya' | 'flake' | 'ribbon' | 'lantern' | 'star' | 'kite' | 'heart' | 'leaf';
}

export const FestivalCanvas3D: React.FC<FestivalCanvas3DProps> = ({ activeFestival, enabled }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled || !activeFestival) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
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
    window.addEventListener('resize', resize);

    const type = activeFestival.festival.particleType;
    const isFullDay = activeFestival.isExactDay;
    const count = isFullDay ? 68 : 26;
    const particles: Particle3D[] = [];

    const palettes: Record<typeof type, string[]> = {
      fireworks: ['#FDE68A', '#F59E0B', '#34D399', '#F472B6', '#38BDF8'],
      diyas: ['#FBBF24', '#F59E0B', '#FB923C', '#FEF08A', '#EA580C'],
      colors: ['#EC4899', '#8B5CF6', '#F59E0B', '#10B981', '#06B6D4'],
      snow: ['#FFFFFF', '#E2E8F0', '#BAE6FD'],
      petals: ['#F43F5E', '#FB7185', '#FBBF24', '#F97316'],
      lanterns: ['#FCD34D', '#F59E0B', '#34D399', '#FB923C'],
      confetti: ['#10B981', '#F59E0B', '#3B82F6', '#EC4899'],
      tricolor: ['#FF9933', '#FFFFFF', '#138808'],
      stars: ['#FDE047', '#FBBF24', '#E0F2FE', '#A7F3D0'],
      kites: ['#F97316', '#0EA5E9', '#EC4899', '#EAB308', '#10B981'],
      hearts: ['#F43F5E', '#FB7185', '#EC4899', '#FDA4AF'],
      leaves: ['#16A34A', '#65A30D', '#F59E0B', '#EA580C'],
    };

    const colors = palettes[type];
    const randColor = () => colors[Math.floor(Math.random() * colors.length)];

    const spawnBurst = (cx: number, cy: number) => {
      const burstColor = randColor();
      const sparks = isFullDay ? 18 : 8;
      for (let i = 0; i < sparks; i++) {
        const angle = (Math.PI * 2 * i) / sparks + Math.random() * 0.2;
        const speed = 1.2 + Math.random() * 2.8;
        particles.push({
          x: cx,
          y: cy,
          z: 0.4 + Math.random() * 0.8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          vz: (Math.random() - 0.5) * 0.012,
          size: 2.2 + Math.random() * 2.5,
          color: burstColor,
          alpha: 0.92,
          rot: 0,
          vrot: 0,
          life: 0,
          maxLife: 55 + Math.random() * 35,
          kind: 'spark',
        });
      }
    };

    const createParticle = (initial = false): Particle3D => {
      const kindMap: Record<typeof type, Particle3D['kind']> = {
        fireworks: 'orb',
        diyas: 'diya',
        colors: 'orb',
        snow: 'flake',
        petals: 'petal',
        lanterns: 'lantern',
        confetti: 'ribbon',
        tricolor: 'ribbon',
        stars: 'star',
        kites: 'kite',
        hearts: 'heart',
        leaves: 'leaf',
      };
      const kind = kindMap[type];
      const rises = kind === 'diya' || kind === 'lantern' || kind === 'kite';
      return {
        x: Math.random() * width,
        y: initial ? Math.random() * height : rises ? height + 24 : -24,
        z: 0.35 + Math.random() * 1.1, // 3D depth factor
        vx: (Math.random() - 0.5) * (type === 'colors' ? 1.4 : 0.75),
        vy: rises
          ? -(0.45 + Math.random() * (isFullDay ? 1.1 : 0.55))
          : 0.35 + Math.random() * (isFullDay ? 1.25 : 0.65),
        vz: (Math.random() - 0.5) * 0.004,
        size: kind === 'diya' || kind === 'lantern' ? 6 + Math.random() * 5 : type === 'colors' ? 8 + Math.random() * 10 : 4 + Math.random() * 5,
        color: randColor(),
        alpha: isFullDay ? 0.52 + Math.random() * 0.32 : 0.25 + Math.random() * 0.22,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.06,
        life: 0,
        maxLife: 9999,
        kind,
      };
    };

    for (let i = 0; i < count; i++) {
      particles.push(createParticle(true));
    }

    let frame = 0;
    const render = () => {
      frame += 1;
      ctx.clearRect(0, 0, width, height);

      // Unique exact-day New Year / Diwali burst rhythm
      if (isFullDay && type === 'fireworks' && frame % 95 === 0) {
        spawnBurst(width * (0.18 + Math.random() * 0.64), height * (0.15 + Math.random() * 0.35));
      } else if (isFullDay && type === 'diyas' && frame % 120 === 0) {
        spawnBurst(width * (0.2 + Math.random() * 0.6), height * (0.2 + Math.random() * 0.3));
      } else if (!isFullDay && type === 'fireworks' && frame % 190 === 0) {
        spawnBurst(width * (0.2 + Math.random() * 0.6), height * (0.18 + Math.random() * 0.25));
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * p.z;
        p.y += p.vy * p.z;
        p.z = Math.max(0.25, Math.min(1.5, p.z + p.vz));
        p.rot += p.vrot;
        p.life += 1;

        if (p.kind === 'spark') {
          p.vy += 0.035;
          p.alpha = Math.max(0, 1 - p.life / p.maxLife);
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
        } else {
          if (p.kind === 'diya' || p.kind === 'lantern' || p.kind === 'kite') {
            p.x += Math.sin(frame * 0.02 + i) * (p.kind === 'kite' ? 0.65 : 0.35);
            if (p.y < -40) Object.assign(p, createParticle(false));
          } else {
            p.x += Math.sin(frame * 0.015 + i * 1.4) * 0.4;
            if (p.y > height + 40) Object.assign(p, createParticle(false));
          }
          if (p.x < -40) p.x = width + 30;
          if (p.x > width + 40) p.x = -30;
        }

        const r = p.size * p.z;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;

        if (p.kind === 'spark' || p.kind === 'orb') {
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * (type === 'colors' ? 2.1 : 1.4));
          grad.addColorStop(0, p.color);
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, r * (type === 'colors' ? 2.1 : 1.4), 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'diya') {
          // 3D glowing diya base + flickering flame
          ctx.rotate(-p.rot);
          const glow = ctx.createRadialGradient(0, -r * 0.5, 0, 0, -r * 0.5, r * 2.4);
          glow.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
          glow.addColorStop(1, 'transparent');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, -r * 0.5, r * 2.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#9A3412';
          ctx.beginPath();
          ctx.ellipse(0, r * 0.15, r * 0.9, r * 0.42, 0, 0, Math.PI);
          ctx.fill();

          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          const flicker = 1 + Math.sin(frame * 0.25 + i) * 0.18;
          ctx.ellipse(0, -r * 0.45, r * 0.28, r * 0.62 * flicker, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'lantern') {
          ctx.rotate(-p.rot);
          const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
          glow.addColorStop(0, `${p.color}66`);
          glow.addColorStop(1, 'transparent');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.roundRect(-r * 0.55, -r * 0.72, r * 1.1, r * 1.44, r * 0.35);
          ctx.fill();
        } else if (p.kind === 'petal') {
          ctx.fillStyle = p.color;
          ctx.scale(1, Math.cos(p.rot * 0.8) * 0.65 + 0.45);
          ctx.beginPath();
          ctx.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'ribbon') {
          ctx.fillStyle = p.color;
          ctx.scale(1, Math.cos(p.rot) * 0.8 + 0.35);
          ctx.fillRect(-r, -r * 0.38, r * 2, r * 0.76);
        } else if (p.kind === 'flake') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'star') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          for (let s = 0; s < 5; s++) {
            const ang = (s * 4 * Math.PI) / 5 - Math.PI / 2;
            const px = Math.cos(ang) * r * 1.1;
            const py = Math.sin(ang) * r * 1.1;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'kite') {
          ctx.rotate(-p.rot * 0.5 + Math.sin(frame * 0.03 + i) * 0.2);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.5);
          ctx.lineTo(r * 1.15, 0);
          ctx.lineTo(0, r * 1.5);
          ctx.lineTo(-r * 1.15, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.6)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, r * 1.5);
          ctx.lineTo(Math.sin(frame * 0.1 + i) * r * 0.8, r * 2.8);
          ctx.stroke();
        } else if (p.kind === 'heart') {
          ctx.rotate(-p.rot * 0.2);
          ctx.fillStyle = p.color;
          const s = r * 0.9;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.8);
          ctx.bezierCurveTo(-s * 1.4, -s * 0.2, -s * 0.9, -s * 1.3, 0, -s * 0.5);
          ctx.bezierCurveTo(s * 0.9, -s * 1.3, s * 1.4, -s * 0.2, 0, s * 0.8);
          ctx.fill();
        } else if (p.kind === 'leaf') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 1.15, r * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-r, 0);
          ctx.lineTo(r, 0);
          ctx.stroke();
        }

        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [activeFestival, enabled]);

  if (!enabled || !activeFestival) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30"
    />
  );
};

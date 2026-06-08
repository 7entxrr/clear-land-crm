'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';

export default function NotFound() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const text = textRef.current;
    if (!wrap || !text) return;

    let raf = 0;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let intensity = 0;
    let targetIntensity = 0;

    const onMove = (e: MouseEvent) => {
      const rect = text.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const reach = Math.max(rect.width, rect.height) * 0.9;
      const proximity = Math.max(0, 1 - dist / reach);
      targetX = (dx / rect.width) * 18;
      targetY = (dy / rect.height) * 10;
      targetIntensity = proximity;
    };

    const onLeave = () => {
      targetX = 0;
      targetY = 0;
      targetIntensity = 0;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.18;
      currentY += (targetY - currentY) * 0.18;
      intensity += (targetIntensity - intensity) * 0.12;
      const jitter = (Math.random() - 0.5) * 6 * (0.25 + intensity * 1.4);
      text.style.setProperty('--gx', `${(-currentX - jitter).toFixed(2)}px`);
      text.style.setProperty('--gy', `${(-currentY * 0.6).toFixed(2)}px`);
      text.style.setProperty('--rx', `${(currentX + jitter).toFixed(2)}px`);
      text.style.setProperty('--ry', `${(currentY * 0.6).toFixed(2)}px`);
      text.style.setProperty('--intensity', intensity.toFixed(3));
      raf = requestAnimationFrame(tick);
    };

    wrap.addEventListener('mousemove', onMove);
    wrap.addEventListener('mouseleave', onLeave);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      wrap.removeEventListener('mousemove', onMove);
      wrap.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return (
    <div ref={wrapRef} className="glitch-wrap">
      <div className="scanlines" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />

      <main className="content">
        <p className="eyebrow">System error · signal lost</p>
        <h1
          ref={textRef}
          className="glitch"
          data-text="404"
          aria-label="404"
        >
          404
        </h1>
        <p className="message">
          The page you’re looking for slipped through the static.
        </p>
        <div className="actions">
          <Link href="/" className="btn primary">
            Back to dashboard
          </Link>
          <Link href="/leads" className="btn ghost">
            Open leads
          </Link>
        </div>
      </main>

      <style jsx>{`
        .glitch-wrap {
          position: relative;
          min-height: 100vh;
          width: 100%;
          background: #f6f7f9;
          color: #0a0a0a;
          overflow: hidden;
          font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto,
            'Helvetica Neue', Arial, sans-serif;
          cursor: crosshair;
        }

        .content {
          position: relative;
          z-index: 2;
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 1.5rem;
          padding: 2rem 1.5rem;
          text-align: center;
        }

        .eyebrow {
          margin: 0;
          letter-spacing: 0.35em;
          text-transform: uppercase;
          font-size: 0.7rem;
          color: rgba(10, 10, 10, 0.55);
        }

        .glitch {
          --gx: 0px;
          --gy: 0px;
          --rx: 0px;
          --ry: 0px;
          --intensity: 0;

          position: relative;
          margin: 0;
          font-size: clamp(8rem, 28vw, 22rem);
          line-height: 0.9;
          font-weight: 900;
          letter-spacing: -0.04em;
          color: #0a0a0a;
          user-select: none;
          text-shadow: 0 0 calc(18px * var(--intensity)) rgba(10, 10, 10, 0.18);
          transition: text-shadow 120ms linear;
        }

        .glitch::before,
        .glitch::after {
          content: attr(data-text);
          position: absolute;
          inset: 0;
          pointer-events: none;
          mix-blend-mode: multiply;
        }

        .glitch::before {
          color: #ff0066;
          transform: translate(var(--rx), var(--ry));
          text-shadow: 2px 0 0 #ff0066;
          animation: glitchTop 2.6s steps(2, end) infinite;
        }

        .glitch::after {
          color: #00b894;
          transform: translate(var(--gx), var(--gy));
          text-shadow: -2px 0 0 #00b894;
          animation: glitchBottom 3.2s steps(2, end) infinite;
        }

        .message {
          margin: 0;
          max-width: 28rem;
          color: rgba(10, 10, 10, 0.6);
          font-size: 0.95rem;
          line-height: 1.6;
        }

        .actions {
          display: flex;
          flex-wrap: wrap;
          gap: 0.75rem;
          justify-content: center;
          margin-top: 0.5rem;
        }

        .btn {
          display: inline-flex;
          align-items: center;
          padding: 0.65rem 1.2rem;
          border-radius: 999px;
          font-size: 0.85rem;
          font-weight: 500;
          text-decoration: none;
          transition: transform 150ms ease, background 150ms ease, color 150ms ease,
            border-color 150ms ease;
          border: 1px solid rgba(10, 10, 10, 0.12);
        }

        .btn.primary {
          background: #0a0a0a;
          color: #fff;
        }
        .btn.primary:hover {
          transform: translateY(-1px);
          background: #1a1a1a;
        }

        .btn.ghost {
          background: transparent;
          color: rgba(10, 10, 10, 0.75);
        }
        .btn.ghost:hover {
          border-color: rgba(10, 10, 10, 0.4);
          color: #0a0a0a;
        }

        /* Subtle scanlines */
        .scanlines {
          position: absolute;
          inset: 0;
          z-index: 1;
          pointer-events: none;
          background-image: repeating-linear-gradient(
            to bottom,
            rgba(10, 10, 10, 0.035) 0px,
            rgba(10, 10, 10, 0.035) 1px,
            transparent 1px,
            transparent 3px
          );
          mix-blend-mode: multiply;
          opacity: 0.6;
        }

        /* Light vignette to add depth without using a gradient background */
        .vignette {
          position: absolute;
          inset: 0;
          z-index: 1;
          pointer-events: none;
          box-shadow: inset 0 0 200px 40px rgba(10, 10, 10, 0.06);
        }

        @keyframes glitchTop {
          0%, 100% {
            clip-path: inset(0 0 0 0);
          }
          10% {
            clip-path: inset(0 0 78% 0);
          }
          20% {
            clip-path: inset(45% 0 32% 0);
          }
          30% {
            clip-path: inset(0 0 65% 0);
          }
          40% {
            clip-path: inset(55% 0 10% 0);
          }
          50% {
            clip-path: inset(20% 0 60% 0);
          }
          60% {
            clip-path: inset(0 0 90% 0);
          }
          70% {
            clip-path: inset(70% 0 18% 0);
          }
          80% {
            clip-path: inset(8% 0 70% 0);
          }
          90% {
            clip-path: inset(45% 0 45% 0);
          }
        }

        @keyframes glitchBottom {
          0%, 100% {
            clip-path: inset(0 0 0 0);
          }
          10% {
            clip-path: inset(70% 0 0 0);
          }
          20% {
            clip-path: inset(10% 0 60% 0);
          }
          30% {
            clip-path: inset(60% 0 5% 0);
          }
          40% {
            clip-path: inset(15% 0 65% 0);
          }
          50% {
            clip-path: inset(75% 0 0 0);
          }
          60% {
            clip-path: inset(30% 0 50% 0);
          }
          70% {
            clip-path: inset(0 0 80% 0);
          }
          80% {
            clip-path: inset(55% 0 15% 0);
          }
          90% {
            clip-path: inset(20% 0 55% 0);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .glitch::before,
          .glitch::after {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}

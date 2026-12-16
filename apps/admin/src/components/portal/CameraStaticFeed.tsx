'use client';

import { useEffect, useRef } from 'react';

/**
 * Live camera picture for the client portal.
 * - streamUrl given (and not the demo placeholder "demo"): renders the real stream
 *   (HLS .m3u8 via <video>, otherwise MJPEG / snapshot <img>).
 * - otherwise: animated TV static with scanlines (demo feed placeholder).
 */
export function useCameraStreamUrl(streamUrl?: string | null): string | null {
  if (!streamUrl) return null;
  const s = streamUrl.trim();
  if (!s || s === 'demo' || s.startsWith('demo:')) return null;
  return s;
}

export function CameraStaticFeed({
  streamUrl,
  offline = false,
  seed = 1,
  label,
}: {
  streamUrl?: string | null;
  offline?: boolean;
  seed?: number;
  label?: string;
}) {
  const real = useCameraStreamUrl(streamUrl);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (real && !offline) return;
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = 0;
    let s = (1337 + seed * 977) >>> 0;
    const W = 160;
    const H = 100;
    cv.width = W;
    cv.height = H;
    const img = ctx.createImageData(W, H);
    const draw = (t: number) => {
      if (t - last > (offline ? 220 : 70)) {
        last = t;
        for (let y = 0; y < H; y++) {
          const band = offline ? 0 : Math.sin((y + t / 12) * 0.08) * 8;
          for (let x = 0; x < W; x++) {
            s = (s * 1664525 + 1013904223) >>> 0;
            let v = 60 + (s / 4294967296) * 170 + band;
            s = (s * 1664525 + 1013904223) >>> 0;
            if (s / 4294967296 < 0.015) v = 250;
            if (offline) v = v * 0.55 + 10;
            const i = (y * W + x) * 4;
            img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
            img.data[i + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    draw(0);
    return () => cancelAnimationFrame(raf);
  }, [real, offline, seed]);

  if (real && !offline) {
    if (/\.m3u8(\?|$)/i.test(real) || /\.(mp4|webm)(\?|$)/i.test(real)) {
      return <video className="ccam-feed__media" src={real} autoPlay muted playsInline aria-label={label} />;
    }
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="ccam-feed__media" src={real} alt={label ?? 'Live camera'} />;
  }
  return (
    <div className={`ccam-static${offline ? ' is-off' : ''}`} aria-hidden>
      <canvas ref={ref} />
    </div>
  );
}

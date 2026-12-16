'use client';

/**
 * Live camera picture for the client portal.
 * - streamUrl given (and not the demo placeholder "demo"): renders the real stream
 *   (HLS .m3u8 via <video>, otherwise MJPEG / snapshot <img>).
 * - otherwise: dark night-vision placeholder with a slow scan line (demo feed).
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

  if (real && !offline) {
    if (/\.m3u8(\?|$)/i.test(real) || /\.(mp4|webm)(\?|$)/i.test(real)) {
      return <video className="ccam-feed__media" src={real} autoPlay muted playsInline aria-label={label} />;
    }
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="ccam-feed__media" src={real} alt={label ?? 'Live camera'} />;
  }
  // Demo placeholder: dark night-vision frame (green glow, slow scan line, gate texture). No TV static.
  const v = seed % 4;
  return (
    <div className={`ccam-static cctv-nv cctv-nv--v${v}${offline ? ' is-off' : ''}`} aria-hidden>
      <span className="cctv-nv__glow" />
      <span className="cctv-nv__gate" />
      <span className="cctv-nv__scan" style={{ animationDelay: `-${(seed * 1.7) % 9}s` }} />
    </div>
  );
}

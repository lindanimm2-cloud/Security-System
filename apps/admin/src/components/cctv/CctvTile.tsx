'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { CameraStaticFeed } from '@/components/portal/CameraStaticFeed';

/** Fullscreen helper for CCTV tiles: real element fullscreen, CSS fallback (iOS Safari). */
export function useTileFullscreen<T extends HTMLElement>(ref: RefObject<T | null>) {
  const [isFs, setIsFs] = useState(false);
  const [pseudo, setPseudo] = useState(false);
  useEffect(() => {
    const onFs = () => setIsFs(document.fullscreenElement === ref.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [ref]);
  useEffect(() => {
    if (!pseudo) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setPseudo(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pseudo]);
  function toggle() {
    const node = ref.current;
    if (!node) return;
    if (pseudo) {
      setPseudo(false);
      return;
    }
    if (document.fullscreenElement === node) {
      void document.exitFullscreen();
      return;
    }
    if (typeof node.requestFullscreen === 'function') {
      node.requestFullscreen().catch(() => setPseudo(true));
    } else {
      setPseudo(true);
    }
  }
  return { isFs: isFs || pseudo, pseudo, toggle };
}

export function FullscreenIcon({ exit = false }: { exit?: boolean }) {
  return exit ? (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  );
}

/** "● LIVE CH 1" tag (large tiles) or "● CH 2" (small tiles); "OFFLINE" when no signal. */
export function CctvTag({ channel, online = true, short = false }: { channel: number | string; online?: boolean; short?: boolean }) {
  return (
    <span className={`cctv-tile__tag${online ? '' : ' is-off'}`}>
      <i aria-hidden />
      {online ? (short ? '' : 'LIVE ') : 'OFFLINE '}CH {channel}
    </span>
  );
}

/**
 * CCTV tile: dark footage, "LIVE CH n" tag, camera name + location, fullscreen button.
 * Same look on the client portal, owner pages and the control room camera wall.
 */
export function CctvTile({
  name,
  location,
  channel,
  online = true,
  streamUrl,
  seed = 1,
  selected = false,
  onSelect,
  className = '',
  size = 'md',
  badge,
  children,
}: {
  name: string;
  location?: string | null;
  channel: number | string;
  online?: boolean;
  streamUrl?: string | null;
  seed?: number;
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  badge?: ReactNode;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { isFs, pseudo, toggle } = useTileFullscreen(ref);
  const clickable = !!onSelect;
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (!clickable || e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect?.();
    }
  }
  return (
    <div
      ref={ref}
      className={[
        'cctv-tile',
        `cctv-tile--${size}`,
        online ? '' : 'is-off',
        selected ? 'is-on' : '',
        isFs ? 'is-fs' : '',
        pseudo ? 'is-pseudo-fs' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-pressed={clickable ? selected : undefined}
      aria-label={clickable ? `${name}${location ? `, ${location}` : ''}${online ? '' : ', offline'}` : undefined}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('.cctv-tile__fs, a, button:not(.cctv-tile)')) return;
        onSelect?.();
      }}
      onKeyDown={onKey}
    >
      <div className="cctv-tile__feed">
        <CameraStaticFeed streamUrl={streamUrl} offline={!online} seed={seed} label={name} />
      </div>
      <CctvTag channel={channel} online={online} short={size === 'sm'} />
      {badge}
      {!online ? (
        <div className="cctv-tile__nosig">
          <b>No signal</b>
        </div>
      ) : null}
      <button
        type="button"
        className="cctv-tile__fs"
        aria-label={isFs ? `Exit fullscreen ${name}` : `Fullscreen ${name}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }}
      >
        <FullscreenIcon exit={isFs} />
      </button>
      <div className="cctv-tile__cap">
        <small title={name}>{name}</small>
        {location ? <strong title={location}>{location}</strong> : null}
      </div>
      {children}
    </div>
  );
}

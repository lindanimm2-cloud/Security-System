'use client';

/** Smooth, seamless horizontal marquee of live status items (pure CSS animation). */
export function LiveStatusTicker({ items, className = '' }: { items: string[]; className?: string }) {
  const list = items.filter(Boolean);
  if (!list.length) return null;
  const group = (
    <span className="live-ticker__group">
      {list.map((t, i) => (
        <span key={`${t}-${i}`} className="live-ticker__item">
          <i aria-hidden />
          {t}
        </span>
      ))}
    </span>
  );
  return (
    <div className={`live-ticker ${className}`.trim()} aria-label="Live status" data-live-ticker>
      <div className="live-ticker__track">
        {group}
        <span className="live-ticker__dup" aria-hidden>
          {group}
        </span>
      </div>
    </div>
  );
}

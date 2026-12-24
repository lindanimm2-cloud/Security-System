'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ALERT_BANNER_EVENT, type AlertBannerDetail } from '@/lib/alert-feedback';

/** In-app high-priority alert banner fallback when browser notifications are blocked or unsupported. */
export function AlertBannerHost() {
  const [banner, setBanner] = useState<AlertBannerDetail | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    let timer: number | undefined;
    const onEvt = (e: Event) => {
      const detail = (e as CustomEvent<AlertBannerDetail>).detail;
      if (!detail) return;
      setBanner(detail);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => setBanner(null), detail.tone === 'panic' ? 8000 : 5500);
    };
    window.addEventListener(ALERT_BANNER_EVENT, onEvt);
    return () => {
      window.removeEventListener(ALERT_BANNER_EVENT, onEvt);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (!mounted || !banner) return null;

  return createPortal(
    <div className={`alert-banner alert-banner--${banner.tone}`} role="alert" aria-live="assertive" data-alert-banner>
      <span className="alert-banner__dot" aria-hidden />
      <div className="alert-banner__body">
        <strong>{banner.title}</strong>
        <small>{banner.body}</small>
      </div>
      <button type="button" className="alert-banner__close" aria-label="Dismiss alert" onClick={() => setBanner(null)}>
        ×
      </button>
    </div>,
    document.body,
  );
}

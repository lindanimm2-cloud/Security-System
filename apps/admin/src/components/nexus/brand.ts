'use client';

import { useEffect, useState } from 'react';

export type BrandSettings = {
  companyName: string;
  serverName: string;
  logoDataUrl: string | null;
  faviconDataUrl: string | null;
  primary: string;
  accent: string;
  alertSenderName: string;
  alertSenderEmail: string;
  replyTo: string;
  supportPhone: string;
  whatsappDisplayName: string;
  portalDomain: string;
};

export const DEFAULT_BRAND: BrandSettings = {
  companyName: '4DS Security',
  serverName: '4DS Nexus',
  logoDataUrl: null,
  faviconDataUrl: null,
  primary: '#111113',
  accent: '#34d399',
  alertSenderName: '4DS Alerts',
  alertSenderEmail: 'alerts@4ds-security.co.za',
  replyTo: 'control@4ds-security.co.za',
  supportPhone: '+27 31 000 0000',
  whatsappDisplayName: '4DS Assistant',
  portalDomain: 'track.4ds-security.co.za',
};

const KEY = 'nx-brand-v1';
const EVT = 'nx-brand-change';

export function readBrand(): BrandSettings {
  if (typeof window === 'undefined') return DEFAULT_BRAND;
  try {
    return { ...DEFAULT_BRAND, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<BrandSettings>) };
  } catch {
    return DEFAULT_BRAND;
  }
}

export function saveBrand(b: BrandSettings) {
  localStorage.setItem(KEY, JSON.stringify(b));
  window.dispatchEvent(new Event(EVT));
}

export function useBrand() {
  const [brand, setBrand] = useState<BrandSettings>(DEFAULT_BRAND);
  useEffect(() => {
    setBrand(readBrand());
    const on = () => setBrand(readBrand());
    window.addEventListener(EVT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(EVT, on);
      window.removeEventListener('storage', on);
    };
  }, []);
  return brand;
}

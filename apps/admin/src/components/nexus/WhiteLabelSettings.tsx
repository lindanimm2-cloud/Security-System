'use client';

import { useEffect, useRef, useState } from 'react';
import { DEFAULT_BRAND, readBrand, saveBrand, type BrandSettings } from './brand';
import { NxIcon, useNxToast } from './ui';

const ACCENTS = ['#34d399', '#38bdf8', '#a78bfa', '#f59e0b', '#f43f5e', '#22c55e'];
const PRIMARIES = ['#111113', '#0f172a', '#1e1b4b', '#052e16', '#3f0d12', '#f4f4f5'];

export function WhiteLabelSettings() {
  const [b, setB] = useState<BrandSettings>(DEFAULT_BRAND);
  const [dirty, setDirty] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const fav = useRef<HTMLInputElement>(null);
  const { show, node } = useNxToast();
  useEffect(() => setB(readBrand()), []);
  const set = <K extends keyof BrandSettings>(k: K, v: BrandSettings[K]) => {
    setB((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };
  const onImg = (f: File | undefined, key: 'logoDataUrl' | 'faviconDataUrl', max: number) => {
    if (!f) return;
    if (f.size > max) return show(`File must be under ${Math.round(max / 1000)} KB`);
    const r = new FileReader();
    r.onload = () => set(key, String(r.result));
    r.readAsDataURL(f);
  };
  const favIcon = b.faviconDataUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={b.faviconDataUrl} alt="" />
  ) : (
    <span className="nx-fav-mono" style={{ background: b.accent }}>{b.serverName.slice(0, 1)}</span>
  );
  const text = (k: keyof BrandSettings, label: string, type = 'text') => (
    <label className="nx-field">
      {label}
      <input type={type} value={String(b[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} />
    </label>
  );
  const logo = b.logoDataUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={b.logoDataUrl} alt="" />
  ) : (
    <span className="nx-wl__mono" style={{ background: b.accent }}>
      {b.companyName.slice(0, 1)}
    </span>
  );
  return (
    <div className="nx-wl">
      <div className="nx-wl__form">
        <section className="nx-card">
          <h2 className="nx-card__title">Identity</h2>
          <p className="nx-card__sub">Shown on the client portal, app, reports and alerts</p>
          <div className="nx-wl__fields">
            {text('companyName', 'Company name')}
            {text('serverName', 'Platform name')}
            {text('portalDomain', 'Portal domain')}
            {text('supportPhone', 'Support phone', 'tel')}
          </div>
          <button type="button" className="nx-logo-drop" onClick={() => file.current?.click()}>
            {logo}
            <span>
              <b>{b.logoDataUrl ? 'Replace logo' : 'Upload logo'}</b>
              <small className="nx-card__sub" style={{ display: 'block' }}>PNG or SVG, under 400 KB</small>
            </span>
          </button>
          <input ref={file} type="file" accept="image/png,image/svg+xml,image/jpeg" hidden onChange={(e) => onImg(e.target.files?.[0], 'logoDataUrl', 400_000)} />
          <button type="button" className="nx-logo-drop" style={{ marginTop: 8 }} onClick={() => fav.current?.click()}>
            <span className="nx-fav-tab" style={{ borderRadius: 8 }}>{favIcon}</span>
            <span>
              <b>{b.faviconDataUrl ? 'Replace favicon' : 'Upload favicon'}</b>
              <small className="nx-card__sub" style={{ display: 'block' }}>Square PNG or ICO, 64×64, under 100 KB</small>
            </span>
          </button>
          <input ref={fav} type="file" accept="image/png,image/x-icon,image/svg+xml" hidden onChange={(e) => onImg(e.target.files?.[0], 'faviconDataUrl', 100_000)} />
        </section>
        <section className="nx-card">
          <h2 className="nx-card__title">Colours</h2>
          <div className="nx-wl__swatches">
            <span className="nx-card__sub">Primary</span>
            <div>
              {PRIMARIES.map((c) => (
                <button key={c} type="button" className={`nx-swatch${b.primary === c ? ' is-on' : ''}`} style={{ background: c }} aria-label={`Primary ${c}`} onClick={() => set('primary', c)} />
              ))}
              <input type="color" value={b.primary} onChange={(e) => set('primary', e.target.value)} aria-label="Custom primary" />
            </div>
            <span className="nx-card__sub">Accent</span>
            <div>
              {ACCENTS.map((c) => (
                <button key={c} type="button" className={`nx-swatch${b.accent === c ? ' is-on' : ''}`} style={{ background: c }} aria-label={`Accent ${c}`} onClick={() => set('accent', c)} />
              ))}
              <input type="color" value={b.accent} onChange={(e) => set('accent', e.target.value)} aria-label="Custom accent" />
            </div>
          </div>
        </section>
        <section className="nx-card">
          <h2 className="nx-card__title">Alerts & messaging</h2>
          <div className="nx-wl__fields">
            {text('alertSenderName', 'Alert sender name')}
            {text('alertSenderEmail', 'Alert sender email', 'email')}
            {text('replyTo', 'Reply-to', 'email')}
            {text('whatsappDisplayName', 'WhatsApp display name')}
          </div>
        </section>
        <div className="nx-wl__save">
          <button type="button" className="btn btn-secondary" onClick={() => { setB(DEFAULT_BRAND); setDirty(true); }}>
            Reset
          </button>
          <button type="button" className="btn btn-primary" disabled={!dirty} onClick={() => { saveBrand(b); setDirty(false); show('Branding saved'); }}>
            <NxIcon name="check" /> Save branding
          </button>
        </div>
      </div>
      <aside className="nx-wl__preview">
        <section className="nx-card">
          <h3 className="nx-card__title">Portal preview</h3>
          <div className="nx-fav-row">
            <span className="nx-fav-tab">{favIcon} {b.serverName} · {b.companyName}</span>
          </div>
          <div className="nx-brand-preview" style={{ background: b.primary }}>
            <div className="nx-brand-preview__bar">
              <span className="nx-brand-preview__tab">
                {logo} {b.serverName}
              </span>
              <span className="nx-card__sub">{b.portalDomain}</span>
            </div>
            <div className="nx-brand-preview__body">
              <div className="nx-brand-preview__rail">
                <i style={{ background: b.accent }} />
                <i />
                <i />
                <i />
              </div>
              <div className="nx-brand-preview__main" style={{ color: b.primary === '#f4f4f5' ? '#18181b' : '#f4f4f5' }}>
                <b>Welcome back to {b.companyName}</b>
                <span style={{ opacity: 0.7, fontSize: 12 }}>Your vehicle is parked and armed.</span>
                <span className="nx-wl__btn" style={{ background: b.accent }}>Track my car</span>
              </div>
            </div>
          </div>
        </section>
        <section className="nx-card">
          <h3 className="nx-card__title">Alert email</h3>
          <div className="nx-email-preview" style={{ marginTop: 10 }}>
            <header style={{ background: b.primary === '#f4f4f5' ? '#18181b' : b.primary }}>
              {logo} {b.companyName}
            </header>
            <div style={{ padding: '12px 16px' }}>
              <div style={{ fontSize: 11, color: '#71717a' }}>
                From {b.alertSenderName} &lt;{b.alertSenderEmail}&gt;
              </div>
              <p style={{ margin: '8px 0' }}>
                <b>Forward collision warning</b> — ND 4DS-RR1 at 07:42. Tap to view the clip.
              </p>
              <span className="nx-wl__btn" style={{ background: b.accent }}>View event</span>
              <div style={{ fontSize: 11, color: '#71717a', marginTop: 10 }}>Questions? {b.supportPhone} · {b.replyTo}</div>
            </div>
          </div>
        </section>
        <section className="nx-card">
          <h3 className="nx-card__title">WhatsApp</h3>
          <div className="nx-wl__wa">
            <span className="nx-wl__mono" style={{ background: b.accent }}>{b.whatsappDisplayName.slice(0, 1)}</span>
            <span>
              <b>{b.whatsappDisplayName}</b>
              <small className="nx-card__sub" style={{ display: 'block' }}>Business account · {b.companyName}</small>
            </span>
          </div>
        </section>
      </aside>
      {node}
    </div>
  );
}

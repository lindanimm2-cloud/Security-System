import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/ThemeProvider';
import { CallShell } from '@/components/calls/CallShell';
import { TabSessionBoot } from '@/components/TabSessionBoot';
import { HoldSelectionGuard } from '@/components/HoldSelectionGuard';
import './globals.css';
import './control-room-polish.css';
import './field-ops.css';
import './portal-ambient.css';
import './portal-sos.css';
import './map-markers.css';
import './sheet-drag.css';
import './psim-hub.css';
import './mobile-light-polish.css';
import './light-neu-ops.css';
import './control-room-charcoal.css';
import './portal-pages.css';
import './vehicle-remote-console.css';
import './nexus-features.css';
import './density.css';
import './light-floating.css';
import './portal-sos-orb.css';
import './portal-cameras.css';
import './portal-float-header.css';
import './ops-wall-demo.css';
import './owner-personal.css';
import './home-security.css';
import './hold-no-select.css';
import './portal-glass.css';
import './portal-sec12.css';
import './charcoal-strips.css';
import './control-room-ops.css';

export const metadata: Metadata = {
  title: {
    default: '4DS Nexus',
    template: '%s — 4DS Nexus',
  },
  description:
    '4DS Nexus — mobile protection, rapid response, and professional security supply. Supports compatible devices and platforms.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: '4DS',
    statusBarStyle: 'black-translucent',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
};

const themeScript = `
(function() {
  var LEGACY_KEY = '4ds-theme';
  function resolve(pref) {
    if (pref === 'light') return 'light';
    if (pref === 'dark') return 'dark';
    if (pref === 'schedule') {
      var lightKey = '4ds-theme-schedule-light';
      var darkKey = '4ds-theme-schedule-dark';
      var lightFrom = localStorage.getItem(lightKey) || '06:00';
      var darkFrom = localStorage.getItem(darkKey) || '18:00';
      var now = new Date();
      var nowMins = now.getHours() * 60 + now.getMinutes();
      var darkStart = parseInt(darkFrom.split(':')[0], 10) * 60;
      var lightStart = parseInt(lightFrom.split(':')[0], 10) * 60;
      if (darkStart > lightStart) {
        return (nowMins >= darkStart || nowMins < lightStart) ? 'dark' : 'light';
      }
      return (nowMins >= darkStart && nowMins < lightStart) ? 'dark' : 'light';
    }
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (e) {
      return 'dark';
    }
  }
  try {
    var path = location.pathname || '';
    var isControl = path.indexOf('/control-room') === 0;
    var PREF_KEY = isControl ? '4ds-theme-preference-control' : '4ds-theme-preference';
    var USER_SET_KEY = isControl ? '4ds-theme-user-set-control' : '4ds-theme-user-set';
    // Control panel defaults to dark; other surfaces use the shared app default.
    var pref = 'dark';
    if (localStorage.getItem(USER_SET_KEY) === '1') {
      pref = localStorage.getItem(PREF_KEY);
      if (pref !== 'light' && pref !== 'dark' && pref !== 'system' && pref !== 'schedule') {
        if (!isControl) {
          var legacy = localStorage.getItem(LEGACY_KEY);
          pref = (legacy === 'light' || legacy === 'dark') ? legacy : 'dark';
        } else {
          pref = 'dark';
        }
      }
    }
    // SEC-14: dark mode only outside the control panel.
    document.documentElement.setAttribute('data-theme', isControl ? resolve(pref || 'dark') : 'dark');
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#1c1d20" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <ThemeProvider>
          <TabSessionBoot />
          <HoldSelectionGuard />
          <CallShell>{children}</CallShell>
        </ThemeProvider>
      </body>
    </html>
  );
}

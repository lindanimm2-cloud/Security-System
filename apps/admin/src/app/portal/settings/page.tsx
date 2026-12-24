'use client';

import { useMemo, useState } from 'react';
import { PortalLayout } from '@/components/portal/PortalLayout';
import {
  SettingsHub,
  useSettingsDialogs,
  type SettingsSection,
} from '@/components/settings/SettingsHub';
import { clearSession, getSession } from '@/lib/auth';
import { roleDisplayLabel } from '@/lib/role-labels';
import { startClientTutorial } from '@/lib/client-tutorial';
import { requestMotionPermission, triggerTestCrashAlert, triggerTestFivePressSos, updateSafetySensors, useSafetySensors } from '@/lib/crash-detection';
import { emitAlertBanner, requestAlertNotificationPermission, unlockAlertAudio } from '@/lib/alert-feedback';

export default function PortalSettingsPage() {
  return (
    <PortalLayout>
      <PortalSettingsContent />
    </PortalLayout>
  );
}

function PortalSettingsContent() {
  const session = getSession('client');
  const user = session?.user;
  const { setAppearanceOpen, setPasswordOpen, dialogs } = useSettingsDialogs();
  const sensors = useSafetySensors();
  const [sensorNote, setSensorNote] = useState<string | null>(null);
  const [notifNote, setNotifNote] = useState<string | null>(null);

  const sections = useMemo<SettingsSection[]>(
    () => [
      {
        title: 'Account',
        items: [
          { id: 'profile', label: 'Profile details', icon: 'profile', href: '/portal/profile' },
          { id: 'password', label: 'Password', icon: 'key', onClick: () => setPasswordOpen(true) },
          { id: 'notifications', label: 'Notifications', icon: 'updates', href: '/portal/updates' },
          { id: 'calls', label: 'Call settings', icon: 'calls', href: '/portal/chat', hint: 'Control room line' },
        ],
      },
      {
        title: 'Protection',
        items: [
          { id: 'devices', label: 'Trusted devices', icon: 'devices', href: '/portal/security/devices' },
          { id: 'lockdown', label: 'Account protection', icon: 'lock', href: '/portal/security/lockdown' },
          { id: 'activity', label: 'Security activity', icon: 'history', href: '/portal/security/activity' },
          { id: 'permissions', label: 'Emergency permissions', icon: 'officers', href: '/portal/security/permissions', hint: 'Alerts, vibration, location' },
          { id: 'emergency-setup', label: 'Emergency setup', icon: 'devices', href: '/portal/security/emergency-setup', hint: 'Guided protection prompts' },
          { id: 'get-app', label: 'Get the 4DS app', icon: 'devices', href: '/apps', hint: 'Phone, watch, Control Panel' },
          { id: 'compatibility', label: 'Compatibility', icon: 'history', href: '/apps/compatibility', hint: 'What this device can do' },
          { id: 'contacts', label: 'Emergency contacts', icon: 'contacts', href: '/portal/contacts' },
        ],
      },
      {
        title: 'Safety sensors & crash detection',
        items: [
          {
            id: 'crash-toggle',
            label: 'Automatic crash detection',
            icon: 'emergency',
            hint: sensors.crashEnabled ? 'ON · 15s countdown before auto-SOS' : 'OFF · tap to enable impact detection',
            onClick: () => {
              unlockAlertAudio();
              updateSafetySensors({ crashEnabled: !sensors.crashEnabled });
            },
          },
          {
            id: 'motion-perm',
            label: 'Enable motion sensors',
            icon: 'devices',
            hint: sensorNote ?? 'Required on iOS Safari; works automatically on Android',
            onClick: () => {
              unlockAlertAudio();
              void requestMotionPermission().then((r) => {
                setSensorNote(
                  r === 'granted'
                    ? 'Motion sensors active'
                    : r === 'denied'
                      ? 'Permission denied — enable Motion & Orientation in browser settings'
                      : 'Motion sensors not supported on this device',
                );
              });
            },
          },
          {
            id: 'crash-test',
            label: 'Test crash alert',
            icon: 'history',
            hint: 'Preview the 15-second crash countdown with alarm & vibration',
            onClick: () => {
              unlockAlertAudio();
              triggerTestCrashAlert();
            },
          },
        ],
      },
      {
        title: '5-Press Hardware SOS',
        items: [
          {
            id: 'hw-sos-toggle',
            label: '5-Press rapid SOS trigger',
            icon: 'emergency',
            hint: sensors.hardwareSosEnabled
              ? 'ON · Native 5-press power button bridge + 5× Escape/Volume web fallback'
              : 'OFF · Enable in Phone Settings → Emergency SOS or native app wrapper',
            onClick: () => {
              unlockAlertAudio();
              updateSafetySensors({ hardwareSosEnabled: !sensors.hardwareSosEnabled });
            },
          },
          {
            id: 'hw-sos-test',
            label: 'Test 5-press SOS',
            icon: 'calls',
            hint: 'Triggers instant SOS alert + live phone GPS tracking',
            onClick: () => {
              unlockAlertAudio();
              triggerTestFivePressSos();
            },
          },
          {
            id: 'alert-notifs',
            label: 'Alert notifications & ringing',
            icon: 'updates',
            hint: notifNote ?? 'Enable browser notifications for panics, calls & dispatch updates',
            onClick: () => {
              unlockAlertAudio();
              void requestAlertNotificationPermission().then((r) => {
                setNotifNote(
                  r === 'granted'
                    ? 'Browser notifications enabled'
                    : r === 'denied'
                      ? 'Blocked in browser — in-app alert banners will be used'
                      : 'Using in-app alert banners on this browser',
                );
                emitAlertBanner({ title: 'Alerts ready', body: 'SOS audio, vibration and alert banners are active.', tone: 'info' });
              });
            },
          },
        ],
      },
      {
        title: 'App tutorial',
        items: [
          {
            id: 'tutorial',
            label: 'Start tutorial',
            icon: 'dashboard',
            hint: 'Replay the step-by-step walkthrough',
            onClick: () => startClientTutorial(),
          },
        ],
      },
      {
        title: 'Plan',
        items: [
          { id: 'subscription', label: 'Subscription', icon: 'subscription', href: '/portal/subscription' },
          { id: 'billing', label: 'Billing & documents', icon: 'documents', href: '/portal/billing' },
        ],
      },
    ],
    [setAppearanceOpen, setPasswordOpen, sensors.crashEnabled, sensors.hardwareSosEnabled, sensorNote, notifNote],
  );

  if (!user) {
    return <p className="text-muted">Sign in to manage settings.</p>;
  }

  return (
    <>
      <SettingsHub
        backHref="/portal"
        profile={{
          firstName: user.firstName,
          lastName: user.lastName,
          roleLabel: roleDisplayLabel(user.role) || 'Client',
          orgLabel: user.tenant?.name ?? '4DS Solutions',
          profileHref: '/portal/profile',
        }}
        sections={sections}
        footer={
          <button
            type="button"
            className="settings-hub__signout"
            onClick={() => {
              clearSession('client');
              window.location.href = '/portal/login';
            }}
          >
            Sign out
          </button>
        }
      />
      {dialogs}
    </>
  );
}

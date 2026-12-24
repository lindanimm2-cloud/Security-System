/**
 * Client protection-file documents (SEC-12): Terms, Privacy/POPIA notice, Trusted devices
 * record, Membership certificate, Home installation record and Vehicle fitment certificate.
 * Shared by the on-screen document pages and the A4 PDF download.
 */

export type ProtectionDocSection = {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
  facts?: { label: string; value: string }[];
  table?: { headers: string[]; rows: string[][] };
};

export type ProtectionDoc = {
  slug: string;
  /** Short name used in lists. */
  name: string;
  kicker: string;
  title: string;
  summary: string;
  fileId: string;
  dateLabel: string;
  date: string;
  sections: ProtectionDocSection[];
  footer?: string;
};

export type ProtectionDocContext = {
  /** True inside the owner's own personal section. */
  owner: boolean;
  holder: string;
  homeAddress: string;
  devices: { name: string; publicId: string; status: string; isPrimary: boolean; os: string; registered?: string }[];
  /** Evidence vault items (for the evidence file and document search). */
  evidence?: { id: string; type: string; title: string | null; status: string; createdAt: string; files: string[] }[];
};

export const CLIENT_HOME_ALIAS = '12 Jacaranda Close, Sunnyvale Estate';
export const OWNER_HOME_ALIAS_DOC = '7 Protea Lane, Hillview Estate';

const DEMO_NOTE = 'Demo content — not legal advice.';

export const PROTECTION_DOC_SLUGS = [
  'terms',
  'privacy',
  'devices',
  'membership',
  'home-installation',
  'vehicle-fitment',
] as const;

export function buildProtectionDoc(slug: string, ctx: ProtectionDocContext): ProtectionDoc | null {
  const vehicle = ctx.owner ? 'Personal Sedan' : 'Sedan';
  const vehicle2 = ctx.owner ? 'Work Bakkie' : 'Hatchback';
  const memberNo = ctx.owner ? '4DS-OWN-0001' : '4DS-CL-10428';

  switch (slug) {
    case 'terms':
      return {
        slug,
        name: 'Terms & Conditions',
        kicker: 'Service agreement',
        title: 'Terms & Conditions',
        summary: 'The terms on which 4DS provides the app, monitoring and response services.',
        fileId: '4DS-TC-01',
        dateLabel: 'Effective',
        date: '1 Sep 2026',
        sections: [
          {
            title: 'About these terms',
            paragraphs: [
              'These terms apply when you use the 4DS app and the monitoring, response and tracking services linked to your membership. By registering or using the service you agree to them.',
            ],
          },
          {
            title: 'The service',
            bullets: [
              'Panic, alarm and medical alerts raised from the app or linked devices are passed to the 4DS control room.',
              'Armed response, medical and technical call-outs depend on your plan and on availability in your area.',
              'Vehicle tracking, immobiliser commands and CCTV viewing depend on the equipment installed and on network coverage.',
            ],
          },
          {
            title: 'Your responsibilities',
            bullets: [
              'Keep your login, PIN and registered devices secure and tell us straight away if a device is lost or stolen.',
              'Keep your contact details, emergency contacts and medical information accurate.',
              'Use panic and SOS features only for genuine emergencies.',
            ],
          },
          {
            title: 'Fees and payment',
            paragraphs: [
              'Monthly fees are charged as shown on your plan. Add-on services are billed with your monthly subscription. Failed payments may pause paid add-ons until the account is settled.',
            ],
          },
          {
            title: 'Cancellation and cooling-off',
            paragraphs: [
              'You may cancel your membership as described in your plan. Where the Consumer Protection Act gives you a cooling-off right, for example for certain agreements concluded away from our premises, you may cancel within that period.',
            ],
          },
          {
            title: 'Crash detection, rapid SOS triggers, live tracking & immobilisation',
            paragraphs: [
              'If you enable Automatic Crash Detection or 5-Press Hardware SOS, you acknowledge that sensor detection and OS hardware triggers depend on device compatibility, permissions and network coverage, and include a 15-second cancel window for crash alerts.',
              'During an active SOS or panic event, you consent to continuous live GPS tracking of your phone and vehicle, sharing of live coordinates and street address with the control room and confirmed response officers, emergency notifications/ringing/vibration, remote vehicle immobilisation where fitted, and operational photo capture by officers or technicians for incident and service records.',
            ],
          },
          {
            title: 'Limits of liability',
            paragraphs: [
              '4DS takes reasonable care to provide the service, but cannot guarantee that networks, devices or third-party systems will always work. Nothing in these terms limits rights you have under South African law.',
            ],
          },
          {
            title: 'Changes and contact',
            paragraphs: [
              'We may update these terms and will let you know of important changes in the app. Questions can be sent to the 4DS support desk from Control Room Chat.',
            ],
          },
        ],
        footer: DEMO_NOTE,
      };

    case 'privacy':
      return {
        slug,
        name: 'Privacy notice (POPIA)',
        kicker: 'Privacy notice',
        title: 'Privacy & POPIA Notice',
        summary: 'How 4DS collects, uses, stores and shares your personal information, and your rights.',
        fileId: '4DS-PN-01',
        dateLabel: 'Updated',
        date: '1 Sep 2026',
        sections: [
          {
            title: 'Who is responsible',
            facts: [
              { label: 'Responsible party', value: '4DS Solutions (demo)' },
              { label: 'Information Officer', value: 'Information Officer (demo)' },
              { label: 'Contact', value: 'privacy@demo.local · via Control Room Chat' },
            ],
            paragraphs: [
              '4DS processes personal information in line with the Protection of Personal Information Act 4 of 2013 (POPIA).',
            ],
          },
          {
            title: 'What we collect',
            bullets: [
              'Account details: name, contact details, address and membership information.',
              'Location: phone and vehicle positions, safe-zone entries and exits, and where an alert was raised.',
              'Device identifiers: internal device IDs, app and operating system details, and sign-in activity.',
              'CCTV: camera images and recordings from systems linked to your property.',
              'Medical information: blood type, allergies, conditions, medication and medical aid details, only if you add them.',
              'Incident records: alerts, response notes, calls, chats and evidence files.',
            ],
          },
          {
            title: 'Why we use it',
            bullets: [
              'To receive, verify and respond to emergencies and alarms.',
              'To provide tracking, safe-zone alerts, CCTV viewing and device security.',
              'To bill your membership and provide support.',
              'To meet legal obligations and protect the service against misuse.',
            ],
          },
          {
            title: 'Who we share it with',
            bullets: [
              'Response teams and the control room handling your incident.',
              'Emergency contacts and family members you choose to notify.',
              'Medical responders, when you have agreed that your medical profile may be shared.',
              'Service providers that host or support the platform, under confidentiality duties.',
              'Authorities, where the law requires it.',
            ],
            paragraphs: ['We do not sell your personal information.'],
          },
          {
            title: 'Storage and security',
            paragraphs: [
              'Information is stored on access-controlled systems. Access is limited to staff and partners who need it for their role, and activity is logged.',
            ],
          },
          {
            title: 'Retention',
            bullets: [
              'Account and membership records: while you are a member and afterwards as required for legal, tax or dispute purposes.',
              'Location history: kept for a limited period, then deleted or de-identified.',
              'CCTV recordings: kept for the retention period of your camera system, unless needed for an incident.',
              'Incident and evidence records: kept while needed for the incident, insurance or legal processes.',
            ],
          },
          {
            title: 'Cross-border transfers',
            paragraphs: [
              'Some hosting or support providers may store or access information outside South Africa. Where this happens, 4DS uses providers that are bound by data-protection duties that give a similar level of protection, as POPIA requires.',
            ],
          },
          {
            title: 'Your rights',
            bullets: [
              'Ask what personal information we hold about you and request a copy.',
              'Ask us to correct or delete information that is wrong, out of date or no longer needed.',
              'Object to certain processing and withdraw consent where processing is based on consent.',
              'Complain to the Information Regulator if you believe your information was mishandled.',
            ],
          },
        ],
        footer: DEMO_NOTE,
      };

    case 'devices': {
      const rows = ctx.devices.length
        ? ctx.devices.map((d) => [d.name, d.publicId, d.isPrimary ? 'Primary' : 'Secondary', d.os || '—', d.status])
        : [
            ['Android phone (primary)', 'SEC-DEVICE-ANDROID01', 'Primary', 'Android', 'TRUSTED'],
            ['Smartphone (secondary)', 'SEC-DEVICE-PHONE02', 'Secondary', 'iOS', 'TRUSTED'],
          ];
      return {
        slug,
        name: 'Trusted devices record',
        kicker: 'Device register',
        title: 'Trusted Devices Record',
        summary: `Devices registered to ${ctx.holder} for sign-in, panic and device security.`,
        fileId: '4DS-DEV-01',
        dateLabel: 'Issued',
        date: '16 Dec 2026',
        sections: [
          {
            title: 'Record holder',
            facts: [
              { label: 'Account holder', value: ctx.holder },
              { label: 'Member number', value: memberNo },
              { label: 'Registered devices', value: String(rows.length) },
            ],
          },
          {
            title: 'Registered devices',
            table: { headers: ['Device', 'Device ID', 'Role', 'System', 'Status'], rows },
          },
          {
            title: 'How devices are identified',
            paragraphs: [
              'Each device is identified with an internal device ID. IMEI numbers are never used as the primary security identifier.',
            ],
          },
          {
            title: 'Lost or stolen devices',
            paragraphs: [
              'If a registered device is lost or stolen, lock it or mark it lost from Trusted devices, then contact the control room so it can be removed from your file.',
            ],
          },
        ],
      };
    }

    case 'membership':
      return {
        slug,
        name: 'Membership certificate',
        kicker: 'Membership',
        title: 'Membership Certificate',
        summary: `This certifies that ${ctx.holder} is a 4DS member in good standing.`,
        fileId: '4DS-MEM-01',
        dateLabel: 'Issued',
        date: '16 Dec 2026',
        sections: [
          {
            title: 'Member',
            facts: [
              { label: 'Member', value: ctx.holder },
              { label: 'Member number', value: memberNo },
              { label: 'Plan', value: ctx.owner ? 'Owner — all services' : 'Family Protect' },
              { label: 'Start date', value: '1 Mar 2025' },
              { label: 'Status', value: 'Active' },
            ],
          },
          {
            title: 'Services included',
            bullets: [
              'Panic, medical and alarm response with 24/7 control room monitoring',
              'Family tracking and safe-zone alerts',
              `Vehicle tracking and immobiliser (${vehicle}, ${vehicle2})`,
              `Home security monitoring and CCTV (${ctx.homeAddress})`,
              'Evidence vault and 4DS Assistant',
            ],
          },
          {
            title: 'Verification',
            paragraphs: ['This certificate is generated from the 4DS membership record and is valid while the membership is active.'],
          },
        ],
      };

    case 'home-installation':
      return {
        slug,
        name: 'Home security installation record',
        kicker: 'Installation record',
        title: 'Home Security Installation Record',
        summary: `Alarm, fence and CCTV equipment installed at ${ctx.homeAddress}.`,
        fileId: '4DS-INS-01',
        dateLabel: 'Installed',
        date: '14 Feb 2025',
        sections: [
          {
            title: 'Site',
            facts: [
              { label: 'Client', value: ctx.holder },
              { label: 'Site address', value: ctx.homeAddress },
              { label: 'Panel type', value: 'Hybrid alarm panel, 8 zones' },
              { label: 'Monitoring', value: 'Contact ID monitoring, 24/7' },
            ],
          },
          {
            title: 'Installed equipment by zone',
            table: {
              headers: ['Zone', 'Area', 'Equipment'],
              rows: [
                ['1', 'Front door', 'Magnetic door contact'],
                ['2', 'Entrance hall', 'Passive infrared detector'],
                ['3', 'Lounge', 'Passive infrared detector + glass-break sensor'],
                ['4', 'Kitchen', 'Passive infrared detector'],
                ['5', 'Main bedroom passage', 'Passive infrared detector'],
                ['6', 'Garage', 'Door contact + infrared detector'],
                ['7', 'Perimeter', 'Electric fence energiser link'],
                ['8', 'Panic', 'Fixed panic button (main bedroom)'],
              ],
            },
          },
          {
            title: 'Cameras',
            table: {
              headers: ['Camera', 'Position', 'Type'],
              rows: [
                ['CAM 1', 'Front gate', 'Outdoor bullet, night vision'],
                ['CAM 2', 'Driveway', 'Outdoor bullet, night vision'],
                ['CAM 3', 'Back garden', 'Outdoor dome, night vision'],
                ['CAM 4', 'Garage', 'Indoor dome'],
              ],
            },
          },
          {
            title: 'Installer and warranty',
            facts: [
              { label: 'Installer', value: '4DS installation team' },
              { label: 'Installation date', value: '14 Feb 2025' },
              { label: 'Commissioned', value: '15 Feb 2025' },
              { label: 'Warranty', value: '24 months on equipment and workmanship' },
            ],
          },
        ],
      };

    case 'vehicle-fitment':
      return {
        slug,
        name: 'Vehicle tracking & immobiliser fitment certificate',
        kicker: 'Fitment certificate',
        title: 'Vehicle Tracking & Immobiliser Fitment Certificate',
        summary: 'This certifies that a tracking and immobiliser unit was fitted and tested.',
        fileId: '4DS-FIT-01',
        dateLabel: 'Fitted',
        date: '20 Mar 2025',
        sections: [
          {
            title: 'Vehicle',
            facts: [
              { label: 'Owner', value: ctx.holder },
              { label: 'Vehicle', value: `${vehicle} (white)` },
              { label: 'Second vehicle', value: `${vehicle2} (silver)` },
            ],
          },
          {
            title: 'Unit',
            facts: [
              { label: 'Unit serial', value: ctx.owner ? '4DS-TRK-OWN-00417' : '4DS-TRK-00048213' },
              { label: 'Fitment date', value: '20 Mar 2025' },
              { label: 'Fitment centre', value: '4DS fitment centre' },
              { label: 'Tested', value: 'Passed — location, ignition and immobiliser test' },
            ],
          },
          {
            title: 'Features',
            bullets: [
              'Live GPS tracking and trip history',
              'Remote door lock and immobiliser (starter cut)',
              'Theft recovery mode with control room follow-up',
              'Ignition, battery disconnect and tow alerts',
              'Safe-zone and geofence notifications',
            ],
          },
          {
            title: 'Warranty',
            paragraphs: ['The unit and fitment carry a 24-month warranty from the fitment date, provided the unit is not tampered with.'],
          },
        ],
      };

    default:
      return null;
  }
}

/* ------------------------------------------------------------------------------------------
 * SEC-14: detailed protection-file documents. Adds an index, status pills, detail rows,
 * procedure steps, contacts, related documents and a signature / acknowledgement block.
 * ---------------------------------------------------------------------------------------- */

export type DocTone = 'ok' | 'warn' | 'info' | 'bad';
export type DocPill = { label: string; tone: DocTone };
export type DocRow = { label: string; value: string; pill?: DocPill };
export type DocStep = { title: string; text: string };

export type ProtectionDocDetail = {
  /** Index (contents) entries; defaults to the section titles. */
  index?: string[];
  /** Status line under the meta grid. */
  status?: { label: string; pill: DocPill; note?: string };
  pills?: Record<number, DocPill[]>;
  rows?: Record<number, DocRow[]>;
  steps?: Record<number, DocStep[]>;
  contacts?: Record<number, { name: string; role: string; detail: string }[]>;
  signature: { heading: string; statement: string; parties: { role: string; name: string; date: string }[] };
  related?: { slug: string; label: string }[];
};

const P = {
  ok: (label: string): DocPill => ({ label, tone: 'ok' }),
  warn: (label: string): DocPill => ({ label, tone: 'warn' }),
  info: (label: string): DocPill => ({ label, tone: 'info' }),
};

const CONTROL_ROOM = { name: '4DS Control Room', role: 'Control room · 24/7', detail: 'In-app voice call or Control Room Chat' };

function deviceRows(ctx: ProtectionDocContext): DocRow[] {
  const list = ctx.devices.length
    ? ctx.devices
    : [
        { name: 'Android phone (primary)', publicId: 'SEC-DEVICE-ANDROID01', status: 'TRUSTED', isPrimary: true, os: 'Android 15' },
        { name: 'Smartphone (secondary)', publicId: 'SEC-DEVICE-PHONE02', status: 'TRUSTED', isPrimary: false, os: 'iOS 17.5' },
      ];
  return list.map((d) => ({
    label: d.name,
    value: `${d.publicId} · ${d.isPrimary ? 'Primary' : 'Secondary'}${d.os ? ` · ${d.os}` : ''}`,
    pill: d.status === 'TRUSTED' ? P.ok('Trusted') : d.status === 'BLOCKED' || d.status === 'REVOKED' ? { label: d.status.toLowerCase(), tone: 'bad' } : P.warn(d.status.charAt(0) + d.status.slice(1).toLowerCase()),
  }));
}

function signBlock(ctx: ProtectionDocContext, heading: string, statement: string, other = 'For 4DS Solutions (demo)'): ProtectionDocDetail['signature'] {
  return {
    heading,
    statement,
    parties: [
      { role: 'Account holder', name: ctx.holder, date: '16 Dec 2026' },
      { role: other, name: 'Authorised signatory', date: '16 Dec 2026' },
    ],
  };
}

function buildEmergencyProtection(ctx: ProtectionDocContext): ProtectionDoc {
  return {
    slug: 'emergency-protection',
    name: 'Emergency protection file',
    kicker: 'Client protection file',
    title: 'Emergency protection',
    summary:
      'This file records the standing of your contracted emergency protection: devices, access, readiness and the procedure used if you raise an alert.',
    fileId: 'SEC-PROT-4DS-001',
    dateLabel: 'Issued',
    date: '16 Dec 2026',
    sections: [
      {
        title: 'Standing',
        paragraphs: [
          'Protection is verified against your primary device, permitted location, emergency access and control-room contacts. Silent Panic remains in the safety dock and is not replaced by this document.',
        ],
        facts: [
          { label: 'Status', value: 'Protected' },
          { label: 'Primary device', value: 'Android phone (primary) · Primary · Trusted' },
          { label: 'Native SOS', value: 'Unavailable on web' },
          { label: 'Emergency access', value: 'Available' },
          { label: 'Emergency contacts', value: '3 configured' },
          { label: 'Readiness', value: '100%' },
        ],
      },
      {
        title: 'Readiness schedule',
        paragraphs: ['App protection is ready. Native SOS and Crash Detection are device-controlled and not required for in-app Panic.'],
        table: {
          headers: ['Item', 'Status', 'Detail'],
          rows: [
            ['Primary device registered', 'Ready', 'Android phone (primary)'],
            ['Location configured', 'Ready', 'Location shared when an alert is raised'],
            ['Notifications configured', 'Ready', 'Push and in-app alerts'],
            ['Native SOS', 'Device-controlled', 'Not available in this web app. App Panic still works.'],
            ['Emergency contacts configured', 'Ready', '3 contacts'],
            ['Panic tested', 'Ready', 'Controlled drill completed'],
            ['Emergency consent recorded', 'Ready', 'Consent version 2026-09-24'],
            ['Crash Detection (device sensor)', 'Optional', 'Crash Detection integration unavailable — device safety-kit entitlement required'],
            ['Crash sharing entitlement', 'Optional', 'Entitlement not granted — use manual SOS, vehicle panic, or telematics'],
            ['Smart watch', 'Optional', 'Watch Crash Detection not verified on this client'],
            ['Vehicle connection', 'Optional', 'Link a vehicle for telematics crash fallback'],
            ['Voice SOS linked', 'Optional', 'Link voice assistants when available'],
          ],
        },
      },
      {
        title: 'Operating procedure',
        paragraphs: [
          'Native device SOS may operate separately, depending on the device and operating system. This application does not replace emergency services. Response is subject to your security service agreement and network availability.',
        ],
      },
      {
        title: 'Controlled drill',
        paragraphs: [
          'Test emergency system. Sends a labelled test to the control room. Never use your phone’s native Emergency SOS to test this.',
          'Hold 3 seconds. This is not a live emergency.',
        ],
        facts: [
          { label: 'Last drill', value: 'Completed · labelled TEST' },
          { label: 'Result', value: 'Control room received a labelled test' },
        ],
      },
      {
        title: 'Related instruments',
        table: {
          headers: ['Annex', 'Instrument', 'Contents'],
          rows: [
            ['P', 'Emergency contacts', 'Live Panic, Silent Panic, medical and fire holds.'],
            ['A', 'Trusted devices', 'Primary, trusted, temporary, lost and revoked.'],
            ['R', 'Replace primary', 'Revoke the outgoing phone and activate this device as primary.'],
            ['B', 'Emergency access', 'Recover from another phone or the web without weakening authentication.'],
            ['C', 'Emergency permissions', 'Notifications, vibration, location, SOS and device capabilities.'],
            ['C2', 'Emergency setup', 'Guided prompts for the fastest possible emergency response.'],
            ['C3', 'Get the 4DS app', 'Phone, tablet, watch, PWA, and Control Panel — compatible platforms only.'],
            ['C4', 'Compatibility', 'What this device can and cannot do for emergency response.'],
            ['D', 'Policy & consent', 'SOS limitations, medical aid & health data use, and recorded consent.'],
            ['E', 'Emergency contacts', 'Control room remains a separate instrument from personal contacts.'],
            ['F', 'Medical profile', 'Health and medical-aid details for authorised responders only.'],
            ['G', 'Lockdown directive', 'Revoke sessions and restrict trusted-device access.'],
            ['H', 'Activity register', 'Audited security events on this file.'],
            ['S', 'Commissioning', 'Register this device and complete the protection checklist.'],
          ],
        },
      },
      {
        title: 'Registered devices',
      },
      {
        title: 'Emergency contacts & control room',
        paragraphs: ['The control room remains a separate instrument from personal emergency contacts.'],
      },
    ],
  };
}

function detailFor(doc: ProtectionDoc, ctx: ProtectionDocContext): ProtectionDocDetail {
  const member = ctx.owner ? '4DS-OWN-0001' : '4DS-CL-10428';
  const vehicle = ctx.owner ? 'Personal Sedan' : 'Sedan';
  const contacts = [
    CONTROL_ROOM,
    { name: ctx.owner ? 'Owner emergency contact 1' : 'Family emergency contact 1', role: 'Emergency contact · notified on alert', detail: 'Called and messaged when you raise an alert' },
    { name: ctx.owner ? 'Owner emergency contact 2' : 'Family emergency contact 2', role: 'Emergency contact', detail: 'Notified if the first contact cannot be reached' },
  ];
  switch (doc.slug) {
    case 'emergency-protection':
      return {
        status: { label: 'Standing', pill: P.ok('Protected'), note: 'Primary device connected · Location ready' },
        pills: { 0: [P.ok('Protected')], 1: [P.ok('6 of 6 required ready')], 3: [P.ok('Drill passed')] },
        rows: {
          3: [
            { label: 'Drill type', value: 'Labelled TEST panic', pill: P.info('Test only') },
            { label: 'Hold time', value: '3 seconds' },
            { label: 'Last drill', value: 'Completed', pill: P.ok('Received by control room') },
          ],
          5: deviceRows(ctx),
        },
        steps: {
          2: [
            { title: 'Initiation', text: 'App Panic, Silent Panic, or a supported device integration.' },
            { title: 'Platform', text: '4DS receives the event, identity and any permitted location.' },
            { title: 'Control room', text: 'An operator acknowledges and runs the contracted response.' },
            { title: 'Field', text: 'Assigned units respond under the service agreement.' },
          ],
        },
        contacts: { 6: contacts },
        signature: signBlock(ctx, 'Acknowledgement', 'I confirm that I have read this protection file and understand how to raise an alert and what happens next.'),
        related: [
          { slug: 'devices', label: 'Trusted devices record' },
          { slug: 'privacy', label: 'Privacy & POPIA notice' },
          { slug: 'terms', label: 'Terms & Conditions' },
        ],
      };
    case 'terms':
      return {
        status: { label: 'Agreement', pill: P.ok('Accepted'), note: 'Accepted electronically when the account was registered' },
        pills: { 2: [P.info('Client obligations')], 4: [P.info('Consumer Protection Act')] },
        rows: {
          0: [
            { label: 'Parties', value: `4DS Solutions (demo) and ${ctx.holder}` },
            { label: 'Member number', value: member },
            { label: 'Version', value: 'v1.1 · effective 1 Sep 2026' },
            { label: 'Acceptance', value: 'Electronic acceptance in the app', pill: P.ok('Recorded') },
          ],
          1: [
            { label: 'Monitoring', value: '24/7 control room', pill: P.ok('Included') },
            { label: 'Armed response', value: 'Per plan and area availability' },
            { label: 'Medical response', value: 'Per plan' },
            { label: 'Vehicle tracking & immobiliser', value: `${vehicle} and linked vehicles`, pill: P.ok('Active') },
            { label: 'CCTV viewing', value: 'Linked camera systems' },
          ],
          3: [
            { label: 'Billing cycle', value: 'Monthly, in advance' },
            { label: 'Add-ons', value: 'Billed with the monthly subscription' },
            { label: 'Failed payment', value: 'Paid add-ons may pause until settled', pill: P.warn('May pause') },
          ],
          4: [
            { label: 'Notice to cancel', value: 'As stated in your plan' },
            { label: 'Cooling-off', value: 'Where the Consumer Protection Act provides it' },
          ],
        },
        steps: {
          5: [
            { title: 'Report a problem', text: 'Contact the 4DS support desk from Control Room Chat.' },
            { title: 'Review', text: 'The control room reviews the report and responds.' },
            { title: 'Escalate', text: 'If unresolved, ask for the matter to be escalated to a supervisor.' },
          ],
        },
        contacts: { 6: [CONTROL_ROOM, { name: '4DS support desk (demo)', role: 'Account and billing queries', detail: 'Via Control Room Chat' }] },
        signature: signBlock(ctx, 'Acceptance', 'I have read and accept these Terms & Conditions.'),
        related: [
          { slug: 'privacy', label: 'Privacy & POPIA notice' },
          { slug: 'membership', label: 'Membership certificate' },
        ],
      };
    case 'privacy':
      return {
        status: { label: 'Compliance', pill: P.ok('POPIA'), note: 'Protection of Personal Information Act 4 of 2013' },
        rows: {
          1: [
            { label: 'Account details', value: 'Name, contact details, address, membership', pill: P.info('Collected') },
            { label: 'Location', value: 'Phone and vehicle positions, safe-zone events, alert location', pill: P.info('With permission') },
            { label: 'Device identifiers', value: 'Internal device IDs, app and system details, sign-ins' },
            { label: 'CCTV', value: 'Images and recordings from linked cameras' },
            { label: 'Medical information', value: 'Only if you add it to your medical profile', pill: P.warn('Special information') },
            { label: 'Incident records', value: 'Alerts, notes, calls, chats, evidence' },
          ],
          5: [
            { label: 'Account & membership', value: 'Membership period plus legal, tax or dispute period' },
            { label: 'Location history', value: 'Limited period, then deleted or de-identified' },
            { label: 'CCTV recordings', value: 'Retention period of your camera system' },
            { label: 'Incident & evidence', value: 'While needed for the incident, insurance or legal process' },
          ],
          7: [
            { label: 'Access', value: 'Ask what we hold and request a copy' },
            { label: 'Correction / deletion', value: 'Ask us to correct or delete information' },
            { label: 'Objection / withdrawal', value: 'Object to processing or withdraw consent' },
            { label: 'Complaint', value: 'Information Regulator' },
          ],
        },
        steps: {
          7: [
            { title: 'Send a request', text: 'Contact the Information Officer through Control Room Chat.' },
            { title: 'Verify identity', text: 'We confirm the request comes from you or your authorised representative.' },
            { title: 'Response', text: 'We respond within the time POPIA allows and explain any refusal.' },
          ],
        },
        contacts: {
          0: [
            { name: 'Information Officer (demo)', role: 'Information Officer', detail: 'privacy@demo.local · via Control Room Chat' },
            { name: 'Information Regulator', role: 'Regulator for POPIA', detail: 'Complaints about the handling of personal information' },
          ],
        },
        signature: signBlock(ctx, 'Acknowledgement', 'I acknowledge that I have read this privacy notice.'),
        related: [
          { slug: 'terms', label: 'Terms & Conditions' },
          { slug: 'emergency-protection', label: 'Emergency protection file' },
        ],
      };
    case 'devices':
      return {
        status: { label: 'Device trust', pill: P.ok('Primary trusted'), note: 'Android phone (primary) · Verified' },
        pills: { 1: [P.ok('Verified')] },
        rows: {
          1: deviceRows(ctx),
          2: [
            { label: 'Identifier', value: 'Internal device ID', pill: P.ok('In use') },
            { label: 'IMEI', value: 'Never used as the primary security identifier' },
            { label: 'Location', value: 'Shown only where legally permitted and permission exists' },
          ],
        },
        steps: {
          3: [
            { title: 'Lock', text: 'Lock the device from Trusted devices.' },
            { title: 'Mark lost', text: 'Mark the device lost so it can no longer be used to sign in.' },
            { title: 'Notify', text: 'Contact the control room so the device is removed from your file.' },
            { title: 'Replace', text: 'Register a new primary device with Replace primary.' },
          ],
        },
        contacts: { 3: [CONTROL_ROOM] },
        signature: signBlock(ctx, 'Acknowledgement', 'I confirm that the devices listed above are registered to my account.'),
        related: [{ slug: 'emergency-protection', label: 'Emergency protection file' }],
      };
    case 'membership':
      return {
        status: { label: 'Membership', pill: P.ok('Active'), note: `Member ${member} · since 1 Mar 2025` },
        pills: { 0: [P.ok('Active')], 1: [P.ok('All included')] },
        rows: {
          1: [
            { label: 'Panic, medical & alarm response', value: '24/7 control room monitoring', pill: P.ok('Included') },
            { label: 'Family tracking & safe zones', value: 'Live tracking and enter/exit alerts', pill: P.ok('Included') },
            { label: 'Vehicle tracking & immobiliser', value: ctx.owner ? 'Personal Sedan, Work Bakkie' : 'Sedan, Hatchback', pill: P.ok('Included') },
            { label: 'Home monitoring & CCTV', value: ctx.homeAddress, pill: P.ok('Included') },
            { label: 'Evidence vault & 4DS Assistant', value: 'Incident evidence and in-app assistance', pill: P.ok('Included') },
          ],
          2: [
            { label: 'Source', value: '4DS membership record' },
            { label: 'Reference', value: `4DS-MEM-01 / ${member}` },
            { label: 'Validity', value: 'While the membership is active', pill: P.ok('Valid') },
          ],
        },
        contacts: { 2: [CONTROL_ROOM] },
        signature: signBlock(ctx, 'Certification', 'Certified that the member named above is in good standing.', 'Certified by 4DS Solutions (demo)'),
        related: [
          { slug: 'terms', label: 'Terms & Conditions' },
          { slug: 'vehicle-fitment', label: 'Vehicle fitment certificate' },
        ],
      };
    case 'home-installation':
      return {
        status: { label: 'System', pill: P.ok('Commissioned'), note: `${ctx.homeAddress} · monitored 24/7` },
        pills: { 1: [P.ok('8 zones')], 2: [P.ok('4 cameras')] },
        rows: {
          0: [
            { label: 'Keypad', value: 'LCD keypad at the entrance hall' },
            { label: 'Siren', value: 'Outdoor siren with strobe' },
            { label: 'Backup battery', value: 'Sealed battery, approx. 8 hours standby' },
            { label: 'Communicator', value: 'Dual-path (network + cellular) to the control room', pill: P.ok('Online') },
            { label: 'Electric fence', value: 'Energiser linked to zone 7', pill: P.ok('Linked') },
          ],
          3: [
            { label: 'Installer registration', value: '4DS installation team' },
            { label: 'Handover', value: 'System tested zone by zone and demonstrated to the client', pill: P.ok('Signed off') },
            { label: 'Warranty ends', value: '14 Feb 2027' },
            { label: 'Service contact', value: '4DS control room · technical call-outs' },
          ],
        },
        steps: {
          3: [
            { title: 'Test', text: 'Each zone, the panic button, siren and communicator were tested.' },
            { title: 'Monitor', text: 'Test signals were received and acknowledged by the control room.' },
            { title: 'Handover', text: 'The client was shown how to arm, disarm and raise a panic.' },
          ],
        },
        contacts: { 3: [CONTROL_ROOM] },
        signature: signBlock(ctx, 'Handover sign-off', 'I confirm that the installation was completed and handed over as recorded.', 'Installer, 4DS installation team'),
        related: [
          { slug: 'membership', label: 'Membership certificate' },
          { slug: 'emergency-protection', label: 'Emergency protection file' },
        ],
      };
    case 'evidence':
      return {
        status: { label: 'Vault', pill: P.ok('Secured'), note: 'Access to evidence is logged' },
        rows: {
          2: [
            { label: 'Uploaded by', value: 'Client or responding officer' },
            { label: 'Linked to', value: 'Incident record', pill: P.info('Linked') },
            { label: 'Access', value: 'Account holder and authorised control room staff' },
          ],
        },
        steps: {
          2: [
            { title: 'Capture', text: 'Photos, video or documents are added to the incident.' },
            { title: 'Store', text: 'Files are stored in the evidence vault with the incident reference.' },
            { title: 'Release', text: 'Copies are released only on an authorised request, and the release is logged.' },
          ],
        },
        contacts: { 3: [CONTROL_ROOM] },
        signature: signBlock(ctx, 'Acknowledgement', 'I confirm that the evidence listed above relates to my incidents and has not been altered by me.'),
        related: [{ slug: 'emergency-protection', label: 'Emergency protection file' }],
      };
    case 'policies':
      return {
        status: { label: 'Guide', pill: P.info('Plain English'), note: 'Demo content — not legal advice.' },
        rows: Object.fromEntries(
          POLICY_SECTIONS.map((sec, i) => [i, sec.docs.map((d) => ({ label: 'Related document', value: d.label, pill: P.info('Download') }))]),
        ),
        signature: signBlock(ctx, 'Acknowledgement', 'I acknowledge that I have read this guide to the policies and regulations that apply to my service.'),
        related: [
          { slug: 'privacy', label: 'Privacy & POPIA notice' },
          { slug: 'terms', label: 'Terms & Conditions' },
        ],
      };
    case 'vehicle-fitment':
    default:
      return {
        status: { label: 'Unit', pill: P.ok('Fitted & tested'), note: `${vehicle} · tracking and immobiliser active` },
        pills: { 1: [P.ok('Passed')], 3: [P.info('24 months')] },
        rows: {
          2: [
            { label: 'Live GPS tracking', value: 'Real-time position and trip history', pill: P.ok('Active') },
            { label: 'Remote lock', value: 'Lock and unlock from the app', pill: P.ok('Active') },
            { label: 'Immobiliser', value: 'Remote starter cut after verification', pill: P.ok('Active') },
            { label: 'Theft recovery', value: 'Recovery mode with control room follow-up', pill: P.ok('Active') },
            { label: 'Alerts', value: 'Ignition, battery disconnect, tow and geofence' },
          ],
          3: [
            { label: 'Warranty ends', value: '20 Mar 2027' },
            { label: 'Condition', value: 'Unit must not be tampered with' },
          ],
        },
        steps: {
          1: [
            { title: 'Location test', text: 'The unit reported its position to the control room.' },
            { title: 'Ignition test', text: 'Ignition on/off events were received.' },
            { title: 'Immobiliser test', text: 'The starter cut was tested and released.' },
          ],
        },
        contacts: { 3: [CONTROL_ROOM] },
        signature: signBlock(ctx, 'Fitment sign-off', 'I confirm that the tracking and immobiliser unit was fitted and tested as recorded.', 'Fitment technician, 4DS fitment centre'),
        related: [{ slug: 'membership', label: 'Membership certificate' }],
      };
  }
}

export function buildDetailedProtectionDoc(slug: string, ctx: ProtectionDocContext): (ProtectionDoc & { detail: ProtectionDocDetail }) | null {
  const base =
    slug === 'emergency-protection'
      ? buildEmergencyProtection(ctx)
      : slug === 'evidence'
        ? buildEvidenceDoc(ctx)
        : slug === 'policies'
          ? buildPoliciesDoc()
          : buildProtectionDoc(slug, ctx);
  if (!base) return null;
  const doc = { ...base, sections: base.sections.map((s) => ({ ...s })) };
  if (slug === 'emergency-protection') {
    // Devices are listed as detail rows instead of the plain table.
    doc.sections[5] = { title: 'Registered devices', paragraphs: ['Devices registered to this protection file.'] };
  }
  if (slug === 'terms' || slug === 'privacy') doc.footer = DEMO_NOTE;
  const detail = detailFor(doc, ctx);
  detail.index = doc.sections.map((s) => s.title);
  return { ...doc, detail };
}

function fmtWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const TYPE_LABEL: Record<string, string> = {
  'image/jpeg': 'JPEG image',
  'image/png': 'PNG image',
  'image/webp': 'WebP image',
  'video/mp4': 'MP4 video',
  'audio/mpeg': 'MP3 audio',
  'application/pdf': 'PDF document',
};

/** Evidence vault file: every stored evidence item, its incident, status and files. */
function buildEvidenceDoc(ctx: ProtectionDocContext): ProtectionDoc {
  const items = ctx.evidence ?? [];
  const files = items.reduce((n, i) => n + i.files.length, 0);
  return {
    slug: 'evidence',
    name: 'Evidence vault file',
    kicker: 'Evidence record',
    title: 'Evidence Vault File',
    summary: `Evidence stored for ${ctx.holder}: ${items.length} incident${items.length === 1 ? '' : 's'} with ${files} file${files === 1 ? '' : 's'}.`,
    fileId: '4DS-EVD-01',
    dateLabel: 'Issued',
    date: '16 Dec 2026',
    sections: [
      {
        title: 'Vault summary',
        facts: [
          { label: 'Account holder', value: ctx.holder },
          { label: 'Incidents with evidence', value: String(items.length) },
          { label: 'Stored files', value: String(files) },
          { label: 'Storage', value: 'Secure evidence vault · access logged' },
        ],
      },
      {
        title: 'Evidence items',
        table: {
          headers: ['Incident', 'Type', 'Status', 'Reported', 'Files'],
          rows: items.length
            ? items.map((i) => [i.title ?? i.type, i.type, i.status, fmtWhen(i.createdAt), i.files.join(', ') || '—'])
            : [['No evidence stored yet', '—', '—', '—', '—']],
        },
      },
      {
        title: 'Chain of custody',
        paragraphs: ['Each file is stored with the incident it belongs to and is released only to authorised people, for example for an investigation or insurance claim.'],
      },
      {
        title: 'Handling and retention',
        bullets: [
          'Do not edit or alter original files.',
          'Share evidence only through the control room or an authorised request.',
          'Evidence is kept while needed for the incident, insurance or legal processes.',
        ],
      },
    ],
  };
}

type PolicySectionLite = { title: string; body: string[]; bullets?: string[]; docs: { slug: string; label: string }[] };

export const POLICY_SECTIONS: PolicySectionLite[] = [
  {
    title: 'POPIA — Protection of Personal Information Act 4 of 2013',
    body: [
      'POPIA sets the rules for how organisations in South Africa collect, use, store and share personal information. It requires that information is processed lawfully and for a clear purpose, kept only as long as needed, and protected against loss or unauthorised access.',
    ],
    bullets: [
      'Lawful processing: we process your information to provide the security services you signed up for, with your consent, or where the law allows.',
      'Consent: where we rely on consent, you can withdraw it, although some services may then not work.',
      'Your rights: you may ask what we hold, ask for corrections or deletion, and object to certain processing.',
      'Information Regulator: the body that oversees POPIA. You can complain to it if you believe your information was mishandled.',
    ],
    docs: [{ slug: 'privacy', label: 'Privacy & POPIA notice' }],
  },
  {
    title: 'PSIRA — Private Security Industry Regulation Act 56 of 2001',
    body: [
      'PSIRA regulates the private security industry in South Africa. Security service providers, including armed response and guarding companies, and their security officers must be registered with the Private Security Industry Regulatory Authority.',
      '4DS works as a registered security service provider (demo), and response officers are expected to be registered and to carry identification.',
    ],
    docs: [
      { slug: 'terms', label: 'Terms & Conditions' },
      { slug: 'membership', label: 'Membership certificate' },
    ],
  },
  {
    title: 'CPA — Consumer Protection Act',
    body: ['The Consumer Protection Act protects consumers when they buy goods and services. It requires fair, clear agreements and honest marketing.'],
    bullets: [
      'Cancellation: fixed-term consumer agreements can generally be cancelled by giving the notice the Act allows, and the supplier may charge a reasonable cancellation penalty.',
      'Cooling-off: for certain agreements concluded as a result of direct marketing, you may cancel within the cooling-off period without a reason or penalty.',
    ],
    docs: [
      { slug: 'terms', label: 'Terms & Conditions' },
      { slug: 'membership', label: 'Membership certificate' },
    ],
  },
  {
    title: 'ECTA — Electronic Communications and Transactions Act',
    body: [
      'ECTA gives legal recognition to electronic communications, records and signatures. Agreements accepted in the app, consent recorded electronically, and documents sent or downloaded electronically can be valid and kept as records.',
      'It also sets duties for suppliers who sell online, such as giving clear information about the supplier and the transaction.',
    ],
    docs: [{ slug: 'terms', label: 'Terms & Conditions' }],
  },
  {
    title: 'RICA — SIM cards and devices',
    body: [
      'RICA (the Regulation of Interception of Communications and Provision of Communication-Related Information Act) requires SIM cards to be registered to an identified person.',
      'Tracking units and some alarm communicators use a SIM card to send signals. These SIMs are registered by 4DS or its network provider and are used only for the security service.',
    ],
    docs: [
      { slug: 'vehicle-fitment', label: 'Vehicle fitment certificate' },
      { slug: 'devices', label: 'Trusted devices record' },
    ],
  },
  {
    title: 'CCTV and recording notice',
    body: [
      'Cameras on your property record video, and sometimes audio, to help prevent and investigate incidents. Recordings are kept for a limited time and viewed only by authorised people, or shared where the law requires.',
      'Let people who visit or work at your property know that cameras are in use, for example with a notice at the entrance.',
    ],
    docs: [
      { slug: 'privacy', label: 'Privacy & POPIA notice' },
      { slug: 'home-installation', label: 'Home security installation record' },
    ],
  },
  {
    title: 'Location tracking consent',
    body: [
      'Location tracking for your phone, family members and vehicles is used for safety: live tracking, safe-zone alerts and finding you when you raise an alert.',
      'Family members should know they are being tracked and agree to it. You can turn tracking off for a member, and you can manage location permission on your device.',
    ],
    docs: [{ slug: 'privacy', label: 'Privacy & POPIA notice' }],
  },
  {
    title: 'Automatic crash detection & motion sensors',
    body: [
      'When enabled in Settings, the app monitors your device motion sensors (accelerometer) to detect sudden high-impact forces consistent with a vehicle collision.',
      'If an impact is detected, a 15-second audible and vibrating countdown appears so you can cancel false alarms (such as a dropped phone). If not cancelled before zero, an SOS alert is sent automatically. Sensor availability, battery state, OS permissions and cellular connectivity affect detection; crash detection is a safety aid and cannot guarantee detection of every collision.',
    ],
    docs: [
      { slug: 'emergency-protection', label: 'Emergency protection file' },
      { slug: 'terms', label: 'Terms & Conditions' },
    ],
  },
  {
    title: 'Emergency SOS & rapid hardware triggers',
    body: [
      'You can trigger an emergency SOS from the app, via crash detection, or through rapid hardware triggers (such as 5 rapid presses of the power or emergency button where supported by your operating system or native app wrapper).',
      'Hardware button triggers depend on your phone manufacturer and operating system settings. You are responsible for enabling Emergency SOS in your device settings and testing compatibility.',
    ],
    docs: [
      { slug: 'emergency-protection', label: 'Emergency protection file' },
      { slug: 'devices', label: 'Trusted devices record' },
    ],
  },
  {
    title: 'Live phone & vehicle GPS tracking during active SOS',
    body: [
      'While an SOS, crash or panic alert is active, the app continuously collects and transmits your phone’s live GPS coordinates together with your linked vehicle’s live location and human-readable street address.',
      'These live coordinates and address details are shared with the control room and with confirmed, dispatched response officers so responders can navigate directly to you. Live emergency tracking stops when you mark yourself safe ("I’m safe") or when the incident is resolved.',
    ],
    docs: [
      { slug: 'privacy', label: 'Privacy & POPIA notice' },
      { slug: 'emergency-protection', label: 'Emergency protection file' },
    ],
  },
  {
    title: 'Remote vehicle immobilisation',
    body: [
      'Where your vehicle is fitted with a compatible immobiliser and you have authorised remote immobilisation, you or an authorised responder may engage or request immobilisation during a confirmed theft or panic event.',
      'Immobilisation is designed to engage safely (preventing restart or engaging at safe speed per hardware specification). Release of an immobilised vehicle requires owner or control-room verification. You consent to remote immobilisation actions taken under your account or confirmed emergency dispatch.',
    ],
    docs: [
      { slug: 'vehicle-fitment', label: 'Vehicle fitment certificate' },
      { slug: 'terms', label: 'Terms & Conditions' },
    ],
  },
  {
    title: 'Alert notifications, audio ringing, vibration & patrol evidence',
    body: [
      'The app uses browser/device notifications, synthesized alarm/ringing audio and device vibration to alert you and response officers to panics, incoming calls and confirmed dispatches. You may manage notification and sound permissions on your device.',
      'Response officers and field technicians may capture timestamped checkpoint, incident or installation proof photographs during shifts and dispatches. Captured photos are stored as operational evidence and retained in accordance with our privacy notice and applicable law.',
    ],
    docs: [
      { slug: 'evidence', label: 'Evidence vault file' },
      { slug: 'privacy', label: 'Privacy & POPIA notice' },
    ],
  },
  {
    title: 'Medical information sharing consent',
    body: [
      'Your medical profile (blood type, allergies, conditions, medication and medical aid details) is special personal information. It is shared with responders only if you agree, and only to help them treat you in an emergency.',
      'You can change or withdraw this consent from your medical profile or the consent page at any time.',
    ],
    docs: [{ slug: 'privacy', label: 'Privacy & POPIA notice' }],
  },
];

function buildPoliciesDoc(): ProtectionDoc {
  return {
    slug: 'policies',
    name: 'Policies & regulations',
    kicker: 'Client protection file',
    title: 'Policies & regulations',
    summary: 'A plain-English guide to the laws and consents that apply to your 4DS service, with links to the related documents.',
    fileId: '4DS-POL-01',
    dateLabel: 'Updated',
    date: '1 Sep 2026',
    sections: POLICY_SECTIONS.map((s) => ({
      title: s.title,
      paragraphs: s.body,
      bullets: [...(s.bullets ?? []), `Related documents: ${s.docs.map((d) => d.label).join(', ')}`],
    })),
    footer: DEMO_NOTE,
  };
}

export const ALL_PROTECTION_DOC_SLUGS = ['emergency-protection', ...PROTECTION_DOC_SLUGS, 'evidence', 'policies'] as const;

export const DOC_TYPE_LABEL: Record<string, string> = {
  'emergency-protection': 'Protection file',
  terms: 'Agreement',
  privacy: 'Privacy notice',
  devices: 'Device record',
  membership: 'Certificate',
  'home-installation': 'Installation record',
  'vehicle-fitment': 'Certificate',
  evidence: 'Evidence vault',
  policies: 'Policies',
};

export const DOC_TAGS: Record<string, string[]> = {
  'emergency-protection': ['panic', 'sos', 'readiness', 'drill', 'procedure', 'silent panic', 'contacts', 'devices'],
  terms: ['terms', 'conditions', 'agreement', 'cancellation', 'fees', 'legal'],
  privacy: ['popia', 'privacy', 'personal information', 'consent', 'retention', 'legal'],
  devices: ['devices', 'phone', 'trusted', 'lost', 'security'],
  membership: ['membership', 'plan', 'certificate', 'services'],
  'home-installation': ['home', 'alarm', 'installation', 'zones', 'cameras', 'warranty'],
  'vehicle-fitment': ['vehicle', 'tracking', 'immobiliser', 'fitment', 'certificate'],
  evidence: ['evidence', 'vault', 'photos', 'files', 'incident', 'custody'],
  policies: ['policies', 'regulations', 'popia', 'psira', 'cpa', 'ecta', 'rica', 'cctv', 'consent', 'legal'],
};

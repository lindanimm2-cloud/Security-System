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

'use client';

import Link from 'next/link';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { SecurityArticle, SecurityDocFrame } from '@/components/security/SecurityDocFrame';

type PolicySection = {
  id: string;
  title: string;
  body: string[];
  bullets?: string[];
  docs: { slug: string; label: string }[];
};

const SECTIONS: PolicySection[] = [
  {
    id: 'popia',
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
    id: 'psira',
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
    id: 'cpa',
    title: 'CPA — Consumer Protection Act',
    body: [
      'The Consumer Protection Act protects consumers when they buy goods and services. It requires fair, clear agreements and honest marketing.',
    ],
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
    id: 'ecta',
    title: 'ECTA — Electronic Communications and Transactions Act',
    body: [
      'ECTA gives legal recognition to electronic communications, records and signatures. Agreements accepted in the app, consent recorded electronically, and documents sent or downloaded electronically can be valid and kept as records.',
      'It also sets duties for suppliers who sell online, such as giving clear information about the supplier and the transaction.',
    ],
    docs: [{ slug: 'terms', label: 'Terms & Conditions' }],
  },
  {
    id: 'rica',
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
    id: 'cctv',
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
    id: 'location',
    title: 'Location tracking consent',
    body: [
      'Location tracking for your phone, family members and vehicles is used for safety: live tracking, safe-zone alerts and finding you when you raise an alert.',
      'Family members should know they are being tracked and agree to it. You can turn tracking off for a member, and you can manage location permission on your device.',
    ],
    docs: [{ slug: 'privacy', label: 'Privacy & POPIA notice' }],
  },
  {
    id: 'medical',
    title: 'Medical information sharing consent',
    body: [
      'Your medical profile (blood type, allergies, conditions, medication and medical aid details) is special personal information. It is shared with responders only if you agree, and only to help them treat you in an emergency.',
      'You can change or withdraw this consent from your medical profile or the consent page at any time.',
    ],
    docs: [{ slug: 'privacy', label: 'Privacy & POPIA notice' }],
  },
];

function PoliciesContent() {
  return (
    <div className="page-content sec-page policies-page">
      <SecurityDocFrame
        docId="4DS-POL-01"
        kicker="Client protection file"
        title="Policies & regulations"
        summary="A plain-English guide to the laws and consents that apply to your 4DS service, with links to the related documents."
        toc={SECTIONS.map((s) => ({ id: s.id, label: s.title.split(' — ')[0] }))}
      >
        {SECTIONS.map((s, i) => (
          <SecurityArticle key={s.id} id={s.id} number={String(i + 1).padStart(2, '0')} title={s.title}>
            {s.body.map((p) => (
              <p key={p}>{p}</p>
            ))}
            {s.bullets ? (
              <ul className="pfile__list">
                {s.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            ) : null}
            <p className="policies-page__docs">
              {s.docs.map((d) => (
                <Link key={d.slug} href={`/portal/documents/${d.slug}/view`} className="policies-page__doc">
                  <span aria-hidden>⤓</span> {d.label}
                </Link>
              ))}
            </p>
          </SecurityArticle>
        ))}
        <p className="pfile-page__links">
          <Link href="/portal/documents">All documents →</Link>
        </p>
        <p className="policies-page__footer">Demo content — not legal advice.</p>
      </SecurityDocFrame>
    </div>
  );
}

export default function PoliciesPage() {
  return (
    <PortalLayout>
      <PoliciesContent />
    </PortalLayout>
  );
}

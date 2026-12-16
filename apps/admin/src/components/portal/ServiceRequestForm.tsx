'use client';

import { FormEvent, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { UiSelect } from '@/components/ui/UiSelect';
import { ReqIcon } from '@/components/portal/ServiceRequestIcons';
import { clientApi } from '@/lib/api-client';
import { friendlyErrorMessage } from '@/lib/friendly-error';
import {
  fieldVisible,
  type ServiceRequestDef,
} from '@/lib/service-requests';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function localDateTime(offsetMinutes = 0) {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function emptyValues(def: ServiceRequestDef): Record<string, string | boolean> {
  const next: Record<string, string | boolean> = {};
  for (const field of def.fields) {
    if (field.type === 'checkbox') next[field.name] = false;
    else if (field.type === 'number') next[field.name] = String(field.min ?? 1);
    else if (field.type === 'datetime-local') {
      const later = /end|arrive/i.test(field.name);
      next[field.name] = localDateTime(later ? 60 : 15);
    } else next[field.name] = '';
  }
  return next;
}

export function ServiceRequestForm({ def }: { def: ServiceRequestDef }) {
  const router = useRouter();
  const [values, setValues] = useState(() => emptyValues(def));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const visible = useMemo(
    () => def.fields.filter((field) => fieldVisible(field, values)),
    [def.fields, values],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const missing = visible.find(
      (field) => field.required && field.type === 'select' && !String(values[field.name] ?? ''),
    );
    if (missing) {
      setError(`Choose ${missing.label.toLowerCase()}.`);
      return;
    }
    setBusy(true);
    setError('');
    const details: Record<string, string | boolean | number> = {};
    for (const field of visible) {
      const raw = values[field.name];
      if (field.type === 'checkbox') details[field.name] = Boolean(raw);
      else if (field.type === 'number') details[field.name] = Number(raw || 0);
      else details[field.name] = String(raw ?? '');
    }
    try {
      await clientApi.post('/client/service-requests', { kind: def.kind, details });
      router.push('/portal/requests?submitted=1');
    } catch (err) {
      setError(friendlyErrorMessage(err, 'save'));
    } finally {
      setBusy(false);
    }
  }

  const renderField = (field: (typeof def.fields)[number]) => {
    const id = `svc-${def.kind}-${field.name}`;
    if (field.type === 'checkbox') {
      return (
        <label key={field.name} className="svc-req__check svc-req__span" htmlFor={id}>
          <input
            id={id}
            type="checkbox"
            checked={Boolean(values[field.name])}
            onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.checked }))}
          />
          <span>{field.label}</span>
        </label>
      );
    }
    const helper = field.hint ?? FIELD_HELP[`${def.kind}.${field.name}`] ?? FIELD_HELP[`*.${field.name}`];
    return (
      <label key={field.name} htmlFor={id} className={`svc-req__field${field.type === 'textarea' ? ' svc-req__span' : ''}`}>
        <span className="svc-req__label">
          {field.label}
          {field.required ? <em className="svc-req__req" aria-hidden> *</em> : <em className="svc-req__opt">Optional</em>}
        </span>
        {field.type === 'textarea' ? (
          <textarea
            id={id}
            rows={3}
            required={field.required}
            placeholder={field.placeholder}
            value={String(values[field.name] ?? '')}
            onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
          />
        ) : field.type === 'select' ? (
          <UiSelect
            ariaLabel={field.label}
            compact={false}
            placeholder="Select…"
            value={String(values[field.name] ?? '')}
            onChange={(value) => setValues((prev) => ({ ...prev, [field.name]: value }))}
            options={[
              { value: '', label: 'Select…' },
              ...(field.options ?? []).map((opt) => ({ value: opt.value, label: opt.label })),
            ]}
          />
        ) : (
          <input
            id={id}
            type={field.type}
            required={field.required}
            min={field.min}
            placeholder={field.placeholder}
            value={String(values[field.name] ?? '')}
            onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
          />
        )}
        {helper ? <span className="svc-req__hint">{helper}</span> : null}
      </label>
    );
  };

  const groups = groupFields(visible);

  return (
    <form className="form-card form-card--request svc-form" onSubmit={(e) => void onSubmit(e)}>
      <div className="svc-req__intro svc-form__intro">
        <span className="svc-form__ic" aria-hidden>
          <ReqIcon name={def.kind} />
        </span>
        <p className="text-muted">{def.summary}</p>
      </div>

      {groups.map((g) => (
        <fieldset key={g.title} className="svc-form__group">
          <legend className="svc-form__legend">{g.title}</legend>
          <div className="svc-req__grid">{g.fields.map(renderField)}</div>
        </fieldset>
      ))}

      {error ? (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="svc-req__actions svc-form__actions">
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? <LoadingSpinner label="" size="sm" /> : def.submitLabel}
        </button>
        <Link href="/portal/requests" className="btn-ghost">
          Cancel
        </Link>
      </div>
    </form>
  );
}

const FIELD_HELP: Record<string, string> = {
  '*.fromLocation': 'Where the trip starts',
  '*.toLocation': 'Where you are going',
  '*.notes': 'Only the control room sees this',
  '*.whenAt': 'Date and local time',
  'check-in.startAt': 'When the first check-in window opens',
  'check-in.endAt': 'After this time the timer stops',
  'check-in.intervalMinutes': 'We alert you at each interval',
  'check-in.location': 'Area or address, e.g. Gateway mall',
  'journey.departAt': 'When you leave',
  'journey.arriveAt': 'We check on you if you have not arrived by then',
  '*.vehicleCount': 'Including the escorted vehicle',
  'escort.toLocation': 'Destination address or venue',
  'escort.fromLocation': 'Pickup address',
  'wellness.personName': 'Yourself or a family member',
  'roadside.vehiclePlate': 'Registration plate, e.g. ND 123-456',
};

const GROUP_FOR: Record<string, string> = {
  fromLocation: 'Route',
  toLocation: 'Route',
  departAt: 'Schedule',
  arriveAt: 'Schedule',
  startAt: 'Schedule',
  endAt: 'Schedule',
  intervalMinutes: 'Schedule',
  whenAt: 'Schedule',
  durationMinutes: 'Sharing',
  shareWith: 'Sharing',
  travelMode: 'Trip details',
  vehicleCount: 'Trip details',
  passengers: 'Trip details',
  escortType: 'Trip details',
  checkType: 'Details',
  personName: 'Details',
  issue: 'Details',
  vehiclePlate: 'Details',
  location: 'Details',
  hasCargo: 'Cargo',
  productType: 'Cargo',
  productNotes: 'Cargo',
  notes: 'Notes',
};

function groupFields<T extends { name: string }>(fields: T[]): { title: string; fields: T[] }[] {
  const order = ['Route', 'Schedule', 'Sharing', 'Trip details', 'Details', 'Cargo', 'Notes'];
  const map = new Map<string, T[]>();
  for (const f of fields) {
    const g = GROUP_FOR[f.name] ?? 'Details';
    map.set(g, [...(map.get(g) ?? []), f]);
  }
  return order.filter((t) => map.has(t)).map((title) => ({ title, fields: map.get(title)! }));
}

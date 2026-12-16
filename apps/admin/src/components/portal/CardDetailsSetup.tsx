'use client';

import { useState } from 'react';

/**
 * Card details on the subscription / billing pages: compact "Add card" button first,
 * the card form expands on tap. Demo only — card details are not stored or charged here.
 */
export function CardDetailsSetup() {
  const [expanded, setExpanded] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const [name, setName] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [err, setErr] = useState<string | null>(null);

  if (!expanded) {
    return (
      <section className="portal-card billing-card-setup billing-setup-collapsed" aria-label="Card details">
        <button
          type="button"
          className="billing-setup-collapsed__btn"
          aria-expanded={false}
          data-setup-toggle="card"
          onClick={() => setExpanded(true)}
        >
          <span className="billing-setup-collapsed__text">
            <strong>{saved ? `Card ending •••• ${saved}` : 'Add card'}</strong>
            <small>{saved ? 'Tap to update your card details' : 'Pay by credit or debit card'}</small>
          </span>
          <span className="billing-setup-collapsed__chev" aria-hidden>›</span>
        </button>
      </section>
    );
  }

  const digits = number.replace(/\D/g, '');
  return (
    <section className="portal-card billing-card-setup" aria-label="Card details">
      <div className="card-header-row">
        <h2>Card details</h2>
      </div>
      <form
        className="billing-debit__form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (digits.length < 13 || digits.length > 19) return setErr('Enter a valid card number');
          if (!/^\d{2}\/\d{2}$/.test(expiry.trim())) return setErr('Enter the expiry as MM/YY');
          if (!/^\d{3,4}$/.test(cvv.trim())) return setErr('Enter the CVV');
          setErr(null);
          setSaved(digits.slice(-4));
          setNumber('');
          setCvv('');
          setExpanded(false);
        }}
      >
        <div className="form-grid">
          <label className="form-field form-field--full">
            <span>Cardholder name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="As on card" autoComplete="cc-name" />
          </label>
          <label className="form-field form-field--full">
            <span>Card number</span>
            <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="4111 1111 1111 1111" inputMode="numeric" autoComplete="cc-number" />
          </label>
          <label className="form-field">
            <span>Expiry</span>
            <input value={expiry} onChange={(e) => setExpiry(e.target.value)} placeholder="MM/YY" inputMode="numeric" autoComplete="cc-exp" />
          </label>
          <label className="form-field">
            <span>CVV</span>
            <input value={cvv} onChange={(e) => setCvv(e.target.value)} placeholder="123" inputMode="numeric" autoComplete="cc-csc" />
          </label>
        </div>
        {err ? <div className="alert alert--error">{err}</div> : null}
        <div className="btn-row">
          <button type="submit" className="btn-primary">Save card</button>
          <button type="button" className="btn-secondary" onClick={() => { setErr(null); setExpanded(false); }}>Cancel</button>
        </div>
      </form>
    </section>
  );
}

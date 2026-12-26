import React, { useEffect } from 'react';
import { STATUS_LABELS, fmtDateTime } from '../api';

export function Field({ label, hint, error, children, htmlFor, required }) {
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      {label && (
        <label htmlFor={htmlFor}>
          {label}
          {required ? ' *' : ''}
          {hint ? <span className="hint"> — {hint}</span> : null}
        </label>
      )}
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : null}
    </div>
  );
}

export function TextInput({ label, hint, error, id, ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <input id={id} name={id} {...rest} aria-invalid={error ? 'true' : undefined} />
    </Field>
  );
}

export function TextArea({ label, hint, error, id, ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <textarea id={id} name={id} {...rest} aria-invalid={error ? 'true' : undefined} />
    </Field>
  );
}

export function Select({ label, hint, error, id, options, children, ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <select id={id} name={id} {...rest} aria-invalid={error ? 'true' : undefined}>
        {children || options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
    </Field>
  );
}

export function Alert({ kind = 'info', children }) {
  return <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABELS[status] || status}</span>;
}

export function Spinner({ label = 'Loading…' }) {
  return <div className="muted center" style={{ padding: '2rem 0' }}>{label}</div>;
}

export function ErrorMessage({ error }) {
  if (!error) return null;
  return <Alert kind="error">{error.message || String(error)}</Alert>;
}

export function Toasts({ items, onDismiss }) {
  useEffect(() => {
    if (!items.length) return undefined;
    const t = setTimeout(() => onDismiss(items[0].id), 5000);
    return () => clearTimeout(t);
  }, [items, onDismiss]);
  return (
    <div className="no-print" style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 100, display: 'grid', gap: '.5rem', maxWidth: 'min(420px, calc(100vw - 32px))' }}>
      {items.map((t) => (
        <div key={t.id} className={`alert alert-${t.kind === 'error' ? 'error' : 'ok'}`} style={{ boxShadow: 'var(--shadow)', marginBottom: 0 }}>{t.text}</div>
      ))}
    </div>
  );
}

export function Modal({ title, children, onClose, wide }) {
  return (
    <div className="no-print" style={{ position: 'fixed', inset: 0, background: 'rgba(7, 22, 42, .55)', zIndex: 90, display: 'grid', placeItems: 'center', padding: '1rem', overflowY: 'auto' }}>
      <div className="card card-lg" style={{ width: wide ? 'min(720px, 100%)' : 'min(520px, 100%)', maxHeight: '92vh', overflowY: 'auto' }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row-between mb-2">
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="link-btn" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function KV({ items }) {
  return (
    <div className="kv">
      {items.map(([k, v]) => (
        <div key={k}>
          <span>{k}</span>
          <strong>{v === null || v === undefined || v === '' ? '—' : v}</strong>
        </div>
      ))}
    </div>
  );
}

export function NotificationsPanel({ items, onMarkRead, empty = 'No notifications yet.' }) {
  if (!items?.length) return <p className="muted small">{empty}</p>;
  return (
    <ul className="timeline">
      {items.map((n) => (
        <li key={n.id} style={{ borderLeftColor: n.read_at ? 'var(--line)' : 'var(--gold)' }}>
          <strong>{n.title}{!n.read_at && n.user_id ? ' •' : ''}</strong>
          <div style={{ whiteSpace: 'pre-wrap' }}>{n.body}</div>
          <div className="tiny muted mt-1">
            {fmtDateTime(n.created_at)}
            {onMarkRead && n.user_id && !n.read_at ? (
              <> · <button type="button" className="link-btn" onClick={() => onMarkRead(n.id)}>Mark read</button></>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Logo() {
  return (
    <span className="brand-badge" aria-hidden="true">HACSS</span>
  );
}

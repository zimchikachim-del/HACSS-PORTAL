import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import DashboardLayout from '../components/DashboardLayout.jsx';
import { Alert, ErrorMessage, KV, Spinner } from '../components/ui.jsx';

export default function AdminSettings() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/settings');
      setData(res);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const cfg = data?.notification_config || {};
  const email = cfg.email || {};
  const sms = cfg.sms || {};

  return (
    <DashboardLayout title="Notifications & settings" subtitle="Notification channels, delivery behaviour and system configuration">
      {error ? <ErrorMessage error={error} /> : null}
      {!data ? <Spinner label="Loading settings…" /> : null}

      {data ? (
        <>
          <div className="card">
            <h3>In-app notifications</h3>
            <Alert kind="ok">
              <strong>Enabled.</strong> Every application event (received, under review, additional information requested,
              admission approved, admission declined) is recorded as an in-app notification for the applicant and for
              linked parent and student accounts, and appears in the applicant tracking timeline.
            </Alert>
          </div>

          <div className="grid grid-2">
            <div className="card">
              <h3>Email notifications</h3>
              {email.configured ? (
                <Alert kind="ok"><strong>Configured.</strong> Application emails are sent through the school SMTP server and each delivery attempt is logged.</Alert>
              ) : (
                <Alert kind="warn">
                  <strong>Not configured.</strong> Email deliveries are recorded as <code className="code">skipped_not_configured</code> —
                  nothing is silently faked. To enable email, add these variables in Settings → Environment variables and redeploy.
                </Alert>
              )}
              <KV
                items={[
                  ['SMTP server', email.host || '—'],
                  ['From address', email.from || '—'],
                  ['Required variables', 'SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM'],
                ]}
              />
            </div>

            <div className="card">
              <h3>SMS notifications</h3>
              {sms.configured ? (
                <Alert kind="ok"><strong>Configured.</strong> Application SMS messages are sent through the configured SMS provider and each delivery attempt is logged.</Alert>
              ) : (
                <Alert kind="warn">
                  <strong>Not configured.</strong> SMS deliveries are recorded as <code className="code">skipped_not_configured</code> —
                  nothing is silently faked. To enable SMS, add these variables in Settings → Environment variables and redeploy.
                </Alert>
              )}
              <KV
                items={[
                  ['Provider', sms.configured ? 'Twilio' : '—'],
                  ['From number', sms.from || '—'],
                  ['Required variables', 'TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER'],
                ]}
              />
            </div>
          </div>

          <div className="card">
            <h3>System</h3>
            <KV
              items={[
                ['Database', data.database || 'SQLite'],
                ['Public base URL', data.public_base_url_configured ? 'Configured (PUBLIC_BASE_URL)' : 'Using request host — set PUBLIC_BASE_URL to pin activation links to the public domain'],
                ['Applicant document access', 'Private — authorised staff only; uploads served with sandbox CSP'],
                ['Approved admission records', 'Locked — require an administrative reversal to change'],
              ]}
            />
          </div>
        </>
      ) : null}
    </DashboardLayout>
  );
}

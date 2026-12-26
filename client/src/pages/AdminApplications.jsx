import React, { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from '../router.jsx';
import { api, fmtDate, STATUS_LABELS } from '../api';
import DashboardLayout from '../components/DashboardLayout.jsx';
import { ErrorMessage, Field, Spinner, StatusBadge } from '../components/ui.jsx';

const CLASSES = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'];
const STATUS_TABS = ['', 'submitted', 'under_review', 'info_required', 'approved', 'rejected'];

export default function AdminApplications({ basePath = '/admin' }) {
  const { path, navigate } = useRouter();
  const [q, setQ] = useState('');
  const [cls, setCls] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (params) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (params.q) qs.set('q', params.q);
      if (params.cls) qs.set('class', params.cls);
      if (params.status) qs.set('status', params.status);
      if (params.page > 1) qs.set('page', String(params.page));
      const res = await api.get(`/api/admin/applications?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(path.split('?')[1] || '');
    const init = {
      q: params.get('q') || '',
      cls: params.get('class') || '',
      status: params.get('status') || '',
      page: Math.max(1, Number(params.get('page')) || 1),
    };
    setQ(init.q);
    setCls(init.cls);
    setStatus(init.status);
    setPage(init.page);
    load(init);
  }, [path, load]);

  const apply = (next) => {
    const merged = { q, cls, status, page: 1, ...next };
    const qs = new URLSearchParams();
    if (merged.q) qs.set('q', merged.q);
    if (merged.cls) qs.set('class', merged.cls);
    if (merged.status) qs.set('status', merged.status);
    if (merged.page > 1) qs.set('page', String(merged.page));
    const search = qs.toString();
    navigate(search ? `${basePath}?${search}` : basePath);
  };

  const counts = data?.counts || {};
  const pending = (counts.submitted || 0) + (counts.under_review || 0) + (counts.info_required || 0);

  return (
    <DashboardLayout title="Admissions" subtitle="Review, track and decide on submitted applications">
      <div className="stat-strip">
        <div className="kpi"><span>Total applications</span><strong>{data?.total_all ?? '—'}</strong></div>
        <div className="kpi"><span>In progress</span><strong>{data ? pending : '—'}</strong></div>
        <div className="kpi"><span>Approved</span><strong>{data ? counts.approved ?? 0 : '—'}</strong></div>
        <div className="kpi"><span>Rejected</span><strong>{data ? counts.rejected ?? 0 : '—'}</strong></div>
      </div>

      <div className="card">
        <form
          className="filter-bar"
          onSubmit={(e) => { e.preventDefault(); apply({ q: q.trim() }); }}
        >
          <Field label="Search by applicant name or reference number" htmlFor="search">
            <input id="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Chukwu or HACSS-ADM-…" />
          </Field>
          <Field label="Filter by class" htmlFor="classFilter">
            <select id="classFilter" value={cls} onChange={(e) => { setCls(e.target.value); apply({ cls: e.target.value }); }}>
              <option value="">All classes</option>
              {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <button type="submit" className="btn">Search</button>
          <button type="button" className="btn btn-ghost" onClick={() => { setQ(''); setCls(''); setStatus(''); apply({ q: '', cls: '', status: '' }); }}>Clear</button>
        </form>
      </div>

      <div className="tabs" role="tablist" aria-label="Filter by status">
        {STATUS_TABS.map((s) => (
          <button
            key={s || 'all'}
            type="button"
            className={status === s ? 'active' : ''}
            onClick={() => { setStatus(s); apply({ status: s }); }}
          >
            {s ? STATUS_LABELS[s] : 'All'} ({s ? counts[s] ?? 0 : data?.total_all ?? 0})
          </button>
        ))}
      </div>

      {error ? <ErrorMessage error={error} /> : null}
      {loading && !data ? <Spinner label="Loading applications…" /> : null}

      {data ? (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: 'none' }}>
            {data.applications.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Applicant</th>
                    <th>Class</th>
                    <th>Parent / guardian</th>
                    <th>Applied</th>
                    <th>Docs</th>
                    <th>Status</th>
                    <th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.applications.map((a) => (
                    <tr key={a.id}>
                      <td><span className="code">{a.ref}</span></td>
                      <td><strong>{a.full_name}</strong><div className="tiny muted">{a.gender}</div></td>
                      <td>{a.class_applying}</td>
                      <td>{a.parent_name}<div className="tiny muted">{a.parent_phone} · {a.parent_email}</div></td>
                      <td>{fmtDate(a.date_of_application)}</td>
                      <td>{a.document_count}</td>
                      <td><StatusBadge status={a.status} />{a.enrolled ? <div className="tiny muted">Enrolled</div> : null}</td>
                      <td><Link className="btn btn-sm" to={`${basePath}/applications/${a.id}`}>Review</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted" style={{ padding: '1.4rem' }}>No applications match these filters.</p>
            )}
          </div>
          <div className="row-between" style={{ padding: '1rem 1.4rem', borderTop: '1px solid var(--line)' }}>
            <span className="small muted">
              Showing {data.applications.length} of {data.total} matching application{data.total === 1 ? '' : 's'} (page {data.page})
            </span>
            <div className="row">
              <button type="button" className="btn btn-sm btn-ghost" disabled={page <= 1} onClick={() => apply({ page: page - 1 })}>← Previous</button>
              <button type="button" className="btn btn-sm btn-ghost" disabled={page * data.pageSize >= data.total} onClick={() => apply({ page: page + 1 })}>Next →</button>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}

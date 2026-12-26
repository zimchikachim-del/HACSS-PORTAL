import React, { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from '../router.jsx';
import { useAuth, homeForRole } from '../auth.jsx';
import { api } from '../api';
import { Modal, NotificationsPanel } from './ui.jsx';

function navForRole(role) {
  if (role === 'admin') {
    return [
      { to: '/admin', label: 'Admissions', match: (p) => p === '/admin' || p.startsWith('/admin/applications') },
      { to: '/admin/registrations', label: 'Registrations', match: (p) => p.startsWith('/admin/registrations') },
      { to: '/admin/staff', label: 'Staff & accounts', match: (p) => p.startsWith('/admin/staff') },
      { to: '/admin/audit', label: 'Audit trail', match: (p) => p.startsWith('/admin/audit') },
      { to: '/admin/settings', label: 'Notifications & settings', match: (p) => p.startsWith('/admin/settings') },
    ];
  }
  if (role === 'teacher') {
    return [
      { to: '/teacher', label: 'Admissions', match: (p) => p === '/teacher' || p.startsWith('/teacher/applications') },
      { to: '/teacher/registrations', label: 'Registrations', match: (p) => p.startsWith('/teacher/registrations') },
    ];
  }
  if (role === 'parent') {
    return [{ to: '/parent', label: 'My children', match: (p) => p.startsWith('/parent') }];
  }
  if (role === 'student') {
    return [{ to: '/student', label: 'My portal', match: (p) => p.startsWith('/student') }];
  }
  return [];
}

export default function DashboardLayout({ title, subtitle, children }) {
  const { user, setUser } = useAuth();
  const { path, navigate } = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);

  const loadNotifs = useCallback(async () => {
    try {
      const data = await api.get('/api/notifications');
      setNotifs(data.notifications || []);
    } catch { /* non-fatal */ }
  }, []);

  useEffect(() => { loadNotifs(); }, [path, loadNotifs]);

  useEffect(() => {
    if (showNotifs) loadNotifs();
  }, [showNotifs, loadNotifs]);

  const markRead = async (id) => {
    try {
      await api.post(`/api/notifications/${id}/read`);
      loadNotifs();
    } catch (err) {
      console.error(err);
    }
  };

  const onLogout = async () => {
    try { await api.post('/api/auth/logout'); } catch { /* ignore */ }
    setUser(null);
    navigate('/');
  };

  const nav = navForRole(user?.role);
  const unread = notifs.filter((n) => n.user_id && !n.read_at).length;

  return (
    <div className="dash">
      {menuOpen ? <div className="dash-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" /> : null}
      <aside className={`dash-side no-print${menuOpen ? ' open' : ''}`}>
        <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
          <span className="brand-badge" aria-hidden="true">HA</span>
          <span className="brand-text"><strong>HACSS Portal</strong><span>Holy Angels Comprehensive</span></span>
        </Link>
        <nav className="dash-nav" aria-label="Dashboard navigation">
          {nav.map((item) => (
            <a
              key={item.to}
              href={item.to}
              className={item.match(path) ? 'active' : ''}
              onClick={(e) => { e.preventDefault(); setMenuOpen(false); navigate(item.to); }}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="dash-side-foot">
          <Link to="/" onClick={() => setMenuOpen(false)}>Public website</Link>
          <button type="button" className="link-btn" onClick={onLogout}>Sign out</button>
        </div>
      </aside>
      <div className="dash-main">
        <header className="dash-top no-print">
          <button type="button" className="dash-menu-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="Toggle dashboard menu">☰</button>
          <div>
            <h1>{title}</h1>
            {subtitle ? <p className="small muted" style={{ margin: 0 }}>{subtitle}</p> : null}
          </div>
          <div className="dash-user">
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShowNotifs(true)}>
              Notifications{unread ? ` (${unread})` : ''}
            </button>
            <span className="small muted">
              {user?.full_name} · <em style={{ textTransform: 'capitalize' }}>{user?.role}</em>
            </span>
          </div>
        </header>
        <div className="dash-content">{children}</div>
      </div>
      {showNotifs ? (
        <Modal title="Notifications" onClose={() => setShowNotifs(false)} wide>
          <NotificationsPanel items={notifs} onMarkRead={markRead} />
        </Modal>
      ) : null}
    </div>
  );
}

export { homeForRole };

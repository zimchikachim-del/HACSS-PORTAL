import React, { useState } from 'react';
import { Link, useRouter } from '../router.jsx';
import { useAuth } from '../auth.jsx';
import { homeForRole } from '../auth.jsx';
import { api } from '../api';

export default function SiteLayout({ children }) {
  const { path, navigate } = useRouter();
  const { user, setUser } = useAuth();
  const [open, setOpen] = useState(false);
  const onLogout = async () => {
    try { await api.post('/api/auth/logout'); } catch { /* ignore */ }
    setUser(null);
    navigate('/');
  };
  const nav = (
    <>
      <Link to="/" onClick={() => setOpen(false)}>Home</Link>
      <Link to="/#about" onClick={() => setOpen(false)}>About</Link>
      <Link to="/apply" onClick={() => setOpen(false)}>Admissions</Link>
      <Link to="/track" onClick={() => setOpen(false)}>Track Application</Link>
      {user ? (
        <>
          <Link to={homeForRole(user.role)} onClick={() => setOpen(false)}>My Dashboard</Link>
          <a href="#logout" onClick={(e) => { e.preventDefault(); setOpen(false); onLogout(); }}>Sign out</a>
        </>
      ) : (
        <Link to="/login" onClick={() => setOpen(false)}>Portal Login</Link>
      )}
      <Link to="/apply" className="nav-cta" onClick={() => setOpen(false)}>Apply for Admission</Link>
    </>
  );
  return (
    <div>
      <header className="site-header no-print">
        <div className="container" style={{ position: 'relative' }}>
          <Link to="/" className="brand" aria-label="HACSS home">
            <span className="brand-badge" aria-hidden="true">HA</span>
            <span className="brand-text">
              <strong>Holy Angels Comprehensive</strong>
              <span>Secondary School · HACSS</span>
            </span>
          </Link>
          <button type="button" className="nav-toggle" aria-expanded={open} aria-label="Toggle menu" onClick={() => setOpen((v) => !v)}>
            {open ? '✕' : '☰'}
          </button>
          <nav className={`site-nav${open ? ' open' : ''}`} aria-label="Main navigation">{nav}</nav>
        </div>
      </header>
      {children}
      <footer className="site-footer no-print">
        <div className="container">
          <div className="grid grid-3">
            <div>
              <h4>Holy Angels Comprehensive Secondary School</h4>
              <p className="small">A Catholic, co-educational secondary school forming students in faith, character and academic excellence from JSS1 to SS3.</p>
            </div>
            <div>
              <h4>Admissions</h4>
              <ul>
                <li><Link to="/apply">Apply for admission</Link></li>
                <li><Link to="/track">Track an application</Link></li>
                <li><Link to="/login">Parent / student portal</Link></li>
                <li><Link to="/login">Staff portal</Link></li>
              </ul>
            </div>
            <div>
              <h4>School Office</h4>
              <ul>
                <li>Admissions Office, HACSS Main Campus</li>
                <li>Monday – Friday · 8:00 am – 4:00 pm</li>
                <li>Portal accounts are issued only after an application is approved.</li>
              </ul>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} Holy Angels Comprehensive Secondary School (HACSS). All rights reserved.</span>
            <span>{path === '/' ? 'Admissions open' : 'Admissions Portal'}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export { homeForRole };

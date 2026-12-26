import React, { useEffect } from 'react';
import { RouterProvider, useRouter, matchPath, Link } from './router.jsx';
import { AuthProvider, useAuth, homeForRole } from './auth.jsx';
import { Spinner } from './components/ui.jsx';

import Home from './pages/Home.jsx';
import Apply from './pages/Apply.jsx';
import Track from './pages/Track.jsx';
import Login from './pages/Login.jsx';
import Activate from './pages/Activate.jsx';
import AdminApplications from './pages/AdminApplications.jsx';
import AdminApplicationDetail from './pages/AdminApplicationDetail.jsx';
import AdminRegistrations from './pages/AdminRegistrations.jsx';
import AdminRegistrationDetail from './pages/AdminRegistrationDetail.jsx';
import AdminStaff from './pages/AdminStaff.jsx';
import AdminAudit from './pages/AdminAudit.jsx';
import AdminSettings from './pages/AdminSettings.jsx';
import ParentHome, { ParentRegistration } from './pages/Parent.jsx';
import Student from './pages/Student.jsx';

function Guard({ roles, children }) {
  const { user, loading } = useAuth();
  const { navigate } = useRouter();
  const roleKey = roles ? roles.join(',') : '';
  useEffect(() => {
    if (loading) return;
    if (!user) navigate('/login');
    else if (roles && !roles.includes(user.role)) navigate(homeForRole(user.role));
  }, [loading, user, roleKey, navigate]);

  if (loading) {
    return (
      <div className="page-narrow">
        <Spinner label="Checking your session…" />
      </div>
    );
  }
  if (!user || (roles && !roles.includes(user.role))) return null;
  return children;
}

function NotFound() {
  return (
    <div className="page-narrow" style={{ textAlign: 'center', paddingTop: '4rem' }}>
      <p className="eyebrow">404</p>
      <h1>Page not found</h1>
      <p className="muted">The page you requested does not exist or may have moved.</p>
      <Link className="btn" to="/">Back to the school website</Link>
    </div>
  );
}

function Routes() {
  const { path } = useRouter();
  const p = path.split('?')[0].replace(/\/+$/, '') || '/';
  let m;

  // Public website & admission pages
  if (p === '/') return <Home />;
  if (p === '/apply') return <Apply />;
  if (p === '/track') return <Track />;
  if (p === '/login') return <Login />;
  if (p === '/activate') return <Activate />;

  // Administrator dashboards
  if (p === '/admin' || p === '/admin/applications') {
    return <Guard roles={['admin']}><AdminApplications basePath="/admin" /></Guard>;
  }
  if ((m = matchPath('/admin/applications/:id', p))) {
    return <Guard roles={['admin']}><AdminApplicationDetail id={m.id} basePath="/admin" /></Guard>;
  }
  if (p === '/admin/registrations') {
    return <Guard roles={['admin']}><AdminRegistrations basePath="/admin" /></Guard>;
  }
  if ((m = matchPath('/admin/registrations/:studentId', p))) {
    return <Guard roles={['admin']}><AdminRegistrationDetail studentId={m.studentId} basePath="/admin" /></Guard>;
  }
  if (p === '/admin/staff') return <Guard roles={['admin']}><AdminStaff /></Guard>;
  if (p === '/admin/audit') return <Guard roles={['admin']}><AdminAudit /></Guard>;
  if (p === '/admin/settings') return <Guard roles={['admin']}><AdminSettings /></Guard>;

  // Teacher dashboards (read-only admission access)
  if (p === '/teacher' || p === '/teacher/applications') {
    return <Guard roles={['teacher']}><AdminApplications basePath="/teacher" /></Guard>;
  }
  if ((m = matchPath('/teacher/applications/:id', p))) {
    return <Guard roles={['teacher']}><AdminApplicationDetail id={m.id} basePath="/teacher" /></Guard>;
  }
  if (p === '/teacher/registrations') {
    return <Guard roles={['teacher']}><AdminRegistrations basePath="/teacher" /></Guard>;
  }
  if ((m = matchPath('/teacher/registrations/:studentId', p))) {
    return <Guard roles={['teacher']}><AdminRegistrationDetail studentId={m.studentId} basePath="/teacher" /></Guard>;
  }

  // Parent portal
  if (p === '/parent') return <Guard roles={['parent']}><ParentHome /></Guard>;
  if ((m = matchPath('/parent/students/:id', p))) {
    return <Guard roles={['parent']}><ParentRegistration studentId={m.id} /></Guard>;
  }

  // Student portal
  if (p === '/student') return <Guard roles={['student']}><Student /></Guard>;

  return <NotFound />;
}

export default function App() {
  return (
    <RouterProvider>
      <AuthProvider>
        <Routes />
      </AuthProvider>
    </RouterProvider>
  );
}

import React, { useEffect } from 'react';
import { Link, useRouter } from '../router.jsx';
import HeroScene from '../components/HeroScene.jsx';

export default function Home() {
  const { path } = useRouter();
  useEffect(() => {
    if (window.location.hash === '#about') {
      const el = document.getElementById('about');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  }, [path]);

  return (
    <main>
      <section className="hero">
        <HeroScene />
        <div className="hero-overlay" />
        <div className="hero-inner">
          <div className="container">
            <div className="hero-copy">
              <p className="eyebrow">Catholic · Co-educational · JSS1 – SS3</p>
              <h1>Holy Angels Comprehensive Secondary School</h1>
              <p className="hero-tagline">
                Forming young people in faith, integrity and academic excellence. Apply for admission online from
                anywhere — no existing student login required — then track your application and complete registration
                through the HACSS portal.
              </p>
              <div className="hero-actions">
                <Link to="/apply" className="btn btn-gold btn-lg">APPLY FOR ADMISSION</Link>
                <Link to="/track" className="btn btn-light btn-lg">Track an Application</Link>
                <Link to="/login" className="btn btn-light btn-lg">Portal Login</Link>
              </div>
              <ul className="hero-points">
                <li>Online application in minutes</li>
                <li>Secure document upload</li>
                <li>Approval-based student accounts</li>
                <li>Parent &amp; student portals</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="about">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">About HACSS</p>
            <h2>A Catholic school community built on faith, discipline and excellence</h2>
          </div>
          <div className="grid grid-2">
            <div>
              <p>
                Holy Angels Comprehensive Secondary School (HACSS) is a Catholic, co-educational secondary school
                offering a broad, values-driven education for students in Junior Secondary (JSS1–JSS3) and Senior
                Secondary (SS1–SS3).
              </p>
              <p>
                Our school identity is simple and clear: students wear <strong>white tops with dark-blue skirts or
                trousers</strong>, and our community is guided by dedicated teaching staff and our chaplaincy, led by a
                <strong> Reverend Father</strong>, who supports the spiritual formation of every student.
              </p>
              <p>
                The HACSS portal brings admission and registration online so families can apply, upload documents
                securely, receive decisions and complete enrolment without travelling to the school office unnecessarily.
              </p>
            </div>
            <div className="grid" style={{ gap: '.8rem' }}>
              <div className="feature-card">
                <div className="feature-icon">✝</div>
                <h3>Catholic identity</h3>
                <p className="small muted">Faith formation, value-based discipline and pastoral care guided by the school chaplaincy.</p>
              </div>
              <div className="feature-card">
                <div className="feature-icon">J–S</div>
                <h3>Junior &amp; Senior Secondary</h3>
                <p className="small muted">Complete JSS1–JSS3 and SS1–SS3 programmes preparing students for national examinations.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">Online Admission</p>
            <h2>How to join the Holy Angels family</h2>
          </div>
          <div className="steps">
            <div className="step">
              <h3>Apply online</h3>
              <p className="small muted">Complete the admission form, attach the passport photograph and supporting documents, and submit.</p>
            </div>
            <div className="step">
              <h3>Receive your reference</h3>
              <p className="small muted">Get a unique application reference number, download your acknowledgement PDF and track progress securely.</p>
            </div>
            <div className="step">
              <h3>Admissions review</h3>
              <p className="small muted">The Admissions Office reviews your application and may request additional information before a decision.</p>
            </div>
            <div className="step">
              <h3>Enrol online</h3>
              <p className="small muted">On approval, an admission number and parent/student accounts are issued so you can complete registration online.</p>
            </div>
          </div>
          <div className="row mt-3">
            <Link to="/apply" className="btn btn-gold">APPLY FOR ADMISSION</Link>
            <Link to="/track" className="btn btn-ghost">Check application status</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">Why HACSS</p>
            <h2>A complete, welcoming school experience</h2>
          </div>
          <div className="grid grid-3">
            {[
              ['⛪', 'Pastoral care', 'Guidance from the school chaplaincy and dedicated class teachers for every student.'],
              ['📚', 'Academic excellence', 'Well-structured teaching across arts, sciences and commercial subjects with continuous assessment.'],
              ['🛡', 'Safe & protected', 'Admission records and uploaded documents are restricted to authorised staff and never published.'],
              ['👨‍👩‍👧', 'Parent partnership', 'Parents receive portal accounts to follow updates, complete registration and stay informed.'],
              ['🎓', 'Student portal', 'Approved students get their own secure portal account after activation.'],
              ['📱', 'Works on any device', 'Apply or track from a phone, tablet or computer — the portal is optimised for mobile.'],
            ].map(([icon, title, text]) => (
              <div className="feature-card" key={title}>
                <div className="feature-icon" aria-hidden="true">{icon}</div>
                <h3>{title}</h3>
                <p className="small muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="grid grid-2">
            <div>
              <p className="eyebrow">Admissions are open</p>
              <h2>Ready to take the first step?</h2>
              <p>
                Start your application today. It takes about 10 minutes, and you can track its progress with your
                reference number at any time.
              </p>
              <div className="row">
                <Link to="/apply" className="btn btn-gold btn-lg">APPLY FOR ADMISSION</Link>
                <Link to="/track" className="btn btn-ghost btn-lg">Track Application</Link>
              </div>
            </div>
            <div className="card card-lg">
              <h3>Admissions Office</h3>
              <p className="small muted">
                Need help with an application or portal activation? Contact the Admissions Office through the school
                office with your application reference number.
              </p>
              <ul className="small" style={{ paddingLeft: '1.1rem' }}>
                <li>Applications are accepted for JSS1, JSS2, JSS3, SS1, SS2 and SS3.</li>
                <li>Account links are only issued after a formal admission approval.</li>
                <li>Never share your portal password or activation link with anyone.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

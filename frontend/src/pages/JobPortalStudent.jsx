import { useEffect, useMemo, useState } from 'react';
import Layout from '../components/Layout';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const nav = [
  { to: '/', label: 'Dashboard' },
  { to: '/lectures', label: 'Lectures' },
  { to: '/assignments', label: 'Assignments' },
  { to: '/exams', label: 'Exams' },
  { to: '/job-portal', label: 'Job Portal' },
  { to: '/support', label: 'Support' },
];

function idStr(id) {
  return id?.toString?.() ?? String(id);
}

export default function JobPortalStudent() {
  const { user } = useAuth();
  const eligible = Boolean(user?.jobProfile?.eligible);

  const [jobs, setJobs] = useState([]);
  const [apps, setApps] = useState([]);
  const [note, setNote] = useState({});
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const appliedJobIds = useMemo(() => new Set((apps || []).map((a) => idStr(a.job?._id ?? a.job))), [apps]);

  async function load() {
    setLoading(true);
    setMsg('');
    try {
      const [jobRes, myApps] = await Promise.all([api.jobPortal.jobs.list(), api.jobPortal.applications.my()]);
      setJobs(jobRes.jobs || []);
      setApps(myApps.applications || []);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function apply(jobId) {
    setMsg('');
    try {
      await api.jobPortal.jobs.apply(jobId, { note: note[jobId] || '' });
      setMsg('Applied successfully');
      await load();
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <Layout nav={nav}>
      <header className="page-header">
        <h1>Job Portal</h1>
        <p className="muted">Browse jobs and apply (eligible students only).</p>
      </header>

      {!eligible && (
        <section className="panel">
          <h2>Not eligible yet</h2>
          <p className="muted">
            Your school admin must promote/mark you eligible before you can apply for jobs.
          </p>
        </section>
      )}

      {msg && <p className={msg.toLowerCase().includes('success') ? 'success' : 'error'}>{msg}</p>}

      <section className="panel">
        <div className="row" style={{ justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>Open Jobs</h2>
          <button type="button" className="btn btn-sm" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>

        {loading && <p className="muted">Loading…</p>}

        {!loading && jobs.length === 0 && <p className="muted">No jobs available right now.</p>}

        {!loading && jobs.length > 0 && (
          <ul className="list-cards">
            {jobs.map((j) => {
              const jobId = idStr(j._id);
              const alreadyApplied = appliedJobIds.has(jobId);
              return (
                <li key={jobId}>
                  <div className="list-cards-body">
                    <strong>{j.title}</strong>
                    <span className="muted">
                      {j.company?.name || 'Company'} · {j.location || '—'} · {j.jobType || '—'} ·{' '}
                      {j.salary || '—'}
                    </span>
                    {j.applyBy && (
                      <span className="muted">Apply by: {new Date(j.applyBy).toLocaleDateString()}</span>
                    )}
                    {j.description && (
                      <p className="muted" style={{ margin: '0.35rem 0 0', maxWidth: 820 }}>
                        {j.description}
                      </p>
                    )}
                  </div>

                  <div className="row-actions" style={{ minWidth: 280 }}>
                    <textarea
                      className="input"
                      placeholder="Optional note…"
                      value={note[jobId] || ''}
                      onChange={(e) => setNote({ ...note, [jobId]: e.target.value })}
                      rows={2}
                      style={{ width: '100%', resize: 'vertical' }}
                      disabled={!eligible || alreadyApplied}
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => apply(jobId)}
                      disabled={!eligible || alreadyApplied}
                    >
                      {alreadyApplied ? 'Applied' : 'Apply'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>My Applications</h2>
        {apps.length === 0 ? (
          <p className="muted">No applications yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Applied</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((a) => (
                  <tr key={idStr(a._id)}>
                    <td>{a.job?.title || '—'}</td>
                    <td>{a.company?.name || '—'}</td>
                    <td>
                      <span className={`badge badge-${a.status || 'active'}`}>{a.status}</span>
                    </td>
                    <td>{a.createdAt ? new Date(a.createdAt).toLocaleString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Layout>
  );
}


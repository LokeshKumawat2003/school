import { useEffect, useMemo, useState } from 'react';
import Layout from '../components/Layout';
import { api } from '../api/client';

const nav = [{ to: '/', label: 'Dashboard' }];

function idStr(id) {
  return id?.toString?.() ?? String(id);
}

export default function CompanyDashboard() {
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusEdit, setStatusEdit] = useState({});

  async function load() {
    setLoading(true);
    setMsg('');
    try {
      const [j, a] = await Promise.all([
        api.jobPortal.company.jobs(),
        api.jobPortal.company.applications(),
      ]);
      setJobs(j.jobs || []);
      setApplications(a.applications || []);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const appsByJob = useMemo(() => {
    const map = new Map();
    for (const a of applications) {
      const jobId = idStr(a.job?._id ?? a.job);
      if (!map.has(jobId)) map.set(jobId, []);
      map.get(jobId).push(a);
    }
    return map;
  }, [applications]);

  async function updateStatus(appId) {
    const next = statusEdit[appId];
    if (!next) return;
    setMsg('');
    try {
      await api.jobPortal.company.updateApplication(appId, { status: next });
      setMsg('Application updated');
      await load();
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <Layout nav={nav}>
      <header className="page-header">
        <h1>Company Dashboard</h1>
        <p className="muted">See your job posts and applied students.</p>
      </header>

      {msg && <p className={msg.toLowerCase().includes('updated') ? 'success' : 'error'}>{msg}</p>}

      <section className="panel">
        <div className="row" style={{ justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>My Job Posts</h2>
          <button type="button" className="btn btn-sm" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>

        {loading && <p className="muted">Loading…</p>}

        {!loading && jobs.length === 0 && <p className="muted">No jobs found.</p>}

        {!loading && jobs.length > 0 && (
          <ul className="list-cards">
            {jobs.map((j) => {
              const jobId = idStr(j._id);
              const rows = appsByJob.get(jobId) || [];
              return (
                <li key={jobId}>
                  <div className="list-cards-body">
                    <strong>{j.title}</strong>
                    <span className="muted">
                      {j.location || '—'} · {j.jobType || '—'} · {j.salary || '—'}
                    </span>
                    <span className="muted">Status: {j.status}</span>
                    <span className="muted">Applications: {rows.length}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Applied Students</h2>
        {applications.length === 0 ? (
          <p className="muted">No applications yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Email</th>
                  <th>School</th>
                  <th>Job</th>
                  <th>Status</th>
                  <th>Applied</th>
                  <th>Update</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((a) => {
                  const id = idStr(a._id);
                  return (
                    <tr key={id}>
                      <td>{a.student?.name || '—'}</td>
                      <td>{a.student?.email || '—'}</td>
                      <td>{a.school?.name || '—'}</td>
                      <td>{a.job?.title || '—'}</td>
                      <td>
                        <span className={`badge badge-${a.status || 'active'}`}>{a.status}</span>
                      </td>
                      <td>{a.createdAt ? new Date(a.createdAt).toLocaleString() : '—'}</td>
                      <td>
                        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                          <select
                            className="input"
                            value={statusEdit[id] ?? a.status}
                            onChange={(e) => setStatusEdit({ ...statusEdit, [id]: e.target.value })}
                          >
                            <option value="applied">applied</option>
                            <option value="reviewing">reviewing</option>
                            <option value="shortlisted">shortlisted</option>
                            <option value="rejected">rejected</option>
                            <option value="hired">hired</option>
                          </select>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => updateStatus(id)}>
                            Save
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Layout>
  );
}


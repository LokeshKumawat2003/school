import { useEffect, useMemo, useState } from 'react';
import Layout from '../components/Layout';
import { api } from '../api/client';

const nav = [
  { to: '/', label: 'Dashboard' },
  { to: '/users', label: 'Users' },
  { to: '/classes', label: 'Classes' },
  { to: '/attendance', label: 'Attendance' },
  { to: '/job-portal-school', label: 'Job Portal' },
  { to: '/support', label: 'Support' },
];

function idStr(id) {
  return id?.toString?.() ?? String(id);
}

export default function JobPortalSchoolAdmin() {
  const [students, setStudents] = useState([]);
  const [applications, setApplications] = useState([]);
  const [filter, setFilter] = useState('all'); // all | eligible | not_eligible
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const filteredStudents = useMemo(() => {
    if (filter === 'eligible') return students.filter((s) => Boolean(s.jobProfile?.eligible));
    if (filter === 'not_eligible') return students.filter((s) => !s.jobProfile?.eligible);
    return students;
  }, [students, filter]);

  async function load() {
    setLoading(true);
    setMsg('');
    try {
      const [stu, apps] = await Promise.all([api.jobPortal.students.list(), api.jobPortal.applications.school()]);
      setStudents(stu.students || []);
      setApplications(apps.applications || []);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function setEligibility(studentId, eligible) {
    setMsg('');
    try {
      await api.jobPortal.students.setEligibility(studentId, eligible);
      setMsg('Updated eligibility');
      await load();
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <Layout nav={nav}>
      <header className="page-header">
        <h1>Job Portal (School Admin)</h1>
        <p className="muted">Promote students as eligible and view applications from your school.</p>
      </header>

      {msg && <p className={msg.toLowerCase().includes('updated') ? 'success' : 'error'}>{msg}</p>}

      <section className="panel">
        <div className="row" style={{ justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>Student Eligibility</h2>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="input">
              <option value="all">All</option>
              <option value="eligible">Eligible</option>
              <option value="not_eligible">Not eligible</option>
            </select>
            <button type="button" className="btn btn-sm" onClick={load} disabled={loading}>
              Refresh
            </button>
          </div>
        </div>

        {loading && <p className="muted">Loading…</p>}

        {!loading && filteredStudents.length === 0 && <p className="muted">No students found.</p>}

        {!loading && filteredStudents.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Eligible</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s) => {
                  const eligible = Boolean(s.jobProfile?.eligible);
                  return (
                    <tr key={idStr(s._id)}>
                      <td>{s.name}</td>
                      <td>{s.email}</td>
                      <td>
                        <span className={`badge badge-${s.status}`}>{s.status}</span>
                      </td>
                      <td>
                        <span className={`badge badge-${eligible ? 'active' : 'inactive'}`}>
                          {eligible ? 'Yes' : 'No'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => setEligibility(s._id, !eligible)}
                          disabled={s.status !== 'active'}
                        >
                          {eligible ? 'Remove' : 'Promote'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Applications (Your School)</h2>
        {applications.length === 0 ? (
          <p className="muted">No applications yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Job</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Applied</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((a) => (
                  <tr key={idStr(a._id)}>
                    <td>{a.student?.name || '—'}</td>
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


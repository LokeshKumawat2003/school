import { useEffect, useState } from 'react';
import {
  HiOutlineBuildingOffice2,
  HiOutlineCheckCircle,
  HiOutlineXCircle,
  HiOutlineUsers,
} from 'react-icons/hi2';
import Layout from '../components/Layout';
import StatCard from '../components/StatCard';
import { api } from '../api/client';

const nav = [
  { to: '/', label: 'Dashboard' },
  { to: '/job-portal-admin', label: 'Job Portal' },
  { to: '/support', label: 'Support' },
];

export default function SuperAdminDashboard() {
  const [stats, setStats] = useState(null);
  const [schools, setSchools] = useState([]);
  const [supportTickets, setSupportTickets] = useState([]);
  const [supportLoading, setSupportLoading] = useState(false);
  const [form, setForm] = useState({
    name: '',
    code: '',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
    contactEmail: '',
  });
  const [msg, setMsg] = useState('');

  async function load() {
    const [dash, schoolList, tickets] = await Promise.all([
      api.dashboard.superAdmin(),
      api.schools.list(),
      api.support.list('?unreadOnly=true'),
    ]);
    setStats(dash);
    setSchools(schoolList.schools);
    setSupportTickets(tickets.tickets || []);
  }

  useEffect(() => {
    load().catch(console.error);
  }, []);

  async function createSchool(e) {
    e.preventDefault();
    setMsg('');
    try {
      await api.schools.create(form);
      setForm({
        name: '',
        code: '',
        adminName: '',
        adminEmail: '',
        adminPassword: '',
        contactEmail: '',
      });
      setMsg('School created successfully');
      load();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function toggleStatus(id, current) {
    await api.schools.setStatus(id, current === 'active' ? 'inactive' : 'active');
    load();
  }

  async function markSupportRead(id) {
    setSupportLoading(true);
    try {
      await api.support.markRead(id);
      await load();
    } finally {
      setSupportLoading(false);
    }
  }

  async function resolveSupport(id) {
    setSupportLoading(true);
    try {
      await api.support.resolve(id);
      await load();
    } finally {
      setSupportLoading(false);
    }
  }

  return (
    <Layout nav={nav}>
      <header className="page-header">
        <h1>Super Admin Dashboard</h1>
        <p className="muted">Platform-wide overview and school management</p>
      </header>

      {stats && (
        <div className="stat-grid">
          <StatCard icon={HiOutlineBuildingOffice2} label="Total Schools" value={stats.totalSchools} />
          <StatCard icon={HiOutlineCheckCircle} label="Active" value={stats.activeSchools} />
          <StatCard icon={HiOutlineXCircle} label="Inactive" value={stats.inactiveSchools} />
          <StatCard icon={HiOutlineUsers} label="Total Users" value={stats.totalUsers} />
        </div>
      )}

      <section className="panel">
        <h2>Create School</h2>
        <form className="form-grid" onSubmit={createSchool}>
          <input
            placeholder="School name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
          <input
            placeholder="School code (e.g. ABC01)"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            required
          />
          <input
            placeholder="Admin name"
            value={form.adminName}
            onChange={(e) => setForm({ ...form, adminName: e.target.value })}
            required
          />
          <input
            type="email"
            placeholder="Admin email"
            value={form.adminEmail}
            onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
            required
          />
          <input
            type="password"
            placeholder="Admin password"
            value={form.adminPassword}
            onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
            required
          />
          <input
            type="email"
            placeholder="Contact email (optional)"
            value={form.contactEmail}
            onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
          />
          <button type="submit" className="btn btn-primary">
            Create School
          </button>
        </form>
        {msg && <p className={msg.includes('success') ? 'success' : 'error'}>{msg}</p>}
      </section>

      <section className="panel">
        <h2>All Schools</h2>
        <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Code</th>
              <th>Status</th>
              <th>Teachers</th>
              <th>Students</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {schools.map((s) => (
              <tr key={s._id}>
                <td>{s.name}</td>
                <td>{s.code}</td>
                <td>
                  <span className={`badge badge-${s.status}`}>{s.status}</span>
                </td>
                <td>{s.stats?.teachers ?? 0}</td>
                <td>{s.stats?.students ?? 0}</td>
                <td>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => toggleStatus(s._id, s.status)}
                  >
                    {s.status === 'active' ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </section>

      <section className="panel">
        <h2>Platform Support Queries</h2>
        <p className="muted">
          Latest unread platform issues/bugs/questions reported by users.
        </p>

        {supportLoading && <p className="muted">Loading…</p>}

        {!supportLoading && supportTickets.length === 0 && (
          <p className="muted">No unread support queries right now.</p>
        )}

        {!supportLoading && supportTickets.length > 0 && (
          <ul className="list-cards">
            {supportTickets.map((t) => (
              <li key={t._id}>
                <div className="list-cards-body">
                  <strong>{t.title}</strong>
                  <span className="muted">
                    {t.reporter?.name || 'User'} · {t.category} ·{' '}
                    {new Date(t.createdAt).toLocaleString()}
                  </span>
                  <p className="muted" style={{ margin: '0.35rem 0 0', maxWidth: 680 }}>
                    {t.message}
                  </p>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => markSupportRead(t._id)}
                  >
                    Mark read
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => resolveSupport(t._id)}
                  >
                    Resolve
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Layout>
  );
}

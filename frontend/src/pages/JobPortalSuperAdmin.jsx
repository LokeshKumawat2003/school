import { useEffect, useMemo, useState } from 'react';
import Layout from '../components/Layout';
import { api } from '../api/client';

const nav = [
  { to: '/', label: 'Dashboard' },
  { to: '/job-portal-admin', label: 'Job Portal' },
  { to: '/support', label: 'Support' },
];

function idStr(id) {
  return id?.toString?.() ?? String(id);
}

function isSuccessMsg(text) {
  if (!text) return false;
  const t = text.toLowerCase();
  return t.includes('created') || t.includes('updated') || t.includes('saved');
}

export default function JobPortalSuperAdmin() {
  const [companies, setCompanies] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState(null);
  const [editingJobId, setEditingJobId] = useState(null);

  const [companyForm, setCompanyForm] = useState({
    name: '',
    email: '',
    phone: '',
    website: '',
    address: '',
    status: 'active',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
  });

  const [jobForm, setJobForm] = useState({
    companyId: '',
    title: '',
    location: '',
    jobType: '',
    salary: '',
    applyBy: '',
    schoolScope: 'all',
    status: 'open',
    description: '',
    requirements: '',
  });

  function resetCompanyForm() {
    setCompanyForm({
      name: '',
      email: '',
      phone: '',
      website: '',
      address: '',
      status: 'active',
      adminName: '',
      adminEmail: '',
      adminPassword: '',
    });
    setEditingCompanyId(null);
  }

  function resetJobForm() {
    setJobForm({
      companyId: '',
      title: '',
      location: '',
      jobType: '',
      salary: '',
      applyBy: '',
      schoolScope: 'all',
      status: 'open',
      description: '',
      requirements: '',
    });
    setEditingJobId(null);
  }

  const activeCompanies = useMemo(
    () => (companies || []).filter((c) => c.status === 'active'),
    [companies]
  );

  async function load() {
    setLoading(true);
    setMsg('');
    try {
      const [c, j] = await Promise.all([api.jobPortal.companies.list(), api.jobPortal.jobs.list()]);
      setCompanies(c.companies || []);
      setJobs(j.jobs || []);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveCompany(e) {
    e.preventDefault();
    setMsg('');
    try {
      if (editingCompanyId) {
        const { name, email, phone, website, address, status, adminPassword } = companyForm;
        await api.jobPortal.companies.update(editingCompanyId, {
          name,
          email,
          phone,
          website,
          address,
          status,
          ...(adminPassword ? { adminPassword } : {}),
        });
        setMsg('Company updated');
      } else {
        await api.jobPortal.companies.create(companyForm);
        setMsg('Company created');
      }
      resetCompanyForm();
      await load();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function toggleCompanyStatus(companyId, current) {
    setMsg('');
    try {
      await api.jobPortal.companies.update(companyId, { status: current === 'active' ? 'inactive' : 'active' });
      setMsg('Company updated');
      await load();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function saveJob(e) {
    e.preventDefault();
    setMsg('');
    try {
      const payload = {
        ...jobForm,
        applyBy: jobForm.applyBy ? new Date(jobForm.applyBy).toISOString() : null,
      };
      if (editingJobId) {
        await api.jobPortal.jobs.update(editingJobId, payload);
        setMsg('Job updated');
      } else {
        await api.jobPortal.jobs.create(payload);
        setMsg('Job created');
      }
      resetJobForm();
      await load();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function toggleJobStatus(jobId, current) {
    setMsg('');
    try {
      await api.jobPortal.jobs.update(jobId, { status: current === 'open' ? 'closed' : 'open' });
      setMsg('Job updated');
      await load();
    } catch (err) {
      setMsg(err.message);
    }
  }

  function startEditCompany(c) {
    setEditingCompanyId(idStr(c._id));
    setCompanyForm({
      name: c.name || '',
      email: c.email || '',
      phone: c.phone || '',
      website: c.website || '',
      address: c.address || '',
      status: c.status || 'active',
      adminName: '',
      adminEmail: '',
      adminPassword: '',
    });
    setMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startEditJob(j) {
    setEditingJobId(idStr(j._id));
    setJobForm({
      companyId: idStr(j.company?._id ?? j.company ?? ''),
      title: j.title || '',
      location: j.location || '',
      jobType: j.jobType || '',
      salary: j.salary || '',
      applyBy: j.applyBy ? new Date(j.applyBy).toISOString().slice(0, 10) : '',
      schoolScope: j.schoolScope || 'all',
      status: j.status || 'open',
      description: j.description || '',
      requirements: j.requirements || '',
    });
    setMsg('');
    // jump near form
    const el = document.getElementById('job-form');
    if (el?.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <Layout nav={nav}>
      <header className="page-header">
        <h1>Job Portal (Super Admin)</h1>
        <p className="muted">Register companies and publish job posts for schools/students.</p>
      </header>

      {msg && <p className={isSuccessMsg(msg) ? 'success' : 'error'}>{msg}</p>}

      <section className="panel">
        <div className="row" style={{ justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>{editingCompanyId ? 'Edit Company' : 'Register Company'}</h2>
          <button type="button" className="btn btn-sm" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>

        <form className="form-grid" onSubmit={saveCompany}>
          <input
            placeholder="Company name"
            value={companyForm.name}
            onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
            required
          />
          {!editingCompanyId && (
            <>
              <input
                placeholder="Company admin name"
                value={companyForm.adminName}
                onChange={(e) => setCompanyForm({ ...companyForm, adminName: e.target.value })}
                required
              />
              <input
                type="email"
                placeholder="Company admin email (login)"
                value={companyForm.adminEmail}
                onChange={(e) => setCompanyForm({ ...companyForm, adminEmail: e.target.value })}
                required
              />
              <input
                type="password"
                placeholder="Company admin password"
                value={companyForm.adminPassword}
                onChange={(e) => setCompanyForm({ ...companyForm, adminPassword: e.target.value })}
                required
              />
            </>
          )}
          {editingCompanyId && (
            <input
              type="password"
              placeholder="Reset company login password (optional)"
              value={companyForm.adminPassword}
              onChange={(e) => setCompanyForm({ ...companyForm, adminPassword: e.target.value })}
            />
          )}
          <input
            placeholder="Email (optional)"
            value={companyForm.email}
            onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
          />
          <input
            placeholder="Phone (optional)"
            value={companyForm.phone}
            onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
          />
          <input
            placeholder="Website (optional)"
            value={companyForm.website}
            onChange={(e) => setCompanyForm({ ...companyForm, website: e.target.value })}
          />
          <input
            placeholder="Address (optional)"
            value={companyForm.address}
            onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
          />
          <select
            className="input"
            value={companyForm.status}
            onChange={(e) => setCompanyForm({ ...companyForm, status: e.target.value })}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary">
              {editingCompanyId ? 'Update Company' : 'Create Company'}
            </button>
            {editingCompanyId && (
              <button type="button" className="btn" onClick={resetCompanyForm}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="panel">
        <h2>Companies</h2>
        {companies.length === 0 ? (
          <p className="muted">No companies yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Email</th>
                  <th>Website</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((c) => (
                  <tr key={idStr(c._id)}>
                    <td>{c.name}</td>
                    <td>
                      <span className={`badge badge-${c.status}`}>{c.status}</span>
                    </td>
                    <td>{c.email || '—'}</td>
                    <td>{c.website || '—'}</td>
                    <td>
                      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm" onClick={() => startEditCompany(c)}>
                          Edit
                        </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => toggleCompanyStatus(c._id, c.status)}
                      >
                        {c.status === 'active' ? 'Disable' : 'Enable'}
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <h2 id="job-form">{editingJobId ? 'Edit Job' : 'Create Job'}</h2>
        <form className="form-grid" onSubmit={saveJob}>
          <select
            className="input"
            value={jobForm.companyId}
            onChange={(e) => setJobForm({ ...jobForm, companyId: e.target.value })}
            required
          >
            <option value="">Select company</option>
            {activeCompanies.map((c) => (
              <option key={idStr(c._id)} value={idStr(c._id)}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            placeholder="Job title"
            value={jobForm.title}
            onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
            required
          />
          <input
            placeholder="Location"
            value={jobForm.location}
            onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
          />
          <input
            placeholder="Job type (e.g. Internship)"
            value={jobForm.jobType}
            onChange={(e) => setJobForm({ ...jobForm, jobType: e.target.value })}
          />
          <input
            placeholder="Salary / stipend"
            value={jobForm.salary}
            onChange={(e) => setJobForm({ ...jobForm, salary: e.target.value })}
          />
          <input
            type="date"
            value={jobForm.applyBy}
            onChange={(e) => setJobForm({ ...jobForm, applyBy: e.target.value })}
          />
          <select
            className="input"
            value={jobForm.status}
            onChange={(e) => setJobForm({ ...jobForm, status: e.target.value })}
          >
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
          <textarea
            className="input"
            placeholder="Description"
            value={jobForm.description}
            onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
            rows={3}
            style={{ gridColumn: '1 / -1', resize: 'vertical' }}
          />
          <textarea
            className="input"
            placeholder="Requirements"
            value={jobForm.requirements}
            onChange={(e) => setJobForm({ ...jobForm, requirements: e.target.value })}
            rows={3}
            style={{ gridColumn: '1 / -1', resize: 'vertical' }}
          />
          <button type="submit" className="btn btn-primary">
            {editingJobId ? 'Update Job' : 'Create Job'}
          </button>
          {editingJobId && (
            <button type="button" className="btn" onClick={resetJobForm}>
              Cancel
            </button>
          )}
        </form>
        <p className="muted" style={{ marginTop: 8 }}>
          Note: jobs currently publish to all schools (school-specific targeting can be added next).
        </p>
      </section>

      <section className="panel">
        <h2>Jobs</h2>
        {jobs.length === 0 ? (
          <p className="muted">No jobs yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={idStr(j._id)}>
                    <td>{j.title}</td>
                    <td>{j.company?.name || '—'}</td>
                    <td>
                      <span className={`badge badge-${j.status === 'open' ? 'active' : 'inactive'}`}>
                        {j.status}
                      </span>
                    </td>
                    <td>{j.createdAt ? new Date(j.createdAt).toLocaleString() : '—'}</td>
                    <td>
                      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm" onClick={() => startEditJob(j)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => toggleJobStatus(j._id, j.status)}
                        >
                          {j.status === 'open' ? 'Close' : 'Open'}
                        </button>
                      </div>
                    </td>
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


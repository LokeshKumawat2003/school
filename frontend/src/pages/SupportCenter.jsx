import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import Layout from '../components/Layout';
import { api } from '../api/client';
import {
  HiTicket,
  HiOutlineBugAnt,
  HiOutlineQuestionMarkCircle,
  HiOutlineExclamationCircle,
  HiOutlineInformationCircle,
} from 'react-icons/hi2';

function getNavForRole(role) {
  if (role === 'super_admin') return [{ to: '/', label: 'Dashboard' }];

  if (role === 'school_admin') {
    return [
      { to: '/', label: 'Dashboard' },
      { to: '/users', label: 'Users' },
      { to: '/classes', label: 'Classes' },
      { to: '/attendance', label: 'Attendance' },
      { to: '/support', label: 'Support' },
    ];
  }

  if (role === 'teacher') {
    return [
      { to: '/', label: 'Dashboard' },
      { to: '/lectures', label: 'Lectures' },
      { to: '/assignments', label: 'Assignments' },
      { to: '/support', label: 'Support' },
    ];
  }

  return [
    { to: '/', label: 'Dashboard' },
    { to: '/lectures', label: 'Lectures' },
    { to: '/assignments', label: 'Assignments' },
    { to: '/support', label: 'Support' },
  ];
}

function categoryIcon(category) {
  switch (category) {
    case 'bug':
      return HiOutlineBugAnt;
    case 'question':
      return HiOutlineQuestionMarkCircle;
    case 'issue':
      return HiOutlineExclamationCircle;
    case 'platform':
    default:
      return HiOutlineInformationCircle;
  }
}

export default function SupportCenter() {
  const { user } = useAuth();
  const nav = useMemo(() => getNavForRole(user?.role), [user?.role]);

  const [category, setCategory] = useState('platform');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [msg, setMsg] = useState('');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(true);

  async function loadTickets() {
    setLoading(true);
    try {
      const params = user?.role === 'super_admin' ? `?unreadOnly=${unreadOnly}` : '?unreadOnly=false';
      const res = await api.support.list(params);
      setTickets(res.tickets || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTickets().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadOnly, user?.role]);

  async function submit(e) {
    e.preventDefault();
    setMsg('');
    try {
      await api.support.create({ category, title, message });
      setTitle('');
      setMessage('');
      setMsg('Support message sent');
      await loadTickets();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function markRead(id) {
    try {
      await api.support.markRead(id);
      await loadTickets();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function resolve(id) {
    try {
      await api.support.resolve(id);
      await loadTickets();
    } catch (err) {
      setMsg(err.message);
    }
  }

  const isSuper = user?.role === 'super_admin';

  return (
    <Layout nav={nav}>
      <header className="page-header">
        <h1>Support Center</h1>
        <p className="muted">Report platform issues, bugs, or ask questions. Super Admin will review.</p>
      </header>

      {msg && <p className={msg.includes('sent') ? 'success' : 'error'}>{msg}</p>}

      {!isSuper && (
        <section className="panel">
          <h2>Submit a request</h2>
          <form className="form-grid" onSubmit={submit}>
            <label className="field-label">
              Category
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="platform">Platform</option>
                <option value="bug">Bug</option>
                <option value="issue">Issue</option>
                <option value="question">Question</option>
              </select>
            </label>
            <label className="field-label">
              Title
              <input
                placeholder="Short title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>
            <label className="field-label" style={{ gridColumn: '1 / -1' }}>
              Message
              <textarea
                placeholder="Describe the problem / suggestion"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
                rows={6}
              />
            </label>
            <button type="submit" className="btn btn-primary">
              Send to Support
            </button>
          </form>
        </section>
      )}

      <section className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <h2>Submitted requests</h2>
          {isSuper && (
            <label className="field-label" style={{ minWidth: 240 }}>
              Show
              <select value={unreadOnly ? 'unread' : 'all'} onChange={(e) => setUnreadOnly(e.target.value === 'unread')}>
                <option value="unread">Unread only</option>
                <option value="all">All</option>
              </select>
            </label>
          )}
        </div>

        {loading && <p className="muted">Loading…</p>}
        {!loading && tickets.length === 0 && <p className="muted">No requests found.</p>}

        {!loading && tickets.length > 0 && (
          <div className="list-cards">
            {tickets.map((t) => {
              const Icon = categoryIcon(t.category);
              return (
                <div key={t._id} className="support-ticket-card">
                  <div className="support-ticket-header">
                    <span className="support-ticket-icon" aria-hidden>
                      <Icon />
                    </span>
                    <div className="support-ticket-main">
                      <strong className="support-ticket-title">{t.title}</strong>
                      <div className="muted support-ticket-meta">
                        {isSuper ? `${t.reporter?.name || 'User'} · ` : ''}
                        {t.category} · {new Date(t.createdAt).toLocaleString()}
                        {t.read ? ' · Read' : ' · Unread'}
                      </div>
                    </div>
                    <div className="support-ticket-actions">
                      {!isSuper && t.status !== 'resolved' && <span className="badge badge-active">Open</span>}
                      {isSuper && t.status !== 'resolved' && !t.read && (
                        <button type="button" className="btn btn-sm" onClick={() => markRead(t._id)}>
                          Mark read
                        </button>
                      )}
                      {isSuper && t.status !== 'resolved' && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => resolve(t._id)}>
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="support-ticket-message">{t.message}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </Layout>
  );
}


import { useEffect, useState } from 'react';
import {
  HiOutlineUsers,
  HiOutlineUserGroup,
  HiOutlineVideoCamera,
  HiOutlineClipboardDocumentList,
} from 'react-icons/hi2';
import Layout from '../components/Layout';
import StatCard from '../components/StatCard';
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

function toggleId(list, id) {
  const key = idStr(id);
  return list.some((x) => idStr(x) === key)
    ? list.filter((x) => idStr(x) !== key)
    : [...list, key];
}

function isSuccessMsg(text) {
  if (!text) return false;
  const t = text.toLowerCase();
  return (
    t.includes('created') ||
    t.includes('saved') ||
    t.includes('sent') ||
    t.includes('updated') ||
    t.includes('upgraded') ||
    t.includes('moved')
  );
}

export default function SchoolAdminDashboard({ section = 'dashboard' }) {
  const [dash, setDash] = useState(null);
  const [users, setUsers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'teacher',
  });
  const [classForm, setClassForm] = useState({ name: '', description: '' });
  const [classDrafts, setClassDrafts] = useState({});
  const [studentClassMap, setStudentClassMap] = useState({});
  const [classEdits, setClassEdits] = useState({});
  const [upgradeTarget, setUpgradeTarget] = useState({});
  const [notice, setNotice] = useState({ title: '', message: '' });
  const [msg, setMsg] = useState('');

  function initDrafts(classList) {
    const drafts = {};
    classList.forEach((c) => {
      const key = idStr(c._id);
      drafts[key] = {
        teacherIds: (c.teachers || []).map((t) => idStr(t._id)),
        studentIds: (c.students || []).map((s) => idStr(s._id)),
      };
    });
    setClassDrafts(drafts);
  }

  async function loadUsers() {
    const { users: u } = await api.users.list();
    setUsers(u);
    setTeachers(u.filter((x) => x.role === 'teacher' && x.status === 'active'));
    setStudents(u.filter((x) => x.role === 'student' && x.status === 'active'));
  }

  async function loadClasses() {
    const { classes: c, studentClassMap: map } = await api.classes.list();
    setClasses(c);
    setStudentClassMap(map || {});
    initDrafts(c);
    const edits = {};
    c.forEach((cls) => {
      edits[idStr(cls._id)] = { name: cls.name, description: cls.description || '' };
    });
    setClassEdits(edits);
  }

  function studentInClass(studentId, classId) {
    const loc = studentClassMap[idStr(studentId)];
    return loc && idStr(loc.classBatchId) === idStr(classId);
  }

  function unassignedStudents() {
    return students.filter((s) => !studentClassMap[idStr(s._id)]);
  }

  async function saveClassDetails(classId) {
    try {
      const edit = classEdits[idStr(classId)];
      await api.classes.update(classId, edit);
      setMsg('Class name updated');
      await loadClasses();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function upgradeWholeClass(fromClassId) {
    const fromKey = idStr(fromClassId);
    const targetClassId = upgradeTarget[fromKey];
    if (!targetClassId) {
      setMsg('Select a target class to upgrade into');
      return;
    }
    try {
      const res = await api.classes.upgrade(fromClassId, targetClassId);
      setMsg(res.message || 'Class upgraded');
      setUpgradeTarget((prev) => ({ ...prev, [fromKey]: '' }));
      await loadClasses();
    } catch (err) {
      setMsg(err.message);
    }
  }

  useEffect(() => {
    if (section === 'dashboard') api.dashboard.school().then(setDash).catch(console.error);
    if (section === 'users') loadUsers().catch(console.error);
    if (section === 'classes') {
      Promise.all([loadClasses(), loadUsers()]).catch(console.error);
    }
    if (section === 'attendance') {
      api.attendance.list().then(({ records }) => setAttendance(records)).catch(console.error);
    }
  }, [section]);

  function updateDraft(classId, field, id) {
    const key = idStr(classId);
    setClassDrafts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: toggleId(prev[key]?.[field] || [], id),
      },
    }));
  }

  async function saveClassTeachers(classId) {
    try {
      const teacherIds = classDrafts[idStr(classId)]?.teacherIds || [];
      await api.classes.setTeachers(classId, teacherIds);
      setMsg('Teachers saved for this class');
      await loadClasses();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function saveClassStudents(classId) {
    try {
      const studentIds = classDrafts[idStr(classId)]?.studentIds || [];
      await api.classes.setStudents(classId, studentIds);
      setMsg('Students saved for this class');
      await loadClasses();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function createUser(e) {
    e.preventDefault();
    try {
      await api.users.create(userForm);
      setUserForm({ name: '', email: '', password: '', role: 'teacher' });
      setMsg('User created — add them to a class on the Classes page');
      loadUsers();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function createClass(e) {
    e.preventDefault();
    try {
      await api.classes.create(classForm);
      setClassForm({ name: '', description: '' });
      setMsg('Class created — assign teachers and add students below');
      loadClasses();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function sendNotice(e) {
    e.preventDefault();
    await api.notifications.broadcast(notice);
    setNotice({ title: '', message: '' });
    setMsg('Notice sent');
  }

  return (
    <Layout nav={nav}>
      {msg && <p className={isSuccessMsg(msg) ? 'success' : 'error'}>{msg}</p>}

      {section === 'dashboard' && dash && (
        <>
          <header className="page-header">
            <h1>School Dashboard</h1>
            <p className="muted">
              Create users → create classes → on each class assign teachers and add students
            </p>
          </header>
          <div className="stat-grid">
            <StatCard icon={HiOutlineUsers} label="Teachers" value={dash.totalTeachers} />
            <StatCard icon={HiOutlineUserGroup} label="Students" value={dash.totalStudents} />
            <StatCard icon={HiOutlineVideoCamera} label="Active Lectures" value={dash.activeLectures} />
            <StatCard
              icon={HiOutlineClipboardDocumentList}
              label="Submissions (7d)"
              value={dash.assignmentSubmissions}
            />
          </div>
          <section className="panel">
            <h2>Broadcast Notice</h2>
            <form className="form-stack" onSubmit={sendNotice}>
              <input
                placeholder="Title"
                value={notice.title}
                onChange={(e) => setNotice({ ...notice, title: e.target.value })}
                required
              />
              <textarea
                placeholder="Message"
                value={notice.message}
                onChange={(e) => setNotice({ ...notice, message: e.target.value })}
                required
              />
              <button type="submit" className="btn btn-primary">
                Send to School
              </button>
            </form>
          </section>
        </>
      )}

      {section === 'users' && (
        <section className="panel">
          <h2>Teachers & Students</h2>
          <form className="form-grid" onSubmit={createUser}>
            <input
              placeholder="Name"
              value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
              required
            />
            <input
              type="email"
              placeholder="Email"
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={userForm.password}
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              required
            />
            <select
              value={userForm.role}
              onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
            >
              <option value="teacher">Teacher</option>
              <option value="student">Student</option>
            </select>
            <button type="submit" className="btn btn-primary">
              Add User
            </button>
          </form>
          <p className="muted hint">
            After creating users, open <strong>Classes</strong> to assign teachers and enroll
            students per class.
          </p>
          <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>{u.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      )}

      {section === 'classes' && (
        <>
          <header className="page-header">
            <h1>Classes</h1>
            <p className="muted">
              Create batches, assign teachers, enroll students (one class per student), and
              upgrade whole classes to the next batch.
            </p>
          </header>

          <section className="panel">
            <h2>Create Class</h2>
            <form className="form-grid class-create-form" onSubmit={createClass}>
              <label className="field-label">
                Class name
                <input
                  placeholder="e.g. 10-A"
                  value={classForm.name}
                  onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                  required
                />
              </label>
              <label className="field-label">
                Description
                <input
                  placeholder="Optional"
                  value={classForm.description}
                  onChange={(e) => setClassForm({ ...classForm, description: e.target.value })}
                />
              </label>
              <div className="form-grid-actions">
                <button type="submit" className="btn btn-primary">
                  Create Class
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <h2>Manage Classes</h2>
            <p className="muted class-manage-intro">
              Each student belongs to one class only. Check students below to add or remove them.
              Students already in another class are not listed here — use their current class card or{' '}
              <strong>Upgrade class</strong> to move them (e.g. 9-A → 10-A). Teachers assigned here
              are the only classes those teachers see when creating lectures.
            </p>

            {classes.length === 0 && (
              <p className="muted empty-hint">No classes yet. Create one above.</p>
            )}

            <div className="class-roster-list">
              {classes.map((c) => {
                const classId = idStr(c._id);
                const draft = classDrafts[classId] || { teacherIds: [], studentIds: [] };
                const edit = classEdits[classId] || { name: c.name, description: '' };
                const enrolledHere = students.filter((s) => studentInClass(s._id, classId));
                const availableToAdd = unassignedStudents();
                const otherTargets = classes.filter((x) => idStr(x._id) !== classId);
                const teacherNames =
                  (c.teachers || []).map((t) => t.name).join(', ') || 'No teachers assigned';

                return (
                  <article key={classId} className="class-roster-card">
                    <header className="class-roster-header">
                      <div className="class-roster-title">
                        <strong>{c.name}</strong>
                        {c.description && <span className="class-roster-desc">{c.description}</span>}
                      </div>
                      <div className="class-roster-badges">
                        <span className="class-badge">
                          {(c.students || []).length} student{(c.students || []).length === 1 ? '' : 's'}
                        </span>
                        <span className="class-badge class-badge-muted">{teacherNames}</span>
                      </div>
                    </header>

                    <div className="class-card-section">
                      <h3 className="class-section-heading">Class details</h3>
                      <div className="class-edit-fields">
                        <label className="field-label">
                          Name
                          <input
                            value={edit.name}
                            onChange={(e) =>
                              setClassEdits((prev) => ({
                                ...prev,
                                [classId]: { ...edit, name: e.target.value },
                              }))
                            }
                          />
                        </label>
                        <label className="field-label">
                          Description
                          <input
                            placeholder="Optional"
                            value={edit.description}
                            onChange={(e) =>
                              setClassEdits((prev) => ({
                                ...prev,
                                [classId]: { ...edit, description: e.target.value },
                              }))
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => saveClassDetails(classId)}
                        >
                          Update class
                        </button>
                      </div>
                    </div>

                    <div className="class-card-section class-card-section-upgrade">
                      <h3 className="class-section-heading">Upgrade entire class</h3>
                      <p className="muted class-section-hint">
                        Move all {enrolledHere.length} enrolled student(s) to another batch at once.
                      </p>
                      <div className="class-upgrade-fields">
                        <label className="field-label">
                          Target class
                          <select
                            value={upgradeTarget[classId] || ''}
                            onChange={(e) =>
                              setUpgradeTarget((prev) => ({ ...prev, [classId]: e.target.value }))
                            }
                            disabled={!enrolledHere.length || !otherTargets.length}
                          >
                            <option value="">Select target class…</option>
                            {otherTargets.map((t) => (
                              <option key={idStr(t._id)} value={idStr(t._id)}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => upgradeWholeClass(classId)}
                          disabled={!enrolledHere.length || !otherTargets.length}
                        >
                          Upgrade class
                        </button>
                      </div>
                    </div>

                    <div className="class-roster-grid">
                      <div className="class-roster-column">
                        <h3 className="class-section-heading">Teachers</h3>
                        <div className="checkbox-group" role="group" aria-label="Teachers for class">
                          {teachers.length === 0 ? (
                            <p className="muted checkbox-empty">Create teachers on the Users page first.</p>
                          ) : (
                            teachers.map((t) => (
                              <label key={t._id} className="checkbox-label">
                                <input
                                  type="checkbox"
                                  checked={draft.teacherIds.some((x) => idStr(x) === idStr(t._id))}
                                  onChange={() => updateDraft(classId, 'teacherIds', t._id)}
                                />
                                {t.name}
                              </label>
                            ))
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => saveClassTeachers(classId)}
                        >
                          Save teachers
                        </button>
                      </div>

                      <div className="class-roster-column">
                        <h3 className="class-section-heading">Students in this class</h3>
                        <div
                          className="checkbox-group"
                          role="group"
                          aria-label="Students enrolled in class"
                        >
                          {enrolledHere.length === 0 ? (
                            <p className="muted checkbox-empty">No students enrolled yet.</p>
                          ) : (
                            enrolledHere.map((s) => (
                              <label key={s._id} className="checkbox-label">
                                <input
                                  type="checkbox"
                                  checked={draft.studentIds.some((x) => idStr(x) === idStr(s._id))}
                                  onChange={() => updateDraft(classId, 'studentIds', s._id)}
                                />
                                {s.name}
                              </label>
                            ))
                          )}
                        </div>

                        <h4 className="subsection-title">Add unassigned students</h4>
                        <div
                          className="checkbox-group checkbox-group-secondary"
                          role="group"
                          aria-label="Unassigned students"
                        >
                          {availableToAdd.length === 0 ? (
                            <p className="muted checkbox-empty">
                              No unassigned students. Everyone is already in a class.
                            </p>
                          ) : (
                            availableToAdd.map((s) => (
                              <label key={s._id} className="checkbox-label">
                                <input
                                  type="checkbox"
                                  checked={draft.studentIds.some((x) => idStr(x) === idStr(s._id))}
                                  onChange={() => updateDraft(classId, 'studentIds', s._id)}
                                />
                                {s.name}
                              </label>
                            ))
                          )}
                        </div>

                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => saveClassStudents(classId)}
                        >
                          Save students
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}

      {section === 'attendance' && (
        <section className="panel">
          <h2>Attendance Records</h2>
          <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Lecture</th>
                <th>Join</th>
                <th>Status</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              {attendance.map((r) => (
                <tr key={r._id}>
                  <td>{r.user?.name}</td>
                  <td>{r.lecture?.title}</td>
                  <td>{new Date(r.joinTime).toLocaleString()}</td>
                  <td>
                    <span className={`badge badge-${r.status}`}>{r.status}</span>
                  </td>
                  <td>{r.durationMinutes} min</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      )}
    </Layout>
  );
}

import { useEffect, useState } from 'react';
import {
  HiOutlineRectangleGroup,
  HiOutlineClipboardDocumentList,
  HiOutlineVideoCamera,
} from 'react-icons/hi2';
import { useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import StatCard from '../components/StatCard';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const baseNav = [
  { to: '/', label: 'Dashboard' },
  { to: '/lectures', label: 'Lectures' },
  { to: '/assignments', label: 'Assignments' },
  { to: '/exams', label: 'Exams' },
  { to: '/support', label: 'Support' },
];

function idStr(id) {
  return id?.toString?.() ?? String(id);
}

function assignmentStudentStatus(a, submitted) {
  const submittedLate =
    submitted && a.dueDate && new Date(submitted.submittedAt) > new Date(a.dueDate);
  if (!submitted) {
    if (a.dueDate && new Date() > new Date(a.dueDate)) return 'overdue';
    return 'todo';
  }
  if (submittedLate) return 'late';
  if (submitted.status === 'graded') return 'graded';
  return 'submitted';
}

function filterStudentAssignments(list, mySubmissions, statusFilter) {
  return list.filter((a) => {
    const assignmentId = idStr(a._id);
    const submitted = mySubmissions[assignmentId];
    const status = assignmentStudentStatus(a, submitted);
    if (statusFilter === 'all') return true;
    if (statusFilter === 'submitted') return !!submitted;
    if (statusFilter === 'checked') return status === 'graded' || status === 'late';
    return status === statusFilter;
  });
}

function studentScoreInfo(assignment, submitted, submittedLate) {
  const max = assignment.maxMarks ?? 100;
  if (!submitted) return null;
  if (submittedLate || submitted.status === 'graded') {
    const marks = submitted.marks ?? (submittedLate ? 0 : null);
    if (marks == null) return null;
    return { marks, max };
  }
  return null;
}

function teacherLabel(teacher) {
  if (!teacher) return '—';
  const name = teacher.name?.trim();
  const email = teacher.email?.trim();
  if (name && email) return `${name} · ${email}`;
  return name || email || '—';
}

export default function StudentDashboard({ section = 'dashboard' }) {
  const { user } = useAuth();
  const nav = user?.jobProfile?.eligible
    ? [...baseNav.slice(0, 4), { to: '/job-portal', label: 'Job Portal' }, ...baseNav.slice(4)]
    : baseNav;

  const [searchParams] = useSearchParams();
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const matchesQuery = (text) => (q ? String(text || '').toLowerCase().includes(q) : true);

  const [dash, setDash] = useState(null);
  const [lectures, setLectures] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [exams, setExams] = useState([]);
  const [examMsg, setExamMsg] = useState('');
  const [activeExam, setActiveExam] = useState(null); // { exam, attempt }
  const [examAnswers, setExamAnswers] = useState({});
  const [examTimeLeft, setExamTimeLeft] = useState(null);
  const [mySubmissions, setMySubmissions] = useState({});
  const [submitContent, setSubmitContent] = useState({});
  const [submitMsg, setSubmitMsg] = useState('');
  const [assignmentFilter, setAssignmentFilter] = useState('all');
  const [activeSession, setActiveSession] = useState(null);

  async function loadAssignments() {
    const [{ assignments: a }, { submissions: subs }] = await Promise.all([
      api.assignments.list(),
      api.assignments.mySubmissions(),
    ]);
    const sorted = [...(a || [])].sort(
      (x, y) => new Date(y.createdAt || y.dueDate) - new Date(x.createdAt || x.dueDate)
    );
    setAssignments(sorted);
    const map = {};
    (subs || []).forEach((sub) => {
      const aid = idStr(sub.assignment?._id ?? sub.assignment);
      if (aid) map[aid] = sub;
    });
    setMySubmissions(map);
  }

  useEffect(() => {
    if (section === 'dashboard') api.dashboard.student().then(setDash).catch(console.error);
    if (section === 'lectures') api.lectures.list().then(({ lectures: l }) => setLectures(l));
    if (section === 'assignments') loadAssignments().catch(console.error);
    if (section === 'exams') api.exams.list().then(({ exams: e }) => setExams(e || [])).catch(console.error);
  }, [section]);

  async function startExam(examId) {
    setExamMsg('');
    try {
      const res = await api.exams.start(examId);
      setActiveExam({ exam: res.exam, attempt: res.attempt });
      const ans = {};
      (res.exam?.questions || []).forEach((q) => {
        if (q.type === 'photo') ans[q._id] = { type: 'photo', photoUrl: '' };
        else if (q.type === 'choice') ans[q._id] = { type: 'choice', selectedOptionIndex: null };
        else ans[q._id] = { type: 'text', text: '' };
      });
      setExamAnswers(ans);
    } catch (err) {
      setExamMsg(err.message);
    }
  }

  async function resumeExam(examId) {
    setExamMsg('');
    try {
      const res = await api.exams.attempt(examId);
      if (!res.attempt) {
        setExamMsg('Start the exam first.');
        return;
      }
      setActiveExam({ exam: res.exam, attempt: res.attempt });
      const ans = {};
      (res.exam?.questions || []).forEach((q) => {
        const existing = (res.attempt.answers || []).find((a) => String(a.questionId) === String(q._id));
        if (q.type === 'photo') ans[q._id] = { type: 'photo', photoUrl: existing?.photoUrl || '' };
        else if (q.type === 'choice') {
          ans[q._id] = {
            type: 'choice',
            selectedOptionIndex:
              existing?.selectedOptionIndex !== undefined ? existing.selectedOptionIndex : null,
          };
        } else ans[q._id] = { type: 'text', text: existing?.text || '' };
      });
      setExamAnswers(ans);
    } catch (err) {
      setExamMsg(err.message);
    }
  }

  async function uploadPhoto(questionId, file) {
    setExamMsg('');
    try {
      const { url } = await api.uploads.image(file);
      setExamAnswers((prev) => ({
        ...prev,
        [questionId]: { type: 'photo', photoUrl: url },
      }));
    } catch (err) {
      setExamMsg(err.message);
    }
  }

  async function submitExam() {
    if (!activeExam?.exam?._id) return;
    setExamMsg('');
    try {
      const answers = (activeExam.exam.questions || []).map((q) => {
        const a = examAnswers[q._id] || {};
        return {
          questionId: q._id,
          type: q.type,
          text: q.type === 'text' ? (a.text || '') : undefined,
          photoUrl: q.type === 'photo' ? a.photoUrl : undefined,
          selectedOptionIndex:
            q.type === 'choice' && a.selectedOptionIndex !== null && a.selectedOptionIndex !== undefined
              ? a.selectedOptionIndex
              : undefined,
        };
      });
      const res = await api.exams.submit(activeExam.exam._id, { answers });
      setActiveExam((prev) => (prev ? { ...prev, attempt: res.attempt } : prev));
      const scored = res.attempt?.marks ?? 0;
      const max = activeExam.exam.maxMarks ?? 100;
      if (res.autoGraded) {
        setExamMsg(`Submitted. Auto-graded score: ${scored} / ${max}.`);
      } else if (scored > 0) {
        setExamMsg(
          `Submitted. Multiple-choice score: ${scored} / ${max}. Teacher will grade written/photo answers.`
        );
      } else {
        setExamMsg('Submitted. Teacher will grade your answers.');
      }
      const { exams: e } = await api.exams.list();
      setExams(e || []);
    } catch (err) {
      setExamMsg(err.message);
    }
  }

  useEffect(() => {
    if (!activeExam?.attempt?.dueAt || activeExam?.attempt?.submittedAt) {
      setExamTimeLeft(null);
      return;
    }
    const interval = setInterval(() => {
      const ms = new Date(activeExam.attempt.dueAt).getTime() - Date.now();
      setExamTimeLeft(Math.max(0, ms));
    }, 500);
    return () => clearInterval(interval);
  }, [activeExam?.attempt?.dueAt, activeExam?.attempt?.submittedAt]);

  async function joinLecture(id) {
    await api.lectures.join(id);
    setActiveSession(id);
  }

  async function leaveLecture() {
    if (!activeSession) return;
    await api.lectures.leave(activeSession);
    setActiveSession(null);
  }

  async function submitAssignment(id) {
    const key = idStr(id);
    if (mySubmissions[key]) {
      setSubmitMsg('You already submitted this assignment.');
      return;
    }
    const content = (submitContent[key] || '').trim();
    if (!content) {
      setSubmitMsg('Write your answer before submitting.');
      return;
    }
    setSubmitMsg('');
    try {
      await api.assignments.submit(id, { content });
      setSubmitContent((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setSubmitMsg('Submitted successfully. You cannot submit again.');
      await loadAssignments();
    } catch (err) {
      setSubmitMsg(err.message);
    }
  }

  return (
    <Layout nav={nav}>
      {section === 'dashboard' && dash && (
        <>
          <header className="page-header">
            <h1>Student Dashboard</h1>
          </header>
          <div className="stat-grid">
            <StatCard
              icon={HiOutlineRectangleGroup}
              label="Classes"
              value={dash.joinedClasses?.length ?? 0}
            />
            <StatCard
              icon={HiOutlineClipboardDocumentList}
              label="Due Assignments"
              value={dash.assignmentsDue?.length ?? 0}
            />
            <StatCard
              icon={HiOutlineVideoCamera}
              label="Upcoming Lectures"
              value={dash.upcomingLectures?.length ?? 0}
            />
          </div>
          <section className="panel">
            <h2>My Enrolled Classes</h2>
            <ul className="list-cards">
              {dash.joinedClasses?.map((c) => (
                <li key={c._id}>
                  <strong>{c.name}</strong>
                  <span className="muted">
                    Teachers: {(c.teachers || []).map((t) => t.name).join(', ') || '—'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>Notices</h2>
            <ul className="list-cards">
              {dash.notices?.map((n) => (
                <li key={n._id}>
                  <strong>{n.title}</strong>
                  <p>{n.message}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>Attendance History</h2>
            <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lecture</th>
                  <th>Join</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {dash.attendanceHistory?.map((r) => (
                  <tr key={r._id}>
                    <td>{r.lecture?.title}</td>
                    <td>{new Date(r.joinTime).toLocaleString()}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </section>
        </>
      )}

      {section === 'lectures' && (
        <section className="panel">
          <h2>My Lectures</h2>
          <p className="muted">
            Meetings scheduled for classes you are enrolled in. You cannot see other classes.
          </p>
          {activeSession && (
            <div className="alert">
              You are in a lecture session
              <button type="button" className="btn btn-sm" onClick={leaveLecture}>
                Leave lecture
              </button>
            </div>
          )}
          <ul className="list-cards">
            {lectures.length === 0 && !q && (
              <li className="muted">
                No lectures for your classes yet. Your teacher will schedule meetings after you are
                added to a class.
              </li>
            )}
            {(q
              ? lectures.filter((l) =>
                  matchesQuery(`${l?.title} ${l?.classBatch?.name} ${l?.teacher?.name}`)
                )
              : lectures
            ).map((l) => (
              <li key={l._id}>
                <div>
                  <strong>{l.title}</strong>
                  <span className="muted">
                    {l.classBatch?.name} · {l.teacher?.name || 'Teacher'} ·{' '}
                    {new Date(l.scheduledAt).toLocaleString()}
                  </span>
                </div>
                <div className="row-actions">
                  {l.meetingLink && (
                    <a href={l.meetingLink} target="_blank" rel="noreferrer" className="btn btn-sm">
                      Open link
                    </a>
                  )}
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => joinLecture(l._id)}>
                    Join (attendance)
                  </button>
                </div>
              </li>
            ))}
            {q &&
              lectures.filter((l) =>
                matchesQuery(`${l?.title} ${l?.classBatch?.name} ${l?.teacher?.name}`)
              ).length === 0 && <li className="muted">No lectures found.</li>}
          </ul>
        </section>
      )}

      {section === 'assignments' && (() => {
        const visible = filterStudentAssignments(
          assignments,
          mySubmissions,
          assignmentFilter
        ).filter((a) =>
          q ? matchesQuery(`${a?.title} ${a?.classBatch?.name} ${teacherLabel(a.teacher)}`) : true
        );
        return (
        <section className="panel">
          <h2>Assignments</h2>
          <p className="muted">
            Newest assignments first. Checked assignments show your score below.
          </p>
          {submitMsg && (
            <p className={submitMsg.includes('success') ? 'success' : 'error'}>{submitMsg}</p>
          )}
          <div className="student-assignment-filters">
            <label className="field-label">
              Filter
              <select
                value={assignmentFilter}
                onChange={(e) => setAssignmentFilter(e.target.value)}
              >
                <option value="all">All</option>
                <option value="todo">To do</option>
                <option value="overdue">Overdue (not submitted)</option>
                <option value="submitted">Submitted (awaiting check)</option>
                <option value="checked">Checked (scored)</option>
                <option value="late">Late</option>
              </select>
            </label>
          </div>
          <div className="student-assignment-list">
            {assignments.length === 0 && (
              <p className="muted">No assignments for your classes yet.</p>
            )}
            {assignments.length > 0 && visible.length === 0 && !q && (
              <p className="muted">No assignments match this filter.</p>
            )}
            {q && assignments.length > 0 && visible.length === 0 && (
              <p className="muted">No assignments found.</p>
            )}
            {visible.map((a) => {
              const assignmentId = idStr(a._id);
              const submitted = mySubmissions[assignmentId];
              const submittedLate =
                submitted &&
                a.dueDate &&
                new Date(submitted.submittedAt) > new Date(a.dueDate);
              const isNew =
                a.createdAt &&
                Date.now() - new Date(a.createdAt).getTime() < 7 * 24 * 60 * 60 * 1000;
              const score = studentScoreInfo(a, submitted, submittedLate);
              const awaitingCheck = submitted && !score;
              return (
                <article
                  key={assignmentId}
                  className={`student-assignment-card${score ? ' student-assignment-checked' : ''}`}
                >
                  <header className="student-assignment-header">
                    <div className="student-assignment-title">
                      <div className="student-assignment-title-row">
                        <strong>{a.title}</strong>
                        {isNew && !submitted && <span className="badge badge-new">New</span>}
                      </div>
                      <span className="muted">
                        {a.classBatch?.name || 'Class'} · Due:{' '}
                        {new Date(a.dueDate).toLocaleString()}
                      </span>
                      <span className="muted student-teacher-line">
                        Teacher: {teacherLabel(a.teacher)}
                      </span>
                    </div>
                    <div className="student-assignment-badges">
                      {score && (
                        <span className="student-score-pill">
                          {score.marks} / {score.max}
                        </span>
                      )}
                      {awaitingCheck && (
                        <span className="badge badge-submitted">Awaiting check</span>
                      )}
                      {submitted && (
                        <span
                          className={`badge badge-${submittedLate ? 'late' : submitted.status}`}
                        >
                          {submittedLate ? 'late' : submitted.status}
                        </span>
                      )}
                    </div>
                  </header>

                  {submitted ? (
                    <section className="student-assignment-section student-submitted-box">
                      {score && (
                        <div className="student-score-box">
                          <span className="student-score-box-label">Checked — your score</span>
                          <span className="student-score-box-value">
                            {score.marks} <span className="muted">/ {score.max}</span>
                          </span>
                          {submitted.feedback && (
                            <p className="student-score-feedback">{submitted.feedback}</p>
                          )}
                        </div>
                      )}
                      <h3 className="student-section-label">Your submission</h3>
                      <p className="muted submission-meta">
                        Submitted {new Date(submitted.submittedAt).toLocaleString()}
                      </p>
                      <div className="submission-content">{submitted.content}</div>
                      {submittedLate && !score && (
                        <p className="student-late-line">
                          Submitted after the due date.
                        </p>
                      )}
                      {awaitingCheck && (
                        <p className="muted student-awaiting-line">
                          Your teacher has not graded this yet.
                        </p>
                      )}
                      <p className="muted student-once-hint">One submission only — cannot edit.</p>
                    </section>
                  ) : (
                    <section className="student-assignment-section student-assignment-form">
                      <h3 className="student-section-label">Submit your answer</h3>
                      <textarea
                        placeholder="Your answer (required)..."
                        value={submitContent[assignmentId] || ''}
                        onChange={(e) =>
                          setSubmitContent({
                            ...submitContent,
                            [assignmentId]: e.target.value,
                          })
                        }
                        rows={4}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => submitAssignment(assignmentId)}
                      >
                        Submit once
                      </button>
                    </section>
                  )}
                </article>
              );
            })}
          </div>
        </section>
        );
      })()}

      {section === 'exams' && (
        <section className="panel">
          <h2>Exams</h2>
          <p className="muted">
            Exams unlock at specific times. When you start, the timer runs and you must submit
            before it ends.
          </p>

          {examMsg && <p className={examMsg.includes('Submitted') ? 'success' : 'error'}>{examMsg}</p>}

          {activeExam?.exam && (
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{activeExam.exam.title}</h3>
              <p className="muted">
                Duration: {activeExam.exam.durationMinutes} min · Max: {activeExam.exam.maxMarks ?? 100}
              </p>
              {activeExam.attempt?.submittedAt ? (
                <p className="muted">
                  Submitted at {new Date(activeExam.attempt.submittedAt).toLocaleString()} · Score:{' '}
                  <strong>
                    {activeExam.attempt.marks ?? 0} / {activeExam.exam.maxMarks ?? 100}
                  </strong>
                  {activeExam.attempt.feedback && (
                    <span className="student-score-feedback"> · {activeExam.attempt.feedback}</span>
                  )}
                </p>
              ) : (
                <div className="alert">
                  <div>
                    Time remaining:{' '}
                    <strong>
                      {examTimeLeft == null
                        ? '—'
                        : `${Math.floor(examTimeLeft / 60000)}:${String(
                            Math.floor((examTimeLeft % 60000) / 1000)
                          ).padStart(2, '0')}`}
                    </strong>
                  </div>
                  <button type="button" className="btn btn-sm btn-primary" onClick={submitExam}>
                    Submit exam
                  </button>
                </div>
              )}

              <div className="student-assignment-list">
                {(activeExam.exam.questions || []).map((q, idx) => (
                  <article key={q._id} className="student-assignment-card">
                    <header className="student-assignment-header">
                      <div className="student-assignment-title">
                        <strong>
                          Q{idx + 1}. {q.prompt}
                        </strong>
                        <span className="muted">
                          Type: {q.type}
                          {q.marks != null ? ` · ${q.marks} pts` : ''}
                        </span>
                      </div>
                    </header>
                    {activeExam.attempt?.submittedAt ? (
                      <div className="submission-content">
                        {q.type === 'photo' ? (
                          examAnswers[q._id]?.photoUrl ? (
                            <a href={examAnswers[q._id].photoUrl} target="_blank" rel="noreferrer">
                              Open uploaded photo
                            </a>
                          ) : (
                            <span className="muted">(no photo)</span>
                          )
                        ) : q.type === 'choice' ? (
                          examAnswers[q._id]?.selectedOptionIndex != null &&
                          q.options?.[examAnswers[q._id].selectedOptionIndex] != null ? (
                            q.options[examAnswers[q._id].selectedOptionIndex]
                          ) : (
                            <span className="muted">(no choice selected)</span>
                          )
                        ) : (
                          examAnswers[q._id]?.text || <span className="muted">(empty)</span>
                        )}
                      </div>
                    ) : q.type === 'choice' ? (
                      <div className="exam-choice-list" role="radiogroup" aria-label={`Answer for question ${idx + 1}`}>
                        {(q.options || []).map((opt, optIdx) => (
                          <label key={optIdx} className="exam-choice-option">
                            <input
                              type="radio"
                              name={`exam-q-${q._id}`}
                              checked={examAnswers[q._id]?.selectedOptionIndex === optIdx}
                              onChange={() =>
                                setExamAnswers((prev) => ({
                                  ...prev,
                                  [q._id]: { type: 'choice', selectedOptionIndex: optIdx },
                                }))
                              }
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    ) : q.type === 'photo' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            e.target.files?.[0] && uploadPhoto(q._id, e.target.files[0])
                          }
                        />
                        {examAnswers[q._id]?.photoUrl && (
                          <div className="muted">
                            Uploaded: <a href={examAnswers[q._id].photoUrl}>open</a>
                          </div>
                        )}
                      </div>
                    ) : (
                      <textarea
                        placeholder="Type your answer..."
                        value={examAnswers[q._id]?.text || ''}
                        onChange={(e) =>
                          setExamAnswers((prev) => ({
                            ...prev,
                            [q._id]: { type: 'text', text: e.target.value },
                          }))
                        }
                        rows={4}
                      />
                    )}
                  </article>
                ))}
              </div>

              <button type="button" className="btn btn-ghost" onClick={() => setActiveExam(null)}>
                Close exam
              </button>
            </section>
          )}

          {!activeExam?.exam && (
            <div className="student-assignment-list">
              {exams.length === 0 && !q && <p className="muted">No exams yet.</p>}
              {(q
                ? exams.filter((ex) =>
                    matchesQuery(`${ex?.title} ${ex?.classBatch?.name} ${teacherLabel(ex.teacher)}`)
                  )
                : exams
              ).map((ex) => (
                <article key={ex._id} className="student-assignment-card">
                  <header className="student-assignment-header">
                    <div className="student-assignment-title">
                      <strong>{ex.title}</strong>
                      <span className="muted">
                        {ex.classBatch?.name || 'Class'} · {ex.durationMinutes} min · Max {ex.maxMarks ?? 100}
                      </span>
                      <span className="muted student-teacher-line">
                        Teacher: {teacherLabel(ex.teacher)}
                      </span>
                    </div>
                  </header>
                  <div className="row-actions">
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => startExam(ex._id)}>
                      Start
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => resumeExam(ex._id)}>
                      Resume
                    </button>
                  </div>
                </article>
              ))}
              {q &&
                exams.filter((ex) =>
                  matchesQuery(`${ex?.title} ${ex?.classBatch?.name} ${teacherLabel(ex.teacher)}`)
                ).length === 0 && <p className="muted">No exams found.</p>}
            </div>
          )}
        </section>
      )}
    </Layout>
  );
}

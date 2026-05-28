import { useEffect, useState } from 'react';
import {
  HiOutlineRectangleGroup,
  HiOutlineCalendarDays,
  HiOutlineClipboardDocumentList,
} from 'react-icons/hi2';
import { useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import StatCard from '../components/StatCard';
import DateTimeField from '../components/DateTimeField';
import { api } from '../api/client';

const nav = [
  { to: '/', label: 'Dashboard' },
  { to: '/lectures', label: 'Lectures' },
  { to: '/assignments', label: 'Assignments' },
  { to: '/exams', label: 'Exams' },
  { to: '/support', label: 'Support' },
];

function idStr(id) {
  return id?.toString?.() ?? String(id);
}

function defaultQuestionMarks(maxMarks, questionCount) {
  const max = Number(maxMarks) || 100;
  const n = Math.max(1, questionCount || 1);
  return Math.max(1, Math.round(max / n));
}

function emptyChoiceQuestion(marks = 10) {
  return { type: 'choice', prompt: '', options: ['', ''], correctOptionIndex: 0, marks };
}

function buildExamQuestionPayload(q) {
  const prompt = (q.prompt || '').trim();
  if (!prompt) return null;
  const marks =
    q.marks !== undefined && q.marks !== null && q.marks !== ''
      ? Math.max(0, Math.round(Number(q.marks)))
      : undefined;
  const marksField = marks !== undefined && !Number.isNaN(marks) ? { marks } : {};
  if (q.type === 'choice') {
    const options = (q.options || []).map((o) => String(o).trim()).filter(Boolean);
    if (options.length < 2) {
      return { error: 'Each multiple-choice question needs at least 2 options.' };
    }
    let correctOptionIndex = Number(q.correctOptionIndex ?? 0);
    if (
      Number.isNaN(correctOptionIndex) ||
      correctOptionIndex < 0 ||
      correctOptionIndex >= options.length
    ) {
      correctOptionIndex = 0;
    }
    return { type: 'choice', prompt, options, correctOptionIndex, ...marksField };
  }
  return { type: q.type, prompt, ...marksField };
}

function groupAssignmentsByClass(assignmentList) {
  const map = new Map();
  for (const a of assignmentList) {
    const classId = idStr(a.classBatch?._id ?? a.classBatch ?? 'other');
    const className = a.classBatch?.name || 'Class';
    if (!map.has(classId)) map.set(classId, { classId, className, assignments: [] });
    map.get(classId).assignments.push(a);
  }
  return [...map.values()].sort((x, y) => x.className.localeCompare(y.className));
}

function isLateSubmission(sub, assignment) {
  if (!sub || !assignment?.dueDate) return sub?.status === 'late';
  if (sub.status === 'late') return true;
  return new Date(sub.submittedAt) > new Date(assignment.dueDate);
}

function splitSubmissions(rows, assignment) {
  const pending = rows.filter((s) => s.status === 'submitted');
  const late = rows.filter((s) => isLateSubmission(s, assignment));
  const graded = rows.filter(
    (s) => s.status === 'graded' && !isLateSubmission(s, assignment)
  );
  return { pending, late, graded };
}

function clampMarksInput(value, max) {
  if (value === '' || value == null) return '';
  const n = Number(value);
  if (Number.isNaN(n)) return '';
  return String(Math.min(max, Math.max(0, Math.round(n))));
}

function formatMarksDisplay(marks, max) {
  if (marks == null || marks === '') return '—';
  const n = Number(marks);
  if (Number.isNaN(n)) return '—';
  return String(Math.min(max, Math.max(0, Math.round(n))));
}

export default function TeacherDashboard({ section = 'dashboard' }) {
  const [searchParams] = useSearchParams();
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const matchesQuery = (text) => (q ? String(text || '').toLowerCase().includes(q) : true);

  const [dash, setDash] = useState(null);
  const [classes, setClasses] = useState([]);
  const [lectures, setLectures] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [exams, setExams] = useState([]);
  const [examAttempts, setExamAttempts] = useState([]);
  const [openExamId, setOpenExamId] = useState(null);
  const [openExamDetail, setOpenExamDetail] = useState(null);
  const [examLoading, setExamLoading] = useState(false);
  const [lectureForm, setLectureForm] = useState({
    title: '',
    classBatchId: '',
    scheduledAt: '',
    meetingLink: '',
  });
  const [assignmentForm, setAssignmentForm] = useState({
    title: '',
    classBatchId: '',
    dueDate: '',
    description: '',
  });
  const [examForm, setExamForm] = useState({
    title: '',
    classBatchId: '',
    durationMinutes: 30,
    maxMarks: 100,
    unlock1: '',
    unlock2: '',
  });
  const [examQuestions, setExamQuestions] = useState([{ type: 'text', prompt: '' }]);
  const [examGradeForms, setExamGradeForms] = useState({});
  const [activeSession, setActiveSession] = useState(null);
  const [classesError, setClassesError] = useState('');
  const [formError, setFormError] = useState('');
  const [openAssignmentId, setOpenAssignmentId] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [gradeForms, setGradeForms] = useState({});
  const [openClassIds, setOpenClassIds] = useState(() => new Set());
  const [editGradeId, setEditGradeId] = useState(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setClassesError('');
    api.classes
      .list()
      .then(({ classes: c }) => {
        const list = c || [];
        setClasses(list);
        if (list.length === 1) {
          const onlyId = list[0]._id;
          setLectureForm((f) => (f.classBatchId ? f : { ...f, classBatchId: onlyId }));
          setAssignmentForm((f) => (f.classBatchId ? f : { ...f, classBatchId: onlyId }));
        }
      })
      .catch((err) => {
        console.error(err);
        setClassesError(err.message || 'Could not load classes');
      });
    if (section === 'dashboard') api.dashboard.teacher().then(setDash).catch(console.error);
    if (section === 'lectures') api.lectures.list().then(({ lectures: l }) => setLectures(l));
    if (section === 'assignments') {
      api.assignments.list().then(({ assignments: a }) => {
        setAssignments(a);
        const groups = groupAssignmentsByClass(a || []);
        if (groups.length) {
          setOpenClassIds(new Set(groups.map((g) => g.classId)));
        }
      });
    }
    if (section === 'exams') {
      api.exams.list().then(({ exams: e }) => setExams(e || [])).catch(console.error);
    }
  }, [section]);

  function windowsFromUnlocks(unlock1, unlock2, durationMinutes) {
    const durMs = Number(durationMinutes || 30) * 60 * 1000;
    const starts = [unlock1, unlock2].filter(Boolean).slice(0, 2);
    return starts.map((s) => {
      const startAt = new Date(s);
      const endAt = new Date(startAt.getTime() + durMs);
      return { startAt: startAt.toISOString(), endAt: endAt.toISOString() };
    });
  }

  async function createExam(e) {
    e.preventDefault();
    setFormError('');
    setMsg('');
    if (!examForm.classBatchId) {
      setFormError('Choose a class for this exam.');
      return;
    }
    if (!examForm.unlock1 && !examForm.unlock2) {
      setFormError('Set at least one unlock time.');
      return;
    }
    const built = (examQuestions || []).map(buildExamQuestionPayload).filter(Boolean);
    const choiceErr = built.find((q) => q.error);
    if (choiceErr) {
      setFormError(choiceErr.error);
      return;
    }
    const questions = built.filter((q) => !q.error);
    if (!questions.length) {
      setFormError('Add at least one question.');
      return;
    }
    try {
      await api.exams.create({
        title: examForm.title,
        classBatchId: examForm.classBatchId,
        durationMinutes: Number(examForm.durationMinutes || 30),
        maxMarks: Number(examForm.maxMarks || 100),
        windows: windowsFromUnlocks(examForm.unlock1, examForm.unlock2, examForm.durationMinutes),
        questions,
      });
      setMsg('Exam created');
      setExamForm((f) => ({
        ...f,
        title: '',
        unlock1: '',
        unlock2: '',
      }));
      setExamQuestions([{ type: 'text', prompt: '' }]);
      const { exams: e2 } = await api.exams.list();
      setExams(e2 || []);
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function toggleExamAttempts(examId) {
    const id = idStr(examId);
    if (openExamId === id) {
      setOpenExamId(null);
      setOpenExamDetail(null);
      setExamAttempts([]);
      return;
    }
    setExamLoading(true);
    setFormError('');
    try {
      const res = await api.exams.attempts(id);
      setOpenExamId(id);
      setOpenExamDetail(res.exam || null);
      setExamAttempts(res.attempts || []);
      const drafts = {};
      (res.attempts || []).forEach((a) => {
        drafts[a._id] = { marks: a.marks ?? 0, feedback: a.feedback ?? '' };
      });
      setExamGradeForms(drafts);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setExamLoading(false);
    }
  }

  async function reloadExamAttempts(examId) {
    const id = idStr(examId);
    setExamLoading(true);
    try {
      const res = await api.exams.attempts(id);
      setOpenExamDetail(res.exam || null);
      setExamAttempts(res.attempts || []);
      const drafts = {};
      (res.attempts || []).forEach((a) => {
        drafts[a._id] = { marks: a.marks ?? 0, feedback: a.feedback ?? '' };
      });
      setExamGradeForms(drafts);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setExamLoading(false);
    }
  }

  async function gradeExamAttempt(examId, attemptId, maxMarks = 100) {
    const d = examGradeForms[attemptId] || {};
    const max = Number(maxMarks || 100);
    const marks = Number(d.marks);
    if (Number.isNaN(marks) || marks < 0 || marks > max) {
      setFormError(`Marks must be between 0 and ${max}`);
      return;
    }
    try {
      await api.exams.grade(examId, attemptId, { marks, feedback: d.feedback });
      setMsg('Exam grade saved');
      await reloadExamAttempts(examId);
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function createLecture(e) {
    e.preventDefault();
    setFormError('');
    if (!lectureForm.classBatchId) {
      setFormError('Choose a class for this lecture.');
      return;
    }
    const [schedDate, schedTime] = (lectureForm.scheduledAt || '').split('T');
    if (!schedDate || !schedTime) {
      setFormError('Pick a date and time on the calendar.');
      return;
    }
    try {
      await api.lectures.create({
        ...lectureForm,
        scheduledAt: new Date(lectureForm.scheduledAt).toISOString(),
      });
      setLectureForm({ title: '', classBatchId: classes.length === 1 ? classes[0]._id : '', scheduledAt: '', meetingLink: '' });
      const { lectures: l } = await api.lectures.list();
      setLectures(l);
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function createAssignment(e) {
    e.preventDefault();
    setFormError('');
    if (!assignmentForm.classBatchId) {
      setFormError('Choose a class for this assignment.');
      return;
    }
    const [dueDay, dueTime] = (assignmentForm.dueDate || '').split('T');
    if (!dueDay || !dueTime) {
      setFormError('Pick a due date and time on the calendar.');
      return;
    }
    try {
      await api.assignments.create({
        ...assignmentForm,
        dueDate: new Date(assignmentForm.dueDate).toISOString(),
      });
      setAssignmentForm({
        title: '',
        classBatchId: classes.length === 1 ? classes[0]._id : '',
        dueDate: '',
        description: '',
      });
      const { assignments: a } = await api.assignments.list();
      setAssignments(a);
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function joinLecture(id) {
    const { attendance } = await api.lectures.join(id);
    setActiveSession({ lectureId: id, attendanceId: attendance._id });
  }

  async function leaveLecture() {
    if (!activeSession) return;
    await api.lectures.leave(activeSession.lectureId);
    setActiveSession(null);
  }

  async function loadSubmissions(assignmentId) {
    const id = assignmentId?.toString?.() ?? String(assignmentId);
    setSubmissionsLoading(true);
    setFormError('');
    try {
      const { submissions: rows } = await api.assignments.submissions(id);
      setSubmissions(rows);
      setOpenAssignmentId(id);
      const drafts = {};
      const assignment = assignments.find((a) => idStr(a._id) === id);
      const max = assignment?.maxMarks || 100;
      rows.forEach((sub) => {
        drafts[sub._id] = {
          marks:
            sub.marks != null && sub.marks !== ''
              ? clampMarksInput(String(sub.marks), max)
              : '',
          feedback: sub.feedback ?? '',
        };
      });
      setGradeForms(drafts);
      setEditGradeId(null);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmissionsLoading(false);
    }
  }

  function toggleClass(classId) {
    const key = idStr(classId);
    setOpenClassIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleSubmissions(assignmentId, classId) {
    const id = idStr(assignmentId);
    if (openAssignmentId === id) {
      setOpenAssignmentId(null);
      setSubmissions([]);
      setEditGradeId(null);
      return;
    }
    setOpenClassIds((prev) => new Set(prev).add(idStr(classId)));
    loadSubmissions(id);
  }

  async function gradeSubmission(assignmentId, submissionId, maxMarks = 100) {
    const draft = gradeForms[submissionId];
    const max = maxMarks || 100;
    const marksStr = clampMarksInput(draft.marks, max);
    if (marksStr === '') {
      setFormError(`Enter marks from 0 to ${max}`);
      return;
    }
    try {
      await api.assignments.grade(assignmentId, submissionId, {
        marks: Number(marksStr),
        feedback: draft.feedback,
      });
      setMsg('Grade saved');
      setEditGradeId(null);
      await loadSubmissions(assignmentId);
      const { assignments: a } = await api.assignments.list();
      setAssignments(a);
      if (section === 'dashboard') {
        api.dashboard.teacher().then(setDash).catch(console.error);
      }
    } catch (err) {
      setFormError(err.message);
    }
  }

  function updateGradeField(submissionId, field, value, maxMarks = 100) {
    const nextValue =
      field === 'marks' ? clampMarksInput(value, maxMarks || 100) : value;
    setGradeForms((prev) => ({
      ...prev,
      [submissionId]: { ...prev[submissionId], [field]: nextValue },
    }));
  }

  function renderGradeForm(sub, assignment, assignmentId) {
    const max = assignment.maxMarks || 100;
    return (
      <div className="submission-grade-form">
        <label className="field-label">
          Marks (max {max})
          <input
            type="number"
            min="0"
            max={max}
            step="1"
            placeholder={`0–${max}`}
            value={gradeForms[sub._id]?.marks ?? ''}
            onChange={(e) => updateGradeField(sub._id, 'marks', e.target.value, max)}
            onBlur={(e) => updateGradeField(sub._id, 'marks', e.target.value, max)}
          />
        </label>
        <label className="field-label">
          Feedback
          <input
            placeholder="Optional feedback"
            value={gradeForms[sub._id]?.feedback ?? ''}
            onChange={(e) => updateGradeField(sub._id, 'feedback', e.target.value, max)}
          />
        </label>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => gradeSubmission(assignmentId, sub._id, max)}
        >
          Save grade
        </button>
      </div>
    );
  }

  function renderLateSubmissionCard(sub, assignment, assignmentId) {
    const max = assignment.maxMarks || 100;
    return (
      <article key={sub._id} className="submission-card submission-card-late">
        <div className="submission-card-header">
          <strong>{sub.student?.name || 'Student'}</strong>
          <span className="badge badge-late">Late</span>
          <span className="graded-score-pill auto-zero-pill">0 / {max}</span>
        </div>
        <p className="muted submission-meta">
          Submitted {new Date(sub.submittedAt).toLocaleString()} (after due date)
        </p>
        <p className="submission-late-note">
          Automatic score: <strong>0</strong> — submitted after the deadline.
        </p>
        <div className="submission-content">
          {sub.content?.trim() ? sub.content : <span className="muted">(No written answer)</span>}
        </div>
        {sub.feedback && <p className="submission-feedback-text">{sub.feedback}</p>}
        {editGradeId === sub._id ? (
          <>
            {renderGradeForm(sub, assignment, assignmentId)}
            <div className="submission-card-actions">
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setEditGradeId(null)}
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <div className="submission-card-actions">
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setEditGradeId(sub._id)}
            >
              Change grade
            </button>
          </div>
        )}
      </article>
    );
  }

  function renderSubmissionsPanel(assignment, assignmentId) {
    const { pending, late, graded } = splitSubmissions(submissions, assignment);
    const max = assignment.maxMarks || 100;

    return (
      <div className="submission-panel">
        {submissionsLoading && <p className="muted">Loading submissions…</p>}
        {!submissionsLoading && submissions.length === 0 && (
          <p className="muted">No students have submitted this assignment yet.</p>
        )}
        {!submissionsLoading && pending.length > 0 && (
          <div className="submission-section submission-section-pending">
            <h4 className="submission-section-title">
              Needs grading <span className="submission-section-count">{pending.length}</span>
            </h4>
            {pending.map((sub) => (
              <article key={sub._id} className="submission-card">
                <div className="submission-card-header">
                  <strong>{sub.student?.name || 'Student'}</strong>
                  <span className="muted">{sub.student?.email}</span>
                  <span className={`badge badge-${sub.status}`}>{sub.status}</span>
                </div>
                <p className="muted submission-meta">
                  Submitted {new Date(sub.submittedAt).toLocaleString()}
                </p>
                <div className="submission-content">
                  {sub.content?.trim() ? sub.content : <span className="muted">(No written answer)</span>}
                </div>
                {renderGradeForm(sub, assignment, assignmentId)}
              </article>
            ))}
          </div>
        )}
        {!submissionsLoading && late.length > 0 && (
          <div className="submission-section submission-section-late">
            <h4 className="submission-section-title">
              Late submissions <span className="submission-section-count">{late.length}</span>
            </h4>
            <p className="muted submission-section-hint">
              Submitted after the due date — score set to 0 automatically.
            </p>
            {late.map((sub) => renderLateSubmissionCard(sub, assignment, assignmentId))}
          </div>
        )}
        {!submissionsLoading && graded.length > 0 && (
          <div className="submission-section submission-section-graded">
            <h4 className="submission-section-title">
              Graded <span className="submission-section-count">{graded.length}</span>
            </h4>
            {graded.map((sub) => (
              <article key={sub._id} className="submission-card submission-card-graded">
                <div className="submission-card-header">
                  <strong>{sub.student?.name || 'Student'}</strong>
                  <span className="graded-score-pill">
                    {formatMarksDisplay(sub.marks, max)} / {max}
                  </span>
                </div>
                <p className="muted submission-meta">
                  Submitted {new Date(sub.submittedAt).toLocaleString()}
                </p>
                {sub.content?.trim() && (
                  <p className="submission-content-compact">{sub.content}</p>
                )}
                {sub.feedback && <p className="submission-feedback-text">{sub.feedback}</p>}
                {editGradeId === sub._id ? (
                  <>
                    {renderGradeForm(sub, assignment, assignmentId)}
                    <div className="submission-card-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => setEditGradeId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="submission-card-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => setEditGradeId(sub._id)}
                    >
                      Edit grade
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <Layout nav={nav}>
      {msg && <p className="success">{msg}</p>}
      {section === 'dashboard' && dash && (
        <>
          <header className="page-header">
            <h1>Teacher Dashboard</h1>
          </header>
          <div className="stat-grid">
            <StatCard
              icon={HiOutlineRectangleGroup}
              label="My Classes"
              value={dash.myClasses?.length ?? 0}
            />
            <StatCard
              icon={HiOutlineCalendarDays}
              label="Upcoming"
              value={dash.upcomingSessions?.length ?? 0}
            />
            <StatCard
              icon={HiOutlineClipboardDocumentList}
              label="Assignments"
              value={dash.assignments?.length ?? 0}
            />
          </div>
          <section className="panel">
            <h2>My Assigned Classes</h2>
            <ul className="list-cards">
              {dash.myClasses?.map((c) => (
                <li key={c._id}>
                  <strong>{c.name}</strong>
                  <span className="muted">{c.students?.length ?? 0} students</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>Upcoming Sessions</h2>
            <ul className="list-cards">
              {dash.upcomingSessions?.map((l) => (
                <li key={l._id}>
                  <strong>{l.title}</strong>
                  <span>{new Date(l.scheduledAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>Recent student submissions</h2>
            {dash.submittedWork?.length === 0 && (
              <p className="muted">No submissions yet. Students will appear here after they submit.</p>
            )}
            <ul className="list-cards list-cards-spaced">
              {dash.submittedWork?.map((s) => {
                const late = isLateSubmission(s, s.assignment);
                return (
                  <li key={s._id} className="list-cards-item">
                    <div className="list-cards-body">
                      <strong>{s.student?.name || 'Student'}</strong>
                      <span className="muted">
                        {s.assignment?.title || 'Assignment'} ·{' '}
                        {new Date(s.submittedAt).toLocaleString()}
                        {late && ' · Late (auto 0)'}
                      </span>
                      {s.content && <p className="submission-preview">{s.content}</p>}
                    </div>
                    <span className={`badge badge-${late ? 'late' : s.status}`}>
                      {late ? 'late' : s.status}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      {section === 'lectures' && (
        <section className="panel">
          <h2>Lectures</h2>
          {activeSession && (
            <div className="alert">
              Live session active
              <button type="button" className="btn btn-sm" onClick={leaveLecture}>
                End session (record leave)
              </button>
            </div>
          )}
          <p className="muted">
            Schedule a meeting for one of your assigned classes. Only students enrolled in that
            class will see it.
          </p>
          {classes.length === 0 && (
            <p className="error">
              You are not assigned to any class yet. Ask your school admin to assign you on the
              Classes page.
            </p>
          )}
          <form className="teacher-create-form" onSubmit={createLecture}>
            <div className="teacher-create-row">
              <label className="field-label">
                Title
                <input
                  placeholder="Lecture title"
                  value={lectureForm.title}
                  onChange={(e) => setLectureForm({ ...lectureForm, title: e.target.value })}
                  required
                />
              </label>
              <label className="field-label">
                Assign to class
                <select
                  value={lectureForm.classBatchId}
                  onChange={(e) =>
                    setLectureForm({ ...lectureForm, classBatchId: e.target.value })
                  }
                  required
                  disabled={classes.length === 0}
                >
                  <option value="">
                    {classes.length === 0 ? 'No classes available' : 'Choose a class…'}
                  </option>
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                      {(c.students?.length ?? 0) > 0
                        ? ` (${c.students.length} students)`
                        : ''}
                    </option>
                  ))}
                </select>
              </label>
              <DateTimeField
                label="Scheduled at"
                value={lectureForm.scheduledAt}
                onChange={(scheduledAt) => setLectureForm({ ...lectureForm, scheduledAt })}
                required
              />
            </div>
            <label className="field-label teacher-create-full">
              Meeting link
              <input
                type="url"
                placeholder="https://meet.example.com/..."
                value={lectureForm.meetingLink}
                onChange={(e) =>
                  setLectureForm({ ...lectureForm, meetingLink: e.target.value })
                }
              />
            </label>
            {classesError && <p className="error">{classesError}</p>}
            {formError && section === 'lectures' && <p className="error">{formError}</p>}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={classes.length === 0}
            >
              Schedule Lecture
            </button>
          </form>
          <ul className="list-cards list-cards-spaced">
            {lectures.length === 0 && !q && (
              <li className="muted">No lectures yet. Create one for an assigned class above.</li>
            )}
            {(q
              ? lectures.filter((l) =>
                  matchesQuery(`${l?.title} ${l?.classBatch?.name} ${l?.teacher?.name}`)
                )
              : lectures
            ).map((l) => (
              <li key={l._id} className="list-cards-item">
                <div className="list-cards-body">
                  <strong>{l.title}</strong>
                  <span className="muted">
                    {l.classBatch?.name} · {new Date(l.scheduledAt).toLocaleString()}
                  </span>
                </div>
                <div className="row-actions">
                  {l.meetingLink && (
                    <a href={l.meetingLink} target="_blank" rel="noreferrer" className="btn btn-sm">
                      Open link
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => joinLecture(l._id)}
                  >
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

      {section === 'assignments' && (
        <section className="panel">
          <h2>Assignments</h2>
          <p className="muted">
            Create homework for one of your assigned classes. Only students in that class can view
            and submit it.
          </p>
          {classes.length === 0 && (
            <p className="error">
              You are not assigned to any class yet. Ask your school admin to assign you on the
              Classes page.
            </p>
          )}
          <form className="teacher-create-form" onSubmit={createAssignment}>
            <div className="teacher-create-row">
              <label className="field-label">
                Title
                <input
                  placeholder="Assignment title"
                  value={assignmentForm.title}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, title: e.target.value })}
                  required
                />
              </label>
              <label className="field-label">
                Assign to class
                <select
                  value={assignmentForm.classBatchId}
                  onChange={(e) =>
                    setAssignmentForm({ ...assignmentForm, classBatchId: e.target.value })
                  }
                  required
                  disabled={classes.length === 0}
                >
                  <option value="">
                    {classes.length === 0 ? 'No classes available' : 'Choose a class…'}
                  </option>
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                      {(c.students?.length ?? 0) > 0
                        ? ` (${c.students.length} students)`
                        : ''}
                    </option>
                  ))}
                </select>
              </label>
              <DateTimeField
                label="Due date"
                value={assignmentForm.dueDate}
                onChange={(dueDate) => setAssignmentForm({ ...assignmentForm, dueDate })}
                required
              />
            </div>
            <label className="field-label teacher-create-full">
              Description
              <textarea
                placeholder="Instructions for students (optional)"
                value={assignmentForm.description}
                onChange={(e) =>
                  setAssignmentForm({ ...assignmentForm, description: e.target.value })
                }
                rows={3}
              />
            </label>
            {classesError && <p className="error">{classesError}</p>}
            {formError && section === 'assignments' && <p className="error">{formError}</p>}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={classes.length === 0}
            >
              Create Assignment
            </button>
          </form>
          <div className="class-assignment-tree">
            {assignments.length === 0 && (
              <p className="muted">No assignments yet. Create one for an assigned class above.</p>
            )}
            {groupAssignmentsByClass(assignments).map((group) => {
              const classOpen = openClassIds.has(group.classId);
              const totalSubs = group.assignments.reduce(
                (n, a) => n + (a.submissionCount ?? 0),
                0
              );
              return (
                <section key={group.classId} className="class-group-card">
                  <button
                    type="button"
                    className="class-group-header"
                    onClick={() => toggleClass(group.classId)}
                    aria-expanded={classOpen}
                  >
                    <span className="class-group-title">
                      <strong>{group.className}</strong>
                      <span className="muted">
                        {group.assignments.length} assignment
                        {group.assignments.length === 1 ? '' : 's'}
                        {totalSubs > 0 &&
                          ` · ${totalSubs} submission${totalSubs === 1 ? '' : 's'}`}
                      </span>
                    </span>
                    <span className="class-group-chevron">{classOpen ? '▼' : '▶'}</span>
                  </button>
                  {classOpen && (
                    <div className="class-group-body">
                      {(q
                        ? group.assignments.filter((a) =>
                            matchesQuery(`${a?.title} ${a?.classBatch?.name} ${a?.teacher?.name}`)
                          )
                        : group.assignments
                      ).map((a) => {
                        const assignmentId = idStr(a._id);
                        const isOpen = openAssignmentId === assignmentId;
                        return (
                          <div key={assignmentId} className="assignment-block">
                            <div className="assignment-block-header">
                              <div className="list-cards-body">
                                <strong>{a.title}</strong>
                                <span className="muted">
                                  Due {new Date(a.dueDate).toLocaleString()}
                                  {(a.submissionCount ?? 0) > 0 &&
                                    ` · ${a.submissionCount} submitted`}
                                </span>
                              </div>
                              <button
                                type="button"
                                className={`btn btn-sm ${isOpen ? 'btn-outline' : 'btn-primary'}`}
                                onClick={() =>
                                  toggleSubmissions(assignmentId, group.classId)
                                }
                              >
                                {isOpen ? 'Hide' : 'Submissions'}
                              </button>
                            </div>
                            {isOpen && renderSubmissionsPanel(a, assignmentId)}
                          </div>
                        );
                      })}
                      {q &&
                        group.assignments.filter((a) =>
                          matchesQuery(`${a?.title} ${a?.classBatch?.name} ${a?.teacher?.name}`)
                        ).length === 0 && <p className="muted">No assignments found.</p>}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </section>
      )}

      {section === 'exams' && (
        <section className="panel">
          <h2>Exams</h2>
          <p className="muted">
            Create an exam with 1–2 unlock times. Students see a timer after starting. Late
            submissions default to 0 and you can override.
          </p>
          {classes.length === 0 && (
            <p className="error">
              You are not assigned to any class yet. Ask your school admin to assign you on the
              Classes page.
            </p>
          )}

          <section className="panel" style={{ background: 'transparent', border: 'none', padding: 0 }}>
            <h3 style={{ marginTop: 0 }}>Create exam</h3>
            {formError && <p className="error">{formError}</p>}
            <form className="teacher-create-form" onSubmit={createExam}>
              <div className="teacher-create-row">
                <label className="field-label">
                  Title
                  <input
                    placeholder="Exam title"
                    value={examForm.title}
                    onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                    required
                  />
                </label>
                <label className="field-label">
                  Class
                  <select
                    value={examForm.classBatchId}
                    onChange={(e) => setExamForm({ ...examForm, classBatchId: e.target.value })}
                    required
                    disabled={classes.length === 0}
                  >
                    <option value="">{classes.length ? 'Choose a class…' : 'No classes'}</option>
                    {classes.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field-label">
                  Duration (minutes)
                  <input
                    type="number"
                    min="1"
                    max="600"
                    value={examForm.durationMinutes}
                    onChange={(e) =>
                      setExamForm({ ...examForm, durationMinutes: Number(e.target.value) })
                    }
                    required
                  />
                </label>
              </div>

              <div className="teacher-create-row">
                <DateTimeField
                  label="Unlock time 1"
                  value={examForm.unlock1}
                  onChange={(unlock1) => setExamForm({ ...examForm, unlock1 })}
                  required
                />
                <DateTimeField
                  label="Unlock time 2 (optional)"
                  value={examForm.unlock2}
                  onChange={(unlock2) => setExamForm({ ...examForm, unlock2 })}
                />
                <label className="field-label">
                  Max marks
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    value={examForm.maxMarks}
                    onChange={(e) =>
                      setExamForm({ ...examForm, maxMarks: Number(e.target.value) })
                    }
                  />
                </label>
              </div>

              <div className="teacher-create-full" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <h4 style={{ margin: 0 }}>Questions</h4>
                {(examQuestions || []).map((q, idx) => (
                  <div key={idx} className="exam-question-block">
                    <div className="exam-question-row">
                      <label className="field-label">
                        Type
                        <select
                          value={q.type}
                          onChange={(e) => {
                            const type = e.target.value;
                            setExamQuestions((prev) =>
                              prev.map((x, i) => {
                                if (i !== idx) return x;
                                if (type === 'choice') {
                                  return x.type === 'choice'
                                    ? { ...x, type }
                                    : {
                                        type: 'choice',
                                        prompt: x.prompt,
                                        options: ['', ''],
                                        correctOptionIndex: 0,
                                        marks:
                                          x.marks ??
                                          defaultQuestionMarks(examForm.maxMarks, examQuestions.length),
                                      };
                                }
                                const { options, correctOptionIndex, ...rest } = x;
                                return { ...rest, type };
                              })
                            );
                          }}
                        >
                          <option value="text">Text answer</option>
                          <option value="photo">Photo upload</option>
                          <option value="choice">Multiple choice</option>
                        </select>
                      </label>
                      <label className="field-label" style={{ flex: 1 }}>
                        Prompt
                        <input
                          placeholder="Question prompt"
                          value={q.prompt}
                          onChange={(e) =>
                            setExamQuestions((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, prompt: e.target.value } : x
                              )
                            )
                          }
                        />
                      </label>
                      <label className="field-label">
                        Points
                        <input
                          type="number"
                          min="0"
                          max="1000"
                          placeholder={String(defaultQuestionMarks(examForm.maxMarks, examQuestions.length))}
                          value={q.marks ?? ''}
                          onChange={(e) =>
                            setExamQuestions((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      marks: e.target.value === '' ? '' : Number(e.target.value),
                                    }
                                  : x
                              )
                            )
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() =>
                          setExamQuestions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        disabled={examQuestions.length <= 1}
                      >
                        Remove
                      </button>
                    </div>
                    {q.type === 'choice' && (
                      <div className="exam-choice-options">
                        <span className="field-label" style={{ margin: 0 }}>
                          Options (mark the correct answer)
                        </span>
                        {(q.options || ['', '']).map((opt, optIdx) => (
                          <div key={optIdx} className="exam-choice-option-row">
                            <label className="exam-choice-correct">
                              <input
                                type="radio"
                                name={`correct-${idx}`}
                                checked={Number(q.correctOptionIndex ?? 0) === optIdx}
                                onChange={() =>
                                  setExamQuestions((prev) =>
                                    prev.map((x, i) =>
                                      i === idx ? { ...x, correctOptionIndex: optIdx } : x
                                    )
                                  )
                                }
                              />
                              <span className="muted">Correct</span>
                            </label>
                            <input
                              placeholder={`Option ${optIdx + 1}`}
                              value={opt}
                              onChange={(e) =>
                                setExamQuestions((prev) =>
                                  prev.map((x, i) => {
                                    if (i !== idx) return x;
                                    const options = [...(x.options || ['', ''])];
                                    options[optIdx] = e.target.value;
                                    return { ...x, options };
                                  })
                                )
                              }
                            />
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() =>
                                setExamQuestions((prev) =>
                                  prev.map((x, i) => {
                                    if (i !== idx) return x;
                                    const options = (x.options || []).filter((_, oi) => oi !== optIdx);
                                    let correctOptionIndex = Number(x.correctOptionIndex ?? 0);
                                    if (correctOptionIndex === optIdx) correctOptionIndex = 0;
                                    else if (correctOptionIndex > optIdx) correctOptionIndex -= 1;
                                    return {
                                      ...x,
                                      options: options.length >= 2 ? options : ['', ''],
                                      correctOptionIndex,
                                    };
                                  })
                                )
                              }
                              disabled={(q.options || []).length <= 2}
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            setExamQuestions((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, options: [...(x.options || []), ''] }
                                  : x
                              )
                            )
                          }
                        >
                          Add option
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setExamQuestions((prev) => [...prev, { type: 'text', prompt: '' }])}
                  >
                    Add text question
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setExamQuestions((prev) => [...prev, { type: 'photo', prompt: '' }])}
                  >
                    Add photo question
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setExamQuestions((prev) => [
                        ...prev,
                        emptyChoiceQuestion(defaultQuestionMarks(examForm.maxMarks, prev.length + 1)),
                      ])
                    }
                  >
                    Add multiple choice
                  </button>
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={classes.length === 0}>
                Create Exam
              </button>
            </form>
          </section>

          <section className="panel" style={{ background: 'transparent', border: 'none', padding: 0 }}>
            <h3 style={{ marginTop: '1.25rem' }}>My exams</h3>
            {exams.length === 0 && !q && <p className="muted">No exams yet.</p>}
            <div className="class-assignment-tree">
              {(q
                ? exams.filter((ex) =>
                    matchesQuery(`${ex?.title} ${ex?.classBatch?.name} ${ex?.teacher?.name}`)
                  )
                : exams
              ).map((ex) => {
                const exId = idStr(ex._id);
                const open = openExamId === exId;
                const examForAttempts =
                  open && openExamDetail && idStr(openExamDetail._id) === exId ? openExamDetail : ex;
                return (
                  <div key={exId} className="assignment-block">
                    <div className="assignment-block-header">
                      <div className="list-cards-body">
                        <strong>{ex.title}</strong>
                        <span className="muted">
                          {ex.classBatch?.name || 'Class'} · {ex.durationMinutes} min · max{' '}
                          {ex.maxMarks ?? 100}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`btn btn-sm ${open ? 'btn-outline' : 'btn-primary'}`}
                        onClick={() => toggleExamAttempts(exId)}
                      >
                        {open ? 'Hide' : 'Attempts'}
                      </button>
                    </div>

                    {open && (
                      <div className="submission-panel">
                        {examLoading && <p className="muted">Loading attempts…</p>}
                        {!examLoading && examAttempts.length === 0 && (
                          <p className="muted">No submissions yet.</p>
                        )}
                        {!examLoading &&
                          examAttempts.map((a) => (
                            <article key={a._id} className="submission-card">
                              <div className="submission-card-header">
                                <strong>{a.student?.name || 'Student'}</strong>
                                <span className="muted">{a.student?.email}</span>
                                <span className={`badge badge-${a.status === 'graded' ? 'graded' : a.status}`}>
                                  {a.status}
                                </span>
                              </div>
                              <p className="muted submission-meta">
                                Started {new Date(a.startedAt).toLocaleString()} · Due{' '}
                                {new Date(a.dueAt).toLocaleString()}
                                {a.submittedAt ? ` · Submitted ${new Date(a.submittedAt).toLocaleString()}` : ''}
                              </p>
                              <div className="submission-content">
                                {(a.answers || []).length === 0 && <span className="muted">(No answers)</span>}
                                {(a.answers || []).map((ans, idx) => {
                                  const question = (examForAttempts.questions || []).find(
                                    (qq) => String(qq._id) === String(ans.questionId)
                                  );
                                  const qMarks = question?.marks;
                                  const earned =
                                    ans.type === 'choice' &&
                                    question?.correctOptionIndex != null &&
                                    ans.selectedOptionIndex === question.correctOptionIndex
                                      ? qMarks ?? '—'
                                      : ans.type === 'choice'
                                        ? 0
                                        : null;
                                  return (
                                    <div key={idx} style={{ marginBottom: '0.5rem' }}>
                                      <div className="muted" style={{ fontSize: '0.85rem' }}>
                                        Q{idx + 1} · {ans.type}
                                        {question?.prompt ? ` · ${question.prompt}` : ''}
                                        {qMarks != null ? ` · ${qMarks} pts` : ''}
                                        {earned !== null ? ` · scored ${earned}` : ''}
                                      </div>
                                      {ans.type === 'photo' && ans.photoUrl ? (
                                        <a href={ans.photoUrl} target="_blank" rel="noreferrer">
                                          Open photo
                                        </a>
                                      ) : ans.type === 'choice' ? (
                                        <div>
                                          {ans.selectedOptionIndex != null &&
                                          question?.options?.[ans.selectedOptionIndex] != null ? (
                                            <>
                                              {question.options[ans.selectedOptionIndex]}
                                              {question.correctOptionIndex != null &&
                                                (ans.selectedOptionIndex === question.correctOptionIndex ? (
                                                  <span className="success" style={{ marginLeft: '0.5rem' }}>
                                                    ✓ Correct
                                                  </span>
                                                ) : (
                                                  <span className="error" style={{ marginLeft: '0.5rem' }}>
                                                    ✗ Wrong (correct:{' '}
                                                    {question.options[question.correctOptionIndex]})
                                                  </span>
                                                ))}
                                            </>
                                          ) : (
                                            <span className="muted">(no choice selected)</span>
                                          )}
                                        </div>
                                      ) : (
                                        <div>{ans.text || <span className="muted">(empty)</span>}</div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>

                              <div className="submission-grade-form">
                                <label className="field-label">
                                  Marks (max {ex.maxMarks ?? 100})
                                  <input
                                    type="number"
                                    min="0"
                                    max={ex.maxMarks ?? 100}
                                    value={examGradeForms[a._id]?.marks ?? 0}
                                    onChange={(e) =>
                                      setExamGradeForms((prev) => ({
                                        ...prev,
                                        [a._id]: {
                                          ...prev[a._id],
                                          marks: e.target.value,
                                        },
                                      }))
                                    }
                                  />
                                </label>
                                <label className="field-label">
                                  Feedback
                                  <input
                                    placeholder="Optional feedback"
                                    value={examGradeForms[a._id]?.feedback ?? ''}
                                    onChange={(e) =>
                                      setExamGradeForms((prev) => ({
                                        ...prev,
                                        [a._id]: {
                                          ...prev[a._id],
                                          feedback: e.target.value,
                                        },
                                      }))
                                    }
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-primary"
                                  onClick={() => gradeExamAttempt(exId, a._id, ex.maxMarks ?? 100)}
                                >
                                  Save grade
                                </button>
                              </div>
                            </article>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {q &&
                exams.filter((ex) =>
                  matchesQuery(`${ex?.title} ${ex?.classBatch?.name} ${ex?.teacher?.name}`)
                ).length === 0 && <p className="muted">No exams found.</p>}
            </div>
          </section>
        </section>
      )}
    </Layout>
  );
}

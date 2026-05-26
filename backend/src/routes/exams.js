const express = require('express');
const { body, validationResult } = require('express-validator');
const Exam = require('../models/Exam');
const ExamAttempt = require('../models/ExamAttempt');
const ClassBatch = require('../models/ClassBatch');
const Notification = require('../models/Notification');
const { authenticate, authorize } = require('../middleware/auth');
const {
  getSchoolId,
  getTeacherClassIds,
  getStudentClassIds,
  teacherTeachesClass,
  studentEnrolledInClass,
  getEnrolledStudentIds,
} = require('../utils/classMappings');

const router = express.Router();

router.use(authenticate);

function isWithinAnyWindow(exam, now = new Date()) {
  if (!exam?.windows?.length) return true;
  return exam.windows.some((w) => now >= new Date(w.startAt) && now <= new Date(w.endAt));
}

router.get('/', async (req, res) => {
  const schoolId = getSchoolId(req.user);
  const filter = { school: schoolId };

  if (req.user.role === 'teacher') {
    const classIds = await getTeacherClassIds(req.user._id);
    filter.teacher = req.user._id;
    filter.classBatch = { $in: classIds.length ? classIds : [null] };
  }

  if (req.user.role === 'student') {
    const classIds = await getStudentClassIds(req.user._id);
    filter.classBatch = { $in: classIds.length ? classIds : [null] };
    filter.status = 'active';
  }

  const exams = await Exam.find(filter)
    .populate('teacher', 'name email')
    .populate('classBatch', 'name')
    .sort({ createdAt: -1 });

  res.json({ exams });
});

router.post(
  '/',
  authorize('teacher'),
  [
    body('title').trim().notEmpty(),
    body('classBatchId').notEmpty(),
    body('durationMinutes').isInt({ min: 1, max: 600 }),
    body('maxMarks').optional().isInt({ min: 1, max: 1000 }),
    body('windows').isArray({ min: 1 }).withMessage('Provide at least one unlock window'),
    body('windows.*.startAt').isISO8601(),
    body('windows.*.endAt').isISO8601(),
    body('questions').isArray({ min: 1 }).withMessage('Provide at least one question'),
    body('questions.*.type').isIn(['text', 'photo']),
    body('questions.*.prompt').trim().notEmpty(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { title, description, classBatchId, durationMinutes, windows, questions, maxMarks } =
      req.body;

    const teaches = await teacherTeachesClass(req.user._id, classBatchId);
    if (!teaches) return res.status(403).json({ message: 'You are not assigned to this class' });

    const classBatch = await ClassBatch.findOne({ _id: classBatchId, school: getSchoolId(req.user) });
    if (!classBatch) return res.status(400).json({ message: 'Invalid class' });

    const normalizedWindows = (windows || [])
      .map((w) => ({ startAt: new Date(w.startAt), endAt: new Date(w.endAt) }))
      .slice(0, 2);

    const exam = await Exam.create({
      title,
      description,
      school: getSchoolId(req.user),
      classBatch: classBatch._id,
      teacher: req.user._id,
      durationMinutes: Number(durationMinutes),
      maxMarks: maxMarks ? Number(maxMarks) : 100,
      windows: normalizedWindows,
      questions: (questions || []).map((q) => ({
        type: q.type,
        prompt: q.prompt,
        required: q.required !== false,
      })),
      status: 'active',
    });

    const studentIds = await getEnrolledStudentIds(classBatchId);
    for (const studentId of studentIds) {
      await Notification.create({
        school: getSchoolId(req.user),
        recipient: studentId,
        title: 'New exam available',
        message: `${title} (${classBatch.name})`,
        type: 'system',
        meta: { examId: exam._id, classBatchId },
      });
    }

    res.status(201).json({ exam });
  }
);

router.post('/:id/start', authorize('student'), async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam || exam.status !== 'active') return res.status(404).json({ message: 'Exam not available' });

  const enrolled = await studentEnrolledInClass(req.user._id, exam.classBatch);
  if (!enrolled) return res.status(403).json({ message: 'Not enrolled in this class' });

  if (!isWithinAnyWindow(exam, new Date())) {
    return res.status(403).json({ message: 'Exam is locked. Not within unlock time.' });
  }

  const existing = await ExamAttempt.findOne({ exam: exam._id, student: req.user._id });
  if (existing) return res.json({ attempt: existing, exam });

  const startedAt = new Date();
  const dueAt = new Date(startedAt.getTime() + exam.durationMinutes * 60 * 1000);

  const attempt = await ExamAttempt.create({
    exam: exam._id,
    student: req.user._id,
    school: exam.school,
    startedAt,
    dueAt,
    status: 'in_progress',
    marks: 0,
  });

  res.json({ attempt, exam });
});

router.get('/:id/attempt', authorize('student'), async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });

  const attempt = await ExamAttempt.findOne({ exam: exam._id, student: req.user._id });
  res.json({ attempt, exam });
});

router.post(
  '/:id/submit',
  authorize('student'),
  [body('answers').isArray()],
  async (req, res) => {
    const exam = await Exam.findById(req.params.id);
    if (!exam || exam.status !== 'active') return res.status(404).json({ message: 'Exam not available' });

    const attempt = await ExamAttempt.findOne({ exam: exam._id, student: req.user._id });
    if (!attempt) return res.status(400).json({ message: 'Start the exam first' });
    if (attempt.submittedAt) {
      return res.status(400).json({ message: 'You already submitted this exam' });
    }

    const submittedAt = new Date();
    const late = submittedAt > new Date(attempt.dueAt);

    const answers = (req.body.answers || []).map((a) => ({
      questionId: a.questionId,
      type: a.type,
      text: a.text,
      photoUrl: a.photoUrl,
    }));

    attempt.answers = answers;
    attempt.submittedAt = submittedAt;
    attempt.marks = late ? 0 : 0; // default 0, teacher can change
    attempt.feedback = late ? 'Late submission — default 0 marks' : attempt.feedback;
    attempt.status = late ? 'late' : 'submitted';
    await attempt.save();

    await Notification.create({
      school: exam.school,
      recipient: exam.teacher,
      title: late ? 'Late exam submission' : 'Exam submitted',
      message: `${req.user.name || 'A student'} submitted "${exam.title}"`,
      type: 'system',
      meta: { examId: exam._id, attemptId: attempt._id, late },
    });

    res.json({ attempt });
  }
);

router.get('/:id/attempts', authorize('teacher'), async (req, res) => {
  const exam = await Exam.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!exam) return res.status(404).json({ message: 'Exam not found' });

  const attempts = await ExamAttempt.find({ exam: exam._id })
    .populate('student', 'name email')
    .sort({ submittedAt: -1 });

  res.json({ exam, attempts });
});

router.patch(
  '/:id/attempts/:attemptId/grade',
  authorize('teacher'),
  [body('marks').optional().isNumeric(), body('feedback').optional().isString()],
  async (req, res) => {
    const exam = await Exam.findOne({ _id: req.params.id, teacher: req.user._id });
    if (!exam) return res.status(404).json({ message: 'Exam not found' });

    const attempt = await ExamAttempt.findOne({ _id: req.params.attemptId, exam: exam._id });
    if (!attempt) return res.status(404).json({ message: 'Attempt not found' });

    const max = exam.maxMarks || 100;
    if (req.body.marks !== undefined) {
      const n = Number(req.body.marks);
      if (Number.isNaN(n) || n < 0 || n > max) {
        return res.status(400).json({ message: `Marks must be between 0 and ${max}` });
      }
      attempt.marks = Math.round(n);
      attempt.status = 'graded';
    }
    if (req.body.feedback !== undefined) attempt.feedback = req.body.feedback;
    await attempt.save();

    await Notification.create({
      school: exam.school,
      recipient: attempt.student,
      title: 'Exam graded',
      message: `${exam.title}: ${attempt.marks ?? 0} marks`,
      type: 'system',
      meta: { examId: exam._id, attemptId: attempt._id },
    });

    res.json({ attempt });
  }
);

module.exports = router;


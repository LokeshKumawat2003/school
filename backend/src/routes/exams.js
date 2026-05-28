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

function normalizeQuestion(q, defaultMarks) {
  const base = {
    type: q.type,
    prompt: q.prompt,
    required: q.required !== false,
  };
  if (q.marks !== undefined && q.marks !== null && q.marks !== '') {
    const m = Number(q.marks);
    if (!Number.isNaN(m) && m >= 0) base.marks = Math.round(m);
  } else if (defaultMarks != null) {
    base.marks = defaultMarks;
  }
  if (q.type === 'choice') {
    const options = (q.options || []).map((o) => String(o).trim()).filter(Boolean);
    base.options = options;
    if (q.correctOptionIndex !== undefined && q.correctOptionIndex !== null && q.correctOptionIndex !== '') {
      base.correctOptionIndex = Number(q.correctOptionIndex);
    }
  }
  return base;
}

function getQuestionMarks(question, exam) {
  if (question.marks != null && question.marks >= 0) return question.marks;
  const n = (exam.questions || []).length;
  return n ? Math.round((exam.maxMarks || 100) / n) : 0;
}

function isChoiceAutoGradable(q) {
  return (
    q.type === 'choice' &&
    q.correctOptionIndex !== undefined &&
    q.correctOptionIndex !== null &&
    !Number.isNaN(Number(q.correctOptionIndex))
  );
}

function computeAutoMarks(exam, answers) {
  let total = 0;
  for (const q of exam.questions || []) {
    if (!isChoiceAutoGradable(q)) continue;
    const ans = answers.find((a) => String(a.questionId) === String(q._id));
    if (ans?.selectedOptionIndex === undefined || ans?.selectedOptionIndex === null) continue;
    if (Number(ans.selectedOptionIndex) === Number(q.correctOptionIndex)) {
      total += getQuestionMarks(q, exam);
    }
  }
  return total;
}

function examNeedsManualGrading(exam) {
  return (exam.questions || []).some((q) => !isChoiceAutoGradable(q));
}

function validateChoiceQuestions(questions) {
  const errors = [];
  (questions || []).forEach((q, i) => {
    if (q.type !== 'choice') return;
    const options = (q.options || []).map((o) => String(o).trim()).filter(Boolean);
    if (options.length < 2) {
      errors.push({ msg: `Question ${i + 1}: provide at least 2 options`, path: `questions[${i}].options` });
    }
    if (
      q.correctOptionIndex !== undefined &&
      q.correctOptionIndex !== null &&
      q.correctOptionIndex !== '' &&
      (Number(q.correctOptionIndex) < 0 || Number(q.correctOptionIndex) >= options.length)
    ) {
      errors.push({ msg: `Question ${i + 1}: correct option is invalid`, path: `questions[${i}].correctOptionIndex` });
    }
  });
  return errors;
}

function examForStudent(exam) {
  const obj = exam.toObject ? exam.toObject() : { ...exam };
  obj.questions = (obj.questions || []).map((q) => {
    const plain = q.toObject ? q.toObject() : { ...q };
    const { correctOptionIndex, ...rest } = plain;
    return rest;
  });
  return obj;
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

  const payload =
    req.user.role === 'student' ? exams.map((ex) => examForStudent(ex)) : exams;
  res.json({ exams: payload });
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
    body('questions.*.type').isIn(['text', 'photo', 'choice']),
    body('questions.*.prompt').trim().notEmpty(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { title, description, classBatchId, durationMinutes, windows, questions, maxMarks } =
      req.body;

    const choiceErrors = validateChoiceQuestions(questions);
    if (choiceErrors.length) return res.status(400).json({ errors: choiceErrors });

    const teaches = await teacherTeachesClass(req.user._id, classBatchId);
    if (!teaches) return res.status(403).json({ message: 'You are not assigned to this class' });

    const classBatch = await ClassBatch.findOne({ _id: classBatchId, school: getSchoolId(req.user) });
    if (!classBatch) return res.status(400).json({ message: 'Invalid class' });

    const normalizedWindows = (windows || [])
      .map((w) => ({ startAt: new Date(w.startAt), endAt: new Date(w.endAt) }))
      .slice(0, 2);

    const max = maxMarks ? Number(maxMarks) : 100;
    const qCount = (questions || []).length;
    const defaultPerQuestion = qCount ? Math.round(max / qCount) : 0;

    const exam = await Exam.create({
      title,
      description,
      school: getSchoolId(req.user),
      classBatch: classBatch._id,
      teacher: req.user._id,
      durationMinutes: Number(durationMinutes),
      maxMarks: max,
      windows: normalizedWindows,
      questions: (questions || []).map((q) => normalizeQuestion(q, defaultPerQuestion)),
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
  if (existing) return res.json({ attempt: existing, exam: examForStudent(exam) });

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

  res.json({ attempt, exam: examForStudent(exam) });
});

router.get('/:id/attempt', authorize('student'), async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });

  const attempt = await ExamAttempt.findOne({ exam: exam._id, student: req.user._id });
  res.json({ attempt, exam: examForStudent(exam) });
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
      selectedOptionIndex:
        a.type === 'choice' && a.selectedOptionIndex !== undefined && a.selectedOptionIndex !== null
          ? Number(a.selectedOptionIndex)
          : undefined,
    }));

    attempt.answers = answers;
    attempt.submittedAt = submittedAt;

    if (late) {
      attempt.marks = 0;
      attempt.feedback = 'Late submission — 0 marks';
      attempt.status = 'late';
    } else {
      const autoMarks = computeAutoMarks(exam, answers);
      const needsManual = examNeedsManualGrading(exam);
      attempt.marks = autoMarks;
      attempt.status = needsManual ? 'submitted' : 'graded';
      if (!needsManual && autoMarks > 0) {
        attempt.feedback = 'Auto-graded from multiple-choice answers.';
      } else if (!needsManual) {
        attempt.feedback = attempt.feedback || 'Auto-graded. No correct answers.';
      }
    }
    await attempt.save();

    await Notification.create({
      school: exam.school,
      recipient: exam.teacher,
      title: late ? 'Late exam submission' : 'Exam submitted',
      message: `${req.user.name || 'A student'} submitted "${exam.title}"${!late ? ` (${attempt.marks} marks auto-scored)` : ''}`,
      type: 'system',
      meta: { examId: exam._id, attemptId: attempt._id, late },
    });

    if (!late && attempt.status === 'graded') {
      await Notification.create({
        school: exam.school,
        recipient: req.user._id,
        title: 'Exam graded',
        message: `${exam.title}: ${attempt.marks} marks`,
        type: 'system',
        meta: { examId: exam._id, attemptId: attempt._id },
      });
    }

    res.json({ attempt, autoGraded: attempt.status === 'graded' });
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


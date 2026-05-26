const express = require('express');
const { body, validationResult } = require('express-validator');
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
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

  const sort =
    req.user.role === 'student' ? { createdAt: -1 } : { dueDate: 1 };

  const assignments = await Assignment.find(filter)
    .populate('classBatch', 'name')
    .populate('teacher', 'name email')
    .sort(sort);

  if (req.user.role === 'teacher' && assignments.length) {
    const ids = assignments.map((a) => a._id);
    const countRows = await Submission.aggregate([
      { $match: { assignment: { $in: ids } } },
      { $group: { _id: '$assignment', count: { $sum: 1 } } },
    ]);
    const countMap = Object.fromEntries(countRows.map((r) => [r._id.toString(), r.count]));
    return res.json({
      assignments: assignments.map((a) => ({
        ...a.toObject(),
        submissionCount: countMap[a._id.toString()] || 0,
      })),
    });
  }

  res.json({ assignments });
});

router.post(
  '/',
  authorize('teacher'),
  [
    body('title').trim().notEmpty(),
    body('classBatchId').notEmpty(),
    body('dueDate').isISO8601(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { title, description, instructions, classBatchId, dueDate, maxMarks, subjectId } =
      req.body;

    if (!classBatchId) {
      return res.status(400).json({ message: 'Class is required for every assignment' });
    }

    const teaches = await teacherTeachesClass(req.user._id, classBatchId);
    if (!teaches) {
      return res.status(403).json({ message: 'You are not assigned to this class' });
    }

    const classBatch = await ClassBatch.findOne({
      _id: classBatchId,
      school: getSchoolId(req.user),
    });
    if (!classBatch) return res.status(400).json({ message: 'Invalid class' });

    const assignment = await Assignment.create({
      title,
      description,
      instructions,
      school: getSchoolId(req.user),
      classBatch: classBatch._id,
      teacher: req.user._id,
      subject: subjectId || null,
      dueDate,
      maxMarks: maxMarks || 100,
    });

    const studentIds = await getEnrolledStudentIds(classBatchId);
    for (const studentId of studentIds) {
      await Notification.create({
        school: getSchoolId(req.user),
        recipient: studentId,
        title: 'New assignment',
        message: `${title} (${classBatch.name}) due ${new Date(dueDate).toLocaleDateString()}`,
        type: 'assignment',
        meta: { assignmentId: assignment._id, classBatchId },
      });
    }

    res.status(201).json({ assignment });
  }
);

router.patch('/:id', authorize('teacher'), async (req, res) => {
  const assignment = await Assignment.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!assignment) return res.status(404).json({ message: 'Assignment not found' });
  ['title', 'description', 'instructions', 'dueDate', 'maxMarks', 'status'].forEach((f) => {
    if (req.body[f] !== undefined) assignment[f] = req.body[f];
  });
  await assignment.save();
  res.json({ assignment });
});

router.get('/my/submissions', authorize('student'), async (req, res) => {
  const submissions = await Submission.find({ student: req.user._id })
    .populate('assignment', 'title dueDate maxMarks')
    .sort({ submittedAt: -1 });
  res.json({ submissions });
});

router.get('/:id/submissions', authorize('teacher'), async (req, res) => {
  const assignment = await Assignment.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!assignment) return res.status(404).json({ message: 'Assignment not found' });
  const submissions = await Submission.find({ assignment: assignment._id })
    .populate('student', 'name email')
    .sort({ submittedAt: -1 });
  res.json({ submissions });
});

router.post(
  '/:id/submit',
  authorize('student'),
  [body('content').optional().trim()],
  async (req, res) => {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment || assignment.status === 'closed') {
      return res.status(400).json({ message: 'Assignment not available' });
    }

    const enrolled = await studentEnrolledInClass(req.user._id, assignment.classBatch);
    if (!enrolled) return res.status(403).json({ message: 'Not enrolled in this class' });

    const submittedAt = new Date();
    const isLate = submittedAt > new Date(assignment.dueDate);

    const existing = await Submission.findOne({
      assignment: assignment._id,
      student: req.user._id,
    });
    if (existing) {
      return res.status(400).json({
        message: 'You have already submitted this assignment. Each assignment allows one submission only.',
      });
    }

    const submission = await Submission.create({
      assignment: assignment._id,
      student: req.user._id,
      school: getSchoolId(req.user),
      content: req.body.content,
      fileUrl: req.body.fileUrl,
      submittedAt,
      status: isLate ? 'graded' : 'submitted',
      marks: isLate ? 0 : undefined,
      feedback: isLate ? 'Late submission — automatic 0 marks' : undefined,
    });

    const studentName = req.user.name || 'A student';
    await Notification.create({
      school: assignment.school,
      recipient: assignment.teacher,
      title: isLate ? 'Late assignment submission' : 'Assignment submitted',
      message: isLate
        ? `${studentName} submitted late for "${assignment.title}" (0 marks applied automatically)`
        : `${studentName} submitted work for "${assignment.title}"`,
      type: 'assignment',
      meta: { assignmentId: assignment._id, submissionId: submission._id, late: isLate },
    });

    res.json({ submission });
  }
);

router.patch('/:id/submissions/:submissionId/grade', authorize('teacher'), async (req, res) => {
  const assignment = await Assignment.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!assignment) return res.status(404).json({ message: 'Assignment not found' });

  const submission = await Submission.findOne({
    _id: req.params.submissionId,
    assignment: assignment._id,
  });
  if (!submission) return res.status(404).json({ message: 'Submission not found' });

  const { marks, feedback } = req.body;
  const maxMarks = assignment.maxMarks ?? 100;
  if (marks !== undefined) {
    const n = Number(marks);
    if (Number.isNaN(n) || n < 0 || n > maxMarks) {
      return res.status(400).json({ message: `Marks must be between 0 and ${maxMarks}` });
    }
    submission.marks = n;
  }
  if (feedback !== undefined) submission.feedback = feedback;
  submission.status = 'graded';
  await submission.save();

  await Notification.create({
    school: getSchoolId(req.user),
    recipient: submission.student,
    title: 'Assignment graded',
    message: `${assignment.title}: ${marks ?? '—'} marks`,
    type: 'assignment',
  });

  res.json({ submission });
});

module.exports = router;

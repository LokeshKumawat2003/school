const express = require('express');
const { body, validationResult } = require('express-validator');
const Lecture = require('../models/Lecture');
const ClassBatch = require('../models/ClassBatch');
const Attendance = require('../models/Attendance');
const Notification = require('../models/Notification');
const { authenticate, authorize } = require('../middleware/auth');
const { computeAttendanceStatus, computeDurationMinutes } = require('../utils/attendanceHelper');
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
    filter.status = { $ne: 'cancelled' };
  }

  const lectures = await Lecture.find(filter)
    .populate('teacher', 'name email')
    .populate('classBatch', 'name')
    .populate('subject', 'name code')
    .sort({ scheduledAt: -1 });
  res.json({ lectures });
});

router.post(
  '/',
  authorize('teacher'),
  [
    body('title').trim().notEmpty(),
    body('classBatchId').notEmpty(),
    body('scheduledAt').isISO8601(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { title, description, classBatchId, scheduledAt, endsAt, meetingLink, subjectId } =
      req.body;

    if (!classBatchId) {
      return res.status(400).json({ message: 'Class is required for every lecture' });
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

    const lecture = await Lecture.create({
      title,
      description,
      school: getSchoolId(req.user),
      classBatch: classBatch._id,
      teacher: req.user._id,
      subject: subjectId || null,
      scheduledAt,
      endsAt,
      meetingLink,
      status: 'scheduled',
    });

    const studentIds = await getEnrolledStudentIds(classBatchId);
    for (const studentId of studentIds) {
      await Notification.create({
        school: getSchoolId(req.user),
        recipient: studentId,
        title: 'New lecture scheduled',
        message: `${title} (${classBatch.name}) on ${new Date(scheduledAt).toLocaleString()}`,
        type: 'lecture',
        meta: { lectureId: lecture._id, classBatchId },
      });
    }

    res.status(201).json({
      lecture: await Lecture.findById(lecture._id)
        .populate('classBatch', 'name')
        .populate('subject', 'name'),
    });
  }
);

router.patch('/:id', authorize('teacher'), async (req, res) => {
  const lecture = await Lecture.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!lecture) return res.status(404).json({ message: 'Lecture not found' });

  const fields = ['title', 'description', 'scheduledAt', 'endsAt', 'meetingLink', 'status', 'subject'];
  fields.forEach((f) => {
    if (req.body[f] !== undefined) lecture[f] = req.body[f];
  });
  if (req.body.subjectId !== undefined) lecture.subject = req.body.subjectId || null;
  await lecture.save();
  res.json({ lecture });
});

router.delete('/:id', authorize('teacher'), async (req, res) => {
  const lecture = await Lecture.findOneAndUpdate(
    { _id: req.params.id, teacher: req.user._id },
    { status: 'cancelled' },
    { new: true }
  );
  if (!lecture) return res.status(404).json({ message: 'Lecture not found' });
  res.json({ lecture });
});

router.post('/:id/join', async (req, res) => {
  const lecture = await Lecture.findById(req.params.id);
  if (!lecture) return res.status(404).json({ message: 'Lecture not found' });

  const allowed =
    req.user.role === 'teacher'
      ? lecture.teacher.toString() === req.user._id.toString()
      : req.user.role === 'student' &&
        (await studentEnrolledInClass(req.user._id, lecture.classBatch));

  if (!allowed) return res.status(403).json({ message: 'Not allowed to join this lecture' });

  const userRole = req.user.role === 'teacher' ? 'teacher' : 'student';
  let record = await Attendance.findOne({
    lecture: lecture._id,
    user: req.user._id,
    leaveTime: null,
  });

  const joinTime = new Date();
  if (!record) {
    record = await Attendance.create({
      school: lecture.school,
      lecture: lecture._id,
      user: req.user._id,
      userRole,
      joinTime,
      status: computeAttendanceStatus(lecture, joinTime),
    });
  }

  if (lecture.status === 'scheduled') {
    lecture.status = 'live';
    await lecture.save();
  }

  res.json({ attendance: record, lecture });
});

router.post('/:id/leave', async (req, res) => {
  const record = await Attendance.findOne({
    lecture: req.params.id,
    user: req.user._id,
    leaveTime: null,
  });
  if (!record) return res.status(404).json({ message: 'No active session found' });

  record.leaveTime = new Date();
  record.durationMinutes = computeDurationMinutes(record.joinTime, record.leaveTime);
  await record.save();

  const active = await Attendance.countDocuments({ lecture: req.params.id, leaveTime: null });
  if (active === 0) {
    await Lecture.findByIdAndUpdate(req.params.id, { status: 'completed' });
  }

  res.json({ attendance: record });
});

module.exports = router;

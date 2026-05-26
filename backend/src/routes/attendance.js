const express = require('express');
const Attendance = require('../models/Attendance');
const Lecture = require('../models/Lecture');
const { authenticate, authorize, requireSchool } = require('../middleware/auth');
const { computeDurationMinutes } = require('../utils/attendanceHelper');

const router = express.Router();

router.use(authenticate);

router.get('/', async (req, res) => {
  const { lectureId, userId, from, to } = req.query;
  const filter = {};

  if (req.user.role === 'super_admin') {
    return res.status(400).json({ message: 'Specify school context via school admin' });
  }

  filter.school = req.user.school;

  if (req.user.role === 'teacher') {
    const lectures = await Lecture.find({ teacher: req.user._id }).select('_id');
    filter.lecture = { $in: lectures.map((l) => l._id) };
  }
  if (req.user.role === 'student') {
    filter.user = req.user._id;
  }

  if (lectureId) filter.lecture = lectureId;
  if (userId && ['school_admin', 'teacher'].includes(req.user.role)) filter.user = userId;
  if (from || to) {
    filter.joinTime = {};
    if (from) filter.joinTime.$gte = new Date(from);
    if (to) filter.joinTime.$lte = new Date(to);
  }

  const records = await Attendance.find(filter)
    .populate('user', 'name email role')
    .populate('lecture', 'title scheduledAt')
    .sort({ joinTime: -1 })
    .limit(200);

  res.json({ records });
});

router.patch('/:id', authorize('school_admin'), requireSchool, async (req, res) => {
  const record = await Attendance.findOne({ _id: req.params.id, school: req.user.school });
  if (!record) return res.status(404).json({ message: 'Record not found' });

  const { status, joinTime, leaveTime, notes } = req.body;
  if (status && ['present', 'late', 'absent'].includes(status)) record.status = status;
  if (joinTime) record.joinTime = new Date(joinTime);
  if (leaveTime) record.leaveTime = new Date(leaveTime);
  if (notes !== undefined) record.notes = notes;
  if (record.joinTime && record.leaveTime) {
    record.durationMinutes = computeDurationMinutes(record.joinTime, record.leaveTime);
  }
  await record.save();

  res.json({ record });
});

router.delete('/:id', authorize('school_admin'), requireSchool, async (req, res) => {
  const result = await Attendance.deleteOne({ _id: req.params.id, school: req.user.school });
  if (!result.deletedCount) return res.status(404).json({ message: 'Record not found' });
  res.json({ message: 'Attendance record deleted' });
});

module.exports = router;

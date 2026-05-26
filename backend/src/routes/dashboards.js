const express = require('express');
const School = require('../models/School');
const User = require('../models/User');
const Lecture = require('../models/Lecture');
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
const Attendance = require('../models/Attendance');
const ClassBatch = require('../models/ClassBatch');
const Notification = require('../models/Notification');
const { authenticate, authorize } = require('../middleware/auth');
const {
  getSchoolId,
  getTeacherClassIds,
  getStudentClassIds,
  attachClassRoster,
} = require('../utils/classMappings');

const router = express.Router();

router.use(authenticate);

router.get('/super-admin', authorize('super_admin'), async (req, res) => {
  const [totalSchools, activeSchools, inactiveSchools, userStats] = await Promise.all([
    School.countDocuments(),
    School.countDocuments({ status: 'active' }),
    School.countDocuments({ status: 'inactive' }),
    User.aggregate([
      { $match: { role: { $in: ['school_admin', 'teacher', 'student'] } } },
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]),
  ]);

  const usersByRole = Object.fromEntries(userStats.map((s) => [s._id, s.count]));
  const recentSchools = await School.find().sort({ createdAt: -1 }).limit(5);

  res.json({
    totalSchools,
    activeSchools,
    inactiveSchools,
    totalUsers: Object.values(usersByRole).reduce((a, b) => a + b, 0),
    usersByRole,
    recentSchools,
  });
});

router.get('/school', authorize('school_admin'), async (req, res) => {
  const schoolId = getSchoolId(req.user);
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    totalTeachers,
    totalStudents,
    activeLectures,
    attendanceSummary,
    submissionCount,
    lateAbsent,
    recentNotifications,
  ] = await Promise.all([
    User.countDocuments({ school: schoolId, role: 'teacher', status: 'active' }),
    User.countDocuments({ school: schoolId, role: 'student', status: 'active' }),
    Lecture.countDocuments({ school: schoolId, status: { $in: ['scheduled', 'live'] } }),
    Attendance.aggregate([
      { $match: { school: schoolId, joinTime: { $gte: weekAgo } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Submission.countDocuments({ school: schoolId, submittedAt: { $gte: weekAgo } }),
    Attendance.countDocuments({
      school: schoolId,
      userRole: 'student',
      status: { $in: ['late', 'absent'] },
      joinTime: { $gte: weekAgo },
    }),
    Notification.find({ school: schoolId })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('recipient', 'name'),
  ]);

  const attendanceMap = Object.fromEntries(attendanceSummary.map((a) => [a._id, a.count]));

  res.json({
    totalTeachers,
    totalStudents,
    activeLectures,
    attendanceSummary: attendanceMap,
    assignmentSubmissions: submissionCount,
    lateOrAbsentStudents: lateAbsent,
    recentNotifications,
  });
});

router.get('/teacher', authorize('teacher'), async (req, res) => {
  const classIds = await getTeacherClassIds(req.user._id);
  const classFilter = { _id: { $in: classIds.length ? classIds : [null] } };

  const rawClasses = await ClassBatch.find(classFilter);
  const myClasses = await attachClassRoster(rawClasses);

  const [lectures, upcoming, assignments, submissions, attendance] = await Promise.all([
    Lecture.find({ teacher: req.user._id, classBatch: { $in: classIds } })
      .populate('classBatch', 'name')
      .sort({ scheduledAt: -1 })
      .limit(10),
    Lecture.find({
      teacher: req.user._id,
      classBatch: { $in: classIds },
      scheduledAt: { $gte: new Date() },
      status: 'scheduled',
    })
      .populate('classBatch', 'name')
      .sort({ scheduledAt: 1 })
      .limit(5),
    Assignment.find({ teacher: req.user._id, classBatch: { $in: classIds } }).sort({ dueDate: 1 }),
    Submission.find({ school: getSchoolId(req.user) })
      .populate({
        path: 'assignment',
        match: { teacher: req.user._id, classBatch: { $in: classIds } },
        select: 'title dueDate maxMarks',
      })
      .populate('student', 'name')
      .sort({ submittedAt: -1 })
      .limit(20),
    Attendance.find({
      lecture: {
        $in: await Lecture.find({ teacher: req.user._id, classBatch: { $in: classIds } }).distinct(
          '_id'
        ),
      },
      userRole: 'student',
    })
      .populate('user', 'name')
      .populate('lecture', 'title')
      .sort({ joinTime: -1 })
      .limit(30),
  ]);

  res.json({
    myClasses,
    myLectures: lectures,
    upcomingSessions: upcoming,
    assignments,
    submittedWork: submissions.filter((s) => s.assignment),
    studentAttendance: attendance,
  });
});

router.get('/student', authorize('student'), async (req, res) => {
  const classIds = await getStudentClassIds(req.user._id);
  const classFilter = { _id: { $in: classIds.length ? classIds : [null] } };

  const rawClasses = await ClassBatch.find(classFilter);
  const joinedClasses = await attachClassRoster(rawClasses);

  const [upcomingLectures, assignments, submissions, attendance, notices] = await Promise.all([
    Lecture.find({
      classBatch: { $in: classIds },
      scheduledAt: { $gte: new Date() },
      status: { $ne: 'cancelled' },
    })
      .populate('classBatch', 'name')
      .populate('teacher', 'name')
      .sort({ scheduledAt: 1 })
      .limit(10),
    Assignment.find({ classBatch: { $in: classIds }, status: 'active' })
      .populate('classBatch', 'name')
      .sort({ dueDate: 1 }),
    Submission.find({ student: req.user._id }).populate('assignment', 'title dueDate marks maxMarks'),
    Attendance.find({ user: req.user._id })
      .populate('lecture', 'title scheduledAt')
      .sort({ joinTime: -1 })
      .limit(20),
    Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(10),
  ]);

  res.json({
    joinedClasses,
    upcomingLectures,
    assignmentsDue: assignments.filter((a) => new Date(a.dueDate) >= new Date()),
    submittedAssignments: submissions,
    attendanceHistory: attendance,
    notices,
  });
});

module.exports = router;

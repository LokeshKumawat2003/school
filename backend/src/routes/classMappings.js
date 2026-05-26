const express = require('express');
const { body, validationResult } = require('express-validator');
const ClassBatch = require('../models/ClassBatch');
const TeacherClassAssignment = require('../models/TeacherClassAssignment');
const StudentClassEnrollment = require('../models/StudentClassEnrollment');
const { authenticate, authorize, requireSchool } = require('../middleware/auth');
const {
  getSchoolId,
  assignTeacherToClasses,
  enrollStudentInClasses,
} = require('../utils/classMappings');

const router = express.Router();

router.use(authenticate, authorize('school_admin'), requireSchool);

router.get('/teacher-assignments', async (req, res) => {
  const schoolId = getSchoolId(req.user);
  const rows = await TeacherClassAssignment.find({ school: schoolId, status: 'active' })
    .populate('teacher', 'name email')
    .populate('classBatch', 'name')
    .populate('subject', 'name code');
  res.json({ assignments: rows });
});

router.post(
  '/teacher-assignments',
  body('teacherId').notEmpty(),
  body('classBatchIds').isArray({ min: 1 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { teacherId, classBatchIds, subjectId } = req.body;
    const schoolId = getSchoolId(req.user);

    const validClasses = await ClassBatch.countDocuments({
      _id: { $in: classBatchIds },
      school: schoolId,
    });
    if (validClasses !== classBatchIds.length) {
      return res.status(400).json({ message: 'One or more classes are invalid' });
    }

    const assignments = await assignTeacherToClasses(schoolId, teacherId, classBatchIds, subjectId);
    res.status(201).json({ assignments });
  }
);

router.delete('/teacher-assignments', async (req, res) => {
  const { teacherId, classBatchId } = req.body;
  if (!teacherId || !classBatchId) {
    return res.status(400).json({ message: 'teacherId and classBatchId required' });
  }
  await TeacherClassAssignment.findOneAndUpdate(
    { teacher: teacherId, classBatch: classBatchId, school: getSchoolId(req.user) },
    { status: 'inactive' }
  );
  res.json({ message: 'Teacher unassigned from class' });
});

router.get('/student-enrollments', async (req, res) => {
  const schoolId = getSchoolId(req.user);
  const rows = await StudentClassEnrollment.find({ school: schoolId, status: 'active' })
    .populate('student', 'name email')
    .populate('classBatch', 'name')
    .populate('subject', 'name code');
  res.json({ enrollments: rows });
});

router.post(
  '/student-enrollments',
  body('studentId').notEmpty(),
  body('classBatchIds').isArray({ min: 1 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { studentId, classBatchIds, subjectId } = req.body;
    const schoolId = getSchoolId(req.user);

    const validClasses = await ClassBatch.countDocuments({
      _id: { $in: classBatchIds },
      school: schoolId,
    });
    if (validClasses !== classBatchIds.length) {
      return res.status(400).json({ message: 'One or more classes are invalid' });
    }

    const enrollments = await enrollStudentInClasses(schoolId, studentId, classBatchIds, subjectId);
    res.status(201).json({ enrollments });
  }
);

router.delete('/student-enrollments', async (req, res) => {
  const { studentId, classBatchId } = req.body;
  if (!studentId || !classBatchId) {
    return res.status(400).json({ message: 'studentId and classBatchId required' });
  }
  await StudentClassEnrollment.findOneAndUpdate(
    { student: studentId, classBatch: classBatchId, school: getSchoolId(req.user) },
    { status: 'inactive' }
  );
  res.json({ message: 'Student removed from class' });
});

module.exports = router;

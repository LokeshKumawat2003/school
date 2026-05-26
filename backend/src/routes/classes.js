const express = require('express');
const { body, validationResult } = require('express-validator');
const ClassBatch = require('../models/ClassBatch');
const { authenticate, authorize, requireSchool } = require('../middleware/auth');
const {
  getSchoolId,
  getTeacherClassIds,
  getStudentClassIds,
  attachClassRoster,
  syncClassTeachers,
  syncClassStudents,
  upgradeClassStudents,
  getStudentClassMap,
} = require('../utils/classMappings');

const router = express.Router();

router.use(authenticate);

router.get('/', async (req, res) => {
  const schoolId = getSchoolId(req.user);
  if (!schoolId && req.user.role !== 'super_admin') {
    return res.status(400).json({ message: 'Account is not linked to a school' });
  }
  if (req.user.role === 'super_admin') {
    return res.status(403).json({ message: 'Use school context' });
  }

  let classIds = null;
  if (req.user.role === 'teacher') {
    classIds = await getTeacherClassIds(req.user._id);
  }
  if (req.user.role === 'student') {
    classIds = await getStudentClassIds(req.user._id);
  }

  const filter = { school: schoolId };
  if (classIds !== null) {
    filter._id = { $in: classIds.length ? classIds : [null] };
  }

  const classes = await ClassBatch.find(filter).sort({ name: 1 });
  const withRoster = await attachClassRoster(classes);

  if (req.user.role === 'school_admin') {
    const studentClassMap = await getStudentClassMap(schoolId);
    return res.json({ classes: withRoster, studentClassMap });
  }

  res.json({ classes: withRoster });
});

router.get('/roster', authorize('school_admin'), requireSchool, async (req, res) => {
  const schoolId = getSchoolId(req.user);
  const classes = await ClassBatch.find({ school: schoolId }).sort({ name: 1 });
  const withRoster = await attachClassRoster(classes);
  const studentClassMap = await getStudentClassMap(schoolId);
  res.json({ classes: withRoster, studentClassMap });
});

router.post(
  '/',
  authorize('school_admin'),
  requireSchool,
  body('name').trim().notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { name, description } = req.body;
    const classBatch = await ClassBatch.create({
      name,
      description,
      school: getSchoolId(req.user),
    });

    const [withRoster] = await attachClassRoster([classBatch]);
    res.status(201).json({ class: withRoster });
  }
);

router.patch(
  '/:id',
  authorize('school_admin'),
  requireSchool,
  body('name').optional().trim().notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const schoolId = getSchoolId(req.user);
    const classBatch = await ClassBatch.findOne({ _id: req.params.id, school: schoolId });
    if (!classBatch) return res.status(404).json({ message: 'Class not found' });

    const { name, description } = req.body;
    if (name !== undefined) classBatch.name = name;
    if (description !== undefined) classBatch.description = description;
    await classBatch.save();

    const [updated] = await attachClassRoster([classBatch]);
    res.json({ class: updated, message: 'Class updated' });
  }
);

router.post(
  '/:id/upgrade',
  authorize('school_admin'),
  requireSchool,
  body('targetClassId').notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const schoolId = getSchoolId(req.user);
    const fromClass = await ClassBatch.findOne({ _id: req.params.id, school: schoolId });
    const toClass = await ClassBatch.findOne({ _id: req.body.targetClassId, school: schoolId });
    if (!fromClass || !toClass) return res.status(404).json({ message: 'Class not found' });

    try {
      const moved = await upgradeClassStudents(schoolId, fromClass._id, toClass._id);
      const [fromRoster, toRoster] = await attachClassRoster([fromClass, toClass]);
      res.json({
        message: `Moved ${moved} student(s) from ${fromClass.name} to ${toClass.name}`,
        fromClass: fromRoster,
        toClass: toRoster,
        moved,
      });
    } catch (err) {
      res.status(400).json({ message: err.message });
    }
  }
);

router.put(
  '/:id/teachers',
  authorize('school_admin'),
  requireSchool,
  body('teacherIds').isArray(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const schoolId = getSchoolId(req.user);
    const classBatch = await ClassBatch.findOne({ _id: req.params.id, school: schoolId });
    if (!classBatch) return res.status(404).json({ message: 'Class not found' });

    try {
      await syncClassTeachers(schoolId, classBatch._id, req.body.teacherIds || []);
      const [updated] = await attachClassRoster([classBatch]);
      res.json({ class: updated, message: 'Teachers updated for this class' });
    } catch (err) {
      res.status(400).json({ message: err.message });
    }
  }
);

router.put(
  '/:id/students',
  authorize('school_admin'),
  requireSchool,
  body('studentIds').isArray(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const schoolId = getSchoolId(req.user);
    const classBatch = await ClassBatch.findOne({ _id: req.params.id, school: schoolId });
    if (!classBatch) return res.status(404).json({ message: 'Class not found' });

    try {
      await syncClassStudents(schoolId, classBatch._id, req.body.studentIds || []);
      const [updated] = await attachClassRoster([classBatch]);
      res.json({ class: updated, message: 'Students updated for this class' });
    } catch (err) {
      res.status(400).json({ message: err.message });
    }
  }
);

module.exports = router;

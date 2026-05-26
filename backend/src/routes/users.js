const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { authenticate, authorize, requireSchool } = require('../middleware/auth');
const { enrollStudentInClasses, assignTeacherToClasses, getSchoolId } = require('../utils/classMappings');

const router = express.Router();

router.use(authenticate, authorize('school_admin'), requireSchool);

router.get('/', async (req, res) => {
  const { role, search, status } = req.query;
  const filter = { school: getSchoolId(req.user) };
  if (role) filter.role = role;
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { name: new RegExp(search, 'i') },
      { email: new RegExp(search, 'i') },
    ];
  }
  const users = await User.find(filter).select('-password').sort({ createdAt: -1 });
  res.json({ users });
});

router.post(
  '/',
  [
    body('name').trim().notEmpty(),
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 6 }),
    body('role').isIn(['teacher', 'student']),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, password, role, phone, classBatchIds } = req.body;
    const schoolId = getSchoolId(req.user);
    const exists = await User.findOne({ email });
    if (exists) return res.status(400).json({ message: 'Email already registered' });

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      password: hashed,
      role,
      school: schoolId,
      phone,
      status: 'active',
    });

    if (classBatchIds?.length) {
      if (role === 'teacher') {
        await assignTeacherToClasses(schoolId, user._id, classBatchIds);
      }
      if (role === 'student') {
        await enrollStudentInClasses(schoolId, user._id, classBatchIds);
      }
    }

    res.status(201).json({
      user: await User.findById(user._id).select('-password'),
    });
  }
);

router.patch('/:id', async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, school: getSchoolId(req.user) });
  if (!user) return res.status(404).json({ message: 'User not found' });

  const { name, phone, status } = req.body;
  if (name) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (status && ['active', 'blocked'].includes(status)) user.status = status;

  await user.save();
  res.json({ user: await User.findById(user._id).select('-password') });
});

router.delete('/:id', async (req, res) => {
  const user = await User.findOne({
    _id: req.params.id,
    school: getSchoolId(req.user),
    role: { $in: ['teacher', 'student'] },
  });
  if (!user) return res.status(404).json({ message: 'User not found' });
  user.status = 'blocked';
  await user.save();
  res.json({ message: 'User blocked' });
});

module.exports = router;

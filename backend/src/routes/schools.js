const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const School = require('../models/School');
const User = require('../models/User');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, authorize('super_admin'));

router.get('/', async (req, res) => {
  const schools = await School.find().sort({ createdAt: -1 });
  const counts = await User.aggregate([
    { $match: { school: { $ne: null }, role: { $in: ['school_admin', 'teacher', 'student'] } } },
    { $group: { _id: { school: '$school', role: '$role' }, count: { $sum: 1 } } },
  ]);

  const countMap = {};
  counts.forEach((c) => {
    const sid = c._id.school.toString();
    if (!countMap[sid]) countMap[sid] = { teachers: 0, students: 0, admins: 0 };
    if (c._id.role === 'teacher') countMap[sid].teachers = c.count;
    if (c._id.role === 'student') countMap[sid].students = c.count;
    if (c._id.role === 'school_admin') countMap[sid].admins = c.count;
  });

  res.json({
    schools: schools.map((s) => ({
      ...s.toObject(),
      stats: countMap[s._id.toString()] || { teachers: 0, students: 0, admins: 0 },
    })),
  });
});

router.post(
  '/',
  [
    body('name').trim().notEmpty(),
    body('code').trim().notEmpty(),
    body('adminName').trim().notEmpty(),
    body('adminEmail').isEmail().normalizeEmail(),
    body('adminPassword').isLength({ min: 6 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, code, contactEmail, contactPhone, address, adminName, adminEmail, adminPassword } =
      req.body;

    const existing = await School.findOne({ code: code.toUpperCase() });
    if (existing) {
      return res.status(400).json({ message: 'School code already exists' });
    }

    const emailTaken = await User.findOne({ email: adminEmail });
    if (emailTaken) {
      return res.status(400).json({ message: 'Admin email already in use' });
    }

    const school = await School.create({
      name,
      code: code.toUpperCase(),
      contactEmail,
      contactPhone,
      address,
      status: 'active',
    });

    const hashed = await bcrypt.hash(adminPassword, 10);
    const admin = await User.create({
      name: adminName,
      email: adminEmail,
      password: hashed,
      role: 'school_admin',
      school: school._id,
      status: 'active',
    });

    res.status(201).json({ school, admin: { id: admin._id, name: admin.name, email: admin.email } });
  }
);

router.patch('/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({ message: 'Status must be active or inactive' });
  }
  const school = await School.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!school) return res.status(404).json({ message: 'School not found' });
  res.json({ school });
});

router.get('/:id', async (req, res) => {
  const school = await School.findById(req.params.id);
  if (!school) return res.status(404).json({ message: 'School not found' });
  res.json({ school });
});

module.exports = router;

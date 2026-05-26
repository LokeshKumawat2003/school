const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const School = require('../models/School');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.post(
  '/login',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+password').populate('school', 'name code status');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    if (user.status === 'blocked') {
      return res.status(403).json({ message: 'Account is blocked' });
    }
    if (user.school && user.school.status === 'inactive' && user.role !== 'super_admin') {
      return res.status(403).json({ message: 'School access is disabled' });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = jwt.sign(
      { userId: user._id, role: user.role, schoolId: user.school?._id || null },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        school: user.school,
        status: user.status,
      },
    });
  }
);

router.get('/me', authenticate, async (req, res) => {
  const user = await User.findById(req.user._id)
    .select('-password')
    .populate('school', 'name code status')
    .populate('classBatch', 'name')
    .populate('assignedClasses', 'name');
  res.json({ user });
});

module.exports = router;

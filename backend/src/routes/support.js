const express = require('express');
const { body, validationResult } = require('express-validator');
const { authenticate, authorize, requireSchool } = require('../middleware/auth');
const SupportTicket = require('../models/SupportTicket');

const router = express.Router();

router.use(authenticate);

function getSchoolIdFromUser(user) {
  if (!user?.school) return null;
  return user.school._id || user.school;
}

router.post(
  '/',
  authorize('teacher', 'student', 'school_admin', 'super_admin'),
  requireSchool,
  [
    body('category').optional().isIn(['platform', 'bug', 'issue', 'question']).trim(),
    body('title').trim().notEmpty(),
    body('message').trim().notEmpty(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const schoolId = getSchoolIdFromUser(req.user);
    if (req.user.role !== 'super_admin' && !schoolId) {
      return res.status(403).json({ message: 'No school associated with account' });
    }

    const { category = 'platform', title, message } = req.body;

    const ticket = await SupportTicket.create({
      school: req.user.role === 'super_admin' ? undefined : schoolId,
      reporter: req.user._id,
      reporterRole: req.user.role,
      category,
      title,
      message,
      status: 'open',
      read: false,
    });

    res.status(201).json({ ticket });
  }
);

router.get('/', authorize('teacher', 'student', 'school_admin', 'super_admin'), async (req, res) => {
  const isSuper = req.user.role === 'super_admin';
  const unreadOnly = req.query.unreadOnly === 'true';

  const schoolId = getSchoolIdFromUser(req.user);
  const filter = isSuper
    ? {}
    : {
        school: schoolId,
        reporter: req.user._id,
      };

  if (unreadOnly) filter.read = false;

  const tickets = await SupportTicket.find(filter)
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('reporter', 'name email role');

  res.json({ tickets });
});

router.patch(
  '/:id/read',
  authorize('super_admin'),
  async (req, res) => {
    const ticket = await SupportTicket.findOneAndUpdate(
      { _id: req.params.id },
      { read: true },
      { new: true }
    );
    if (!ticket) return res.status(404).json({ message: 'Ticket not found' });
    res.json({ ticket });
  }
);

router.patch(
  '/:id/resolve',
  authorize('super_admin'),
  async (req, res) => {
    const ticket = await SupportTicket.findOneAndUpdate(
      { _id: req.params.id },
      { status: 'resolved', resolvedBy: req.user._id, resolvedAt: new Date() },
      { new: true }
    );
    if (!ticket) return res.status(404).json({ message: 'Ticket not found' });
    res.json({ ticket });
  }
);

module.exports = router;


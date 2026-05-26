const express = require('express');
const Notification = require('../models/Notification');
const { authenticate, authorize, requireSchool } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/', async (req, res) => {
  const filter = { recipient: req.user._id };
  if (req.query.unreadOnly === 'true') filter.read = false;

  const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(50);
  res.json({ notifications });
});

router.patch('/:id/read', async (req, res) => {
  const n = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { read: true },
    { new: true }
  );
  if (!n) return res.status(404).json({ message: 'Notification not found' });
  res.json({ notification: n });
});

router.post(
  '/broadcast',
  authorize('school_admin'),
  requireSchool,
  async (req, res) => {
    const { title, message, role } = req.body;
    if (!title || !message) {
      return res.status(400).json({ message: 'Title and message required' });
    }

    const userFilter = { school: req.user.school, status: 'active' };
    if (role) userFilter.role = role;

    const User = require('../models/User');
    const users = await User.find(userFilter).select('_id');
    const created = await Notification.insertMany(
      users.map((u) => ({
        school: req.user.school,
        recipient: u._id,
        title,
        message,
        type: 'notice',
      }))
    );

    res.status(201).json({ count: created.length });
  }
);

module.exports = router;

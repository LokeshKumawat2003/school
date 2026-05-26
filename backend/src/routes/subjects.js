const express = require('express');
const { body, validationResult } = require('express-validator');
const Subject = require('../models/Subject');
const { authenticate, authorize, requireSchool } = require('../middleware/auth');
const { getSchoolId } = require('../utils/classMappings');

const router = express.Router();

router.use(authenticate, authorize('school_admin'), requireSchool);

router.get('/', async (req, res) => {
  const subjects = await Subject.find({ school: getSchoolId(req.user) }).sort({ name: 1 });
  res.json({ subjects });
});

router.post(
  '/',
  [body('name').trim().notEmpty()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const subject = await Subject.create({
      name: req.body.name,
      code: req.body.code,
      description: req.body.description,
      school: getSchoolId(req.user),
    });
    res.status(201).json({ subject });
  }
);

module.exports = router;

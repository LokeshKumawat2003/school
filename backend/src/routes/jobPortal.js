const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const Company = require('../models/Company');
const JobPosting = require('../models/JobPosting');
const JobApplication = require('../models/JobApplication');
const User = require('../models/User');
const { authenticate, authorize, requireSchool } = require('../middleware/auth');
const { getSchoolId } = require('../utils/classMappings');

const router = express.Router();

router.use(authenticate);

function mustBeEligibleStudent(req, res, next) {
  if (req.user.role !== 'student') return res.status(403).json({ message: 'Access denied for this role' });
  if (!req.user.jobProfile?.eligible) {
    return res.status(403).json({ message: 'You are not eligible for the job portal yet' });
  }
  next();
}

// -------------------------
// Super Admin: Companies
// -------------------------
router.get('/companies', authorize('super_admin'), async (req, res) => {
  const companies = await Company.find().sort({ createdAt: -1 });
  res.json({ companies });
});

router.post(
  '/companies',
  authorize('super_admin'),
  [
    body('name').trim().notEmpty(),
    body('adminName').trim().notEmpty(),
    body('adminEmail').isEmail().normalizeEmail(),
    body('adminPassword').isLength({ min: 6 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { name, email, phone, website, address, status, adminName, adminEmail, adminPassword } = req.body;

    const exists = await User.findOne({ email: adminEmail });
    if (exists) return res.status(400).json({ message: 'Admin email already registered' });

    const company = await Company.create({
      name,
      email,
      phone,
      website,
      address,
      status: status && ['active', 'inactive'].includes(status) ? status : 'active',
      createdBy: req.user._id,
    });

    const hashed = await bcrypt.hash(adminPassword, 10);
    const companyUser = await User.create({
      name: adminName,
      email: adminEmail,
      password: hashed,
      role: 'company',
      company: company._id,
      status: 'active',
    });

    company.loginUser = companyUser._id;
    await company.save();

    res.status(201).json({ company });
  }
);

router.patch('/companies/:id', authorize('super_admin'), async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) return res.status(404).json({ message: 'Company not found' });

  const { name, email, phone, website, address, status, adminPassword } = req.body;
  if (name) company.name = name;
  if (email !== undefined) company.email = email;
  if (phone !== undefined) company.phone = phone;
  if (website !== undefined) company.website = website;
  if (address !== undefined) company.address = address;
  if (status && ['active', 'inactive'].includes(status)) company.status = status;

  if (company.loginUser) {
    const updates = {};
    if (email !== undefined) updates.email = email;
    if (phone !== undefined) updates.phone = phone;
    if (adminPassword) {
      if (String(adminPassword).length < 6) {
        return res.status(400).json({ message: 'Password must be at least 6 characters' });
      }
      updates.password = await bcrypt.hash(String(adminPassword), 10);
    }
    if (Object.keys(updates).length) {
      await User.updateOne({ _id: company.loginUser }, { $set: updates });
    }
  }

  await company.save();
  res.json({ company });
});

// -------------------------
// Company: Applications & jobs
// -------------------------
router.get('/company/jobs', authorize('company'), async (req, res) => {
  if (!req.user.company) return res.status(400).json({ message: 'No company linked to this account' });
  const jobs = await JobPosting.find({ company: req.user.company })
    .populate('company', 'name status')
    .sort({ createdAt: -1 })
    .limit(300);
  res.json({ jobs });
});

router.get('/company/applications', authorize('company'), async (req, res) => {
  if (!req.user.company) return res.status(400).json({ message: 'No company linked to this account' });
  const applications = await JobApplication.find({ company: req.user.company })
    .populate('job', 'title status')
    .populate('student', 'name email')
    .populate('school', 'name code')
    .sort({ createdAt: -1 })
    .limit(500);
  res.json({ applications });
});

router.patch('/company/applications/:id', authorize('company'), async (req, res) => {
  if (!req.user.company) return res.status(400).json({ message: 'No company linked to this account' });
  const application = await JobApplication.findOne({ _id: req.params.id, company: req.user.company });
  if (!application) return res.status(404).json({ message: 'Application not found' });

  const { status } = req.body;
  if (!status || !['applied', 'reviewing', 'shortlisted', 'rejected', 'hired'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status' });
  }
  application.status = status;
  await application.save();

  res.json({
    application: await JobApplication.findById(application._id)
      .populate('job', 'title status')
      .populate('student', 'name email')
      .populate('school', 'name code'),
  });
});

// -------------------------
// Super Admin: Jobs
// -------------------------
router.get('/jobs', async (req, res) => {
  // super_admin can see all; students/school_admin see only open + scoped to them
  const role = req.user.role;
  const schoolId = req.user.role === 'super_admin' ? null : getSchoolId(req.user);

  const filter = {};
  if (role === 'company') {
    if (!req.user.company) return res.status(400).json({ message: 'No company linked to this account' });
    filter.company = req.user.company;
  }
  if (role !== 'super_admin') filter.status = 'open';

  const jobs = await JobPosting.find(filter)
    .populate('company', 'name status')
    .sort({ createdAt: -1 })
    .limit(200);

  const visible = role === 'super_admin' || role === 'company'
    ? jobs
    : jobs.filter((j) => {
        if (j.schoolScope === 'all') return true;
        return (j.schools || []).some((s) => s?.toString?.() === schoolId?.toString?.());
      });

  res.json({ jobs: visible });
});

router.post(
  '/jobs',
  authorize('super_admin'),
  [body('companyId').notEmpty(), body('title').trim().notEmpty()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const {
      companyId,
      title,
      location,
      jobType,
      salary,
      description,
      requirements,
      applyBy,
      schoolScope,
      schools,
      status,
    } = req.body;

    const company = await Company.findById(companyId);
    if (!company) return res.status(400).json({ message: 'Invalid company' });
    if (company.status !== 'active') return res.status(400).json({ message: 'Company is inactive' });

    const job = await JobPosting.create({
      company: company._id,
      title,
      location,
      jobType,
      salary,
      description,
      requirements,
      applyBy: applyBy ? new Date(applyBy) : null,
      schoolScope: schoolScope === 'selected' ? 'selected' : 'all',
      schools: Array.isArray(schools) ? schools : [],
      status: status && ['open', 'closed'].includes(status) ? status : 'open',
      createdBy: req.user._id,
    });

    res.status(201).json({
      job: await JobPosting.findById(job._id).populate('company', 'name status'),
    });
  }
);

router.patch('/jobs/:id', authorize('super_admin'), async (req, res) => {
  const job = await JobPosting.findById(req.params.id);
  if (!job) return res.status(404).json({ message: 'Job not found' });

  const {
    title,
    location,
    jobType,
    salary,
    description,
    requirements,
    applyBy,
    status,
    schoolScope,
    schools,
  } = req.body;

  if (title) job.title = title;
  if (location !== undefined) job.location = location;
  if (jobType !== undefined) job.jobType = jobType;
  if (salary !== undefined) job.salary = salary;
  if (description !== undefined) job.description = description;
  if (requirements !== undefined) job.requirements = requirements;
  if (applyBy !== undefined) job.applyBy = applyBy ? new Date(applyBy) : null;
  if (status && ['open', 'closed'].includes(status)) job.status = status;
  if (schoolScope !== undefined) job.schoolScope = schoolScope === 'selected' ? 'selected' : 'all';
  if (schools !== undefined) job.schools = Array.isArray(schools) ? schools : [];

  await job.save();
  res.json({ job: await JobPosting.findById(job._id).populate('company', 'name status') });
});

// -------------------------
// School Admin: Promote/Eligibility
// -------------------------
router.get('/students', authorize('school_admin'), requireSchool, async (req, res) => {
  const schoolId = getSchoolId(req.user);
  const { eligible } = req.query;

  const filter = { school: schoolId, role: 'student' };
  if (eligible === 'true') filter['jobProfile.eligible'] = true;
  if (eligible === 'false') filter['jobProfile.eligible'] = false;

  const students = await User.find(filter)
    .select('name email status jobProfile createdAt')
    .sort({ createdAt: -1 });

  res.json({ students });
});

router.patch('/students/:id/eligibility', authorize('school_admin'), requireSchool, async (req, res) => {
  const schoolId = getSchoolId(req.user);
  const student = await User.findOne({ _id: req.params.id, school: schoolId, role: 'student' }).select(
    '-password'
  );
  if (!student) return res.status(404).json({ message: 'Student not found' });

  const { eligible } = req.body;
  const nextEligible = Boolean(eligible);

  student.jobProfile = student.jobProfile || {};
  student.jobProfile.eligible = nextEligible;
  student.jobProfile.promotedBy = nextEligible ? req.user._id : null;
  student.jobProfile.promotedAt = nextEligible ? new Date() : null;
  await student.save();

  res.json({ student });
});

// -------------------------
// Student: Apply + My applications
// -------------------------
router.post(
  '/jobs/:id/apply',
  mustBeEligibleStudent,
  [body('note').optional().isString()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const job = await JobPosting.findById(req.params.id).populate('company', 'status');
    if (!job) return res.status(404).json({ message: 'Job not found' });
    if (job.status !== 'open') return res.status(400).json({ message: 'Job is closed' });
    if (job.company?.status !== 'active') return res.status(400).json({ message: 'Company is inactive' });

    const schoolId = getSchoolId(req.user);
    if (job.schoolScope === 'selected') {
      const allowed = (job.schools || []).some((s) => s?.toString?.() === schoolId?.toString?.());
      if (!allowed) return res.status(403).json({ message: 'This job is not available for your school' });
    }

    const { note } = req.body;

    try {
      const application = await JobApplication.create({
        job: job._id,
        company: job.company?._id || job.company,
        student: req.user._id,
        school: schoolId,
        note,
        status: 'applied',
      });
      res.status(201).json({ application });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(400).json({ message: 'You already applied for this job' });
      }
      throw err;
    }
  }
);

router.get('/my-applications', authorize('student'), requireSchool, async (req, res) => {
  const applications = await JobApplication.find({ student: req.user._id })
    .populate('job', 'title status')
    .populate('company', 'name')
    .sort({ createdAt: -1 })
    .limit(200);

  res.json({ applications });
});

// -------------------------
// School Admin: Applications by school
// -------------------------
router.get('/applications', authorize('school_admin'), requireSchool, async (req, res) => {
  const schoolId = getSchoolId(req.user);
  const applications = await JobApplication.find({ school: schoolId })
    .populate('job', 'title status')
    .populate('company', 'name')
    .populate('student', 'name email')
    .sort({ createdAt: -1 })
    .limit(300);

  res.json({ applications });
});

module.exports = router;


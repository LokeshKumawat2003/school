const mongoose = require('mongoose');

const jobApplicationSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'JobPosting', required: true },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    status: {
      type: String,
      enum: ['applied', 'reviewing', 'shortlisted', 'rejected', 'hired'],
      default: 'applied',
    },
    note: { type: String, trim: true }, // optional note from student
  },
  { timestamps: true }
);

jobApplicationSchema.index({ student: 1, job: 1 }, { unique: true });
jobApplicationSchema.index({ school: 1, createdAt: -1 });
jobApplicationSchema.index({ company: 1, createdAt: -1 });

module.exports = mongoose.model('JobApplication', jobApplicationSchema);


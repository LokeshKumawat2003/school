const mongoose = require('mongoose');

const jobPostingSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    title: { type: String, required: true, trim: true },
    location: { type: String, trim: true },
    jobType: { type: String, trim: true }, // e.g. Internship / Full-time
    salary: { type: String, trim: true }, // store as text for flexibility
    description: { type: String, trim: true },
    requirements: { type: String, trim: true },
    applyBy: { type: Date, default: null },
    schoolScope: { type: String, enum: ['all', 'selected'], default: 'all' },
    schools: [{ type: mongoose.Schema.Types.ObjectId, ref: 'School' }],
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

jobPostingSchema.index({ status: 1, createdAt: -1 });
jobPostingSchema.index({ company: 1, createdAt: -1 });

module.exports = mongoose.model('JobPosting', jobPostingSchema);


const mongoose = require('mongoose');

const studentClassEnrollmentSchema = new mongoose.Schema(
  {
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    classBatch: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassBatch', required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true }
);

studentClassEnrollmentSchema.index({ student: 1, classBatch: 1 }, { unique: true });
studentClassEnrollmentSchema.index({ school: 1, classBatch: 1 });

module.exports = mongoose.model('StudentClassEnrollment', studentClassEnrollmentSchema);

const mongoose = require('mongoose');

const teacherClassAssignmentSchema = new mongoose.Schema(
  {
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    classBatch: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassBatch', required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true }
);

teacherClassAssignmentSchema.index({ teacher: 1, classBatch: 1 }, { unique: true });
teacherClassAssignmentSchema.index({ school: 1, classBatch: 1 });

module.exports = mongoose.model('TeacherClassAssignment', teacherClassAssignmentSchema);

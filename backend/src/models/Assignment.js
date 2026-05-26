const mongoose = require('mongoose');

const assignmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    instructions: { type: String, trim: true },
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    classBatch: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassBatch', required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    dueDate: { type: Date, required: true },
    maxMarks: { type: Number, default: 100 },
    status: { type: String, enum: ['active', 'closed'], default: 'active' },
  },
  { timestamps: true }
);

assignmentSchema.index({ school: 1, dueDate: 1 });

module.exports = mongoose.model('Assignment', assignmentSchema);

const mongoose = require('mongoose');

const lectureSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    classBatch: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassBatch', required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    scheduledAt: { type: Date, required: true },
    endsAt: { type: Date },
    meetingLink: { type: String, trim: true },
    status: { type: String, enum: ['scheduled', 'live', 'completed', 'cancelled'], default: 'scheduled' },
  },
  { timestamps: true }
);

lectureSchema.index({ school: 1, classBatch: 1, scheduledAt: -1 });

module.exports = mongoose.model('Lecture', lectureSchema);

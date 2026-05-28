const mongoose = require('mongoose');

const examWindowSchema = new mongoose.Schema(
  {
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
  },
  { _id: false }
);

const examQuestionSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['text', 'photo', 'choice'], required: true },
    prompt: { type: String, required: true, trim: true },
    required: { type: Boolean, default: true },
    options: { type: [String], default: undefined },
    correctOptionIndex: { type: Number, min: 0 },
    marks: { type: Number, min: 0 },
  },
  { _id: true }
);

const examSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    classBatch: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassBatch', required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    durationMinutes: { type: Number, required: true, min: 1, max: 600 },
    windows: { type: [examWindowSchema], default: [] }, // typically 2 windows
    maxMarks: { type: Number, default: 100 },
    status: { type: String, enum: ['active', 'closed'], default: 'active' },
    questions: { type: [examQuestionSchema], default: [] },
  },
  { timestamps: true }
);

examSchema.index({ school: 1, classBatch: 1, createdAt: -1 });

module.exports = mongoose.model('Exam', examSchema);


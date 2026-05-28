const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema(
  {
    questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    type: { type: String, enum: ['text', 'photo', 'choice'], required: true },
    text: { type: String, trim: true },
    photoUrl: { type: String, trim: true },
    selectedOptionIndex: { type: Number, min: 0 },
  },
  { _id: false }
);

const examAttemptSchema = new mongoose.Schema(
  {
    exam: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    startedAt: { type: Date, required: true },
    dueAt: { type: Date, required: true },
    submittedAt: { type: Date },
    status: { type: String, enum: ['in_progress', 'submitted', 'late', 'graded'], default: 'in_progress' },
    answers: { type: [answerSchema], default: [] },
    marks: { type: Number, default: 0 },
    feedback: { type: String, trim: true },
  },
  { timestamps: true }
);

examAttemptSchema.index({ exam: 1, student: 1 }, { unique: true });
examAttemptSchema.index({ school: 1, submittedAt: -1 });

module.exports = mongoose.model('ExamAttempt', examAttemptSchema);


const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
  {
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    lecture: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userRole: { type: String, enum: ['teacher', 'student'], required: true },
    joinTime: { type: Date, required: true },
    leaveTime: { type: Date },
    durationMinutes: { type: Number, default: 0 },
    status: { type: String, enum: ['present', 'late', 'absent'], default: 'present' },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

attendanceSchema.index({ lecture: 1, user: 1 });
attendanceSchema.index({ school: 1, createdAt: -1 });

module.exports = mongoose.model('Attendance', attendanceSchema);

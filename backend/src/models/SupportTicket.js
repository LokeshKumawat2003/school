const mongoose = require('mongoose');

const supportTicketSchema = new mongoose.Schema(
  {
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School' },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reporterRole: {
      type: String,
      enum: ['super_admin', 'school_admin', 'teacher', 'student'],
      required: true,
    },
    category: {
      type: String,
      enum: ['platform', 'bug', 'issue', 'question'],
      default: 'platform',
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ['open', 'resolved'], default: 'open' },
    read: { type: Boolean, default: false },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

supportTicketSchema.index({ school: 1, reporter: 1, createdAt: -1 });
supportTicketSchema.index({ read: 1, createdAt: -1 });

module.exports = mongoose.model('SupportTicket', supportTicketSchema);


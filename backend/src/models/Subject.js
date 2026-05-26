const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema(
  {
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true, uppercase: true },
    description: { type: String, trim: true },
  },
  { timestamps: true }
);

subjectSchema.index({ school: 1, name: 1 });

module.exports = mongoose.model('Subject', subjectSchema);

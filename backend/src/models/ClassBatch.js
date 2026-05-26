const mongoose = require('mongoose');

const classBatchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    description: { type: String, trim: true },
  },
  { timestamps: true }
);

classBatchSchema.index({ school: 1 });

module.exports = mongoose.model('ClassBatch', classBatchSchema);

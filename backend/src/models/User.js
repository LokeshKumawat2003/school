const mongoose = require('mongoose');

const ROLES = ['super_admin', 'school_admin', 'teacher', 'student'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', default: null },
    status: { type: String, enum: ['active', 'blocked'], default: 'active' },
    phone: { type: String, trim: true },
    classBatch: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassBatch', default: null },
    assignedClasses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ClassBatch' }],
  },
  { timestamps: true }
);

userSchema.index({ school: 1, role: 1 });

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;

require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');

async function seedSuperAdmin() {
  const email = process.env.SUPER_ADMIN_EMAIL || 'admin@e-learn.com';
  const exists = await User.findOne({ email, role: 'super_admin' });
  if (exists) return exists;

  const password = await bcrypt.hash(
    process.env.SUPER_ADMIN_PASSWORD || 'Admin@123',
    10
  );

  return User.create({
    name: process.env.SUPER_ADMIN_NAME || 'Super Admin',
    email,
    password,
    role: 'super_admin',
    status: 'active',
  });
}

async function run() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/e-learn';
  await mongoose.connect(uri);
  const admin = await seedSuperAdmin();
  console.log('Super Admin ready:', admin.email);
  await mongoose.disconnect();
}

if (require.main === module) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { seedSuperAdmin };

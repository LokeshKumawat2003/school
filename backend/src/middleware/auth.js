const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    const token = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-password');
    if (!user || user.status === 'blocked') {
      return res.status(401).json({ message: 'Invalid or blocked account' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied for this role' });
    }
    next();
  };
}

function requireSchool(req, res, next) {
  if (req.user.role === 'super_admin') return next();
  if (!req.user.school) {
    return res.status(403).json({ message: 'No school associated with account' });
  }
  next();
}

function schoolScope(schoolId) {
  const id = schoolId?.toString?.() || schoolId;
  return (req, res, next) => {
    if (req.user.role === 'super_admin') return next();
    if (req.user.school?.toString() !== id) {
      return res.status(403).json({ message: 'Access denied for this school' });
    }
    next();
  };
}

module.exports = { authenticate, authorize, requireSchool, schoolScope };

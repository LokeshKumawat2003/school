require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./config/db');
const { seedSuperAdmin } = require('./utils/seed');

const authRoutes = require('./routes/auth');
const schoolRoutes = require('./routes/schools');
const userRoutes = require('./routes/users');
const classRoutes = require('./routes/classes');
const classMappingRoutes = require('./routes/classMappings');
const lectureRoutes = require('./routes/lectures');
const assignmentRoutes = require('./routes/assignments');
const attendanceRoutes = require('./routes/attendance');
const dashboardRoutes = require('./routes/dashboards');
const notificationRoutes = require('./routes/notifications');
const subjectRoutes = require('./routes/subjects');
const { migrateLegacyMappings } = require('./utils/migrateLegacyMappings');
const { freePort } = require('./utils/freePort');
const supportRoutes = require('./routes/support');
const uploadRoutes = require('./routes/uploads');
const path = require('path');
const fs = require('fs');
const examRoutes = require('./routes/exams');
const jobPortalRoutes = require('./routes/jobPortal');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'e-learn-api' }));

app.use('/api/auth', authRoutes);
app.use('/api/schools', schoolRoutes);
app.use('/api/users', userRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/lectures', lectureRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/class-mappings', classMappingRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/job-portal', jobPortalRoutes);

const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

app.use('/api', (req, res) => {
  res.status(404).json({ message: `API route not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: err.message || 'Internal server error' });
});

let server;

function shutdown() {
  if (!server) {
    process.exit(0);
    return;
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

async function listenWithRetry() {
  const maxAttempts = 8;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (process.env.NODE_ENV !== 'production') {
      freePort(PORT);
    }

    try {
      server = await new Promise((resolve, reject) => {
        const s = app.listen(PORT, () => resolve(s));
        s.once('error', reject);
      });
      console.log(`E-Learn API running on http://localhost:${PORT}`);
      return;
    } catch (err) {
      if (err.code !== 'EADDRINUSE' || attempt === maxAttempts) {
        if (err.code === 'EADDRINUSE') {
          console.error(
            `Port ${PORT} is still in use after ${maxAttempts} attempts. Stop other Node processes or set PORT in .env`
          );
        }
        throw err;
      }
      await new Promise((r) => setTimeout(r, 200 * attempt));
    }
  }
}

async function start() {
  await connectDB();
  await migrateLegacyMappings();
  await seedSuperAdmin();
  await listenWithRetry();
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});

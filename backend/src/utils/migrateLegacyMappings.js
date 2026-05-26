const ClassBatch = require('../models/ClassBatch');
const TeacherClassAssignment = require('../models/TeacherClassAssignment');
const StudentClassEnrollment = require('../models/StudentClassEnrollment');
const User = require('../models/User');

async function migrateLegacyMappings() {
  // Read raw docs so legacy teacher/students fields still migrate after schema change
  const classes = await ClassBatch.collection.find({}).toArray();
  let teacherCount = 0;
  let studentCount = 0;

  for (const batch of classes) {
    const legacyTeacher = batch.teacher;
    const legacyStudents = batch.students || [];

    if (legacyTeacher) {
      await TeacherClassAssignment.findOneAndUpdate(
        { teacher: legacyTeacher, classBatch: batch._id },
        { school: batch.school, teacher: legacyTeacher, classBatch: batch._id, status: 'active' },
        { upsert: true }
      );
      teacherCount += 1;
    }

    for (const studentId of legacyStudents) {
      await StudentClassEnrollment.findOneAndUpdate(
        { student: studentId, classBatch: batch._id },
        { school: batch.school, student: studentId, classBatch: batch._id, status: 'active' },
        { upsert: true }
      );
      studentCount += 1;
    }
  }

  const studentsWithClass = await User.find({
    role: 'student',
    classBatch: { $ne: null },
  });

  for (const student of studentsWithClass) {
    await StudentClassEnrollment.findOneAndUpdate(
      { student: student._id, classBatch: student.classBatch },
      {
        school: student.school,
        student: student._id,
        classBatch: student.classBatch,
        status: 'active',
      },
      { upsert: true }
    );
    studentCount += 1;
  }

  const teachersWithAssigned = await User.find({
    role: 'teacher',
    assignedClasses: { $exists: true, $ne: [] },
  });

  for (const teacher of teachersWithAssigned) {
    for (const classId of teacher.assignedClasses || []) {
      await TeacherClassAssignment.findOneAndUpdate(
        { teacher: teacher._id, classBatch: classId },
        {
          school: teacher.school,
          teacher: teacher._id,
          classBatch: classId,
          status: 'active',
        },
        { upsert: true }
      );
      teacherCount += 1;
    }
  }

  if (teacherCount || studentCount) {
    console.log(`Migrated legacy mappings: ${teacherCount} teacher links, ${studentCount} student enrollments`);
  }
}

module.exports = { migrateLegacyMappings };

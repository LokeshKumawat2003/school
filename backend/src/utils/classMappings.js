const TeacherClassAssignment = require('../models/TeacherClassAssignment');
const StudentClassEnrollment = require('../models/StudentClassEnrollment');
const User = require('../models/User');

function getSchoolId(user) {
  if (!user?.school) return null;
  return user.school._id || user.school;
}

async function getTeacherClassIds(teacherId) {
  const rows = await TeacherClassAssignment.find({ teacher: teacherId, status: 'active' });
  return rows.map((r) => r.classBatch);
}

async function getStudentClassIds(studentId) {
  const rows = await StudentClassEnrollment.find({ student: studentId, status: 'active' });
  return rows.map((r) => r.classBatch);
}

async function teacherTeachesClass(teacherId, classBatchId) {
  const found = await TeacherClassAssignment.exists({
    teacher: teacherId,
    classBatch: classBatchId,
    status: 'active',
  });
  return !!found;
}

async function studentEnrolledInClass(studentId, classBatchId) {
  const found = await StudentClassEnrollment.exists({
    student: studentId,
    classBatch: classBatchId,
    status: 'active',
  });
  return !!found;
}

async function getEnrolledStudentIds(classBatchId) {
  const rows = await StudentClassEnrollment.find({ classBatch: classBatchId, status: 'active' });
  return rows.map((r) => r.student);
}

async function attachClassRoster(classes) {
  const list = Array.isArray(classes) ? classes : [classes];
  const ids = list.map((c) => c._id);

  const [teacherRows, studentRows] = await Promise.all([
    TeacherClassAssignment.find({ classBatch: { $in: ids }, status: 'active' }).populate(
      'teacher',
      'name email'
    ),
    StudentClassEnrollment.find({ classBatch: { $in: ids }, status: 'active' }).populate(
      'student',
      'name email'
    ),
  ]);

  const teachersByClass = {};
  const studentsByClass = {};

  teacherRows.forEach((row) => {
    const key = row.classBatch.toString();
    if (!teachersByClass[key]) teachersByClass[key] = [];
    if (row.teacher) teachersByClass[key].push(row.teacher);
  });

  studentRows.forEach((row) => {
    const key = row.classBatch.toString();
    if (!studentsByClass[key]) studentsByClass[key] = [];
    if (row.student) studentsByClass[key].push(row.student);
  });

  return list.map((c) => {
    const obj = c.toObject ? c.toObject() : { ...c };
    const key = obj._id.toString();
    obj.teachers = teachersByClass[key] || [];
    obj.students = studentsByClass[key] || [];
    return obj;
  });
}

async function assignTeacherToClasses(schoolId, teacherId, classBatchIds, subjectId = null) {
  const teacher = await User.findOne({ _id: teacherId, school: schoolId, role: 'teacher' });
  if (!teacher) throw new Error('Invalid teacher');

  const created = [];
  for (const classBatchId of classBatchIds) {
    const row = await TeacherClassAssignment.findOneAndUpdate(
      { teacher: teacherId, classBatch: classBatchId },
      { school: schoolId, teacher: teacherId, classBatch: classBatchId, subject: subjectId, status: 'active' },
      { upsert: true, new: true }
    );
    created.push(row);
  }
  return created;
}

async function syncClassTeachers(schoolId, classBatchId, teacherIds) {
  const ids = teacherIds || [];

  if (ids.length) {
    const teachers = await User.find({
      _id: { $in: ids },
      school: schoolId,
      role: 'teacher',
      status: 'active',
    });
    if (teachers.length !== ids.length) {
      throw new Error('One or more teachers are invalid');
    }
  }

  await TeacherClassAssignment.updateMany(
    { classBatch: classBatchId, school: schoolId, ...(ids.length ? { teacher: { $nin: ids } } : {}) },
    { status: 'inactive' }
  );

  for (const teacherId of ids) {
    await TeacherClassAssignment.findOneAndUpdate(
      { teacher: teacherId, classBatch: classBatchId },
      { school: schoolId, teacher: teacherId, classBatch: classBatchId, status: 'active' },
      { upsert: true }
    );
  }

  return ids.length;
}

async function syncClassStudents(schoolId, classBatchId, studentIds) {
  const ids = studentIds || [];

  if (ids.length) {
    const students = await User.find({
      _id: { $in: ids },
      school: schoolId,
      role: 'student',
      status: 'active',
    });
    if (students.length !== ids.length) {
      throw new Error('One or more students are invalid');
    }

    await StudentClassEnrollment.updateMany(
      {
        school: schoolId,
        student: { $in: ids },
        classBatch: { $ne: classBatchId },
        status: 'active',
      },
      { status: 'inactive' }
    );

    await User.updateMany({ _id: { $in: ids }, school: schoolId }, { classBatch: classBatchId });
  }

  const removedFilter = {
    classBatch: classBatchId,
    school: schoolId,
    status: 'active',
    ...(ids.length ? { student: { $nin: ids } } : {}),
  };
  const removedIds = await StudentClassEnrollment.find(removedFilter).distinct('student');

  await StudentClassEnrollment.updateMany(removedFilter, { status: 'inactive' });

  if (removedIds.length) {
    await User.updateMany(
      { _id: { $in: removedIds }, school: schoolId, classBatch: classBatchId },
      { classBatch: null }
    );
  }

  for (const studentId of ids) {
    await StudentClassEnrollment.findOneAndUpdate(
      { student: studentId, classBatch: classBatchId },
      { school: schoolId, student: studentId, classBatch: classBatchId, status: 'active' },
      { upsert: true }
    );
  }

  return ids.length;
}

async function upgradeClassStudents(schoolId, fromClassBatchId, toClassBatchId) {
  if (fromClassBatchId.toString() === toClassBatchId.toString()) {
    throw new Error('Choose a different target class');
  }

  const rows = await StudentClassEnrollment.find({
    school: schoolId,
    classBatch: fromClassBatchId,
    status: 'active',
  });
  const studentIds = rows.map((r) => r.student.toString());

  if (!studentIds.length) {
    throw new Error('No students in this class to move');
  }

  await syncClassStudents(schoolId, toClassBatchId, studentIds);
  return studentIds.length;
}

async function getStudentClassMap(schoolId) {
  const rows = await StudentClassEnrollment.find({ school: schoolId, status: 'active' }).populate(
    'classBatch',
    'name'
  );
  const map = {};
  rows.forEach((row) => {
    if (!row.student) return;
    map[row.student.toString()] = {
      classBatchId: row.classBatch?._id?.toString?.() || row.classBatch?.toString?.(),
      className: row.classBatch?.name || 'Class',
    };
  });
  return map;
}

async function enrollStudentInClasses(schoolId, studentId, classBatchIds, subjectId = null) {
  const student = await User.findOne({ _id: studentId, school: schoolId, role: 'student' });
  if (!student) throw new Error('Invalid student');

  if (!classBatchIds?.length) return [];

  const classBatchId = classBatchIds[classBatchIds.length - 1];
  await syncClassStudents(schoolId, classBatchId, [studentId]);
  return StudentClassEnrollment.find({ student: studentId, classBatch: classBatchId, status: 'active' });
}

module.exports = {
  getSchoolId,
  getTeacherClassIds,
  getStudentClassIds,
  teacherTeachesClass,
  studentEnrolledInClass,
  getEnrolledStudentIds,
  attachClassRoster,
  assignTeacherToClasses,
  enrollStudentInClasses,
  syncClassTeachers,
  syncClassStudents,
  upgradeClassStudents,
  getStudentClassMap,
};

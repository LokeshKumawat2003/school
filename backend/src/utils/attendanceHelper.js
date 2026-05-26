const LATE_THRESHOLD_MINUTES = 10;

function computeAttendanceStatus(lecture, joinTime) {
  const scheduled = new Date(lecture.scheduledAt);
  const joined = new Date(joinTime);
  const diffMinutes = (joined - scheduled) / (1000 * 60);
  if (diffMinutes > LATE_THRESHOLD_MINUTES) return 'late';
  return 'present';
}

function computeDurationMinutes(joinTime, leaveTime) {
  if (!leaveTime) return 0;
  return Math.max(0, Math.round((new Date(leaveTime) - new Date(joinTime)) / (1000 * 60)));
}

module.exports = { computeAttendanceStatus, computeDurationMinutes, LATE_THRESHOLD_MINUTES };

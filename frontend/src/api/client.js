const API_BASE = '/api';

function getToken() {
  return localStorage.getItem('token');
}

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data.message || data.errors?.[0]?.msg || 'Request failed';
    if (
      res.status === 401 ||
      message === 'Invalid or expired token' ||
      message === 'Invalid or blocked account' ||
      message === 'School access is disabled'
    ) {
      localStorage.removeItem('token');
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request('/auth/me'),
  jobPortal: {
    company: {
      jobs: () => request('/job-portal/company/jobs'),
      applications: () => request('/job-portal/company/applications'),
      updateApplication: (id, body) =>
        request(`/job-portal/company/applications/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    },
    companies: {
      list: () => request('/job-portal/companies'),
      create: (body) => request('/job-portal/companies', { method: 'POST', body: JSON.stringify(body) }),
      update: (id, body) =>
        request(`/job-portal/companies/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    },
    jobs: {
      list: () => request('/job-portal/jobs'),
      create: (body) => request('/job-portal/jobs', { method: 'POST', body: JSON.stringify(body) }),
      update: (id, body) => request(`/job-portal/jobs/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
      apply: (id, body = {}) =>
        request(`/job-portal/jobs/${id}/apply`, { method: 'POST', body: JSON.stringify(body) }),
    },
    students: {
      list: (params = '') => request(`/job-portal/students${params ? `?${params}` : ''}`),
      setEligibility: (id, eligible) =>
        request(`/job-portal/students/${id}/eligibility`, {
          method: 'PATCH',
          body: JSON.stringify({ eligible }),
        }),
    },
    applications: {
      my: () => request('/job-portal/my-applications'),
      school: () => request('/job-portal/applications'),
    },
  },
  schools: {
    list: () => request('/schools'),
    create: (body) => request('/schools', { method: 'POST', body: JSON.stringify(body) }),
    setStatus: (id, status) =>
      request(`/schools/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  },
  users: {
    list: (params = '') => request(`/users${params ? `?${params}` : ''}`),
    create: (body) => request('/users', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  },
  classes: {
    list: () => request('/classes'),
    roster: () => request('/classes/roster'),
    create: (body) => request('/classes', { method: 'POST', body: JSON.stringify(body) }),
    update: (classId, body) =>
      request(`/classes/${classId}`, { method: 'PATCH', body: JSON.stringify(body) }),
    upgrade: (classId, targetClassId) =>
      request(`/classes/${classId}/upgrade`, {
        method: 'POST',
        body: JSON.stringify({ targetClassId }),
      }),
    setTeachers: (classId, teacherIds) =>
      request(`/classes/${classId}/teachers`, {
        method: 'PUT',
        body: JSON.stringify({ teacherIds }),
      }),
    setStudents: (classId, studentIds) =>
      request(`/classes/${classId}/students`, {
        method: 'PUT',
        body: JSON.stringify({ studentIds }),
      }),
  },
  subjects: {
    list: () => request('/subjects'),
    create: (body) => request('/subjects', { method: 'POST', body: JSON.stringify(body) }),
  },
  lectures: {
    list: () => request('/lectures'),
    create: (body) => request('/lectures', { method: 'POST', body: JSON.stringify(body) }),
    join: (id) => request(`/lectures/${id}/join`, { method: 'POST' }),
    leave: (id) => request(`/lectures/${id}/leave`, { method: 'POST' }),
  },
  assignments: {
    list: () => request('/assignments'),
    create: (body) => request('/assignments', { method: 'POST', body: JSON.stringify(body) }),
    submit: (id, body) =>
      request(`/assignments/${id}/submit`, { method: 'POST', body: JSON.stringify(body) }),
    submissions: (id) => request(`/assignments/${id}/submissions`),
    grade: (assignmentId, submissionId, body) =>
      request(`/assignments/${assignmentId}/submissions/${submissionId}/grade`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    mySubmissions: () => request('/assignments/my/submissions'),
  },
  attendance: {
    list: (params = '') => request(`/attendance${params ? `?${params}` : ''}`),
    update: (id, body) => request(`/attendance/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    remove: (id) => request(`/attendance/${id}`, { method: 'DELETE' }),
  },
  dashboard: {
    superAdmin: () => request('/dashboard/super-admin'),
    school: () => request('/dashboard/school'),
    teacher: () => request('/dashboard/teacher'),
    student: () => request('/dashboard/student'),
  },
  notifications: {
    list: () => request('/notifications'),
    broadcast: (body) =>
      request('/notifications/broadcast', { method: 'POST', body: JSON.stringify(body) }),
  },
  support: {
    list: (params = '') =>
      request(
        `/support${
          params
            ? params.startsWith('?')
              ? params
              : `?${params}`
            : ''
        }`
      ),
    create: (body) => request('/support', { method: 'POST', body: JSON.stringify(body) }),
    markRead: (id) => request(`/support/${id}/read`, { method: 'PATCH' }),
    resolve: (id) => request(`/support/${id}/resolve`, { method: 'PATCH' }),
  },
  uploads: {
    image: async (file) => {
      const token = getToken();
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_BASE}/uploads/image`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Upload failed');
      return data;
    },
  },
  exams: {
    list: () => request('/exams'),
    create: (body) => request('/exams', { method: 'POST', body: JSON.stringify(body) }),
    start: (id) => request(`/exams/${id}/start`, { method: 'POST' }),
    attempt: (id) => request(`/exams/${id}/attempt`),
    submit: (id, body) => request(`/exams/${id}/submit`, { method: 'POST', body: JSON.stringify(body) }),
    attempts: (id) => request(`/exams/${id}/attempts`),
    grade: (examId, attemptId, body) =>
      request(`/exams/${examId}/attempts/${attemptId}/grade`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
  },
};

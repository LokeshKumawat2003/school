import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import SchoolAdminDashboard from './pages/SchoolAdminDashboard';
import TeacherDashboard from './pages/TeacherDashboard';
import StudentDashboard from './pages/StudentDashboard';
import SupportCenter from './pages/SupportCenter';
import JobPortalSuperAdmin from './pages/JobPortalSuperAdmin';
import JobPortalSchoolAdmin from './pages/JobPortalSchoolAdmin';
import JobPortalStudent from './pages/JobPortalStudent';
import CompanyDashboard from './pages/CompanyDashboard';

function RoleHome() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  switch (user.role) {
    case 'super_admin':
      return <SuperAdminDashboard />;
    case 'school_admin':
      return <SchoolAdminDashboard section="dashboard" />;
    case 'teacher':
      return <TeacherDashboard section="dashboard" />;
    case 'student':
      return <StudentDashboard section="dashboard" />;
    case 'company':
      return <CompanyDashboard />;
    default:
      return <Navigate to="/login" replace />;
  }
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <RoleHome />
              </ProtectedRoute>
            }
          />
          <Route
            path="/users"
            element={
              <ProtectedRoute roles={['school_admin']}>
                <SchoolAdminDashboard section="users" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/classes"
            element={
              <ProtectedRoute roles={['school_admin']}>
                <SchoolAdminDashboard section="classes" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/attendance"
            element={
              <ProtectedRoute roles={['school_admin']}>
                <SchoolAdminDashboard section="attendance" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lectures"
            element={
              <ProtectedRoute roles={['teacher', 'student']}>
                <TeacherOrStudentLectures />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assignments"
            element={
              <ProtectedRoute roles={['teacher', 'student']}>
                <TeacherOrStudentAssignments />
              </ProtectedRoute>
            }
          />
          <Route
            path="/exams"
            element={
              <ProtectedRoute roles={['teacher', 'student']}>
                <TeacherOrStudentExams />
              </ProtectedRoute>
            }
          />
          <Route
            path="/support"
            element={
              <ProtectedRoute>
                <SupportCenter />
              </ProtectedRoute>
            }
          />
          <Route
            path="/job-portal-admin"
            element={
              <ProtectedRoute roles={['super_admin']}>
                <JobPortalSuperAdmin />
              </ProtectedRoute>
            }
          />
          <Route
            path="/job-portal-school"
            element={
              <ProtectedRoute roles={['school_admin']}>
                <JobPortalSchoolAdmin />
              </ProtectedRoute>
            }
          />
          <Route
            path="/job-portal"
            element={
              <ProtectedRoute roles={['student']}>
                <JobPortalStudent />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

function TeacherOrStudentLectures() {
  const { user } = useAuth();
  if (user.role === 'teacher') return <TeacherDashboard section="lectures" />;
  return <StudentDashboard section="lectures" />;
}

function TeacherOrStudentAssignments() {
  const { user } = useAuth();
  if (user.role === 'teacher') return <TeacherDashboard section="assignments" />;
  return <StudentDashboard section="assignments" />;
}

function TeacherOrStudentExams() {
  const { user } = useAuth();
  if (user.role === 'teacher') return <TeacherDashboard section="exams" />;
  return <StudentDashboard section="exams" />;
}

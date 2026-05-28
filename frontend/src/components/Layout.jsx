import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  HiOutlineAcademicCap,
  HiOutlineArrowRightOnRectangle,
  HiOutlineBars3,
  HiOutlineXMark,
} from 'react-icons/hi2';
import { useAuth } from '../context/AuthContext';
import { NavIcon } from '../config/navIcons';
import Navbar from './Navbar';

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  school_admin: 'School Admin',
  teacher: 'Teacher',
  student: 'Student',
};

export default function Layout({ children, nav = [] }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  function closeSidebar() {
    setSidebarOpen(false);
  }

  return (
    <div className="app-shell">
      <button
        type="button"
        className={`sidebar-overlay${sidebarOpen ? ' visible' : ''}`}
        aria-label="Close menu"
        onClick={closeSidebar}
      />
      <aside className={`sidebar${sidebarOpen ? ' sidebar-open' : ''}`}>
        <div className="sidebar-top">
          <div className="brand">
            <span className="brand-icon" aria-hidden>
              <HiOutlineAcademicCap />
            </span>
            <div>
              <strong>E-Learn</strong>
              <small>{ROLE_LABELS[user?.role]}</small>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-close btn-icon"
            aria-label="Close menu"
            onClick={closeSidebar}
          >
            <HiOutlineXMark />
          </button>
        </div>
        <nav className="sidebar-nav">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              onClick={closeSidebar}
            >
              <NavIcon to={item.to} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <p>{user?.name}</p>
          <small>{user?.email}</small>
          <button type="button" className="btn btn-ghost btn-with-icon" onClick={handleLogout}>
            <HiOutlineArrowRightOnRectangle aria-hidden />
            Logout
          </button>
        </div>
      </aside>
      <div className="app-main">
        <Navbar />
        <header className="mobile-header">
          <button
            type="button"
            className="btn-icon mobile-menu-btn"
            aria-label="Open menu"
            onClick={() => setSidebarOpen(true)}
          >
            <HiOutlineBars3 />
          </button>
          <Link to="/" className="mobile-brand" onClick={closeSidebar}>
            <HiOutlineAcademicCap aria-hidden />
            <span>E-Learn</span>
          </Link>
        </header>
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HiOutlineAcademicCap,
  HiOutlineArrowRightOnRectangle,
  HiOutlineEnvelope,
  HiOutlineLockClosed,
} from 'react-icons/hi2';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [email, setEmail] = useState('admin@e-learn.com');
  const [password, setPassword] = useState('Admin@123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, user } = useAuth();
  const navigate = useNavigate();

  if (user) {
    navigate('/', { replace: true });
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <span className="brand-icon" aria-hidden>
            <HiOutlineAcademicCap />
          </span>
          <div>
            <h1>Multi-School E-Learn</h1>
            <p className="muted">Sign in to your account</p>
          </div>
        </div>
        <form onSubmit={handleSubmit}>
          <label>
            <span className="login-label-row">
              <HiOutlineEnvelope aria-hidden />
              Email
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <label>
            <span className="login-label-row">
              <HiOutlineLockClosed aria-hidden />
              Password
            </span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn btn-primary btn-with-icon" disabled={loading}>
            <HiOutlineArrowRightOnRectangle aria-hidden />
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        <p className="hint muted">
          Default Super Admin: admin@e-learn.com / Admin@123
        </p>
      </div>
    </div>
  );
}

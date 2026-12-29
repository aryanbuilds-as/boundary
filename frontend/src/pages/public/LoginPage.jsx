import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../store/AuthContext.jsx';
import { getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorBanner } from '../../components/common/UIStates.jsx';

/**
 * ONE common login page for all account holders (USER, linked players, scorers,
 * tournament admins, platform admins). Intentionally NO forgot-password or reset-password UI.
 */
export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await login(identifier.trim(), password);
      const from = location.state?.from;
      if (from) return navigate(from, { replace: true });
      if (data.permissions?.isPlatformAdmin) return navigate('/platform-admin', { replace: true });
      if (data.permissions?.assignedScorerMatchIds?.length > 0 && !data.permissions?.adminTournamentIds?.length) {
        return navigate('/scorer', { replace: true });
      }
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md rounded-2xl border border-[#E5D8C6] bg-white p-6 sm:p-8">
        <h1 className="text-2xl text-[#2A1742]">Log in to Boundary</h1>
        <p className="mt-1 text-sm text-[#44474E]">One common sign-in for users, players, scorers, and administrators.</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <ErrorBanner message={error} />
          <div>
            <label htmlFor="login-identifier" className="mb-1 block text-sm font-semibold text-[#211B10]">
              Email or username
            </label>
            <input
              id="login-identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full rounded-lg border border-[#E5D8C6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="mb-1 block text-sm font-semibold text-[#211B10]">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-[#E5D8C6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <Button type="submit" loading={submitting} className="w-full" size="lg">
            Log in
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-[#44474E]">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-[#2A1742] hover:underline">
            Register
          </Link>
        </p>
      </div>
    </PublicLayout>
  );
}

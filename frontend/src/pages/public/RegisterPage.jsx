import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Info } from 'lucide-react';
import { useAuth } from '../../store/AuthContext.jsx';
import { getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorBanner } from '../../components/common/UIStates.jsx';

/**
 * Public registration creates ONLY a standard USER account (no role selector).
 * Cricket player profiles are created separately by authorized tournament/match admins.
 */
export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(form);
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
        <h1 className="text-2xl text-[#2A1742]">Create your account</h1>
        <p className="mt-1 text-sm text-[#44474E]">Sign up to create tournaments, get assigned as a scorer, or view your player stats.</p>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#BFDBFE] bg-[#E0F2FE] px-3.5 py-2.5 text-xs text-[#0C4A6E]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Registration creates a standard user account, not a cricket player profile. Authorized tournament admins create player profiles.</span>
        </div>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <ErrorBanner message={error} />
          <div>
            <label htmlFor="reg-name" className="mb-1 block text-sm font-semibold">Full name</label>
            <input id="reg-name" type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3.5 py-2.5 text-sm" />
          </div>
          <div>
            <label htmlFor="reg-username" className="mb-1 block text-sm font-semibold">Username</label>
            <input id="reg-username" type="text" required pattern="[a-z0-9._-]{3,40}" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} className="w-full rounded-lg border border-[#E5D8C6] px-3.5 py-2.5 text-sm" placeholder="e.g. arjun_sharma" />
          </div>
          <div>
            <label htmlFor="reg-email" className="mb-1 block text-sm font-semibold">Email</label>
            <input id="reg-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3.5 py-2.5 text-sm" />
          </div>
          <div>
            <label htmlFor="reg-password" className="mb-1 block text-sm font-semibold">Password (min 8 chars)</label>
            <input id="reg-password" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3.5 py-2.5 text-sm" />
          </div>
          <Button type="submit" loading={submitting} className="w-full" size="lg">
            Create account
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-[#44474E]">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#2A1742] hover:underline">Log in</Link>
        </p>
      </div>
    </PublicLayout>
  );
}

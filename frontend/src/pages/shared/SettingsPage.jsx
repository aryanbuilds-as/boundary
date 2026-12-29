import React, { useState } from 'react';
import { api, getErrorMessage, setStoredTokens } from '../../services/api.js';
import { useAuth } from '../../store/AuthContext.jsx';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorBanner } from '../../components/common/UIStates.jsx';
import { ImageUpload } from '../../components/common/ImageUpload.jsx';

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const saveProfile = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await api.patch('/users/me', { name, avatarUrl: avatarUrl || null });
      await refreshUser();
      setMsg('Profile updated.');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      const res = await api.post('/auth/change-password', pwForm);
      setStoredTokens(res.data.data);
      setPwForm({ currentPassword: '', newPassword: '' });
      setMsg('Password changed successfully.');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <DashboardLayout title="Account Settings" subtitle={`Signed in as @${user?.username}`}>
      <div className="mx-auto max-w-xl space-y-6">
        <ErrorBanner message={error} />
        {msg && <div className="rounded-lg border border-[#A7F3D0] bg-[#D1FAE5] px-4 py-2.5 text-sm text-[#064E3B]">{msg}</div>}

        <form onSubmit={saveProfile} className="space-y-3 rounded-xl border border-[#E5D8C6] bg-white p-5">
          <h2 className="text-lg text-[#2A1742]">Profile</h2>
          <div>
            <label className="mb-1 block text-xs font-semibold">Display name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
          </div>
          <ImageUpload label="Profile photo (optional)" value={avatarUrl} onChange={setAvatarUrl} category="avatars" />
          <Button type="submit">Save Profile</Button>
        </form>

        <form onSubmit={changePassword} className="space-y-3 rounded-xl border border-[#E5D8C6] bg-white p-5">
          <h2 className="text-lg text-[#2A1742]">Change password</h2>
          <div>
            <label className="mb-1 block text-xs font-semibold">Current password</label>
            <input type="password" required value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">New password (min 8 chars)</label>
            <input type="password" required minLength={8} value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
          </div>
          <Button type="submit">Update Password</Button>
        </form>
      </div>
    </DashboardLayout>
  );
}

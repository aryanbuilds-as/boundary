import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Info } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorBanner } from '../../components/common/UIStates.jsx';
import { ImageUpload } from '../../components/common/ImageUpload.jsx';
import { useAuth } from '../../store/AuthContext.jsx';

export function CreateTournamentPage() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [form, setForm] = useState({
    name: '',
    description: '',
    location: '',
    format: 'T20',
    oversPerInnings: 20,
    maxOversPerBowler: 4,
    playersPerTeam: 11,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 86400000 * 14).toISOString().slice(0, 10),
    visibility: 'PUBLIC',
    status: 'UPCOMING',
    logoUrl: '',
    bannerUrl: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onFormatChange = (format) => {
    const preset = { T10: [10, 2], T20: [20, 4], ODI: [50, 10], CUSTOM: [form.oversPerInnings, form.maxOversPerBowler] }[format];
    setForm((f) => ({ ...f, format, oversPerInnings: preset[0], maxOversPerBowler: preset[1] }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.post('/tournaments', {
        ...form,
        logoUrl: form.logoUrl || null,
        bannerUrl: form.bannerUrl || null,
      });
      await refreshUser();
      navigate(`/admin/tournaments/${res.data.data.tournament._id}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout title="Create Tournament" subtitle="Set format, dates, visibility, and rules">
      <form onSubmit={onSubmit} className="mx-auto max-w-2xl space-y-5 rounded-xl border border-[#C4C6CF] bg-white p-6">
        <div className="flex items-start gap-2 rounded-lg border border-[#BFDBFE] bg-[#DBEAFE] px-3.5 py-2.5 text-xs text-[#1E3A8A]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>You will automatically become the Tournament Admin for this tournament only.</span>
        </div>

        <ErrorBanner message={error} />

        <div>
          <label className="mb-1 block text-sm font-semibold">Tournament name *</label>
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Metro Premier T20 League 2026" className="w-full rounded-lg border border-[#C4C6CF] px-3.5 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold">Description</label>
          <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-lg border border-[#C4C6CF] px-3.5 py-2 text-sm" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ImageUpload label="Tournament logo" value={form.logoUrl} onChange={(url) => setForm({ ...form, logoUrl: url })} category="tournaments" />
          <ImageUpload label="Tournament banner" value={form.bannerUrl} onChange={(url) => setForm({ ...form, bannerUrl: url })} category="tournaments" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold">Location / Ground</label>
            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="City or ground" className="w-full rounded-lg border border-[#C4C6CF] px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">Format</label>
            <select value={form.format} onChange={(e) => onFormatChange(e.target.value)} className="w-full rounded-lg border border-[#C4C6CF] px-3.5 py-2 text-sm">
              <option value="T10">T10 (10 overs)</option>
              <option value="T20">T20 (20 overs)</option>
              <option value="ODI">ODI (50 overs)</option>
              <option value="CUSTOM">Custom</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-sm font-semibold">Overs</label>
            <input type="number" min={1} max={100} required value={form.oversPerInnings} onChange={(e) => setForm({ ...form, oversPerInnings: e.target.value })} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">Max / bowler</label>
            <input type="number" min={1} max={50} required value={form.maxOversPerBowler} onChange={(e) => setForm({ ...form, maxOversPerBowler: e.target.value })} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">Players/side</label>
            <input type="number" min={2} max={15} required value={form.playersPerTeam} onChange={(e) => setForm({ ...form, playersPerTeam: e.target.value })} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold">Start date</label>
            <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full rounded-lg border border-[#C4C6CF] px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">End date</label>
            <input type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full rounded-lg border border-[#C4C6CF] px-3.5 py-2 text-sm" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold">Visibility</label>
            <select value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })} className="w-full rounded-lg border border-[#C4C6CF] px-3.5 py-2 text-sm">
              <option value="PUBLIC">Public</option>
              <option value="UNLISTED">Unlisted</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">Initial status</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full rounded-lg border border-[#C4C6CF] px-3.5 py-2 text-sm">
              <option value="UPCOMING">Upcoming (Published)</option>
              <option value="DRAFT">Draft</option>
              <option value="LIVE">Live</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => navigate('/admin')}>Cancel</Button>
          <Button type="submit" loading={submitting}>Create Tournament</Button>
        </div>
      </form>
    </DashboardLayout>
  );
}

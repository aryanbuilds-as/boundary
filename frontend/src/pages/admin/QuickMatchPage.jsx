import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, Users, ArrowRight } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorBanner } from '../../components/common/UIStates.jsx';

function parsePlayerNames(text) {
  return [...new Set(
    String(text || '')
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  )];
}

export function QuickMatchPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    teamAName: '',
    teamAPlayersText: '',
    teamBName: '',
    teamBPlayersText: '',
    oversPerInnings: 10,
    playersPerTeam: 11,
    venue: '',
    format: 'CUSTOM',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const parsedA = parsePlayerNames(form.teamAPlayersText);
  const parsedB = parsePlayerNames(form.teamBPlayersText);

  const createMatch = async (startScoringNow) => {
    if (form.teamAName.trim().length < 2 || form.teamBName.trim().length < 2) {
      setError('Enter names for both Team A and Team B.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/matches/quick', {
        teamAName: form.teamAName.trim(),
        teamAPlayers: parsedA,
        teamBName: form.teamBName.trim(),
        teamBPlayers: parsedB,
        oversPerInnings: Number(form.oversPerInnings) || 10,
        playersPerTeam: Math.max(2, Number(form.playersPerTeam) || 11),
        venue: form.venue.trim() || undefined,
        format: form.format,
      });
      const matchId = res.data.data.match._id;
      if (startScoringNow) {
        navigate(`/scorer/matches/${matchId}`);
      } else {
        navigate(`/admin/matches/${matchId}`);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardLayout
      title="Quick Single Match"
      subtitle="Start a match immediately — no tournament required"
    >
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="rounded-xl border border-[#BFDBFE] bg-[#E0F2FE]/60 px-4 py-3 text-xs sm:text-sm text-[#0C4A6E]">
          Create teams right away using <strong>just names</strong> — no phone numbers or tournament setup needed upfront. You can complete each player&apos;s profile (phone, email, role) later from Match Administration, and all match performances stay mapped to that exact player!
        </div>

        <ErrorBanner message={error} />

        <div className="rounded-2xl border border-[#E5D8C6] bg-white p-4 sm:p-6 space-y-5">
          {/* Teams */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-[#EDE2D3] bg-[#FFF8F3] p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#2A1742]">
                <Users className="h-4 w-4" />
                <span>Team A</span>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Team A Name *</label>
                <input
                  required
                  value={form.teamAName}
                  onChange={(e) => setForm({ ...form, teamAName: e.target.value })}
                  placeholder="e.g. Royal XI"
                  className="w-full rounded-lg border border-[#E5D8C6] bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label className="font-semibold">Quick player names (optional)</label>
                  <span className="tnum text-[#44474E]">{parsedA.length} added</span>
                </div>
                <textarea
                  rows={4}
                  value={form.teamAPlayersText}
                  onChange={(e) => setForm({ ...form, teamAPlayersText: e.target.value })}
                  placeholder={'Paste names (comma or new line):\nAryan\nRahul\nRohit'}
                  className="w-full rounded-lg border border-[#E5D8C6] bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-[#EDE2D3] bg-[#FFF8F3] p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#006C4A]">
                <Users className="h-4 w-4" />
                <span>Team B</span>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Team B Name *</label>
                <input
                  required
                  value={form.teamBName}
                  onChange={(e) => setForm({ ...form, teamBName: e.target.value })}
                  placeholder="e.g. Street Kings"
                  className="w-full rounded-lg border border-[#E5D8C6] bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label className="font-semibold">Quick player names (optional)</label>
                  <span className="tnum text-[#44474E]">{parsedB.length} added</span>
                </div>
                <textarea
                  rows={4}
                  value={form.teamBPlayersText}
                  onChange={(e) => setForm({ ...form, teamBPlayersText: e.target.value })}
                  placeholder={'Paste names (comma or new line):\nVikram\nKaran\nAmit'}
                  className="w-full rounded-lg border border-[#E5D8C6] bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Match details */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Overs</label>
              <input
                type="number"
                min={1}
                max={100}
                value={form.oversPerInnings}
                onChange={(e) => setForm({ ...form, oversPerInnings: e.target.value })}
                className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm tnum"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Players/side</label>
              <input
                type="number"
                min={2}
                max={15}
                value={form.playersPerTeam}
                onChange={(e) => setForm({ ...form, playersPerTeam: e.target.value })}
                className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm tnum"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Format</label>
              <select
                value={form.format}
                onChange={(e) => {
                  const fmt = e.target.value;
                  setForm({
                    ...form,
                    format: fmt,
                    oversPerInnings: fmt === 'T10' ? 10 : fmt === 'T20' ? 20 : fmt === 'ODI' ? 50 : form.oversPerInnings,
                  });
                }}
                className="w-full rounded-lg border border-[#E5D8C6] bg-white px-3 py-2 text-sm"
              >
                <option value="CUSTOM">Custom</option>
                <option value="T10">T10</option>
                <option value="T20">T20</option>
                <option value="ODI">ODI</option>
              </select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="mb-1 block text-xs font-semibold">Ground (optional)</label>
              <input
                value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
                placeholder="Venue"
                className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EDE2D3] pt-4">
            <Button
              variant="secondary"
              loading={busy}
              onClick={() => createMatch(false)}
            >
              Create &amp; Manage Match
            </Button>
            <Button
              loading={busy}
              onClick={() => createMatch(true)}
            >
              <Zap className="h-4 w-4" />
              <span>Create &amp; Start Scoring Now</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

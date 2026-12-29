import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Search, ShieldCheck, Award, AlertTriangle, History, UserPlus, UserCheck } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { LoadingSkeleton, ErrorBanner, PermissionDenied, Modal } from '../../components/common/UIStates.jsx';
import { formatDateTime } from '../../utils/format.js';

/**
 * Match Administration:
 * - Playing XI & Toss
 * - Scorer assignment, replacement, revocation & history
 * - Optional Man of the Match Override (System-Generated Winner vs Current Official Winner)
 * - Private Man of the Match Change History
 */
export function MatchAdminPage() {
  const { matchId } = useParams();
  const [live, setLive] = useState(null);
  const [players, setPlayers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [motmHistory, setMotmHistory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  // Scorer search
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState([]);

  // Playing XI
  const [xiA, setXiA] = useState(new Set());
  const [xiB, setXiB] = useState(new Set());

  // Override Man of the Match state
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');
  const [selectedWinnerId, setSelectedWinnerId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submittingOverride, setSubmittingOverride] = useState(false);

  // Quick-add / Complete player profile state (great for standalone matches)
  const [quickPlayerForm, setQuickPlayerForm] = useState({ fullName: '', teamId: '', phone: '' });
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [profileForm, setProfileForm] = useState({ fullName: '', phone: '', email: '', playingRole: '', jerseyNumber: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const lRes = await api.get(`/matches/${matchId}/live`);
      const d = lRes.data.data;
      setLive(d);
      setXiA(new Set((d.match.playingXiTeamA || []).map((p) => String(p.playerId))));
      setXiB(new Set((d.match.playingXiTeamB || []).map((p) => String(p.playerId))));
      setQuickPlayerForm((prev) => ({
        ...prev,
        teamId: prev.teamId || String(d.match.teamAId?._id || ''),
      }));

      if (d.match.tournamentId?._id) {
        const pRes = await api.get(`/tournaments/${d.match.tournamentId._id}/players`);
        setPlayers(pRes.data.data.players || []);
      } else if (d.permissions?.canManagePlayers) {
        const pRes = await api.get(`/matches/${matchId}/players`);
        setPlayers(pRes.data.data.players || []);
      }
      if (d.permissions?.canManageMotm) {
        const [aRes, hRes] = await Promise.all([
          api.get(`/matches/${matchId}/scorer-assignments`),
          api.get(`/matches/${matchId}/man-of-the-match/history`),
        ]);
        setAssignments(aRes.data.data.assignments || []);
        setMotmHistory(hRes.data.data);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    load();
  }, [load]);

  const searchUsers = async () => {
    if (userQuery.trim().length < 2) return;
    const res = await api.get('/users/search', { params: { q: userQuery.trim() } });
    setUserResults(res.data.data.users || []);
  };

  const assignScorer = async (userId) => {
    setError('');
    setMsg('');
    try {
      await api.post(`/matches/${matchId}/scorer-assignments`, { userId });
      setMsg('Scorer assigned successfully.');
      setUserResults([]);
      setUserQuery('');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const revokeScorer = async (assignmentId) => {
    setError('');
    setMsg('');
    try {
      await api.delete(`/matches/${matchId}/scorer-assignments/${assignmentId}`);
      setMsg('Scorer assignment revoked.');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const savePlayingXi = async () => {
    setError('');
    setMsg('');
    try {
      await api.patch(`/matches/${matchId}`, {
        playingXiTeamA: [...xiA].map((playerId) => ({ playerId, isCaptain: false, isWicketkeeper: false })),
        playingXiTeamB: [...xiB].map((playerId) => ({ playerId, isCaptain: false, isWicketkeeper: false })),
      });
      setMsg('Playing XI saved.');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const submitQuickPlayer = async (e) => {
    e.preventDefault();
    if (!quickPlayerForm.fullName.trim() || !quickPlayerForm.teamId) return;
    setError('');
    setMsg('');
    try {
      await api.post(`/matches/${matchId}/players`, {
        fullName: quickPlayerForm.fullName.trim(),
        teamId: quickPlayerForm.teamId,
        phone: quickPlayerForm.phone.trim() || undefined,
      });
      setQuickPlayerForm((prev) => ({ ...prev, fullName: '', phone: '' }));
      setMsg('Player added to match squad.');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const openCompleteProfile = (p) => {
    setEditingPlayer(p);
    setProfileForm({
      fullName: p.fullName || '',
      phone: p.phone || '',
      email: p.email || '',
      playingRole: p.playingRole || '',
      jerseyNumber: p.jerseyNumber ?? '',
    });
  };

  const submitCompleteProfile = async (e) => {
    e.preventDefault();
    if (!editingPlayer) return;
    setSavingProfile(true);
    setError('');
    setMsg('');
    try {
      await api.patch(`/matches/${matchId}/players/${editingPlayer._id}`, {
        fullName: profileForm.fullName.trim(),
        phone: profileForm.phone.trim(),
        email: profileForm.email.trim() || null,
        playingRole: profileForm.playingRole || null,
        jerseyNumber: profileForm.jerseyNumber === '' ? null : Number(profileForm.jerseyNumber),
      });
      setEditingPlayer(null);
      setMsg('Player profile updated — all match stats remain mapped.');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const submitOverride = async () => {
    setSubmittingOverride(true);
    setError('');
    setMsg('');
    try {
      await api.put(`/matches/${matchId}/man-of-the-match`, {
        playerId: selectedWinnerId,
        reason: overrideReason.trim(),
        confirmed: true,
      });
      setConfirmOpen(false);
      setOverrideOpen(false);
      setOverrideReason('');
      setSelectedWinnerId('');
      setMsg('Official Man of the Match updated and recorded in audit history.');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmittingOverride(false);
    }
  };

  if (loading) return <DashboardLayout title="Match Administration"><LoadingSkeleton rows={4} /></DashboardLayout>;
  if (!live?.match) return <DashboardLayout title="Match Administration"><ErrorBanner message={error || 'Match not found'} /></DashboardLayout>;
  if (!live.permissions?.canManageMotm) {
    return (
      <DashboardLayout title="Match Administration">
        <PermissionDenied message="Only tournament administrators for this tournament (or platform admins) can manage scorer assignments and Man of the Match overrides." />
      </DashboardLayout>
    );
  }

  const { match } = live;
  const teamA = match.teamAId || {};
  const teamB = match.teamBId || {};
  const teamAPlayers = players.filter((p) => String(p.team?._id) === String(teamA._id));
  const teamBPlayers = players.filter((p) => String(p.team?._id) === String(teamB._id));
  const activeScorer = assignments.find((a) => a.status === 'ACTIVE');
  const award = motmHistory?.award;
  const eligiblePlayers = (motmHistory?.eligiblePlayers || []).filter((p) =>
    `${p.fullName} ${p.teamName}`.toLowerCase().includes(playerSearch.toLowerCase())
  );

  return (
    <DashboardLayout
      title={`${teamA.shortName || 'A'} vs ${teamB.shortName || 'B'}`}
      subtitle={`Match administration · ${match.status}`}
      actions={
        <div className="flex gap-2">
          <Link to={`/scorer/matches/${matchId}`} className="rounded-lg bg-[#076C50] px-3 py-1.5 text-xs font-semibold text-white">Open Scorer</Link>
          <Link to={`/matches/${matchId}`} className="rounded-lg border border-[#C4C6CF] px-3 py-1.5 text-xs font-semibold text-[#0F2544]">Public View</Link>
        </div>
      }
    >
      <div className="space-y-6">
        <ErrorBanner message={error} />
        {msg && <div className="rounded-lg border border-[#A7F3D0] bg-[#D1FAE5] px-4 py-2.5 text-sm text-[#064E3B]">{msg}</div>}

        {/* Man of the Match Admin Management & Override */}
        <section className="rounded-xl border border-[#C4C6CF] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-[#0F2544]" />
              <h2 className="text-xl text-[#0F2544]">Man of the Match Administration</h2>
            </div>
            {match.status === 'COMPLETED' && (
              <Button variant="secondary" onClick={() => setOverrideOpen(true)}>
                Override Man of the Match
              </Button>
            )}
          </div>

          {!award ? (
            <p className="text-sm text-[#44474E]">
              When the match status becomes <strong>Completed</strong>, the system automatically calculates MVP Formula v1.0 scores and immediately declares the official Man of the Match (no approval needed).
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#E3E2E5] bg-[#F5F3F6] p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#44474E]">System-Generated Winner</div>
                <div className="mt-1 text-lg font-bold text-[#0F2544]">
                  {award.systemGeneratedWinnerId?.fullName || award.systemGeneratedBreakdown?.fullName || 'Unavailable'}
                </div>
                <div className="tnum text-xs text-[#44474E]">
                  Original score: {award.systemGeneratedWinnerScore ?? '-'} · Formula v{award.formulaVersion}
                </div>
              </div>
              <div className="rounded-xl border border-[#A7F3D0] bg-[#D1FAE5]/40 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#064E3B]">Current Official Winner</div>
                <div className="mt-1 text-lg font-bold text-[#064E3B]">
                  {award.currentOfficialWinnerId?.fullName || award.currentOfficialBreakdown?.fullName || 'Unavailable'}
                </div>
                <div className="tnum text-xs text-[#064E3B]">
                  Source: {award.source === 'ADMIN_OVERRIDE' ? 'Admin override' : 'System-Generated Award'} · Score: {award.currentOfficialWinnerScore ?? '-'}
                </div>
              </div>
            </div>
          )}

          {/* Man of the Match Change History */}
          <div className="border-t border-[#E3E2E5] pt-4 space-y-3">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#0F2544]">
              <History className="h-4 w-4" /> Man of the Match Change History (Admin only)
            </h3>
            {(!motmHistory?.history || motmHistory.history.length === 0) ? (
              <p className="rounded-lg bg-[#F5F3F6] p-3 text-sm text-[#44474E]">No overrides recorded — official award matches the System-Generated Winner.</p>
            ) : (
              <div className="space-y-2">
                {motmHistory.history.map((h) => (
                  <div key={h._id} className="rounded-lg border border-[#E3E2E5] bg-[#FBF9FC] p-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F2544]">{h.action.replace(/_/g, ' ')}</span>
                      <span className="font-[Red_Hat_Mono] text-[#44474E]">{formatDateTime(h.createdAt)} · v{h.formulaVersion}</span>
                    </div>
                    <div className="text-[#1B1B1E]">
                      {h.previousOfficialWinnerId?.fullName ? `${h.previousOfficialWinnerId.fullName} → ` : ''}
                      <strong>{h.newOfficialWinnerId?.fullName || 'Unavailable'}</strong>
                      {h.actorUserId?.username ? ` (by @${h.actorUserId.username})` : ''}
                    </div>
                    {h.reason && <div className="text-[#44474E]">Reason: {h.reason}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Scorer Assignment */}
        <section className="rounded-xl border border-[#C4C6CF] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#076C50]" />
            <h2 className="text-xl text-[#0F2544]">Scorer Assignment</h2>
          </div>
          {activeScorer ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#A7F3D0] bg-[#D1FAE5]/40 p-4">
              <div>
                <div className="font-semibold text-[#064E3B]">{activeScorer.userId?.name} (@{activeScorer.userId?.username})</div>
                <StatusBadge status="ACTIVE" className="mt-1" />
              </div>
              <Button variant="destructive" size="sm" onClick={() => revokeScorer(activeScorer._id)}>
                Revoke Assignment
              </Button>
            </div>
          ) : (
            <p className="text-sm text-[#44474E]">No active scorer assigned. Tournament admins can still score directly.</p>
          )}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#44474E]" />
              <input
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Search registered users by name or username..."
                className="w-full rounded-lg border border-[#C4C6CF] py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <Button variant="secondary" onClick={searchUsers}>Search</Button>
          </div>
          {userResults.length > 0 && (
            <div className="divide-y divide-[#E3E2E5] rounded-lg border border-[#C4C6CF]">
              {userResults.map((u) => (
                <div key={u._id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span><strong>{u.name}</strong> <span className="text-[#44474E]">@{u.username}</span></span>
                  <Button size="sm" onClick={() => assignScorer(u._id)}>Assign</Button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Players & Profile Completion (especially helpful for quick single matches) */}
        <section className="rounded-xl border border-[#C4C6CF] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-xl text-[#0F2544]">
                <UserPlus className="h-5 w-5 text-[#076C50]" />
                Squad Players &amp; Profile Completion
              </h2>
              <p className="text-xs text-[#44474E]">
                {match.isStandalone || !match.tournamentId
                  ? 'Add players by name right away. Complete their phone/email later so their performances stay mapped to their profile.'
                  : 'Complete missing details or view squad players for this match.'}
              </p>
            </div>
          </div>

          <form onSubmit={submitQuickPlayer} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input
              required
              value={quickPlayerForm.fullName}
              onChange={(e) => setQuickPlayerForm({ ...quickPlayerForm, fullName: e.target.value })}
              placeholder="Player name *"
              className="rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm"
            />
            <select
              value={quickPlayerForm.teamId}
              onChange={(e) => setQuickPlayerForm({ ...quickPlayerForm, teamId: e.target.value })}
              className="rounded-lg border border-[#C4C6CF] bg-white px-3 py-2 text-sm"
            >
              <option value={String(teamA._id)}>{teamA.name}</option>
              <option value={String(teamB._id)}>{teamB.name}</option>
            </select>
            <input
              value={quickPlayerForm.phone}
              onChange={(e) => setQuickPlayerForm({ ...quickPlayerForm, phone: e.target.value })}
              placeholder={match.isStandalone || !match.tournamentId ? 'Mobile (optional)' : 'Mobile *'}
              className="rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm"
            />
            <Button type="submit">Add Player</Button>
          </form>

          {players.length > 0 && (
            <div className="divide-y divide-[#E3E2E5] rounded-lg border border-[#E3E2E5]">
              {players.map((p) => {
                const isIncomplete = p.isProfileComplete === false || !p.phone;
                return (
                  <div key={p._id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#0F2544]">{p.fullName}</span>
                        <span className="rounded bg-[#EFEDF0] px-2 py-0.5 text-[11px] font-medium text-[#44474E]">
                          {p.team?.shortName || p.team?.name || 'Team'}
                        </span>
                        {isIncomplete ? (
                          <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#78350F]">
                            Profile incomplete
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#D1FAE5] px-2 py-0.5 text-[11px] font-semibold text-[#064E3B]">
                            <UserCheck className="h-3 w-3" /> Complete
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#44474E]">
                        {p.phone ? p.phone : 'No phone added yet'}
                        {p.playingRole ? ` · ${p.playingRole.replace(/_/g, ' ')}` : ''}
                        {p.jerseyNumber != null ? ` · #${p.jerseyNumber}` : ''}
                      </div>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => openCompleteProfile(p)}>
                      {isIncomplete ? 'Complete profile' : 'Edit profile'}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Playing XI Setup */}
        <section className="rounded-xl border border-[#C4C6CF] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl text-[#0F2544]">Playing XI Selection</h2>
            <Button onClick={savePlayingXi}>Save Playing XI</Button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              { label: teamA.name, list: teamAPlayers, selected: xiA, setSelected: setXiA },
              { label: teamB.name, list: teamBPlayers, selected: xiB, setSelected: setXiB },
            ].map((side) => (
              <div key={side.label} className="rounded-lg border border-[#E3E2E5] p-3">
                <h3 className="mb-2 text-sm font-semibold text-[#0F2544]">{side.label} ({side.selected.size} selected)</h3>
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {side.list.map((p) => {
                    const checked = side.selected.has(String(p._id));
                    return (
                      <label key={p._id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-[#F5F3F6]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = new Set(side.selected);
                            if (checked) next.delete(String(p._id));
                            else next.add(String(p._id));
                            side.setSelected(next);
                          }}
                        />
                        <span>{p.fullName}</span>
                      </label>
                    );
                  })}
                  {side.list.length === 0 && <p className="text-xs text-[#44474E]">Add players to this team in Tournament Management first.</p>}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Override Modal */}
      <Modal open={overrideOpen} onClose={() => setOverrideOpen(false)} title="Override Man of the Match">
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FEF3C7] p-3 text-xs text-[#78350F]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Changing this award immediately updates the official public winner. The original system-generated calculation remains preserved in audit history.</span>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Search eligible players (both teams)</label>
            <input
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              placeholder="Filter by player or team name..."
              className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm"
            />
            <div className="mt-2 max-h-48 overflow-y-auto divide-y divide-[#E3E2E5] rounded-lg border border-[#C4C6CF]">
              {eligiblePlayers.length === 0 ? (
                <p className="p-3 text-xs text-[#44474E]">No eligible players found.</p>
              ) : (
                eligiblePlayers.map((p) => (
                  <label key={p.playerId} className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-[#F5F3F6]">
                    <div className="flex items-center gap-2">
                      <input type="radio" name="motm-winner" checked={selectedWinnerId === p.playerId} onChange={() => setSelectedWinnerId(p.playerId)} />
                      <div>
                        <div className="font-semibold text-[#0F2544]">{p.fullName}</div>
                        <div className="text-xs text-[#44474E]">{p.teamName} · {p.batting?.runs ?? 0}({p.batting?.balls ?? 0}), {p.bowling?.wickets ?? 0} wkt</div>
                      </div>
                    </div>
                    <span className="tnum font-bold text-[#0F2544]">{Number(p.finalScore).toFixed(2)}</span>
                  </label>
                ))
              )}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Reason for override (required, min 5 chars) *</label>
            <textarea
              rows={3}
              required
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Explain why the official award is being changed..."
              className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm"
            />
            {overrideReason.length > 0 && overrideReason.trim().length < 5 && (
              <p className="mt-1 text-xs text-[#BA1A1A]">Please enter at least 5 characters.</p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOverrideOpen(false)}>Cancel</Button>
            <Button disabled={!selectedWinnerId || overrideReason.trim().length < 5} onClick={() => setConfirmOpen(true)}>
              Continue to Confirm
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Confirm Official Override">
        <div className="space-y-4 text-sm">
          <p>You are about to update the public official <strong>Man of the Match</strong> for this match. This action is recorded permanently in the private audit history.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>Back</Button>
            <Button variant="destructive" loading={submittingOverride} onClick={submitOverride}>Confirm Override</Button>
          </div>
        </div>
      </Modal>

      {/* Complete / Edit Player Profile Modal */}
      <Modal
        open={Boolean(editingPlayer)}
        onClose={() => setEditingPlayer(null)}
        title={editingPlayer ? `Complete Profile — ${editingPlayer.fullName}` : 'Player Profile'}
      >
        <form onSubmit={submitCompleteProfile} className="space-y-3 text-sm">
          <p className="rounded-lg bg-[#DBEAFE]/60 p-2.5 text-xs text-[#1E3A8A]">
            Adding a mobile number marks this profile complete so it can be mapped/claimed later. All past runs, wickets, and scorecards stay linked to this exact player.
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold">Full name *</label>
            <input
              required
              value={profileForm.fullName}
              onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
              className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Mobile number (e.g. +919876543210)</label>
              <input
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                placeholder="+91..."
                className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Email (optional)</label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                placeholder="player@example.com"
                className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Playing role</label>
              <select
                value={profileForm.playingRole}
                onChange={(e) => setProfileForm({ ...profileForm, playingRole: e.target.value })}
                className="w-full rounded-lg border border-[#C4C6CF] bg-white px-3 py-2"
              >
                <option value="">Not set</option>
                <option value="BATTER">Batter</option>
                <option value="BOWLER">Bowler</option>
                <option value="ALL_ROUNDER">All-rounder</option>
                <option value="WICKETKEEPER">Wicketkeeper</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Jersey #</label>
              <input
                type="number"
                min={0}
                max={999}
                value={profileForm.jerseyNumber}
                onChange={(e) => setProfileForm({ ...profileForm, jerseyNumber: e.target.value })}
                className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 tnum"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditingPlayer(null)}>Cancel</Button>
            <Button type="submit" loading={savingProfile}>Save Profile</Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
